import { NextResponse } from "next/server";
import { jsonError } from "@/app/_lib/http";
import { finishAuthorization } from "@/app/_lib/melhor-envio";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return NextResponse.json({ ok: false, error: "state" }, { status: 401 });
  }
  try {
    await finishAuthorization(code, state);
    return NextResponse.json({ ok: true, connected: true });
  } catch (error) {
    return jsonError(error);
  }
}
