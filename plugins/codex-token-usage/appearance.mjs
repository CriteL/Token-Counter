import { appendFile, mkdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { languages } from "./locales.mjs";

export const colorGroups = {
  surfaces: ["background", "card", "list", "control", "hover", "border", "shadow"],
  text: ["primary", "secondary", "number", "linkColor", "focus"],
  accents: ["heroStart", "heroEnd", "todayAccent", "historyAccent", "modelBlue", "modelTeal",
    "modelOchre", "modelPlum", "modelRose", "modelSlate"],
  chart: ["share1", "share2", "share3", "share4", "share5", "share6", "share7"],
};
export const fields = Object.values(colorGroups).flat();
export const presets = {
  host: { light: {}, dark: {} },
  dusk: {
    light: { background: "#F6F0FB", card: "#FFFAFF", list: "#FFFAFF", control: "#FFFAFF",
      border: "#DCCCE8", heroStart: "#EEE1FD", todayAccent: "#7144AA", historyAccent: "#AA4584" },
    dark: { background: "#201827", card: "#2C2036", list: "#2C2036", control: "#2C2036",
      border: "#594366", heroStart: "#402855", todayAccent: "#CFACFF", historyAccent: "#F2A9D7" },
  },
  ocean: {
    light: { background: "#EFF6FC", card: "#F9FCFF", list: "#F9FCFF", control: "#F9FCFF",
      border: "#CCDCEC", heroStart: "#DFECFC", todayAccent: "#2E599C", historyAccent: "#1A727A" },
    dark: { background: "#121F2E", card: "#1B2B3D", list: "#1B2B3D", control: "#1B2B3D",
      border: "#3D526D", heroStart: "#233E61", todayAccent: "#9DC6FF", historyAccent: "#83DFDF" },
  },
  forest: {
    light: { background: "#F0F7F1", card: "#FAFEFA", list: "#FAFEFA", control: "#FAFEFA",
      border: "#C8DECD", heroStart: "#DBEFDF", todayAccent: "#226843", historyAccent: "#7A5E23" },
    dark: { background: "#17251D", card: "#203229", list: "#203229", control: "#203229",
      border: "#455F4F", heroStart: "#2A4A36", todayAccent: "#A5DFC0", historyAccent: "#E8D197" },
  },
};
export const defaults = { locale: "zh-CN", preset: "host", base: "host", frosted: false, colors: {} };
const hex = /^#[0-9a-f]{6}$/i;

function validate(changes) {
  const { locale, preset, base, frosted } = changes ?? {};
  const result = {};
  if (Object.hasOwn(languages, locale)) result.locale = locale;
  if (Object.hasOwn(presets, preset) || preset === "custom") result.preset = preset;
  if (Object.hasOwn(presets, base)) result.base = base;
  if (typeof frosted === "boolean") result.frosted = frosted;
  for (const name of ["colors", "colorChanges"]) {
    const colors = changes?.[name];
    if (colors && typeof colors === "object" && !Array.isArray(colors)) {
      result[name] = Object.fromEntries(fields.filter(key => hex.test(colors[key])).map(key => [key, colors[key]]));
    }
  }
  return result;
}

export class Appearance {
  constructor(path = join(process.env.TOKEN_USAGE_SETTINGS_DIR || process.env.PLUGIN_DATA ||
    join(process.env.CODEX_HOME || join(homedir(), ".codex"), "codex-token-usage"), "appearance.jsonl")) {
    this.path = path;
  }

  async read() {
    const data = await readFile(this.path, "utf8").catch(error => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
    const state = { ...defaults };
    for (const line of data.split("\n")) {
      if (!line) continue;
      try {
        const { colorChanges, ...patch } = validate(JSON.parse(line));
        Object.assign(state, patch);
        if (colorChanges) state.colors = { ...state.colors, ...colorChanges };
      } catch {
        // A concurrent reader may see an incomplete final journal entry.
      }
    }
    return state;
  }

  async update(changes) {
    const patch = validate(changes);
    if (Object.keys(patch).length) {
      await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
      // Each small append records a single update across independent MCP processes.
      await appendFile(this.path, JSON.stringify(patch) + "\n", { mode: 0o600 });
    }
    return this.read();
  }
}
