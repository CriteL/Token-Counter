"use strict";

const config = JSON.parse(document.getElementById("config").textContent);
const root = document.documentElement;
const $ = id => document.getElementById(id);
const app = {
  view: config.scope, original: config.id, manual: "", historyOffset: 0, offset: 0,
  query: "", group: "all", order: "recent", showBinding: false, connected: false,
  trend: { range: 7, model: "", date: "", threadId: "", offset: 0, turnOffset: 0 },
};
const timeZone = config.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
const metricKeys = ["input", "cached", "output", "reasoning"];
const modelColors = ["Blue", "Teal", "Ochre", "Plum", "Rose"];
const waiting = new Map();
let preferences = config.settings;
let numbers;
let percents;
let dates;
let dayLabels;
let compactDays;
let serial = 0;
let signature = "";
let choiceSignature = "";
let activeShare = "";
let fetching;
let redo;
let timer;
let searchDelay;
let appearanceFeedback;
let lastReport;

function t(key) {
  return config.messages[preferences.locale][key] || key;
}

function number(value) {
  return Number.isFinite(value) ? numbers.format(value) : "—";
}

function element(tag, className = "", text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(label, action, disabled = false) {
  const el = element("button", "control", label);
  el.type = "button";
  el.disabled = disabled;
  el.addEventListener("click", action);
  return el;
}

function selectOptions(select, options, selected) {
  select.replaceChildren();
  for (const [value, label] of options) {
    const option = element("option", "", label);
    option.value = value;
    select.append(option);
  }
  select.value = selected;
}

function label(el, value) {
  el.setAttribute("aria-label", value);
  el.title = value;
}

function status(message = "") {
  if ($("status").textContent !== message) $("status").textContent = message;
  $("status").hidden = !message;
}

function updateLocale() {
  const locale = preferences.locale;
  root.lang = locale;
  numbers = new Intl.NumberFormat(locale);
  percents = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  dates = new Intl.DateTimeFormat(locale, { timeZone, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  dayLabels = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  compactDays = new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric", timeZone: "UTC" });
}

const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const themeFields = Object.values(config.colorGroups).flat();

function applyTheme() {
  const mode = root.dataset.theme || (systemTheme.matches ? "dark" : "light");
  const preset = preferences.preset === "custom" ? preferences.base : preferences.preset;
  const overrides = { ...config.presets[preset][mode], ...(preferences.preset === "custom" ? preferences.colors : {}) };
  for (const name of themeFields) {
    if (overrides[name]) root.style.setProperty("--" + name, overrides[name]);
    else root.style.removeProperty("--" + name);
  }
  root.dataset.frosted = String(preferences.frosted);
}

function hostContext(context) {
  if (["light", "dark"].includes(context?.theme)) root.dataset.theme = context.theme;
  for (const [key, value] of Object.entries(context?.styles?.variables ?? {})) {
    if (key.startsWith("--") && typeof value === "string") root.style.setProperty(key, value);
  }
  applyTheme();
}

systemTheme.addEventListener("change", applyTheme);

function applyPreferences(settings) {
  if (!settings) return false;
  const changedLocale = settings.locale !== preferences.locale;
  preferences = settings;
  if (changedLocale) updateLocale();
  applyTheme();
  return changedLocale;
}

function updateControls() {
  root.dataset.view = app.view;
  document.title = t(app.view);
  $("heading").textContent = t(app.view);
  $("actions").hidden = app.view === "appearance";
  $("switch").textContent = t(app.view === "overview" ? "conversation" : "overview");
  $("show-trends").textContent = t("trends");
  $("show-trends").hidden = app.view === "trends";
  $("trend-tools").hidden = app.view !== "trends";
  for (const range of [7, 30]) {
    const control = $("range-" + range);
    control.textContent = t("range" + range);
    control.setAttribute("aria-pressed", String(range === app.trend.range));
  }
  label($("trend-model"), t("allModels"));
  $("choose").textContent = t("choose");
  $("choose").hidden = app.view !== "conversation";
  $("show-appearance").textContent = t("appearance");
  $("show-appearance").hidden = !["overview", "trends"].includes(config.scope);
  label($("refresh"), t("refresh"));
  $("search").placeholder = t("search");
  label($("search"), t("search"));
  label($("order"), t("recent") + " / " + t("highest"));
  label($("group"), t("active") + " / " + t("archived"));
  selectOptions($("order"), [["recent", t("recent")], ["usage", t("highest")]], app.order);
  selectOptions($("group"), ["all", "active", "archived"].map(key => [key, t(key)]), app.group);
  $("listing").hidden = app.view === "appearance";
  $("listing").querySelector(".toolbar").hidden = app.view !== "overview";
  $("listing-title").textContent = t("threads");
}

function modelSwatch(name) {
  if (!name || name === "未知模型") return "var(--modelSlate, var(--slate))";
  let hash = 0;
  for (const character of name) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  const shade = modelColors[hash % modelColors.length];
  return "var(--model" + shade + ", var(--" + shade.toLowerCase() + "))";
}

function dot(color) {
  const el = element("span", "dot");
  el.setAttribute("aria-hidden", "true");
  el.style.setProperty("--swatch", color);
  return el;
}

function modelName(model) {
  const name = element("span", "model");
  name.append(dot(modelSwatch(model)), element("span", "", model === "未知模型" ? t("unknownModel") : model));
  return name;
}

function legend(color, title) {
  const el = element("span", "legend-item");
  el.append(dot(color), element("span", "", title));
  return el;
}

function metrics(usage) {
  const grid = element("dl", "metrics");
  for (const field of metricKeys) {
    const pair = element("div", "metric");
    pair.append(element("dt", "", t(field)), element("dd", "number", number(usage[field])));
    grid.append(pair);
  }
  return grid;
}

function modelTags(usage, fallback) {
  const tags = element("div", "label-set");
  for (const { model } of usage.models) tags.append(modelName(model));
  if (!usage.models.length && fallback) tags.append(modelName(fallback));
  return tags;
}

function modelList(usage) {
  const list = element("ul", "model-list");
  for (const model of usage.models) {
    const li = element("li");
    const row = element("div", "row");
    row.append(modelName(model.model), element("strong", "number", number(model.total)));
    li.append(row);
    if (usage.models.length > 1) li.append(metrics(model));
    list.append(li);
  }
  return list;
}

function modelMix(usage) {
  const strip = element("div", "mix");
  strip.setAttribute("aria-hidden", "true");
  for (const model of usage.models) {
    const part = element("span");
    part.style.flexGrow = String(model.total);
    part.style.setProperty("--swatch", modelSwatch(model.model));
    strip.append(part);
  }
  return strip;
}

function bigNumber(value) {
  const block = element("p", "hero-number");
  block.append(element("strong", "number", number(value)), element("span", "unit", "tokens"));
  return block;
}

function totalCard(title, usage, meta = "") {
  const card = element("section", "card hero");
  const header = element("div", "row");
  header.append(element("h2", "", title));
  if (meta) header.append(element("span", "dim", meta));
  card.append(header, bigNumber(usage.total), metrics(usage));
  if (usage.models.length) card.append(modelMix(usage), modelList(usage));
  return card;
}

function conversationTitle(thread) {
  return thread.title || (t("unnamed") + " · " + thread.id.slice(-6));
}

function disclosure(key, title, usage, open, options = {}) {
  const details = element("details");
  details.dataset.detail = key;
  details.open = open.has(key);
  const summary = element("summary", "disclosure");
  const names = element("div");
  const heading = element("strong");
  if (options.color) heading.append(legend(options.color, title));
  else heading.textContent = title;
  names.append(heading);
  if (options.indexed) names.append(element("span", "dim", t("indexOnly")));
  if (usage.models.length || options.model) names.append(modelTags(usage, options.model));
  summary.append(names, element("strong", "number", number(usage.total)));
  const body = element("div", "disclosure-body");
  body.append(metrics(usage));
  if (usage.models.length > 1) body.append(modelList(usage));
  if (options.chatId) {
    const openChat = button(t("conversation"), () => {
      app.manual = options.chatId;
      app.historyOffset = 0;
      switchView("conversation");
    });
    openChat.classList.add("link-control");
    body.append(openChat);
  }
  details.append(summary, body);
  return details;
}

function shareColor(index) {
  if (index < 7) return "var(--share" + (index + 1) + ", var(--share-" + (index + 1) + "))";
  return "hsl(" + Math.round(index * 137.508 % 360) + " 58% 59%)";
}

function shareCard(shares, total, colors) {
  const card = element("section", "card");
  card.append(element("h2", "", t("shares")));
  const strip = element("div", "share-strip");
  const readout = element("p", "chart-readout");
  const parts = shares.map(row => {
    const color = colors.get(row.id);
    const title = conversationTitle(row);
    const stats = number(row.total) + " tokens · " + percents.format(row.total / total);
    const segment = element("button", "share-segment");
    segment.type = "button";
    segment.dataset.share = row.id;
    segment.style.flex = String(row.total) + " 1 0";
    segment.style.setProperty("--swatch", color);
    label(segment, title + " · " + stats);
    strip.append(segment);
    return { row, segment, color, title, stats };
  });
  let selected = Math.max(0, parts.findIndex(item => item.row.id === activeShare));
  function show(index) {
    const { color, title, stats } = parts[index];
    readout.replaceChildren(legend(color, title), element("strong", "number", stats));
  }
  function select(index) {
    selected = index;
    activeShare = parts[index].row.id;
    parts.forEach(({ segment }, i) => {
      segment.tabIndex = i === index ? 0 : -1;
      segment.setAttribute("aria-pressed", String(i === index));
    });
    show(index);
  }
  parts.forEach(({ segment }, index) => {
    segment.addEventListener("pointerenter", () => show(index));
    segment.addEventListener("pointerleave", () => show(selected));
    segment.addEventListener("focus", () => show(index));
    segment.addEventListener("click", () => select(index));
    segment.addEventListener("keydown", event => {
      const next = {
        ArrowLeft: (index + parts.length - 1) % parts.length,
        ArrowRight: (index + 1) % parts.length,
        Home: 0,
        End: parts.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      parts[next].segment.focus();
    });
  });
  select(selected);
  card.append(strip, readout);
  return card;
}

function historyCard(groups) {
  const card = element("section", "card");
  const historical = groups.active.total + groups.archived.total;
  card.append(element("h2", "", t("lifetime")), bigNumber(historical));
  const row = element("div", "row");
  const legendList = element("ul", "split");
  for (const [key, style] of [["active", "var(--today-ui)"], ["archived", "var(--history-ui)"]]) {
    const group = groups[key];
    const item = element("li", "row");
    item.append(legend(style, t(key) + " · " + number(group.count)), element("strong", "number", number(group.total)));
    legendList.append(item);
  }
  row.append(legendList);
  if (historical) {
    const ring = element("div", "ring");
    ring.setAttribute("aria-hidden", "true");
    ring.style.setProperty("--active-share", String(100 * groups.active.total / historical) + "%");
    row.append(ring);
  }
  card.append(row);
  return card;
}

function paging(first, last, total, previous, next) {
  const row = element("nav", "paging");
  row.append(button(t("previous"), previous, first <= 1), element("span", "dim number", first + "–" + last + " / " + total),
    button(t("next"), next, last >= total));
  return row;
}

function overview(data, open, focusShare) {
  $("binding").hidden = true;
  const pair = element("div", "pair");
  pair.append(totalCard(t("today"), data.today, data.date), historyCard(data.groups));
  const top = element("div", "stack");
  top.append(pair);
  const colors = new Map(data.shares.map(({ id }, index) => [id, shareColor(index)]));
  if (data.shares.length) top.append(shareCard(data.shares, data.groups.active.total + data.groups.archived.total, colors));
  $("top").replaceChildren(top);
  if (focusShare) Array.from(top.querySelectorAll("[data-share]")).find(el => el.dataset.share === focusShare)?.focus({ preventScroll: true });

  const list = element("div", "stack");
  for (const [archived, key] of [[false, "active"], [true, "archived"]]) {
    const threads = data.threads.filter(thread => thread.archived === archived);
    if (!threads.length) continue;
    const block = element("section", "group-block");
    const rows = element("div", "thread-list");
    for (const row of threads) {
      rows.append(disclosure(row.id, conversationTitle(row), row.usage, open, {
        color: colors.get(row.id), indexed: row.indexed, chatId: row.id,
      }));
    }
    block.append(element("h2", "", t(key)), rows);
    list.append(block);
  }
  if (!data.threads.length) list.append(element("p", "card dim", t(app.query ? "noMatch" : "empty")));
  if (data.threadCount > 25) {
    list.append(paging(app.offset + 1, app.offset + data.threads.length, data.threadCount,
      () => { app.offset = Math.max(0, app.offset - 25); refresh(); },
      () => { app.offset += 25; refresh(); }));
  }
  $("list").replaceChildren(list);
}

function binding(data) {
  const visible = app.showBinding || !data.chat;
  $("binding").hidden = !visible;
  if (!visible) return;
  const choices = data.choices ?? [];
  const signature = JSON.stringify([preferences.locale, choices]);
  if (choiceSignature === signature && $("binding").childElementCount) return;
  choiceSignature = signature;

  const form = element("form", "card binding-form");
  const select = element("select", "control");
  label(select, t("choose"));
  selectOptions(select, [["", t("choose")], ...choices.map(row => [
    row.id, conversationTitle(row) + (row.archived ? " · " + t("archived") : ""),
  ])], "");
  select.addEventListener("change", () => { if (select.value) bind(select.value); });
  const input = element("input", "control");
  input.type = "text";
  input.maxLength = 2048;
  input.placeholder = t("link");
  label(input, t("link"));
  const submit = element("button", "control", t("bind"));
  submit.type = "submit";
  const current = button(t("current"), () => bind(""));
  current.classList.add("link-control");
  current.hidden = !app.original;
  const row = element("div", "row");
  row.append(input, submit, current);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) return;
    if (!/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:$|[/?#])/i.test(value)) {
      status(t("invalidId"));
      return;
    }
    bind(value);
  });
  form.append(select, row);
  $("binding").replaceChildren(form);
}

function bind(value) {
  app.manual = value;
  app.historyOffset = 0;
  app.showBinding = false;
  refresh();
}

function turnTitle(turn) {
  const when = turn.startedAt ? dates.format(turn.startedAt) : t("latest");
  return turn.status === "complete" ? when : t(turn.status === "running" ? "inProgress" : "ended") + " · " + when;
}

function conversation(data, open) {
  binding(data);
  $("list").replaceChildren();
  if (!data.chat) {
    $("top").replaceChildren(element("p", "card dim", t("noLocal")));
    return;
  }
  const chat = data.chat;
  const stack = element("div", "stack");
  stack.append(element("h2", "", conversationTitle(chat)));
  stack.append(totalCard(t("lifetime"), chat.usage, chat.indexed ? t("indexOnly") : ""));
  const latest = chat.turns[0];
  if (latest) {
    const card = totalCard(t(latest.status === "running" ? "inProgress" : "latest"),
      latest.usage, latest.status === "ended" ? t("ended") : "");
    if (!latest.usage.models.length && latest.model) card.append(modelTags(latest.usage, latest.model));
    stack.append(card);
  }
  $("top").replaceChildren(stack);
  if (chat.turnCount <= 1) return;
  const list = element("section", "thread-list");
  for (const turn of chat.turns.slice(1)) list.append(disclosure(turn.id, turnTitle(turn), turn.usage, open, { model: turn.model }));
  $("list").append(element("h2", "section-heading", t("history")), list);
  if (chat.turnCount > 13) {
    $("list").append(paging(app.historyOffset + 1, app.historyOffset + chat.turns.length - 1, chat.turnCount - 1,
      () => { app.historyOffset = Math.max(0, app.historyOffset - 12); refresh(); },
      () => { app.historyOffset += 12; refresh(); }));
  }
}

function appearance() {
  updateControls();
  const form = element("form", "card stack");
  const { controls, preset } = appearanceControls(patch => {
    const rebuild = patch.locale !== undefined || patch.preset !== undefined;
    applyPreferences(patchPreferences(preferences, patch));
    if (rebuild) appearance();
  });
  const samples = element("aside", "stack appearance-sample");
  const demoUsage = { total: 98000, input: 94000, cached: 72500, output: 4000, reasoning: 1800, models: [] };
  const sampleCard = totalCard(t("preview"), demoUsage);
  const modelPreview = element("div", "label-set");
  for (const color of [...modelColors, "Slate"]) {
    const fallback = "var(--" + color.toLowerCase() + ")";
    modelPreview.append(legend("var(--model" + color + ", " + fallback + ")", t("model" + color)));
  }
  sampleCard.append(modelPreview);
  const rows = Array.from({ length: 7 }, (_, index) => ({
    id: "preview-" + index, title: t("threads") + " " + (index + 1), total: (8 - index) * 10000,
  }));
  samples.append(sampleCard, shareCard(rows, rows.reduce((sum, row) => sum + row.total, 0),
    new Map(rows.map((row, index) => [row.id, shareColor(index)]))));
  const options = appearanceColors(patch => {
    applyPreferences(patchPreferences(preferences, patch));
    preset.value = preferences.preset;
  });
  const actions = element("div", "actions");
  const save = element("button", "control", t("save"));
  save.type = "submit";
  save.disabled = config.preview || !app.connected;
  const reset = button(t("reset"), () => {
    applyPreferences(patchPreferences(preferences, resetAppearance));
    appearance();
  });
  appearanceFeedback = element("p", "dim", config.preview ? t("readOnly") : "");
  appearanceFeedback.setAttribute("role", "status");
  actions.append(reset, save);
  form.append(controls, options, actions, appearanceFeedback);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    save.disabled = true;
    try {
      const result = await tool("save_colors", preferences);
      applyPreferences(result.settings);
      appearanceFeedback.textContent = t("saved");
    } catch {
      appearanceFeedback.textContent = t("error");
    } finally { save.disabled = false; }
  });
  const layout = element("div", "appearance-layout");
  layout.append(samples, form);
  $("top").replaceChildren(layout);
  $("binding").hidden = true;
}

