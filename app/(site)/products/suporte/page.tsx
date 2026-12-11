import { redirect } from "next/navigation";

/** O suporte de pedra saiu de venda na V6.2. */
export default function RetiredStand() {
  redirect("/#store");
}
