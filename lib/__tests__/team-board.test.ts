import {
  BOARD_PRESETS,
  DEFAULT_JOB_BOARD,
  STANDARD_FIELD_KEYS,
  contrastText,
  formatCustomValue,
  groupByPhase,
  slugifyKey,
  statusOf,
  uniqueKey,
} from "../team-board";

// Os modelos prontos precisam passar na validação do backend
// (normalizeJobBoard em team-job-board.ts): chaves estáveis e únicas,
// etapa inicial de andamento, listas com opções e limites.
const KEY = /^[a-z0-9_]{1,40}$/;

describe("modelos de quadro", () => {
  it.each(BOARD_PRESETS.map((p) => [p.id, p]))("%s é válido para o backend", (_id, preset) => {
    const b = preset.board;
    const statusKeys = b.statuses.map((s) => s.key);
    expect(new Set(statusKeys).size).toBe(statusKeys.length);
    statusKeys.forEach((k) => expect(k).toMatch(KEY));
    expect(b.statuses.length).toBeLessThanOrEqual(20);
    const initial = b.statuses.find((s) => s.key === b.initial_status);
    expect(initial).toBeDefined();
    expect(initial!.final).toBe(false);

    const fieldKeys = b.custom_fields.map((f) => f.key);
    expect(new Set(fieldKeys).size).toBe(fieldKeys.length);
    fieldKeys.forEach((k) => expect(k).toMatch(KEY));
    b.custom_fields.filter((f) => f.type === "select").forEach((f) => expect(f.options.length).toBeGreaterThan(0));
    b.custom_fields.filter((f) => f.type === "checkbox").forEach((f) => expect(f.required).toBe(false));

    STANDARD_FIELD_KEYS.forEach((k) => expect(typeof b.standard_fields[k]).toBe("boolean"));
    if (!b.standard_fields.dates) expect(b.standard_fields.times).toBe(false);
  });

  it("o modelo de design/web segue o fluxo pedido (produção → comercial → desfecho)", () => {
    const lp = BOARD_PRESETS.find((p) => p.id === "design_web")!.board;
    expect(lp.statuses.map((s) => s.label)).toEqual([
      "Solicitação", "Em produção", "Produzido", "Comercial", "Negociação", "Finalizado", "Renegociado", "Vendido", "Recusado",
    ]);
    expect(lp.statuses.filter((s) => s.final).map((s) => s.key)).toEqual(["vendido", "recusado"]);
    expect(lp.permissions.members_can_create).toBe(true);
  });
});

describe("helpers", () => {
  it("agrupa etapas consecutivas da mesma fase", () => {
    const groups = groupByPhase(DEFAULT_JOB_BOARD.statuses);
    expect(groups.map((g) => g.phase)).toEqual(["Preparação", "Execução", "Desfecho"]);
  });

  it("etapa desconhecida cai na inicial", () => {
    expect(statusOf(DEFAULT_JOB_BOARD, "nao_existe").key).toBe("planejamento");
  });

  it("chaves: sem acento e sem colisão", () => {
    expect(slugifyKey("Aprovação do cliente")).toBe("aprovacao_do_cliente");
    expect(uniqueKey("Etapa", ["etapa"], "x")).toBe("etapa_2");
  });

  it("formata valores por tipo", () => {
    const f = (type: any) => ({ key: "k", label: "K", type, options: [], required: false, help: null, show_on_card: false });
    expect(formatCustomValue(f("currency"), 1500.5)).toMatch(/1\.500,50/);
    expect(formatCustomValue(f("date"), "2026-12-01")).toBe("01/12/2026");
    expect(formatCustomValue(f("checkbox"), true)).toBe("Sim");
    expect(formatCustomValue(f("url"), "https://site.com/")).toBe("site.com");
    expect(formatCustomValue(f("member"), "u1", (id) => (id === "u1" ? "Sophia" : undefined))).toBe("Sophia");
    expect(formatCustomValue(f("text"), null)).toBe("");
  });

  it("contraste do texto sobre a cor da etapa", () => {
    expect(contrastText("#eab308")).toBe("#0b0b0b");
    expect(contrastText("#6366f1")).toBe("#ffffff");
  });
});
