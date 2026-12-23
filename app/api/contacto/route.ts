import { NextRequest, NextResponse } from "next/server";
import { saveSolicitud } from "@/lib/data";
import { notificarSolicitud } from "@/lib/n8n";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function texto(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function esUrlHttp(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

// --- Anti-spam ---
// Limite por IP (en memoria, por instancia): 5 envios por hora, y tope global
// de 100 por hora para frenar ataques distribuidos. Tiempo minimo de llenado: 3 s.
const MAX_POR_IP = 5;
const MAX_GLOBAL = 100;
const VENTANA_MS = 60 * 60 * 1000;
const MIN_LLENADO_MS = 3000;
const MAX_BODY_BYTES = 20_000;
const porIp = new Map<string, number[]>();
let globales: number[] = [];

function ipDe(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "desconocida";
}

/** true si todavia hay cupo (y lo consume). */
function consumirCupo(ip: string): boolean {
  const ahora = Date.now();
  const corte = ahora - VENTANA_MS;
  globales = globales.filter((t) => t > corte);
  const propios = (porIp.get(ip) ?? []).filter((t) => t > corte);
  if (propios.length >= MAX_POR_IP || globales.length >= MAX_GLOBAL) {
    porIp.set(ip, propios);
    return false;
  }
  propios.push(ahora);
  globales.push(ahora);
  porIp.set(ip, propios);
  // Evita que el mapa crezca sin limite
  if (porIp.size > 5000) {
    for (const [k, v] of porIp) if (!v.some((t) => t > corte)) porIp.delete(k);
  }
  return true;
}

export async function POST(request: NextRequest) {
  const largo = Number(request.headers.get("content-length") ?? 0);
  if (largo > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, msg: "Solicitud demasiado grande" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "Solicitud invalida" }, { status: 400 });
  }

  // Honeypot: campo oculto que un humano nunca llena. Se responde "ok" para no
  // darle pistas al bot, pero no se guarda nada.
  if (typeof body.sitio_web === "string" && body.sitio_web.trim() !== "") {
    return NextResponse.json({ ok: true, id: "0" });
  }
  // Tiempo minimo de llenado: los bots envian en milisegundos.
  const render = Number(body.t);
  if (!Number.isFinite(render) || Date.now() - render < MIN_LLENADO_MS) {
    return NextResponse.json({ ok: true, id: "0" });
  }

  if (!consumirCupo(ipDe(request))) {
    return NextResponse.json(
      { ok: false, msg: "Demasiados envios, intenta de nuevo mas tarde" },
      { status: 429 }
    );
  }

  const nombre = texto(body.nombre, 150);
  const email = texto(body.email, 190);
  const url_objetivo = texto(body.url_objetivo, 500);
  const frecuencia = texto(body.frecuencia, 50);
  const formato = texto(body.formato, 50);

  if (!nombre || !email || !url_objetivo || !frecuencia || !formato) {
    return NextResponse.json({ ok: false, msg: "Faltan campos requeridos" }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ ok: false, msg: "Email invalido" }, { status: 400 });
  }
  if (!esUrlHttp(url_objetivo)) {
    return NextResponse.json({ ok: false, msg: "La URL objetivo debe empezar con http:// o https://" }, { status: 400 });
  }

  try {
    const s = await saveSolicitud({
      nombre,
      email,
      empresa: texto(body.empresa, 150),
      url_objetivo,
      frecuencia,
      formato,
      descripcion: texto(body.descripcion, 5000),
      plan: texto(body.plan, 100),
    });
    await notificarSolicitud(s);
    return NextResponse.json({ ok: true, id: s.id });
  } catch (err) {
    console.error("[contacto] error al guardar la solicitud:", err);
    return NextResponse.json({ ok: false, msg: "No se pudo guardar la solicitud, intenta de nuevo" }, { status: 500 });
  }
}
