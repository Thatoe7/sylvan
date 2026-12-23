#!/usr/bin/env node
/**
 * Run the already-built Vercel/Nitro output without installing project npm
 * dependencies. Static files are served from .vercel/output/static and all
 * application routes are passed to the bundled Nitro request handler.
 */
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Readable } from "node:stream";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const staticRoot = resolve(root, ".vercel/output/static");
const serverEntry = resolve(root, ".vercel/output/functions/__server.func/index.mjs");
const host = process.env.HOST || "127.0.0.1";
const port = Number.parseInt(process.env.PORT || "8080", 10);

const mimeTypes = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

if (!existsSync(serverEntry) || !existsSync(staticRoot)) {
  console.error("[Noël Atelier] The bundled application files are missing.");
  console.error("Please extract the complete project ZIP and run this script from that folder.");
  process.exit(1);
}

const imported = await import(pathToFileURL(serverEntry).href);
const app = imported.default;
if (!app || typeof app.fetch !== "function") {
  console.error("[Noël Atelier] The bundled server handler could not be loaded.");
  process.exit(1);
}

function findStaticFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const relative = normalize(decoded).replace(/^[/\\]+/, "");
  const candidate = resolve(staticRoot, relative);
  if (candidate === staticRoot || !candidate.startsWith(`${staticRoot}${sep}`)) return null;
  try {
    if (statSync(candidate).isFile()) return candidate;
  } catch {
    // Missing files and directories fall through to the application handler.
  }
  return null;
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const method = (incoming.method || "GET").toUpperCase();
    const url = new URL(incoming.url || "/", `http://${incoming.headers.host || "localhost"}`);

    if (method === "GET" || method === "HEAD") {
      // The upstream Grok deployment normally derives this label from its
      // published hostname. Give the standalone local copy its real app name.
      if (url.pathname === "/__grok/manifest.webmanifest" || url.pathname === "/__grok/manifest.json") {
        const manifest = JSON.stringify({
          name: "Sylvan",
          short_name: "Sylvan",
          id: "/",
          start_url: "/",
          scope: "/",
          display: "standalone",
          background_color: "#4a0710",
          theme_color: "#5c0914",
          icons: [{ src: "/__grok/icon-180.png", sizes: "180x180", type: "image/png" }],
        });
        outgoing.writeHead(200, {
          "content-type": "application/manifest+json; charset=utf-8",
          "content-length": String(Buffer.byteLength(manifest)),
          "cache-control": "no-cache",
        });
        outgoing.end(method === "HEAD" ? undefined : manifest);
        return;
      }

      const staticFile = findStaticFile(url.pathname);
      if (staticFile) {
        const size = statSync(staticFile).size;
        const headers = {
          "content-type": mimeTypes[extname(staticFile).toLowerCase()] || "application/octet-stream",
          "content-length": String(size),
          "x-content-type-options": "nosniff",
        };
        if (url.pathname.startsWith("/assets/")) {
          headers["cache-control"] = "public, max-age=31536000, immutable";
        }
        outgoing.writeHead(200, headers);
        if (method === "HEAD") outgoing.end();
        else createReadStream(staticFile).pipe(outgoing);
        return;
      }
    }

    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(name, item);
      } else {
        headers.set(name, value);
      }
    }

    const hasBody = !["GET", "HEAD"].includes(method);
    const request = new Request(url, {
      method,
      headers,
      ...(hasBody ? { body: Readable.toWeb(incoming), duplex: "half" } : {}),
    });

    const response = await app.fetch(request, {});
    outgoing.statusCode = response.status;
    if (response.statusText) outgoing.statusMessage = response.statusText;
    const cookies = typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [];
    response.headers.forEach((value, name) => {
      if (name.toLowerCase() !== "set-cookie") outgoing.setHeader(name, value);
    });
    if (cookies.length) outgoing.setHeader("set-cookie", cookies);

    if (!response.body || method === "HEAD") {
      outgoing.end();
      return;
    }
    Readable.fromWeb(response.body).pipe(outgoing);
  } catch (error) {
    console.error("[Noël Atelier] Request failed:", error);
    if (!outgoing.headersSent) {
      outgoing.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    }
    outgoing.end("The app encountered a server error. Check the terminal for details.");
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`[Noël Atelier] Port ${port} is already in use.`);
    console.error(`Try another port: PORT=8180 ./run.sh`);
  } else {
    console.error("[Noël Atelier] Could not start the local server:", error);
  }
  process.exit(1);
});

server.listen(port, host, () => {
  console.log("\n  Noël Atelier is ready.\n");
  console.log(`  Open: http://${host}:${port}`);
  console.log("  Press Ctrl+C to stop the app.\n");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
