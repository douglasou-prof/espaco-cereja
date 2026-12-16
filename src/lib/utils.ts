import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** Converte 'yyyy-MM-dd' ou ISO completo em Date local. */
export function toDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return parseISO(value);
}

export function formatDateBR(value: string): string {
  if (!value) return "";
  return format(toDate(value), "dd/MM/yyyy");
}

export function formatDateLongBR(value: string): string {
  if (!value) return "";
  return format(toDate(value), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR });
}

export function formatDateTimeBR(value: string): string {
  if (!value) return "";
  return format(parseISO(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

/** Intervalo legível: "18:30 às 20:30" ou "sexta 18:00 a sábado 19:00". */
export function formatTimeRange(startsAt: string, endsAt: string): string {
  if (!startsAt || !endsAt) return "";
  const a = parseISO(startsAt);
  const b = parseISO(endsAt);
  const hm = (d: Date) => format(d, "HH:mm");
  const sameDay = format(a, "yyyy-MM-dd") === format(b, "yyyy-MM-dd");
  if (sameDay) return `${hm(a)} às ${hm(b)}`;
  return `${format(a, "EEEE", { locale: ptBR })} ${hm(a)} a ${format(b, "EEEE", { locale: ptBR })} ${hm(b)}`;
}

export function formatMonthYear(date: Date): string {
  return format(date, "MMMM 'de' yyyy", { locale: ptBR });
}

export function timeLabel(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 5);
}

export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function dateToISO(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function onlyDigits(value: string): string {
  return (value || "").replace(/\D/g, "");
}

export function whatsappLink(phone: string, message: string): string {
  let digits = onlyDigits(phone);
  if (digits.length <= 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function formatPhoneBR(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function daysUntil(dateISO: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = toDate(dateISO);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function spaceName(id: string): string {
  switch (id) {
    case "cozinha":
      return "Cozinha e Espaço Coberto";
    case "quadra":
      return "Quadra";
    case "campo":
      return "Campo";
    case "completo":
      return "Espaço Completo";
    default:
      return id;
  }
}

export function spaceShort(id: string): string {
  switch (id) {
    case "cozinha":
      return "Cozinha";
    case "quadra":
      return "Quadra";
    case "campo":
      return "Campo";
    case "completo":
      return "Completo";
    default:
      return id;
  }
}

export function downloadCSV(filename: string, rows: (string | number | null | undefined)[][]) {
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = rows.map((row) => row.map(escape).join(";")).join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Converte o que foi digitado (ex.: "1.234,56") em centavos. */
export function parseMoneyToCents(value: string): number {
  const digits = onlyDigits(value);
  return digits ? Number(digits) : 0;
}
