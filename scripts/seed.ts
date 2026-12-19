import "./load-env";
import { eq } from "drizzle-orm";
import { hash } from "@node-rs/argon2";
import { authenticator } from "otplib";
import { closeDb, db } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/auth/rbac";
import { hashDefinition } from "@/lib/form-engine/hash";
import { aravalliBtechForm, konkanUgForm } from "@/lib/form-engine/samples";
import { encrypt } from "@/lib/security/crypto";

const ROLE_NAMES: Record<string, string> = {
  student: "Student",
  university_staff: "University staff",
  support_admin: "Support admin",
  content_admin: "Content admin",
  publisher_admin: "Publisher admin",
  finance_admin: "Finance admin",
  super_admin: "Super admin",
};

async function upsertRoles() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.insert(s.permissions).values({ key, description }).onConflictDoNothing();
  }
  for (const [key, perms] of Object.entries(ROLE_PERMISSIONS)) {
    const [role] = await db.insert(s.roles).values({ key, name: ROLE_NAMES[key] }).onConflictDoUpdate({ target: s.roles.key, set: { name: ROLE_NAMES[key] } }).returning();
    for (const p of perms) await db.insert(s.rolePermissions).values({ roleId: role.id, permissionKey: p }).onConflictDoNothing();
  }
}

async function upsertProducts() {
  // Only the ₹20 platform fee is active. Future services exist in the catalogue but are inactive.
  const rows = [
    { key: "platform_fee", name: "OneStop platform service fee (per application)", pricePaise: 2000, active: true },
    { key: "premium_review", name: "Premium application review", pricePaise: 49900, active: false, description: "Not launched" },
    { key: "scholarship_match", name: "Scholarship matching", pricePaise: 9900, active: false, description: "Not launched" },
  ];
  for (const r of rows) await db.insert(s.products).values(r).onConflictDoNothing();
}

async function roleId(key: string) {
  const [r] = await db.select().from(s.roles).where(eq(s.roles.key, key));
  return r.id;
}

