"use client";

import { useState } from "react";
import { SHIPPING_LABEL } from "./adminChrome";

export default function ShippingForm({ id, current }: { id: string; current: string }) {
  const [status, setStatus] = useState(current);
  const [note, setNote] = useState("");

  async function save() {
    setNote("");
    const response = await fetch(`/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shippingStatus: status }),
    });
    setNote(response.ok ? "Envio atualizado." : "Não foi possível salvar.");
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Envio
        <select className="select select-bordered bg-white" value={status} onChange={(event) => setStatus(event.target.value)}>
          {Object.entries(SHIPPING_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="btn bg-olive-deep text-white" onClick={save}>
        Salvar
      </button>
      {note && <p className="text-sm">{note}</p>}
    </div>
  );
}
