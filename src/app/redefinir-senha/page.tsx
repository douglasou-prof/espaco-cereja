"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function RedefinirSenhaPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    // O link enviado pelo Supabase traz o acesso na URL; a sessão é detectada automaticamente.
    supabase.auth.getSession().then(({ data }) => {
      setReady(Boolean(data.session));
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setReady(true);
        setLoading(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) return setError("A senha deve ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As senhas não conferem.");
    setSaving(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError("Não foi possível salvar a nova senha. Peça um novo link.");
      return;
    }
    setDone(true);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="card p-6">
          <h1 className="text-lg font-semibold text-brand-900">Criar nova senha</h1>
          {loading ? (
            <div className="flex h-24 items-center justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : done ? (
            <div className="mt-4 space-y-3">
              <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                Senha alterada. Agora você já pode entrar no aplicativo com a nova senha.
              </p>
              <Link href="/login" className="btn-primary w-full">
                Entrar
              </Link>
            </div>
          ) : !ready ? (
            <div className="mt-4 space-y-3">
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                O link é inválido ou expirou. Peça um novo link ou fale com um administrador.
              </p>
              <Link href="/recuperar" className="btn-primary w-full">
                Pedir novo link
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <label className="label" htmlFor="password">
                Nova senha (mínimo 8 caracteres)
              </label>
              <input
                id="password"
                type="password"
                className="input"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <label className="label" htmlFor="confirm">
                Repita a senha
              </label>
              <input
                id="confirm"
                type="password"
                className="input"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
              {error && <p className="text-xs text-cherry-700">{error}</p>}
              <button type="submit" className="btn-primary w-full" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar senha
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
