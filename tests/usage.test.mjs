import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout } from "node:timers/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Appearance, fields } from "../plugins/codex-token-usage/appearance.mjs";
import { Dashboard } from "../plugins/codex-token-usage/dashboard.mjs";
import { languages, messages } from "../plugins/codex-token-usage/locales.mjs";
import { UsageStore } from "../plugins/codex-token-usage/usage.mjs";
import { createPreview } from "../preview.mjs";
import { activeId, archivedId, count, event, fixture, fixtureDay } from "./fixture.mjs";

const now = Date.parse("2026-12-03T12:00:00+08:00");
const day = { now, timeZone: "Asia/Shanghai" };

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "token-usage 测试-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, ...await fixture(root) };
}

test("historical groups, deduplication, daily boundary, sorting, and SQLite-only archives", async t => {
  const { root } = await setup(t);
  const store = new UsageStore(root);
  await store.refresh();
  const view = store.overview(day);
  assert.equal(view.date, fixtureDay);
  assert.equal(view.today.total, 150);
  assert.deepEqual(view.groups, { active: { count: 1, total: 230 }, archived: { count: 1, total: 500 } });
  assert.equal(view.threadCount, 2);
  assert.equal(view.shares.reduce((sum, row) => sum + row.total, 0), 730);
  assert.equal(store.overview({ ...day, order: "usage" }).threads[0].id, archivedId);
  assert.deepEqual(store.overview({ ...day, group: "archived" }).threads.map(row => row.id), [archivedId]);
  assert.equal(store.overview({ ...day, query: "astra" }).threads[0].title, "迭代插件");
  const fallback = store.conversation(archivedId);
  assert.equal(fallback.usage.total, 500);
  assert.equal(fallback.usage.cached, null);
  assert.equal(fallback.indexed, true);
  assert.equal(fallback.turnCount, 0);
});

test("partial appends, running turns, both model labels and unknown metrics", async t => {
  const { root, file } = await setup(t);
  const store = new UsageStore(root);
  await store.refresh();
  assert.equal(store.conversation(activeId).turns[0].status, "running");
  assert.equal(store.conversation(activeId).turns[0].usage.cached, null);
  assert.deepEqual(store.conversation(activeId).usage.models.map(({ model, total }) => [model, total]),
    [["gpt-6.2-sol", 175], ["gpt-6.2-astra", 55]]);
  const data = count(300, "2026-12-03T08:01:00Z", 90);
  await appendFile(file, data.slice(0, -10));
  await setTimeout(810);
  await store.refresh();
  assert.equal(store.conversation(activeId).usage.total, 230);
  await appendFile(file, data.slice(-10) + event("task_completed", { turn_id: "two" }));
  await setTimeout(810);
  await store.refresh();
  assert.equal(store.conversation(activeId).turns[0].usage.total, 125);
  assert.equal(store.conversation(activeId).turns[0].status, "complete");
  assert.equal(store.conversation(activeId).usage.reasoning, null);
});

test("trend windows, model filters and day-to-turn totals share the same log events", async t => {
  const { root } = await setup(t);
  const store = new UsageStore(root);
  await store.refresh();
  const all = store.trends({ ...day, threadId: activeId });
  assert.equal(all.days.length, 7);
  assert.equal(all.days[0].date, "2026-11-27");
  assert.equal(all.days.at(-2).total, 100);
  assert.deepEqual(all.peak, { date: fixtureDay, total: 150 });
  assert.equal(all.usage.total, store.overview(day).today.total);
  assert.equal(all.total, 250);
  assert.equal(all.threads[0].id, activeId);
  assert.equal(all.threads[1].auxiliary, true);
  assert.equal(all.threads.some(row => row.id === archivedId), false);
  assert.deepEqual(all.selectedThread.turns.map(turn => [turn.id, turn.usage.total]), [["one", 75], ["two", 55]]);
  const model = store.trends({ ...day, range: 30, model: "gpt-6.2-sol", date: "2026-12-02", threadId: activeId });
  assert.equal(model.days.length, 30);
  assert.equal(model.days[0].date, "2026-11-04");
  assert.equal(model.total, 175);
  assert.equal(model.usage.total, 100);
  assert.equal(model.threads.length, 1);
  assert.deepEqual(model.selectedThread.turns.map(turn => [turn.id, turn.usage.total]), [["one", 100]]);
  const background = store.trends({ ...day, threadId: all.threads[1].id });
  assert.equal(background.selectedThread.turns[0].id, null);
  assert.equal(background.selectedThread.turns[0].usage.total, 20);
  const empty = store.trends({ ...day, model: "missing-model", date: "2026-10-01" });
  assert.equal(empty.date, fixtureDay);
  assert.equal(empty.peak, null);
  assert.equal(empty.threadCount, 0);
});

