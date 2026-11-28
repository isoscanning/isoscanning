"use client";

// Criação/edição de item do time respeitando o quadro personalizado (SQL 84):
// só os campos padrão visíveis, os campos personalizados, etapa inicial e
// responsável. Usado por /jobs/nova e /jobs/[jobId]/editar.

import type React from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, ArrowLeft, CalendarClock, ListChecks, Users } from "lucide-react";
import { toast } from "sonner";
import { fetchSpecialties, type Specialty } from "@/lib/data-service";
import { isPlanErrorBody } from "@/lib/plans/plan-limits";
import { teamsService, teamsApiError } from "@/lib/teams-service";
import { isManagerRole, type TeamMemberView } from "@/lib/teams-types";
import { jobStatusInfo } from "@/lib/jobs/job-offer-display";
import { statusOf, type CustomValues, type TeamJobBoard } from "@/lib/team-board";
import {
  EMPTY_JOB_OFFER_FORM,
  JobOfferForm,
  buildCreateJobOfferPayload,
  buildUpdateJobOfferPayload,
  jobOfferToFormValues,
  validateJobOfferForm,
  type JobOfferFormValues,
} from "@/components/jobs/job-offer-form";
import { CustomFieldsInputs, MemberSelect, StatusBadge, StatusSelect, customValuesPayload, missingRequiredFields } from "./board-ui";

