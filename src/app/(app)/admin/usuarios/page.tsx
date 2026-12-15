"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search, Shield, ShieldOff, Trash2, UserCheck } from "lucide-react";
import { useProfile } from "@/components/profile-context";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { formatPhoneBR, whatsappLink } from "@/lib/utils";

export default function AdminUsersPage() {
  const me = useProfile();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    setProfiles((data ?? []) as Profile[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function approve(profile: Profile) {
    setBusyId(profile.id);
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ is_approved: true })
      .eq("id", profile.id);
    setBusyId(null);
    if (error) {
      setMessage("Não foi possível liberar o cadastro.");
      return;
    }
    setMessage(`${profile.full_name} liberado.`);
    load();
  }

  async function remove(profile: Profile) {
    if (!window.confirm(`Remover o cadastro de ${profile.full_name}?`)) return;
    setBusyId(profile.id);
    const supabase = createClient();
    const { error } = await supabase.from("profiles").delete().eq("id", profile.id);
    setBusyId(null);
    if (error) {
      setMessage("Não foi possível remover. O usuário pode ter reservas registradas.");
      return;
    }
    setMessage("Cadastro removido.");
    load();
  }

  async function toggleAdmin(profile: Profile) {
    const nextRole = profile.role === "admin" ? "user" : "admin";
    if (
      nextRole === "user" &&
      !window.confirm(`Remover privilégios de administrador de ${profile.full_name}?`)
    ) {
      return;
    }
    setBusyId(profile.id);
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ role: nextRole, is_approved: true })
      .eq("id", profile.id);
    setBusyId(null);
    if (error) {
      setMessage("Não foi possível alterar a permissão.");
      return;
    }
    setMessage(
      nextRole === "admin"
        ? `${profile.full_name} agora é administrador.`
        : `${profile.full_name} voltou a ser membro.`,
    );
    load();
  }

  const pending = useMemo(() => profiles.filter((profile) => !profile.is_approved), [profiles]);
  const approved = useMemo(() => {
    const term = search.trim().toLowerCase();
    return profiles
      .filter((profile) => profile.is_approved)
      .filter(
        (profile) =>
          !term ||
          profile.full_name.toLowerCase().includes(term) ||
          (profile.email ?? "").toLowerCase().includes(term),
      );
  }, [profiles, search]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Usuários</h1>
        <p className="text-sm text-slate-500">
          Libere cadastros e defina quem pode administrar o sistema.
        </p>
      </div>

      {message && (
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{message}</p>
      )}

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <UserCheck className="h-4 w-4 text-amber-600" /> Cadastros aguardando liberação
          {pending.length > 0 && (
            <span className="chip bg-amber-100 text-amber-800">{pending.length}</span>
          )}
        </h2>

        <div className="mt-3 space-y-2">
          {loading && <Loader2 className="h-5 w-5 animate-spin text-slate-300" />}
          {!loading && pending.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
              Nenhum cadastro pendente.
            </p>
          )}
          {pending.map((profile) => (
            <div
              key={profile.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{profile.full_name}</p>
                <p className="truncate text-xs text-slate-500">
                  {profile.email} · {formatPhoneBR(profile.phone ?? "")}
                </p>
                <p className="text-[11px] text-slate-400">
                  Solicitado em {new Date(profile.created_at).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <div className="flex gap-2">
                {profile.phone && (
                  <a
                    href={whatsappLink(
                      profile.phone,
                      `Olá, ${profile.full_name}! Seu cadastro no aplicativo de reservas do Espaço CEREJA foi aprovado. Acesse com seu e-mail.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn px-3 py-2 text-xs text-white"
                    style={{ backgroundColor: "#25D366" }}
                  >
                    Avisar
                  </a>
                )}
                <button
                  type="button"
                  className="btn-primary px-3 py-2 text-xs"
                  onClick={() => approve(profile)}
                  disabled={busyId === profile.id}
                >
                  {busyId === profile.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Liberar
                </button>
                <button
                  type="button"
                  className="btn px-3 py-2 text-xs text-cherry-600 ring-1 ring-cherry-200"
                  onClick={() => remove(profile)}
                  disabled={busyId === profile.id}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Membros e administradores</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input py-2 pl-9 text-sm"
              placeholder="Buscar por nome ou e-mail"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-3 divide-y divide-slate-100">
          {approved.map((profile) => (
            <div key={profile.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                {profile.full_name
                  .split(" ")
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase())
                  .join("")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">
                  {profile.full_name}
                  {profile.id === me.id && (
                    <span className="ml-2 text-[11px] text-slate-400">(você)</span>
                  )}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {profile.email} · {formatPhoneBR(profile.phone ?? "")}
                </p>
              </div>
              {profile.role === "admin" ? (
                <span className="chip bg-brand-50 text-brand-700">
                  <Shield className="h-3 w-3" /> Admin
                </span>
              ) : (
                <span className="chip bg-slate-100 text-slate-500">Membro</span>
              )}
              <button
                type="button"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                onClick={() => toggleAdmin(profile)}
                disabled={busyId === profile.id}
                title={profile.role === "admin" ? "Remover admin" : "Tornar admin"}
              >
                {profile.role === "admin" ? (
                  <ShieldOff className="h-4 w-4" />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
              </button>
            </div>
          ))}
          {approved.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">Nenhum usuário encontrado.</p>
          )}
        </div>
      </section>
    </div>
  );
}
