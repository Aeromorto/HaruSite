import { NextResponse } from "next/server";
import { saveCustomerCart } from "@/app/_lib/customers";
import { currentCustomerSession } from "@/app/_lib/customerSession";
import { originOk } from "@/app/_lib/pay";

export async function PUT(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const data = (await request.json().catch(() => null)) as { items?: unknown } | null;
  if (!data || !Array.isArray(data.items)) {
    return NextResponse.json({ ok: false, error: "cart" }, { status: 400 });
  }
  try {
    const session = await currentCustomerSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "auth" }, { status: 401 });
    }
    const cart = await saveCustomerCart(session.customer.id, data.items);
    return NextResponse.json({ ok: true, cart });
  } catch (error) {
    console.error("Falha ao salvar carrinho do cliente:", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
