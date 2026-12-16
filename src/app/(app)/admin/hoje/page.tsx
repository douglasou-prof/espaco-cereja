"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays } from "date-fns";
import {
  BellRing,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  Hourglass,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  PlayCircle,
  RefreshCw,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import type { Booking, InspectionReport, WaitlistEntry } from "@/lib/types";
import {
  dateToISO,
  formatDateLongBR,
  formatTimeRange,
  spaceShort,
  timeLabel,
  todayISO,
  whatsappLink,
} from "@/lib/utils";

function parseRange(slot: string): [string, string] {
  const quoted = slot.match(/"([^"]+)"\s*,\s*"([^"]+)"/);
  const raw = quoted ? [quoted[1], quoted[2]] : slot.replace(/^[\[()]+|[\])]+$/g, "").split(",");
  const fix = (value: string) => {
    const v = value.trim().replace(/^"/, "").replace(/"$/, "").replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
    return new Date(v).toISOString();
  };
  return [fix(raw[0]), fix(raw[1])];
}

interface BlockWindow {
  space_id: string;
  slot: string;
  label: string;
}

function Section({
  title,
  icon: Icon,
  count,
  children,
}: {
  title: string;
  icon: typeof Clock;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Icon className="h-4 w-4 text-brand-700" />
        {title}
        {typeof count === "number" && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
            {count}
          </span>
        )}
      </h2>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
      {text}
    </p>
  );
}

function bookingMessage(prefix: string, booking: Booking) {
  return [
    `${prefix} (${"Espaço CEREJA"} - IASD Assis Chateaubriand)`,
    `Olá, ${booking.requester_name}!`,
    `Data: ${formatDateLongBR(booking.booking_date)}`,
    `Horário: ${formatTimeRange(booking.starts_at, booking.ends_at)}`,
    `Área(s): ${booking.spaces.map(spaceShort).join(", ")}`,
    booking.needs_keys
      ? "Retire as chaves da cozinha com o administrador e devolva ao final do uso."
      : "",
    "Lembre-se de deixar o espaço limpo e organizado.",
  ]
    .filter(Boolean)
    .join("\n");
}

