"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarOff, Copy, Database, Globe, LifeBuoy, Loader2, Megaphone, Plus, Save, Trash2 } from "lucide-react";
import { SPACES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { AppSettings, BlockedRule, Department, ManualBlock } from "@/lib/types";
import { cn, formatDateBR, formatPhoneBR, onlyDigits, timeLabel, todayISO } from "@/lib/utils";

const WEEKDAYS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

function intervalToHours(value: string): number {
  if (!value) return 1;
  const dayMatch = value.match(/(\d+)\s*day/);
  const timeMatch = value.match(/(\d+):(\d+):(\d+)/);
  const days = dayMatch ? Number(dayMatch[1]) : 0;
  const hours = timeMatch ? Number(timeMatch[1]) : 0;
  const minutes = timeMatch ? Number(timeMatch[2]) : 0;
  return days * 24 + hours + minutes / 60;
}

function ruleRange(startTime: string, duration: string): string {
  const [h, m] = startTime.split(":").map(Number);
  const total = h * 60 + (m || 0) + Math.round(intervalToHours(duration) * 60);
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  const days = Math.floor(total / (24 * 60));
  const end = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
  return `${startTime.slice(0, 5)} às ${end}${days >= 1 ? ` (+${days} dia${days > 1 ? "s" : ""})` : ""}`;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [adminEmails, setAdminEmails] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [rules, setRules] = useState<BlockedRule[]>([]);
  const [manualBlocks, setManualBlocks] = useState<ManualBlock[]>([]);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [banner, setBanner] = useState({ text: "", active: false, until: "" });
  const [supportPhone, setSupportPhone] = useState("");
  const [publicAgenda, setPublicAgenda] = useState(true);
  const [extraMessage, setExtraMessage] = useState<string | null>(null);
  const [extraSaving, setExtraSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newDepartment, setNewDepartment] = useState("");
  const [dbSize, setDbSize] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [settingsResult, departmentsResult, rulesResult, sizeResult, manualResult] = await Promise.all([
      supabase.from("app_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("departments").select("*").order("sort_order"),
      supabase.from("blocked_rules").select("*").order("weekday"),
      supabase.rpc("db_size_bytes"),
      supabase.from("manual_blocks").select("*").order("date_from"),
    ]);
    setManualBlocks((manualResult.data ?? []) as ManualBlock[]);

    const data = settingsResult.data as AppSettings | null;
    setSettings(data);
    setAdminEmails((data?.admin_emails ?? []).join(", "));
    if (data) {
      setBanner({
        text: data.banner_text ?? "",
        active: data.banner_active ?? false,
        until: data.banner_until ?? "",
      });
      setSupportPhone(formatPhoneBR(data.support_whatsapp ?? ""));
      setPublicAgenda(data.public_agenda_enabled ?? true);
    }
    setDepartments((departmentsResult.data ?? []) as Department[]);
    setRules((rulesResult.data ?? []) as BlockedRule[]);
    setDbSize(typeof sizeResult.data === "number" ? sizeResult.data : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    setMessage(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("app_settings")
      .update({
        church_name: settings.church_name,
        church_address: settings.church_address,
        venue_name: settings.venue_name,
        min_advance_days: settings.min_advance_days,
        retention_years: settings.retention_years,
        admin_emails: adminEmails
          .split(",")
          .map((email) => email.trim())
          .filter(Boolean),
      })
      .eq("id", 1);
    setSaving(false);
    setMessage(error ? "Não foi possível salvar." : "Configurações salvas.");
    if (!error) load();
  }

  async function saveExtras() {
    if (!settings) return;
    if (banner.active && banner.text.trim().length < 3) {
      setExtraMessage("Escreva o texto do aviso.");
      return;
    }
    setExtraSaving(true);
    setExtraMessage(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("app_settings")
      .update({
        banner_text: banner.text.trim() || null,
        banner_active: banner.active,
        banner_until: banner.until || null,
        support_whatsapp: onlyDigits(supportPhone) ? `55${onlyDigits(supportPhone).replace(/^55/, "")}` : null,
        public_agenda_enabled: publicAgenda,
      })
      .eq("id", 1);
    setExtraSaving(false);
    setExtraMessage(error ? "Não foi possível salvar." : "Aviso, suporte e agenda pública salvos.");
    if (!error) load();
  }

  async function copyPublicLink() {
    const link = `${window.location.origin}/agenda-publica`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copie o link:", link);
    }
  }

  async function addDepartment() {
    if (newDepartment.trim().length < 2) return;
    const supabase = createClient();
    await supabase.from("departments").insert({ name: newDepartment.trim(), sort_order: 100 });
    setNewDepartment("");
    load();
  }

  async function toggleDepartment(department: Department) {
    const supabase = createClient();
    await supabase
      .from("departments")
      .update({ active: !department.active })
      .eq("id", department.id);
    load();
  }

  async function toggleRule(rule: BlockedRule) {
    const supabase = createClient();
    await supabase.from("blocked_rules").update({ active: !rule.active }).eq("id", rule.id);
    load();
  }

  async function addRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const spaces = form.getAll("spaces") as string[];
    if (spaces.length === 0) {
      window.alert("Marque pelo menos uma área onde o bloqueio vale.");
      return;
    }
    const start = String(form.get("start_time"));
    const end = String(form.get("end_time"));
    if (start === end) {
      window.alert("O horário final deve ser diferente do horário inicial.");
      return;
    }
    const toMin = (value: string) => {
      const [h, m] = value.split(":").map(Number);
      return h * 60 + (m || 0);
    };
    const minutes = (toMin(end) - toMin(start) + 24 * 60) % (24 * 60) || 24 * 60;
    const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");

    const supabase = createClient();
    const { error } = await supabase.from("blocked_rules").insert({
      label: String(form.get("label")),
      weekday: Number(form.get("weekday")),
      start_time: start.length === 5 ? `${start}:00` : start,
      duration: `${hh}:${mm}:00`,
      spaces,
    });
    if (error) {
      window.alert("Não foi possível criar o bloqueio. Tente novamente.");
      return;
    }
    formEl.reset();
    await load();
  }

  async function removeRule(rule: BlockedRule) {
    if (!window.confirm(`Remover o bloqueio "${rule.label}"?`)) return;
    const supabase = createClient();
    await supabase.from("blocked_rules").delete().eq("id", rule.id);
    load();
  }

  async function addManualBlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const spaces = form.getAll("spaces") as string[];
    setBlockError(null);
    if (spaces.length === 0) {
      setBlockError("Escolha pelo menos uma área.");
      return;
    }
    const dateFrom = String(form.get("date_from"));
    const dateTo = String(form.get("date_to") || dateFrom);
    const timeFrom = String(form.get("time_from") || "");
    const timeTo = String(form.get("time_to") || "");
    if (!dateFrom) {
      setBlockError("Informe a data de início.");
      return;
    }
    if (dateTo < dateFrom) {
      setBlockError("A data final deve ser igual ou depois da data inicial.");
      return;
    }
    if ((timeFrom && !timeTo) || (!timeFrom && timeTo)) {
      setBlockError("Informe o horário de início e de fim, ou deixe os dois em branco para o dia inteiro.");
      return;
    }
    if (timeFrom && timeTo && timeTo <= timeFrom) {
      setBlockError("O horário final deve ser depois do horário inicial.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("manual_blocks").insert({
      label: String(form.get("label")).trim(),
      date_from: dateFrom,
      date_to: dateTo,
      time_from: timeFrom || null,
      time_to: timeTo || null,
      spaces,
    });
    if (error) {
      setBlockError("Não foi possível criar o bloqueio.");
      return;
    }
    formEl.reset();
    load();
  }

  async function toggleManualBlock(block: ManualBlock) {
    const supabase = createClient();
    await supabase.from("manual_blocks").update({ active: !block.active }).eq("id", block.id);
    load();
  }

  async function removeManualBlock(block: ManualBlock) {
    if (!window.confirm(`Remover o bloqueio "${block.label}"?`)) return;
    const supabase = createClient();
    await supabase.from("manual_blocks").delete().eq("id", block.id);
    load();
  }

  function manualBlockRange(block: ManualBlock): string {
    const days =
      block.date_from === block.date_to
        ? formatDateBR(block.date_from)
        : `${formatDateBR(block.date_from)} a ${formatDateBR(block.date_to)}`;
    if (block.time_from && block.time_to) {
      return `${days} · ${timeLabel(block.time_from)} às ${timeLabel(block.time_to)}`;
    }
    return `${days} · dia inteiro`;
  }

  if (loading || !settings) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Configurações</h1>
        <p className="text-sm text-slate-500">
          Dados da igreja, departamentos, bloqueios de horário e manutenção do banco.
        </p>
      </div>

      {message && (
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{message}</p>
      )}

      <form onSubmit={saveSettings} className="card space-y-4 p-4">
        <h2 className="text-base font-semibold">Dados da igreja</h2>

        <div>
          <label className="label" htmlFor="church_name">
            Nome oficial
          </label>
          <input
            id="church_name"
            className="input"
            value={settings.church_name}
            onChange={(e) => setSettings({ ...settings, church_name: e.target.value })}
          />
        </div>

        <div>
          <label className="label" htmlFor="church_address">
            Endereço
          </label>
          <input
            id="church_address"
            className="input"
            value={settings.church_address}
            onChange={(e) => setSettings({ ...settings, church_address: e.target.value })}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="venue_name">
              Nome do espaço
            </label>
            <input
              id="venue_name"
              className="input"
              value={settings.venue_name}
              onChange={(e) => setSettings({ ...settings, venue_name: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="min_advance">
              Antecedência recomendada (dias)
            </label>
            <input
              id="min_advance"
              type="number"
              min={0}
              className="input"
              value={settings.min_advance_days}
              onChange={(e) =>
                setSettings({ ...settings, min_advance_days: Number(e.target.value) })
              }
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="admin_emails">
            E-mails que viram administrador no cadastro (separados por vírgula)
          </label>
          <input
            id="admin_emails"
            className="input"
            value={adminEmails}
            onChange={(e) => setAdminEmails(e.target.value)}
          />
        </div>

        <div>
          <label className="label" htmlFor="retention">
            Anos de histórico guardados
          </label>
          <input
            id="retention"
            type="number"
            min={1}
            max={10}
            className="input"
            value={settings.retention_years}
            onChange={(e) =>
              setSettings({ ...settings, retention_years: Number(e.target.value) })
            }
          />
          <p className="mt-1 text-xs text-slate-500">
            Reservas mais antigas que este período são apagadas automaticamente na limpeza diária.
          </p>
        </div>

        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar configurações
        </button>
      </form>

      <section className="card space-y-4 p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Megaphone className="h-4 w-4 text-amber-600" /> Aviso no app
        </h2>
        <p className="text-xs text-slate-500">
          Um recado rápido que aparece no topo de todas as telas do app para todos os membros.
        </p>
        <textarea
          className="input min-h-[80px]"
          placeholder="Ex.: Feriado no dia 25/12: o espaço estará fechado."
          value={banner.text}
          onChange={(e) => setBanner({ ...banner, text: e.target.value })}
        />
        <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 rounded"
              checked={banner.active}
              onChange={(e) => setBanner({ ...banner, active: e.target.checked })}
            />
            Aviso ativo
          </label>
          <label className="flex items-center gap-2 text-xs">
            Mostrar até (opcional)
            <input
              type="date"
              className="input py-1.5 text-sm"
              value={banner.until}
              onChange={(e) => setBanner({ ...banner, until: e.target.value })}
            />
          </label>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <LifeBuoy className="h-4 w-4 text-brand-700" /> Suporte técnico
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            WhatsApp que recebe os pedidos de ajuda do botão “Fale com o suporte”, no menu da conta.
          </p>
          <input
            className="input mt-2 py-2 text-sm"
            placeholder="(44) 92000-5827"
            value={supportPhone}
            onChange={(e) => setSupportPhone(formatPhoneBR(e.target.value))}
          />
        </div>

        <div className="border-t border-slate-100 pt-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Globe className="h-4 w-4 text-brand-700" /> Agenda pública
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Uma página só de leitura, que pode ser compartilhada em grupos de WhatsApp e redes
            sociais. Mostra horários, áreas e departamento, sem dados pessoais de quem reservou.
          </p>
          <label className="mt-2 flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded"
              checked={publicAgenda}
              onChange={(e) => setPublicAgenda(e.target.checked)}
            />
            Agenda pública ativa
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">
              /agenda-publica
            </code>
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={copyPublicLink}>
              <Copy className="h-3.5 w-3.5" /> {copied ? "Link copiado!" : "Copiar link"}
            </button>
          </div>
        </div>

        {extraMessage && (
          <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{extraMessage}</p>
        )}
        <button type="button" className="btn-primary" onClick={saveExtras} disabled={extraSaving}>
          {extraSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar aviso, suporte e agenda pública
        </button>
      </section>

      <section className="card p-4">
        <h2 className="text-base font-semibold">Departamentos e ministérios</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {departments.map((department) => (
            <button
              key={department.id}
              type="button"
              onClick={() => toggleDepartment(department)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium",
                department.active
                  ? "border-brand-200 bg-brand-50 text-brand-800"
                  : "border-slate-200 bg-white text-slate-400 line-through",
              )}
            >
              {department.name}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            className="input py-2 text-sm"
            placeholder="Novo departamento"
            value={newDepartment}
            onChange={(e) => setNewDepartment(e.target.value)}
          />
          <button type="button" className="btn-secondary px-3" onClick={addDepartment}>
            <Plus className="h-4 w-4" /> Adicionar
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Toque em um departamento para ativar ou desativar na lista do formulário.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-base font-semibold">Bloqueios recorrentes de horário</h2>
        <div className="mt-3 space-y-2">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800">{rule.label}</p>
                <p className="text-xs text-slate-500">
                  {WEEKDAYS[rule.weekday]} · {ruleRange(rule.start_time, rule.duration)} ·{" "}
                  {rule.spaces
                    .map((id) => SPACES.find((space) => space.id === id)?.short ?? id)
                    .join(", ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleRule(rule)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold",
                  rule.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500",
                )}
              >
                {rule.active ? "Ativo" : "Inativo"}
              </button>
              <button
                type="button"
                onClick={() => removeRule(rule)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Remover"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={addRule} className="mt-4 space-y-2 rounded-xl border border-dashed border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-500">Novo bloqueio</p>
          <input name="label" className="input py-2 text-sm" placeholder="Nome do bloqueio" required />
          <div className="grid gap-2 sm:grid-cols-3">
            <select name="weekday" className="input py-2 text-sm" defaultValue={5}>
              {WEEKDAYS.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
            <label className="space-y-1 text-xs text-slate-500">
              Início
              <input name="start_time" type="time" className="input py-2 text-sm" defaultValue="18:00" required />
            </label>
            <label className="space-y-1 text-xs text-slate-500">
              Fim
              <input name="end_time" type="time" className="input py-2 text-sm" defaultValue="20:00" required />
            </label>
          </div>
          <p className="text-[11px] text-slate-400">
            Se o fim for antes do início (ex.: 20:00 às 02:00), o bloqueio termina no dia seguinte.
          </p>
          <div className="flex flex-wrap gap-2">
            {SPACES.map((space) => (
              <label key={space.id} className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" name="spaces" value={space.id} className="rounded" />
                {space.short}
              </label>
            ))}
          </div>
          <button type="submit" className="btn-secondary w-full py-2 text-xs">
            <Plus className="h-4 w-4" /> Adicionar bloqueio
          </button>
        </form>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <CalendarOff className="h-4 w-4 text-slate-500" /> Bloqueios em datas específicas
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Para feriados, manutenção, eventos da igreja etc. Nessas datas e horários ninguém pode
          reservar, exceto administradores (como exceção).
        </p>

        <div className="mt-3 space-y-2">
          {manualBlocks.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
              Nenhum bloqueio em data específica.
            </p>
          )}
          {manualBlocks.map((block) => (
            <div
              key={block.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800">{block.label}</p>
                <p className="text-xs text-slate-500">
                  {manualBlockRange(block)} ·{" "}
                  {block.spaces
                    .map((id) => SPACES.find((space) => space.id === id)?.short ?? id)
                    .join(", ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleManualBlock(block)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold",
                  block.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500",
                )}
              >
                {block.active ? "Ativo" : "Inativo"}
              </button>
              <button
                type="button"
                onClick={() => removeManualBlock(block)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Remover"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={addManualBlock} className="mt-4 space-y-2 rounded-xl border border-dashed border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-500">Novo bloqueio em data específica</p>
          <input name="label" className="input py-2 text-sm" placeholder="Ex.: Manutenção, Feriado" required />
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-slate-500">
              De (data)
              <input name="date_from" type="date" className="input py-2 text-sm" min={todayISO()} required />
            </label>
            <label className="text-xs text-slate-500">
              Até (data; deixe em branco para um só dia)
              <input name="date_to" type="date" className="input py-2 text-sm" min={todayISO()} />
            </label>
            <label className="text-xs text-slate-500">
              Início do horário (opcional)
              <input name="time_from" type="time" className="input py-2 text-sm" />
            </label>
            <label className="text-xs text-slate-500">
              Fim do horário (opcional)
              <input name="time_to" type="time" className="input py-2 text-sm" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {SPACES.map((space) => (
              <label key={space.id} className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" name="spaces" value={space.id} className="rounded" />
                {space.short}
              </label>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            Sem horário informado, bloqueia o dia inteiro.
          </p>
          {blockError && <p className="text-xs text-cherry-700">{blockError}</p>}
          <button type="submit" className="btn-secondary w-full py-2 text-xs">
            <Plus className="h-4 w-4" /> Adicionar bloqueio
          </button>
        </form>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Database className="h-4 w-4 text-slate-500" /> Banco de dados
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Espaço usado: {dbSize ? `${(dbSize / 1024 / 1024).toFixed(1)} MB` : "—"} de 500 MB do
          plano gratuito.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Uma rotina diária mantém o projeto ativo e apaga reservas mais antigas que{" "}
          {settings.retention_years} ano(s), como combinado.
        </p>
      </section>
    </div>
  );
}
