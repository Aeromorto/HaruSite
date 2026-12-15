import { Metadata } from "next";
import LegalContent from "@/app/_components/legal/legalContent/legalContent";

export const metadata: Metadata = {
  title: "HARU — Política de privacidade",
  description:
    "Como a HARU coleta, usa, compartilha e protege dados pessoais, com os direitos da LGPD e o pedido de exclusão.",
};

export default function Privacy() {
  return <LegalContent kind="privacy" />;
}
