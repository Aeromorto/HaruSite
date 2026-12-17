import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { findCustomerSession, SESSION_DAYS, type CustomerSession } from "./customers";

export const CUSTOMER_COOKIE = "haru_sessao";

const COOKIE_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

export async function readCustomerToken(): Promise<string> {
  const jar = await cookies();
  return jar.get(CUSTOMER_COOKIE)?.value || "";
}

export async function currentCustomerSession(): Promise<CustomerSession | null> {
  const token = await readCustomerToken();
  if (!token) return null;
  return findCustomerSession(token);
}

export function setCustomerCookie(response: NextResponse, token: string) {
  response.cookies.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

export function clearCustomerCookie(response: NextResponse) {
  response.cookies.set(CUSTOMER_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
