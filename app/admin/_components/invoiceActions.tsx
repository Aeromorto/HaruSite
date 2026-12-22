"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Action = "emit" | "sync" | "cancel";

export default function InvoiceActions({
  orderId,
  status,
  hasDocument,
}: {
  orderId: string;
  status: string;
  hasDocument: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [document, setDocument] = useState("");

  async function run(action: Action) {
    let reason = "";
    if (action === "emit" && !window.confirm("Emitir a nota fiscal deste pedido?")) return;
    if (action === "cancel") {
      reason = window.prompt("Motivo do cancelamento (mínimo 15 caracteres):") || "";
      if (!reason) return;
    }
    setBusy(action);
    setNote("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/invoice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, document, reason }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setNote(data?.detail || data?.error || "Não foi possível concluir a ação.");
        return;
      }
      setNote(action === "emit" ? "Nota enviada ao NFelo." : "Concluído.");
      router.refresh();
    } catch {
      setNote("Falha de conexão com o servidor.");
    } finally {
      setBusy(null);
    }
  }

  const canEmit = !status || status === "rejected" || status === "error";
  return (
    <div className="flex flex-col gap-2">
      {canEmit && !status ? (
        <label className="flex w-full flex-col gap-1 text-xs uppercase tracking-wider text-muted sm:w-64">
          CPF ou CNPJ do comprador{hasDocument ? "" : " (obrigatório)"}
          <input
            className="input input-bordered input-sm bg-white/80 text-sm normal-case tracking-normal text-text"
            inputMode="numeric"
            placeholder={hasDocument ? "Usa o do pagamento se vazio" : "Somente números"}
            value={document}
            onChange={(event) => setDocument(event.target.value)}
          />
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {canEmit ? (
          <button
            type="button"
            disabled={busy !== null}
            className="btn btn-sm bg-olive-deep text-xs font-light uppercase tracking-widest text-white hover:bg-forest"
            onClick={() => run("emit")}
          >
            {status ? "Reprocessar nota" : "Emitir nota"}
          </button>
        ) : null}
        {status ? (
          <button type="button" disabled={busy !== null} className="btn btn-sm btn-ghost text-xs uppercase tracking-widest" onClick={() => run("sync")}>
            Sincronizar
          </button>
        ) : null}
        {status === "authorized" ? (
          <button type="button" disabled={busy !== null} className="btn btn-sm btn-ghost text-xs uppercase tracking-widest" onClick={() => run("cancel")}>
            Cancelar nota
          </button>
        ) : null}
      </div>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
    </div>
  );
}
