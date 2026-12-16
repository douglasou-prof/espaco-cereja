"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addMonths,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, Loader2 } from "lucide-react";
import { MonthCalendar } from "@/components/MonthCalendar";
import { StatusBadge } from "@/components/StatusBadge";
import { SPACES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import type { CalendarEntry } from "@/lib/types";
import {
  cn,
  dateToISO,
  formatDateLongBR,
  formatTimeRange,
  spaceShort,
  timeLabel,
} from "@/lib/utils";

function isParticular(entry: CalendarEntry): boolean {
  return Boolean(entry.department_name && entry.department_name.startsWith("Evento Particular"));
}

function bookingTitle(entry: CalendarEntry): string {
  if (entry.is_mine) return entry.custom_label || entry.event_type || entry.label;
  if (entry.custom_label) return entry.custom_label;
  if (entry.requester_name && entry.department_name) return entry.department_name;
  return entry.label;
}

export default function AgendaPage() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => dateToISO(new Date()));
  const [filter, setFilter] = useState<string>("todos");
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    setError(null);
    const supabase = createClient();
    const from = dateToISO(startOfMonth(month));
    const to = dateToISO(new Date(month.getFullYear(), month.getMonth() + 1, 0));

    const { data, error: rpcError } = await supabase.rpc("public_calendar", {
      p_from: from,
      p_to: to,
    });

    if (rpcError) {
      setError("Não foi possível carregar a agenda.");
      setEntries([]);
    } else {
      setEntries((data ?? []) as CalendarEntry[]);
    }
    setLoading(false);
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(() => load(true), ['bookings', 'manual_blocks', 'blocked_rules', 'departments']);

  const filtered = useMemo(() => {
    if (filter === "todos") return entries;
    return entries.filter((entry) => entry.spaces.includes(filter));
  }, [entries, filter]);

  const dayEntries = useMemo(() => {
    const day = parseISO(selectedDate);
    return filtered
      .filter((entry) => {
        const start = new Date(entry.starts_at);
        const end = new Date(entry.ends_at);
        const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
        const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
        return start < dayEnd && end > dayStart;
      })
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }, [filtered, selectedDate]);

  const selectedInMonth = isSameMonth(parseISO(selectedDate), month);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Agenda do CEREJA</h1>
          <p className="text-sm text-slate-500">Toque em um dia para ver os horários.</p>
        </div>
        <Link href="/reservar" className="btn-primary hidden sm:inline-flex">
          <CalendarPlus className="h-4 w-4" /> Nova reserva
        </Link>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white px-2 py-2 shadow-card">
        <button
          type="button"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          onClick={() => setMonth(addMonths(month, -1))}
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold capitalize text-brand-900">
            {format(month, "MMMM 'de' yyyy", { locale: ptBR })}
          </span>
          <button
            type="button"
            className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
            onClick={() => {
              const today = new Date();
              setMonth(startOfMonth(today));
              setSelectedDate(dateToISO(today));
            }}
          >
            Hoje
          </button>
        </div>
        <button
          type="button"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          onClick={() => setMonth(addMonths(month, 1))}
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {[{ id: "todos", short: "Todos" }, ...SPACES].map((space) => (
          <button
            key={space.id}
            type="button"
            onClick={() => setFilter(space.id)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
              filter === space.id
                ? "border-brand-900 bg-brand-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-brand-300",
            )}
          >
            {space.short}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <MonthCalendar
          month={month}
          entries={filtered}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      )}

      {error && (
        <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>
      )}

      <section className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold capitalize">
              {formatDateLongBR(selectedDate)}
            </h2>
            <p className="text-xs text-slate-500">
              {dayEntries.length === 0
                ? "Nenhum registro neste dia."
                : `${dayEntries.length} registro(s) neste dia.`}
            </p>
          </div>
          <Link
            href={`/reservar?data=${selectedDate}`}
            className="btn-secondary shrink-0 px-3 py-2 text-xs"
          >
            <CalendarPlus className="h-4 w-4" /> Reservar
          </Link>
        </div>

        <div className="mt-3 space-y-2">
          {dayEntries.map((entry, index) => (
            <div
              key={`${entry.id ?? "block"}-${index}`}
              className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
            >
              <div className="flex w-[4.75rem] shrink-0 items-center gap-1 pt-0.5 text-xs font-semibold text-slate-700">
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="leading-tight">
                  {format(new Date(entry.starts_at), "HH:mm")}
                  <span className="block font-normal text-slate-400">
                    até {format(new Date(entry.ends_at), "HH:mm")}
                  </span>
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="break-words text-sm font-medium leading-snug text-slate-800">
                  {entry.kind === "block"
                    ? entry.label
                    : bookingTitle(entry)}
                </p>
                {entry.kind === "booking" && entry.requester_name && !entry.is_mine && (
                  <p className="break-words text-sm font-semibold leading-snug text-brand-900">
                    {entry.requester_name}
                  </p>
                )}
                <p className="break-words text-xs leading-snug text-slate-500">
                  {entry.kind === "block"
                    ? `${formatTimeRange(entry.starts_at, entry.ends_at)} · `
                    : ""}
                  {entry.spaces.map(spaceShort).join(" + ")}
                  {entry.department_name && !isParticular(entry) ? ` · ${entry.department_name}` : ""}
                  {entry.is_mine ? " · sua reserva" : ""}
                </p>
              </div>
              <div className="shrink-0">
                {entry.kind === "block" ? (
                  <span className="chip bg-slate-100 text-slate-500">Bloqueio</span>
                ) : (
                  <StatusBadge status={entry.status} />
                )}
              </div>
            </div>
          ))}

          {dayEntries.length === 0 && !loading && (
            <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
              Dia livre.{" "}
              {selectedInMonth && (
                <Link href={`/reservar?data=${selectedDate}`} className="font-semibold text-brand-700">
                  Solicitar reserva
                </Link>
              )}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
