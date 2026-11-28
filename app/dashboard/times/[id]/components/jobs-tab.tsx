"use client";

// Jobs do time como quadro personalizável (SQL 84): o dono define etapas,
// campos e permissões em /jobs/personalizar; aqui o time vê em Lista ou
// Quadro (kanban com arrastar e soltar) e move os itens de etapa.

import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus, Briefcase, CalendarDays, Clock, MapPin, UserCheck, ChevronRight, DollarSign, LayoutList, Columns3, Settings2,
  Search, MoreHorizontal, ArrowRightLeft, User, UserPen, GripVertical,
} from "lucide-react";
import { toast } from "sonner";
import { teamsService, teamsApiError } from "@/lib/teams-service";
import { formatTeamDate, initials, type TeamJobBoardView, type TeamJobRow, type TeamMemberView } from "@/lib/teams-types";
import { formatJobBudget, formatJobTimeRange, hasJobBudget, jobStatusInfo } from "@/lib/jobs/job-offer-display";
import { formatCustomValue, groupByPhase, statusOf, type BoardStatus, type TeamJobBoard } from "@/lib/team-board";
import { StatusBadge, StatusDot } from "./board-ui";

type Scope = "active" | "all" | "final";
type View = "list" | "board";

const SCOPES: { value: Scope; label: string }[] = [
  { value: "active", label: "Em andamento" },
  { value: "all", label: "Todos" },
  { value: "final", label: "Finalizados" },
];

function myBadge(row: TeamJobRow) {
  const mine = row.my_application;
  if (!mine) return null;
  if (mine.status === "accepted") return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">Você está escalado{mine.team_role ? ` · ${mine.team_role}` : ""}</Badge>;
  if (mine.status === "pending" && mine.origin === "convocation") return <Badge className="bg-amber-500 hover:bg-amber-500 text-white">Convocado — responda</Badge>;
  if (mine.status === "pending") return <Badge variant="secondary">Candidatura enviada</Badge>;
  return null;
}

function Avatar({ member, size = "h-5 w-5" }: { member: TeamMemberView | undefined; size?: string }) {
  const p = member?.profile;
  return p?.avatar_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.avatar_url} alt="" className={`${size} rounded-full object-cover`} />
  ) : (
    <span className={`${size} rounded-full bg-primary/10 text-primary text-[9px] font-semibold inline-flex items-center justify-center`}>{initials(p?.display_name)}</span>
  );
}

interface CardProps {
  row: TeamJobRow;
  board: TeamJobBoard;
  teamId: string;
  memberById: Map<string, TeamMemberView>;
  isManager: boolean;
  compact?: boolean;
  onMove: (row: TeamJobRow, status: string) => void;
}

