import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { jsonError } from "@/app/_lib/http";
import { findShipment } from "@/app/_lib/shipments";

export async function GET(_request: Request, context: { params: Promise<{ reference: string }> }) {
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { reference } = await context.params;
  try {
    return NextResponse.json({ ok: true, shipment: await findShipment(reference) });
  } catch (error) {
    return jsonError(error);
  }
}
