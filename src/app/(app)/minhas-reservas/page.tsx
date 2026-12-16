"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BellRing,
  Camera,
  CalendarPlus,
  ChevronDown,
  Hourglass,
  KeyRound,
  Loader2,
  MessageCircle,
  Users,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { useProfile } from "@/components/profile-context";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import type { Booking, InspectionReport, WaitlistEntry } from "@/lib/types";
import {
  cn,
  daysUntil,
  formatDateLongBR,
  formatDateBR,
  formatTimeRange,
  spaceShort,
  timeLabel,
  todayISO,
  whatsappLink,
} from "@/lib/utils";

type Tab = "proximas" | "anteriores";

export default function MinhasReservasPage() {
  const profile = useProfile();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reports, setReports] = useState<Record<string, InspectionReport[]>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("proximas");
  const [openId, setOpenId] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<Booking | null>(null);
  const [adminWhats, setAdminWhats] = useState<string[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("bookings")
      .select("*, departments(name)")
      .eq("user_id", profile.id)
      .order("starts_at", { ascending: false });

    const list = (data ?? []) as Booking[];
    setBookings(list);

    if (list.length > 0) {
      const { data: reportData } = await supabase
        .from("inspection_reports")
        .select("*")
        .in("booking_id", list.map((booking) => booking.id));

      const grouped: Record<string, InspectionReport[]> = {};
      ((reportData ?? []) as InspectionReport[]).forEach((report) => {
        grouped[report.booking_id] = [...(grouped[report.booking_id] ?? []), report];
      });
      setReports(grouped);
    }

    const { data: waitData } = await supabase
      .from("waitlist")
      .select("*")
      .eq("user_id", profile.id)
      .in("status", ["waiting", "notified"])
      .order("booking_date", { ascending: true });
    setWaitlist((waitData ?? []) as WaitlistEntry[]);

    setLoading(false);
  }, [profile.id]);

  useEffect(() => {
    load();
    const supabase = createClient();
    supabase.rpc("contact_info").then(({ data }) => {
      const info = data as { admin_whatsapps?: string[] } | null;
      setAdminWhats(info?.admin_whatsapps ?? []);
    });
  }, [load]);

  useLiveRefresh(() => load(true), ["bookings"]);

  const today = todayISO();

  const visible = useMemo(() => {
    return bookings.filter((booking) => {
      const future = booking.booking_date >= today;
      return tab === "proximas" ? future : !future;
    });
  }, [bookings, tab, today]);

  async function cancelBooking(booking: Booking) {
    if (!window.confirm("Deseja cancelar esta reserva? A vaga será liberada na agenda.")) return;
    const supabase = createClient();
    const { error } = await supabase.rpc("cancel_booking", { p_booking_id: booking.id });
    if (error) {
      window.alert(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    load();
  }

  async function markReminder(booking: Booking) {
    const supabase = createClient();
    await supabase.rpc("mark_reminder", { p_booking_id: booking.id });
    const lines = [
      `Lembrete: sua reserva no Espaço CEREJA da Igreja Adventista do Sétimo Dia de Assis Chateaubriand está confirmada.`,
      `Data: ${formatDateLongBR(booking.booking_date)}`,
      `Horário: ${formatTimeRange(booking.starts_at, booking.ends_at)}`,
      `Área(s): ${booking.spaces.map(spaceShort).join(", ")}`,
      booking.needs_keys
        ? "Lembrete importante: retire as chaves da cozinha com o administrador e devolva ao final do uso."
        : "",
      "Lembre-se de deixar o espaço limpo e organizado.",
    ].filter(Boolean);
    const target = adminWhats[0] ?? "";
    window.open(
      whatsappLink(target, lines.join("\n")),
      "_blank",
      "noopener,noreferrer",
    );
    load();
  }

  async function leaveWaitlist(entry: WaitlistEntry) {
    if (!window.confirm("Sair da lista de espera deste horário?")) return;
    const supabase = createClient();
    await supabase.from("waitlist").update({ status: "cancelled" }).eq("id", entry.id);
    load();
  }

  const pendingCount = bookings.filter((booking) => booking.status === "pending").length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Minhas reservas</h1>
          <p className="text-sm text-slate-500">
            {pendingCount > 0
              ? `${pendingCount} reserva(s) aguardando aprovação.`
              : "Acompanhe seus pedidos e o histórico."}
          </p>
        </div>
        <Link href="/reservar" className="btn-secondary shrink-0 px-3 py-2 text-xs">
          <CalendarPlus className="h-4 w-4" /> Nova
        </Link>
      </div>

      <div className="flex gap-2">
        {(
          [
            ["proximas", "Próximas"],
            ["anteriores", "Anteriores"],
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

      {waitlist.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
            <Hourglass className="h-4 w-4 text-brand-700" /> Lista de espera
          </h2>
          {waitlist.map((entry) => {
            const released = entry.status === "notified";
            const query = new URLSearchParams({
              data: entry.booking_date,
              inicio: timeLabel(entry.start_time),
              fim: timeLabel(entry.end_time),
              areas: entry.spaces.join(","),
            }).toString();
            return (
              <div
                key={entry.id}
                className={cn(
                  "card space-y-2 p-3 text-sm",
                  released && "ring-2 ring-emerald-400",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {released ? (
                    <span className="chip bg-emerald-100 font-semibold text-emerald-800">
                      Vaga liberada!
                    </span>
                  ) : (
                    <span className="chip bg-slate-100 text-slate-600">Aguardando vaga</span>
                  )}
                  <span className="font-medium capitalize">{formatDateBR(entry.booking_date)}</span>
                  <span className="text-xs text-slate-500">
                    {timeLabel(entry.start_time)} às {timeLabel(entry.end_time)} ·{" "}
                    {entry.spaces.map(spaceShort).join(" + ")}
                  </span>
                </div>
                {released && (
                  <p className="text-xs text-emerald-800">
                    A reserva deste horário foi liberada. Faça sua reserva logo para garantir.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/reservar?${query}`}
                    className={cn("px-3 py-2 text-xs", released ? "btn-primary" : "btn-secondary")}
                  >
                    <CalendarPlus className="h-4 w-4" /> Reservar este horário
                  </Link>
                  <button
                    type="button"
                    className="btn px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                    onClick={() => leaveWaitlist(entry)}
                  >
                    <X className="h-4 w-4" /> Sair da lista
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-slate-600">Nenhuma reserva nesta aba.</p>
          <Link href="/reservar" className="btn-primary mt-4">
            <CalendarPlus className="h-4 w-4" /> Fazer uma reserva
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((booking) => {
            const open = openId === booking.id;
            const bookingReports = reports[booking.id] ?? [];
            const canCancel = ["pending", "approved"].includes(booking.status);
            const canReport = booking.status === "approved" && booking.booking_date >= today;
            const canRemind =
              booking.status === "approved" &&
              !booking.reminder_sent_at &&
              daysUntil(booking.booking_date) <= 3 &&
              new Date(booking.starts_at).getTime() > Date.now();

            return (
              <article key={booking.id} className="card overflow-hidden">
                <button
                  type="button"
                  className="flex w-full items-start gap-3 p-4 text-left"
                  onClick={() => setOpenId(open ? null : booking.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={booking.status} />
                      <span className="text-xs text-slate-500">
                        {booking.spaces.map(spaceShort).join(" + ")}
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold capitalize text-slate-800">
                      {formatDateLongBR(booking.booking_date)}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {timeLabel(booking.start_time)} às {timeLabel(booking.end_time)} ·{" "}
                      {booking.event_type}
                      {booking.departments?.name ? ` · ${booking.departments.name}` : ""}
                    </p>
                  </div>
                  <ChevronDown
                    className={cn("mt-1 h-5 w-5 shrink-0 text-slate-400 transition", open && "rotate-180")}
                  />
                </button>

                {open && (
                  <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4 text-sm">
                    <div className="grid gap-2 text-slate-600 sm:grid-cols-2">
                      <p className="flex items-center gap-1.5">
                        <Users className="h-4 w-4 text-slate-400" /> {booking.estimated_audience}{" "}
                        pessoas estimadas
                      </p>
                      <p>Solicitado em {new Date(booking.created_at).toLocaleDateString("pt-BR")}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {booking.use_ping_pong && (
                        <span className="chip bg-white text-slate-600 ring-1 ring-slate-200">
                          Ping-pong
                        </span>
                      )}
                      {booking.use_foosball && (
                        <span className="chip bg-white text-slate-600 ring-1 ring-slate-200">
                          Pebolim
                        </span>
                      )}
                      {booking.needs_keys && (
                        <span className="chip bg-white text-slate-600 ring-1 ring-slate-200">
                          Chaves da cozinha
                        </span>
                      )}
                      {booking.block_soccer_field && (
                        <span className="chip bg-white text-slate-600 ring-1 ring-slate-200">
                          Campo bloqueado
                        </span>
                      )}
                    </div>

                    {booking.status === "approved" && booking.needs_keys && (
                      <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                        <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
                        Retire as chaves da cozinha com o administrador antes do uso e devolva ao
                        final.
                      </p>
                    )}

                    {booking.requester_notes && (
                      <p className="rounded-xl bg-white p-3 text-slate-600">
                        <span className="block text-xs font-semibold text-slate-500">
                          Suas observações
                        </span>
                        {booking.requester_notes}
                      </p>
                    )}

                    {booking.admin_decision_notes && (
                      <p className="rounded-xl bg-white p-3 text-slate-600">
                        <span className="block text-xs font-semibold text-slate-500">
                          Retorno do administrador
                        </span>
                        {booking.admin_decision_notes}
                      </p>
                    )}

                    {booking.admin_post_use_notes && (
                      <p className="rounded-xl bg-white p-3 text-slate-600">
                        <span className="block text-xs font-semibold text-slate-500">
                          Anotação pós-uso
                        </span>
                        {booking.admin_post_use_notes}
                      </p>
                    )}

                    {bookingReports.length > 0 && (
                      <div className="rounded-xl bg-white p-3 text-slate-600">
                        <span className="block text-xs font-semibold text-slate-500">
                          Vistorias registradas
                        </span>
                        {bookingReports.map((report) => (
                          <p key={report.id} className="mt-1 text-xs">
                            {new Date(report.created_at).toLocaleString("pt-BR")} ·{" "}
                            {report.description}
                            {report.photo_urls.length > 0
                              ? ` (${report.photo_urls.length} foto(s))`
                              : ""}
                          </p>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      {canReport && (
                        <button
                          type="button"
                          className="btn-secondary px-3 py-2 text-xs"
                          onClick={() => setReportFor(booking)}
                        >
                          <Camera className="h-4 w-4" /> Vistoria (opcional)
                        </button>
                      )}

                      {canRemind && (
                        <button
                          type="button"
                          className="btn px-3 py-2 text-xs text-white"
                          style={{ backgroundColor: "#25D366" }}
                          onClick={() => markReminder(booking)}
                        >
                          <BellRing className="h-4 w-4" /> Receber lembrete no WhatsApp
                        </button>
                      )}

                      {booking.status === "pending" && adminWhats.length > 0 && (
                        <a
                          href={whatsappLink(
                            adminWhats[0],
                            `Olá! Gostaria de saber sobre a minha reserva do dia ${formatDateLongBR(
                              booking.booking_date,
                            )} (${timeLabel(booking.start_time)} às ${timeLabel(
                              booking.end_time,
                            )}) no Espaço CEREJA.`,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn px-3 py-2 text-xs text-white"
                          style={{ backgroundColor: "#25D366" }}
                        >
                          <MessageCircle className="h-4 w-4" /> Falar com administrador
                        </a>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          className="btn px-3 py-2 text-xs text-cherry-600 ring-1 ring-cherry-200 hover:bg-cherry-50"
                          onClick={() => cancelBooking(booking)}
                        >
                          <X className="h-4 w-4" /> Cancelar reserva
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {reportFor && (
        <ReportModal
          booking={reportFor}
          onClose={() => setReportFor(null)}
          onSaved={() => {
            setReportFor(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ReportModal({
  booking,
  onClose,
  onSaved,
}: {
  booking: Booking;
  onClose: () => void;
  onSaved: () => void;
}) {
  const profile = useProfile();
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (description.trim().length < 5) {
      setError("Descreva o problema encontrado.");
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();
    const uploaded: string[] = [];

    if (files) {
      for (const file of Array.from(files).slice(0, 3)) {
        const path = `${profile.id}/${booking.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "")}`;
        const { error: uploadError } = await supabase.storage
          .from("vistorias")
          .upload(path, file, { contentType: file.type });
        if (uploadError) {
          setError("Não foi possível enviar a foto. Tente sem foto.");
          setSaving(false);
          return;
        }
        uploaded.push(path);
      }
    }

    const { error: insertError } = await supabase.from("inspection_reports").insert({
      booking_id: booking.id,
      user_id: profile.id,
      description: description.trim(),
      photo_urls: uploaded,
    });

    setSaving(false);

    if (insertError) {
      setError("Não foi possível registrar a vistoria.");
      return;
    }

    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 md:items-center">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold">Vistoria (opcional)</h2>
            <p className="text-xs text-slate-500">
              {formatDateLongBR(booking.booking_date)} · {booking.spaces.map(spaceShort).join(" + ")}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Segurança a mais para quem usa o espaço: registre aqui qualquer item danificado
              antes de começar (com foto, se quiser). Isso protege você de responsabilidade por
              danos anteriores.
            </p>
          </div>

          <textarea
            className="input min-h-[90px]"
            placeholder="Ex.: a rede do ping-pong está rasgada; a cadeira da cozinha está com o pé solto."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <label className="flex items-center gap-2 text-sm text-slate-600">
            <Camera className="h-4 w-4 text-slate-400" />
            <span className="text-xs text-slate-500">Fotos (opcional)</span>
            <input
              type="file"
              accept="image/*"
              multiple
              capture="environment"
              className="text-xs"
              onChange={(e) => setFiles(e.target.files)}
            />
          </label>

          {error && <p className="text-xs text-cherry-700">{error}</p>}

          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="btn-primary flex-1" onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
