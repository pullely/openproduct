// The text of `robots.txt`, pure, so the web lane can call it directly.
// `route.ts` beside it says what each rule is for.

export const DISALLOWED = ["/me/", "/studio/", "/auth/", "/api/", "/threads/private/"] as const;

export function robotsTxt(host: string, origin: string): string {
  if (host.endsWith(".workers.dev")) return "User-agent: *\nDisallow: /\n";
  return [
    "User-agent: *",
    "Allow: /",
    ...DISALLOWED.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}
