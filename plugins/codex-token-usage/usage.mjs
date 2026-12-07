import { createReadStream } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { threadIndex } from "./thread-index.mjs";

const usageKeys = ["total", "input", "cached", "output", "reasoning"];
const dayMs = 24 * 60 * 60 * 1000;
const trendPageSize = 12;
const countedEvents = /"(?:session_meta|turn_context|token_count|task_started|task_complete|task_completed|turn_started|turn_complete|turn_completed|turn_aborted|model_reroute)"/;
const blankUsage = () => ({ total: 0, input: 0, cached: 0, output: 0, reasoning: 0 });
const unknownUsage = total => ({ total, input: null, cached: null, output: null, reasoning: null, models: [] });
const token = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function isThreadId(id) {
  return typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
}

function usageOf(raw) {
  if (!raw) return null;
  const input = token(raw.input_tokens);
  const output = token(raw.output_tokens);
  const total = token(raw.total_tokens) ?? (input === null || output === null ? null : input + output);
  if (total === null) return null;
  return {
    total,
    input,
    cached: token(raw.cached_input_tokens),
    output,
    reasoning: token(raw.reasoning_output_tokens),
  };
}

function sumInto(target, usage) {
  for (const key of usageKeys) {
    target[key] = target[key] === null || usage[key] === null ? null : target[key] + usage[key];
  }
}

function byModel(events) {
  const all = blankUsage();
  const models = new Map();
  for (const event of events) {
    const usage = models.get(event.model) ?? blankUsage();
    sumInto(usage, event.usage);
    sumInto(all, event.usage);
    models.set(event.model, usage);
  }
  return {
    ...all,
    models: [...models].map(([model, usage]) => ({ model, ...usage }))
      .sort((a, b) => b.total - a.total || a.model.localeCompare(b.model)),
  };
}

