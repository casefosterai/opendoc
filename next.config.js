/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // No basePath needed — we deploy to subdomain opendoc.casefoster.ai
  // If we ever move to a subpath, uncomment:
  // basePath: '/opendoc',
};

module.exports = nextConfig;
