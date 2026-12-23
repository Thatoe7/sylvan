/**
 * Resolves static files in `public/` cleanly across both root hosts (`/`)
 * and GitHub Pages project subpaths (`/<repo>/` or `./`).
 */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const clean = path.replace(/^\/+/, "");
  return base.endsWith("/") ? `${base}${clean}` : `${base}/${clean}`;
}
