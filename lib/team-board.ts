// Quadro de jobs personalizável do time (SQL 84).
// Espelha isoscanning-backend/src/modules/teams/domain/team-job-board.ts —
// mudou lá, mude aqui. O backend é quem valida de verdade; aqui ficam os
// tipos, o padrão, os modelos prontos e helpers de exibição.

export const STANDARD_FIELD_KEYS = [
  "description",
  "specialty",
  "job_type",
  "location",
  "dates",
  "times",
  "budget",
  "payment",
  "invoice",
  "requirements",
  "positions",
  "deliverables",
  "delivery_deadline",
] as const;
export type StandardFieldKey = (typeof STANDARD_FIELD_KEYS)[number];

export const STANDARD_FIELD_LABELS: Record<StandardFieldKey, { label: string; hint: string }> = {
  description: { label: "Descrição", hint: "Texto livre sobre o item" },
  specialty: { label: "Especialidade", hint: "Área (Foto, Vídeo, Web design...)" },
  job_type: { label: "Tipo de trabalho", hint: "Freela, projeto, fixo" },
  location: { label: "Local e modalidade", hint: "Presencial/remoto, cidade e endereço" },
  dates: { label: "Datas", hint: "Início e término (reserva a agenda de quem for escalado)" },
  times: { label: "Horários", hint: "Horário inicial e final" },
  budget: { label: "Orçamento", hint: "Valor mínimo e máximo" },
  payment: { label: "Pagamento", hint: "Forma e prazo de pagamento" },
  invoice: { label: "Nota fiscal", hint: "Exige NF" },
  requirements: { label: "Requisitos", hint: "Equipamentos, experiência" },
  positions: { label: "Profissionais", hint: "Quantas pessoas escalar" },
  deliverables: { label: "Entregáveis", hint: "O que será entregue" },
  delivery_deadline: { label: "Prazo de entrega", hint: "Ex.: 15 dias após o evento" },
};

export const CUSTOM_FIELD_TYPES = ["text", "textarea", "number", "currency", "date", "url", "select", "checkbox", "member"] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const CUSTOM_FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  text: "Texto curto",
  textarea: "Texto longo",
  number: "Número",
  currency: "Valor (R$)",
  date: "Data",
  url: "Link",
  select: "Lista de opções",
  checkbox: "Sim / não",
  member: "Pessoa do time",
};

export const CARD_FIELD_KEYS = ["dates", "location", "budget", "escalation", "assignee", "created_by"] as const;
export type CardFieldKey = (typeof CARD_FIELD_KEYS)[number];

export const CARD_FIELD_LABELS: Record<CardFieldKey, string> = {
  dates: "Datas e horário",
  location: "Local",
  budget: "Orçamento",
  escalation: "Escalação (x/y escalados)",
  assignee: "Responsável",
  created_by: "Quem abriu",
};

export type MembersCanMove = "none" | "own" | "all";

export interface BoardStatus {
  key: string;
  label: string;
  color: string;
  phase: string | null;
  final: boolean;
}

export interface BoardCustomField {
  key: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  help: string | null;
  show_on_card: boolean;
}

export interface TeamJobBoard {
  version: 1;
  item_label: { singular: string; plural: string };
  statuses: BoardStatus[];
  initial_status: string;
  standard_fields: Record<StandardFieldKey, boolean>;
  custom_fields: BoardCustomField[];
  card_fields: Record<CardFieldKey, boolean>;
  permissions: { members_can_create: boolean; members_can_move: MembersCanMove };
  default_view: "list" | "board";
}

export type CustomValue = string | number | boolean | null;
export type CustomValues = Record<string, CustomValue>;

export const STATUS_COLORS = [
  "#64748b", "#0ea5e9", "#6366f1", "#8b5cf6", "#ec4899", "#ef4444",
  "#f97316", "#f59e0b", "#eab308", "#84cc16", "#10b981", "#14b8a6",
];

const ALL_ON = Object.fromEntries(STANDARD_FIELD_KEYS.map((k) => [k, true])) as Record<StandardFieldKey, boolean>;
const fields = (off: StandardFieldKey[]): Record<StandardFieldKey, boolean> => {
  const out = { ...ALL_ON };
  for (const k of off) out[k] = false;
  return out;
};
const status = (key: string, label: string, color: string, phase: string | null, final = false): BoardStatus => ({ key, label, color, phase, final });
const field = (
  key: string,
  label: string,
  type: CustomFieldType,
  extra: Partial<Omit<BoardCustomField, "key" | "label" | "type">> = {}
): BoardCustomField => ({ key, label, type, options: [], required: false, help: null, show_on_card: false, ...extra });

