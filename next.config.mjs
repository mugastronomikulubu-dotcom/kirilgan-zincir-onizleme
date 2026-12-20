/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['unpdf', 'mammoth'],
  eslint: { ignoreDuringBuilds: true },
};
export default nextConfig;
