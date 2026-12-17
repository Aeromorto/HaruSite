import { NextResponse } from "next/server";
import {
  getCustomerCart,
  profileFromCustomer,
  updateCustomerProfile,
  type ProfileInput,
} from "@/app/_lib/customers";
import { currentCustomerSession } from "@/app/_lib/customerSession";
import { originOk } from "@/app/_lib/pay";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json(
      { ok: false, error: "origin" },
      { status: 403, headers: NO_STORE },
    );
  }
  try {
    const session = await currentCustomerSession();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "auth" },
        { status: 401, headers: NO_STORE },
      );
    }
    const cart = await getCustomerCart(session.customer.id);
    return NextResponse.json(
      { ok: true, profile: profileFromCustomer(session.customer), cart },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error("Falha ao carregar conta do cliente:", error);
    return NextResponse.json(
      { ok: false, error: "server" },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function PUT(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const data = (await request.json().catch(() => null)) as ProfileInput | null;
  if (!data || typeof data !== "object") {
    return NextResponse.json({ ok: false, error: "profile" }, { status: 400 });
  }
  try {
    const session = await currentCustomerSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "auth" }, { status: 401 });
    }
    const customer = await updateCustomerProfile(session.customer.id, data);
    if (!customer) {
      return NextResponse.json({ ok: false, error: "auth" }, { status: 401 });
    }
    return NextResponse.json({ ok: true, profile: profileFromCustomer(customer) });
  } catch (error) {
    console.error("Falha ao salvar perfil do cliente:", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
