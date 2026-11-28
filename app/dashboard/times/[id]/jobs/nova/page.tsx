"use client";

import { useParams } from "next/navigation";
import { TeamJobEditor } from "../../components/team-job-editor";

export default function NovoJobDoTimePage() {
  const params = useParams();
  return <TeamJobEditor teamId={params.id as string} />;
}
