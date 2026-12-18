import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { HttpError } from "@/app/_lib/http";
import { finishAuthorization } from "@/app/_lib/melhor-envio";

export async function GET(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(
      { ok: false, error: "auth" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return NextResponse.json(
      { ok: false, error: "state" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    await finishAuthorization(code, state);
    return NextResponse.json(
      { ok: true, connected: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json(
        { ok: false, error: error.code },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    console.error("Falha ao concluir autorização do Melhor Envio");
    return NextResponse.json(
      { ok: false, error: "server" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
