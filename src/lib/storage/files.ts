// Shared document rules. Imported by client components too, so no server-only code here.

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const DOCUMENT_CATEGORIES: { key: string; label: string }[] = [
  { key: "photograph", label: "Photograph" },
  { key: "signature", label: "Signature" },
  { key: "marksheet_10", label: "Class 10 marksheet" },
  { key: "marksheet_12", label: "Class 12 marksheet" },
  { key: "entrance_scorecard", label: "Entrance exam scorecard" },
  { key: "category_certificate", label: "Category certificate" },
  { key: "income_certificate", label: "Income certificate" },
  { key: "domicile_certificate", label: "Domicile certificate" },
  { key: "id_proof", label: "ID proof" },
  { key: "transfer_certificate", label: "Transfer certificate" },
  { key: "application_acknowledgement", label: "Application acknowledgement" },
  { key: "other", label: "Other" },
];

export const CATEGORY_KEYS = new Set(DOCUMENT_CATEGORIES.map((c) => c.key));

export function categoryLabel(key: string): string {
  return DOCUMENT_CATEGORIES.find((c) => c.key === key)?.label ?? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
