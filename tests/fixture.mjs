import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const activeId = "deadbeef-0123-4567-89ab-abcdef012345";
export const archivedId = "deadbeef-1123-4567-89ab-abcdef012345";
const reviewId = "deadbeef-2123-4567-89ab-abcdef012345";
export const fixtureDay = "2026-12-03";
const time = "2026-12-03T08:00:00Z";
const record = (type, payload, timestamp = time) => JSON.stringify({ type, payload, timestamp }) + "\n";
export const event = (type, payload, timestamp) => record("event_msg", { type, ...payload }, timestamp);

export function count(total, timestamp, cached) {
  const usage = { total_tokens: total, input_tokens: total - 5, output_tokens: 5, cached_input_tokens: cached };
  return event("token_count", { info: { total_token_usage: usage } }, timestamp);
}

export async function fixture(root) {
  const sessionDir = join(root, "sessions");
  const archiveDir = join(root, "archived_sessions");
  const file = join(sessionDir, "rollout-active.jsonl");
  await mkdir(sessionDir, { recursive: true });
  await mkdir(archiveDir, { recursive: true });
  await writeFile(file,
    record("session_meta", { id: activeId })
    + event("task_started", { turn_id: "one" })
    + record("turn_context", { turn_id: "one", model: "gpt-6.2-sol" })
    + count(100, "2026-12-02T15:59:00Z", 20)
    + count(100, "2026-12-02T16:00:00Z", 20)
    + count(175, "2026-12-02T16:01:00Z", 60)
    + event("task_complete", { turn_id: "one" })
    + event("task_started", { turn_id: "two" })
    + record("turn_context", { turn_id: "two", model: "gpt-6.2-astra" })
    + count(230, time));
  await copyFile(file, join(archiveDir, "rollout-copy.jsonl"));
  await writeFile(join(sessionDir, "rollout-review.jsonl"),
    record("session_meta", { id: reviewId, thread_source: "guardian_review" }) + count(20, time, 0));
  await writeFile(join(root, "session_index.jsonl"), JSON.stringify({ id: activeId, thread_name: "迭代插件" }) + "\n");
  const database = new DatabaseSync(join(root, "state_5.sqlite"));
  try {
    database.exec("CREATE TABLE threads(id TEXT PRIMARY KEY, title TEXT, archived INTEGER, tokens_used INTEGER, updated_at INTEGER, source TEXT)");
    const insert = database.prepare("INSERT INTO threads VALUES (?, ?, ?, ?, ?, 'user')");
    insert.run(archivedId, "往期审阅", 1, 500, 1796200000);
    insert.run(activeId, "索引中的旧名", 0, 200, 1796290000);
  } finally {
    database.close();
  }
  return { file };
}
