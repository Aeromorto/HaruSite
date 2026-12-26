"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Action = "buy" | "generate" | "print" | "sync" | "cancel" | "reset";

const LABEL: Record<Action, string> = {
  buy: "Comprar etiqueta",
  generate: "Gerar etiqueta",
  print: "Imprimir",
  sync: "Sincronizar status",
  cancel: "Cancelar etiqueta",
  reset: "Liberar nova tentativa",
};

export default function ShipmentActions({
  reference,
  status,
  hasId,
}: {
  reference: string;
  status: string;
  hasId: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [printUrl, setPrintUrl] = useState("");

  async function run(action: Action) {
    if (action === "buy" && !window.confirm("Comprar a etiqueta e debitar o saldo da carteira?")) {
      return;
    }
    if (action === "cancel" && !window.confirm("Cancelar esta etiqueta no Melhor Envio?")) {
      return;
    }
    if (
      action === "reset" &&
      !window.confirm(
        "Liberar uma nova tentativa de envio? Antes confira no painel do Melhor Envio se nenhum carrinho ou etiqueta foi criado, para evitar duplicidade.",
      )
    ) {
      return;
    }
    setBusy(action);
    setNote("");
    setPrintUrl("");
    try {
      const response = await fetch(`/api/shipments/${encodeURIComponent(reference)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: action === "cancel" ? JSON.stringify({}) : undefined,
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        error?: string;
        detail?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setNote(data?.detail || data?.error || "Não foi possível concluir a ação.");
        return;
      }
      if (action === "print" && data.url) {
        setPrintUrl(data.url);
        setNote("Link de impressão gerado.");
      } else {
        setNote(`${LABEL[action]}: concluído.`);
      }
      router.refresh();
    } catch {
      setNote("Falha de conexão com o servidor.");
    } finally {
      setBusy(null);
    }
  }

  const terminal = ["delivered", "canceled", "cancelled"].includes(status);
  const actions: Action[] = [];
  if (status === "creating" || status === "unknown") {
    // Sem ID remoto só resta liberar a linha local após conferir o Melhor Envio;
    // com ID, a sincronização consegue reconciliar o estado real.
    if (hasId) actions.push("sync");
    else actions.push("reset");
  } else {
    if (status === "cart") actions.push("buy");
    if (status === "released") actions.push("generate");
    if (["generated", "posted", "paused", "suspended", "undelivered", "delivered"].includes(status)) {
      actions.push("print");
    }
    actions.push("sync");
    if (!terminal) actions.push("cancel");
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action}
            type="button"
            disabled={busy != null}
            onClick={() => run(action)}
            className={`btn btn-sm text-xs font-light uppercase tracking-widest ${
              action === "buy" || action === "cancel" || action === "reset"
                ? "bg-olive-deep text-white hover:bg-forest"
                : "border-black/15 bg-white/70 text-olive-deep hover:bg-cream"
            }`}
          >
            {busy === action ? "Aguarde…" : LABEL[action]}
          </button>
        ))}
      </div>
      {printUrl && (
        <a
          href={printUrl}
          target="_blank"
          rel="noreferrer"
          className="w-fit text-sm text-olive-deep underline underline-offset-4"
        >
          Abrir etiqueta para impressão
        </a>
      )}
      {note && <p className="text-sm text-muted">{note}</p>}
    </div>
  );
}
