import { eq } from "drizzle-orm";
import { ProfileEditor } from "@/components/profile/ProfileEditor";
import { PageHeader } from "@/components/ui";
import { studentPage } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { academicRecords, achievements, entranceExams, studentProfiles } from "@/lib/db/schema";

export const metadata = { title: "My profile" };

export default async function ProfilePage() {
  const s = await studentPage();
  const [p] = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, s.user.id));
  const acad = await db.select().from(academicRecords).where(eq(academicRecords.userId, s.user.id));
  const exams = await db.select().from(entranceExams).where(eq(entranceExams.userId, s.user.id));
  const ach = await db.select().from(achievements).where(eq(achievements.userId, s.user.id));
  const strip = <T extends object>(o: T | undefined) => (o ? JSON.parse(JSON.stringify(o)) : null);
  return (
    <>
      <PageHeader title="My profile" description="Enter common information once. It auto-fills matching questions in every university form. Finalised applications keep their own snapshot and are never changed by edits here." />
      <ProfileEditor
        email={s.user.email}
        phone={s.user.phone}
        phoneVerified={s.user.phoneVerified}
        profile={strip(p)}
        class10={strip(acad.find((a) => a.level === "class10"))}
        class12={strip(acad.find((a) => a.level === "class12"))}
        exams={strip(exams)}
        achievements={strip(ach)}
      />
    </>
  );
}
