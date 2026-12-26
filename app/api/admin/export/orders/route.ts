import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { csvResponse } from "@/app/_lib/csv";
import { jsonError } from "@/app/_lib/http";
import { listOrdersForExport } from "@/app/_lib/store";

export async function GET(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    const p = request.nextUrl.searchParams;
    const orders = await listOrdersForExport({
      q: p.get("q") || "",
      paymentStatus: p.get("payment") || "",
      shippingStatus: p.get("shipping") || "",
      from: p.get("from") || "",
      to: p.get("to") || "",
    });
    const rows = orders.map((order) => {
      let items = "";
      let address = "";
      try {
        const parsed = JSON.parse(order.itemsJson) as { title?: string; quantity?: number }[];
        items = parsed.map((item) => `${item.title || "?"} x${item.quantity || 0}`).join(" | ");
      } catch {
        items = "";
      }
      try {
        const parsed = JSON.parse(order.addressJson) as Record<string, string>;
        address = [parsed.street, parsed.number, parsed.complement, parsed.district, parsed.city, parsed.uf, parsed.cep]
          .filter(Boolean)
          .join(", ");
      } catch {
        address = "";
      }
      return [
        order.reference,
        order.createdAt,
        order.name,
        order.email,
        order.whatsapp,
        order.paymentStatus,
        order.shippingStatus,
        (order.totalCents / 100).toFixed(2).replace(".", ","),
        order.coupon,
        order.live ? "producao" : "teste",
        items,
        address,
      ];
    });
    return csvResponse(
      "pedidos-haru.csv",
      [
        "referencia",
        "criado_em",
        "nome",
        "email",
        "whatsapp",
        "pagamento",
        "envio",
        "total",
        "cupom",
        "ambiente",
        "itens",
        "endereco",
      ],
      rows,
    );
  } catch (error) {
    return jsonError(error);
  }
}
