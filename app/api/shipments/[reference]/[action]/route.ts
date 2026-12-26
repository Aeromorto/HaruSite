import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { HttpError, jsonError } from "@/app/_lib/http";
import { originOk } from "@/app/_lib/pay";
import {
  buyShipment,
  cancelShipment,
  generateShipment,
  printShipment,
  resetShipment,
  syncShipment,
} from "@/app/_lib/shipments";

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string; action: string }> },
) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { reference, action } = await context.params;
  try {
    switch (action) {
      case "buy":
        return NextResponse.json({ ok: true, shipment: await buyShipment(reference) });
      case "generate":
        return NextResponse.json({ ok: true, shipment: await generateShipment(reference) });
      case "print":
        return NextResponse.json({ ok: true, ...(await printShipment(reference)) });
      case "sync":
        return NextResponse.json({ ok: true, shipment: await syncShipment(reference) });
      case "cancel": {
        const body = (await request.json().catch(() => null)) as { description?: unknown } | null;
        const description =
          typeof body?.description === "string" && body.description.trim()
            ? body.description.trim().slice(0, 300)
            : undefined;
        return NextResponse.json({
          ok: true,
          shipment: await cancelShipment(reference, description),
        });
      }
      case "reset":
        await resetShipment(reference);
        return NextResponse.json({ ok: true });
      default:
        throw new HttpError(404, "action", "Ação inválida");
    }
  } catch (error) {
    return jsonError(error);
  }
}
