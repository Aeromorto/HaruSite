"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!response.ok) {
      setError(response.status === 503 ? "Defina ADMIN_PASSWORD e ADMIN_SESSION_SECRET no .env." : "Senha incorreta.");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <main className="admin-login">
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Admin HARU</h1>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <label className="flex flex-col gap-1 text-sm">
          Senha
          <input
            className=""
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <p className="text-sm">{error}</p>}
        <button type="submit">
          Entrar
        </button>
      </form>
    </main>
  );
}
