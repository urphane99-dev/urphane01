import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // En développement local, les appels /api/* non gérés par Next sont
  // relayés vers FastAPI (uvicorn backend.main:app --port 8000).
  // En production Vercel, le routage est fait par vercel.toml.
  async rewrites() {
    if (process.env.NODE_ENV === "production") return [];
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [
        {
          source: "/api/:path*",
          destination: "http://127.0.0.1:8000/api/:path*",
        },
      ],
    };
  },
};

export default nextConfig;
