import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { jsonError } from "@/app/_lib/http";
import { authorizeUrl } from "@/app/_lib/melhor-envio";
import { originOk } from "@/app/_lib/pay";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, url: await authorizeUrl() });
  } catch (error) {
    return jsonError(error);
  }
}