export default function AdminTodayPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tomorrowBookings, setTomorrowBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<BlockWindow[]>([]);
  const [reports, setReports] = useState<InspectionReport[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    const supabase = createClient();
    const today = todayISO();
    const tomorrow = dateToISO(addDays(new Date(), 1));
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const [todayResult, tomorrowResult, blockResult, reportResult, waitResult] =
      await Promise.all([
        supabase
          .from("bookings")
          .select("*, departments(name)")
          .eq("booking_date", today)
          .in("status", ["pending", "approved"])
          .order("starts_at", { ascending: true }),
        supabase
          .from("bookings")
          .select("*, departments(name)")
          .eq("booking_date", tomorrow)
          .eq("status", "approved")
          .is("reminder_sent_at", null)
          .order("starts_at", { ascending: true }),
        supabase.rpc("blocked_windows", {
          p_from: dayStart.toISOString(),
          p_to: dayEnd.toISOString(),
        }),
        supabase
          .from("inspection_reports")
          .select("*")
          .gte("created_at", dayStart.toISOString())
          .order("created_at", { ascending: false }),
        supabase
          .from("waitlist")
          .select("*, profiles(full_name, phone)")
          .eq("status", "notified")
          .gte("booking_date", today)
          .order("booking_date", { ascending: true }),
      ]);

    setBookings((todayResult.data ?? []) as Booking[]);
    setTomorrowBookings((tomorrowResult.data ?? []) as Booking[]);
    setBlocks((blockResult.data ?? []) as BlockWindow[]);
    setReports((reportResult.data ?? []) as InspectionReport[]);
    setWaitlist((waitResult.data ?? []) as WaitlistEntry[]);
    setNow(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useLiveRefresh(() => load(true), ["bookings"]);

  const { inUse, upcoming, pending, keys } = useMemo(() => {
    const approved = bookings.filter((booking) => booking.status === "approved");
    return {
      inUse: approved.filter(
        (booking) =>
          new Date(booking.starts_at).getTime() <= now &&
          new Date(booking.ends_at).getTime() > now,
      ),
      upcoming: approved.filter((booking) => new Date(booking.starts_at).getTime() > now),
      pending: bookings.filter((booking) => booking.status === "pending"),
      keys: approved.filter((booking) => booking.needs_keys),
    };
  }, [bookings, now]);

  const bookingIds = useMemo(() => new Set(bookings.map((booking) => booking.id)), [bookings]);
  const todayReports = reports.filter((report) => bookingIds.has(report.booking_id));
  const bookingName = (id: string) =>
    bookings.find((booking) => booking.id === id)?.requester_name ?? "Solicitante";

  async function sendReminder(booking: Booking) {
    window.open(whatsappLink(booking.requester_phone, bookingMessage("Lembrete de reserva", booking)), "_blank");
    const supabase = createClient();
    await supabase.rpc("mark_reminder", { p_booking_id: booking.id });
    setTomorrowBookings((list) => list.filter((item) => item.id !== booking.id));
  }

  function notifyWaitlist(entry: WaitlistEntry) {
    const phone = entry.profiles?.phone ?? "";
    const message = [
      "Olá! Uma vaga foi liberada no Espaço CEREJA (IASD Assis Chateaubriand).",
      `Data: ${formatDateLongBR(entry.booking_date)}`,
      `Horário: ${timeLabel(entry.start_time)} às ${timeLabel(entry.end_time)}`,
      `Área(s): ${entry.spaces.map(spaceShort).join(", ")}`,
      "Faça sua reserva no app logo para garantir o horário.",
    ].join("\n");
    window.open(whatsappLink(phone, message), "_blank");
  }

  async function setWaitStatus(entry: WaitlistEntry, status: "done" | "cancelled") {
    const supabase = createClient();
    await supabase.from("waitlist").update({ status }).eq("id", entry.id);
    setWaitlist((list) => list.filter((item) => item.id !== entry.id));
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Hoje</h1>
          <p className="text-sm capitalize text-slate-500">{formatDateLongBR(todayISO())}</p>
        </div>
        <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => load()}>
          <RefreshCw className="h-4 w-4" /> Atualizar
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Section title="Em uso agora" icon={PlayCircle} count={inUse.length}>
          {inUse.length === 0 && <Empty text="Nenhum uso em andamento neste momento." />}
          {inUse.map((booking) => (
            <div key={booking.id} className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-sm font-semibold text-slate-800">{booking.requester_name}</p>
              <p className="text-xs text-slate-600">
                {formatTimeRange(booking.starts_at, booking.ends_at)} ·{" "}
                {booking.spaces.map(spaceShort).join(" + ")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {booking.requester_phone}
                {booking.needs_keys ? " · com chaves" : ""}
              </p>
            </div>
          ))}
        </Section>

        <Section title="Ainda começa hoje" icon={CalendarClock} count={upcoming.length}>
          {upcoming.length === 0 && <Empty text="Nenhum uso aprovado mais tarde hoje." />}
          {upcoming.map((booking) => (
            <div key={booking.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <p className="text-sm font-semibold text-slate-800">{booking.requester_name}</p>
              <p className="text-xs text-slate-600">
                {formatTimeRange(booking.starts_at, booking.ends_at)} ·{" "}
                {booking.spaces.map(spaceShort).join(" + ")}
              </p>
              <p className="mt-1 text-xs text-slate-500">{booking.requester_phone}</p>
            </div>
          ))}
        </Section>

        <Section title="Chaves para entregar" icon={KeyRound} count={keys.length}>
          {keys.length === 0 && <Empty text="Nenhuma reserva de hoje precisa de chaves." />}
          {keys.map((booking) => (
            <div key={booking.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">{booking.requester_name}</p>
                <p className="text-xs text-slate-600">
                  {formatTimeRange(booking.starts_at, booking.ends_at)}
                </p>
              </div>
              <a
                href={whatsappLink(
                  booking.requester_phone,
                  `Olá, ${booking.requester_name}! Lembrete: retire as chaves da cozinha do Espaço CEREJA e devolva ao final do uso.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn px-3 py-2 text-xs text-white"
                style={{ backgroundColor: "#25D366" }}
              >
                <MessageCircle className="h-4 w-4" /> Avisar
              </a>
            </div>
          ))}
        </Section>

        <Section title="Pedidos pendentes para hoje" icon={Clock} count={pending.length}>
          {pending.length === 0 && <Empty text="Nenhum pedido pendente para hoje." />}
          {pending.map((booking) => (
            <Link
              key={booking.id}
              href="/admin/reservas"
              className="flex items-center gap-2 rounded-xl border border-amber-100 bg-amber-50/40 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{booking.requester_name}</p>
                <p className="truncate text-xs text-slate-600">
                  {formatTimeRange(booking.starts_at, booking.ends_at)} ·{" "}
                  {booking.spaces.map(spaceShort).join(" + ")}
                </p>
              </div>
              <StatusBadge status={booking.status} />
            </Link>
          ))}
        </Section>

        <Section title="Bloqueios de hoje" icon={Lock} count={blocks.length}>
          {blocks.length === 0 && <Empty text="Nenhum bloqueio hoje." />}
          {blocks.map((block, index) => (
            <div key={`${block.space_id}-${index}`} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-sm font-semibold text-slate-800">{block.label}</p>
              <p className="text-xs text-slate-600">
                {spaceShort(block.space_id)} ·{" "}
                {(() => {
                  const [start, end] = parseRange(block.slot);
                  return formatTimeRange(start, end);
                })()}
              </p>
            </div>
          ))}
        </Section>

        <Section title="Vistorias registradas hoje" icon={Camera} count={todayReports.length}>
          {todayReports.length === 0 && <Empty text="Nenhuma vistoria registrada hoje." />}
          {todayReports.map((report) => (
            <div key={report.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <p className="text-sm font-semibold text-slate-800">{bookingName(report.booking_id)}</p>
              <p className="text-xs text-slate-600">{report.description}</p>
              <p className="mt-1 text-xs text-slate-500">
                {new Date(report.created_at).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {report.photo_urls.length > 0 ? ` · ${report.photo_urls.length} foto(s)` : ""}
              </p>
            </div>
          ))}
        </Section>
      </div>

      <Section title="Lembretes de amanhã (WhatsApp)" icon={BellRing} count={tomorrowBookings.length}>
        {tomorrowBookings.length === 0 && <Empty text="Nenhum lembrete pendente para amanhã." />}
        {tomorrowBookings.map((booking) => (
          <div key={booking.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{booking.requester_name}</p>
              <p className="truncate text-xs text-slate-600">
                {formatTimeRange(booking.starts_at, booking.ends_at)} · {booking.requester_phone}
                {booking.needs_keys ? " · chaves" : ""}
              </p>
            </div>
            <button
              type="button"
              className="btn shrink-0 px-3 py-2 text-xs text-white"
              style={{ backgroundColor: "#25D366" }}
              onClick={() => sendReminder(booking)}
            >
              <MessageCircle className="h-4 w-4" /> Enviar lembrete
            </button>
          </div>
        ))}
      </Section>

      <Section title="Lista de espera com vaga liberada" icon={Hourglass} count={waitlist.length}>
        {waitlist.length === 0 && (
          <Empty text="Nenhum membro aguardando aviso de vaga liberada." />
        )}
        {waitlist.map((entry) => (
          <div key={entry.id} className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                {entry.profiles?.full_name ?? "Membro"}
              </p>
              <p className="text-xs text-slate-600">
                {formatDateLongBR(entry.booking_date)} · {timeLabel(entry.start_time)} às{" "}
                {timeLabel(entry.end_time)} · {entry.spaces.map(spaceShort).join(" + ")}
              </p>
              {entry.profiles?.phone && (
                <p className="text-xs text-slate-500">{entry.profiles.phone}</p>
              )}
              {entry.note && <p className="mt-1 text-xs italic text-slate-500">“{entry.note}”</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn px-3 py-2 text-xs text-white"
                style={{ backgroundColor: "#25D366" }}
                onClick={() => notifyWaitlist(entry)}
              >
                <MessageCircle className="h-4 w-4" /> Avisar pelo WhatsApp
              </button>
              <button
                type="button"
                className="btn-secondary px-3 py-2 text-xs"
                onClick={() => setWaitStatus(entry, "done")}
              >
                <CheckCircle2 className="h-4 w-4" /> Já resolveu
              </button>
            </div>
          </div>
        ))}
      </Section>
    </div>
  );
}
