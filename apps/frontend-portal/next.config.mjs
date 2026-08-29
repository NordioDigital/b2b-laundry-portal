/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lean, self-contained server bundle for the Docker image (see Dockerfile).
  output: "standalone",
  reactStrictMode: true,
};

export default nextConfig;
