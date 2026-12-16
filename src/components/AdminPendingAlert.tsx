"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  CalendarCheck,
  Check,
  Loader2,
  Package,
  Phone,
  UserPlus,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { formatDateBR, spaceShort, whatsappLink } from "@/lib/utils";

type PendingBooking = {
  id: string;
  requester_name: string;
  requester_phone: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  spaces: string[];
};

type PendingUser = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
};

type PendingLoan = {
  id: string;
  kind: "request" | "return";
  member: string;
  phone: string | null;
  event_name: string | null;
  ministry: string | null;
  pickup_date: string;
  return_date: string;
  items: string;
  damage_notes: string | null;
};

const SESSION_KEY = "cereja-pendencias-abertas";

function hm(value: string): string {
  return value.slice(0, 5);
}

export function AdminPendingAlert() {
  const [bookings, setBookings] = useState<PendingBooking[]>([]);
  const [users, setUsers] = useState<PendingUser[]>([]);
  const [loans, setLoans] = useState<PendingLoan[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const supabase = createClient();
    const [b, u, l] = await Promise.all([
      supabase
        .from("bookings")
        .select("id, requester_name, requester_phone, booking_date, start_time, end_time, spaces")
        .eq("status", "pending")
        .order("starts_at"),
      supabase
        .from("profiles")
        .select("id, full_name, email, phone, created_at")
        .eq("is_approved", false)
        .order("created_at"),
      supabase
        .from("loans")
        .select(
          "id, status, event_name, ministry, pickup_date, return_date, damage_notes, profiles(full_name, phone), loan_lines(item_name, quantity)",
        )
        .in("status", ["pending", "return_pending"])
        .order("created_at"),
    ]);
    setBookings((b.data ?? []) as PendingBooking[]);
    setUsers((u.data ?? []) as PendingUser[]);
    setLoans(
      ((l.data ?? []) as unknown as Array<{
        id: string;
        status: string;
        event_name: string | null;
        ministry: string | null;
        pickup_date: string;
        return_date: string;
        damage_notes: string | null;
        profiles: { full_name: string; phone: string | null } | null;
        loan_lines: { item_name: string; quantity: number }[];
      }>).map((row) => ({
        id: row.id,
        kind: row.status === "pending" ? "request" : "return",
        member: row.profiles?.full_name ?? "Membro",
        phone: row.profiles?.phone ?? null,
        event_name: row.event_name,
        ministry: row.ministry,
        pickup_date: row.pickup_date,
        return_date: row.return_date,
        items: (row.loan_lines ?? []).map((line) => `${line.quantity}× ${line.item_name}`).join(", "),
        damage_notes: row.damage_notes,
      })),
    );
    return (b.data?.length ?? 0) + (u.data?.length ?? 0) + (l.data?.length ?? 0);
  }, []);

  useEffect(() => {
    load().then((total) => {
      // Abre sozinho uma vez por sessão, logo depois do login.
      if (total > 0 && !window.sessionStorage.getItem(SESSION_KEY)) {
        window.sessionStorage.setItem(SESSION_KEY, "1");
        setOpen(true);
      }
    });
  }, [load]);

  useLiveRefresh(load, ["bookings", "profiles", "loans", "loan_access"]);

  const total = bookings.length + users.length + loans.length;

  if (total === 0 && !open) return null;

  async function reviewBooking(id: string, decision: "approved" | "rejected", notes: string) {
    setBusy(id);
    const supabase = createClient();
    const { error } = await supabase.rpc("review_booking", {
      p_booking_id: id,
      p_decision: decision,
      p_notes: notes.trim() || null,
    });
    setBusy(null);
    if (error) {
      setNotice(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setNotice(decision === "approved" ? "Reserva aprovada." : "Reserva recusada.");
    await load();
  }

  async function approveUser(id: string) {
    setBusy(id);
    const supabase = createClient();
    const { error } = await supabase.from("profiles").update({ is_approved: true }).eq("id", id);
    setBusy(null);
    if (error) {
      setNotice("Não foi possível aprovar o usuário.");
      return;
    }
    setNotice("Usuário aprovado.");
    await load();
  }

  async function reviewLoan(id: string, approve: boolean, notes: string) {
    setBusy(id);
    const supabase = createClient();
    const { error } = await supabase.rpc("loan_review", {
      p_loan_id: id,
      p_decision: approve ? "approved" : "rejected",
      p_notes: notes.trim() || null,
    });
    setBusy(null);
    if (error) {
      setNotice(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setNotice(approve ? "Empréstimo aprovado." : "Empréstimo negado.");
    await load();
  }

  async function acceptReturn(id: string) {
    setBusy(id);
    const supabase = createClient();
    const { error } = await supabase.rpc("loan_return_review", {
      p_loan_id: id,
      p_approve: true,
      p_notes: null,
    });
    setBusy(null);
    if (error) {
      setNotice(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setNotice("Entrega aceita.");
    await load();
  }

  function rejectField(id: string, placeholder: string, onConfirm: (note: string) => void) {
    return (
      <div className="mt-2 space-y-1.5">
        <textarea
          className="input min-h-[60px] text-sm"
          placeholder={placeholder}
          value={rejecting[id] ?? ""}
          onChange={(e) => setRejecting({ ...rejecting, [id]: e.target.value })}
        />
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-lg bg-cherry-600 px-3 py-1.5 text-xs font-semibold text-white"
            onClick={() => onConfirm(rejecting[id] ?? "")}
          >
            Confirmar recusa
          </button>
          <button
            type="button"
            className="rounded-lg px-3 py-1.5 text-xs text-slate-500"
            onClick={() => {
              const next = { ...rejecting };
              delete next[id];
              setRejecting(next);
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {!open && total > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-20 right-3 z-40 flex items-center gap-2 rounded-full bg-cherry-600 px-4 py-3 text-sm font-semibold text-white shadow-xl animate-pulse md:bottom-5"
        >
          <BellRing className="h-4 w-4" />
          {total} pendência{total > 1 ? "s" : ""}
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 md:items-center">
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 p-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <BellRing className="h-5 w-5 text-cherry-600" />
                  {total === 0 ? "Tudo em dia" : `${total} pendência${total > 1 ? "s" : ""} para analisar`}
                </h2>
                <p className="text-xs text-slate-500">Resolva aqui mesmo, sem precisar abrir as telas do painel.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {notice && (
                <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">{notice}</p>
              )}
              {total === 0 && <p className="text-sm text-slate-500">Nenhuma pendência no momento.</p>}

              {bookings.length > 0 && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <CalendarCheck className="h-4 w-4" /> Reservas ({bookings.length})
                  </h3>
                  {bookings.map((b) => (
                    <div key={b.id} className="rounded-xl border border-slate-200 p-3">
                      <p className="text-sm font-semibold text-slate-800">{b.requester_name}</p>
                      <p className="text-xs text-slate-600">
                        {formatDateBR(b.booking_date)} · {hm(b.start_time)} às {hm(b.end_time)} ·{" "}
                        {b.spaces.map(spaceShort).join(", ")}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy === b.id}
                          className="btn-primary px-3 py-1.5 text-xs"
                          onClick={() => reviewBooking(b.id, "approved", "")}
                        >
                          {busy === b.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                          Aprovar
                        </button>
                        {!rejecting[b.id] && (
                          <button
                            type="button"
                            className="btn-secondary px-3 py-1.5 text-xs"
                            onClick={() => setRejecting({ ...rejecting, [b.id]: "" })}
                          >
                            Recusar
                          </button>
                        )}
                        {b.requester_phone && (
                          <a
                            href={whatsappLink(b.requester_phone, `Olá ${b.requester_name.split(" ")[0]}, sobre sua reserva do CEREJA:`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg p-2 text-[#25D366] hover:bg-slate-50"
                            aria-label="WhatsApp"
                          >
                            <Phone className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                      {rejecting[b.id] !== undefined &&
                        rejectField(b.id, "Motivo da recusa (opcional)", (note) => reviewBooking(b.id, "rejected", note))}
                    </div>
                  ))}
                </section>
              )}

              {users.length > 0 && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <UserPlus className="h-4 w-4" /> Novos cadastros ({users.length})
                  </h3>
                  {users.map((u) => (
                    <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">{u.full_name || "Sem nome"}</p>
                        <p className="truncate text-xs text-slate-500">{u.email}</p>
                        {u.phone && <p className="text-xs text-slate-500">{u.phone}</p>}
                      </div>
                      <button
                        type="button"
                        disabled={busy === u.id}
                        className="btn-primary px-3 py-1.5 text-xs"
                        onClick={() => approveUser(u.id)}
                      >
                        {busy === u.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        Aprovar
                      </button>
                    </div>
                  ))}
                </section>
              )}

              {loans.length > 0 && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <Package className="h-4 w-4" /> Empréstimos ({loans.length})
                  </h3>
                  {loans.map((loan) => (
                    <div key={loan.id} className="rounded-xl border border-slate-200 p-3">
                      <p className="text-sm font-semibold text-slate-800">
                        {loan.member}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          · {loan.kind === "request" ? "pedido novo" : "devolução para avaliar"}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {loan.event_name ? `Evento: ${loan.event_name}` : ""}
                        {loan.ministry ? ` · ${loan.ministry}` : ""}
                      </p>
                      <p className="text-xs text-slate-600">
                        {formatDateBR(loan.pickup_date)} a {formatDateBR(loan.return_date)} · {loan.items}
                      </p>
                      {loan.damage_notes && (
                        <p className="mt-1 rounded-lg bg-cherry-50 p-2 text-xs text-cherry-700">
                          Avaria relatada: {loan.damage_notes}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {loan.kind === "request" ? (
                          <>
                            <button
                              type="button"
                              disabled={busy === loan.id}
                              className="btn-primary px-3 py-1.5 text-xs"
                              onClick={() => reviewLoan(loan.id, true, "")}
                            >
                              {busy === loan.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                              Aprovar
                            </button>
                            {!rejecting[loan.id] && (
                              <button
                                type="button"
                                className="btn-secondary px-3 py-1.5 text-xs"
                                onClick={() => setRejecting({ ...rejecting, [loan.id]: "" })}
                              >
                                Negar
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy === loan.id}
                              className="btn-primary px-3 py-1.5 text-xs"
                              onClick={() => acceptReturn(loan.id)}
                            >
                              {busy === loan.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                              Aceitar entrega
                            </button>
                            <Link
                              href="/admin/emprestimos"
                              className="text-xs font-medium text-cherry-700 underline"
                              onClick={() => setOpen(false)}
                            >
                              Não aceitar (com motivo)
                            </Link>
                          </>
                        )}
                      </div>
                      {loan.kind === "request" &&
                        rejecting[loan.id] !== undefined &&
                        rejectField(loan.id, "Motivo da negativa (opcional)", (note) => reviewLoan(loan.id, false, note))}
                    </div>
                  ))}
                </section>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-3">
              <Link
                href="/admin"
                className="text-xs font-medium text-brand-700"
                onClick={() => setOpen(false)}
              >
                Ir para o painel
              </Link>
              <button type="button" className="btn-secondary px-4 py-2 text-xs" onClick={() => setOpen(false)}>
                Ver depois
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
