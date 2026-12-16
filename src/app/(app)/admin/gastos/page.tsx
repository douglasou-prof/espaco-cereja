"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, Loader2, Pencil, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { APP_NAME, CHURCH_ADDRESS, CHURCH_NAME } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { Expense, ExpenseCategory } from "@/lib/types";
import { cn, downloadCSV, formatBRL, formatDateBR, parseMoneyToCents, todayISO } from "@/lib/utils";

const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  manutencao: "Manutenção",
  limpeza: "Limpeza",
  material: "Material",
  outros: "Outros",
};

function centsToInput(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function AdminExpensesPage() {
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [category, setCategory] = useState<"todas" | ExpenseCategory>("todas");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("expenses")
      .select("*")
      .gte("expense_date", `${year}-01-01`)
      .lte("expense_date", `${year}-12-31`)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (category !== "todas") query = query.eq("category", category);
    const { data, error: loadError } = await query;
    if (loadError) setError("Não foi possível carregar os gastos.");
    else setExpenses((data ?? []) as Expense[]);
    setLoading(false);
  }, [year, category]);

  useEffect(() => {
    load();
  }, [load]);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return [current, current - 1, current - 2, current - 3, current - 4].map(String);
  }, []);

  const byMonth = useMemo(() => {
    const map = new Map<string, Expense[]>();
    expenses.forEach((expense) => {
      const key = expense.expense_date.slice(0, 7);
      map.set(key, [...(map.get(key) ?? []), expense]);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [expenses]);

  const total = expenses.reduce((sum, expense) => sum + expense.amount_cents, 0);
  const totalByCategory = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    expenses.forEach((expense) =>
      map.set(expense.category, (map.get(expense.category) ?? 0) + expense.amount_cents),
    );
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  async function remove(expense: Expense) {
    if (!window.confirm(`Excluir o gasto "${expense.description}" (${formatBRL(expense.amount_cents)})?`)) return;
    const supabase = createClient();
    const { error: deleteError } = await supabase.from("expenses").delete().eq("id", expense.id);
    if (deleteError) {
      setError("Não foi possível excluir.");
      return;
    }
    load();
  }

  function exportCSV() {
    const rows: (string | number)[][] = [
      ["Data", "O que foi feito", "Categoria", "Valor pago", "Quem solicitou o serviço", "Fornecedor", "Observações"],
      ...expenses.map((expense) => [
        formatDateBR(expense.expense_date),
        expense.description,
        CATEGORY_LABEL[expense.category],
        (expense.amount_cents / 100).toFixed(2).replace(".", ","),
        expense.requester_name ?? "",
        expense.supplier ?? "",
        expense.notes ?? "",
      ]),
      [],
      ["Total", "", "", (total / 100).toFixed(2).replace(".", ","), "", "", ""],
    ];
    downloadCSV(`gastos-cereja-${year}.csv`, rows);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-semibold">Controle de gastos</h1>
          <p className="text-sm text-slate-500">
            Manutenções, limpezas e materiais do Espaço CEREJA. Visível só para administradores.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-primary px-3 py-2 text-xs"
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
          >
            <Plus className="h-4 w-4" /> Novo gasto
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={exportCSV}>
            <Download className="h-4 w-4" /> Excel
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="card grid gap-2 p-3 sm:grid-cols-2 no-print">
        <div>
          <label className="label">Ano</label>
          <select className="input py-2 text-sm" value={year} onChange={(e) => setYear(e.target.value)}>
            {years.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Categoria</label>
          <select
            className="input py-2 text-sm"
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
          >
            <option value="todas">Todas</option>
            {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="hidden print:mb-4 print:flex print:items-center print:gap-4">
        <div className="w-28">
          <Logo />
        </div>
        <div>
          <p className="text-sm font-semibold">{CHURCH_NAME}</p>
          <p className="text-xs">{CHURCH_ADDRESS}</p>
          <p className="text-xs font-semibold">
            Gastos do {APP_NAME} · ano {year}
          </p>
        </div>
      </div>

      {error && <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>}

      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-4 sm:col-span-1">
              <p className="text-2xl font-semibold text-brand-900">{formatBRL(total)}</p>
              <p className="text-xs text-slate-500">Total em {year}</p>
            </div>
            {totalByCategory.map(([key, value]) => (
              <div key={key} className="card p-4">
                <p className="text-lg font-semibold text-slate-800">{formatBRL(value)}</p>
                <p className="text-xs text-slate-500">{CATEGORY_LABEL[key]}</p>
              </div>
            ))}
          </div>

          {byMonth.length === 0 && (
            <p className="card p-8 text-center text-sm text-slate-500">
              Nenhum gasto registrado neste período.
            </p>
          )}

          {byMonth.map(([month, list]) => {
            const monthTotal = list.reduce((sum, expense) => sum + expense.amount_cents, 0);
            return (
              <section key={month} className="card overflow-hidden">
                <div className="flex items-center justify-between bg-slate-50 px-4 py-2">
                  <h2 className="text-sm font-semibold capitalize">
                    {format(new Date(`${month}-02`), "MMMM 'de' yyyy", { locale: ptBR })}
                  </h2>
                  <span className="text-sm font-semibold text-brand-800">{formatBRL(monthTotal)}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {list.map((expense) => (
                    <div key={expense.id} className="flex items-start gap-3 px-4 py-3">
                      <div className="w-16 shrink-0 text-xs text-slate-500">
                        {formatDateBR(expense.expense_date)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800">{expense.description}</p>
                        <p className="text-xs text-slate-500">
                          {CATEGORY_LABEL[expense.category]}
                          {expense.requester_name ? ` · Solicitou: ${expense.requester_name}` : ""}
                          {expense.supplier ? ` · Fornecedor: ${expense.supplier}` : ""}
                        </p>
                        {expense.notes && <p className="mt-0.5 text-xs text-slate-500">{expense.notes}</p>}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900">{formatBRL(expense.amount_cents)}</p>
                        <div className="mt-1 flex justify-end gap-1 no-print">
                          <button
                            type="button"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                            aria-label="Editar"
                            onClick={() => {
                              setEditing(expense);
                              setShowForm(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            className="rounded-lg p-1.5 text-cherry-500 hover:bg-cherry-50"
                            aria-label="Excluir"
                            onClick={() => remove(expense)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}

      {showForm && (
        <ExpenseModal
          expense={editing}
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function ExpenseModal({
  expense,
  onClose,
  onSaved,
}: {
  expense: Expense | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(expense?.expense_date ?? todayISO());
  const [description, setDescription] = useState(expense?.description ?? "");
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "manutencao");
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amount_cents) : "");
  const [requester, setRequester] = useState(expense?.requester_name ?? "");
  const [supplier, setSupplier] = useState(expense?.supplier ?? "");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const cents = parseMoneyToCents(amount);
    if (description.trim().length < 3) return setError("Descreva o que foi feito.");
    if (cents <= 0) return setError("Informe o valor pago.");
    setSaving(true);
    const supabase = createClient();
    const payload = {
      expense_date: date,
      description: description.trim(),
      category,
      amount_cents: cents,
      requester_name: requester.trim() || null,
      supplier: supplier.trim() || null,
      notes: notes.trim() || null,
    };
    const { error: saveError } = expense
      ? await supabase.from("expenses").update(payload).eq("id", expense.id)
      : await supabase.from("expenses").insert(payload);
    setSaving(false);
    if (saveError) return setError("Não foi possível salvar.");
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 md:items-center">
      <form onSubmit={save} className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <h2 className="text-base font-semibold">{expense ? "Editar gasto" : "Novo gasto"}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>
        <div>
          <label className="label" htmlFor="exp-desc">O que foi feito</label>
          <textarea
            id="exp-desc"
            className="input min-h-[70px]"
            placeholder="Ex.: troca das lâmpadas do vestiário da quadra"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="exp-date">Data da realização</label>
            <input id="exp-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="exp-amount">Valor pago (R$)</label>
            <input
              id="exp-amount"
              inputMode="decimal"
              className="input"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="exp-cat">Categoria</label>
          <select id="exp-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="exp-req">Quem solicitou o serviço</label>
          <input id="exp-req" className="input" placeholder="Nome de quem pediu a manutenção" value={requester} onChange={(e) => setRequester(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="exp-sup">Fornecedor (opcional)</label>
          <input id="exp-sup" className="input" placeholder="Empresa ou pessoa que fez o serviço" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="exp-notes">Observações (opcional)</label>
          <textarea id="exp-notes" className="input min-h-[60px]" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <p className="text-xs text-cherry-700">{error}</p>}
        <button type="submit" className={cn("btn-primary w-full")} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar
        </button>
      </form>
    </div>
  );
}
