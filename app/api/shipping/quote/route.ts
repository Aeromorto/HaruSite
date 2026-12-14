import { NextResponse } from "next/server";
import { jsonError } from "@/app/_lib/http";
import { originOk } from "@/app/_lib/pay";
import { normalizeCep, quoteShipping, validateQuoteItems } from "@/app/_lib/shipping";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const data = (await request.json().catch(() => null)) as
    | { cep?: unknown; uf?: unknown; items?: unknown }
    | null;
  if (!data) return NextResponse.json({ ok: false, error: "json" }, { status: 400 });
  try {
    const cep = normalizeCep(data.cep);
    const uf = String(data.uf || "").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2);
    const items = validateQuoteItems(data.items);
    const quote = await quoteShipping(cep, uf, items);
    return NextResponse.json({ ok: true, ...quote });
  } catch (error) {
    return jsonError(error);
  }
}