function decode(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function auxiliary(source, threadSource) {
  const value = typeof source === "string" ? decode(source) : source;
  return Boolean(value?.subagent) || source === "subagent" ||
    ["subagent", "guardian_review"].includes(threadSource);
}

function timestamp(entry) {
  const iso = Date.parse(entry.timestamp);
  if (Number.isFinite(iso)) return iso;
  const time = entry.payload?.started_at ?? entry.payload?.completed_at;
  if (!Number.isFinite(time)) return 0;
  return time < 1e12 ? time * 1000 : time;
}

function newLog(file) {
  return {
    file,
    offset: 0,
    id: null,
    identity: null,
    updatedAt: 0,
    auxiliary: false,
    total: null,
    activeTurn: null,
    turns: new Map(),
    events: [],
  };
}

function turnFor(log, id, time) {
  if (!log.turns.has(id)) {
    log.turns.set(id, { id, startedAt: time, status: "running", model: "", events: [] });
  }
  return log.turns.get(id);
}

function recordTokenEvent(log, info, time) {
  const total = usageOf(info?.total_token_usage);
  const last = usageOf(info?.last_token_usage);
  const previous = log.total;
  if (total) log.total = total;
  if (total && previous && total.total === previous.total) return;

  let usage = total ?? last;
  if (total && previous && total.total > previous.total) {
    const sameRequest = total.total - previous.total === last?.total;
    usage = Object.fromEntries(usageKeys.map(key => {
      const delta = total[key] === null || previous[key] === null
        ? null : Math.max(0, total[key] - previous[key]);
      return [key, delta ?? (sameRequest ? last[key] : null)];
    }));
  }
  if (!usage?.total) return;

  const turn = log.turns.get(log.activeTurn);
  const model = turn?.model || "未知模型";
  const event = { time, model, usage, turnId: turn?.id ?? null };
  log.events.push(event);
  if (turn) turn.events.push(event);
}

function acceptLine(log, line) {
  if (!countedEvents.test(line)) return;
  const entry = decode(line);
  if (!entry?.payload) return;
  const payload = entry.payload;
  const time = timestamp(entry);
  if (entry.type === "session_meta") {
    if (isThreadId(payload.id)) log.id = payload.id.toLowerCase();
    log.auxiliary = auxiliary(payload.source, payload.thread_source);
    log.updatedAt = Math.max(log.updatedAt, time);
    return;
  }
  if (entry.type === "turn_context") {
    const id = payload.turn_id || log.activeTurn;
    if (id) turnFor(log, id, time).model = typeof payload.model === "string" ? payload.model : "";
    log.activeTurn ||= id;
    return;
  }
  if (entry.type !== "event_msg") return;
  switch (payload.type) {
    case "task_started":
    case "turn_started": {
      const id = payload.turn_id || `turn-${time}`;
      const previous = log.turns.get(log.activeTurn);
      if (previous && previous.id !== id && previous.status === "running") previous.status = "ended";
      log.activeTurn = id;
      turnFor(log, id, time);
      break;
    }
    case "task_complete":
    case "task_completed":
    case "turn_complete":
    case "turn_completed":
    case "turn_aborted": {
      const id = payload.turn_id || log.activeTurn;
      if (id) turnFor(log, id, time).status = payload.type === "turn_aborted" ? "ended" : "complete";
      if (id === log.activeTurn) log.activeTurn = null;
      log.updatedAt = Math.max(log.updatedAt, time);
      break;
    }
    case "model_reroute": {
      const turn = log.turns.get(payload.turn_id || log.activeTurn);
      if (turn && typeof payload.to_model === "string") turn.model = payload.to_model;
      break;
    }
    case "token_count":
      recordTokenEvent(log, payload.info, time);
      log.updatedAt = Math.max(log.updatedAt, time);
      break;
  }
}

async function readBytes(log, size) {
  // A live append may end in the middle of a UTF-8 character or JSON record.
  // Only commit complete lines so the next read can resume at a byte boundary.
  if (size <= log.offset) return;
  let tail = Buffer.alloc(0);
  for await (const chunk of createReadStream(log.file, { start: log.offset, end: size - 1 })) {
    const buffer = tail.length ? Buffer.concat([tail, chunk]) : chunk;
    let start = 0;
    for (let newline = buffer.indexOf(10); newline !== -1; newline = buffer.indexOf(10, start)) {
      acceptLine(log, buffer.toString("utf8", start, newline));
      start = newline + 1;
    }
    log.offset += start;
    tail = buffer.subarray(start);
  }
}

async function rolloutFiles(root) {
  try {
    const entries = await readdir(root, { withFileTypes: true, recursive: true });
    return entries.filter(entry => entry.isFile() && /^rollout-.*\.jsonl$/.test(entry.name))
      .map(entry => join(entry.parentPath ?? entry.path, entry.name));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function localDate(now, timeZone) {
  const options = { year: "numeric", month: "2-digit", day: "2-digit" };
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", { ...options, timeZone });
  } catch {
    formatter = new Intl.DateTimeFormat("en-CA", options);
  }
  return { formatter, date: formatter.format(now) };
}

function dayTurns(log, events) {
  const groups = new Map();
  for (const event of events) {
    if (!groups.has(event.turnId)) groups.set(event.turnId, []);
    groups.get(event.turnId).push(event);
  }
  const turns = [];
  for (const [id, entries] of groups) {
    const turn = log.turns.get(id);
    turns.push({
      id,
      startedAt: turn?.startedAt || entries[0].time,
      status: turn?.status || "",
      usage: byModel(entries),
    });
  }
  return turns.sort((a, b) => b.usage.total - a.usage.total || a.startedAt - b.startedAt);
}

export class UsageStore {
  #logs = new Map();
  #sessions = new Map();
  #titles = new Map();
  #indexVersion = "";
  #database;
  #scanning = null;
  #lastScan = 0;

  constructor(root = process.env.TOKEN_USAGE_CODEX_DIR || process.env.CODEX_HOME || join(homedir(), ".codex")) {
    this.root = root;
  }

  async refresh() {
    if (this.#scanning) return this.#scanning;
    if (Date.now() - this.#lastScan < 800) return;
    this.#scanning = this.#refresh().finally(() => { this.#scanning = null; });
    return this.#scanning;
  }

  async #refresh() {
    const [active, archived, database] = await Promise.all([
      rolloutFiles(join(this.root, "sessions")),
      rolloutFiles(join(this.root, "archived_sessions")),
      threadIndex(this.root, this.#database),
      this.#readTitleIndex(),
    ]);
    this.#database = database;
    const files = [...active, ...archived];
    const archivedFiles = new Set(archived);
    for (let start = 0; start < files.length; start += 4) {
      await Promise.all(files.slice(start, start + 4).map(file => this.#readLog(file)));
    }
    const sessions = new Map();
    const found = new Set(files);
    for (const [file, log] of this.#logs) {
      if (!found.has(file)) {
        this.#logs.delete(file);
        continue;
      }
      if (!log.id) continue;
      log.archived = archivedFiles.has(file);
      const same = sessions.get(log.id);
      if (!same || log.offset > same.offset) sessions.set(log.id, log);
    }
    this.#sessions = sessions;
    this.#lastScan = Date.now();
  }

  async #readLog(file) {
    try {
      const info = await stat(file);
      const identity = `${info.dev}:${info.ino}`;
      let log = this.#logs.get(file);
      if (!log || log.identity !== identity || info.size < log.offset) {
        log = newLog(file);
        log.identity = identity;
        this.#logs.set(file, log);
      }
      if (log.scannedSize === info.size && log.scannedTime === info.mtimeMs) return;
      await readBytes(log, info.size);
      log.scannedSize = info.size;
      log.scannedTime = info.mtimeMs;
    } catch (error) {
      if (!["ENOENT", "EACCES", "EPERM"].includes(error.code)) throw error;
      this.#logs.delete(file);
    }
  }

  async #readTitleIndex() {
    const file = join(this.root, "session_index.jsonl");
    try {
      const info = await stat(file);
      const version = `${info.ino}:${info.size}:${info.mtimeMs}`;
      if (version === this.#indexVersion) return;
      const contents = await readFile(file, "utf8");
      const titles = new Map();
      for (const line of contents.split("\n")) {
        const entry = decode(line);
        if (isThreadId(entry?.id) && typeof entry.thread_name === "string" && entry.thread_name.trim()) {
          titles.set(entry.id.toLowerCase(), entry.thread_name.trim().slice(0, 160));
        }
      }
      this.#titles = titles;
      this.#indexVersion = version;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      this.#titles = new Map();
      this.#indexVersion = "";
    }
  }

  #threadInfo(id, log) {
    const index = this.#database?.rows.get(id);
    const indexTime = token(index?.updated_at_ms) || (token(index?.updated_at) || 0) * 1000;
    const title = this.#titles.get(id) || (typeof index?.title === "string" ? index.title.trim().slice(0, 160) : "");
    return {
      id, title,
      updatedAt: Math.max(log?.updatedAt || 0, indexTime),
      archived: index?.archived == null ? Boolean(log?.archived) : Boolean(index.archived),
      auxiliary: Boolean(log?.auxiliary || auxiliary(index?.source, index?.thread_source)),
    };
  }

  #thread(id, log) {
    const index = this.#database?.rows.get(id);
    if (!log && !index) return null;
    const logged = Boolean(log?.events.length);
    const indexed = token(index?.tokens_used);
    return {
      ...this.#threadInfo(id, log),
      usage: logged ? byModel(log.events) : unknownUsage(indexed > 0 ? indexed : null),
      indexed: !logged && indexed > 0,
    };
  }

  conversation(id, historyOffset = 0) {
    id = id.toLowerCase();
    const log = this.#sessions.get(id);
    const details = this.#thread(id, log);
    if (!details) return null;
    if (!log) return { ...details, turnCount: 0, turns: [] };
    const eligible = [...log.turns.values()].reverse()
      .filter(turn => turn.events.length || turn.id === log.activeTurn);
    return {
      ...details,
      turnCount: eligible.length,
      turns: [...eligible.slice(0, 1), ...eligible.slice(1 + historyOffset, 13 + historyOffset)].map(turn => ({
        id: turn.id,
        startedAt: turn.startedAt,
        status: turn.status,
        model: turn.model,
        usage: byModel(turn.events),
      })),
    };
  }

  overview({ timeZone, query = "", order = "recent", group = "all", offset = 0, limit = 25, now = Date.now() } = {}) {
    const { formatter, date } = localDate(now, timeZone);
    const daily = [];
    const threads = [];
    const filter = query.trim().toLocaleLowerCase();
    const groups = { active: { count: 0, total: 0 }, archived: { count: 0, total: 0 } };
    const ids = new Set([...this.#sessions.keys(), ...(this.#database?.rows.keys() ?? [])]);
    for (const id of ids) {
      if (!isThreadId(id)) continue;
      const log = this.#sessions.get(id);
      const today = log?.events.filter(event => event.time && formatter.format(event.time) === date) ?? [];
      for (const event of today) daily.push(event);
      const row = this.#thread(id, log);
      if (row.auxiliary || row.usage.total === null) continue;
      const totals = groups[row.archived ? "archived" : "active"];
      totals.count++;
      totals.total += row.usage.total;
      threads.push({ ...row, today: byModel(today) });
    }
    const matching = threads.filter(thread => {
      if (group !== "all" && thread.archived !== (group === "archived")) return false;
      return !filter || [thread.title, thread.id, ...thread.usage.models.map(item => item.model)]
        .join(" ").toLocaleLowerCase().includes(filter);
    }).sort((a, b) => (order === "usage" ? b.usage.total - a.usage.total : 0) ||
      b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    return {
      date,
      timeZone: formatter.resolvedOptions().timeZone,
      today: byModel(daily),
      groups,
      threadCount: matching.length,
      threads: matching.slice(offset, offset + limit),
      shares: threads.filter(row => row.usage.total > 0).sort((a, b) => b.usage.total - a.usage.total)
        .map(({ id, title, usage }) => ({ id, title, total: usage.total })),
    };
  }

  trends({ timeZone, range = 7, model = "", date = "", threadId = "", offset = 0, turnOffset = 0, now = Date.now() } = {}) {
    range = range === 30 ? 30 : 7;
    const { formatter, date: today } = localDate(now, timeZone);
    // Walk calendar dates in UTC to keep the chart continuous across local DST changes.
    const lastDay = Date.parse(today + "T00:00:00Z");
    const startDay = lastDay - (range - 1) * dayMs;
    const days = Array.from({ length: range }, (_, i) => ({
      date: new Date(startDay + i * dayMs).toISOString().slice(0, 10), total: 0,
    }));
    const buckets = new Map(days.map(day => [day.date, day]));
    const selected = buckets.has(date) ? date : today;
    const models = new Set();
    const threads = [];
    const selectedEvents = [];
    let selectedLog = null;

    for (const log of this.#sessions.values()) {
      const events = [];
      for (const event of log.events) {
        if (!event.time || event.time < startDay - dayMs || event.time >= lastDay + 2 * dayMs) continue;
        const day = buckets.get(formatter.format(event.time));
        if (!day) continue;
        models.add(event.model);
        if (model && event.model !== model) continue;
        day.total += event.usage.total;
        if (day.date === selected) {
          events.push(event);
          selectedEvents.push(event);
        }
      }
      if (!events.length) continue;
      const thread = { ...this.#threadInfo(log.id, log), usage: byModel(events) };
      threads.push(thread);
      if (log.id === threadId) {
        const turns = dayTurns(log, events);
        selectedLog = { ...thread, turnCount: turns.length, turns: turns.slice(turnOffset, turnOffset + trendPageSize) };
      }
    }

    threads.sort((a, b) => b.usage.total - a.usage.total || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    const peak = days.reduce((best, day) => day.total && (!best || day.total >= best.total) ? day : best, null);
    return {
      range, date: selected, days, peak,
      timeZone: formatter.resolvedOptions().timeZone,
      total: days.reduce((sum, day) => sum + day.total, 0),
      models: [...models].sort(),
      usage: byModel(selectedEvents),
      threadCount: threads.length,
      threads: threads.slice(offset, offset + trendPageSize),
      selectedThread: selectedLog,
    };
  }
}
