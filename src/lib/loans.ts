import type { LoanStatus } from "./types";

export const LOAN_STATUS_LABEL: Record<LoanStatus, string> = {
  pending: "Aguardando aprovação",
  approved: "Aprovado · retirar",
  rejected: "Negado",
  out: "Em uso (não devolvido)",
  return_pending: "Entrega aguardando avaliação",
  completed: "Concluído",
  return_rejected: "Entrega não aceita",
  cancelled: "Cancelado",
};

export const LOAN_STATUS_TONE: Record<LoanStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-brand-100 text-brand-800",
  rejected: "bg-cherry-100 text-cherry-700",
  out: "bg-indigo-100 text-indigo-800",
  return_pending: "bg-amber-100 text-amber-800",
  completed: "bg-emerald-100 text-emerald-800",
  return_rejected: "bg-cherry-100 text-cherry-700",
  cancelled: "bg-slate-200 text-slate-600",
};

export const ACTIVE_LOAN_STATUSES: LoanStatus[] = ["pending", "approved", "out", "return_pending"];

export const LOAN_TERM_TEXT =
  "Declaro que os itens abaixo estão em perfeitas condições de uso no momento da retirada. Se qualquer item estiver estragado, danificado ou incompleto, comprometo-me a informar antes da retirada e registrar em foto. Comprometo-me a devolver todos os itens no prazo combinado e em bom estado de conservação, respondendo por danos, perdas ou extravios durante o período de empréstimo, e a ressarcir o custo de reparo ou reposição quando solicitado pela administração da igreja.";

export const MINISTRY_SUGGESTIONS = [
  "Ministério Jovem",
  "Desbravadores",
  "Aventureiros",
  "Ministério da Mulher",
  "Ministério da Família",
  "Ministério da Música",
  "Ministério Infantil",
  "Ministério Pessoal",
  "Escola Sabatina",
  "Mordomia Cristã",
  "Ação Social",
  "Secretaria",
  "Diretoria da Igreja",
];
