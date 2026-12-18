import { after, NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { originOk } from "@/app/_lib/pay";
import { findOrderById, updateShippingStatus } from "@/app/_lib/store";
import { sendOrderEmail } from "@/app/_lib/email";
import { findShipment } from "@/app/_lib/shipments";

const SHIPPING = new Set(["pending", "preparing", "shipped", "delivered", "cancelled"]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { id } = await context.params;
  const data = (await request.json().catch(() => null)) as { shippingStatus?: unknown } | null;
  const shippingStatus = String(data?.shippingStatus || "");
  if (!SHIPPING.has(shippingStatus)) {
    return NextResponse.json({ ok: false, error: "status" }, { status: 400 });
  }
  try {
    const updated = await updateShippingStatus(id, shippingStatus);
    if (!updated) return NextResponse.json({ ok: false }, { status: 404 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  if (shippingStatus === "shipped") {
    // E-mail de envio é best-effort: o status já está gravado.
    after(async () => {
      try {
        const order = await findOrderById(id);
        if (!order) return;
        let tracking: string | null = null;
        try {
          tracking = (await findShipment(order.reference)).tracking;
        } catch {
          /* pedido ainda sem etiqueta no Melhor Envio */
        }
        await sendOrderEmail("shipped", order, { tracking });
      } catch (error) {
        console.error("Falha ao enviar e-mail de pedido enviado:", error);
      }
    });
  }
  return NextResponse.json({ ok: true, shippingStatus });
}
