export const APP_NAME = "Espaço CEREJA";
export const CHURCH_NAME = "Igreja Adventista do Sétimo Dia";
export const CHURCH_ADDRESS = "R. Sete de Setembro, 426 - Assis Chateaubriand, PR";

export const SPACES = [
  {
    id: "cozinha",
    name: "Cozinha e Espaço Coberto",
    short: "Cozinha",
    description: "Cozinha, área coberta e mesas",
  },
  {
    id: "quadra",
    name: "Quadra",
    short: "Quadra",
    description: "Quadra e mesas de jogos",
  },
  {
    id: "campo",
    name: "Campo",
    short: "Campo",
    description: "Campo de futebol",
  },
  {
    id: "completo",
    name: "Espaço Completo",
    short: "Completo",
    description: "Todas as áreas do CEREJA",
  },
] as const;

export const SPORT_SPACES = ["campo", "quadra", "completo"];

export const EVENT_TYPES = [
  "Reunião de Departamento",
  "Recreação",
  "Almoço / Confraternização",
  "Acampamento / Per noite",
  "Treinamento",
  "Evento Familiar",
  "Outro",
];

export const PERIOD_SHORTCUTS = [
  { label: "Manhã", start: "08:00", end: "12:00" },
  { label: "Tarde", start: "13:30", end: "18:00" },
  { label: "Noite", start: "19:00", end: "22:30" },
  { label: "Integral", start: "08:00", end: "22:30" },
];

export const STATUS_LABEL: Record<string, string> = {
  pending: "Aguardando confirmação",
  approved: "Reservado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  blocked: "Indisponível",
};

export const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-rose-100 text-rose-700",
  cancelled: "bg-slate-200 text-slate-600",
  blocked: "bg-slate-100 text-slate-500",
};

export const TERMS_TEXT = [
  "TERMO DE USO E RESPONSABILIDADE — ESPAÇO CEREJA",
  "",
  "Ao solicitar a reserva do Espaço CEREJA, o(a) solicitante declara estar ciente e de pleno acordo com as seguintes normas:",
  "",
  "1. Zelo e Conservação: é de inteira responsabilidade do solicitante zelar pela ordem, disciplina e conservação de todas as instalações, móveis, equipamentos e utensílios durante o período de uso.",
  "",
  "2. Vistoria Prévia Obrigatória e Responsabilidade por Danos: é obrigação do responsável pela reserva verificar previamente, ao chegar ao CEREJA e antes de iniciar suas atividades, se há qualquer item, estrutura ou equipamento danificado ou com defeito e reportar imediatamente (pelo aplicativo ou diretamente a um administrador). Caso não seja feito o reporte prévio e, após o evento, seja constatado qualquer dano ou quebra, ficará entendido que o dano ocorreu durante o uso da última pessoa que utilizou o espaço, cabendo a esta providenciar o reparo ou ressarcimento integral do item em perfeitas condições, ou apresentar declaração formal da igreja isentando-a do ressarcimento.",
  "",
  "3. Limpeza e Recolhimento de Lixo: ao término do evento, o solicitante deve deixar o espaço limpo, não deixar louças, panelas ou utensílios sujos na cozinha e recolher todo o lixo produzido, depositando-o devidamente ensacado na lixeira externa do CEREJA.",
  "",
  "4. Chaves e Materiais de Jogos: é proibida a retirada de qualquer bem ou equipamento do CEREJA sem autorização prévia. As chaves do espaço, bem como redes, raquetes e bolinhas das mesas de ping-pong e pebolim (totó), não ficam no local e devem ser retiradas antecipadamente com o administrador responsável e devolvidas imediatamente após o uso.",
  "",
  "5. Respeito aos Horários Sagrados e Cultos: é estritamente vedada a realização de atividades esportivas (futebol e quadra) durante as horas do sábado (sexta-feira 18h00 a sábado 19h00) e nos horários de culto (quartas-feiras e domingos das 18h30 às 20h30).",
].join("\n");

export const ADVANCE_WARNING =
  "Atenção: esta solicitação está sendo feita com menos de 3 dias de antecedência. O prazo recomendado de 3 dias é necessário para garantir que algum administrador tenha tempo hábil de verificar o pedido e aprovar ou fazer ressalvas. Sua solicitação ficará sujeita à disponibilidade de análise da administração.";

export const APP_VERSION = "1.6.2";

export const DEVELOPER = {
  name: "Douglas Barbosa Sousa",
  email: "douglasousa@gmail.com",
  role: "Membro regular da Igreja Adventista do Sétimo Dia",
};

export const DEVELOPER_TEXT =
  "O sistema foi desenvolvido de forma voluntária pelo membro Douglas Barbosa Sousa, que tomou conhecimento da necessidade de controle do uso do Espaço CEREJA e construiu esta ferramenta para a igreja. Após o desenvolvimento, ele cedeu todos os direitos do sistema à Igreja Adventista do Sétimo Dia.";
