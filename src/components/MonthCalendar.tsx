"use client";

import {
  addDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import type { CalendarEntry } from "@/lib/types";
import { cn, dateToISO, formatTimeRange } from "@/lib/utils";

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

function entriesForDay(entries: CalendarEntry[], day: Date) {
  const from = startOfDay(day).getTime();
  const to = endOfDay(day).getTime();
  return entries.filter((entry) => {
    const start = new Date(entry.starts_at).getTime();
    const end = new Date(entry.ends_at).getTime();
    return start <= to && end > from;
  });
}

function dotColor(entry: CalendarEntry) {
  if (entry.kind === "block") return "bg-slate-300";
  return entry.status === "approved" ? "bg-emerald-500" : "bg-amber-400";
}

export function MonthCalendar({
  month,
  entries,
  selectedDate,
  onSelectDate,
}: {
  month: Date;
  entries: CalendarEntry[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 0 });

  const days: Date[] = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }

  const today = dateToISO(new Date());

  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60">
        {WEEKDAYS.map((day, index) => (
          <div
            key={`${day}-${index}`}
            className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const iso = dateToISO(day);
          const dayEntries = entriesForDay(entries, day);
          const isSelected = iso === selectedDate;
          const outside = !isSameMonth(day, month);

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              className={cn(
                "relative flex min-h-[58px] flex-col items-start gap-1 border-b border-r border-slate-100 p-1.5 text-left transition hover:bg-brand-50/60 md:min-h-[86px] md:p-2",
                outside && "bg-slate-50/50 text-slate-300",
                isSelected && "bg-brand-50 ring-2 ring-inset ring-brand-600",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                  iso === today && "bg-brand-900 text-white",
                  iso !== today && !outside && "text-slate-700",
                )}
              >
                {format(day, "d")}
              </span>

              <div className="flex flex-wrap gap-0.5 md:hidden">
                {dayEntries.slice(0, 4).map((entry, index) => (
                  <span key={index} className={cn("h-1.5 w-1.5 rounded-full", dotColor(entry))} />
                ))}
              </div>

              <div className="hidden w-full flex-col gap-0.5 md:flex">
                {dayEntries.slice(0, 2).map((entry, index) => (
                  <span
                    key={index}
                    className={cn(
                      "w-full truncate rounded px-1 py-0.5 text-[10px] font-medium",
                      entry.kind === "block"
                        ? "bg-slate-100 text-slate-500"
                        : entry.status === "approved"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700",
                    )}
                  >
                    {entry.kind === "block" ? `Bloqueio ${formatTimeRange(entry.starts_at, entry.ends_at)}` : entry.label}
                  </span>
                ))}
                {dayEntries.length > 2 && (
                  <span className="px-1 text-[10px] text-slate-400">+{dayEntries.length - 2}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-4 px-3 py-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Reservado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Aguardando
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-slate-300" /> Bloqueio
        </span>
      </div>
    </div>
  );
}

export { entriesForDay };
export const locale = ptBR;
