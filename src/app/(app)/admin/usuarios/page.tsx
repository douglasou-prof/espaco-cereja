"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, Loader2, Search, Shield, ShieldOff, Trash2, UserCheck, UserPlus, X } from "lucide-react";
import { useProfile } from "@/components/profile-context";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { formatPhoneBR, onlyDigits, whatsappLink } from "@/lib/utils";

export default function AdminUsersPage() {
  const me = useProfile();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", email: "", phone: "", password: "", role: "user" });
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<Profile | null>(null);
  const [createdUser, setCreatedUser] = useState<{ name: string; email: string; password: string; phone: string } | null>(null);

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

  async function createUser(event: React.FormEvent) {
    event.preventDefault();
    setCreateError(null);
    if (newUser.name.trim().length < 3) return setCreateError("Informe o nome completo.");
    if (!newUser.email.includes("@")) return setCreateError("Informe um e-mail válido.");
    if (newUser.password.length < 8) return setCreateError("A senha provisória precisa ter pelo menos 8 caracteres.");
    if (onlyDigits(newUser.phone).length < 10) return setCreateError("Informe o telefone com DDD.");
    setCreating(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("admin_create_user", {
      p_email: newUser.email.trim().toLowerCase(),
      p_password: newUser.password,
      p_full_name: newUser.name.trim(),
      p_phone: onlyDigits(newUser.phone),
      p_role: newUser.role,
    });
    setCreating(false);
    if (error) {
      setCreateError(error.message.replace(/^.*?:\s*/, "") || "Não foi possível criar o usuário.");
      return;
    }
    setCreatedUser({
      name: newUser.name.trim(),
      email: newUser.email.trim().toLowerCase(),
      password: newUser.password,
      phone: onlyDigits(newUser.phone),
    });
    setNewUser({ name: "", email: "", phone: "", password: "", role: "user" });
    setShowCreate(false);
    setMessage("Usuário criado e já liberado para usar o sistema.");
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <UserPlus className="h-4 w-4 text-brand-700" /> Criar usuário
            </h2>
            <p className="text-xs text-slate-500">
              Cadastre uma pessoa diretamente, sem esperar o pedido dela. Ela entra já liberada.
            </p>
          </div>
          <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => setShowCreate((v) => !v)}>
            <UserPlus className="h-4 w-4" /> {showCreate ? "Fechar" : "Novo usuário"}
          </button>
        </div>

        {createdUser && (
          <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
            <p className="font-semibold">Conta criada: {createdUser.name}</p>
            <p className="mt-1 text-xs">E-mail: <strong>{createdUser.email}</strong></p>
            <p className="text-xs">Senha provisória: <strong>{createdUser.password}</strong></p>
            <p className="mt-1 text-[11px] text-emerald-800">
              Envie estes dados para a pessoa e oriente a trocar a senha depois de entrar.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href={whatsappLink(createdUser.phone, `Olá, ${createdUser.name}! Foi criado o seu acesso ao aplicativo de reservas do Espaço CEREJA.\n\nE-mail: ${createdUser.email}\nSenha provisória: ${createdUser.password}\n\nAcesse em: ${typeof window !== "undefined" ? window.location.origin : ""}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn px-3 py-2 text-xs text-white"
                style={{ backgroundColor: "#25D366" }}
              >
                Enviar por WhatsApp
              </a>
              <button type="button" className="btn px-3 py-2 text-xs" onClick={() => setCreatedUser(null)}>
                Ocultar senha
              </button>
            </div>
          </div>
        )}

        {showCreate && (
          <form onSubmit={createUser} className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-600">
              Nome completo
              <input className="input mt-1" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
            </label>
            <label className="text-xs font-medium text-slate-600">
              E-mail (será o login)
              <input type="email" className="input mt-1" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Telefone / WhatsApp com DDD
              <input inputMode="tel" className="input mt-1" value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: formatPhoneBR(e.target.value) })} required />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Senha provisória (mínimo 8 caracteres)
              <span className="relative mt-1 block">
                <input
                  type={showPassword ? "text" : "password"}
                  className="input pr-10"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  required
                />
                <button type="button" className="absolute right-2 top-2 text-slate-400" onClick={() => setShowPassword((v) => !v)} aria-label="Mostrar senha">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Perfil
              <select className="input mt-1" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                <option value="user">Membro</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
            <div className="flex items-end">
              <button type="submit" className="btn-primary w-full" disabled={creating}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Criar usuário
              </button>
            </div>
            {createError && (
              <p className="rounded-xl bg-cherry-50 px-3 py-2 text-xs text-cherry-700 sm:col-span-2">{createError}</p>
            )}
          </form>
        )}
      </section>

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
                onClick={() => setResetFor(profile)}
                title="Redefinir senha"
              >
                <KeyRound className="h-4 w-4" />
              </button>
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

      {resetFor && <ResetPasswordModal profile={resetFor} onClose={() => setResetFor(null)} />}
    </div>
  );
}

function ResetPasswordModal({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function randomPassword() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let value = "";
    for (let i = 0; i < 10; i += 1) value += chars[Math.floor(Math.random() * chars.length)];
    setPassword(value);
    setShow(true);
  }

  async function save() {
    if (password.length < 8) {
      setError("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("admin_reset_password", {
      p_user_id: profile.id,
      p_password: password,
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message.replace(/^.*?:\s*/, "") || "Não foi possível redefinir a senha.");
      return;
    }
    setDone(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 md:items-center">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold">Redefinir senha</h2>
            <p className="text-xs text-slate-500">
              {profile.full_name} · {profile.email}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {done ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
              Senha redefinida. Envie a nova senha para a pessoa e peça que troque depois no
              aplicativo.
            </p>
            <p className="rounded-xl bg-slate-50 p-3 text-sm">
              Nova senha: <strong>{password}</strong>
            </p>
            {profile.phone && (
              <a
                href={whatsappLink(
                  profile.phone,
                  `Olá, ${profile.full_name}! Sua senha do aplicativo de reservas do Espaço CEREJA foi redefinida pelo administrador.\n\nE-mail: ${profile.email}\nNova senha: ${password}\n\nAcesse em: ${typeof window !== "undefined" ? window.location.origin : ""}`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn w-full text-white"
                style={{ backgroundColor: "#25D366" }}
              >
                Enviar pelo WhatsApp
              </a>
            )}
            <button type="button" className="btn-secondary w-full" onClick={onClose}>
              Fechar
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="label" htmlFor="reset-password">
              Nova senha provisória (mínimo 8 caracteres)
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={show ? "text" : "password"}
                className="input pr-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="absolute right-2 top-2 rounded p-1 text-slate-400 hover:bg-slate-100"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Ocultar senha" : "Mostrar senha"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <button type="button" className="text-xs font-medium text-brand-700" onClick={randomPassword}>
              Gerar senha aleatória
            </button>
            {error && <p className="text-xs text-cherry-700">{error}</p>}
            <div className="flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={onClose}>
                Cancelar
              </button>
              <button type="button" className="btn-primary flex-1" onClick={save} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Redefinir
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
