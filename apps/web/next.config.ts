import type { NextConfig } from "next";

const devImageHost = process.env.NEXT_PUBLIC_DEV_IMAGE_HOST;

const nextConfig: NextConfig = {
  agentRules: false,
  allowedDevOrigins: devImageHost ? [devImageHost] : [],

  experimental: {
    agentUpgrade: false,
    mcpServer: false,
  },

  rewrites() {
    return [
      {
        source: "/@:username/:path*",
        destination: "/profile/:username/:path*",
      },
    ];
  },

  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
          },
        ],
      },
    ];
  },

  devIndicators: {
    position: "bottom-right",
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "192.168.1.220",
      },
      {
        protocol: "https",
        hostname: "external-content.duckduckgo.com",
      },
      ...(devImageHost
        ? [
            {
              protocol: "http" as const,
              hostname: devImageHost,
            },
          ]
        : []),
    ],
    qualities: [75, 85],
  },
};

export default nextConfig;
