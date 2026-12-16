"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addMonths, format, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Lock, Loader2, LogIn, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { MonthCalendar } from "@/components/MonthCalendar";
import { CHURCH_ADDRESS, CHURCH_NAME, APP_NAME } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import type { CalendarEntry } from "@/lib/types";
import { dateToISO, formatDateLongBR, formatTimeRange, spaceShort } from "@/lib/utils";

interface PublicRow {
  requester?: string | null;
  kind: "booking" | "block";
  spaces: string[];
  label: string;
  department: string | null;
  starts_at: string;
  ends_at: string;
}

export default function PublicAgendaPage() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => dateToISO(new Date()));
  const [rows, setRows] = useState<PublicRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    setError(null);
    const supabase = createClient();
    const from = new Date(month.getFullYear(), month.getMonth(), 1);
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const { data, error: rpcError } = await supabase.rpc("public_agenda", {
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    });
    if (rpcError) {
      if (background) return; // atualização de fundo falhou: mantém o que já está na tela
      setError("Não foi possível carregar a agenda agora. Tente de novo em instantes.");
      setRows([]);
    } else {
      setRows((data ?? []) as PublicRow[]);
    }
    setLoading(false);
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(() => load(true), ["bookings", "manual_blocks", "blocked_rules", "app_settings"]);

  const entries = useMemo<CalendarEntry[]>(
    () =>
      rows.map((row) => ({
        id: null,
        kind: row.kind,
        spaces: row.spaces,
        label: row.department ? `${row.department}` : row.label,
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        status: row.kind === "block" ? "block" : "approved",
        is_mine: false,
        event_type: row.kind === "booking" ? row.label : null,
        department_name: row.department,
        requester_name: row.requester ?? null,
      })),
    [rows],
  );

  const dayRows = rows.filter((row) => {
    const start = new Date(row.starts_at);
    const end = new Date(row.ends_at);
    const from = new Date(`${selectedDate}T00:00:00`);
    const to = new Date(`${selectedDate}T23:59:59`);
    return start <= to && end > from;
  });

  return (
    <div className="flex flex-1 flex-col bg-slate-50 px-4 py-6">
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <header className="flex flex-col items-center text-center">
          <Logo className="max-h-16" />
          <h1 className="mt-3 text-xl font-semibold text-brand-950">Agenda pública</h1>
          <p className="text-sm text-slate-500">{APP_NAME} · {CHURCH_NAME}</p>
          <p className="text-xs text-slate-400">{CHURCH_ADDRESS}</p>
          <p className="mt-2 max-w-md rounded-xl bg-white px-3 py-2 text-xs text-slate-500 ring-1 ring-slate-200">
            Esta agenda é só para consulta. Aparecem apenas os horários reservados, as áreas e o
            departamento. Em eventos particulares aparece o nome de quem solicitou; demais dados pessoais não são exibidos.
          </p>
        </header>

        <div className="card flex items-center justify-between gap-2 p-2">
          <button
            type="button"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            onClick={() => setMonth((current) => addMonths(current, -1))}
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold capitalize text-slate-800">
              {format(month, "MMMM 'de' yyyy", { locale: ptBR })}
            </span>
            <button
              type="button"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              onClick={() => load()}
              aria-label="Atualizar"
            >
              <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            </button>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            onClick={() => setMonth((current) => addMonths(current, 1))}
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <MonthCalendar
          month={month}
          entries={entries}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />

        <section className="card p-4">
          <h2 className="text-sm font-semibold capitalize text-slate-800">
            {formatDateLongBR(selectedDate)}
          </h2>
          <div className="mt-3 space-y-2">
            {loading && (
              <div className="flex h-16 items-center justify-center text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
            {!loading && error && <p className="text-sm text-cherry-700">{error}</p>}
            {!loading && !error && dayRows.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">
                Nenhum horário reservado neste dia.
              </p>
            )}
            {!loading &&
              dayRows.map((row, index) => (
                <div
                  key={`${row.starts_at}-${index}`}
                  className={
                    row.kind === "block"
                      ? "flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                      : "flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3"
                  }
                >
                  <span
                    className={
                      row.kind === "block"
                        ? "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-500"
                        : "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700"
                    }
                  >
                    {row.kind === "block" ? <Lock className="h-4 w-4" /> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">
                      {formatTimeRange(row.starts_at, row.ends_at)}
                    </p>
                    <p className="text-xs text-slate-600">
                      {row.kind === "block"
                        ? `Indisponível: ${row.label}`
                        : [row.department, row.label].filter(Boolean).join(" · ")}
                    </p>
                    {row.kind !== "block" && row.requester && (
                      <p className="text-sm font-semibold text-brand-900">
                        <span className="font-normal text-slate-500">Solicitado por: </span>
                        {row.requester}
                      </p>
                    )}
                    <p className="text-xs text-slate-500">{row.spaces.map(spaceShort).join(" + ")}</p>
                  </div>
                </div>
              ))}
          </div>
        </section>

        <div className="flex justify-center pb-4">
          <Link href="/login" className="btn-primary">
            <LogIn className="h-4 w-4" /> Entrar e fazer uma reserva
          </Link>
        </div>
      </div>
    </div>
  );
}
