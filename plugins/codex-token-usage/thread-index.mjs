import { execFile } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const sqliteCli = promisify(execFile);
const sqliteModule = process.getBuiltinModule?.("node:sqlite");
const empty = { stamp: "", rows: new Map() };

async function fileStamp(path) {
  const info = await stat(path).catch(() => null);
  return info ? `${info.ino}:${info.size}:${info.mtimeMs}` : "";
}

async function queryWithCli(path, sql) {
  const { stdout } = await sqliteCli("/usr/bin/sqlite3", ["-readonly", "-json", path, sql], {
    timeout: 2000, maxBuffer: 24 * 1024 * 1024,
  });
  return JSON.parse(stdout || "[]");
}

async function readThreads(query) {
  const columns = new Set((await query("PRAGMA table_info(threads)")).map(col => col.name));
  const titles = ["name", "title"].filter(key => columns.has(key));
  const title = titles.length === 2 ? "COALESCE(NULLIF(name, ''), title)" : titles[0] ?? "NULL";
  const fields = ["archived", "updated_at", "updated_at_ms", "source", "thread_source", "tokens_used"]
    .map(key => columns.has(key) ? key : `NULL AS ${key}`);
  return query(`SELECT id, ${title} AS title, ${fields.join(", ")} FROM threads`);
}

async function queryThreads(path) {
  if (!sqliteModule) return readThreads(sql => queryWithCli(path, sql));
  const database = new sqliteModule.DatabaseSync(path, { readOnly: true, timeout: 2000 });
  try {
    return await readThreads(sql => database.prepare(sql).all());
  } finally {
    database.close();
  }
}

export async function threadIndex(root, previous = empty) {
  const names = await readdir(root, { withFileTypes: true }).catch(() => []);
  const file = names.filter(item => item.isFile() && /^state_\d+\.sqlite$/.test(item.name))
    .sort((a, b) => Number(b.name.slice(6, -7)) - Number(a.name.slice(6, -7)))[0]?.name;
  if (!file) return empty;
  const path = join(root, file);
  const stamp = [path, ...await Promise.all([fileStamp(path), fileStamp(path + "-wal")])].join(":");
  if (stamp === previous.stamp) return previous;
  try {
    const rows = await queryThreads(path);
    return { stamp, rows: new Map(rows.map(row => [String(row.id).toLowerCase(), row])) };
  } catch {
    return previous;
  }
}
