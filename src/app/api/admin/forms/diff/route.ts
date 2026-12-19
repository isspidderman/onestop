import { inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { formVersions } from "@/lib/db/schema";
import { diffDefinitions, type FormDefinition } from "@/lib/form-engine";
import { HttpError, requireAdmin, route } from "@/lib/http";

export const GET = route(async (req) => {
  await requireAdmin("forms.edit");
  const u = new URL(req.url);
  const a = u.searchParams.get("a");
  const b = u.searchParams.get("b");
  if (!a || !b || !/^[0-9a-f-]{36}$/.test(a) || !/^[0-9a-f-]{36}$/.test(b)) throw new HttpError(400, "Pass two version ids");
  const rows = await db.select().from(formVersions).where(inArray(formVersions.id, [a, b]));
  const va = rows.find((r) => r.id === a);
  const vb = rows.find((r) => r.id === b);
  if (!va || !vb || va.formId !== vb.formId) throw new HttpError(400, "Versions must belong to the same form");
  return NextResponse.json({ from: va.version, to: vb.version, diff: diffDefinitions(va.definition as FormDefinition, vb.definition as FormDefinition) });
});
