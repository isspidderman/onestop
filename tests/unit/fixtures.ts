import type { DocumentRef, MappingContext } from "@/lib/form-engine";

export const profile = {
  personal: { full_name: "Ananya Rao Kulkarni", date_of_birth: "2008-04-12", gender: "female", nationality: "Indian", category: "OBC_NCL" },
  contact: { email: "ananya@example.com", phone: "9876543210", alt_phone: null },
  address: { line1: "12 MG Road", line2: "Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038", country: "India" },
  guardian: { father_name: "Ravi Kulkarni", mother_name: "Meera Kulkarni", primary_phone: "9876500000" },
  class10: { board: "CBSE", passing_year: 2024, percentage: 92.4 },
  class12: {
    board: "CBSE",
    stream: "science_pcm",
    result_status: "passed",
    percentage: 88.2,
    pcm_percentage: 90.3333,
    subjects: [
      { subject: "Physics", marks_obtained: 88, max_marks: 100 },
      { subject: "Chemistry", marks_obtained: 91, max_marks: 100 },
      { subject: "Mathematics", marks_obtained: 92, max_marks: 100 },
      { subject: "English", marks_obtained: 85, max_marks: 100 },
      { subject: "Computer Science", marks_obtained: 95, max_marks: 100 },
    ],
  },
  exams: [{ exam: "JEE_MAIN", year: 2026, percentile: 97.12, roll_number: "JEE123" }],
  achievements: [{ kind: "award", title: "State science olympiad", level: "state", year: 2025 }],
};

export const docs: DocumentRef[] = [
  { id: "d-photo-old", category: "photograph", name: "old.jpg", scanStatus: "clean", createdAt: "2026-01-01T00:00:00Z" },
  { id: "d-photo-new", category: "photograph", name: "new.jpg", scanStatus: "clean", createdAt: "2026-06-01T00:00:00Z" },
  { id: "d-x", category: "marksheet_10", name: "x.pdf", scanStatus: "clean", createdAt: "2026-02-01T00:00:00Z" },
  { id: "d-bad", category: "signature", name: "sig.png", scanStatus: "infected", createdAt: "2026-02-01T00:00:00Z" },
];

export const ctx = (p: Record<string, unknown> = profile, d: DocumentRef[] = docs): MappingContext => ({ profile: p, documents: d });
