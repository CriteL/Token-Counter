"use strict";

function colorFallback(key) {
  const values = {
    background: "background-ui", card: "card-ui", list: "card-ui", control: "card-ui", hover: "card-ui",
    border: "border-ui", shadow: "ink", primary: "text-ui", secondary: "muted-ui",
    number: "text-ui", linkColor: "focus-ui", focus: "focus-ui", heroStart: "card-ui", heroEnd: "card-ui",
    todayAccent: "today-ui", historyAccent: "history-ui",
  };
  if (key.startsWith("share")) values[key] = "share-" + key.slice(5);
  if (key.startsWith("model")) values[key] = key.slice(5).toLowerCase();
  const sample = element("span");
  sample.style.color = "var(--" + key + ",var(--" + values[key] + "))";
  document.body.append(sample);
  const rgb = getComputedStyle(sample).color.match(/^rgba?\((\d+), (\d+), (\d+)/);
  sample.remove();
  return rgb ? "#" + rgb.slice(1).map(n => Number(n).toString(16).padStart(2, "0")).join("") : "#5a60b0";
}

const resetAppearance = { preset: "host", base: "host", colors: {}, frosted: false };
const quickAppearance = { queued: {}, revision: 0, saving: false, previewChanged: false, timer: 0, notice: "" };

function patchPreferences(current, { colorChanges, ...patch }) {
  const next = { ...current, ...patch };
  if (colorChanges) next.colors = { ...next.colors, ...colorChanges };
  return next;
}

function presetChange(preset) {
  const base = preset === "custom"
    ? (preferences.preset === "custom" ? preferences.base : preferences.preset) : preset;
  return { preset, base };
}

function appearanceControls(change) {
  const controls = element("div", "preview-controls");
  const locale = element("select", "control");
  const preset = element("select", "control");
  const frost = element("input");
  frost.type = "checkbox";
  frost.checked = preferences.frosted;
  selectOptions(locale, Object.entries(config.languages), preferences.locale);
  selectOptions(preset, [...Object.keys(config.presets), "custom"].map(key => [key, t(key)]), preferences.preset);
  for (const [name, control] of [["language", locale], ["preset", preset], ["frosted", frost]]) {
    const caption = element("label", "", t(name));
    control.dataset.appearanceControl = name;
    caption.append(control);
    controls.append(caption);
  }
  locale.addEventListener("change", () => change({ locale: locale.value }));
  preset.addEventListener("change", () => change(presetChange(preset.value)));
  frost.addEventListener("change", () => change({ frosted: frost.checked }));
  return { controls, preset };
}

function appearanceColors(change, commit) {
  const options = element("div");
  for (const [group, fields] of Object.entries(config.colorGroups)) {
    const set = element("fieldset", "color-group");
    set.append(element("legend", "", t(group)));
    for (const key of fields) {
      const name = key.startsWith("share") ? t("chartColor") + " " + key.slice(5) : t(key);
      const caption = element("label", "color-field", name);
      const input = element("input");
      input.type = "color";
      input.dataset.appearanceControl = key;
      input.value = colorFallback(key);
      input.addEventListener("input", () => change({ ...presetChange("custom"), colorChanges: { [key]: input.value } }));
      if (commit) input.addEventListener("change", commit);
      caption.append(input);
      set.append(caption);
    }
    options.append(set);
  }
  return options;
}

function quickHasChanges() {
  return Object.keys(quickAppearance.queued).length > 0;
}

function canSyncAppearance() {
  return !quickAppearance.saving && !quickHasChanges() && !quickAppearance.previewChanged;
}

function queuedChanges(previous, next) {
  const merged = { ...previous, ...next };
  const colorChanges = { ...(Object.hasOwn(next, "colors") ? {} : previous.colorChanges), ...next.colorChanges };
  if (Object.keys(colorChanges).length) merged.colorChanges = colorChanges;
  else delete merged.colorChanges;
  return merged;
}

function paintQuickNotice() {
  const notice = $("quick-appearance-notice");
  if (!notice) return;
  notice.textContent = quickAppearance.notice ? t(quickAppearance.notice) : "";
  notice.hidden = !quickAppearance.notice;
  $("quick-appearance-retry").hidden = quickAppearance.notice !== "saveError";
}

function syncQuickAppearance() {
  const panel = $("quick-appearance");
  if (panel.hidden) return;
  const active = document.activeElement;
  const focused = panel.contains(active) ? active.dataset.appearanceControl : "";
  const expanded = $("quick-colors")?.open ?? false;
  const { controls } = appearanceControls(editQuickAppearance);
  const advanced = element("details", "quick-colors");
  advanced.id = "quick-colors";
  advanced.open = expanded;
  advanced.append(element("summary", "", t("customColors")));
  function loadColors() {
    if (advanced.open && advanced.childElementCount === 1) {
      advanced.append(appearanceColors(editQuickAppearance, flushQuickAppearance));
    }
  }
  // Some hosts resolve palette variables from elements in the live document.
  const reset = button(t("reset"), () => editQuickAppearance(resetAppearance));
  reset.dataset.appearanceControl = "reset";
  const retry = button(t("retrySave"), flushQuickAppearance);
  retry.id = "quick-appearance-retry";
  const notice = element("span", "dim");
  notice.id = "quick-appearance-notice";
  notice.setAttribute("role", "status");
  const actions = element("div", "quick-appearance-actions");
  actions.append(notice, retry, reset);
  panel.setAttribute("aria-label", t("appearance"));
  panel.replaceChildren(controls, advanced, actions);
  advanced.addEventListener("toggle", loadColors);
  loadColors();
  paintQuickNotice();
  if (focused) [...panel.querySelectorAll("[data-appearance-control]")]
    .find(control => control.dataset.appearanceControl === focused)?.focus({ preventScroll: true });
}

function showQuickAppearance(open) {
  $("show-appearance").setAttribute("aria-expanded", String(open));
  $("quick-appearance").hidden = !open;
  if (open) syncQuickAppearance();
  else flushQuickAppearance();
}

function useQuickPreferences(settings) {
  if (applyPreferences(settings)) {
    updateControls();
    if (lastReport) paintReport(lastReport);
    if (config.preview) status(t("readOnly"));
  }
}

function editQuickAppearance(patch) {
  useQuickPreferences(patchPreferences(preferences, patch));
  if (patch.colorChanges) {
    $("quick-appearance").querySelector('[data-appearance-control="preset"]').value = preferences.preset;
  } else if (patch.preset !== undefined || patch.locale !== undefined) {
    syncQuickAppearance();
  }
  quickAppearance.revision++;
  if (config.preview) {
    quickAppearance.previewChanged = true;
    return;
  }
  quickAppearance.queued = queuedChanges(quickAppearance.queued, patch);
  quickAppearance.notice = "";
  paintQuickNotice();
  clearTimeout(quickAppearance.timer);
  if (patch.colorChanges) quickAppearance.timer = setTimeout(flushQuickAppearance, 180);
  else flushQuickAppearance();
}

async function flushQuickAppearance() {
  clearTimeout(quickAppearance.timer);
  if (!app.connected || quickAppearance.saving || !quickHasChanges()) return;
  const patch = quickAppearance.queued;
  quickAppearance.queued = {};
  quickAppearance.saving = true;
  try {
    const { settings } = await tool("save_colors", patch);
    if (!quickHasChanges()) {
      const changed = JSON.stringify(settings) !== JSON.stringify(preferences);
      if (changed) {
        useQuickPreferences(settings);
        syncQuickAppearance();
      }
      quickAppearance.notice = "saved";
    }
  } catch {
    quickAppearance.queued = queuedChanges(patch, quickAppearance.queued);
    quickAppearance.notice = "saveError";
  } finally {
    quickAppearance.saving = false;
    paintQuickNotice();
    if (quickAppearance.notice !== "saveError" && quickHasChanges()) flushQuickAppearance();
  }
}
