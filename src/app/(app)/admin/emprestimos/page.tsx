"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ACTIVE_LOAN_STATUSES, LOAN_STATUS_LABEL, LOAN_STATUS_TONE } from "@/lib/loans";
import type { Loan, LoanItem, Profile } from "@/lib/types";
import { cn, formatDateBR, formatPhoneBR, whatsappLink } from "@/lib/utils";

type Tab = "pedidos" | "acesso" | "itens";

function cleanMessage(message: string): string {
  return message.replace(/^.*?:\s*/, "");
}

export default function AdminLoansPage() {
  const [tab, setTab] = useState<Tab>("pedidos");
  const [loans, setLoans] = useState<Loan[]>([]);
  const [items, setItems] = useState<LoanItem[]>([]);
  const [access, setAccess] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewFor, setReviewFor] = useState<{ loan: Loan; mode: "approve" | "reject" } | null>(null);
  const [returnFor, setReturnFor] = useState<{ loan: Loan; approve: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [loansResult, itemsResult, accessResult] = await Promise.all([
      supabase
        .from("loans")
        .select("*, loan_lines(*), profiles(full_name, phone, email)")
        .order("created_at", { ascending: false })
        .limit(300),
      supabase.from("loan_items").select("*").order("sort_order").order("name"),
      supabase.from("loan_access").select("user_id, active"),
    ]);
    setLoans((loansResult.data ?? []) as Loan[]);
    setItems((itemsResult.data ?? []) as LoanItem[]);
    const map: Record<string, boolean> = {};
    ((accessResult.data ?? []) as { user_id: string; active: boolean }[]).forEach((row) => {
      map[row.user_id] = row.active;
    });
    setAccess(map);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = loans.filter((loan) => loan.status === "pending");
  const returns = loans.filter((loan) => loan.status === "return_pending");
  const active = loans.filter((loan) => ["approved", "out"].includes(loan.status));
  const history = loans.filter((loan) =>
    ["rejected", "completed", "return_rejected", "cancelled"].includes(loan.status),
  );

  async function notify(loan: Loan, text: string) {
    const phone = loan.profiles?.phone;
    if (phone) window.open(whatsappLink(phone, text), "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Empréstimo de itens</h1>
          <p className="text-sm text-slate-500">
            Aprove pedidos, libere o acesso por membro e cadastre os itens do Espaço CEREJA.
          </p>
        </div>
        <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Atualizar
        </button>
      </div>

      <div className="flex gap-2">
        {(
          [
            ["pedidos", `Pedidos${pending.length + returns.length ? ` (${pending.length + returns.length})` : ""}`],
            ["acesso", "Liberações"],
            ["itens", "Itens"],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-semibold",
              tab === value ? "bg-brand-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {message && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}
      {error && <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>}

      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : tab === "pedidos" ? (
        <div className="space-y-4">
          <LoanGroup title="Pedidos aguardando aprovação" loans={pending} empty="Nenhum pedido pendente.">
            {(loan) => (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => setReviewFor({ loan, mode: "approve" })}>
                  <Check className="h-4 w-4" /> Aprovar
                </button>
                <button
                  type="button"
                  className="btn px-3 py-2 text-xs text-cherry-600 ring-1 ring-cherry-200"
                  onClick={() => setReviewFor({ loan, mode: "reject" })}
                >
                  <X className="h-4 w-4" /> Negar
                </button>
              </div>
            )}
          </LoanGroup>

          <LoanGroup title="Devoluções aguardando avaliação" loans={returns} empty="Nenhuma entrega para avaliar.">
            {(loan) => (
              <div className="space-y-2">
                {loan.return_condition === "damaged" && (
                  <p className="rounded-xl bg-cherry-50 p-2 text-xs text-cherry-700">
                    O membro informou avaria: {loan.damage_notes}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => setReturnFor({ loan, approve: true })}>
                    <Check className="h-4 w-4" /> Aceitar entrega
                  </button>
                  <button
                    type="button"
                    className="btn px-3 py-2 text-xs text-cherry-600 ring-1 ring-cherry-200"
                    onClick={() => setReturnFor({ loan, approve: false })}
                  >
                    <X className="h-4 w-4" /> Não aceitar (avaria)
                  </button>
                </div>
              </div>
            )}
          </LoanGroup>

          <LoanGroup title="Em andamento (aprovados e retirados)" loans={active} empty="Nenhum empréstimo em andamento.">
            {() => null}
          </LoanGroup>

          {history.length > 0 && (
            <LoanGroup title="Histórico" loans={history.slice(0, 30)} empty="">
              {(loan) =>
                loan.status === "return_rejected" ? (
                  <Link href={`/admin/emprestimos/relatorio/${loan.id}`} className="btn-secondary px-3 py-2 text-xs">
                    <FileText className="h-4 w-4" /> Relatório (PDF)
                  </Link>
                ) : null
              }
            </LoanGroup>
          )}
        </div>
      ) : tab === "acesso" ? (
        <AccessTab access={access} loans={loans} onChanged={load} setMessage={setMessage} setError={setError} />
      ) : (
        <ItemsTab items={items} onChanged={load} setMessage={setMessage} setError={setError} />
      )}

      {reviewFor && (
        <NoteModal
          title={reviewFor.mode === "approve" ? "Aprovar empréstimo" : "Negar empréstimo"}
          subtitle={reviewFor.loan.profiles?.full_name}
          required={reviewFor.mode === "reject"}
          placeholder={reviewFor.mode === "approve" ? "Orientação para a retirada (opcional)" : "Motivo da negativa"}
          onClose={() => setReviewFor(null)}
          onSave={async (note) => {
            const supabase = createClient();
            const { error: rpcError } = await supabase.rpc("loan_review", {
              p_loan_id: reviewFor.loan.id,
              p_decision: reviewFor.mode === "approve" ? "approved" : "rejected",
              p_notes: note || null,
            });
            if (rpcError) return cleanMessage(rpcError.message);
            setReviewFor(null);
            setMessage(
              reviewFor.mode === "approve"
                ? "Empréstimo aprovado."
                : "Empréstimo negado. A liberação do acesso foi encerrada.",
            );
            if (reviewFor.mode === "approve") {
              notify(
                reviewFor.loan,
                `Olá, ${reviewFor.loan.profiles?.full_name}! Seu empréstimo de itens do Espaço CEREJA foi aprovado para retirada em ${formatDateBR(reviewFor.loan.pickup_date)}. Na retirada, abra o app em "Empréstimos" e registre a foto e o termo.`,
              );
            }
            load();
            return null;
          }}
        />
      )}

      {returnFor && (
        <NoteModal
          title={returnFor.approve ? "Aceitar entrega" : "Não aceitar entrega"}
          subtitle={returnFor.loan.profiles?.full_name}
          required={!returnFor.approve}
          placeholder={returnFor.approve ? "Observação (opcional)" : "Explique o problema (vai no relatório)"}
          onClose={() => setReturnFor(null)}
          onSave={async (note) => {
            const supabase = createClient();
            const { error: rpcError } = await supabase.rpc("loan_return_review", {
              p_loan_id: returnFor.loan.id,
              p_approve: returnFor.approve,
              p_notes: note || null,
            });
            if (rpcError) return cleanMessage(rpcError.message);
            setReturnFor(null);
            setMessage(
              returnFor.approve
                ? "Entrega aceita. Empréstimo concluído."
                : "Entrega não aceita. Abra o relatório em PDF para enviar à comissão.",
            );
            load();
            return null;
          }}
        />
      )}
    </div>
  );
}

function LoanGroup({
  title,
  loans,
  empty,
  children,
}: {
  title: string;
  loans: Loan[];
  empty: string;
  children: (loan: Loan) => React.ReactNode;
}) {
  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold text-slate-800">
        {title} <span className="text-slate-400">({loans.length})</span>
      </h2>
      <div className="mt-3 space-y-3">
        {loans.length === 0 && empty && (
          <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">{empty}</p>
        )}
        {loans.map((loan) => (
          <div key={loan.id} className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("chip font-semibold", LOAN_STATUS_TONE[loan.status])}>{LOAN_STATUS_LABEL[loan.status]}</span>
              <span className="text-sm font-semibold text-slate-800">{loan.profiles?.full_name ?? "Membro"}</span>
              {loan.profiles?.phone && <span className="text-xs text-slate-500">{formatPhoneBR(loan.profiles.phone)}</span>}
            </div>
            <p className="text-xs text-slate-600">
              Retirada {formatDateBR(loan.pickup_date)} · entrega {formatDateBR(loan.return_date)}
            </p>
            <ul className="text-sm text-slate-700">
              {(loan.loan_lines ?? []).map((line) => (
                <li key={line.id}>
                  {line.quantity}× {line.item_name}
                </li>
              ))}
            </ul>
            {loan.notes && <p className="text-xs text-slate-500">Obs. do membro: {loan.notes}</p>}
            {loan.admin_decision_notes && <p className="text-xs text-slate-500">Decisão: {loan.admin_decision_notes}</p>}
            {loan.admin_return_notes && <p className="text-xs text-slate-500">Avaliação da entrega: {loan.admin_return_notes}</p>}
            {children(loan)}
          </div>
        ))}
      </div>
    </section>
  );
}

function NoteModal({
  title,
  subtitle,
  required,
  placeholder,
  onClose,
  onSave,
}: {
  title: string;
  subtitle?: string | null;
  required: boolean;
  placeholder: string;
  onClose: () => void;
  onSave: (note: string) => Promise<string | null>;
}) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (required && note.trim().length < 5) return setError("Escreva o motivo (mínimo 5 caracteres).");
    setSaving(true);
    const result = await onSave(note.trim());
    setSaving(false);
    if (result) setError(result);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 md:items-center">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>
        <textarea className="input mt-4 min-h-[90px]" placeholder={placeholder} value={note} onChange={(e) => setNote(e.target.value)} />
        {error && <p className="mt-2 text-xs text-cherry-700">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary flex-1" onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}

function AccessTab({
  access,
  loans,
  onChanged,
  setMessage,
  setError,
}: {
  access: Record<string, boolean>;
  loans: Loan[];
  onChanged: () => void;
  setMessage: (value: string | null) => void;
  setError: (value: string | null) => void;
}) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("profiles")
      .select("*")
      .eq("is_approved", true)
      .order("full_name")
      .then(({ data }) => setProfiles((data ?? []) as Profile[]));
  }, []);

  const withActiveLoan = useMemo(() => {
    const map: Record<string, boolean> = {};
    loans.forEach((loan) => {
      if (ACTIVE_LOAN_STATUSES.includes(loan.status)) map[loan.user_id] = true;
    });
    return map;
  }, [loans]);

  const visible = profiles.filter((profile) => {
    const text = `${profile.full_name} ${profile.email ?? ""}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  async function toggle(profile: Profile) {
    const enabling = !access[profile.id];
    if (!enabling && !window.confirm(`Encerrar o acesso de ${profile.full_name} ao empréstimo?`)) return;
    setBusyId(profile.id);
    setMessage(null);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("grant_loan_access", {
      p_user_id: profile.id,
      p_active: enabling,
    });
    setBusyId(null);
    if (rpcError) {
      setError(cleanMessage(rpcError.message));
      return;
    }
    setMessage(enabling ? `Acesso liberado para ${profile.full_name}.` : `Acesso encerrado para ${profile.full_name}.`);
    onChanged();
  }

  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold text-slate-800">Quem pode ver a função de empréstimo</h2>
      <p className="mt-1 text-xs text-slate-500">
        Libere para um membro só quando ele pedir. Depois que o pedido for negado ou devolvido, o acesso
        volta sozinho a ficar só com os administradores. Você também pode encerrar a qualquer momento.
      </p>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          className="input py-2 pl-9 text-sm"
          placeholder="Buscar por nome ou e-mail"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="mt-3 divide-y divide-slate-100">
        {visible.map((profile) => {
          const enabled = Boolean(access[profile.id]);
          return (
            <div key={profile.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{profile.full_name}</p>
                <p className="truncate text-xs text-slate-500">
                  {profile.email}
                  {profile.phone ? ` · ${formatPhoneBR(profile.phone)}` : ""}
                </p>
                {enabled && withActiveLoan[profile.id] && (
                  <p className="text-[11px] text-brand-700">Pedido em andamento</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => toggle(profile)}
                disabled={busyId === profile.id}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold",
                  enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                )}
              >
                {busyId === profile.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : enabled ? (
                  <span className="flex items-center gap-1"><KeyRound className="h-3.5 w-3.5" /> Liberado</span>
                ) : (
                  <span className="flex items-center gap-1"><Lock className="h-3.5 w-3.5" /> Liberar</span>
                )}
              </button>
            </div>
          );
        })}
        {visible.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Nenhum membro encontrado.</p>}
      </div>
    </section>
  );
}

function ItemsTab({
  items,
  onChanged,
  setMessage,
  setError,
}: {
  items: LoanItem[];
  onChanged: () => void;
  setMessage: (value: string | null) => void;
  setError: (value: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError("Escreva o nome do item.");
    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase.from("loan_items").insert({ name: name.trim() });
    setSaving(false);
    if (error) return setError("Não foi possível cadastrar o item.");
    setName("");
    setMessage("Item cadastrado.");
    onChanged();
  }

  async function toggle(item: LoanItem) {
    const supabase = createClient();
    await supabase.from("loan_items").update({ active: !item.active }).eq("id", item.id);
    onChanged();
  }

  async function remove(item: LoanItem) {
    if (!window.confirm(`Remover "${item.name}" da lista?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("loan_items").delete().eq("id", item.id);
    if (error) setError("Não foi possível remover.");
    onChanged();
  }

  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Package className="h-4 w-4 text-brand-700" /> Itens disponíveis para empréstimo
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        Cadastre aqui o que pode ser emprestado (mesas, cadeiras, barracas, caixa de som etc.). O
        membro escolhe da lista e informa a quantidade.
      </p>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input className="input py-2 text-sm" placeholder="Nome do item" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="btn-primary shrink-0 px-3" disabled={saving}>
          <Plus className="h-4 w-4" /> Adicionar
        </button>
      </form>
      <div className="mt-3 divide-y divide-slate-100">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-3 py-2">
            <span className={cn("min-w-0 flex-1 text-sm", item.active ? "text-slate-800" : "text-slate-400 line-through")}>
              {item.name}
            </span>
            <button
              type="button"
              onClick={() => toggle(item)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold",
                item.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500",
              )}
            >
              {item.active ? "Disponível" : "Indisponível"}
            </button>
            <button type="button" onClick={() => remove(item)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Remover">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        {items.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Nenhum item cadastrado ainda.</p>}
      </div>
    </section>
  );
}

