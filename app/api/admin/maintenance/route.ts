import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { purgeExpiredData } from "@/app/_lib/maintenance";
import { originOk } from "@/app/_lib/pay";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403, headers: NO_STORE });
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401, headers: NO_STORE });
  }
  try {
    const purged = await purgeExpiredData();
    return NextResponse.json({ ok: true, purged }, { headers: NO_STORE });
  } catch (error) {
    console.error("Falha no expurgo manual:", error instanceof Error ? error.message : "erro");
    return NextResponse.json({ ok: false, error: "server" }, { status: 500, headers: NO_STORE });
  }
}