test("trend days stay continuous across DST, even with repeated local hours", async t => {
  const { root } = await setup(t);
  const id = "deadbeef-3123-4567-89ab-abcdef012345";
  const header = JSON.stringify({ type: "session_meta", payload: { id }, timestamp: "2026-11-01T05:00:00Z" }) + "\n";
  await writeFile(join(root, "sessions", "rollout-clock.jsonl"),
    header + event("turn_started", { turn_id: "dst" }, "2026-11-01T05:00:00Z")
    + count(10, "2026-11-01T05:30:00Z") + count(20, "2026-11-01T06:30:00Z")
    + count(30, "2026-11-02T04:59:00Z") + count(40, "2026-11-02T05:00:00Z"));
  const store = new UsageStore(root);
  await store.refresh();
  const trend = store.trends({
    now: Date.parse("2026-11-02T10:00:00Z"), date: "2026-11-01", timeZone: "America/New_York", threadId: id,
  });
  assert.equal(trend.days[0].date, "2026-10-27");
  assert.deepEqual(trend.days.slice(-2), [{ date: "2026-11-01", total: 30 }, { date: "2026-11-02", total: 10 }]);
  assert.equal(trend.selectedThread.turns[0].usage.total, 30);
});

test("all locales and colors, durable preferences, and switching preserves custom colors", async t => {
  const { root } = await setup(t);
  const path = join(root, "appearance.jsonl");
  const appearance = new Appearance(path);
  const otherProcess = new Appearance(path);
  assert.equal(Object.keys(languages).length, 7);
  assert.equal(fields.length, 29);
  for (const locale of Object.keys(languages)) assert.deepEqual(Object.keys(messages[locale]), Object.keys(messages.en));
  await Promise.all([
    appearance.update({ locale: "ja" }),
    otherProcess.update({ preset: "custom", base: "dusk", colors: { heroStart: "#234567", foreign: "#123456" } }),
  ]);
  await appearance.update({ preset: "ocean" });
  await Promise.all([
    appearance.update({ colorChanges: { primary: "#123456" } }),
    otherProcess.update({ colorChanges: { share1: "#098765" } }),
  ]);
  const state = await otherProcess.read();
  assert.equal(state.locale, "ja");
  assert.equal(state.preset, "ocean");
  assert.deepEqual(state.colors, { heroStart: "#234567", primary: "#123456", share1: "#098765" });
  await appearance.update({ colors: {}, colorChanges: { card: "#112233" } });
  assert.deepEqual((await otherProcess.read()).colors, { card: "#112233" });
});