function paintReport(data) {
  const open = new Set(Array.from(document.querySelectorAll("details[open][data-detail]"), el => el.dataset.detail));
  const focusShare = document.activeElement?.dataset.share;
  if (app.view === "overview") overview(data, open, focusShare);
  else if (app.view === "trends") renderTrends(data, open);
  else conversation(data, open);
}

function render(data, syncSettings) {
  const next = JSON.stringify([requestArguments(), data]);
  let localeChanged = false;
  if (syncSettings && data.settings && JSON.stringify(data.settings) !== JSON.stringify(preferences)) {
    localeChanged = applyPreferences(data.settings);
    if (localeChanged) updateControls();
    syncQuickAppearance();
  }
  if (next === signature && !localeChanged) return;
  signature = next;
  lastReport = data;
  paintReport(data);
}

function message(method, params) {
  parent.postMessage({ jsonrpc: "2.0", method, params }, "*");
}

function rpc(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    const timeout = setTimeout(() => {
      waiting.delete(id);
      reject(new Error("MCP request timed out"));
    }, 15000);
    waiting.set(id, { resolve, reject, timeout });
    parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
  });
}

async function tool(name, args) {
  if (config.preview) {
    const res = await fetch("/usage?" + new URLSearchParams(args), { headers: { "X-Token-Usage-Preview": "local" } });
    if (!res.ok) throw new Error("Preview data is unavailable");
    return res.json();
  }
  const result = await rpc("tools/call", { name, arguments: args });
  const data = result?._meta?.usage ?? result?.structuredContent;
  if (!data || result.isError) throw new Error("Usage data is unavailable");
  return data;
}

