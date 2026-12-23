import { NextResponse } from "next/server";

/** Error de validacion cuyo mensaje es seguro mostrar al usuario. */
export class ErrorValidacion extends Error {}

/** Respuesta JSON de error: mensaje real solo para ErrorValidacion; el resto se registra y se oculta. */
export function respuestaError(err: unknown, contexto: string): NextResponse {
  if (err instanceof ErrorValidacion) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof SyntaxError) {
    return NextResponse.json({ error: "Solicitud invalida" }, { status: 400 });
  }
  console.error(`[${contexto}]`, err);
  return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
}
