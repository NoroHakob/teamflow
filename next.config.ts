import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Bottom-left (the default) covers the UserNav avatar in the workspace rail.
  devIndicators: { position: "bottom-right" },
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
