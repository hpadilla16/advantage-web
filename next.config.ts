import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";
import { indexingEnabled } from "./lib/seo-switch";

// The same launch switch as every page (lib/seo-switch.ts). Until it's on, noindex covers static
// files too, which page metadata can't.
const indexing = indexingEnabled();
const securityHeaders = [
  ...(indexing ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
  // EU text-and-data-mining opt-out (TDMRep): the content may not be mined to train models.
  { key: "tdm-reservation", value: "1" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    return [
      // Visitors whose browser prefers Spanish land on /es.
      { source: "/", has: [{ type: "header", key: "accept-language", value: "es.*" }], destination: "/es", permanent: false },
      { source: "/", destination: "/en", permanent: false },
      // No search yet: go to the search form (a page-level redirect would stream as a 200).
      { source: "/:lang(en|es)/results", missing: [{ type: "query", key: "location" }], destination: "/:lang#search", permanent: false },
    ];
  },
};

export default withBotId(nextConfig);
