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
    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-ivory px-4 py-10 text-text">
      <div className="w-full max-w-sm border border-black/10 bg-white/50 p-6 shadow-sm sm:p-8">
        <p className="text-xs uppercase tracking-[0.25em] text-muted">Painel administrativo</p>
        <h1 className="mt-2 font-[Cormorant_Garamond_Variable] text-4xl font-medium text-olive-deep sm:text-5xl">
          Admin HARU
        </h1>
        <form className="mt-6 flex flex-col gap-4" onSubmit={submit}>
          <label className="flex flex-col gap-1.5 text-sm">
            Senha
            <input
              className="input input-bordered w-full bg-white/80"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoFocus
            />
          </label>
          {error && <p className="alert alert-error py-2 text-sm">{error}</p>}
          <button
            type="submit"
            className="btn w-full bg-olive-deep text-xs font-light uppercase tracking-widest text-white hover:bg-forest"
          >
            Entrar
          </button>
        </form>
      </div>
    </main>
  );
}