/** Mesmo padrão do backend (quem nunca personalizou). */
export const DEFAULT_JOB_BOARD: TeamJobBoard = {
  version: 1,
  item_label: { singular: "Job", plural: "Jobs" },
  statuses: [
    status("planejamento", "Planejamento", "#64748b", "Preparação"),
    status("escalacao", "Escalação", "#0ea5e9", "Preparação"),
    status("em_producao", "Em produção", "#f59e0b", "Execução"),
    status("pos_producao", "Pós-produção", "#8b5cf6", "Execução"),
    status("entregue", "Entregue", "#10b981", "Desfecho", true),
    status("cancelado", "Cancelado", "#ef4444", "Desfecho", true),
  ],
  initial_status: "planejamento",
  standard_fields: { ...ALL_ON },
  custom_fields: [],
  card_fields: { dates: true, location: true, budget: true, escalation: true, assignee: true, created_by: false },
  permissions: { members_can_create: false, members_can_move: "none" },
  default_view: "list",
};

export interface BoardPreset {
  id: string;
  name: string;
  description: string;
  board: TeamJobBoard;
}

export const BOARD_PRESETS: BoardPreset[] = [
  {
    id: "audiovisual",
    name: "Audiovisual / eventos",
    description: "Fluxo clássico de job: planejamento, escalação, produção, pós e entrega. Todos os campos da vaga.",
    board: DEFAULT_JOB_BOARD,
  },
  {
    id: "design_web",
    name: "Design & web (produção + venda)",
    description:
      "O time abre a solicitação, você produz e o comercial negocia: Solicitação → Em produção → Produzido → Comercial → Negociação → Finalizado → Vendido / Recusado / Renegociado.",
    board: {
      version: 1,
      item_label: { singular: "Landing page", plural: "Landing pages" },
      statuses: [
        status("solicitacao", "Solicitação", "#64748b", "Produção"),
        status("em_producao", "Em produção", "#f59e0b", "Produção"),
        status("produzido", "Produzido", "#8b5cf6", "Produção"),
        status("comercial", "Comercial", "#0ea5e9", "Comercial"),
        status("negociacao", "Negociação", "#6366f1", "Comercial"),
        status("finalizado", "Finalizado", "#14b8a6", "Comercial"),
        status("renegociado", "Renegociado", "#f97316", "Desfecho"),
        status("vendido", "Vendido", "#10b981", "Desfecho", true),
        status("recusado", "Recusado", "#ef4444", "Desfecho", true),
      ],
      initial_status: "solicitacao",
      standard_fields: fields(["job_type", "location", "dates", "times", "invoice", "requirements", "positions", "payment"]),
      custom_fields: [
        field("cliente", "Cliente / empresa", "text", { required: true, show_on_card: true }),
        field("nicho", "Nicho", "select", {
          options: ["Saúde", "Estética", "Esporte", "Advocacia", "Educação", "Gastronomia", "Imobiliário", "Outro"],
          show_on_card: true,
        }),
        field("instagram", "Instagram ou site atual", "url", { help: "Referência do cliente para a página" }),
        field("contato", "Contato do cliente", "text", { help: "Nome e WhatsApp de quem decide" }),
        field("objetivo", "Objetivo da página", "textarea", { help: "O que a página precisa gerar: agendamento, venda, captação..." }),
        field("conteudo", "O que a página precisa ter", "textarea", { help: "Seções, serviços, depoimentos, fotos, oferta" }),
        field("referencias", "Referências de estilo", "textarea"),
        field("link_pagina", "Link da página produzida", "url", { show_on_card: true }),
        field("valor_proposto", "Valor proposto", "currency", { show_on_card: true }),
        field("designer", "Quem está produzindo", "member"),
      ],
      card_fields: { dates: false, location: false, budget: false, escalation: false, assignee: true, created_by: true },
      permissions: { members_can_create: true, members_can_move: "own" },
      default_view: "board",
    },
  },
  {
    id: "social_media",
    name: "Social media (conteúdo)",
    description: "Pauta → Roteiro → Gravação → Edição → Aprovação → Agendado → Publicado.",
    board: {
      version: 1,
      item_label: { singular: "Conteúdo", plural: "Conteúdos" },
      statuses: [
        status("pauta", "Pauta", "#64748b", "Planejamento"),
        status("roteiro", "Roteiro", "#0ea5e9", "Planejamento"),
        status("gravacao", "Gravação", "#f59e0b", "Produção"),
        status("edicao", "Edição", "#8b5cf6", "Produção"),
        status("aprovacao", "Aprovação do cliente", "#ec4899", "Aprovação"),
        status("agendado", "Agendado", "#14b8a6", "Aprovação"),
        status("publicado", "Publicado", "#10b981", "Desfecho", true),
        status("descartado", "Descartado", "#ef4444", "Desfecho", true),
      ],
      initial_status: "pauta",
      standard_fields: fields(["job_type", "location", "times", "budget", "payment", "invoice", "requirements", "positions"]),
      custom_fields: [
        field("cliente", "Cliente / perfil", "text", { required: true, show_on_card: true }),
        field("formato", "Formato", "select", { options: ["Reels", "Carrossel", "Post", "Stories", "TikTok", "YouTube"], show_on_card: true }),
        field("data_publicacao", "Data de publicação", "date", { show_on_card: true }),
        field("roteiro", "Roteiro / legenda", "textarea"),
        field("link_arquivo", "Link do arquivo", "url"),
      ],
      card_fields: { dates: false, location: false, budget: false, escalation: false, assignee: true, created_by: false },
      permissions: { members_can_create: true, members_can_move: "own" },
      default_view: "board",
    },
  },
  {
    id: "comercial",
    name: "Comercial (propostas)",
    description: "Lead → Contato → Proposta enviada → Negociação → Fechado / Perdido.",
    board: {
      version: 1,
      item_label: { singular: "Oportunidade", plural: "Oportunidades" },
      statuses: [
        status("lead", "Lead", "#64748b", "Prospecção"),
        status("contato", "Contato feito", "#0ea5e9", "Prospecção"),
        status("proposta", "Proposta enviada", "#6366f1", "Negociação"),
        status("negociacao", "Negociação", "#f59e0b", "Negociação"),
        status("fechado", "Fechado", "#10b981", "Desfecho", true),
        status("perdido", "Perdido", "#ef4444", "Desfecho", true),
      ],
      initial_status: "lead",
      standard_fields: fields(["job_type", "location", "times", "invoice", "requirements", "positions", "deliverables", "delivery_deadline"]),
      custom_fields: [
        field("cliente", "Cliente", "text", { required: true, show_on_card: true }),
        field("origem", "Origem do lead", "select", { options: ["Instagram", "Indicação", "Site", "Anúncio", "Outro"] }),
        field("contato", "Contato", "text"),
        field("valor", "Valor da proposta", "currency", { show_on_card: true }),
        field("proximo_passo", "Próximo passo", "text", { show_on_card: true }),
      ],
      card_fields: { dates: true, location: false, budget: false, escalation: false, assignee: true, created_by: false },
      permissions: { members_can_create: true, members_can_move: "all" },
      default_view: "board",
    },
  },
];

