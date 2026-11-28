"use client";

// Peças do quadro personalizável do time (SQL 84): selo de etapa, seletor de
// etapa agrupado por fase, entrada e exibição dos campos personalizados.

import type React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink, Flag } from "lucide-react";
import {
  contrastText,
  formatCustomValue,
  groupByPhase,
  type BoardCustomField,
  type BoardStatus,
  type CustomValue,
  type CustomValues,
  type TeamJobBoard,
} from "@/lib/team-board";
import type { TeamMemberView } from "@/lib/teams-types";

export function StatusBadge({ status, className = "" }: { status: BoardStatus; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}
      style={{ backgroundColor: status.color, color: contrastText(status.color) }}
    >
      {status.final && <Flag className="h-3 w-3" />}
      {status.label}
    </span>
  );
}

export function StatusDot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

/** Seletor de etapa com as fases como grupos. */
export function StatusSelect({
  board,
  value,
  onChange,
  disabled,
  id,
  className,
}: {
  board: TeamJobBoard;
  value: string;
  onChange: (key: string) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const groups = groupByPhase(board.statuses);
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={className}>
        <SelectValue placeholder="Escolha a etapa" />
      </SelectTrigger>
      <SelectContent>
        {groups.map((g, i) => (
          <SelectGroup key={`${g.phase ?? "sem"}-${i}`}>
            {g.phase && <SelectLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">{g.phase}</SelectLabel>}
            {g.statuses.map((s) => (
              <SelectItem key={s.key} value={s.key}>
                <span className="inline-flex items-center gap-2">
                  <StatusDot color={s.color} /> {s.label}
                  {s.final && <span className="text-[10px] text-muted-foreground">(final)</span>}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

const NONE = "__none__";

export function MemberSelect({
  members,
  value,
  onChange,
  placeholder = "Ninguém",
  id,
}: {
  members: TeamMemberView[];
  value: string | null;
  onChange: (userId: string | null) => void;
  placeholder?: string;
  id?: string;
}) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger id={id}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{placeholder}</SelectItem>
        {members.map((m) => (
          <SelectItem key={m.user_id} value={m.user_id}>
            {m.profile?.display_name ?? "Membro"}
            {m.job_role ? ` · ${m.job_role}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function FieldInput({
  field,
  value,
  onChange,
  members,
}: {
  field: BoardCustomField;
  value: CustomValue | undefined;
  onChange: (v: CustomValue) => void;
  members: TeamMemberView[];
}) {
  const id = `cf-${field.key}`;
  const str = value === null || value === undefined ? "" : String(value);
  switch (field.type) {
    case "textarea":
      return <Textarea id={id} value={str} onChange={(e) => onChange(e.target.value)} rows={4} maxLength={5000} className="resize-y" />;
    case "number":
      return <Input id={id} type="number" inputMode="decimal" value={str} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)} />;
    case "currency":
      return (
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
          <Input id={id} type="number" inputMode="decimal" min="0" step="0.01" className="pl-10" value={str} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)} />
        </div>
      );
    case "date":
      return <Input id={id} type="date" value={str.slice(0, 10)} onChange={(e) => onChange(e.target.value || null)} />;
    case "url":
      return <Input id={id} type="url" inputMode="url" placeholder="https://" value={str} onChange={(e) => onChange(e.target.value)} maxLength={500} />;
    case "select":
      return (
        <Select value={str || NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
          <SelectTrigger id={id}><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent>
            {!field.required && <SelectItem value={NONE}>—</SelectItem>}
            {field.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
      );
    case "checkbox":
      return (
        <label className="flex items-center gap-2 text-sm h-10">
          <Checkbox id={id} checked={value === true} onCheckedChange={(c) => onChange(c === true)} /> Sim
        </label>
      );
    case "member":
      return <MemberSelect id={id} members={members} value={str || null} onChange={(v) => onChange(v)} placeholder="Ninguém" />;
    default:
      return <Input id={id} value={str} onChange={(e) => onChange(e.target.value)} maxLength={500} />;
  }
}

/** Campos personalizados do quadro, em grade (textos longos ocupam a linha toda). */
export function CustomFieldsInputs({
  board,
  values,
  onChange,
  members,
}: {
  board: TeamJobBoard;
  values: CustomValues;
  onChange: (values: CustomValues) => void;
  members: TeamMemberView[];
}) {
  if (board.custom_fields.length === 0) return null;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {board.custom_fields.map((f) => (
        <div key={f.key} className={`space-y-2 ${f.type === "textarea" ? "md:col-span-2" : ""}`}>
          <Label htmlFor={`cf-${f.key}`}>
            {f.label}
            {f.required ? " *" : ""}
          </Label>
          <FieldInput field={f} value={values[f.key]} members={members} onChange={(v) => onChange({ ...values, [f.key]: v })} />
          {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
        </div>
      ))}
    </div>
  );
}

/** Obrigatórios vazios (validação antes de ir à rede). */
export function missingRequiredFields(board: TeamJobBoard, values: CustomValues): string[] {
  return board.custom_fields
    .filter((f) => f.required)
    .filter((f) => {
      const v = values[f.key];
      return v === null || v === undefined || (typeof v === "string" && v.trim() === "");
    })
    .map((f) => f.label);
}

/** Valores → payload (números como número, vazios como null). */
export function customValuesPayload(board: TeamJobBoard, values: CustomValues): CustomValues {
  const out: CustomValues = {};
  for (const f of board.custom_fields) {
    if (!(f.key in values)) continue;
    const v = values[f.key];
    if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
      out[f.key] = null;
    } else if ((f.type === "number" || f.type === "currency") && typeof v === "string") {
      const n = Number.parseFloat(v.replace(",", "."));
      out[f.key] = Number.isFinite(n) ? n : v;
    } else {
      out[f.key] = typeof v === "string" ? v.trim() : v;
    }
  }
  return out;
}

/** Exibição dos campos (detalhe do item). Links viram âncoras. */
export function CustomFieldsView({
  board,
  values,
  nameOf,
  emptyHint,
}: {
  board: TeamJobBoard;
  values: CustomValues;
  nameOf: (userId: string) => string | undefined;
  emptyHint?: React.ReactNode;
}) {
  const filled = board.custom_fields.filter((f) => formatCustomValue(f, values[f.key], nameOf) !== "");
  if (filled.length === 0) return emptyHint ? <>{emptyHint}</> : null;
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
      {filled.map((f) => {
        const text = formatCustomValue(f, values[f.key], nameOf);
        return (
          <div key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{f.label}</dt>
            <dd className="mt-1 whitespace-pre-line break-words">
              {f.type === "url" ? (
                <a href={String(values[f.key])} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  {text} <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                text
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
