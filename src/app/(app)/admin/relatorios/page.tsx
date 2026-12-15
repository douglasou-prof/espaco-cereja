"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, Loader2, Printer } from "lucide-react";
import { Logo } from "@/components/Logo";
import { StatusBadge } from "@/components/StatusBadge";
import { CHURCH_ADDRESS, CHURCH_NAME, SPACES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { Booking, Department } from "@/lib/types";
import {
  downloadCSV,
  formatDateBR,
  spaceShort,
  timeLabel,
} from "@/lib/utils";

export default function ReportsPage() {
  const [month, setMonth] = useState(() => format(new Date(), "yyyy-MM"));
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

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const from = `${month}-01`;
    const [year, monthNumber] = month.split("-").map(Number);
    const to = format(new Date(year, monthNumber, 0), "yyyy-MM-dd");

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
  }, [month, departmentId, space]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const approved = bookings.filter((b) => b.status === "approved");
    const rejected = bookings.filter((b) => b.status === "rejected");
    const cancelled = bookings.filter((b) => b.status === "cancelled");
    const pending = bookings.filter((b) => b.status === "pending");
    const audience = approved.reduce((total, b) => total + b.estimated_audience, 0);

    const byDepartment = new Map<string, number>();
    const bySpace = new Map<string, number>();

    approved.forEach((booking) => {
      const department = booking.departments?.name ?? "Sem departamento";
      byDepartment.set(department, (byDepartment.get(department) ?? 0) + 1);
      booking.spaces.forEach((item) => {
        bySpace.set(item, (bySpace.get(item) ?? 0) + 1);
      });
    });

    return {
      approved,
      rejected,
      cancelled,
      pending,
      audience,
      byDepartment: [...byDepartment.entries()].sort((a, b) => b[1] - a[1]),
      bySpace: [...bySpace.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [bookings]);

  function exportCSV() {
    const rows: (string | number)[][] = [
      ["Data", "Início", "Fim", "Áreas", "Departamento", "Evento", "Público", "Solicitante", "Status", "Observações do admin"],
      ...bookings.map((booking) => [
        formatDateBR(booking.booking_date),
        timeLabel(booking.start_time),
        timeLabel(booking.end_time),
        booking.spaces.map(spaceShort).join(" + "),
        booking.departments?.name ?? "",
        booking.event_type,
        booking.estimated_audience,
        booking.requester_name,
        booking.status,
        booking.admin_post_use_notes ?? booking.admin_decision_notes ?? "",
      ]),
    ];
    downloadCSV(`relatorio-cereja-${month}.csv`, rows);
  }

  const maxDepartment = Math.max(1, ...stats.byDepartment.map(([, value]) => value));
  const maxSpace = Math.max(1, ...stats.bySpace.map(([, value]) => value));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-semibold">Relatórios de uso</h1>
          <p className="text-sm text-slate-500">Resumo por mês, departamento e área.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={exportCSV}>
            <Download className="h-4 w-4" /> Exportar CSV
          </button>
          <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="card grid gap-2 p-3 sm:grid-cols-3 no-print">
        <div>
          <label className="label">Mês</label>
          <input type="month" className="input py-2 text-sm" value={month} onChange={(e) => setMonth(e.target.value)} />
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
            Relatório do Espaço CEREJA · {format(new Date(`${month}-02`), "MMMM 'de' yyyy", { locale: ptBR })}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: "Aprovadas", value: stats.approved.length, tone: "text-emerald-700" },
              { label: "Recusadas", value: stats.rejected.length, tone: "text-cherry-600" },
              { label: "Canceladas", value: stats.cancelled.length, tone: "text-slate-600" },
              { label: "Público estimado", value: stats.audience, tone: "text-brand-800" },
            ].map((item) => (
              <div key={item.label} className="card p-4">
                <p className={`text-2xl font-semibold ${item.tone}`}>{item.value}</p>
                <p className="text-xs text-slate-500">{item.label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="card p-4">
              <h2 className="text-sm font-semibold">Uso por departamento</h2>
              <div className="mt-3 space-y-2">
                {stats.byDepartment.length === 0 && (
                  <p className="text-sm text-slate-500">Sem reservas aprovadas no período.</p>
                )}
                {stats.byDepartment.map(([name, value]) => (
                  <div key={name}>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span className="truncate">{name}</span>
                      <span className="font-semibold">{value}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-brand-700"
                        style={{ width: `${(value / maxDepartment) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-4">
              <h2 className="text-sm font-semibold">Uso por área</h2>
              <div className="mt-3 space-y-2">
                {stats.bySpace.length === 0 && (
                  <p className="text-sm text-slate-500">Sem reservas aprovadas no período.</p>
                )}
                {stats.bySpace.map(([id, value]) => (
                  <div key={id}>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>{spaceShort(id)}</span>
                      <span className="font-semibold">{value}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-cherry-500"
                        style={{ width: `${(value / maxSpace) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Data</th>
                    <th className="px-3 py-2">Horário</th>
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
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatDateBR(booking.booking_date)}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {timeLabel(booking.start_time)}–{timeLabel(booking.end_time)}
                      </td>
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
                      <td colSpan={9} className="px-3 py-8 text-center text-slate-500">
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
