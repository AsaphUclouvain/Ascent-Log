/** Query values; undefined, null, false and "" are left out of the URL. */
export type Query = Record<string, string | number | boolean | null | undefined>;

/** `path?key=value&...`, each value URL-encoded; just `path` when nothing is left. */
export function withQuery(path: string, query: Query = {}): string {
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== false && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return qs ? `${path}?${qs}` : path;
}
