/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Polyfills para @solana/web3.js y @coral-xyz/anchor en el cliente
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        stream: false,
        url: false,
        zlib: false,
        http: false,
        https: false,
        assert: false,
        os: false,
        path: false,
      };
    }
    return config;
  },
  // mongoose usa APIs de Node.js — excluir del bundle del cliente
  experimental: { serverComponentsExternalPackages: ["mongoose"] },
};

export default nextConfig;
