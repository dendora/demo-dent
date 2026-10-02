import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next 16 blocks dev assets for non-"localhost" origins; without this the
  // /demo page never hydrates when opened via http://127.0.0.1:4760.
  allowedDevOrigins: ["127.0.0.1"],
  // Keeps the Next.js dev badge out of screen recordings.
  devIndicators: false,
};

export default nextConfig;
