import { Metadata } from "next";
import LegalContent from "@/app/_components/legal/legalContent/legalContent";

export const metadata: Metadata = {
  title: "HARU — Termos de uso",
  description:
    "Termos de uso da HARU: pedidos, pagamento, frete, entrega, trocas, uso dos produtos e privacidade.",
};

export default function TermsOfUse() {
  return <LegalContent kind="terms" />;
}
