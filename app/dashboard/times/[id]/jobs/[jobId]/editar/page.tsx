"use client";

import { useParams } from "next/navigation";
import { TeamJobEditor } from "../../../components/team-job-editor";

export default function EditarJobDoTimePage() {
  const params = useParams();
  return <TeamJobEditor teamId={params.id as string} jobId={params.jobId as string} />;
}
