/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // Avoid Windows OneDrive file locking issues on pack files
    config.cache = false;
    return config;
  },
};

export default nextConfig;
