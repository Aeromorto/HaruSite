"use client";

import { useI18n } from "@/app/_lib/i18n";

export default function SkipLink() {
  const { t } = useI18n();

  return (
    <a
      className="skip"
      href="#conteudo"
      onClick={() => {
        document.getElementById("conteudo")?.focus({ preventScroll: true });
      }}
    >
      {t("skip")}
    </a>
  );
}
