import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Hide the idle dev badge: bottom-left covers the UserNav avatar in the
  // workspace rail, bottom-right covers the chat composer's send button.
  // Compile errors, runtime errors and Insights still appear.
  devIndicators: false,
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
