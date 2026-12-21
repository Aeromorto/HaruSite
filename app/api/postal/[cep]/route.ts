import { NextResponse } from "next/server";
import { jsonError } from "@/app/_lib/http";
import { originOk } from "@/app/_lib/pay";
import { lookupCep } from "@/app/_lib/postal";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

export async function GET(request: Request, context: { params: Promise<{ cep: string }> }) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const limited = await rateLimit(`postal:${clientIp(request)}`, 60, 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
  const { cep } = await context.params;
  try {
    const address = await lookupCep(cep);
    return NextResponse.json({ ok: true, ...address });
  } catch (error) {
    return jsonError(error);
  }
}
