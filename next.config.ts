import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Load the database driver with Node's own require so there is exactly one
  // copy of the Neon `Pool` class. Drizzle pins a transaction to a single
  // connection only when `client instanceof Pool`; a bundled duplicate made
  // that check fail and silently spread "transactions" across connections.
  serverExternalPackages: ["@neondatabase/serverless", "drizzle-orm", "ws"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
