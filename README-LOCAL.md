# Noël Atelier — run locally

Noël Atelier is a small interactive Christmas gift-making experience. Choose a
wrapping style, write a personal note, seal the gift, and unwrap the 3D present.

## Fastest way to run it

This ZIP already includes a production build, so you do **not** need to install
npm packages or connect a Grok account to try it.

1. Extract the ZIP to a folder on your computer.
2. Open a terminal in that extracted `grok-workspace` folder.
3. Run:

   ```bash
   ./run.sh
   ```

4. Open **http://127.0.0.1:8080** in your browser.
5. To stop the app, return to the terminal and press **Ctrl+C**.

The local launcher uses the included, prebuilt app and Node.js only. It does not
run `npm install` or contact a database. It requires **Node.js 22 or newer**.

## Fedora Linux

Check whether Node.js is installed:

```bash
node --version
```

The version should be `v22` or newer. Then run the five steps above. If the
`./run.sh` command is not executable, use:

```bash
sh run.sh
```

## Optional: run the development server

The original source code is included. To edit the app and use Vite's hot reload,
install Node.js 22+ and npm dependencies while online, then run:

```bash
npm ci
npm run dev
```

Open **http://localhost:8080**. The included `.grok/app-env.json` keeps sign-in
disabled for this app. No `.env` file, API key, or database is needed for its
current features.

## Notes

- Your recipient name, message, and selected wrapping are saved in your
  browser's local storage on that device. They are not sent to a server.
- The 3D gift, textures, stylesheets, and app assets are bundled in this folder.
- Google Fonts are loaded from the internet; the app falls back to local system
  fonts when offline.
- The prebuilt launcher is intended for local use. For source-code changes,
  use the optional development-server steps above.

> Use `run.sh` for your own computer. The original `startup.sh` belongs to the
> hosted Grok workspace and is not the local launcher.
