"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import {
  Check,
  ChevronDown,
  Ban,
  Loader2,
  MessageCircle,
  Phone,
  Search,
  StickyNote,
  Users,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { SPACES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import type { Booking, BookingNote } from "@/lib/types";
import {
  cn,
  dateToISO,
  formatDateBR,
  formatDateLongBR,
  spaceShort,
  timeLabel,
  whatsappLink,
} from "@/lib/utils";

type StatusFilter = "pending" | "approved" | "rejected" | "cancelled" | "all";

export default function AdminBookingsPage() {
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [space, setSpace] = useState("todos");
  const [from, setFrom] = useState(dateToISO(addDays(new Date(), -30)));
  const [to, setTo] = useState(dateToISO(addDays(new Date(), 180)));
  const [search, setSearch] = useState("");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Booking | null>(null);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("bookings")
      .select("*, departments(name)")
      .gte("booking_date", from)
      .lte("booking_date", to)
      .order("starts_at", { ascending: true });

    if (status !== "all") query = query.eq("status", status);
    if (space !== "todos") query = query.contains("spaces", [space]);

    const { data } = await query;
    setBookings((data ?? []) as Booking[]);
    setLoading(false);
  }, [status, space, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(() => load(true), ['bookings', 'booking_notes']);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return bookings;
    return bookings.filter(
      (booking) =>
        booking.requester_name.toLowerCase().includes(term) ||
        (booking.departments?.name ?? "").toLowerCase().includes(term) ||
        booking.event_type.toLowerCase().includes(term),
    );
  }, [bookings, search]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Reservas</h1>
        <p className="text-sm text-slate-500">
          Aprove, recuse e registre observações sobre o uso do espaço.
        </p>
      </div>

      <div className="card space-y-3 p-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["pending", "Aguardando"],
              ["approved", "Aprovadas"],
              ["rejected", "Recusadas"],
              ["cancelled", "Canceladas"],
              ["all", "Todas"],
            ] as [StatusFilter, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold",
                status === value ? "bg-brand-900 text-white" : "bg-slate-100 text-slate-600",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              className="input py-2.5 pl-9 text-sm"
              placeholder="Buscar solicitante, departamento ou evento"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input py-2.5 text-sm" value={space} onChange={(e) => setSpace(e.target.value)}>
            <option value="todos">Todas as áreas</option>
            {SPACES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="date"
              className="input py-2.5 text-xs"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <input
              type="date"
              className="input py-2.5 text-xs"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <p className="card px-4 py-8 text-center text-sm text-slate-500">
          Nenhuma reserva com estes filtros.
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map((booking) => (
            <button
              key={booking.id}
              type="button"
              onClick={() => setSelected(booking)}
              className="card flex w-full items-center gap-3 p-3 text-left transition hover:border-brand-200"
            >
              <div className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-50">
                <span className="text-[10px] uppercase text-slate-500">
                  {format(new Date(`${booking.booking_date}T12:00:00`), "MMM")}
                </span>
                <span className="text-sm font-semibold text-slate-800">
                  {booking.booking_date.slice(8, 10)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {booking.requester_name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {timeLabel(booking.start_time)} às {timeLabel(booking.end_time)} ·{" "}
                  {booking.spaces.map(spaceShort).join(" + ")} · {booking.event_type}
                </p>
                <p className="truncate text-xs text-slate-400">
                  {booking.departments?.name ?? "Sem departamento"} ·{" "}
                  {booking.estimated_audience} pessoas
                </p>
              </div>
              <div className="hidden shrink-0 sm:block">
                <StatusBadge status={booking.status} />
                {booking.admin_override && (
                  <span className="chip ml-1 bg-amber-100 text-amber-800">Exceção admin</span>
                )}
                {booking.admin_override && (
                  <span className="chip ml-1 bg-amber-100 text-amber-800">Exceção admin</span>
                )}
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-slate-300" />
            </button>
          ))}
        </div>
      )}

      {selected && (
        <BookingModal
          booking={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function BookingModal({
  booking,
  onClose,
  onChanged,
}: {
  booking: Booking;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [notes, setNotes] = useState<BookingNote[]>([]);
  const [decision, setDecision] = useState("");
  const [postNote, setPostNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingNotes, setLoadingNotes] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("booking_notes")
      .select("*")
      .eq("booking_id", booking.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setNotes((data ?? []) as BookingNote[]);
        setLoadingNotes(false);
      });
  }, [booking.id]);

  async function review(nextStatus: "approved" | "rejected") {
    if (nextStatus === "rejected" && decision.trim().length < 3) {
      setError("Escreva o motivo da recusa.");
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("review_booking", {
      p_booking_id: booking.id,
      p_decision: nextStatus,
      p_notes: decision.trim() || null,
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message.replace(/^.*?:\s*/, ""));
      return;
    }
    onChanged();
  }

  async function cancelBooking() {
    if (cancelReason.trim().length < 3) {
      setError("Informe o motivo do cancelamento.");
      return;
    }
    if (!window.confirm("Cancelar esta reserva? O motivo ficará registrado e o solicitante deve ser avisado.")) return;
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("cancel_booking", {
      p_booking_id: booking.id,
      p_reason: cancelReason.trim(),
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setCancelReason("");
    onChanged();
  }

  async function savePostNote() {
    if (postNote.trim().length < 3) return;
    setSaving(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("add_booking_note", {
      p_booking_id: booking.id,
      p_note: postNote.trim(),
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setNotes((current) => [
      {
        id: `local-${Date.now()}`,
        booking_id: booking.id,
        author_name: "Você",
        note: postNote.trim(),
        created_at: new Date().toISOString(),
      },
      ...current,
    ]);
    setPostNote("");
  }

  const approvalMessage = [
    `Olá, ${booking.requester_name}! Sua reserva no Espaço CEREJA foi aprovada.`,
    `Data: ${formatDateLongBR(booking.booking_date)}`,
    `Horário: ${timeLabel(booking.start_time)} às ${timeLabel(booking.end_time)}`,
    `Área(s): ${booking.spaces.map(spaceShort).join(", ")}`,
    booking.needs_keys ? "As chaves devem ser retiradas com o administrador." : "",
    booking.use_ping_pong || booking.use_foosball
      ? "Redes, raquetes e bolinhas devem ser retiradas com o administrador."
      : "",
    "Lembre-se da vistoria na chegada e da limpeza ao final.",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 md:items-center md:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl md:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <StatusBadge status={booking.status} />
            <h2 className="mt-2 text-lg font-semibold">{booking.requester_name}</h2>
            <p className="text-xs text-slate-500">
              Pedido feito em {new Date(booking.created_at).toLocaleString("pt-BR")}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="font-semibold capitalize text-slate-800">
              {formatDateLongBR(booking.booking_date)}
            </p>
            <p className="text-slate-600">
              {timeLabel(booking.start_time)} às {timeLabel(booking.end_time)} ·{" "}
              {booking.spaces.map(spaceShort).join(" + ")}
            </p>
            <p className="text-slate-600">
              {booking.departments?.name ?? "Sem departamento"} · {booking.event_type}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a href={`tel:${booking.requester_phone}`} className="btn-secondary px-3 py-2 text-xs">
              <Phone className="h-4 w-4" /> {booking.requester_phone}
            </a>
            {booking.requester_email && (
              <a
                href={`mailto:${booking.requester_email}`}
                className="btn-secondary px-3 py-2 text-xs"
              >
                {booking.requester_email}
              </a>
            )}
            <a
              href={whatsappLink(
                booking.requester_phone,
                booking.status === "approved"
                  ? approvalMessage
                  : `Olá, ${booking.requester_name}! Sobre sua reserva no Espaço CEREJA em ${formatDateBR(
                      booking.booking_date,
                    )}.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="btn px-3 py-2 text-xs text-white"
              style={{ backgroundColor: "#25D366" }}
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <p className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-slate-400" /> {booking.estimated_audience} pessoas
            </p>
            <p>{booking.block_soccer_field ? "Campo bloqueado" : "Campo liberado"}</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {booking.use_ping_pong && (
              <span className="chip bg-slate-100 text-slate-600">Ping-pong</span>
            )}
            {booking.use_foosball && (
              <span className="chip bg-slate-100 text-slate-600">Pebolim</span>
            )}
            {booking.needs_keys && (
              <span className="chip bg-slate-100 text-slate-600">Chaves</span>
            )}
          </div>

          {booking.requester_notes && (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-500">Observações do solicitante</p>
              <p className="text-slate-700">{booking.requester_notes}</p>
            </div>
          )}

          {booking.admin_decision_notes && (
            <div className="rounded-xl bg-brand-50 p-3">
              <p className="text-xs font-semibold text-brand-700">Retorno registrado</p>
              <p className="text-brand-900">{booking.admin_decision_notes}</p>
            </div>
          )}

          {booking.status === "pending" && (
            <div className="space-y-2 rounded-xl border border-slate-200 p-3">
              <label className="label" htmlFor="decision">
                Observação da análise (obrigatória na recusa)
              </label>
              <textarea
                id="decision"
                className="input min-h-[70px] text-sm"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                placeholder="Ex.: liberado, mas a cozinha deve ser entregue limpa."
              />
              {error && <p className="text-xs text-cherry-700">{error}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-primary flex-1"
                  onClick={() => review("approved")}
                  disabled={saving}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Aprovar
                </button>
                <button
                  type="button"
                  className="btn-danger flex-1"
                  onClick={() => review("rejected")}
                  disabled={saving}
                >
                  <X className="h-4 w-4" /> Recusar
                </button>
              </div>
            </div>
          )}

          {booking.status === "approved" && (
            <div className="space-y-2 rounded-xl border border-cherry-200 bg-cherry-50 p-3">
              <p className="text-xs font-semibold text-cherry-700">Cancelar reserva aprovada</p>
              <label className="label" htmlFor="cancelReason">
                Motivo do cancelamento (obrigatório)
              </label>
              <textarea
                id="cancelReason"
                className="input min-h-[70px] text-sm"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex.: evento remarcado pelo departamento, problema no espaço."
              />
              {error && <p className="text-xs text-cherry-700">{error}</p>}
              <button
                type="button"
                className="btn-danger w-full"
                onClick={cancelBooking}
                disabled={saving}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                Cancelar reserva
              </button>
            </div>
          )}

          {booking.status === "cancelled" && booking.cancel_reason && (
            <div className="rounded-xl bg-slate-100 p-3">
              <p className="text-xs font-semibold text-slate-500">Motivo do cancelamento</p>
              <p className="text-slate-700">{booking.cancel_reason}</p>
            </div>
          )}

          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <StickyNote className="h-3.5 w-3.5" /> Anotações pós-uso
            </p>
            <div className="flex gap-2">
              <input
                className="input py-2 text-sm"
                value={postNote}
                onChange={(e) => setPostNote(e.target.value)}
                placeholder="Ex.: entregue limpo e chaves devolvidas"
              />
              <button
                type="button"
                className="btn-secondary px-3"
                onClick={savePostNote}
                disabled={saving || postNote.trim().length < 3}
              >
                Salvar
              </button>
            </div>
            {loadingNotes ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-300" />
            ) : (
              <ul className="space-y-1.5">
                {notes.map((note) => (
                  <li key={note.id} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
                    <span className="text-slate-700">{note.note}</span>
                    <span className="ml-1 text-slate-400">
                      — {note.author_name ?? "Admin"},{" "}
                      {new Date(note.created_at).toLocaleDateString("pt-BR")}
                    </span>
                  </li>
                ))}
                {notes.length === 0 && (
                  <li className="text-xs text-slate-400">Nenhuma anotação ainda.</li>
                )}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
