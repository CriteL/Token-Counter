"use strict";

const trendPageSize = 12;
let trendModelOptions = "";

function updateTrend(patch) {
  Object.assign(app.trend, { threadId: "", offset: 0, turnOffset: 0 }, patch);
  refresh();
}

function trendDay(value, formatter = dayLabels) {
  return formatter.format(new Date(value + "T00:00:00Z"));
}

function trendTitle(thread) {
  if (!thread.auxiliary) return conversationTitle(thread);
  return t("backgroundUsage") + " · " + (thread.title || thread.id.slice(-6));
}

function dailyChart(data) {
  const section = element("section", "card trend-card");
  const header = element("div", "trend-header");
  const summary = element("div");
  summary.append(element("h2", "", t("periodTotal")), bigNumber(data.total));
  header.append(summary);
  if (data.peak) {
    const peak = button("", () => updateTrend({ date: data.peak.date }));
    peak.classList.add("trend-peak");
    peak.append(element("span", "dim", t("peak")), element("strong", "", trendDay(data.peak.date)),
      element("span", "number", number(data.peak.total) + " tokens"));
    header.append(peak);
  }

  const chart = element("div", "trend-chart");
  chart.id = "daily-chart";
  chart.style.setProperty("--days", data.days.length);
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", t("dailyUsage"));
  const max = data.peak?.total || 1;
  const buttons = data.days.map(({ date, total }, index) => {
    const day = button("", () => updateTrend({ date }));
    day.className = "trend-day";
    day.dataset.trendDay = date;
    day.setAttribute("aria-pressed", String(data.date === date));
    day.tabIndex = data.date === date ? 0 : -1;
    label(day, trendDay(date) + " · " + number(total) + " tokens");
    const track = element("span", "trend-track");
    const bar = element("span", "trend-bar");
    bar.dataset.empty = String(total === 0);
    bar.style.setProperty("--fraction", String(100 * total / max) + "%");
    track.setAttribute("aria-hidden", "true");
    track.append(bar);
    const marker = data.days.length < 8 || index % 5 === 0 || index === data.days.length - 1
      ? trendDay(date, compactDays) : "";
    const tick = element("span", "trend-tick", marker);
    tick.setAttribute("aria-hidden", "true");
    day.append(track, tick);
    chart.append(day);
    return day;
  });
  buttons.forEach((day, index) => {
    day.addEventListener("keydown", event => {
      const target = {
        ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(buttons.length - 1, index + 1),
        Home: 0, End: buttons.length - 1,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      buttons[target].focus();
      updateTrend({ date: data.days[target].date });
    });
  });
  const picker = element("label", "trend-picker");
  const input = element("input", "control");
  input.type = "date";
  input.id = "trend-date";
  input.required = true;
  input.min = data.days[0].date;
  input.max = data.days.at(-1).date;
  input.value = data.date;
  input.addEventListener("change", () => { if (input.validity.valid) updateTrend({ date: input.value }); });
  picker.append(element("span", "", t("selectDate")), input);
  section.append(header, chart, picker);
  return section;
}

function trendPagination(offset, shown, count, action) {
  return paging(offset + 1, offset + shown, count,
    () => action(Math.max(0, offset - trendPageSize)), () => action(offset + trendPageSize));
}

function dayConversationList(data) {
  const stack = element("section", "stack");
  stack.append(element("h2", "", t("dayThreads")));
  if (!data.threads.length) {
    stack.append(element("p", "card dim", t("noDayUsage")));
    return stack;
  }
  const list = element("div", "thread-list");
  for (const thread of data.threads) {
    const selected = data.selectedThread?.id === thread.id;
    const row = button("", () => {
      app.trend.threadId = selected ? "" : thread.id;
      app.trend.turnOffset = 0;
      refresh();
    });
    row.className = "trend-thread";
    row.dataset.trendThread = thread.id;
    row.setAttribute("aria-expanded", String(selected));
    if (selected) row.setAttribute("aria-controls", "trend-turns");
    const heading = element("span", "trend-thread-name");
    heading.append(element("strong", "", trendTitle(thread)), modelTags(thread.usage));
    row.append(heading, element("strong", "number", number(thread.usage.total)));
    list.append(row);
  }
  stack.append(list);
  if (data.threadCount > trendPageSize) {
    stack.append(trendPagination(app.trend.offset, data.threads.length, data.threadCount,
      offset => updateTrend({ offset })));
  }
  return stack;
}

function dayTurnList(thread, open) {
  const section = element("section", "stack trend-turns");
  section.id = "trend-turns";
  const heading = element("div");
  heading.append(element("h2", "", t("dayTurns")), element("p", "dim", trendTitle(thread)));
  const list = element("div", "thread-list");
  for (const turn of thread.turns) {
    const title = turn.id === null ? t("unassignedTurn") : turnTitle(turn);
    list.append(disclosure("trend-turn-" + thread.id + "-" + turn.id, title, turn.usage, open));
  }
  section.append(heading, list);
  if (thread.turnCount > trendPageSize) {
    section.append(trendPagination(app.trend.turnOffset, thread.turns.length, thread.turnCount, offset => {
      app.trend.turnOffset = offset;
      refresh();
    }));
  }
  const whole = button(t("conversation"), () => {
    app.manual = thread.id;
    app.historyOffset = 0;
    switchView("conversation");
  });
  whole.classList.add("link-control");
  section.append(whole);
  return section;
}

function renderTrends(data, open) {
  const active = document.activeElement;
  const oldChart = $("daily-chart");
  const dateChanged = oldChart?.querySelector('[aria-pressed="true"]')?.dataset.trendDay !== data.date;
  const options = [...new Set([app.trend.model, ...data.models])].filter(Boolean);
  const signature = JSON.stringify([preferences.locale, options, app.trend.model]);
  if (signature !== trendModelOptions) {
    trendModelOptions = signature;
    selectOptions($("trend-model"), [["", t("allModels")], ...options.map(model => [
      model, model === "未知模型" ? t("unknownModel") : model,
    ])], app.trend.model);
  }

  const top = element("div", "stack");
  top.append(dailyChart(data), totalCard(trendDay(data.date), data.usage, data.timeZone));
  $("top").replaceChildren(top);
  const chart = $("daily-chart");
  const days = [...chart.querySelectorAll("[data-trend-day]")];
  const selected = days.find(button => button.dataset.trendDay === data.date);
  if (dateChanged && selected) chart.scrollLeft = selected.offsetLeft - chart.clientWidth / 2 + selected.offsetWidth / 2;
  else if (oldChart) chart.scrollLeft = oldChart.scrollLeft;
  if (active?.dataset.trendDay) days.find(button => button.dataset.trendDay === active.dataset.trendDay)?.focus({ preventScroll: true });
  if (active?.id === "trend-date") $("trend-date").focus({ preventScroll: true });

  const details = element("div", "trend-details");
  details.append(dayConversationList(data));
  if (data.selectedThread) details.append(dayTurnList(data.selectedThread, open));
  $("list").replaceChildren(details);
  if (active?.dataset.trendThread) {
    [...details.querySelectorAll("[data-trend-thread]")].find(button =>
      button.dataset.trendThread === active.dataset.trendThread)?.focus({ preventScroll: true });
  }
}