async function seedUniversities() {
  const existing = await db.select({ id: s.universities.id }).from(s.universities).limit(1);
  if (existing.length) return console.log("Universities already seeded");

  // ---------- Fictional demo universities with complete data and working forms ----------
  const [aravalli] = await db
    .insert(s.universities)
    .values({
      slug: "aravalli-institute-of-technology-demo",
      name: "Aravalli Institute of Technology (Demo)",
      city: "Jaipur",
      state: "Rajasthan",
      website: "https://example.com/aravalli",
      applicationPortalUrl: "https://example.com/aravalli/apply",
      description: "A fictional engineering institute used to demonstrate OneStop's 5-section engineering application form. Not a real institution.",
      officialProcess: "1. Complete the OneStop form. 2. Pay the OneStop fee. 3. Submit on the official portal and pay the university's own fee there. 4. Enter your official application number on OneStop.",
      isDemo: true,
      dataStatus: "unverified",
    })
    .returning();
  const [konkan] = await db
    .insert(s.universities)
    .values({
      slug: "konkan-university-demo",
      name: "Konkan University (Demo)",
      city: "Ratnagiri",
      state: "Maharashtra",
      website: "https://example.com/konkan",
      applicationPortalUrl: "https://example.com/konkan/apply",
      description: "A fictional multidisciplinary university used to demonstrate an 11-section form with conditional questions and repeating records. Not a real institution.",
      officialProcess: "Complete the OneStop form, then submit on the official portal and upload the acknowledgement.",
      isDemo: true,
      dataStatus: "unverified",
    })
    .returning();

  const [btechCse] = await db
    .insert(s.programmes)
    .values({ universityId: aravalli.id, name: "B.Tech Computer Science & Engineering", degree: "B.Tech", level: "ug", specialization: "Computer Science", durationYears: 4, admissionCycle: "2027", universityFeeInr: 1500, deadline: "2027-05-31", eligibilitySummary: "Class 12 with Physics, Chemistry and Mathematics, minimum 60% in PCM (demo rule)." })
    .returning();
  const [btechEce] = await db
    .insert(s.programmes)
    .values({ universityId: aravalli.id, name: "B.Tech Electronics & Communication", degree: "B.Tech", level: "ug", specialization: "Electronics", durationYears: 4, admissionCycle: "2027", universityFeeInr: 1500, deadline: "2027-05-31", eligibilitySummary: "Class 12 with PCM, minimum 55% in PCM (demo rule)." })
    .returning();
  const konkanProgs = await db
    .insert(s.programmes)
    .values([
      { universityId: konkan.id, name: "B.A. (Hons) Economics", degree: "B.A.", level: "ug", specialization: "Economics", durationYears: 4, admissionCycle: "2027", universityFeeInr: 1000, deadline: "2027-06-15", eligibilitySummary: "Class 12 in any stream, minimum 50% (demo rule)." },
      { universityId: konkan.id, name: "B.Sc. Data Science", degree: "B.Sc.", level: "ug", specialization: "Data Science", durationYears: 3, admissionCycle: "2027", universityFeeInr: 1000, deadline: "2027-06-15", eligibilitySummary: "Class 12 with Mathematics, minimum 55% (demo rule)." },
      { universityId: konkan.id, name: "BBA", degree: "BBA", level: "ug", specialization: "Management", durationYears: 3, admissionCycle: "2027", universityFeeInr: 1000, deadline: "2027-06-15", eligibilitySummary: "Class 12 in any stream (demo rule)." },
    ])
    .returning();

  await db.insert(s.eligibilityRules).values([
    { programmeId: btechCse.id, kind: "required_streams", params: { streams: ["science_pcm", "science_pcmb"] }, description: "Class 12 with Physics, Chemistry and Mathematics" },
    { programmeId: btechCse.id, kind: "min_pcm_percentage", params: { min: 60 }, description: "At least 60% in PCM" },
    { programmeId: btechEce.id, kind: "required_streams", params: { streams: ["science_pcm", "science_pcmb"] }, description: "Class 12 with Physics, Chemistry and Mathematics" },
    { programmeId: btechEce.id, kind: "min_pcm_percentage", params: { min: 55 }, description: "At least 55% in PCM" },
    { programmeId: konkanProgs[1].id, kind: "required_subjects", params: { subjects: ["Mathematics"] }, description: "Mathematics in Class 12" },
    { programmeId: konkanProgs[0].id, kind: "min_class12_percentage", params: { min: 50 }, description: "At least 50% in Class 12" },
  ]);
  await db.insert(s.documentRequirements).values([
    { universityId: aravalli.id, category: "photograph" },
    { universityId: aravalli.id, category: "signature" },
    { universityId: aravalli.id, category: "marksheet_10" },
    { universityId: aravalli.id, category: "entrance_scorecard", required: false, notes: "If you took JEE Main" },
    { universityId: konkan.id, category: "photograph" },
    { universityId: konkan.id, category: "marksheet_10" },
    { universityId: konkan.id, category: "category_certificate", required: false, notes: "Reserved categories only" },
  ]);

  const publish = async (universityId: string, name: string, def: typeof aravalliBtechForm) => {
    const [form] = await db.insert(s.applicationForms).values({ universityId, name, programmeIds: [] }).returning();
    const [ver] = await db
      .insert(s.formVersions)
      .values({ formId: form.id, version: 1, status: "published", admissionCycle: "2027", definition: def, definitionHash: hashDefinition(def), changeNote: "Initial demo form", publishedAt: new Date() })
      .returning();
    let pos = 0;
    for (const sec of def.sections)
      for (const f of sec.fields) {
        await db.insert(s.formFields).values({ formVersionId: ver.id, sectionId: sec.id, fieldId: f.id, type: f.type, label: f.label, required: !!f.required, documentCategory: f.document?.category ?? null, position: pos++ });
        if (f.mapping) await db.insert(s.fieldMappings).values({ formVersionId: ver.id, fieldId: f.id, profilePath: f.mapping.source, transforms: f.mapping.transforms ?? [] });
      }
  };
  await publish(aravalli.id, "B.Tech application", aravalliBtechForm);
  await publish(konkan.id, "Undergraduate application", konkanUgForm);

  // ---------- Real universities: directory listing only ----------
  // Only name, location and official website are listed. Fees, deadlines and forms are
  // intentionally empty until a OneStop admin verifies them from the official source.
  // No partnership is implied.
  const real = [
    { slug: "manipal-academy-of-higher-education", name: "Manipal Academy of Higher Education", city: "Manipal", state: "Karnataka", website: "https://manipal.edu", programmes: ["B.Tech Computer Science & Engineering"] },
    { slug: "vellore-institute-of-technology", name: "Vellore Institute of Technology", city: "Vellore", state: "Tamil Nadu", website: "https://vit.ac.in", programmes: ["B.Tech Computer Science & Engineering"] },
    { slug: "srm-institute-of-science-and-technology", name: "SRM Institute of Science and Technology", city: "Chennai", state: "Tamil Nadu", website: "https://www.srmist.edu.in", programmes: ["B.Tech Computer Science & Engineering"] },
    { slug: "ashoka-university", name: "Ashoka University", city: "Sonipat", state: "Haryana", website: "https://www.ashoka.edu.in", programmes: [] },
    { slug: "christ-university", name: "Christ University", city: "Bengaluru", state: "Karnataka", website: "https://christuniversity.in", programmes: [] },
  ];
  for (const r of real) {
    const [u] = await db
      .insert(s.universities)
      .values({ slug: r.slug, name: r.name, city: r.city, state: r.state, website: r.website, description: "Listing only. Programme details, fees and deadlines have not yet been verified by OneStop. Always check the official website.", dataStatus: "unverified" })
      .returning();
    for (const p of r.programmes) {
      await db.insert(s.programmes).values({ universityId: u.id, name: p, degree: "B.Tech", level: "ug", specialization: "Computer Science", durationYears: 4, admissionCycle: "2027" });
    }
  }
  console.log("Seeded universities, programmes and demo forms");
}

