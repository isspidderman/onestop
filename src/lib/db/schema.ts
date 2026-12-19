import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ================================ Identity ================================ */

export const userStatus = pgEnum("user_status", ["active", "suspended", "deleted"]);

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    phone: text("phone"),
    passwordHash: text("password_hash"),
    googleSub: text("google_sub"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
    status: userStatus("status").notNull().default("active"),
    mfaSecretEnc: text("mfa_secret_enc"),
    mfaEnabledAt: timestamp("mfa_enabled_at", { withTimezone: true }),
    /** Last accepted TOTP time-step, to stop a code being replayed. */
    mfaLastStep: integer("mfa_last_step"),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("users_email_uq").on(sql`lower(${t.email})`),
    uniqueIndex("users_google_sub_uq").on(t.googleSub),
    index("users_phone_idx").on(t.phone),
  ],
);

export const roles = pgTable("roles", {
  id: id(),
  key: text("key").notNull().unique(), // student | university_staff | support_admin | content_admin | finance_admin | super_admin
  name: text("name").notNull(),
  description: text("description"),
});

export const permissions = pgTable("permissions", {
  key: text("key").primaryKey(), // e.g. forms.publish
  description: text("description").notNull(),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
    permissionKey: text("permission_key").notNull().references(() => permissions.key, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionKey] })],
);

export const userRoles = pgTable(
  "user_roles",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
    /** For university_staff: which university they act for. */
    universityId: uuid("university_id").references(() => universities.id, { onDelete: "cascade" }),
    grantedBy: uuid("granted_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("user_roles_uq").on(t.userId, t.roleId, sql`coalesce(${t.universityId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
    index("user_roles_user_idx").on(t.userId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** sha256 of the opaque cookie token; the raw token is never stored. */
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    mfaVerified: boolean("mfa_verified").notNull().default(false),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const tokenPurpose = pgEnum("token_purpose", ["email_verify", "password_reset", "phone_otp", "oauth_state"]);

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    purpose: tokenPurpose("purpose").notNull(),
    tokenHash: text("token_hash").notNull(),
    /** For 6-digit OTPs: sha256(userId:code). Kept separate so token_hash stays globally unique. */
    otpHash: text("otp_hash"),
    target: text("target"), // phone number for OTP
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("verification_tokens_hash_uq").on(t.tokenHash), index("verification_tokens_user_idx").on(t.userId, t.purpose)],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

/* ============================= Student profile ============================ */

export const studentProfiles = pgTable("student_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name"),
  dateOfBirth: date("date_of_birth"),
  gender: text("gender"),
  nationality: text("nationality"),
  category: text("category"),
  aadhaarLast4: text("aadhaar_last4"),
  altPhone: text("alt_phone"),
  addressLine1: text("address_line1"),
  addressLine2: text("address_line2"),
  city: text("city"),
  district: text("district"),
  state: text("state"),
  pincode: text("pincode"),
  country: text("country").default("India"),
  fatherName: text("father_name"),
  motherName: text("mother_name"),
  guardianName: text("guardian_name"),
  guardianRelation: text("guardian_relation"),
  guardianPhone: text("guardian_phone"),
  guardianEmail: text("guardian_email"),
  guardianOccupation: text("guardian_occupation"),
  annualIncome: bigint("annual_income", { mode: "number" }),
  updatedAt: updatedAt(),
});

export const academicLevel = pgEnum("academic_level", ["class10", "class12", "diploma", "ug", "pg"]);

export const academicRecords = pgTable(
  "academic_records",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    level: academicLevel("level").notNull(),
    board: text("board"),
    school: text("school"),
    stream: text("stream"),
    rollNumber: text("roll_number"),
    passingYear: integer("passing_year"),
    resultStatus: text("result_status").notNull().default("passed"),
    percentage: numeric("percentage", { precision: 5, scale: 2, mode: "number" }),
    cgpa: numeric("cgpa", { precision: 4, scale: 2, mode: "number" }),
    subjects: jsonb("subjects").$type<{ subject: string; marks_obtained: number; max_marks: number }[]>().notNull().default([]),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("academic_records_user_level_uq").on(t.userId, t.level),
    check("academic_pct_range", sql`${t.percentage} is null or (${t.percentage} >= 0 and ${t.percentage} <= 100)`),
  ],
);