test("MCP entrypoints, settings and explicit binding override host context", async t => {
  const { root } = await setup(t);
  const plugin = fileURLToPath(new URL("../plugins/codex-token-usage", import.meta.url));
  const call = (name, args = {}, meta) => ({ method: "tools/call", params: { name, arguments: args, _meta: meta } });
  const requests = [
    { method: "initialize", params: { protocolVersion: "2025-11-25" } },
    { method: "server/discover", params: null },
    { method: "tools/list", params: null },
    call("settings_read"), call("settings_update", { set: { language: "English", frosted: true } }),
    { method: "resources/read", params: { uri: "ui://token-usage/appearance" } },
    call("read_usage", { scope: "conversation", threadId: "codex://threads/" + archivedId }, { threadId: activeId }),
    call("read_usage", { scope: "conversation", threadId: "invalid" }, { threadId: activeId }),
    call("read_usage", { scope: "trends", range: 30, timeZone: "Asia/Shanghai" }),
    { method: "resources/read", params: { uri: "ui://token-usage/trends" } },
    call("save_colors", { preset: "custom", base: "dusk", colorChanges: { card: "#334455" } }),
    call("read_usage", { scope: "overview" }),
  ];
  const input = requests.map((request, id) => JSON.stringify({ jsonrpc: "2.0", id, ...request }) + "\n").join("");
  const [command, script] = process.platform === "win32" ? [process.execPath, "server.mjs"] : ["sh", "start.sh"];
  const replies = execFileSync(command, [script], { cwd: plugin, encoding: "utf8", input,
    env: { ...process.env, TOKEN_USAGE_CODEX_DIR: root, TOKEN_USAGE_SETTINGS_DIR: root } })
    .trim().split("\n").map(line => JSON.parse(line).result);
  assert.equal(replies[0].capabilities.experimental["openai/settings"].readTool, "settings_read");
  assert.equal(replies[1].capabilities.extensions["openai/settings"].updateTool, "settings_update");
  assert.equal(replies[2].tools.find(tool => tool.name === "overview").icons.length, 2);
  assert.deepEqual(replies[3].structuredContent.layout[0].items.at(-1), { kind: "tool", tool: "appearance" });
  assert.equal(replies[4].structuredContent.values.language, "English");
  assert.match(replies[5].contents[0].text, /"scope":"appearance"/);
  assert.match(replies[5].contents[0].text, /"locale":"en"/);
  assert.equal(replies[6]._meta.usage.chat.id, archivedId);
  assert.equal(replies[7]._meta.usage.invalid, true);
  assert.equal(replies[8]._meta.usage.days.length, 30);
  assert.match(replies[9].contents[0].text, /"scope":"trends"/);
  assert.match(replies[9].contents[0].text, /id="show-appearance"/);
  assert.equal(replies[10]._meta.usage.settings.colors.card, "#334455");
  assert.equal(replies[11]._meta.usage.settings.base, "dusk");
  assert.equal(replies[11]._meta.usage.settings.locale, "en");
  assert.equal(replies[11]._meta.usage.settings.frosted, true);
  assert.equal(replies[11]._meta.usage.settings.colors.card, "#334455");
});

test("read-only preview serves the same pages and data only over loopback", async t => {
  const { root } = await setup(t);
  const dashboard = new Dashboard({ root, appearance: new Appearance(join(root, "prefs.jsonl")) });
  const server = createPreview(dashboard).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  assert.equal(server.address().address, "127.0.0.1");
  const origin = "http://127.0.0.1:" + server.address().port;
  const page = await fetch(origin + "/overview");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /"preview":true/);
  assert.equal((await fetch(origin + "/usage?scope=overview")).status, 404);
  const stats = await fetch(origin + "/usage?scope=overview", { headers: { "X-Token-Usage-Preview": "local" } });
  assert.equal((await stats.json()).groups.archived.total, 500);
  const chart = await fetch(origin + "/trends");
  assert.match(await chart.text(), /"scope":"trends"/);
  const trend = await fetch(origin + "/usage?scope=trends&range=30", { headers: { "X-Token-Usage-Preview": "local" } });
  assert.equal((await trend.json()).days.length, 30);
  assert.equal((await fetch(origin + "/appearance", { method: "POST" })).status, 403);
});

test("mobile mode requires the configured Serve identity and reports the host time zone", async t => {
  const { root } = await setup(t);
  const dashboard = new Dashboard({ root, appearance: new Appearance(join(root, "prefs.jsonl")) });
  assert.throws(() => createPreview(dashboard, { mobileUser: "" }), /Tailscale login/);
  const server = createPreview(dashboard, { mobileUser: "owner@example.com" }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const usage = "/usage?scope=overview&timeZone=Pacific%2FTongatapu";
  assert.equal((await fetch(origin + "/overview")).status, 403);
  const headers = { "X-Token-Usage-Preview": "local", "Tailscale-User-Login": "other@example.com" };
  assert.equal((await fetch(origin + usage, { headers })).status, 403);
  headers["Tailscale-User-Login"] = "owner@example.com";
  const page = await fetch(origin + "/trends", { headers });
  assert.match(await page.text(), /"scope":"trends"/);
  assert.equal(page.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(origin + "/appearance", { method: "POST", headers })).status, 403);
  const stats = await fetch(origin + usage, { headers }).then(response => response.json());
  assert.equal(stats.groups.archived.total, 500);
  assert.equal(stats.timeZone, Intl.DateTimeFormat().resolvedOptions().timeZone);
});
