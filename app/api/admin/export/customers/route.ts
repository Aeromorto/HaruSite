import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { csvResponse } from "@/app/_lib/csv";
import { jsonError } from "@/app/_lib/http";
import { listCustomersForExport } from "@/app/_lib/store";

export async function GET(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    const q = request.nextUrl.searchParams.get("q") || "";
    const customers = await listCustomersForExport(q);
    const rows = customers.map((customer) => [
      customer.email,
      customer.name,
      customer.whatsapp,
      customer.ordersCount,
      customer.paidOrders,
      (customer.totalSpentCents / 100).toFixed(2).replace(".", ","),
      customer.lastOrderAt,
      customer.createdAt,
    ]);
    return csvResponse(
      "clientes-haru.csv",
      ["email", "nome", "whatsapp", "pedidos", "pedidos_pagos", "total_gasto", "ultimo_pedido", "cadastrado_em"],
      rows,
    );
  } catch (error) {
    return jsonError(error);
  }
}
