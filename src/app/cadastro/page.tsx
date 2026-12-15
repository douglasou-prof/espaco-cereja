"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { DeveloperCard } from "@/components/DeveloperCard";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/client";
import { formatPhoneBR, onlyDigits } from "@/lib/utils";

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("As senhas não conferem.");
      return;
    }
    if (onlyDigits(phone).length < 10) {
      setError("Informe o telefone com DDD.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          phone: onlyDigits(phone),
        },
      },
    });

    if (signUpError) {
      setError(
        signUpError.message.toLowerCase().includes("already")
          ? "Já existe uma conta com este e-mail."
          : "Não foi possível concluir o cadastro. Tente novamente.",
      );
      setLoading(false);
      return;
    }

    if (data.session) {
      router.push("/aguardando");
      router.refresh();
      return;
    }

    setLoading(false);
    setError("Cadastro enviado. Verifique o e-mail de confirmação para entrar.");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-slate-50 px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo className="max-h-20" />
          <h1 className="mt-4 text-xl font-semibold text-brand-950">Criar conta</h1>
          <p className="mt-1 text-sm text-slate-500">
            O cadastro é liberado por um administrador da igreja.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-4 p-5">
          <div>
            <label className="label" htmlFor="name">
              Nome completo
            </label>
            <input
              id="name"
              className="input"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Seu nome"
            />
          </div>

          <div>
            <label className="label" htmlFor="phone">
              Telefone / WhatsApp
            </label>
            <input
              id="phone"
              className="input"
              required
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
              placeholder="(44) 99999-9999"
            />
          </div>

          <div>
            <label className="label" htmlFor="email">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              className="input"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seunome@email.com"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="password">
                Senha
              </label>
              <input
                id="password"
                type="password"
                className="input"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="confirm">
                Repetir senha
              </label>
              <input
                id="confirm"
                type="password"
                className="input"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Enviar cadastro
          </button>

          <p className="text-center text-xs text-slate-500">
            Ao enviar, seu cadastro fica em análise até um administrador liberar o acesso.
          </p>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Já tem conta?{" "}
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Entrar
          </Link>
        </p>

        <details className="mt-6 group">
          <summary className="cursor-pointer list-none rounded-xl bg-white px-4 py-3 text-center text-sm font-semibold text-brand-700 ring-1 ring-slate-200 hover:bg-brand-50">
            Quem desenvolveu este sistema? (ver informações completas)
          </summary>
          <div className="mt-3">
            <DeveloperCard />
          </div>
        </details>
      </div>
    </div>
  );
}
