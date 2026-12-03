/** @type {import('next').NextConfig} */
const nextConfig = {
  // Self-contained server for the container image (set in web/Dockerfile).
  // App Service keeps running `next start`.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Necesario para que request.nextUrl use X-Forwarded-Host en route handlers (Azure App Service)
  experimental: {
    trustHostHeader: true,
  },
  // Configuración de imágenes para Azure App Service
  images: {
    unoptimized: true, // Azure App Service no soporta optimización de imágenes
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options",        value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy",        value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy",     value: "geolocation=(), microphone=()" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