export const entranceExams = pgTable(
  "entrance_exams",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    exam: text("exam").notNull(),
    year: integer("year"),
    rollNumber: text("roll_number"),
    score: numeric("score", { precision: 8, scale: 3, mode: "number" }),
    percentile: numeric("percentile", { precision: 8, scale: 5, mode: "number" }),
    rank: integer("rank"),
    createdAt: createdAt(),
  },
  (t) => [index("entrance_exams_user_idx").on(t.userId)],
);

export const achievements = pgTable(
  "achievements",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // extracurricular | sports | award | certificate
    title: text("title").notNull(),
    level: text("level"),
    year: integer("year"),
    description: text("description"),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("achievements_user_idx").on(t.userId)],
);

/* ============================== Document vault ============================ */

export const scanStatus = pgEnum("scan_status", ["pending", "clean", "infected", "error", "skipped"]);
export const documentStatus = pgEnum("document_status", ["active", "replaced", "deleted"]);

export const documents = pgTable(
  "documents",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    storageKey: text("storage_key").notNull(),
    scanStatus: scanStatus("scan_status").notNull().default("pending"),
    scanDetail: text("scan_detail"),
    status: documentStatus("status").notNull().default("active"),
    replacedById: uuid("replaced_by_id"),
    createdAt: createdAt(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("documents_user_idx").on(t.userId, t.status), uniqueIndex("documents_storage_key_uq").on(t.storageKey)],
);

export const documentAccessLogs = pgTable(
  "document_access_logs",
  {
    id: id(),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    action: text("action").notNull(), // upload | view | download | replace | delete | share
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("document_access_logs_doc_idx").on(t.documentId)],
);

/** Grants a document to a specific application (e.g. so a partner university can see it). */
export const documentPermissions = pgTable(
  "document_permissions",
  {
    id: id(),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    grantedAt: createdAt(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("document_permissions_uq").on(t.documentId, t.applicationId)],
);

/* ========================= Universities & programmes ====================== */

export const dataStatus = pgEnum("data_status", ["verified", "unverified"]);
export const partnershipStatus = pgEnum("partnership_status", ["none", "partner"]);

export const universities = pgTable(
  "universities",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    city: text("city"),
    state: text("state"),
    website: text("website"),
    applicationPortalUrl: text("application_portal_url"),
    description: text("description"),
    officialProcess: text("official_process"),
    dataStatus: dataStatus("data_status").notNull().default("unverified"),
    partnershipStatus: partnershipStatus("partnership_status").notNull().default("none"),
    /** Fictional university used to demonstrate the platform. */
    isDemo: boolean("is_demo").notNull().default(false),
    sourceUrl: text("source_url"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => users.id),
    published: boolean("published").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("universities_state_city_idx").on(t.state, t.city)],
);

