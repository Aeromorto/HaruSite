import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { HttpError, jsonError } from "@/app/_lib/http";
import { cancelInvoice, emitInvoice, syncInvoice } from "@/app/_lib/nfelo";
import { originOk } from "@/app/_lib/pay";

/** Ações da nota fiscal no painel: emitir, sincronizar e cancelar. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    document?: unknown;
    reason?: unknown;
  } | null;
  try {
    switch (body?.action) {
      case "emit":
        return NextResponse.json({
          ok: true,
          invoice: await emitInvoice(id, typeof body.document === "string" ? body.document : ""),
        });
      case "sync":
        return NextResponse.json({ ok: true, invoice: await syncInvoice(id) });
      case "cancel":
        return NextResponse.json({
          ok: true,
          invoice: await cancelInvoice(id, typeof body.reason === "string" ? body.reason : ""),
        });
      default:
        throw new HttpError(400, "action", "Ação inválida");
    }
  } catch (error) {
    return jsonError(error);
  }
}
