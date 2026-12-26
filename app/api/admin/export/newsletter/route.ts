import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { csvResponse } from "@/app/_lib/csv";
import { jsonError } from "@/app/_lib/http";
import { listNewsletterForExport } from "@/app/_lib/store";

export async function GET(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    const p = request.nextUrl.searchParams;
    const signups = await listNewsletterForExport({
      q: p.get("q") || "",
      status: p.get("status") || "",
    });
    const rows = signups.map((signup) => [
      signup.email,
      signup.status,
      signup.lang,
      signup.createdAt,
      signup.confirmedAt,
    ]);
    return csvResponse(
      "newsletter-haru.csv",
      ["email", "status", "idioma", "inscrito_em", "confirmado_em"],
      rows,
    );
  } catch (error) {
    return jsonError(error);
  }
}
