import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/app/_lib/http";
import { webhookSecret } from "@/app/_lib/melhor-envio";
import { applyShipment } from "@/app/_lib/shipments";

function sameText(a: string, b: string) {
  return timingSafeEqual(
    createHmac("sha256", "compare").update(a).digest(),
    createHmac("sha256", "compare").update(b).digest(),
  );
}

export async function POST(request: Request) {
  const secret = webhookSecret();
  const signature = request.headers.get("x-me-signature");
  if (!secret || !signature) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const raw = await request.text();
  // A documentação não fixa a codificação; o exemplo dela é base64.
  const expected = createHmac("sha256", secret).update(raw).digest("base64");
  if (!sameText(signature, expected)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const body = JSON.parse(raw) as { data?: { id?: unknown; status?: string; tracking?: string } };
    const data = body?.data;
    if (typeof data?.id === "string") await applyShipment(data.id, data);
    return NextResponse.json({ ok: true, received: true });
  } catch (error) {
    return jsonError(error);
  }
}
