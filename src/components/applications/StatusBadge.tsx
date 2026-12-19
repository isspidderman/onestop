import { Badge } from "@/components/ui";
import { STATUS_LABEL, type AppStatus } from "@/lib/applications/status";

const TONE: Partial<Record<AppStatus, "neutral" | "blue" | "green" | "amber" | "red" | "teal" | "violet">> = {
  draft: "neutral",
  incomplete: "amber",
  ready_for_review: "blue",
  payment_pending: "amber",
  payment_successful: "teal",
  awaiting_official_submission: "violet",
  student_reported_submitted: "blue",
  submission_proof_uploaded: "blue",
  university_verified: "green",
  under_review: "blue",
  shortlisted: "teal",
  interview_scheduled: "teal",
  accepted: "green",
  rejected: "red",
  waitlisted: "amber",
  withdrawn: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={TONE[status as AppStatus] ?? "neutral"}>{STATUS_LABEL[status as AppStatus] ?? status}</Badge>;
}
