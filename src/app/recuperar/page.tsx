"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function RecuperarPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/redefinir-senha`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    setLoading(false);
    if (resetError) {
      setError("Não foi possível enviar o pedido agora. Tente de novo em alguns minutos.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="card p-6">
          <h1 className="text-lg font-semibold text-brand-900">Esqueci minha senha</h1>
          <p className="mt-1 text-sm text-slate-500">
            Informe o e-mail do seu cadastro. Enviaremos um link para você criar uma nova senha.
          </p>

          {sent ? (
            <div className="mt-5 space-y-4">
              <div className="flex gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Se este e-mail estiver cadastrado, você receberá uma mensagem com o link para
                  redefinir a senha. Confira também a caixa de spam. O link vale por pouco tempo.
                </p>
              </div>
              <p className="text-xs text-slate-500">
                Não chegou? Aguarde alguns minutos, porque o envio de e-mails tem limite. Se não
                resolver, peça a um administrador da igreja para redefinir sua senha pelo painel.
              </p>
              <Link href="/login" className="btn-secondary w-full">
                Voltar ao login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-3">
              <label className="label" htmlFor="email">
                E-mail
              </label>
              <input
                id="email"
                type="email"
                className="input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {error && <p className="text-xs text-cherry-700">{error}</p>}
              <button type="submit" className="btn-primary w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Enviar link
              </button>
              <Link href="/login" className="flex items-center justify-center gap-1 pt-2 text-xs text-slate-500">
                <ArrowLeft className="h-3.5 w-3.5" /> Voltar
              </Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
