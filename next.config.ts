import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // 開發用的 Next 標誌會蓋住右上角的帳號按鈕，關掉
  devIndicators: false,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [new URL("https://image.tmdb.org/t/p/**")],
  },
};

export default nextConfig;
