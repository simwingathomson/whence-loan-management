import type { NextConfig } from "next";
const nextConfig: NextConfig = { experimental: { serverActions: { bodySizeLimit: "1mb" }, authInterrupts: true } };
export default nextConfig;
