import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");

test("T01_Next_login_uses_exact_401_message_and_has_no_demo_login", async () => {
  const [route, nextLogin, viteLogin] = await Promise.all([
    read("app/api/auth/login/route.ts"),
    read("app/login/page.tsx"),
    read("frontend/src/pages/LoginPage.tsx"),
  ]);
  const forbiddenDemoText = [
    ["Pilot Demo", "Accounts"].join(" "),
    ["Pilot", "2026"].join("@"),
    ["admin", "123"].join(""),
  ];
  assert.equal((route.match(/Email or password wrong/g) ?? []).length, 2);
  for (const phrase of forbiddenDemoText) {
    assert.equal(nextLogin.includes(phrase), false);
    assert.equal(viteLogin.includes(phrase), false);
  }
  assert.match(viteLogin, /authError instanceof ApiError && authError\.status === 401/);
  assert.match(viteLogin, /"Email or password wrong"/);
});

test("keyboard and mobile layout safeguards are present", async () => {
  const [nextStyles, viteStyles, nextStudent, viteStudent, nextAdmin, viteAdmin] =
    await Promise.all([
      read("app/globals.css"),
      read("frontend/src/styles.css"),
      read("app/student/page.tsx"),
      read("frontend/src/pages/StudentDashboard.tsx"),
      read("app/admin/page.tsx"),
      read("frontend/src/pages/AdminPage.tsx"),
    ]);
  assert.match(nextStyles, /:focus-visible\s*\{\s*outline:/);
  assert.match(viteStyles, /:focus-visible\s*\{\s*outline:/);
  for (const source of [nextStudent, viteStudent, nextAdmin, viteAdmin]) {
    assert.match(source, /event\.key === "Escape"/);
    assert.match(source, /event\.key !== "Tab"/);
  }
  assert.match(nextAdmin, /overflow-x-auto/);
  assert.match(viteAdmin, /overflow-x-auto/);
});

test("metadata has no empty descriptions and legacy typo is absent", async () => {
  const [layout, viteHtml] = await Promise.all([
    read("app/layout.tsx"),
    read("frontend/index.html"),
  ]);
  assert.doesNotMatch(layout, /content=["']\s*["']/);
  assert.doesNotMatch(viteHtml, /content=["']\s*["']/);
  assert.doesNotMatch(`${layout}\n${viteHtml}`, new RegExp("for" + "your", "i"));
});

test("T07_Next_feedback_endpoint_validates_and_persists_feedback", async () => {
  const [route, schema, page] = await Promise.all([
    read("app/api/feedback/route.ts"),
    read("lib/validators.ts"),
    read("app/student/feedback/page.tsx"),
  ]);
  assert.match(route, /feedbackSchema\.safeParse/);
  assert.match(route, /prisma\.feedback\.create/);
  assert.match(route, /requireRole\(\[Role\.STUDENT\]\)/);
  assert.match(schema, /rating:\s*z\.number\(\)\.int\(\)\.min\(1\)\.max\(5\)/);
  assert.match(page, /Submit feedback/);
});

test("T08_Next_admin_route_checks_role_on_the_server", async () => {
  const layout = await read("app/admin/layout.tsx");
  assert.match(layout, /await getCurrentUser\(\)/);
  assert.match(layout, /user\.role !== Role\.ADMIN/);
  assert.match(layout, /redirect\("\/login"\)/);
});

test("all student role checks stay in server layouts", async () => {
  const layouts = await Promise.all(
    ["student", "operator", "reviewer"].map((role) =>
      read(`app/${role}/layout.tsx`),
    ),
  );
  assert.match(layouts[0], /user\.role !== Role\.STUDENT/);
  assert.match(layouts[1], /user\.role !== Role\.OPERATOR/);
  assert.match(layouts[2], /user\.role !== Role\.REVIEWER/);
  for (const layout of layouts) {
    assert.match(layout, /await getCurrentUser\(\)/);
    assert.match(layout, /redirect\("\/login"\)/);
  }
});
