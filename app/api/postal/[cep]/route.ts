import { NextResponse } from "next/server";
import { jsonError } from "@/app/_lib/http";
import { lookupCep } from "@/app/_lib/postal";

export async function GET(_request: Request, context: { params: Promise<{ cep: string }> }) {
  const { cep } = await context.params;
  try {
    const address = await lookupCep(cep);
    return NextResponse.json({ ok: true, ...address });
  } catch (error) {
    return jsonError(error);
  }
}
