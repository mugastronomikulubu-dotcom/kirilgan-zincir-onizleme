/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['unpdf', 'mammoth'],
  eslint: { ignoreDuringBuilds: true },
  devIndicators: false,
};
export default nextConfig;