export const programmes = pgTable(
  "programmes",
  {
    id: id(),
    universityId: uuid("university_id").notNull().references(() => universities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    degree: text("degree").notNull(), // B.Tech, B.Sc., BBA ...
    level: text("level").notNull(), // ug | pg
    specialization: text("specialization"),
    durationYears: integer("duration_years"),
    eligibilitySummary: text("eligibility_summary"),
    admissionCycle: text("admission_cycle").notNull(), // e.g. 2027
    /** University's own fee, paid directly to the university. Never OneStop revenue. */
    universityFeeInr: integer("university_fee_inr"),
    deadline: date("deadline"),
    dataStatus: dataStatus("data_status").notNull().default("unverified"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("programmes_university_idx").on(t.universityId), index("programmes_degree_idx").on(t.degree), index("programmes_deadline_idx").on(t.deadline)],
);

export const eligibilityRules = pgTable("eligibility_rules", {
  id: id(),
  programmeId: uuid("programme_id").notNull().references(() => programmes.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // min_class12_percentage | min_pcm_percentage | required_streams | required_exam
  params: jsonb("params").$type<Record<string, unknown>>().notNull(),
  description: text("description").notNull(),
});

export const documentRequirements = pgTable("document_requirements", {
  id: id(),
  universityId: uuid("university_id").notNull().references(() => universities.id, { onDelete: "cascade" }),
  programmeId: uuid("programme_id").references(() => programmes.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  required: boolean("required").notNull().default(true),
  notes: text("notes"),
});

/* ================================ Form engine ============================= */

export const formVersionStatus = pgEnum("form_version_status", ["draft", "published", "archived"]);

export const applicationForms = pgTable("application_forms", {
  id: id(),
  universityId: uuid("university_id").notNull().references(() => universities.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** Which programmes this form serves. Empty = all programmes of the university. */
  programmeIds: jsonb("programme_ids").$type<string[]>().notNull().default([]),
  /** Was permission obtained to reproduce this form's content? */
  contentPermission: text("content_permission").notNull().default("not_required_demo"),
  createdAt: createdAt(),
});

export const formVersions = pgTable(
  "form_versions",
  {
    id: id(),
    formId: uuid("form_id").notNull().references(() => applicationForms.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    status: formVersionStatus("status").notNull().default("draft"),
    admissionCycle: text("admission_cycle").notNull(),
    definition: jsonb("definition").notNull(),
    definitionHash: text("definition_hash").notNull(),
    changeNote: text("change_note"),
    createdBy: uuid("created_by").references(() => users.id),
    publishedBy: uuid("published_by").references(() => users.id),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("form_versions_form_version_uq").on(t.formId, t.version),
    // At most one published version per form at any time.
    uniqueIndex("form_versions_one_published_uq").on(t.formId).where(sql`${t.status} = 'published'`),
  ],
);

/** Queryable index of fields, written when a version is published. */
export const formFields = pgTable(
  "form_fields",
  {
    id: id(),
    formVersionId: uuid("form_version_id").notNull().references(() => formVersions.id, { onDelete: "cascade" }),
    sectionId: text("section_id").notNull(),
    fieldId: text("field_id").notNull(),
    type: text("type").notNull(),
    label: text("label").notNull(),
    required: boolean("required").notNull(),
    documentCategory: text("document_category"),
    position: integer("position").notNull(),
  },
  (t) => [uniqueIndex("form_fields_uq").on(t.formVersionId, t.fieldId)],
);

export const fieldMappings = pgTable(
  "field_mappings",
  {
    id: id(),
    formVersionId: uuid("form_version_id").notNull().references(() => formVersions.id, { onDelete: "cascade" }),
    fieldId: text("field_id").notNull(),
    profilePath: text("profile_path").notNull(),
    transforms: jsonb("transforms").notNull().default([]),
  },
  (t) => [index("field_mappings_path_idx").on(t.profilePath)],
);

/* =============================== Applications ============================= */

export const applicationStatus = pgEnum("application_status", [
  "draft",
  "incomplete",
  "ready_for_review",
  "payment_pending",
  "payment_successful",
  "awaiting_official_submission",
  "student_reported_submitted",
  "submission_proof_uploaded",
  "university_verified",
  "under_review",
  "shortlisted",
  "interview_scheduled",
  "accepted",
  "rejected",
  "waitlisted",
  "withdrawn",
]);

export const evidenceLevel = pgEnum("evidence_level", ["system", "student_reported", "document_supported", "university_confirmed", "admin"]);
export const submissionChannel = pgEnum("submission_channel", ["university_api", "partner_integration", "student_assisted"]);

export const applications = pgTable(
  "applications",
  {
    id: id(),
    reference: text("reference").notNull().unique(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    universityId: uuid("university_id").notNull().references(() => universities.id),
    programmeId: uuid("programme_id").notNull().references(() => programmes.id),
    formVersionId: uuid("form_version_id").notNull().references(() => formVersions.id),
    status: applicationStatus("status").notNull().default("draft"),
    completionPercent: integer("completion_percent").notNull().default(0),
    submissionChannel: submissionChannel("submission_channel").notNull().default("student_assisted"),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("applications_user_idx").on(t.userId),
    index("applications_status_idx").on(t.status),
    // One active application per student per programme.
    uniqueIndex("applications_active_uq").on(t.userId, t.programmeId).where(sql`${t.status} <> 'withdrawn'`),
  ],
);

export const formResponses = pgTable("form_responses", {
  applicationId: uuid("application_id").primaryKey().references(() => applications.id, { onDelete: "cascade" }),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
  provenance: jsonb("provenance").$type<Record<string, unknown>>().notNull().default({}),
  /** Optimistic-concurrency counter for autosave. */
  revision: integer("revision").notNull().default(0),
  updatedAt: updatedAt(),
});

/** Immutable record of exactly what was finalised. */
export const applicationSnapshots = pgTable(
  "application_snapshots",
  {
    id: id(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    formVersionId: uuid("form_version_id").notNull().references(() => formVersions.id),
    definitionHash: text("definition_hash").notNull(),
    answers: jsonb("answers").notNull(),
    provenance: jsonb("provenance").notNull(),
    profileSnapshot: jsonb("profile_snapshot").notNull(),
    documents: jsonb("documents").notNull(),
    contentHash: text("content_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("application_snapshots_app_idx").on(t.applicationId)],
);

export const applicationEvents = pgTable(
  "application_events",
  {
    id: id(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    fromStatus: applicationStatus("from_status"),
    toStatus: applicationStatus("to_status").notNull(),
    evidence: evidenceLevel("evidence").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    note: text("note"),
    evidenceDocumentId: uuid("evidence_document_id").references(() => documents.id),
    createdAt: createdAt(),
  },
  (t) => [index("application_events_app_idx").on(t.applicationId, t.createdAt)],
);

export const submissionRecords = pgTable("submission_records", {
  id: id(),
  applicationId: uuid("application_id").notNull().unique().references(() => applications.id, { onDelete: "cascade" }),
  channel: submissionChannel("channel").notNull(),
  officialReference: text("official_reference"),
  portalUrl: text("portal_url"),
  acknowledgementDocumentId: uuid("acknowledgement_document_id").references(() => documents.id),
  evidence: evidenceLevel("evidence").notNull().default("student_reported"),
  reportedAt: timestamp("reported_at", { withTimezone: true }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verifiedBy: uuid("verified_by").references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ================================= Payments =============================== */

/** Catalogue of chargeable OneStop services. Only platform_fee is active at launch. */
export const products = pgTable("products", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  pricePaise: integer("price_paise").notNull(),
  active: boolean("active").notNull().default(false),
  description: text("description"),
});

export const paymentStatus = pgEnum("payment_status", ["created", "paid", "failed", "refunded", "partially_refunded"]);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id),
    applicationId: uuid("application_id").notNull().references(() => applications.id),
    productKey: text("product_key").notNull().references(() => products.key),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id").notNull(),
    providerPaymentId: text("provider_payment_id"),
    status: paymentStatus("status").notNull().default("created"),
    failureReason: text("failure_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("payments_order_uq").on(t.provider, t.providerOrderId),
    uniqueIndex("payments_payment_uq").on(t.provider, t.providerPaymentId),
    // A service can be paid for only once per application.
    uniqueIndex("payments_one_paid_uq").on(t.applicationId, t.productKey).where(sql`${t.status} in ('paid', 'partially_refunded')`),
    index("payments_user_idx").on(t.userId),
    check("payments_amount_positive", sql`${t.amountPaise} > 0`),
  ],
);

export const refundStatus = pgEnum("refund_status", ["pending", "processed", "failed"]);

export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    paymentId: uuid("payment_id").notNull().references(() => payments.id),
    amountPaise: integer("amount_paise").notNull(),
    reason: text("reason").notNull(),
    status: refundStatus("status").notNull().default("pending"),
    providerRefundId: text("provider_refund_id"),
    requestedBy: uuid("requested_by").notNull().references(() => users.id),
    createdAt: createdAt(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index("refunds_payment_idx").on(t.paymentId), check("refunds_amount_positive", sql`${t.amountPaise} > 0`)],
);

export const receipts = pgTable("receipts", {
  id: id(),
  paymentId: uuid("payment_id").notNull().unique().references(() => payments.id),
  receiptNumber: text("receipt_number").notNull().unique(),
  issuedAt: createdAt(),
  data: jsonb("data").notNull(),
});

export const webhookEvents = pgTable("webhook_events", {
  id: id(),
  provider: text("provider").notNull(),
  eventId: text("event_id").notNull().unique(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  receivedAt: createdAt(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  error: text("error"),
});

/* ============================ Notifications etc. ========================== */

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    /** Prevents duplicate reminders: e.g. "deadline:<appId>:7d". */
    dedupeKey: text("dedupe_key"),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt), uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey)],
);

export const consentRecords = pgTable(
  "consent_records",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // terms | privacy | guardian_consent | sms | whatsapp | email_marketing
    version: text("version").notNull(),
    granted: boolean("granted").notNull(),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("consent_records_user_idx").on(t.userId, t.kind)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    ip: text("ip"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_logs_entity_idx").on(t.entityType, t.entityId), index("audit_logs_created_idx").on(t.createdAt), index("audit_logs_action_idx").on(t.action)],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    status: text("status").notNull().default("open"), // open | pending | resolved
    priority: text("priority").notNull().default("normal"),
    assignedTo: uuid("assigned_to").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("support_tickets_status_idx").on(t.status)],
);

export const supportMessages = pgTable("support_messages", {
  id: id(),
  ticketId: uuid("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
  authorUserId: uuid("author_user_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  internal: boolean("internal").notNull().default(false),
  createdAt: createdAt(),
});
