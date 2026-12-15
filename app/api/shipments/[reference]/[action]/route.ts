import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { HttpError, jsonError } from "@/app/_lib/http";
import {
  buyShipment,
  generateShipment,
  printShipment,
  syncShipment,
} from "@/app/_lib/shipments";

export async function POST(
  _request: Request,
  context: { params: Promise<{ reference: string; action: string }> },
) {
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
      default:
        throw new HttpError(404, "action", "Ação inválida");
    }
  } catch (error) {
    return jsonError(error);
  }
}