window.addEventListener("message", ({ source, data }) => {
  if (config.preview || source !== parent || data?.jsonrpc !== "2.0") return;
  const pending = waiting.get(data.id);
  if (pending) {
    waiting.delete(data.id);
    clearTimeout(pending.timeout);
    if (data.error) pending.reject(new Error("MCP request failed"));
    else pending.resolve(data.result);
    return;
  }
  if (data.method === "ui/notifications/host-context-changed") hostContext(data.params);
  if (data.method === "ui/notifications/tool-result" && !app.original) {
    const id = data.params?._meta?.usage?.threadId;
    if (id) { app.original = id; refresh(); }
  }
  if (data.method === "ui/resource-teardown") {
    app.connected = false;
    clearInterval(timer);
    if (data.id !== undefined) parent.postMessage({ jsonrpc: "2.0", id: data.id, result: {} }, "*");
  }
});

function requestArguments() {
  const scope = app.view;
  if (scope === "overview") {
    return { scope, timeZone, query: app.query, order: app.order, group: app.group, offset: app.offset };
  }
  if (scope === "trends") return { scope, timeZone, ...app.trend };
  return { scope, timeZone, threadId: app.manual || app.original, choices: app.showBinding, historyOffset: app.historyOffset };
}

async function refresh() {
  if (!app.connected || app.view === "appearance") return;
  if (fetching) { redo = true; return; }
  fetching = true;
  const scope = app.view;
  try {
    const arguments_ = requestArguments();
    const syncSettings = canSyncAppearance();
    const appearanceRevision = quickAppearance.revision;
    const data = await tool("read_usage", arguments_);
    if (!app.connected || JSON.stringify(arguments_) !== JSON.stringify(requestArguments())) return;
    if (data.invalid) {
      app.manual = "";
      app.showBinding = true;
      status(t("invalidId"));
      return;
    }
    if (scope === "overview" && app.offset >= data.threadCount && app.offset > 0) {
      app.offset = Math.max(0, Math.floor((data.threadCount - 1) / 25) * 25);
      redo = true;
      return;
    }
    if (scope === "trends" && app.trend.offset >= data.threadCount && app.trend.offset > 0) {
      app.trend.offset = 0;
      redo = true;
      return;
    }
    render(data, syncSettings && appearanceRevision === quickAppearance.revision && canSyncAppearance());
    status(config.preview ? t("readOnly") : "");
  } catch {
    status(t("error"));
  } finally {
    fetching = false;
    if (redo) { redo = false; refresh(); }
  }
}

