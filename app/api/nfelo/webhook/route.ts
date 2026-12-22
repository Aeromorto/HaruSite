import { NextResponse } from "next/server";
import { jsonError } from "@/app/_lib/http";
import { applyWebhook, webhookSignatureOk } from "@/app/_lib/nfelo";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const raw = await request.text();
  if (!webhookSignatureOk(raw, request.headers.get("x-nfelo-signature") || "")) {
    return NextResponse.json({ ok: false }, { status: 401, headers: NO_STORE });
  }
  try {
    return NextResponse.json({ ok: true, ...(await applyWebhook(raw)) }, { headers: NO_STORE });
  } catch (error) {
    return jsonError(error);
  }
}
