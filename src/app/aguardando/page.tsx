import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { Logo } from "@/components/Logo";
import { LogoutButton } from "@/components/LogoutButton";
import { createClient } from "@/lib/supabase/server";
import { formatDateTimeBR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function WaitingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, is_approved, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) redirect("/login");
  if (profile.is_approved || profile.role === "admin") redirect("/agenda");

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-5 py-10">
      <div className="card w-full max-w-md p-6 text-center">
        <Logo className="mx-auto max-h-20" />
        <div className="mx-auto mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
          <Clock className="h-7 w-7 text-amber-700" />
        </div>
        <h1 className="mt-4 text-xl font-semibold">Cadastro em análise</h1>
        <p className="mt-2 text-sm text-slate-600">
          Olá, {profile.full_name?.split(" ")[0] || "irmão(ã)"}. Seu cadastro foi enviado em{" "}
          {formatDateTimeBR(profile.created_at)} e aguarda a liberação de um administrador.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Você recebe a liberação pelo WhatsApp ou pode tentar entrar novamente mais tarde.
        </p>
        <div className="mt-6">
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
