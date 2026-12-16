"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, endOfMonth, format, startOfMonth, startOfYear } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, Loader2, Printer, Sheet } from "lucide-react";
import { Logo } from "@/components/Logo";
import { StatusBadge } from "@/components/StatusBadge";
import { APP_NAME, CHURCH_ADDRESS, CHURCH_NAME, SPACES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { Booking, Department } from "@/lib/types";
import { dateToISO, downloadCSV, formatDateBR, spaceShort, timeLabel } from "@/lib/utils";

type Preset = "mes" | "mesAnterior" | "trimestre" | "ano" | "personalizado";

function hoursOf(booking: Booking): number {
  const ms = new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime();
  return Math.max(0, ms / 3_600_000);
}

function formatHours(value: number): string {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

function monthLabel(value: string): string {
  return format(new Date(`${value}-02`), "MMM/yyyy", { locale: ptBR }).replace(".", "");
}

export default function ReportsPage() {
  const now = useMemo(() => new Date(), []);
  const [preset, setPreset] = useState<Preset>("mes");
  const [from, setFrom] = useState(() => dateToISO(startOfMonth(now)));
  const [to, setTo] = useState(() => dateToISO(endOfMonth(now)));
  const [departmentId, setDepartmentId] = useState("todos");
  const [space, setSpace] = useState("todos");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("departments")
      .select("*")
      .order("sort_order")
      .then(({ data }) => setDepartments((data ?? []) as Department[]));
  }, []);

  function applyPreset(next: Preset) {
    setPreset(next);
    const today = new Date();
    if (next === "mes") {
      setFrom(dateToISO(startOfMonth(today)));
      setTo(dateToISO(endOfMonth(today)));
    } else if (next === "mesAnterior") {
      const previous = new Date(today.getFullYear(), today.getMonth() - 1, 15);
      setFrom(dateToISO(startOfMonth(previous)));
      setTo(dateToISO(endOfMonth(previous)));
    } else if (next === "trimestre") {
      setFrom(dateToISO(startOfMonth(addDays(today, -75))));
      setTo(dateToISO(endOfMonth(today)));
    } else if (next === "ano") {
      setFrom(dateToISO(startOfYear(today)));
      setTo(dateToISO(endOfMonth(today)));
    }
  }

  const load = useCallback(async () => {
    if (!from || !to || from > to) return;
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("bookings")
      .select("*, departments(name)")
      .gte("booking_date", from)
      .lte("booking_date", to)
      .order("starts_at");
    if (departmentId !== "todos") query = query.eq("department_id", departmentId);
    if (space !== "todos") query = query.contains("spaces", [space]);
    const { data } = await query;
    setBookings((data ?? []) as Booking[]);
    setLoading(false);
  }, [from, to, departmentId, space]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const approved = bookings.filter((b) => b.status === "approved");
    const audience = approved.reduce((total, b) => total + b.estimated_audience, 0);
    const hours = approved.reduce((total, b) => total + hoursOf(b), 0);

    const byDepartment = new Map<string, { count: number; hours: number }>();
    const bySpace = new Map<string, { count: number; hours: number }>();
    const byMonth = new Map<string, { count: number; hours: number }>();
    const add = (map: Map<string, { count: number; hours: number }>, key: string, booking: Booking) => {
      const current = map.get(key) ?? { count: 0, hours: 0 };
      map.set(key, { count: current.count + 1, hours: current.hours + hoursOf(booking) });
    };

    approved.forEach((booking) => {
      add(byDepartment, booking.departments?.name ?? "Sem departamento", booking);
      booking.spaces.forEach((item) => add(bySpace, item, booking));
      add(byMonth, booking.booking_date.slice(0, 7), booking);
    });

    return {
      approved,
      rejected: bookings.filter((b) => b.status === "rejected"),
      cancelled: bookings.filter((b) => b.status === "cancelled"),
      audience,
      hours,
      byDepartment: [...byDepartment.entries()].sort((a, b) => b[1].hours - a[1].hours),
      bySpace: [...bySpace.entries()].sort((a, b) => b[1].hours - a[1].hours),
      byMonth: [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [bookings]);

  const periodText = `${formatDateBR(from)} a ${formatDateBR(to)}`;
  const fileSuffix = `${from}-a-${to}`;

  function exportBookings() {
    const rows: (string | number)[][] = [
      ["Data", "Início", "Fim", "Horas", "Áreas", "Departamento", "Evento", "Público", "Solicitante", "Status", "Observações do admin"],
      ...bookings.map((booking) => [
        formatDateBR(booking.booking_date),
        timeLabel(booking.start_time),
        timeLabel(booking.end_time),
        Number(hoursOf(booking).toFixed(1)),
        booking.spaces.map(spaceShort).join(" + "),
        booking.departments?.name ?? "",
        booking.event_type,
        booking.estimated_audience,
        booking.requester_name,
        booking.status,
        booking.admin_post_use_notes ?? booking.admin_decision_notes ?? "",
      ]),
    ];
    downloadCSV(`reservas-cereja-${fileSuffix}.csv`, rows);
  }

  function exportSummary() {
    const empty = "";
    const rows: (string | number)[][] = [
      ["Resumo de uso", `${CHURCH_NAME} - ${APP_NAME}`, empty],
      ["Período", periodText, empty],
      [empty, empty, empty],
      ["Departamento", "Reservas aprovadas", "Horas de uso"],
      ...stats.byDepartment.map(([name, value]) => [name, value.count, Number(value.hours.toFixed(1))]),
      [empty, empty, empty],
      ["Área", "Reservas aprovadas", "Horas de uso"],
      ...stats.bySpace.map(([id, value]) => [spaceShort(id), value.count, Number(value.hours.toFixed(1))]),
      [empty, empty, empty],
      ["Mês", "Reservas aprovadas", "Horas de uso"],
      ...stats.byMonth.map(([month, value]) => [monthLabel(month), value.count, Number(value.hours.toFixed(1))]),
      [empty, empty, empty],
      ["Total aprovadas", stats.approved.length, empty],
      ["Horas totais", Number(stats.hours.toFixed(1)), empty],
      ["Recusadas", stats.rejected.length, empty],
      ["Canceladas", stats.cancelled.length, empty],
      ["Público estimado", stats.audience, empty],
    ];
    downloadCSV(`resumo-cereja-${fileSuffix}.csv`, rows);
  }

  const maxDepartment = Math.max(0.01, ...stats.byDepartment.map(([, value]) => value.hours));
  const maxSpace = Math.max(0.01, ...stats.bySpace.map(([, value]) => value.hours));
  const maxMonth = Math.max(0.01, ...stats.byMonth.map(([, value]) => value.hours));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-semibold">Relatórios de uso</h1>
          <p className="text-sm text-slate-500">
            Resumo por período, mês, departamento e área, com horas de uso.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={exportSummary}>
            <Sheet className="h-4 w-4" /> Resumo (Excel)
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={exportBookings}>
            <Download className="h-4 w-4" /> Reservas (Excel)
          </button>
          <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="card grid gap-2 p-3 sm:grid-cols-5 no-print">
        <div>
          <label className="label">Período</label>
          <select
            className="input py-2 text-sm"
            value={preset}
            onChange={(e) => applyPreset(e.target.value as Preset)}
          >
            <option value="mes">Mês atual</option>
            <option value="mesAnterior">Mês anterior</option>
            <option value="trimestre">Últimos 3 meses</option>
            <option value="ano">Ano atual</option>
            <option value="personalizado">Escolher datas</option>
          </select>
        </div>
        <div>
          <label className="label">De</label>
          <input
            type="date"
            className="input py-2 text-sm"
            value={from}
            onChange={(e) => {
              setPreset("personalizado");
              setFrom(e.target.value);
            }}
          />
        </div>
        <div>
          <label className="label">Até</label>
          <input
            type="date"
            className="input py-2 text-sm"
            value={to}
            onChange={(e) => {
              setPreset("personalizado");
              setTo(e.target.value);
            }}
          />
        </div>
        <div>
          <label className="label">Departamento</label>
          <select
            className="input py-2 text-sm"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="todos">Todos</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Área</label>
          <select className="input py-2 text-sm" value={space} onChange={(e) => setSpace(e.target.value)}>
            <option value="todos">Todas</option>
            {SPACES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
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
            Relatório do {APP_NAME} · período {periodText}
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Período selecionado: <strong>{periodText}</strong>
      </p>

      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-5">
            {[
              { label: "Aprovadas", value: String(stats.approved.length), tone: "text-emerald-700" },
              { label: "Horas de uso", value: formatHours(stats.hours), tone: "text-brand-800" },
              { label: "Público estimado", value: String(stats.audience), tone: "text-brand-800" },
              { label: "Recusadas", value: String(stats.rejected.length), tone: "text-cherry-600" },
              { label: "Canceladas", value: String(stats.cancelled.length), tone: "text-slate-600" },
            ].map((item) => (
              <div key={item.label} className="card p-4">
                <p className={`text-2xl font-semibold ${item.tone}`}>{item.value}</p>
                <p className="text-xs text-slate-500">{item.label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="card p-4">
              <h2 className="text-sm font-semibold">Uso por departamento (horas)</h2>
              <div className="mt-3 space-y-2">
                {stats.byDepartment.length === 0 && (
                  <p className="text-sm text-slate-500">Sem reservas aprovadas no período.</p>
                )}
                {stats.byDepartment.map(([name, value]) => (
                  <div key={name}>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span className="truncate">{name}</span>
                      <span className="font-semibold">
                        {formatHours(value.hours)} h · {value.count} reserva(s)
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-brand-700"
                        style={{ width: `${(value.hours / maxDepartment) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-4">
              <h2 className="text-sm font-semibold">Uso por área (horas)</h2>
              <div className="mt-3 space-y-2">
                {stats.bySpace.length === 0 && (
                  <p className="text-sm text-slate-500">Sem reservas aprovadas no período.</p>
                )}
                {stats.bySpace.map(([id, value]) => (
                  <div key={id}>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>{spaceShort(id)}</span>
                      <span className="font-semibold">
                        {formatHours(value.hours)} h · {value.count} reserva(s)
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-cherry-500"
                        style={{ width: `${(value.hours / maxSpace) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {stats.byMonth.length > 1 && (
            <div className="card p-4">
              <h2 className="text-sm font-semibold">Evolução mês a mês (horas)</h2>
              <div className="mt-3 space-y-2">
                {stats.byMonth.map(([month, value]) => (
                  <div key={month}>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span className="capitalize">{monthLabel(month)}</span>
                      <span className="font-semibold">
                        {formatHours(value.hours)} h · {value.count} reserva(s)
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-slate-500"
                        style={{ width: `${(value.hours / maxMonth) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Data</th>
                    <th className="px-3 py-2">Horário</th>
                    <th className="px-3 py-2">Horas</th>
                    <th className="px-3 py-2">Áreas</th>
                    <th className="px-3 py-2">Departamento</th>
                    <th className="px-3 py-2">Evento</th>
                    <th className="px-3 py-2">Público</th>
                    <th className="px-3 py-2">Solicitante</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Observações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDateBR(booking.booking_date)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {timeLabel(booking.start_time)}–{timeLabel(booking.end_time)}
                      </td>
                      <td className="px-3 py-2">{formatHours(hoursOf(booking))}</td>
                      <td className="px-3 py-2">{booking.spaces.map(spaceShort).join(" + ")}</td>
                      <td className="px-3 py-2">{booking.departments?.name ?? "—"}</td>
                      <td className="px-3 py-2">{booking.event_type}</td>
                      <td className="px-3 py-2">{booking.estimated_audience}</td>
                      <td className="px-3 py-2">{booking.requester_name}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={booking.status} />
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500">
                        {booking.admin_post_use_notes ?? booking.admin_decision_notes ?? ""}
                      </td>
                    </tr>
                  ))}
                  {bookings.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-3 py-8 text-center text-slate-500">
                        Nenhuma reserva no período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
