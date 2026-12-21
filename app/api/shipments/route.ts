import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { HttpError, jsonError } from "@/app/_lib/http";
import { originOk } from "@/app/_lib/pay";
import { createShipment, type Recipient } from "@/app/_lib/shipments";
import { validateQuoteItems } from "@/app/_lib/shipping";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function text(value: unknown, min: number, max: number, field: string): string {
  const result = String(value ?? "").trim();
  if (result.length < min || result.length > max) {
    throw new HttpError(400, field, "Campo inválido");
  }
  return result;
}

function optionalText(value: unknown, max: number): string | undefined {
  if (value == null || value === "") return undefined;
  const result = String(value).trim();
  if (result.length > max) throw new HttpError(400, "recipient", "Campo inválido");
  return result;
}

function recipient(raw: unknown): Recipient {
  const src = record(raw);
  const name = text(src.name, 2, 100, "to.name");
  const document = String(src.document ?? "").replace(/\D/g, "");
  const companyDocument = String(src.companyDocument ?? src.company_document ?? "").replace(/\D/g, "");
  if (companyDocument) {
    if (!/^\d{14}$/.test(companyDocument)) {
      throw new HttpError(400, "to.companyDocument", "CNPJ inválido");
    }
  } else if (!/^\d{11}$/.test(document)) {
    throw new HttpError(400, "to.document", "Documento inválido");
  }
  const stateRegister = optionalText(src.stateRegister ?? src.state_register, 30);
  const phoneRaw = String(src.phone ?? "").replace(/\D/g, "");
  if (phoneRaw && !/^\d{10,11}$/.test(phoneRaw)) {
    throw new HttpError(400, "to.phone", "Telefone inválido");
  }
  const email = optionalText(src.email, 180);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new HttpError(400, "to.email", "E-mail inválido");
  }
  const cep = String(src.cep ?? "").replace(/\D/g, "");
  if (!/^\d{8}$/.test(cep)) throw new HttpError(400, "to.cep", "CEP inválido");
  const uf = String(src.uf ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) throw new HttpError(400, "to.uf", "UF inválida");
  return {
    name,
    document,
    companyDocument: companyDocument || undefined,
    stateRegister,
    phone: phoneRaw || undefined,
    email,
    address: text(src.address, 1, 120, "to.address"),
    number: text(src.number, 1, 20, "to.number"),
    complement: optionalText(src.complement, 80),
    district: text(src.district, 1, 80, "to.district"),
    city: text(src.city, 1, 80, "to.city"),
    uf,
    cep,
  };
}

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const data = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) return NextResponse.json({ ok: false, error: "json" }, { status: 400 });
  try {
    const reference = String(data.reference ?? "");
    if (!/^[A-Za-z0-9-]{1,60}$/.test(reference)) {
      throw new HttpError(400, "reference", "Referência inválida");
    }
    const serviceId = Number(data.serviceId);
    if (!Number.isInteger(serviceId) || serviceId < 1) {
      throw new HttpError(400, "serviceId", "Serviço inválido");
    }
    const to = recipient(data.to);
    const items = validateQuoteItems(data.items);
    const invoiceKey = data.invoiceKey == null || data.invoiceKey === ""
      ? undefined
      : String(data.invoiceKey);
    if (invoiceKey && !/^\d{44}$/.test(invoiceKey)) {
      throw new HttpError(400, "invoiceKey", "Chave da nota inválida");
    }
    if (data.nonCommercial != null && typeof data.nonCommercial !== "boolean") {
      throw new HttpError(400, "nonCommercial", "Campo inválido");
    }
    const shipment = await createShipment(
      reference,
      String(serviceId),
      to,
      items,
      {
        invoiceKey,
        nonCommercial: typeof data.nonCommercial === "boolean" ? data.nonCommercial : undefined,
      },
    );
    return NextResponse.json({ ok: true, shipment });
  } catch (error) {
    return jsonError(error);
  }
}
