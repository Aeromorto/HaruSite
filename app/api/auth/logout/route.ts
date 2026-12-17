import { NextResponse } from "next/server";
import { deleteCustomerSession } from "@/app/_lib/customers";
import { clearCustomerCookie, readCustomerToken } from "@/app/_lib/customerSession";
import { originOk } from "@/app/_lib/pay";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  try {
    const token = await readCustomerToken();
    if (token) await deleteCustomerSession(token);
  } catch (error) {
    console.error("Falha ao encerrar sessão do cliente:", error);
  }
  const response = NextResponse.json({ ok: true });
  clearCustomerCookie(response);
  return response;
}
