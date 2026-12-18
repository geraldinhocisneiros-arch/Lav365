import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Em `next dev`, expõe os bindings do wrangler.jsonc (o R2 das fotos) em modo local.
initOpenNextCloudflareForDev();

/** @type {import('next').NextConfig} */
const nextConfig = {};
export default nextConfig;
