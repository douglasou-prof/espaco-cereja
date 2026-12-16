"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useProfile } from "@/components/profile-context";
import { createClient } from "@/lib/supabase/client";
import { ACTIVE_LOAN_STATUSES, LOAN_STATUS_LABEL, LOAN_STATUS_TONE, LOAN_TERM_TEXT, MINISTRY_SUGGESTIONS } from "@/lib/loans";
import type { Loan, LoanItem } from "@/lib/types";
import { cn, dateToISO, formatDateBR, todayISO } from "@/lib/utils";

function cleanMessage(message: string): string {
  return message.replace(/^.*?:\s*/, "");
}

export default function EmprestimosPage() {
  const profile = useProfile();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [items, setItems] = useState<LoanItem[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pickup, setPickup] = useState(todayISO());
  const [returnDate, setReturnDate] = useState(dateToISO(new Date(Date.now() + 2 * 86_400_000)));
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [eventName, setEventName] = useState("");
  const [ministry, setMinistry] = useState("");
  const [saving, setSaving] = useState(false);

  const [pickupFor, setPickupFor] = useState<Loan | null>(null);
  const [returnFor, setReturnFor] = useState<Loan | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data: access } = await supabase.rpc("has_loan_access");
    const can = Boolean(access);
    setAllowed(can);
    if (can) {
      const [itemsResult, loansResult] = await Promise.all([
        supabase.from("loan_items").select("*").eq("active", true).order("sort_order").order("name"),
        supabase
          .from("loans")
          .select("*, loan_lines(*)")
          .eq("user_id", profile.id)
          .order("created_at", { ascending: false }),
      ]);
      setItems((itemsResult.data ?? []) as LoanItem[]);
      setLoans((loansResult.data ?? []) as Loan[]);
    }
    setLoading(false);
  }, [profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  const chosenList = useMemo(
    () =>
      Object.entries(chosen)
        .filter(([, quantity]) => quantity > 0)
        .map(([item_id, quantity]) => ({ item_id, quantity })),
    [chosen],
  );

  const hasActive = loans.some((loan) => ACTIVE_LOAN_STATUSES.includes(loan.status));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (eventName.trim().length < 3) {
      setError("Informe para qual evento é o empréstimo.");
      return;
    }
    if (chosenList.length === 0) {
      setError("Escolha pelo menos um item e a quantidade.");
      return;
    }
    if (returnDate < pickup) {
      setError("A data de entrega deve ser depois da data de retirada.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("loan_create", {
      p_pickup: pickup,
      p_return: returnDate,
      p_items: chosenList,
      p_notes: notes.trim() || null,
      p_event: eventName.trim(),
      p_ministry: ministry.trim() || null,
    });
    setSaving(false);
    if (rpcError) {
      setError(cleanMessage(rpcError.message));
      return;
    }
    setChosen({});
    setNotes("");
    setEventName("");
    setMinistry("");
    setMessage("Pedido enviado. Aguarde a aprovação do administrador.");
    load();
  }

  async function cancel(loan: Loan) {
    if (!window.confirm("Cancelar este pedido de empréstimo?")) return;
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("loan_cancel", { p_loan_id: loan.id });
    if (rpcError) {
      window.alert(cleanMessage(rpcError.message));
      return;
    }
    load();
  }

  if (loading || allowed === null) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="card p-6 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-300" />
          <h1 className="mt-3 text-lg font-semibold">Empréstimo de itens</h1>
          <p className="mt-2 text-sm text-slate-600">
            Esta função ainda não está liberada para a sua conta. Se você precisa de algum item do
            Espaço CEREJA, fale com um administrador para solicitar a liberação.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Empréstimo de itens</h1>
          <p className="text-sm text-slate-500">
            Peça itens do Espaço CEREJA por um período. Um administrador precisa aprovar.
          </p>
        </div>
        <button type="button" className="btn-secondary shrink-0 px-3 py-2 text-xs" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Atualizar
        </button>
      </div>

      {message && (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      )}
      {error && <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>}

      {hasActive ? (
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
          Você já tem um pedido em andamento. Novos pedidos podem ser feitos quando ele for
          finalizado.
        </p>
      ) : (
        <form onSubmit={submit} className="card space-y-4 p-4">
          <h2 className="text-base font-semibold">Novo pedido</h2>
          <div>
            <p className="label">Itens desejados</p>
            {items.length === 0 && (
              <p className="text-sm text-slate-500">Nenhum item cadastrado ainda.</p>
            )}
            <div className="space-y-2">
              {items.map((item) => {
                const selected = (chosen[item.id] ?? 0) > 0;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border px-3 py-2",
                      selected ? "border-brand-300 bg-brand-50/60" : "border-slate-200",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={selected}
                      onChange={(e) =>
                        setChosen({ ...chosen, [item.id]: e.target.checked ? chosen[item.id] || 1 : 0 })
                      }
                    />
                    <span className="min-w-0 flex-1 text-sm text-slate-800">{item.name}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Menos"
                        className="rounded-lg p-1.5 text-slate-500 ring-1 ring-slate-200 disabled:opacity-30"
                        disabled={!selected}
                        onClick={() =>
                          setChosen({ ...chosen, [item.id]: Math.max(1, (chosen[item.id] ?? 1) - 1) })
                        }
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">
                        {selected ? chosen[item.id] : 0}
                      </span>
                      <button
                        type="button"
                        aria-label="Mais"
                        className="rounded-lg p-1.5 text-slate-500 ring-1 ring-slate-200"
                        onClick={() =>
                          setChosen({ ...chosen, [item.id]: (chosen[item.id] ?? 0) + 1 })
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="event">
              Para qual evento? <span className="text-cherry-600">*</span>
            </label>
            <input
              id="event"
              className="input"
              placeholder="Ex.: Acampamento de jovens, Casamento, Programa de sábado"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              maxLength={150}
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="ministry">
              Ministério da igreja (opcional)
            </label>
            <input
              id="ministry"
              className="input"
              list="loan-ministries"
              placeholder="Ex.: Ministério Jovem, Desbravadores, Mulheres Adventistas"
              value={ministry}
              onChange={(e) => setMinistry(e.target.value)}
              maxLength={100}
            />
            <datalist id="loan-ministries">
              {MINISTRY_SUGGESTIONS.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="pickup">
                Data da retirada
              </label>
              <input
                id="pickup"
                type="date"
                className="input"
                min={todayISO()}
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="return">
                Data da entrega (devolução)
              </label>
              <input
                id="return"
                type="date"
                className="input"
                min={pickup}
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="notes">
              Observações (opcional)
            </label>
            <textarea
              id="notes"
              className="input min-h-[70px]"
              placeholder="Alguma informação a mais? Ex.: precisamos montar no sábado à tarde."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button type="submit" className="btn-primary w-full" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
            Enviar pedido
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Meus pedidos</h2>
        {loans.length === 0 && (
          <p className="card p-6 text-center text-sm text-slate-500">Nenhum pedido ainda.</p>
        )}
        {loans.map((loan) => (
          <article key={loan.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("chip font-semibold", LOAN_STATUS_TONE[loan.status])}>
                {LOAN_STATUS_LABEL[loan.status]}
              </span>
              <span className="text-xs text-slate-500">
                {formatDateBR(loan.pickup_date)} a {formatDateBR(loan.return_date)}
              </span>
            </div>
            <ul className="space-y-0.5 text-sm text-slate-700">
              {(loan.loan_lines ?? []).map((line) => (
                <li key={line.id}>
                  {line.quantity}× {line.item_name}
                </li>
              ))}
            </ul>
            {loan.event_name && (
              <p className="text-xs text-slate-600">
                Evento: <strong>{loan.event_name}</strong>
                {loan.ministry && <> · Ministério: {loan.ministry}</>}
              </p>
            )}
            {loan.notes && <p className="text-xs text-slate-500">Obs.: {loan.notes}</p>}
            {loan.admin_decision_notes && (
              <p className="rounded-xl bg-white p-2 text-xs text-slate-600 ring-1 ring-slate-200">
                Administração: {loan.admin_decision_notes}
              </p>
            )}
            {loan.status === "approved" && (
              <p className="rounded-xl bg-brand-50 p-2 text-xs text-brand-800">
                Aprovado! Na retirada, registre uma foto dos itens e aceite o termo.
              </p>
            )}
            {loan.status === "out" && (
              <p className="rounded-xl bg-indigo-50 p-2 text-xs text-indigo-800">
                Em uso até {formatDateBR(loan.return_date)}. Quando devolver, registre a entrega.
              </p>
            )}
            {loan.status === "return_rejected" && (
              <p className="rounded-xl bg-cherry-50 p-2 text-xs text-cherry-700">
                A entrega não foi aceita: {loan.admin_return_notes}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {loan.status === "approved" && (
                <button
                  type="button"
                  className="btn-primary px-3 py-2 text-xs"
                  onClick={() => setPickupFor(loan)}
                >
                  <Camera className="h-4 w-4" /> Registrar retirada
                </button>
              )}
              {loan.status === "out" && (
                <button
                  type="button"
                  className="btn-primary px-3 py-2 text-xs"
                  onClick={() => setReturnFor(loan)}
                >
                  <CheckCircle2 className="h-4 w-4" /> Registrar entrega
                </button>
              )}
              {["pending", "approved"].includes(loan.status) && (
                <button
                  type="button"
                  className="btn px-3 py-2 text-xs text-cherry-600 ring-1 ring-cherry-200"
                  onClick={() => cancel(loan)}
                >
                  <X className="h-4 w-4" /> Cancelar pedido
                </button>
              )}
            </div>
          </article>
        ))}
      </section>

      {pickupFor && (
        <PickupModal
          loan={pickupFor}
          onClose={() => setPickupFor(null)}
          onSaved={() => {
            setPickupFor(null);
            load();
          }}
        />
      )}
      {returnFor && (
        <ReturnModal
          loan={returnFor}
          onClose={() => setReturnFor(null)}
          onSaved={() => {
            setReturnFor(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 md:items-center">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PickupModal({ loan, onClose, onSaved }: { loan: Loan; onClose: () => void; onSaved: () => void }) {
  const profile = useProfile();
  const [files, setFiles] = useState<FileList | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!files || files.length === 0) {
      setError("Envie pelo menos uma foto do que está sendo levado.");
      return;
    }
    if (!accepted) {
      setError("É preciso aceitar o termo de responsabilidade.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const uploaded: string[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      const path = `${profile.id}/retirada-${loan.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "")}`;
      const { error: uploadError } = await supabase.storage
        .from("emprestimos")
        .upload(path, file, { contentType: file.type });
      if (uploadError) {
        setSaving(false);
        setError("Não foi possível enviar a foto. Tente de novo.");
        return;
      }
      uploaded.push(path);
    }
    const { error: rpcError } = await supabase.rpc("loan_pickup", {
      p_loan_id: loan.id,
      p_photo_paths: uploaded,
      p_term: accepted,
    });
    setSaving(false);
    if (rpcError) {
      setError(cleanMessage(rpcError.message));
      return;
    }
    onSaved();
  }

  return (
    <Modal title="Registrar retirada" subtitle={`Retirada em ${formatDateBR(loan.pickup_date)}`} onClose={onClose}>
      <div className="mt-4 space-y-3">
        <ul className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          {(loan.loan_lines ?? []).map((line) => (
            <li key={line.id}>
              {line.quantity}× {line.item_name}
            </li>
          ))}
        </ul>
        <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Fotografe os itens que está levando. Se algo estiver estragado, mostre na foto antes de
            sair.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <Camera className="h-4 w-4 text-slate-400" />
          <input
            type="file"
            accept="image/*"
            multiple
            capture="environment"
            className="text-xs"
            onChange={(e) => setFiles(e.target.files)}
          />
        </label>
        <div className="rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-700">
          <p className="mb-1 font-semibold text-slate-800">Termo de responsabilidade</p>
          {LOAN_TERM_TEXT}
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          Li e aceito o termo. Os itens estão em perfeitas condições.
        </label>
        {error && <p className="text-xs text-cherry-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary flex-1" onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirmar retirada
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ReturnModal({ loan, onClose, onSaved }: { loan: Loan; onClose: () => void; onSaved: () => void }) {
  const [condition, setCondition] = useState<"ok" | "damaged">("ok");
  const [damage, setDamage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (condition === "damaged" && damage.trim().length < 5) {
      setError("Descreva o que estragou.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("loan_return", {
      p_loan_id: loan.id,
      p_condition: condition,
      p_damage_notes: condition === "damaged" ? damage.trim() : null,
    });
    setSaving(false);
    if (rpcError) {
      setError(cleanMessage(rpcError.message));
      return;
    }
    onSaved();
  }

  return (
    <Modal title="Registrar entrega" subtitle="Como você está devolvendo os itens?" onClose={onClose}>
      <div className="mt-4 space-y-3">
        <label className={cn("flex items-center gap-2 rounded-xl border p-3 text-sm", condition === "ok" ? "border-emerald-300 bg-emerald-50" : "border-slate-200")}>
          <input type="radio" checked={condition === "ok"} onChange={() => setCondition("ok")} />
          Tudo em perfeito estado
        </label>
        <label className={cn("flex items-center gap-2 rounded-xl border p-3 text-sm", condition === "damaged" ? "border-cherry-300 bg-cherry-50" : "border-slate-200")}>
          <input type="radio" checked={condition === "damaged"} onChange={() => setCondition("damaged")} />
          Teve avaria em algum item
        </label>
        {condition === "damaged" && (
          <textarea
            className="input min-h-[80px]"
            placeholder="Descreva o que estragou."
            value={damage}
            onChange={(e) => setDamage(e.target.value)}
          />
        )}
        <p className="text-xs text-slate-500">
          Um administrador vai avaliar a entrega. Se houver problema, um relatório será registrado
          para a comissão da igreja.
        </p>
        {error && <p className="text-xs text-cherry-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary flex-1" onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Enviar entrega
          </button>
        </div>
      </div>
    </Modal>
  );
}

