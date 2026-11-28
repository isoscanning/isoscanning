"use client";

// Personalização do quadro de jobs do time (SQL 84) — dono e gestores:
// modelo pronto, nome dos itens, etapas do fluxo, campos padrão visíveis,
// campos personalizados, o que aparece no card e permissões dos membros.

import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertCircle, ArrowDown, ArrowLeft, ArrowUp, Check, Columns3, Flag, LayoutList, ListChecks, Loader2, Plus, Save,
  Shield, Sparkles, Tag, Trash2, Workflow, FormInput, CreditCard,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { teamsService, teamsApiError } from "@/lib/teams-service";
import {
  BOARD_PRESETS,
  CARD_FIELD_KEYS,
  CARD_FIELD_LABELS,
  CUSTOM_FIELD_TYPES,
  CUSTOM_FIELD_TYPE_LABELS,
  STANDARD_FIELD_KEYS,
  STANDARD_FIELD_LABELS,
  STATUS_COLORS,
  cloneBoard,
  groupByPhase,
  uniqueKey,
  type BoardCustomField,
  type BoardStatus,
  type CustomFieldType,
  type MembersCanMove,
  type TeamJobBoard,
} from "@/lib/team-board";
import { StatusBadge } from "../../components/board-ui";

function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="h-9 w-9 shrink-0 rounded-md border-2 border-background ring-1 ring-border" style={{ backgroundColor: value }} aria-label="Cor da etapa" />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="start">
        <div className="grid grid-cols-6 gap-1.5">
          {STATUS_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => onChange(c)} className="h-7 w-7 rounded-md flex items-center justify-center" style={{ backgroundColor: c }} aria-label={c}>
              {c === value && <Check className="h-4 w-4 text-white" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Section({ icon: Icon, title, description, children }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-base flex items-center gap-2"><Icon className="h-4 w-4 text-primary" /> {title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export default function PersonalizarQuadroPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = params.id as string;
  const { userProfile, loading: authLoading } = useAuth();
  const { confirm, dialog } = useConfirmDialog();

  const [board, setBoard] = useState<TeamJobBoard | null>(null);
  const [savedJson, setSavedJson] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && !userProfile) router.push("/login");
  }, [authLoading, userProfile, router]);

  useEffect(() => {
    if (!userProfile) return;
    teamsService
      .getJobBoard(teamId)
      .then((bv) => {
        if (!bv.can_configure) {
          toast.error("Só o dono ou um gestor do time personaliza o quadro.");
          router.replace(`/dashboard/times/${teamId}?tab=jobs`);
          return;
        }
        setBoard(cloneBoard(bv.board));
        setSavedJson(JSON.stringify(bv.board));
      })
      .catch((err) => setError(teamsApiError(err, "Não foi possível carregar o quadro")));
  }, [userProfile, teamId, router]);

  const dirty = useMemo(() => !!board && JSON.stringify(board) !== savedJson, [board, savedJson]);
  const phases = useMemo(() => Array.from(new Set((board?.statuses ?? []).map((s) => s.phase).filter(Boolean))) as string[], [board]);

  if (!board) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="flex-1 py-10 px-4">
          <div className="container mx-auto max-w-4xl space-y-4">
            {error ? (
              <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>
            ) : (
              <><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full rounded-2xl" /><Skeleton className="h-64 w-full rounded-2xl" /></>
            )}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const set = (patch: Partial<TeamJobBoard>) => setBoard({ ...board, ...patch });
  const setStatus = (i: number, patch: Partial<BoardStatus>) => set({ statuses: board.statuses.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const setField = (i: number, patch: Partial<BoardCustomField>) => set({ custom_fields: board.custom_fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });

  function addStatus() {
    const label = `Etapa ${board!.statuses.length + 1}`;
    const key = uniqueKey(label, board!.statuses.map((s) => s.key), "etapa");
    const lastPhase = board!.statuses.filter((s) => !s.final).slice(-1)[0]?.phase ?? null;
    // Nova etapa entra antes das finais
    const firstFinal = board!.statuses.findIndex((s) => s.final);
    const next = [...board!.statuses];
    next.splice(firstFinal === -1 ? next.length : firstFinal, 0, { key, label, color: STATUS_COLORS[next.length % STATUS_COLORS.length], phase: lastPhase, final: false });
    set({ statuses: next });
  }

  function removeStatus(i: number) {
    const s = board!.statuses[i];
    if (board!.statuses.length <= 1) return toast.error("O fluxo precisa de pelo menos uma etapa.");
    const rest = board!.statuses.filter((_, j) => j !== i);
    if (rest.every((x) => x.final)) return toast.error("Mantenha pelo menos uma etapa de andamento (não final).");
    const initial = s.key === board!.initial_status ? rest.find((x) => !x.final)!.key : board!.initial_status;
    set({ statuses: rest, initial_status: initial });
  }

  function addField() {
    const label = "Novo campo";
    const key = uniqueKey(label, board!.custom_fields.map((f) => f.key), "campo");
    set({ custom_fields: [...board!.custom_fields, { key, label, type: "text", options: [], required: false, help: null, show_on_card: false }] });
  }

  function applyPreset(presetId: string) {
    const preset = BOARD_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    confirm({
      title: `Aplicar o modelo "${preset.name}"?`,
      description: "Etapas, campos e permissões são substituídos pelo modelo (você ainda pode ajustar antes de salvar). Itens em etapas que deixarem de existir voltam para a etapa inicial quando você salvar.",
      confirmLabel: "Aplicar modelo",
      onConfirm: () => {
        setBoard(cloneBoard(preset.board));
        toast.success("Modelo aplicado — revise e clique em Salvar.");
      },
    });
  }

  async function save() {
    if (!board) return;
    // Rótulos de etapa/campo novos ganham chave a partir do nome (chaves já salvas são mantidas)
    setSaving(true);
    setError("");
    try {
      const res = await teamsService.updateJobBoard(teamId, board);
      setBoard(cloneBoard(res.board));
      setSavedJson(JSON.stringify(res.board));
      toast.success("Quadro salvo! O time já vê as mudanças.");
    } catch (err) {
      setError(teamsApiError(err, "Não foi possível salvar o quadro"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {dialog}
      <Header />
      <main className="flex-1 py-8 md:py-10 px-4 pb-28">
        <div className="container mx-auto max-w-4xl space-y-6">
          <Link href={`/dashboard/times/${teamId}?tab=jobs`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Voltar aos {board.item_label.plural.toLowerCase()}
          </Link>

          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Personalizar o quadro</h1>
            <p className="text-muted-foreground mt-1">
              Defina como o time trabalha: as etapas do fluxo, o que precisa ser preenchido e quem pode abrir ou mover itens.
            </p>
          </div>

          {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

          {/* Modelos */}
          <Section icon={Sparkles} title="Começar de um modelo" description="Um ponto de partida pronto para o seu nicho. Depois ajuste o que quiser.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BOARD_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => applyPreset(p.id)} className="rounded-xl border p-4 text-left transition hover:border-primary/50 hover:bg-primary/5">
                  <p className="font-medium">{p.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{p.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {p.board.statuses.slice(0, 6).map((s) => <StatusBadge key={s.key} status={s} className="text-[10px] px-2" />)}
                    {p.board.statuses.length > 6 && <span className="text-[10px] text-muted-foreground self-center">+{p.board.statuses.length - 6}</span>}
                  </div>
                </button>
              ))}
            </div>
          </Section>

          {/* Nome */}
          <Section icon={Tag} title="Nome dos itens" description='Como o time chama o que está sendo produzido. Aparece nos botões e títulos ("Nova landing page", "Pautas"...).'>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="singular">Singular</Label>
                <Input id="singular" value={board.item_label.singular} maxLength={30} onChange={(e) => set({ item_label: { ...board.item_label, singular: e.target.value } })} placeholder="Job" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plural">Plural</Label>
                <Input id="plural" value={board.item_label.plural} maxLength={30} onChange={(e) => set({ item_label: { ...board.item_label, plural: e.target.value } })} placeholder="Jobs" />
              </div>
            </div>
          </Section>

          {/* Etapas */}
          <Section icon={Workflow} title="Etapas do fluxo (status)" description="A ordem aqui é a ordem das colunas do quadro. Agrupe por fase (ex.: Produção, Comercial) e marque como final as etapas de desfecho (Vendido, Recusado).">
            <div className="space-y-2">
              {board.statuses.map((s, i) => (
                <div key={s.key} className="rounded-xl border p-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ColorPicker value={s.color} onChange={(c) => setStatus(i, { color: c })} />
                    <Input value={s.label} maxLength={40} onChange={(e) => setStatus(i, { label: e.target.value })} className="flex-1 min-w-[10rem] font-medium" aria-label="Nome da etapa" />
                    <Input value={s.phase ?? ""} maxLength={30} list="phases" onChange={(e) => setStatus(i, { phase: e.target.value || null })} placeholder="Fase (opcional)" className="w-40" aria-label="Fase" />
                    <div className="flex items-center gap-0.5 ml-auto">
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} onClick={() => set({ statuses: move(board.statuses, i, -1) })} aria-label="Subir"><ArrowUp className="h-4 w-4" /></Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === board.statuses.length - 1} onClick={() => set({ statuses: move(board.statuses, i, 1) })} aria-label="Descer"><ArrowDown className="h-4 w-4" /></Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => removeStatus(i)} aria-label="Remover etapa"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                    <label className="flex items-center gap-2">
                      <input type="radio" name="initial" className="accent-primary" checked={board.initial_status === s.key} disabled={s.final} onChange={() => set({ initial_status: s.key })} />
                      Etapa inicial <span className="text-xs text-muted-foreground">(todo item novo começa aqui)</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Checkbox
                        checked={s.final}
                        onCheckedChange={(c) => {
                          const final = c === true;
                          const patch: Partial<TeamJobBoard> = { statuses: board.statuses.map((x, j) => (j === i ? { ...x, final } : x)) };
                          if (final && board.initial_status === s.key) {
                            const other = board.statuses.find((x, j) => j !== i && !x.final);
                            if (!other) return toast.error("Mantenha pelo menos uma etapa de andamento.");
                            patch.initial_status = other.key;
                          }
                          set(patch);
                        }}
                      />
                      <Flag className="h-3.5 w-3.5" /> Etapa final (desfecho)
                    </label>
                  </div>
                </div>
              ))}
              <datalist id="phases">{phases.map((p) => <option key={p} value={p} />)}</datalist>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addStatus} disabled={board.statuses.length >= 20}><Plus className="mr-1 h-4 w-4" /> Adicionar etapa</Button>

            <div className="rounded-xl bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground mb-2">Prévia do fluxo</p>
              <div className="flex flex-wrap items-start gap-4">
                {groupByPhase(board.statuses).map((g, gi) => (
                  <div key={gi} className="space-y-1">
                    {g.phase && <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{g.phase}</p>}
                    <div className="flex flex-wrap gap-1">{g.statuses.map((s) => <StatusBadge key={s.key} status={s} />)}</div>
                  </div>
                ))}
              </div>
            </div>
          </Section>

          {/* Campos padrão */}
          <Section icon={FormInput} title="Campos padrão do formulário" description="Desligue o que não faz sentido para o seu time. Datas e Profissionais são o que liga a agenda e a escalação dos membros.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STANDARD_FIELD_KEYS.map((k) => {
                const disabled = k === "times" && !board.standard_fields.dates;
                return (
                  <label key={k} className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${disabled ? "opacity-50" : ""}`}>
                    <span>
                      <span className="text-sm font-medium">{STANDARD_FIELD_LABELS[k].label}</span>
                      <span className="block text-xs text-muted-foreground">{STANDARD_FIELD_LABELS[k].hint}</span>
                    </span>
                    <Switch
                      checked={board.standard_fields[k] && !disabled}
                      disabled={disabled}
                      onCheckedChange={(c) => set({ standard_fields: { ...board.standard_fields, [k]: c, ...(k === "dates" && !c ? { times: false } : {}) } })}
                    />
                  </label>
                );
              })}
            </div>
          </Section>

          {/* Campos personalizados */}
          <Section icon={ListChecks} title="Campos personalizados" description='Perguntas próprias do seu fluxo: cliente, nicho, link da página, valor proposto... Marque "No card" para ver o valor direto no quadro.'>
            {board.custom_fields.length === 0 && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum campo personalizado ainda.</p>}
            <div className="space-y-2">
              {board.custom_fields.map((f, i) => (
                <div key={f.key} className="rounded-xl border p-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input value={f.label} maxLength={60} onChange={(e) => setField(i, { label: e.target.value })} className="flex-1 min-w-[10rem] font-medium" aria-label="Nome do campo" />
                    <Select value={f.type} onValueChange={(v) => setField(i, { type: v as CustomFieldType, required: v === "checkbox" ? false : f.required })}>
                      <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {CUSTOM_FIELD_TYPES.map((t) => <SelectItem key={t} value={t}>{CUSTOM_FIELD_TYPE_LABELS[t]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <div className="flex items-center gap-0.5 ml-auto">
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} onClick={() => set({ custom_fields: move(board.custom_fields, i, -1) })} aria-label="Subir"><ArrowUp className="h-4 w-4" /></Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === board.custom_fields.length - 1} onClick={() => set({ custom_fields: move(board.custom_fields, i, 1) })} aria-label="Descer"><ArrowDown className="h-4 w-4" /></Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => set({ custom_fields: board.custom_fields.filter((_, j) => j !== i) })} aria-label="Remover campo"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  {f.type === "select" && (
                    <div className="space-y-1">
                      <Label className="text-xs">Opções (uma por linha)</Label>
                      <Textarea
                        rows={3}
                        value={f.options.join("\n")}
                        onChange={(e) => setField(i, { options: e.target.value.split("\n").map((o) => o.slice(0, 60)) })}
                        onBlur={() => setField(i, { options: Array.from(new Set(f.options.map((o) => o.trim()).filter(Boolean))) })}
                        placeholder={"Saúde\nEsporte\nAdvocacia"}
                      />
                    </div>
                  )}
                  <Input value={f.help ?? ""} maxLength={200} onChange={(e) => setField(i, { help: e.target.value || null })} placeholder="Dica para quem preenche (opcional)" className="text-sm" />
                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    <label className="flex items-center gap-2">
                      <Checkbox checked={f.required} disabled={f.type === "checkbox"} onCheckedChange={(c) => setField(i, { required: c === true })} /> Obrigatório
                    </label>
                    <label className="flex items-center gap-2">
                      <Checkbox checked={f.show_on_card} onCheckedChange={(c) => setField(i, { show_on_card: c === true })} /> No card
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addField} disabled={board.custom_fields.length >= 30}><Plus className="mr-1 h-4 w-4" /> Adicionar campo</Button>
          </Section>

          {/* Card */}
          <Section icon={CreditCard} title="O que aparece no card" description="Informações padrão mostradas em cada item da lista e do quadro (além dos campos marcados como “No card”).">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CARD_FIELD_KEYS.map((k) => (
                <label key={k} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="text-sm">{CARD_FIELD_LABELS[k]}</span>
                  <Switch checked={board.card_fields[k]} onCheckedChange={(c) => set({ card_fields: { ...board.card_fields, [k]: c } })} />
                </label>
              ))}
            </div>
          </Section>

          {/* Permissões */}
          <Section icon={Shield} title="O que os membros podem fazer" description="Dono e gestores sempre podem tudo. Defina o que os demais membros do time fazem no quadro.">
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <span>
                <span className="text-sm font-medium">Membros abrem solicitações</span>
                <span className="block text-xs text-muted-foreground">Qualquer membro cria itens (entram na etapa inicial, o gestor é avisado). Quem criou pode editar o próprio item.</span>
              </span>
              <Switch checked={board.permissions.members_can_create} onCheckedChange={(c) => set({ permissions: { ...board.permissions, members_can_create: c } })} />
            </label>
            <div className="rounded-lg border p-3 space-y-2">
              <p className="text-sm font-medium">Membros mudam a etapa dos itens</p>
              {([
                ["none", "Não — só gestores movem"],
                ["own", "Só os itens deles (que abriram, são responsáveis ou estão escalados)"],
                ["all", "Todos os itens do time"],
              ] as Array<[MembersCanMove, string]>).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="move" className="accent-primary" checked={board.permissions.members_can_move === value} onChange={() => set({ permissions: { ...board.permissions, members_can_move: value } })} />
                  {label}
                </label>
              ))}
            </div>
          </Section>

          {/* Visualização */}
          <Section icon={Columns3} title="Visualização padrão" description="Como a aba abre para quem ainda não escolheu (cada pessoa pode alternar).">
            <div className="flex gap-2">
              {(["list", "board"] as const).map((v) => (
                <button key={v} type="button" onClick={() => set({ default_view: v })} className={`flex-1 rounded-xl border p-4 text-left transition ${board.default_view === v ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}>
                  {v === "list" ? <LayoutList className="h-5 w-5 mb-2" /> : <Columns3 className="h-5 w-5 mb-2" />}
                  <p className="font-medium text-sm">{v === "list" ? "Lista" : "Quadro (colunas por etapa)"}</p>
                </button>
              ))}
            </div>
          </Section>
        </div>
      </main>

      {/* Barra de salvar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur">
        <div className="container mx-auto max-w-4xl flex items-center justify-between gap-3 px-4 py-3">
          <p className="text-sm text-muted-foreground">{dirty ? "Alterações não salvas" : "Tudo salvo"}</p>
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link href={`/dashboard/times/${teamId}?tab=jobs`}>Voltar</Link></Button>
            <Button onClick={save} disabled={saving || !dirty}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Salvar quadro
            </Button>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
