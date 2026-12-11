"use client";

import { useState } from "react";

export default function AdminLoginPage() {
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
    window.location.href = "/admin";
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 bg-ivory px-6 text-text">
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Admin HARU</h1>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <label className="flex flex-col gap-1 text-sm">
          Senha
          <input
            className="input input-bordered bg-white"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <p className="text-sm">{error}</p>}
        <button className="btn bg-olive-deep text-white" type="submit">
          Entrar
        </button>
      </form>
    </main>
  );
}
