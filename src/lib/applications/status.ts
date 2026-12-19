/**
 * Application status state machine. Every transition is recorded in
 * application_events with an evidence level, so the UI can say whether a
 * status was reported by the student, supported by a document, or confirmed
 * by the university.
 */
export type AppStatus =
  | "draft"
  | "incomplete"
  | "ready_for_review"
  | "payment_pending"
  | "payment_successful"
  | "awaiting_official_submission"
  | "student_reported_submitted"
  | "submission_proof_uploaded"
  | "university_verified"
  | "under_review"
  | "shortlisted"
  | "interview_scheduled"
  | "accepted"
  | "rejected"
  | "waitlisted"
  | "withdrawn";

export type Evidence = "system" | "student_reported" | "document_supported" | "university_confirmed" | "admin";

export const STATUS_LABEL: Record<AppStatus, string> = {
  draft: "Draft",
  incomplete: "Incomplete",
  ready_for_review: "Ready for review",
  payment_pending: "OneStop payment pending",
  payment_successful: "OneStop payment successful",
  awaiting_official_submission: "Awaiting official submission",
  student_reported_submitted: "Student reports submitted",
  submission_proof_uploaded: "Submission proof uploaded",
  university_verified: "University verified",
  under_review: "Under review",
  shortlisted: "Shortlisted",
  interview_scheduled: "Interview scheduled",
  accepted: "Accepted",
  rejected: "Rejected",
  waitlisted: "Waitlisted",
  withdrawn: "Withdrawn",
};

/** Statuses where the form can still be edited by the student. */
export const EDITABLE: AppStatus[] = ["draft", "incomplete", "ready_for_review"];

/** Outcome statuses can only be set with university confirmation (or an admin acting on it). */
const UNIVERSITY_ONLY: AppStatus[] = ["university_verified", "under_review", "shortlisted", "interview_scheduled", "accepted", "rejected", "waitlisted"];

const TRANSITIONS: Record<AppStatus, AppStatus[]> = {
  draft: ["incomplete", "ready_for_review", "withdrawn"],
  incomplete: ["ready_for_review", "draft", "withdrawn"],
  ready_for_review: ["incomplete", "payment_pending", "withdrawn"],
  payment_pending: ["payment_successful", "ready_for_review", "withdrawn"],
  payment_successful: ["awaiting_official_submission", "withdrawn"],
  awaiting_official_submission: ["student_reported_submitted", "submission_proof_uploaded", "university_verified", "withdrawn"],
  student_reported_submitted: ["submission_proof_uploaded", "university_verified", "withdrawn"],
  submission_proof_uploaded: ["university_verified", "withdrawn"],
  university_verified: ["under_review", "shortlisted", "interview_scheduled", "accepted", "rejected", "waitlisted", "withdrawn"],
  under_review: ["shortlisted", "interview_scheduled", "accepted", "rejected", "waitlisted", "withdrawn"],
  shortlisted: ["interview_scheduled", "accepted", "rejected", "waitlisted", "withdrawn"],
  interview_scheduled: ["accepted", "rejected", "waitlisted", "withdrawn"],
  waitlisted: ["accepted", "rejected", "withdrawn"],
  accepted: ["withdrawn"],
  rejected: [],
  withdrawn: [],
};

export function canTransition(from: AppStatus, to: AppStatus, evidence: Evidence): { ok: boolean; reason?: string } {
  if (!TRANSITIONS[from]?.includes(to)) return { ok: false, reason: `Cannot move from ${STATUS_LABEL[from]} to ${STATUS_LABEL[to]}` };
  if (UNIVERSITY_ONLY.includes(to) && evidence !== "university_confirmed") {
    return { ok: false, reason: `${STATUS_LABEL[to]} requires confirmation from the university` };
  }
  if ((to === "payment_successful") && evidence !== "system") return { ok: false, reason: "Payment status is set only by verified payment events" };
  return { ok: true };
}

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  system: "Recorded by OneStop",
  student_reported: "Reported by student",
  document_supported: "Supported by uploaded proof",
  university_confirmed: "Confirmed by university",
  admin: "Updated by OneStop admin",
};