/** "Em produção" → "em_producao" (mesma regra do backend). */
export function slugifyKey(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/** Chave nova que não colide com as existentes. */
export function uniqueKey(label: string, used: string[], fallback: string): string {
  const base = slugifyKey(label) || fallback;
  let key = base;
  let n = 2;
  while (used.includes(key)) key = `${base.slice(0, 36)}_${n++}`;
  return key;
}

export function statusOf(board: TeamJobBoard, key: string | null | undefined): BoardStatus {
  return board.statuses.find((s) => s.key === key) ?? board.statuses.find((s) => s.key === board.initial_status) ?? board.statuses[0];
}

/** Etapas agrupadas pela fase, na ordem do fluxo (fases repetidas em sequência viram um grupo). */
export function groupByPhase(statuses: BoardStatus[]): Array<{ phase: string | null; statuses: BoardStatus[] }> {
  const groups: Array<{ phase: string | null; statuses: BoardStatus[] }> = [];
  for (const s of statuses) {
    const last = groups[groups.length - 1];
    if (last && last.phase === s.phase) last.statuses.push(s);
    else groups.push({ phase: s.phase, statuses: [s] });
  }
  return groups;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Valor de campo personalizado pronto para exibir. */
export function formatCustomValue(
  field: BoardCustomField,
  value: CustomValue | undefined,
  nameOf?: (userId: string) => string | undefined
): string {
  if (value === null || value === undefined || value === "") return "";
  switch (field.type) {
    case "currency":
      return typeof value === "number" ? BRL.format(value) : String(value);
    case "number":
      return typeof value === "number" ? value.toLocaleString("pt-BR") : String(value);
    case "date": {
      const [y, m, d] = String(value).slice(0, 10).split("-");
      return y && m && d ? `${d}/${m}/${y}` : String(value);
    }
    case "checkbox":
      return value === true ? "Sim" : "Não";
    case "member":
      return nameOf?.(String(value)) ?? "Membro";
    case "url":
      return String(value).replace(/^https?:\/\//, "").replace(/\/$/, "");
    default:
      return String(value);
  }
}

/** Texto legível sobre a cor da etapa (preto ou branco). */
export function contrastText(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "#fff";
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.6 ? "#0b0b0b" : "#ffffff";
}

/** Cópia profunda (para editar modelos sem mexer no original). */
export function cloneBoard(board: TeamJobBoard): TeamJobBoard {
  return JSON.parse(JSON.stringify(board)) as TeamJobBoard;
}
