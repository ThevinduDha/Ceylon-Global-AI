import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

export const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const root = path.dirname(frontend);
export const origin = "http://localhost:3000";
export const api = "http://127.0.0.1:8000";
export const provider = "http://127.0.0.1:54321";
export const project = "Ceylon-Password-Demo";
export const output = path.join(root, "backend/test-results/devb-live");
export const messages = JSON.parse(readFileSync(path.join(frontend, "src/i18n/messages/en.json"), "utf8"));

function environment(file) {
  return Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).filter(line => line.includes("=") && !line.trim().startsWith("#"))
    .map(line => { const at = line.indexOf("="); return [line.slice(0, at).trim(), line.slice(at + 1).trim().replace(/^["']|["']$/g, "")]; }));
}

export function guard() {
  assert.ok(process.argv.includes("--local-demo"), "Explicit --local-demo opt-in is required; synthetic records will be retained.");
  const env = environment(path.join(frontend, ".env.local"));
  assert.equal(env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH, "1");
  assert.equal(env.CEYLON_LOCAL_PASSWORD_SIGNUP, "true");
  assert.equal(env.NEXT_PUBLIC_LOCAL_SUPABASE_URL, provider);
  assert.equal(env.CEYLON_API_ORIGIN, api);
  const backendEnv = environment(path.join(root, "backend/.env"));
  assert.equal(backendEnv.CEYLON_LOCAL_AUTH, "true");
  assert.equal(backendEnv.CEYLON_LOCAL_SUPABASE_URL, provider);
  assert.equal(backendEnv.CEYLON_HOSTED_STAGING, "false");
  const docker = process.platform === "win32" ? path.join(process.env.LOCALAPPDATA, "Programs/DockerDesktop/resources/bin/docker.exe") : "docker";
  const inspect = JSON.parse(execFileSync(docker, ["inspect", "supabase_db_" + project], { encoding: "utf8" }))[0];
  assert.equal(inspect.Config.Labels["com.supabase.cli.project"], project);
  assert.equal(inspect.State.Running, true);
  const gateway = JSON.parse(execFileSync(docker, ["inspect", "supabase_kong_" + project], { encoding: "utf8" }))[0];
  assert.equal(gateway.State.Running, true);
  const bindings = gateway.NetworkSettings.Ports["8000/tcp"] ?? [];
  assert.ok(bindings.some(binding => binding.HostPort === "54321"));
  mkdirSync(output, { recursive: true });
  return { publishable: env.NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY, docker };
}

export function loadFixtures() {
  const file = path.join(output, "fixtures.private.json");
  const value = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { project, accounts: {}, products: {} };
  assert.equal(value.project, project);
  return value;
}

export function saveFixtures(value) {
  writeFileSync(path.join(output, "fixtures.private.json"), JSON.stringify(value, null, 2), { mode: 0o600 });
}

export function newAccount(label, role = "artisan") {
  return { label, role, email: `devb-${label}-${Date.now()}-${randomBytes(3).toString("hex")}@example.test`,
    password: randomBytes(18).toString("hex"), name: `Fictional Developer B ${label}`, business: `Fictional ${label} studio` };
}

export async function signup(page, account) {
  await page.goto(origin + "/register/" + account.role, { timeout: 120000 });
  await page.locator('[name="fullName"]').fill(account.name);
  await page.locator('[name="email"]').fill(account.email);
  await page.locator('[name="password"]').fill(account.password);
  await page.locator('[name="confirmPassword"]').fill(account.password);
  const pending = page.waitForResponse(response => response.url() === origin + "/auth/callback" && response.request().method() === "POST", { timeout: 120000 });
  await page.getByRole("button", { name: messages.Auth.createAccount, exact: true }).click();
  const response = await pending;
  let code = "unknown";
  if (response.status() !== 200) {
    try { code = (await response.json()).formError?.code ?? "unknown"; } catch { /* A navigation can release the body. */ }
  }
  assert.equal(response.status(), 200, `Synthetic registration must succeed (HTTP ${response.status()}, ${code}).`);
  await page.waitForURL(origin + (account.role === "artisan" ? "/onboarding" : "/buyer/dashboard"), { timeout: 120000 });
}

export async function login(page, account) {
  await page.goto(origin + "/login/" + account.role, { timeout: 120000 });
  await page.locator('[name="email"]').fill(account.email);
  await page.locator('[name="password"]').fill(account.password);
  const pending = page.waitForResponse(response => response.url() === origin + "/auth/callback" && response.request().method() === "POST", { timeout: 120000 });
  await page.getByRole("button", { name: messages.Auth.login.title, exact: true }).click();
  const response = await pending;
  assert.equal(response.status(), 200, `Synthetic password login must succeed (HTTP ${response.status()}).`);
  await page.waitForURL(url => !url.pathname.startsWith("/login"), { timeout: 120000 });
}

export async function token(account, publishable) {
  const response = await fetch(provider + "/auth/v1/token?grant_type=password", {
    method: "POST", headers: { apikey: publishable, "Content-Type": "application/json" },
    body: JSON.stringify({ email: account.email, password: account.password }), signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, 200, "Synthetic provider password login must succeed.");
  const data = await response.json();
  return { bearer: data.access_token, subject: data.user.id };
}

export async function provisionOperator(account, config) {
  assert.equal(account.role, "operator");
  const response = await fetch(provider + "/auth/v1/signup", {
    method: "POST", headers: { apikey: config.publishable, "Content-Type": "application/json" },
    body: JSON.stringify({ email: account.email, password: account.password, data: { full_name: account.name } }),
    signal: AbortSignal.timeout(15000),
  });
  assert.ok(response.status === 200 || response.status === 201, "Synthetic provider account creation must succeed.");
  const data = await response.json();
  const subject = data.user?.id ?? data.id;
  assert.match(subject, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  if (data.access_token) {
    await fetch(provider + "/auth/v1/logout?scope=local", { method: "POST",
      headers: { apikey: config.publishable, Authorization: "Bearer " + data.access_token }, signal: AbortSignal.timeout(10000) });
  }
  // Trusted provisioning is only a local fixture operation, never public Operator enrollment.
  const sql = `BEGIN; SET LOCAL ROLE cgai_actor_maintenance; SELECT app_access.assign_reviewed_actor('${subject}','operator','trusted_provision'); COMMIT;`;
  const result = execFileSync(config.docker, ["exec", "-i", "supabase_db_" + project, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres"], { input: sql, encoding: "utf8" });
  assert.ok(result.split(/\r?\n/).includes("t"), "Synthetic Operator must be provisioned through the existing trusted maintenance function.");
}

export async function backend(bearer, route, options = {}) {
  return fetch(api + route, { ...options, headers: { Authorization: "Bearer " + bearer,
    "Content-Type": "application/json", ...options.headers }, signal: AbortSignal.timeout(15000) });
}

export async function fits(page) {
  // Let ResizeObserver-backed charts commit the requested viewport before measuring.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const sizes = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
  assert.ok(sizes.content <= sizes.viewport + 1, `Page must not overflow horizontally (${sizes.content}px content, ${sizes.viewport}px viewport).`);
}

export function report(name, checks) {
  writeFileSync(path.join(output, name + ".json"), JSON.stringify({ project, date: new Date().toISOString(), checks,
    synthetic_records_retained: true, credentials_logged: false }, null, 2) + "\n");
}