/** Informações do card conforme a config do quadro. */
function CardMeta({ row, board, memberById, isManager, compact }: Omit<CardProps, "teamId" | "onMove">) {
  const cf = board.card_fields;
  const times = formatJobTimeRange(row.job.startTime, row.job.endTime);
  const complete = row.confirmed_count >= row.positions;
  const nameOf = (id: string) => memberById.get(id)?.profile?.display_name;
  const cardFields = board.custom_fields
    .filter((f) => f.show_on_card)
    .map((f) => ({ f, text: formatCustomValue(f, row.board.custom_fields[f.key], nameOf) }))
    .filter((x) => x.text);
  const assignee = row.board.assignee_id ? memberById.get(row.board.assignee_id) : undefined;
  const creator = row.board.created_by ? memberById.get(row.board.created_by) : undefined;
  const iconCls = "h-3.5 w-3.5 shrink-0";

  return (
    <div className={`space-y-1.5 text-muted-foreground ${compact ? "text-xs" : "text-sm"}`}>
      {cardFields.length > 0 && (
        <div className={compact ? "space-y-0.5" : "flex flex-wrap gap-x-4 gap-y-1"}>
          {cardFields.map(({ f, text }) => (
            <p key={f.key} className="truncate">
              <span className="text-muted-foreground/70">{f.label}:</span> <span className="text-foreground/90">{text}</span>
            </p>
          ))}
        </div>
      )}
      {(cf.dates || cf.location || cf.budget) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {cf.dates && board.standard_fields.dates && row.job.startDate && (
            <span className="inline-flex items-center gap-1"><CalendarDays className={iconCls} /> {formatTeamDate(row.job.startDate)}{row.job.endDate && row.job.endDate.slice(0, 10) !== row.job.startDate.slice(0, 10) ? ` – ${formatTeamDate(row.job.endDate)}` : ""}</span>
          )}
          {cf.dates && board.standard_fields.times && times && <span className="inline-flex items-center gap-1"><Clock className={iconCls} /> {times}</span>}
          {cf.location && board.standard_fields.location && (row.job.venue || row.job.city) && (
            <span className="inline-flex items-center gap-1 min-w-0"><MapPin className={iconCls} /> <span className="truncate">{row.job.venue || [row.job.city, row.job.state].filter(Boolean).join("/")}</span></span>
          )}
          {cf.budget && board.standard_fields.budget && hasJobBudget(row.job) && <span className="inline-flex items-center gap-1"><DollarSign className={iconCls} /> {formatJobBudget(row.job)}</span>}
        </p>
      )}
      {(cf.escalation || cf.assignee || cf.created_by) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {cf.escalation && (
            <span className={`inline-flex items-center gap-1 ${complete ? "text-emerald-600 dark:text-emerald-400" : ""}`}>
              <UserCheck className={iconCls} /> {row.confirmed_count}/{row.positions}{compact ? "" : complete ? " escalação completa" : " escalados"}
            </span>
          )}
          {cf.escalation && isManager && row.pending_count > 0 && <span className="text-primary font-medium">{row.pending_count} pendente{row.pending_count === 1 ? "" : "s"}</span>}
          {cf.assignee && assignee && (
            <span className="inline-flex items-center gap-1" title="Responsável"><Avatar member={assignee} /> {assignee.profile?.display_name?.split(" ")[0]}</span>
          )}
          {cf.created_by && row.board.created_by && (
            <span className="inline-flex items-center gap-1" title="Quem abriu"><UserPen className={iconCls} /> {creator?.profile?.display_name?.split(" ")[0] ?? "ex-membro"}</span>
          )}
        </p>
      )}
    </div>
  );
}

