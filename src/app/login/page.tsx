"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError(
        signInError.message.toLowerCase().includes("invalid")
          ? "E-mail ou senha incorretos."
          : "Não foi possível entrar. Tente novamente.",
      );
      setLoading(false);
      return;
    }

    router.push("/agenda");
    router.refresh();
  }

  return (
    <div className="flex flex-1 flex-col bg-slate-50 md:flex-row">
      <div className="hidden flex-col justify-between bg-brand-900 p-10 text-white md:flex md:w-[45%]">
        <div className="rounded-2xl bg-white p-4">
          <Logo className="max-h-28" />
        </div>
        <div>
          <div className="mb-4 h-1 w-16 rounded-full bg-white/70" />
          <h1 className="text-3xl font-semibold leading-tight text-white">
            Gestão de Espaços
            <span className="mt-1 block text-xl font-medium text-brand-100">— Espaço CEREJA</span>
          </h1>
          <p className="mt-4 max-w-sm text-sm text-brand-100">
            Organização, transparência e agilidade no agendamento de atividades, eventos e
            encontros da nossa igreja.
          </p>
        </div>
        <p className="text-xs text-brand-200">
          Igreja Adventista do Sétimo Dia · Assis Chateaubriand, PR
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center text-center md:hidden">
            <Logo className="max-h-24" />
            <h1 className="mt-4 text-lg font-semibold text-brand-900">Espaço CEREJA</h1>
            <p className="text-sm text-slate-500">Reserva de espaços da igreja</p>
          </div>

          <h2 className="text-2xl font-semibold text-brand-950">Entrar</h2>
          <p className="mt-1 text-sm text-slate-500">Use o e-mail e a senha do seu cadastro.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="email">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  className="input pl-11"
                  placeholder="seunome@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="password">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  className="input pl-11 pr-11"
                  placeholder="Sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-3.5 text-slate-400"
                  aria-label="Mostrar senha"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>
            )}

            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Entrar
            </button>
          </form>

          <p className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-center text-xs">
            <Link href="/recuperar" className="font-medium text-slate-500 hover:text-brand-700">
              Esqueci minha senha
            </Link>
            <Link href="/agenda-publica" className="font-medium text-slate-500 hover:text-brand-700">
              Ver agenda pública
            </Link>
          </p>

          <p className="mt-4 text-center text-sm text-slate-600">
            Ainda não tem cadastro?{" "}
            <Link href="/cadastro" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              Criar conta
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
