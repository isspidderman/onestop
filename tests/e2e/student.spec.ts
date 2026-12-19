import { expect, test } from "@playwright/test";
import pg from "pg";

// Start each run from a fresh application: earlier drafts for the demo programme are withdrawn.
test.beforeAll(async () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://onestop:onestop@localhost:5432/onestop" });
  await c.connect();
  await c.query(`update applications a set status = 'withdrawn', withdrawn_at = now()
    from users u, universities un
    where u.id = a.user_id and un.id = a.university_id and u.email = 'student@onestop.test'
      and un.slug = 'aravalli-institute-of-technology-demo' and a.status in ('draft', 'incomplete')`);
  await c.end();
});

const STUDENT = { email: "student@onestop.test", password: "OneStop-demo-2027" };

test("landing page explains the model honestly and has no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("₹20").first()).toBeVisible();
  await page.goto("/universities");
  await expect(page.getByText("Aravalli Institute of Technology (Demo)").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("student signs in, starts an application, sees mapped answers and autosave", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(STUDENT.email);
  await page.getByLabel("Password").fill(STUDENT.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/universities/aravalli-institute-of-technology-demo");
  await page.getByRole("button", { name: /Add to basket/ }).first().click();
  await page.waitForURL(/\/dashboard\/applications\/[0-9a-f-]{36}$/);

  // The workspace opens on the first unfinished section; go to the first one.
  await page.getByRole("navigation", { name: "Form sections" }).getByRole("button", { name: /Applicant details/ }).click();
  // Mapped from the profile and labelled as such.
  const name = page.locator("#field-candidate_name input");
  await expect(name).toHaveValue(/[A-Z ]+/);
  await expect(page.locator("#field-candidate_name").getByText("Auto-filled from profile")).toBeVisible();

  // Editing a mapped answer is kept as a manual edit and autosaved.
  const original = await name.inputValue();
  await name.fill(original + " X");
  await expect(page.locator("#field-candidate_name").getByText("Edited by you")).toBeVisible();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("navigation", { name: "Form sections" }).getByRole("button", { name: /Applicant details/ }).click();
  await expect(page.locator("#field-candidate_name input")).toHaveValue(original + " X");
  await page.locator("#field-candidate_name input").fill(original);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
});

test("dashboard pages require sign-in", async ({ page }) => {
  await page.goto("/dashboard/documents");
  await expect(page).toHaveURL(/\/login/);
});

test("document preview opens in a new tab and keeps the vault open", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(STUDENT.email);
  await page.getByLabel("Password").fill(STUDENT.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
  await page.goto("/dashboard/documents");
  // 1x1 PNG
  const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6300010000000500010d0a2db40000000049454e44ae426082", "hex");
  await page.locator("#cat").selectOption("photograph");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
  // Upload starts as soon as a file is chosen.
  const preview = page.getByRole("button", { name: "Preview" }).first();
  await expect(preview).toBeVisible();
  const [tab] = await Promise.all([context.waitForEvent("page"), preview.click()]);
  await tab.waitForURL(/\/api\/documents\/.+\/file/);
  expect(page.url()).toMatch(/\/dashboard\/documents$/);
  await tab.close();
});
