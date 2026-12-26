"use client";

import { useState } from "react";
import { SHIPPING_LABEL } from "./adminChrome";

export default function ShippingForm({ id, current }: { id: string; current: string }) {
  const [status, setStatus] = useState(current);
  const [note, setNote] = useState("");

  async function patch(override: boolean) {
    return fetch(`/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shippingStatus: status, override }),
    });
  }

  async function save() {
    setNote("");
    try {
      let response = await patch(false);
      if (response.status === 409) {
        const data = (await response.json().catch(() => null)) as { detail?: string } | null;
        if (!window.confirm(data?.detail || "Confirmar alteração mesmo assim?")) return;
        response = await patch(true);
      }
      if (response.ok) {
        setNote("Envio atualizado.");
      } else {
        const data = (await response.json().catch(() => null)) as { detail?: string } | null;
        setNote(data?.detail || "Não foi possível salvar.");
      }
    } catch {
      setNote("Falha de conexão com o servidor.");
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="flex w-full flex-col gap-1 text-xs uppercase tracking-wider text-muted sm:w-auto">
        Status do envio
        <select
          className="select select-bordered select-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text sm:w-auto"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {Object.entries(SHIPPING_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="btn btn-sm bg-olive-deep text-xs font-light uppercase tracking-widest text-white hover:bg-forest"
        onClick={save}
      >
        Salvar envio
      </button>
      {note && <p className="text-sm text-muted">{note}</p>}
    </div>
  );
}
