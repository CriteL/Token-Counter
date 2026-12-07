import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Dashboard, hostThread, manifest } from "./dashboard.mjs";
import { fields, presets } from "./appearance.mjs";
import { languages, messages } from "./locales.mjs";

const dashboard = new Dashboard();
const mimeType = "text/html;profile=mcp-app";
const emptyInput = { type: "object", additionalProperties: false, properties: {} };
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const writeLocal = { ...readOnly, readOnlyHint: false, idempotentHint: true };
const appOnly = { ui: { visibility: ["app"] } };
const appearanceExtension = { "openai/settings": { readTool: "settings_read", updateTool: "settings_update" } };
const presetNames = [...Object.keys(presets), "custom"];
const views = {
  overview: { uri: "ui://token-usage/overview", title: "Token 用量", type: "global" },
  trends: { uri: "ui://token-usage/trends", title: "用量趋势" },
  conversation: { uri: "ui://token-usage/conversation", title: "对话用量", type: "thread" },
  appearance: { uri: "ui://token-usage/appearance", title: "自定义颜色" },
};
const icons = await Promise.all(["light", "dark"].map(async theme => {
  const png = await readFile(new URL("./assets/usage-" + theme + ".png", import.meta.url));
  return { src: "data:image/png;base64," + png.toString("base64"), mimeType: "image/png", sizes: ["96x96"], theme };
}));
const viewTools = Object.entries(views).map(([name, view]) => ({
  name, title: view.title, description: view.title, inputSchema: emptyInput, annotations: readOnly,
  ...(view.type === "global" ? { icons } : {}),
  _meta: {
    ui: { resourceUri: view.uri, visibility: ["app"] },
    ...(view.type ? { "openai/ui": { entrypoints: [{ type: view.type }] } } : {}),
  },
}));

const choice = (...values) => ({ type: "string", enum: values });
const string = { type: "string" };
const bool = { type: "boolean" };
const positive = { type: "integer", minimum: 0 };
const values = { type: "object" };
const structure = properties => ({ type: "object", properties, additionalProperties: false });
const settingsFields = { language: string, preset: string, frosted: bool };
const colorFields = structure(Object.fromEntries(fields.map(field => [field, { ...string, pattern: "^#[0-9a-fA-F]{6}$" }])));
const outputValues = { type: "object", required: ["values"], properties: { values } };
const tools = [
  ...viewTools,
  {
    name: "read_usage", title: "刷新用量", description: "Read token statistics for the local panel.",
    inputSchema: { ...structure({
      scope: choice("overview", "conversation", "trends"), threadId: { ...string, maxLength: 2048 },
      timeZone: { ...string, maxLength: 100 }, query: { ...string, maxLength: 100 },
      order: choice("recent", "usage"), group: choice("all", "active", "archived"),
      historyOffset: positive, offset: positive, choices: bool,
      range: { type: "integer", enum: [7, 30] }, date: { ...string, maxLength: 10 },
      model: { ...string, maxLength: 256 }, turnOffset: positive,
    }), required: ["scope"] },
    annotations: readOnly, _meta: appOnly,
  },
  {
    name: "settings_read", description: "Read local appearance settings.", inputSchema: emptyInput,
    outputSchema: { ...outputValues, required: ["schema", "values"], properties: {
      ...outputValues.properties, schema: values, layout: { type: "array", items: values },
    } },
    annotations: readOnly, _meta: appOnly,
  },
  {
    name: "settings_update", description: "Update local appearance settings.",
    inputSchema: { ...structure({ set: structure(settingsFields) }), required: ["set"] },
    outputSchema: outputValues, annotations: writeLocal, _meta: appOnly,
  },
  {
    name: "save_colors", description: "Save custom colors and appearance preferences.",
    inputSchema: structure({
      locale: choice(...Object.keys(languages)), preset: choice(...presetNames),
      base: choice(...Object.keys(presets)), frosted: bool,
      colors: colorFields, colorChanges: colorFields,
    }),
    annotations: writeLocal, _meta: appOnly,
  },
];
const resources = Object.values(views).map(view => ({ uri: view.uri, name: view.title, title: view.title, mimeType }));
const serverInfo = { name: manifest.name, version: manifest.version };
const versions = ["2025-03-26", "2025-06-18", "2025-11-25", "2026-07-28"];