async function connect() {
  try {
    if (!config.preview) {
      const result = await rpc("ui/initialize", {
        appInfo: { name: "codex-token-usage", version: config.version },
        appCapabilities: {},
        protocolVersion: "2026-01-26",
      });
      hostContext(result?.hostContext);
      message("ui/notifications/initialized", {});
    }
    app.connected = true;
    flushQuickAppearance();
    if (app.view === "appearance") { status(config.preview ? t("readOnly") : ""); appearance(); }
    else {
      refresh();
      timer = setInterval(() => { if (!document.hidden) refresh(); }, 3000);
    }
  } catch {
    status(t("error"));
    if (app.view === "appearance") appearance();
  }
}

function switchView(view) {
  app.view = view;
  signature = "";
  lastReport = null;
  $("top").replaceChildren();
  $("list").replaceChildren();
  $("binding").hidden = true;
  updateControls();
  status(t("loading"));
  refresh();
}

$("switch").addEventListener("click", () => switchView(app.view === "overview" ? "conversation" : "overview"));
$("show-trends").addEventListener("click", () => switchView("trends"));
$("show-appearance").addEventListener("click", () => showQuickAppearance($("quick-appearance").hidden));
$("quick-appearance").addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  showQuickAppearance(false);
  $("show-appearance").focus();
});
for (const range of [7, 30]) {
  $("range-" + range).addEventListener("click", () => {
    if (app.trend.range === range) return;
    updateTrend({ range, date: "" });
    updateControls();
  });
}
$("trend-model").addEventListener("change", () => updateTrend({ model: $("trend-model").value }));
$("choose").addEventListener("click", () => {
  app.showBinding = !app.showBinding;
  $("binding").hidden = !app.showBinding;
  refresh();
});
$("refresh").addEventListener("click", () => { if (app.connected) refresh(); else connect(); });
$("search").addEventListener("input", () => {
  clearTimeout(searchDelay);
  searchDelay = setTimeout(() => { app.query = $("search").value; app.offset = 0; refresh(); }, 180);
});
for (const id of ["order", "group"]) {
  $(id).addEventListener("change", () => { app[id] = $(id).value; app.offset = 0; refresh(); });
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) flushQuickAppearance();
  else refresh();
});
updateLocale();
applyTheme();
updateControls();
status(t("loading"));
connect();