async function seedUsers() {
  const pw = process.env.SEED_PASSWORD ?? "OneStop-demo-2027";
  const opts = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

  const [student] = await db
    .insert(s.users)
    .values({ email: "student@onestop.test", phone: "9876543210", passwordHash: await hash(pw, opts), emailVerifiedAt: new Date(), phoneVerifiedAt: new Date() })
    .onConflictDoNothing()
    .returning();
  if (student) {
    await db.insert(s.userRoles).values({ userId: student.id, roleId: await roleId("student") });
    await db.insert(s.studentProfiles).values({
      userId: student.id,
      fullName: "Ananya Rao Kulkarni",
      dateOfBirth: "2008-04-12",
      gender: "female",
      nationality: "Indian",
      category: "GEN",
      addressLine1: "12 MG Road",
      addressLine2: "Indiranagar",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      fatherName: "Ravi Kulkarni",
      motherName: "Meera Kulkarni",
      guardianName: "Ravi Kulkarni",
      guardianRelation: "Father",
      guardianPhone: "9876500000",
    });
    await db.insert(s.academicRecords).values([
      { userId: student.id, level: "class10", board: "CBSE", school: "Kendriya Vidyalaya", passingYear: 2024, percentage: 92.4 },
      {
        userId: student.id,
        level: "class12",
        board: "CBSE",
        school: "Kendriya Vidyalaya",
        stream: "science_pcm",
        passingYear: 2026,
        resultStatus: "passed",
        percentage: 88.2,
        subjects: [
          { subject: "Physics", marks_obtained: 88, max_marks: 100 },
          { subject: "Chemistry", marks_obtained: 91, max_marks: 100 },
          { subject: "Mathematics", marks_obtained: 92, max_marks: 100 },
          { subject: "English", marks_obtained: 85, max_marks: 100 },
          { subject: "Computer Science", marks_obtained: 95, max_marks: 100 },
        ],
      },
    ]);
    await db.insert(s.entranceExams).values({ userId: student.id, exam: "JEE_MAIN", year: 2026, rollNumber: "260310012345", percentile: 97.12 });
    await db.insert(s.consentRecords).values([
      { userId: student.id, kind: "terms", version: "2026-12", granted: true },
      { userId: student.id, kind: "privacy", version: "2026-12", granted: true },
    ]);
    console.log(`Demo student: student@onestop.test / ${pw}`);
  }

  const secret = process.env.SEED_ADMIN_TOTP_SECRET ?? authenticator.generateSecret(20);
  const [admin] = await db
    .insert(s.users)
    .values({ email: "admin@onestop.test", passwordHash: await hash(pw, opts), emailVerifiedAt: new Date(), mfaSecretEnc: encrypt(secret), mfaEnabledAt: new Date() })
    .onConflictDoNothing()
    .returning();
  if (admin) {
    await db.insert(s.userRoles).values({ userId: admin.id, roleId: await roleId("super_admin") });
    console.log(`Demo super admin: admin@onestop.test / ${pw}  TOTP secret: ${secret}`);
  }
}

await upsertRoles();
await upsertProducts();
// Demo content (fictional universities, demo accounts) is only seeded outside production unless asked for.
const demo = process.env.NODE_ENV !== "production" || process.env.SEED_DEMO_DATA === "true";
if (demo) {
  await seedUniversities();
  await seedUsers();
} else {
  console.log("Production: seeded roles and products only. Set SEED_DEMO_DATA=true to add demo content.");
}
await closeDb();
