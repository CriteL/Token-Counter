import { readFile } from "node:fs/promises";
import { Appearance, colorGroups, presets } from "./appearance.mjs";
import { languages, messages } from "./locales.mjs";
import { isThreadId, UsageStore } from "./usage.mjs";

export const manifest = JSON.parse(await readFile(new URL("./plugin.json", import.meta.url), "utf8"));
const [html, client, css, trends, appearanceClient] = await Promise.all(
  ["panel.html", "panel-client.js", "panel.css", "trend-client.js", "appearance-client.js"]
  .map(file => readFile(new URL("./" + file, import.meta.url), "utf8")));

export function hostThread(meta) {
  const context = meta?.["x-codex-turn-metadata"];
  return [meta?.threadId, meta?.thread_id, context?.threadId, context?.thread_id].find(isThreadId) ?? "";
}

function threadId(value) {
  if (isThreadId(value)) return value.toLowerCase();
  if (typeof value !== "string" || value.length > 2048) return "";
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    const id = parts.at(-1);
    if (isThreadId(id) && (url.protocol === "codex:" || url.protocol === "https:")) return id.toLowerCase();
  } catch {
    return "";
  }
  return "";
}

function offset(value) {
  return Number.isSafeInteger(value) ? Math.max(0, value) : 0;
}

export class Dashboard {
  constructor({ root, appearance = new Appearance() } = {}) {
    this.store = new UsageStore(root);
    this.appearance = appearance;
  }

  async render(scope, id = "", preview = false, timeZone) {
    const settings = await this.appearance.read();
    const config = JSON.stringify({
      scope, id, preview, timeZone, settings, languages, messages, colorGroups, presets, version: manifest.version,
    }).replaceAll("<", "\\u003c");
    return html.replace("__PANEL_STYLE__", () => css)
      .replace("__PANEL_CONFIG__", () => config)
      .replace("__PANEL_TRENDS__", () => trends)
      .replace("__PANEL_APPEARANCE__", () => appearanceClient)
      .replace("__PANEL_CLIENT__", () => client);
  }

  async data(args, meta) {
    const [, settings] = await Promise.all([this.store.refresh(), this.appearance.read()]);
    const timeZone = typeof args.timeZone === "string" ? args.timeZone.slice(0, 100) : undefined;
    if (args.scope === "trends") {
      return {
        ...this.store.trends({
          timeZone, range: args.range, date: args.date, threadId: threadId(args.threadId),
          model: typeof args.model === "string" ? args.model.slice(0, 256) : "",
          offset: offset(args.offset), turnOffset: offset(args.turnOffset),
        }),
        settings,
      };
    }
    if (args.scope === "overview") {
      return {
        ...this.store.overview({
          timeZone, query: typeof args.query === "string" ? args.query.slice(0, 100) : "",
          order: args.order, group: ["archived", "active"].includes(args.group) ? args.group : "all",
          offset: offset(args.offset),
        }),
        settings,
      };
    }
    if (args.scope !== "conversation") throw new TypeError("Invalid usage scope");
    const explicit = threadId(args.threadId);
    if (args.threadId && !explicit) return { invalid: true, settings };
    const id = explicit || hostThread(meta);
    const result = { threadId: id, chat: id ? this.store.conversation(id, offset(args.historyOffset)) : null, settings };
    if (args.choices || !id || !result.chat) {
      result.choices = this.store.overview({ timeZone }).threads.map(({ id, title, archived }) => ({ id, title, archived }));
    }
    return result;
  }
}