function settingsValues(state) {
  return { language: languages[state.locale], preset: messages[state.locale][state.preset], frosted: state.frosted };
}

function settingsSchema(state) {
  const t = messages[state.locale];
  return {
    schema: structure({
      language: { ...choice(...Object.values(languages)), title: t.language },
      preset: { ...choice(...presetNames.map(key => t[key])), title: t.preset },
      frosted: { ...bool, title: t.frosted },
    }),
    values: settingsValues(state),
    layout: [{ kind: "group", title: t.appearance, items: [
      ...Object.keys(settingsFields).map(property => ({ kind: "property", property })),
      { kind: "tool", tool: "appearance" },
    ] }],
  };
}

async function updateNative(set) {
  const state = await dashboard.appearance.read();
  const patch = {};
  if (set?.language !== undefined) {
    const locale = Object.keys(languages).find(key => languages[key] === set.language);
    if (!locale) throw new TypeError("Unknown language");
    patch.locale = locale;
  }
  if (set?.preset !== undefined) {
    const preset = presetNames.find(key => messages[state.locale][key] === set.preset);
    if (!preset) throw new TypeError("Unknown preset");
    patch.preset = preset;
    if (preset !== "custom") patch.base = preset;
  }
  if (typeof set?.frosted === "boolean") patch.frosted = set.frosted;
  return { values: settingsValues(await dashboard.appearance.update(patch)) };
}

const panelResult = usage => ({ content: [], _meta: { usage } });
const structured = structuredContent => ({ content: [], structuredContent });

async function callTool({ name, arguments: args = {}, _meta }) {
  if (Object.hasOwn(views, name)) return panelResult({ threadId: name === "conversation" ? hostThread(_meta) : "" });
  if (name === "read_usage") return panelResult(await dashboard.data(args, _meta));
  if (name === "settings_read") return structured(settingsSchema(await dashboard.appearance.read()));
  if (name === "settings_update") return structured(await updateNative(args.set));
  if (name === "save_colors") return panelResult({ settings: await dashboard.appearance.update(args) });
  throw Object.assign(new Error("Unknown tool"), { code: -32602 });
}

async function dispatch(method, params = {}) {
  params ??= {};
  const protocolVersion = versions.includes(params.protocolVersion) ? params.protocolVersion : "2025-11-25";
  switch (method) {
    case "initialize":
    case "server/discover":
      // Codex desktop uses the initialize-shaped discovery response on local STDIO.
      return { protocolVersion, serverInfo,
        capabilities: { tools: {}, resources: {}, experimental: appearanceExtension, extensions: appearanceExtension } };
    case "ping": return {};
    case "tools/list": {
      const { locale } = await dashboard.appearance.read();
      const labels = messages[locale];
      return { tools: tools.map(tool => Object.hasOwn(views, tool.name)
        ? { ...tool, title: labels[tool.name === "appearance" ? "customColors" : tool.name] } : tool) };
    }
    case "resources/list": return { resources };
    case "resources/templates/list": return { resourceTemplates: [] };
    case "tools/call": return callTool(params);
    case "resources/read": {
      const resource = Object.entries(views).find(([, view]) => view.uri === params.uri);
      if (!resource) throw Object.assign(new Error("Unknown resource"), { code: -32002 });
      const [scope, view] = resource;
      return { contents: [{
        uri: view.uri, mimeType,
        text: await dashboard.render(scope, scope === "conversation" ? hostThread(params._meta) : ""),
        _meta: { ui: { prefersBorder: false } },
      }] };
    }
    default: throw Object.assign(new Error("Method not found"), { code: -32601 });
  }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
const respond = message => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
for await (const line of lines) {
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    respond({ id: null, error: { code: -32700, message: "Parse error" } });
    continue;
  }
  if (request?.id === undefined) continue;
  try {
    respond({ id: request.id, result: await dispatch(request.method, request.params) });
  } catch (error) {
    if (typeof error.code === "number") respond({ id: request.id, error: { code: error.code, message: error.message } });
    else {
      console.error("Token usage: " + (error.code ?? error.name));
      respond({ id: request.id, result: { content: [{ type: "text", text: "暂时无法读取用量" }], isError: true } });
    }
  }
}
