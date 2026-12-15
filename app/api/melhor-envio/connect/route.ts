import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { jsonError } from "@/app/_lib/http";
import { authorizeUrl } from "@/app/_lib/melhor-envio";

export async function POST() {
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, url: await authorizeUrl() });
  } catch (error) {
    return jsonError(error);
  }
}