function MoveMenu({ row, board, onMove }: { row: TeamJobRow; board: TeamJobBoard; onMove: (row: TeamJobRow, status: string) => void }) {
  if (!row.board.can_move) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Mover de etapa" onClick={(e) => e.preventDefault()}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
        <DropdownMenuLabel className="flex items-center gap-1.5 text-xs"><ArrowRightLeft className="h-3.5 w-3.5" /> Mover para</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {board.statuses.map((s) => (
          <DropdownMenuItem key={s.key} disabled={s.key === row.board.status} onClick={(e) => { e.stopPropagation(); onMove(row, s.key); }}>
            <StatusDot color={s.color} /> <span className="ml-2">{s.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ListCard(props: CardProps) {
  const { row, board, teamId, onMove } = props;
  const vaga = jobStatusInfo(row.job);
  const st = statusOf(board, row.board.status);
  return (
    <Link href={`/dashboard/times/${teamId}/jobs/${row.job.id}`} className="block group">
      <Card className="transition hover:border-primary/40 hover:shadow-sm" style={{ borderLeft: `4px solid ${st.color}` }}>
        <CardContent className="p-4 md:p-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-lg group-hover:text-primary transition-colors">{row.job.title}</h3>
                <StatusBadge status={st} />
                {vaga.status !== "open" && <Badge variant="outline" className="text-[11px]" title={vaga.hint}>Escalação: {vaga.label.toLowerCase()}</Badge>}
                {myBadge(row)}
              </div>
              <CardMeta {...props} />
            </div>
            <div className="flex items-center gap-1">
              <MoveMenu row={row} board={board} onMove={onMove} />
              <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function BoardCard(props: CardProps & { dragging?: boolean; overlay?: boolean }) {
  const { row, board, teamId, onMove, dragging, overlay } = props;
  const { attributes, listeners, setNodeRef } = useDraggable({ id: row.job.id, disabled: !row.board.can_move || overlay });
  return (
    <div ref={overlay ? undefined : setNodeRef} className={`${dragging ? "opacity-40" : ""} ${overlay ? "rotate-1 shadow-xl" : ""}`}>
      <Card className="bg-card hover:border-primary/40 transition">
        <CardContent className="p-3 space-y-2">
          <div className="flex items-start gap-1.5">
            {row.board.can_move && (
              <button type="button" className="mt-0.5 cursor-grab touch-none text-muted-foreground/60 hover:text-foreground active:cursor-grabbing" aria-label="Arrastar" {...listeners} {...attributes}>
                <GripVertical className="h-4 w-4" />
              </button>
            )}
            <Link href={`/dashboard/times/${teamId}/jobs/${row.job.id}`} className="min-w-0 flex-1 text-sm font-semibold leading-snug hover:text-primary break-words">
              {row.job.title}
            </Link>
            <MoveMenu row={row} board={board} onMove={onMove} />
          </div>
          {myBadge(row)}
          <CardMeta {...props} compact />
        </CardContent>
      </Card>
    </div>
  );
}

function Column({ status, count, children }: { status: BoardStatus; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.key });
  return (
    <div ref={setNodeRef} className={`flex w-72 shrink-0 flex-col rounded-xl border bg-muted/30 transition ${isOver ? "ring-2 ring-primary/50 bg-primary/5" : ""}`}>
      <div className="flex items-center gap-2 border-b px-3 py-2.5" style={{ borderTop: `3px solid ${status.color}`, borderTopLeftRadius: "0.75rem", borderTopRightRadius: "0.75rem" }}>
        <StatusDot color={status.color} />
        <span className="text-sm font-semibold truncate">{status.label}</span>
        <span className="ml-auto rounded-full bg-background px-2 text-xs text-muted-foreground">{count}</span>
      </div>
      <div className="flex min-h-24 flex-1 flex-col gap-2 p-2">{children}</div>
    </div>
  );
}

export function JobsTab({
  teamId,
  isManager,
  archived,
  members,
}: {
  teamId: string;
  isManager: boolean;
  archived: boolean;
  members: TeamMemberView[];
}) {
  const [rows, setRows] = useState<TeamJobRow[] | null>(null);
  const [boardView, setBoardView] = useState<TeamJobBoardView | null>(null);
  const [scope, setScope] = useState<Scope>("active");
  const [view, setView] = useState<View | null>(null);
  const [query, setQuery] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const { userProfile } = useAuth();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } })
  );

  const load = useCallback(async () => {
    try {
      const [list, bv] = await Promise.all([teamsService.listJobs(teamId), teamsService.getJobBoard(teamId)]);
      setRows(list);
      setBoardView(bv);
    } catch (err) {
      toast.error(teamsApiError(err, "Não foi possível carregar os jobs"));
      setRows([]);
    }
  }, [teamId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Visão: a escolhida pelo usuário (lembrada por time) ou o padrão do quadro
  useEffect(() => {
    if (!boardView || view) return;
    const saved = typeof window !== "undefined" ? (localStorage.getItem(`teamJobsView:${teamId}`) as View | null) : null;
    setView(saved === "list" || saved === "board" ? saved : boardView.board.default_view);
  }, [boardView, view, teamId]);

  function changeView(next: View) {
    setView(next);
    try { localStorage.setItem(`teamJobsView:${teamId}`, next); } catch { /* modo privado */ }
  }

  const memberById = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const board = boardView?.board ?? null;
  const myId = userProfile?.id;

  const filtered = useMemo(() => {
    if (!rows || !board) return [];
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyMine) {
        const mine = r.my_application?.status === "accepted" || r.my_application?.status === "pending" || r.board.created_by === myId || r.board.assignee_id === myId;
        if (!mine) return false;
      }
      if (q) {
        const hay = [r.job.title, r.job.description, ...Object.values(r.board.custom_fields ?? {}).map((v) => (v == null ? "" : String(v)))].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, board, query, onlyMine, myId]);

  const listRows = useMemo(() => {
    if (!board) return [];
    return filtered.filter((r) => {
      const final = statusOf(board, r.board.status).final;
      return scope === "all" || (scope === "final" ? final : !final);
    });
  }, [filtered, board, scope]);

  async function move(row: TeamJobRow, status: string) {
    if (!board || row.board.status === status) return;
    const before = rows;
    const label = statusOf(board, status).label;
    setRows((prev) => prev?.map((r) => (r.job.id === row.job.id ? { ...r, board: { ...r.board, status } } : r)) ?? prev);
    try {
      await teamsService.moveJobStatus(teamId, row.job.id, status);
      toast.success(`"${row.job.title}" → ${label}`);
    } catch (err) {
      setRows(before);
      toast.error(teamsApiError(err, "Não foi possível mover o item"));
    }
  }

  function onDragStart(e: DragStartEvent) {
    setDragId(String(e.active.id));
  }
  function onDragEnd(e: DragEndEvent) {
    setDragId(null);
    const row = rows?.find((r) => r.job.id === e.active.id);
    if (row && e.over) void move(row, String(e.over.id));
  }

  if (rows === null || !boardView || !board || !view) {
    return <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>;
  }

  const singular = board.item_label.singular;
  const plural = board.item_label.plural;
  const canCreate = boardView.can_create && !archived;
  const newHref = `/dashboard/times/${teamId}/jobs/nova`;
  const newLabel = isManager ? `Novo(a) ${singular.toLowerCase()}` : `Abrir solicitação`;
  const dragRow = dragId ? rows.find((r) => r.job.id === dragId) : undefined;
  const cardProps = { board, teamId, memberById, isManager, onMove: move };

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold mr-1">{plural}</h2>
          <div className="inline-flex rounded-lg border p-0.5">
            <button onClick={() => changeView("list")} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${view === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              <LayoutList className="h-3.5 w-3.5" /> Lista
            </button>
            <button onClick={() => changeView("board")} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${view === "board" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              <Columns3 className="h-3.5 w-3.5" /> Quadro
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {boardView.can_configure && (
            <Button asChild variant="outline" size="sm"><Link href={`/dashboard/times/${teamId}/jobs/personalizar`}><Settings2 className="mr-1.5 h-4 w-4" /> Personalizar</Link></Button>
          )}
          {canCreate && (
            <Button asChild size="sm"><Link href={newHref}><Plus className="mr-1.5 h-4 w-4" /> {newLabel}</Link></Button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative sm:max-w-xs flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Buscar ${plural.toLowerCase()}...`} className="pl-8 h-9" />
        </div>
        <div className="flex flex-wrap gap-2">
          {view === "list" && SCOPES.map((f) => (
            <button key={f.value} onClick={() => setScope(f.value)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${scope === f.value ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>
              {f.label}
            </button>
          ))}
          <button onClick={() => setOnlyMine((v) => !v)} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${onlyMine ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>
            <User className="h-3 w-3" /> Só os meus
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center space-y-3">
            <Briefcase className="h-10 w-10 mx-auto opacity-30" />
            <p className="font-medium">Nenhum(a) {singular.toLowerCase()} ainda</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {isManager
                ? `Crie o primeiro item do time. Em "Personalizar" você define as etapas do fluxo, os campos que aparecem e se o time pode abrir solicitações.`
                : canCreate
                  ? "Abra uma solicitação: ela entra na primeira etapa do fluxo e o gestor é avisado."
                  : "Quando o gestor criar um item, ele aparece aqui e você recebe um aviso."}
            </p>
            {canCreate && <Button asChild size="sm"><Link href={newHref}><Plus className="mr-1 h-4 w-4" /> {newLabel}</Link></Button>}
          </CardContent>
        </Card>
      ) : view === "list" ? (
        listRows.length === 0 ? (
          <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Nada por aqui com esses filtros.</p>
        ) : (
          <div className="space-y-3">
            {listRows.map((row) => <ListCard key={row.job.id} row={row} {...cardProps} />)}
          </div>
        )
      ) : (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
          <div className="-mx-4 overflow-x-auto px-4 pb-3">
            <div className="flex gap-6 min-w-max">
              {groupByPhase(board.statuses).map((g, gi) => (
                <div key={`${g.phase ?? "sem"}-${gi}`} className="space-y-2">
                  {g.phase && <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.phase}</p>}
                  <div className="flex gap-3">
                    {g.statuses.map((s) => {
                      const items = filtered.filter((r) => r.board.status === s.key);
                      return (
                        <Column key={s.key} status={s} count={items.length}>
                          {items.map((row) => <BoardCard key={row.job.id} row={row} {...cardProps} dragging={dragId === row.job.id} />)}
                          {items.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground/70">Arraste para cá</p>}
                        </Column>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <DragOverlay>{dragRow ? <div className="w-72"><BoardCard row={dragRow} {...cardProps} overlay /></div> : null}</DragOverlay>
        </DndContext>
      )}
    </div>
  );
}
