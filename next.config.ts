import type { NextConfig } from "next";

// Cabeceras de seguridad. La CSP permite 'unsafe-inline' porque Next.js y el
// JSON-LD de SEO inyectan scripts/estilos en linea; aun asi bloquea iframes,
// objetos, formularios hacia otros dominios y origenes de scripts ajenos.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Genera .next/standalone (servidor minimo con solo las dependencias usadas):
  // es lo que empaqueta el Dockerfile y permite `node server.js` en una VPS.
  output: "standalone",
  // mysql2 hace require dinamicos (charsets, plugins de auth): se carga desde
  // node_modules en vez de empaquetarlo, y el standalone lo incluye por tracing.
  serverExternalPackages: ["mysql2"],
  // /precios duplicaba /servicios con planes fijos (Free/Pro) que no existen en el gestor.
  // Los precios reales viven en la BD y se muestran en /servicios; se conservan los enlaces viejos.
  async redirects() {
    return [
      { source: "/precios", destination: "/servicios", permanent: true },
      // /docs describia una API REST que no se ofrece: la entrega es por archivo (Excel/CSV/JSON).
      { source: "/docs", destination: "/servicios", permanent: true },
    ];
  },
};

export default nextConfig;
