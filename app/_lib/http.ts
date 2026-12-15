import { NextResponse } from "next/server";

export class HttpError extends Error {
  status: number;
  code: string;
  detail: unknown;

  constructor(status: number, code: string, detail: unknown = "") {
    super(code);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export function errorBody(error: HttpError) {
  return {
    ok: false,
    error: error.code,
    ...(error.detail ? { detail: error.detail } : {}),
  };
}

export function jsonError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json(errorBody(error), { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
}