export function TeamJobEditor({ teamId, jobId }: { teamId: string; jobId?: string }) {
  const router = useRouter();
  const { userProfile, loading: authLoading } = useAuth();
  const isEdit = !!jobId;

  const [board, setBoard] = useState<TeamJobBoard | null>(null);
  const [isManager, setIsManager] = useState(false);
  const [members, setMembers] = useState<TeamMemberView[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [values, setValues] = useState<JobOfferFormValues>(EMPTY_JOB_OFFER_FORM);
  const [custom, setCustom] = useState<CustomValues>({});
  const [status, setStatus] = useState("");
  const [assignee, setAssignee] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!authLoading && !userProfile) router.push("/login");
  }, [userProfile, authLoading, router]);

  useEffect(() => {
    fetchSpecialties().then(setSpecialties).catch(() => setSpecialties([]));
  }, []);

  useEffect(() => {
    if (!userProfile) return;
    const back = jobId ? `/dashboard/times/${teamId}/jobs/${jobId}` : `/dashboard/times/${teamId}?tab=jobs`;
    (async () => {
      try {
        const [bv, team, detail] = await Promise.all([
          teamsService.getJobBoard(teamId),
          teamsService.getDetail(teamId),
          jobId ? teamsService.getJob(teamId, jobId) : Promise.resolve(null),
        ]);
        if (detail ? !detail.board.can_edit : !bv.can_create) {
          toast.error(detail ? "Você não pode editar este item." : "Só o gestor cria itens neste time.");
          router.replace(back);
          return;
        }
        setBoard(bv.board);
        setIsManager(isManagerRole(bv.my_role));
        setMembers(team.members.filter((m) => m.status === "active"));
        if (detail) {
          const formValues = jobOfferToFormValues(detail.job);
          // Descrição oculta/vazia é gravada como o título — não mostrar duplicado
          if (formValues.description === detail.job.title) formValues.description = "";
          setValues(formValues);
          setCustom(detail.board.custom_fields ?? {});
          setAssignee(detail.board.assignee_id);
          setStatus(detail.board.status);
          setExpired(jobStatusInfo(detail.job).status === "expired");
        } else {
          setStatus(bv.board.initial_status);
          // Item sem local físico por padrão quando o quadro esconde o local
          if (!bv.board.standard_fields.location) setValues((v) => ({ ...v, locationType: "remote" }));
          if (!bv.board.standard_fields.job_type) setValues((v) => ({ ...v, jobType: "project" }));
        }
        setLoaded(true);
      } catch (err) {
        setError(teamsApiError(err, "Não foi possível carregar o formulário"));
      }
    })();
  }, [userProfile, teamId, jobId, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!board) return;
    setError("");
    const validation = validateJobOfferForm(values, {
      rejectPastDates: isEdit ? expired : true,
      team: { visible: board.standard_fields },
    });
    if (validation) return setError(validation);
    const missing = missingRequiredFields(board, custom);
    if (missing.length) return setError(`Preencha: ${missing.join(", ")}.`);

    setSaving(true);
    try {
      const customPayload = customValuesPayload(board, custom);
      if (isEdit && jobId) {
        await teamsService.updateJob(teamId, jobId, {
          ...buildUpdateJobOfferPayload(values, specialties),
          custom_fields: customPayload,
          assignee_id: assignee,
        });
        toast.success("Alterações salvas.");
        router.push(`/dashboard/times/${teamId}/jobs/${jobId}`);
      } else {
        const base = buildCreateJobOfferPayload(values, specialties);
        // Sem especialidade escolhida o backend usa o nome do item ("Landing page")
        const payload: Record<string, unknown> = { ...base };
        if (!values.specialtyId) delete payload.category;
        const job = await teamsService.createJob(teamId, {
          ...(payload as unknown as typeof base),
          custom_fields: customPayload,
          assignee_id: assignee,
          board_status: isManager ? status : undefined,
        });
        toast.success(isManager ? `${board.item_label.singular} criado(a)!` : "Solicitação enviada! O gestor foi avisado.");
        router.push(`/dashboard/times/${teamId}/jobs/${job.id}`);
      }
    } catch (err) {
      if (isPlanErrorBody((err as { response?: { data?: unknown } })?.response?.data)) return;
      setError(teamsApiError(err, "Erro inesperado ao salvar."));
    } finally {
      setSaving(false);
    }
  };

  const singular = board?.item_label.singular ?? "Job";
  const back = jobId ? `/dashboard/times/${teamId}/jobs/${jobId}` : `/dashboard/times/${teamId}?tab=jobs`;
  const initial = board ? statusOf(board, board.initial_status) : null;

  const topSection = board && (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border p-4">
      <div className="space-y-2">
        <Label htmlFor="board-status">Etapa</Label>
        {!isEdit && isManager ? (
          <StatusSelect id="board-status" board={board} value={status} onChange={setStatus} />
        ) : (
          <div className="flex h-10 items-center"><StatusBadge status={statusOf(board, status)} /></div>
        )}
        <p className="text-xs text-muted-foreground">
          {isEdit ? "Para mudar de etapa use o quadro ou o botão \"Mover\" no item." : isManager ? "Em qual etapa do fluxo o item começa." : "Toda solicitação começa na primeira etapa do fluxo."}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="board-assignee">Responsável</Label>
        <MemberSelect id="board-assignee" members={members} value={assignee} onChange={setAssignee} placeholder="Sem responsável" />
        <p className="text-xs text-muted-foreground">Quem está cuidando deste item. A pessoa é avisada.</p>
      </div>
    </div>
  );

  const extraSection = board && board.custom_fields.length > 0 && (
    <div className="grid gap-6">
      <div className="flex items-center gap-2 pb-2 border-b">
        <ListChecks className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">Informações do(a) {singular.toLowerCase()}</h3>
      </div>
      <CustomFieldsInputs board={board} values={custom} onChange={setCustom} members={members} />
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 py-8 md:py-12 px-4">
        <div className="container mx-auto max-w-3xl space-y-6">
          <Link href={back} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> {isEdit ? "Voltar" : `${board?.item_label.plural ?? "Jobs"} do time`}
          </Link>

          {!isEdit && board && (
            <Alert className="border-teal-500/40 bg-teal-500/5">
              <Users className="h-4 w-4 text-teal-600" />
              <AlertDescription>
                {isManager ? (
                  <>
                    <strong>Restrito ao time.</strong> Não aparece no marketplace. Os membros são avisados e você pode escalar quem vai
                    trabalhar; a escalação confirmada reserva a agenda de cada um.
                  </>
                ) : (
                  <>
                    <strong>Nova solicitação.</strong> Ela entra na etapa <strong>{initial?.label}</strong> e o gestor do time é avisado.
                    Você acompanha o andamento pelo quadro.
                  </>
                )}
              </AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {!loaded || !board ? (
            !error && <Skeleton className="h-96 w-full rounded-2xl" />
          ) : (
            <JobOfferForm
              mode={isEdit ? "edit" : "create"}
              values={values}
              onChange={setValues}
              specialties={specialties}
              submitting={saving}
              onSubmit={handleSubmit}
              onCancel={() => router.push(back)}
              visibleFields={board.standard_fields}
              topSection={topSection}
              extraSection={extraSection}
              hideActiveToggle={!isManager}
              labels={{
                header: isEdit ? `Editar ${singular.toLowerCase()}` : isManager ? `Novo(a) ${singular.toLowerCase()}` : `Solicitar ${singular.toLowerCase()}`,
                description: isEdit ? "Atualize as informações. Campos ocultos no quadro do time não aparecem aqui." : "Preencha o que o time precisa saber. Os campos seguem o quadro configurado pelo dono do time.",
                title: "Título",
                titlePlaceholder: singular === "Job" ? "Ex.: Casamento Ana & Léo" : `Ex.: ${singular} — Dr. Vinicius França`,
                submit: isEdit ? "Salvar alterações" : isManager ? "Criar" : "Enviar solicitação",
              }}
              banner={
                isEdit && expired ? (
                  <Alert>
                    <CalendarClock className="h-4 w-4" />
                    <AlertDescription>Este item expirou. Informe novas datas para reabrir a escalação.</AlertDescription>
                  </Alert>
                ) : undefined
              }
            />
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
