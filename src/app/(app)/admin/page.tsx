"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { addDays } from "date-fns";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Loader2,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import type { Booking } from "@/lib/types";
import { dateToISO, formatDateBR, spaceShort, timeLabel, todayISO } from "@/lib/utils";

export default function AdminHomePage() {
  const [pendingBookings, setPendingBookings] = useState<Booking[]>([]);
  const [pendingUsers, setPendingUsers] = useState(0);
  const [weekCount, setWeekCount] = useState(0);
  const [monthCount, setMonthCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    const supabase = createClient();
    const today = todayISO();
    const weekEnd = dateToISO(addDays(new Date(), 7));
    const monthStart = `${today.slice(0, 7)}-01`;
    const monthEnd = dateToISO(new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0));

    const [bookingsResult, usersResult, weekResult, monthResult] = await Promise.all([
      supabase
        .from("bookings")
        .select("*, departments(name)")
        .eq("status", "pending")
        .order("starts_at", { ascending: true })
        .limit(5),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("is_approved", false),
      supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .gte("booking_date", today)
        .lte("booking_date", weekEnd),
      supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .gte("booking_date", monthStart)
        .lte("booking_date", monthEnd),
    ]);

    setPendingBookings((bookingsResult.data ?? []) as Booking[]);
    setPendingUsers(usersResult.count ?? 0);
    setWeekCount(weekResult.count ?? 0);
    setMonthCount(monthResult.count ?? 0);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(() => load(true), ['bookings', 'profiles', 'manual_blocks']);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  const cards = [
    {
      label: "Pedidos aguardando",
      value: pendingBookings.length > 0 ? pendingBookings.length : 0,
      href: "/admin/reservas",
      icon: Clock,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Cadastros para liberar",
      value: pendingUsers,
      href: "/admin/usuarios",
      icon: UserCheck,
      tone: "bg-brand-50 text-brand-700",
    },
    {
      label: "Reservas nos próximos 7 dias",
      value: weekCount,
      href: "/admin/reservas",
      icon: CalendarCheck,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Reservas aprovadas no mês",
      value: monthCount,
      href: "/admin/relatorios",
      icon: Users,
      tone: "bg-slate-100 text-slate-700",
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Painel administrativo</h1>
        <p className="text-sm text-slate-500">
          Aprove pedidos, libere cadastros e acompanhe o uso do espaço.
        </p>
      </div>

      <Link
        href="/admin/hoje"
        className="card flex items-center gap-3 border-brand-100 bg-brand-50/60 p-4 transition hover:-translate-y-0.5"
      >
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <Sun className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-brand-950">Ver o que acontece hoje</p>
          <p className="text-xs text-slate-600">
            Uso em andamento, chaves, bloqueios, vistorias e lembretes de amanhã.
          </p>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-brand-700" />
      </Link>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="card p-4 transition hover:-translate-y-0.5">
              <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-3 text-2xl font-semibold text-brand-950">{card.value}</p>
              <p className="text-xs text-slate-500">{card.label}</p>
            </Link>
          );
        })}
      </div>

      <section className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Pedidos mais antigos aguardando</h2>
          <Link
            href="/admin/reservas"
            className="flex items-center gap-1 text-xs font-semibold text-brand-700"
          >
            Ver todos <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-3 space-y-2">
          {pendingBookings.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
              Nenhum pedido pendente.
            </p>
          )}
          {pendingBookings.map((booking) => (
            <Link
              key={booking.id}
              href="/admin/reservas"
              className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">
                  {booking.requester_name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {formatDateBR(booking.booking_date)} · {timeLabel(booking.start_time)} às{" "}
                  {timeLabel(booking.end_time)} · {booking.spaces.map(spaceShort).join(" + ")}
                </p>
              </div>
              <StatusBadge status={booking.status} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
