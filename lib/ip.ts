import type { NextRequest } from "next/server";

/**
 * IP del cliente sin confiar en lo que mande el cliente. `x-forwarded-for` lo
 * puede escribir cualquiera, pero cada proxy de confianza agrega la IP que vio AL
 * FINAL: se toma la entrada contando desde la derecha segun TRUSTED_PROXY_HOPS
 * (por defecto 1: Caddy/Vercel/nginx delante de la app; 2 si ademas hay Cloudflare).
 * Con TRUSTED_PROXY_HOPS=0 se ignora la cabecera y no hay IP (todos comparten cupo).
 */
export function ipDe(request: NextRequest): string {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS ?? 1);
  if (!Number.isInteger(hops) || hops < 1) return "desconocida";
  const lista = (request.headers.get("x-forwarded-for") ?? "")
    .split(",").map((x) => x.trim()).filter(Boolean);
  const ip = lista[lista.length - hops];
  return (ip ?? "desconocida").slice(0, 64);
}
