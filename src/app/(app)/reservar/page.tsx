"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Shield,
} from "lucide-react";
import { useProfile } from "@/components/profile-context";
import {
  ADVANCE_WARNING,
  EVENT_TYPES,
  PERIOD_SHORTCUTS,
  SPACES,
  TERMS_TEXT,
} from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { CalendarEntry, Department } from "@/lib/types";
import {
  cn,
  dateToISO,
  daysUntil,
  formatDateLongBR,
  formatPhoneBR,
  formatTimeRange,
  onlyDigits,
  spaceShort,
  todayISO,
  whatsappLink,
} from "@/lib/utils";

function minutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + (m || 0);
}

function ReservarForm() {
  const profile = useProfile();
  const searchParams = useSearchParams();
  const initialDate = searchParams.get("data") ?? todayISO();

  const [date, setDate] = useState(initialDate);
  const initialAreas = (searchParams.get("areas") ?? "").split(",").filter(Boolean);
  const [start, setStart] = useState(searchParams.get("inicio") ?? "08:00");
  const [end, setEnd] = useState(searchParams.get("fim") ?? "12:00");
  const [selectedSpaces, setSelectedSpaces] = useState<string[]>(
    initialAreas.length > 0 ? initialAreas : ["cozinha"],
  );
  const [blockSoccer, setBlockSoccer] = useState<boolean | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [customLabel, setCustomLabel] = useState("");
  const [audience, setAudience] = useState(30);
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(formatPhoneBR(profile.phone ?? ""));
  const [email, setEmail] = useState(profile.email ?? "");
  const [pingPong, setPingPong] = useState(false);
  const [foosball, setFoosball] = useState(false);
  const [keys, setKeys] = useState(false);
  const [notes, setNotes] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [dayEntries, setDayEntries] = useState<CalendarEntry[]>([]);
  const [adminWhats, setAdminWhats] = useState<string[]>([]);
  const [loadingDay, setLoadingDay] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const [waitJoined, setWaitJoined] = useState(false);
  const [waitSaving, setWaitSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("departments")
      .select("id, name, active, sort_order")
      .eq("active", true)
      .order("sort_order")
      .then(({ data }) => {
        const list = (data ?? []) as Department[];
        setDepartments(list);
        if (list.length > 0) setDepartmentId((current) => current || list[0].id);
      });

    supabase.rpc("contact_info").then(({ data }) => {
      const info = data as { admin_whatsapps?: string[] } | null;
      setAdminWhats(info?.admin_whatsapps ?? []);
    });
  }, []);

  const loadDay = useCallback(async (day: string) => {
    setLoadingDay(true);
    const supabase = createClient();
    const { data } = await supabase.rpc("public_calendar", { p_from: day, p_to: day });
    setDayEntries((data ?? []) as CalendarEntry[]);
    setLoadingDay(false);
  }, []);

  useEffect(() => {
    setWaitJoined(false);
  }, [date, start, end, selectedSpaces, blockSoccer]);

  useEffect(() => {
    if (date) loadDay(date);
  }, [date, loadDay]);

  const needsSoccerAnswer =
    !selectedSpaces.includes("campo") && !selectedSpaces.includes("completo");

  const expandedSpaces = useMemo(() => {
    if (selectedSpaces.includes("completo")) return ["cozinha", "quadra", "campo", "completo"];
    if (blockSoccer) return [...selectedSpaces, "campo", "quadra"];
    return selectedSpaces;
  }, [selectedSpaces, blockSoccer]);

  const { blockedReason, conflictReason } = useMemo(() => {
    if (!date || !start || !end || minutes(end) <= minutes(start)) {
      return { blockedReason: null, conflictReason: null };
    }
    const startAt = new Date(`${date}T${start}:00`);
    const endAt = new Date(`${date}T${end}:00`);
    let blocked: string | null = null;
    let conflict: string | null = null;

    for (const entry of dayEntries) {
      const entryStart = new Date(entry.starts_at);
      const entryEnd = new Date(entry.ends_at);
      const overlaps = entryStart < endAt && entryEnd > startAt;
      if (!overlaps) continue;
      if (!entry.spaces.some((space) => expandedSpaces.includes(space))) continue;

      if (entry.kind === "block") blocked = `${entry.label} (${formatTimeRange(entry.starts_at, entry.ends_at)})`;
      else if (entry.status === "approved") conflict = "Já existe reserva aprovada neste horário.";
    }

    return { blockedReason: blocked, conflictReason: conflict };
  }, [date, start, end, dayEntries, expandedSpaces]);

  const advanceDays = date ? daysUntil(date) : 0;
  const showAdvanceWarning = advanceDays < 3;

  function toggleSpace(id: string) {
    setError(null);
    if (id === "completo") {
      setSelectedSpaces(["completo"]);
      setBlockSoccer(null);
      return;
    }
    setSelectedSpaces((current) => {
      const withoutComplete = current.filter((space) => space !== "completo");
      if (withoutComplete.includes(id)) {
        const next = withoutComplete.filter((space) => space !== id);
        return next.length ? next : withoutComplete;
      }
      return [...withoutComplete, id];
    });
  }

  function applyShortcut(index: number) {
    const shortcut = PERIOD_SHORTCUTS[index];
    setStart(shortcut.start);
    setEnd(shortcut.end);
  }

  async function joinWaitlist() {
    if (minutes(end) <= minutes(start)) {
      setError("O horário de término deve ser depois do início.");
      return;
    }
    setWaitSaving(true);
    const supabase = createClient();
    const { error: waitError } = await supabase.rpc("join_waitlist", {
      p_date: date,
      p_start: `${start}:00`,
      p_end: `${end}:00`,
      p_spaces: expandedSpaces,
      p_note: notes.trim() || null,
    });
    setWaitSaving(false);
    if (waitError) {
      setError(waitError.message.replace(/^.*?:\s*/, "") || "Não foi possível entrar na lista de espera.");
      return;
    }
    setWaitJoined(true);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (minutes(end) <= minutes(start)) {
      setError("O horário de término deve ser depois do início.");
      return;
    }
    if (!departmentId) {
      setError("Escolha o departamento ou ministério.");
      return;
    }
    if (name.trim().length < 3) {
      setError(isParticular ? `Informe ${isParticularMember ? "o nome do membro" : "o nome da pessoa da comunidade"}.` : "Informe o nome completo.");
      return;
    }
    if (isOther && customLabel.trim().length < 3) {
      setError("Descreva o evento escolhido em “Outro”.");
      return;
    }
    if (needsSoccerAnswer && blockSoccer === null) {
      setError("Responda se o campo pode ser usado no mesmo horário.");
      return;
    }
    if (onlyDigits(phone).length < 10) {
      setError("Informe o telefone com DDD.");
      return;
    }
    if (!accepted) {
      setError("É preciso aceitar o termo de uso e responsabilidade.");
      return;
    }
    if (blockedReason) {
      if (profile.role !== "admin") {
        setError(`Horário indisponível: ${blockedReason}.`);
        return;
      }
      const ok = window.confirm(
        `Este horário está bloqueado: ${blockedReason}.\n\nComo administrador, você pode fazer a reserva mesmo assim, como exceção. Deseja continuar?`,
      );
      if (!ok) return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("create_booking", {
      p_requester_name: name.trim(),
      p_requester_phone: onlyDigits(phone),
      p_requester_email: email.trim() || null,
      p_department_id: departmentId,
      p_event_type: eventType,
      p_estimated_audience: audience,
      p_booking_date: date,
      p_start_time: `${start}:00`,
      p_end_time: `${end}:00`,
      p_spaces: selectedSpaces,
      p_use_ping_pong: pingPong,
      p_use_foosball: foosball,
      p_needs_keys: keys,
      p_block_soccer_field: needsSoccerAnswer ? Boolean(blockSoccer) : false,
      p_requester_notes: notes.trim() || null,
      p_rules_accepted: accepted,
      p_custom_label: isOther ? customLabel.trim() : null,
    });

    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message.replace(/^.*?:\s*/, "") || "Não foi possível enviar a reserva.");
      return;
    }

    setCreated(true);
    loadDay(date);
  }

  const departmentName = departments.find((d) => d.id === departmentId)?.name ?? "";
  const isOther = departmentName === "Outro" || eventType === "Outro";
  const isParticularMember = departmentName === "Evento Particular de Membro";
  const isParticularCommunity =
    departmentName.startsWith("Evento Particular") && departmentName.toLowerCase().includes("comunidade");
  const isParticular = isParticularMember || isParticularCommunity;
  const requesterNameLabel = isParticularMember
    ? "Nome do membro que fará a reserva"
    : isParticularCommunity
      ? "Nome da pessoa da comunidade que fará a reserva"
      : "Nome completo";
  function onDepartmentChange(value: string) {
    setDepartmentId(value);
    const dep = departments.find((d) => d.id === value)?.name ?? "";
    // Em reserva de pessoa da comunidade, o nome precisa ser digitado (não vem preenchido).
    if (dep.startsWith("Evento Particular") && dep.toLowerCase().includes("comunidade")) setName("");
    else if (dep === "Evento Particular de Membro" && !name.trim()) setName(profile.full_name);
  }
  const eventTitle = isOther && customLabel.trim() ? customLabel.trim() : eventType;
  const whatsappMessage = [
    `Olá! Solicitei uma reserva no ${"Espaço CEREJA"}.`,
    `Solicitante: ${name}`,
    `Data: ${formatDateLongBR(date)}`,
    `Horário: ${start} às ${end}`,
    `Área(s): ${selectedSpaces.map(spaceShort).join(", ")}`,
    `Departamento: ${departmentName}`,
    `Evento: ${eventTitle}`,
    "",
    "Peço a análise e aprovação. Obrigado!",
  ].join("\n");

  if (created) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div className="card p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </div>
          <h1 className="mt-4 text-xl font-semibold">Solicitação enviada</h1>
          <p className="mt-2 text-sm text-slate-600">
            Sua reserva está aguardando a aprovação de um administrador. Você pode acompanhar o
            status em <strong>Minhas reservas</strong>.
          </p>

          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-left text-sm">
            <p className="font-medium text-slate-800">{formatDateLongBR(date)}</p>
            <p className="text-slate-600">
              {start} às {end} · {selectedSpaces.map(spaceShort).join(" + ")}
            </p>
            <p className="text-slate-600">
              {departmentName} · {eventTitle}
            </p>
          </div>

          {adminWhats.length > 0 && (
            <a
              href={whatsappLink(adminWhats[0], whatsappMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn mt-4 w-full bg-[#25D366] text-white hover:bg-[#1DA851]"
            >
              <MessageCircle className="h-4 w-4" /> Avisar administrador no WhatsApp
            </a>
          )}

          <div className="mt-3 grid gap-2">
            <Link href="/minhas-reservas" className="btn-primary w-full">
              Ver minhas reservas
            </Link>
            <button
              type="button"
              className="btn-secondary w-full"
              onClick={() => {
                setCreated(false);
                setNotes("");
                setAccepted(false);
              }}
            >
              Fazer outra reserva
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-4 pb-6">
      <div>
        <h1 className="text-xl font-semibold">Nova reserva</h1>
        <p className="text-sm text-slate-500">
          O pedido vai para análise de um administrador da igreja.
        </p>
      </div>

      <section className="card space-y-4 p-4">
        <h2 className="section-title flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5" /> Data e horário
        </h2>

        <div>
          <label className="label" htmlFor="date">
            Data
          </label>
          <input
            id="date"
            type="date"
            className="input"
            min={todayISO()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {PERIOD_SHORTCUTS.map((shortcut, index) => {
            const active = start === shortcut.start && end === shortcut.end;
            return (
              <button
                key={shortcut.label}
                type="button"
                onClick={() => applyShortcut(index)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium",
                  active
                    ? "border-brand-900 bg-brand-900 text-white"
                    : "border-slate-200 text-slate-600",
                )}
              >
                {shortcut.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="start">
              Início
            </label>
            <input
              id="start"
              type="time"
              className="input"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="end">
              Término
            </label>
            <input
              id="end"
              type="time"
              className="input"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </div>
        </div>

        {showAdvanceWarning && (
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{ADVANCE_WARNING}</p>
          </div>
        )}

        {blockedReason && profile.role !== "admin" && (
          <div className="flex gap-2 rounded-xl bg-cherry-50 p-3 text-xs text-cherry-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Horário indisponível: <strong>{blockedReason}</strong>. Escolha outro horário ou
              outra área.
            </p>
          </div>
        )}

        {blockedReason && profile.role === "admin" && (
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            <Shield className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Horário bloqueado: <strong>{blockedReason}</strong>. Como administrador, você pode
              reservar este horário como exceção. Ao enviar, confirme a exceção.
            </p>
          </div>
        )}

        {!blockedReason && conflictReason && (
          <div className="flex gap-2 rounded-xl bg-cherry-50 p-3 text-xs text-cherry-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{conflictReason} Escolha outro horário.</p>
          </div>
        )}

        {!waitJoined &&
          ((blockedReason && profile.role !== "admin") || (!blockedReason && conflictReason)) && (
            <div className="space-y-2 rounded-xl bg-white p-3 text-xs text-slate-600 ring-1 ring-slate-200">
              <p>
                Quer ser avisado se este horário for liberado? Entre na lista de espera: se a
                reserva for cancelada, a administração avisa você pelo WhatsApp.
              </p>
              <button
                type="button"
                className="btn-secondary px-3 py-2 text-xs"
                onClick={joinWaitlist}
                disabled={waitSaving}
              >
                {waitSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
                Entrar na lista de espera
              </button>
            </div>
          )}

        {waitJoined && (
          <div className="flex gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Você está na lista de espera para este horário. Acompanhe em “Minhas reservas”.
            </p>
          </div>
        )}

        {loadingDay && (
          <p className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verificando a agenda do dia...
          </p>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="section-title">Área desejada</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {SPACES.map((space) => {
            const active = selectedSpaces.includes(space.id);
            return (
              <button
                key={space.id}
                type="button"
                onClick={() => toggleSpace(space.id)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3 text-left transition",
                  active
                    ? "border-brand-700 bg-brand-50 ring-1 ring-brand-200"
                    : "border-slate-200 bg-white hover:border-brand-200",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 items-center justify-center rounded-md border",
                    active ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300",
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                </span>
                <span>
                  <span className="block text-sm font-medium text-slate-800">{space.name}</span>
                  <span className="block text-xs text-slate-500">{space.description}</span>
                </span>
              </button>
            );
          })}
        </div>

        {needsSoccerAnswer && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm font-medium text-slate-800">
              O campo poderá ser utilizado normalmente no mesmo horário pelas pessoas que jogam
              bola, ou o uso do campo e da quadra deve ser bloqueado durante a sua reserva?
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBlockSoccer(false)}
                className={cn(
                  "rounded-xl border px-3 py-2 text-xs font-semibold",
                  blockSoccer === false
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-600",
                )}
              >
                Campo liberado
              </button>
              <button
                type="button"
                onClick={() => setBlockSoccer(true)}
                className={cn(
                  "rounded-xl border px-3 py-2 text-xs font-semibold",
                  blockSoccer === true
                    ? "border-cherry-600 bg-cherry-50 text-cherry-700"
                    : "border-slate-200 bg-white text-slate-600",
                )}
              >
                Bloquear campo e quadra
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="section-title">Sobre o evento</h2>

        <div>
          <label className="label" htmlFor="department">
            Departamento / Ministério
          </label>
          <select
            id="department"
            className="input"
            value={departmentId}
            onChange={(e) => onDepartmentChange(e.target.value)}
            required
          >
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="eventType">
            Tipo de evento
          </label>
          <select
            id="eventType"
            className="input"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
          >
            {EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {isOther && (
          <div>
            <label className="label" htmlFor="customLabel">
              Qual evento? (descreva) <span className="text-cherry-600">*</span>
            </label>
            <input
              id="customLabel"
              className="input"
              maxLength={120}
              placeholder="Ex.: Aniversário de 15 anos da Ana, Bazar beneficente"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              required
            />
            <p className="mt-1 text-xs text-slate-500">Esse nome aparece na agenda e na sua reserva.</p>
          </div>
        )}

        <div>
          <label className="label">Público estimado</label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn-secondary h-11 w-11 p-0"
              onClick={() => setAudience((value) => Math.max(1, value - 10))}
              aria-label="Diminuir"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="number"
              min={1}
              className="input text-center"
              value={audience}
              onChange={(e) => setAudience(Number(e.target.value))}
            />
            <button
              type="button"
              className="btn-secondary h-11 w-11 p-0"
              onClick={() => setAudience((value) => value + 10)}
              aria-label="Aumentar"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="section-title">Recursos necessários</h2>
        {[
          {
            label: "Mesa de ping-pong",
            hint: "Rede, raquetes e bolinhas são retiradas com o administrador",
            value: pingPong,
            set: setPingPong,
          },
          {
            label: "Mesa de pebolim (totó)",
            hint: "Bolinhas são retiradas com o administrador",
            value: foosball,
            set: setFoosball,
          },
          {
            label: "Chaves e acesso à cozinha",
            hint: "Retirada e devolução com o administrador",
            value: keys,
            set: setKeys,
          },
        ].map((resource) => (
          <div key={resource.label} className="flex items-center justify-between gap-3 py-1">
            <div>
              <p className="text-sm font-medium text-slate-800">{resource.label}</p>
              <p className="text-xs text-slate-500">{resource.hint}</p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => resource.set(true)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-semibold",
                  resource.value
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-slate-200 text-slate-500",
                )}
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => resource.set(false)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-semibold",
                  !resource.value
                    ? "border-slate-700 bg-slate-700 text-white"
                    : "border-slate-200 text-slate-500",
                )}
              >
                Não
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="section-title">Solicitante</h2>
        <div>
          <label className="label" htmlFor="name">
            {requesterNameLabel}
          </label>
          <input
            id="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          {isParticular && (
            <p className="mt-1 text-xs text-slate-500">
              Esse nome aparece na agenda pública depois que a reserva for aprovada.
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="phone">
              Telefone / WhatsApp
            </label>
            <input
              id="phone"
              className="input"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="email">
              E-mail (opcional)
            </label>
            <input
              id="email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="notes">
            Observações (opcional)
          </label>
          <textarea
            id="notes"
            className="input min-h-[88px]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Alguma informação que o administrador precise saber?"
          />
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="section-title flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5" /> Termo de uso e responsabilidade
        </h2>
        <div className="h-56 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
          {TERMS_TEXT.split("\n").map((line, index) =>
            line ? (
              <p key={index} className="mb-2">
                {line}
              </p>
            ) : null,
          )}
        </div>
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 rounded border-slate-300 text-brand-700"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>
            Li e aceito o termo de uso e responsabilidade, incluindo a vistoria prévia ao chegar
            ao CEREJA.
          </span>
        </label>
      </section>

      {error && (
        <p className="rounded-xl bg-cherry-50 px-3 py-2 text-sm text-cherry-700">{error}</p>
      )}

      <div className="sticky bottom-20 z-10 md:bottom-4">
        <button type="submit" className="btn-primary w-full shadow-lg" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Enviar solicitação de reserva
        </button>
      </div>

      <p className="text-center text-xs text-slate-400">
        {format(new Date(), "dd/MM/yyyy")} · Espaço CEREJA
      </p>
    </form>
  );
}

export default function ReservarPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      }
    >
      <ReservarForm />
    </Suspense>
  );
}
