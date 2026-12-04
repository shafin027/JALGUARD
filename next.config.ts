import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Required by the Dockerfile (docker-compose.yml deploy path). Harmless on Vercel.
  output: "standalone",
  outputFileTracingRoot: path.resolve(process.cwd()),
  outputFileTracingIncludes: {
    "/api/**": ["./Data_Pack/**/*"],
    "/": ["./Data_Pack/**/*"],
  },
};

export default nextConfig;
