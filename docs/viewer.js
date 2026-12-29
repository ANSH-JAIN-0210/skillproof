import { samples, display } from "./report.js";
const $ = (q) => document.querySelector(q);
export function el(tag, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
export function box(cls, ...children) {
  const node = el("div", "", cls);
  node.append(...children);
  return node;
}
export function badge(text, color = "") {
  return el("span", text, "badge " + color);
}
export function summary(label, title, emphasis, description, right) {
  const headline = el("div", title, "heroTitle");
  headline.append(el("b", emphasis));
  $("#overview").replaceChildren(
    box("", el("div", label, "kicker"), headline, el("p", description)),
    right,
  );
}
export function figures(items) {
  return box(
    "figures",
    ...items.map(([value, name]) =>
      box("figure", el("b", value), el("span", name)),
    ),
  );
}
export function status(text, link) {
  const node = $("#status");
  node.replaceChildren(el("span", text));
  if (link) {
    const a = el("a", link[0]);
    a.href = link[1];
    node.append(a);
  }
}
export function explorer(title, rows, filters, render, empty) {
  const search = el("input");
  search.type = "search";
  search.placeholder = "Search " + title.toLowerCase();
  search.setAttribute("aria-label", search.placeholder);
  const select = el("select");
  select.setAttribute("aria-label", "Filter " + title.toLowerCase());
  for (const [id, label] of filters) {
    const opt = el("option", label);
    opt.value = id;
    select.append(opt);
  }
  const count = el("span", "", "muted");
  const list = box("scroll");
  const detail = box("panel detail");
  detail.id = "detail";
  detail.tabIndex = -1;
  const panel = box(
    "panel",
    box(
      "panelHead",
      box("smallrow", el("h2", title), count),
      box("toolbar", search, select),
    ),
    list,
  );
  $("#workspace").replaceChildren(box("grid", panel, detail));
  let active;
  function choose(item, button, move) {
    active = item;
    for (const b of list.children)
      b.setAttribute("aria-pressed", String(b === button));
    detail.replaceChildren(render(item));
    if (move && matchMedia("(max-width:850px)").matches) {
      detail.focus({ preventScroll: true });
      detail.scrollIntoView({ block: "start" });
    }
  }
  function update() {
    const q = search.value.trim().toLowerCase();
    const filtered = rows.filter(
      (x) =>
        (!select.value || x.kind === select.value) &&
        [x.title, x.subtitle, x.label, x.search]
          .join(" ")
          .toLowerCase()
          .includes(q),
    );
    count.textContent = filtered.length + " / " + rows.length;
    list.replaceChildren();
    if (!filtered.length) {
      list.append(
        el(
          "p",
          rows.length ? "No matches. Try another filter." : empty,
          "empty",
        ),
      );
      detail.replaceChildren(
        el(
          "p",
          rows.length
            ? "Clear the search or select All to see results."
            : empty,
          "muted",
        ),
      );
      return;
    }
    for (const item of filtered) {
      const button = el("button", "", "row");
      button.append(
        box("title", el("span", item.title), el("small", item.subtitle)),
        badge(item.label, item.color),
      );
      button.onclick = () => choose(item, button, true);
      list.append(button);
    }
    const idx = Math.max(0, filtered.indexOf(active));
    choose(filtered[idx], list.children[idx], false);
  }
  search.oninput = select.onchange = update;
  update();
  return detail;
}
export function diagnostics(report) {
  if (!report.diagnostics?.length) return;
  const d = el("details", "", "panel section");
  d.append(el("summary", "Diagnostics · " + report.diagnostics.length));
  for (const msg of report.diagnostics) d.append(el("p", msg));
  $("#workspace").append(d);
}
export function raw(value) {
  const d = el("details");
  d.append(
    el("summary", "View JSON"),
    el("pre", JSON.stringify(value, null, 2), "box"),
  );
  return d;
}
const buttons = [...document.querySelectorAll("[data-sample]")];
let serial = 0;
function render(report, index, name) {
  if (report.schemaVersion !== 1 || !report.counts) throw Error();
  $("#workspace").replaceChildren();
  $("#error").textContent = "";
  $("#source").textContent = name || samples[index].label;
  display(report, index);
  diagnostics(report);
  buttons.forEach((b, j) =>
    b.setAttribute("aria-pressed", String(index === j)),
  );
}
function fail() {
  $("#error").textContent =
    "Could not open this report. Choose a valid JSON report for this tool under 5 MB.";
}
async function open(index) {
  const id = ++serial;
  try {
    const response = await fetch(samples[index].file);
    if (!response.ok) throw Error();
    const report = await response.json();
    if (id === serial) render(report, index);
  } catch {
    if (id === serial) fail();
  }
}
buttons.forEach((button, index) => (button.onclick = () => open(index)));
$("input[type=file]").onchange = async (event) => {
  const id = ++serial;
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 5000000) throw Error();
    const report = JSON.parse(await file.text());
    if (id === serial) render(report, -1, "Local · " + file.name);
  } catch {
    if (id === serial) fail();
  } finally {
    event.target.value = "";
  }
};
$("#theme").onclick = () => {
  const dark = document.documentElement.classList.toggle("dark");
  $("#theme").setAttribute("aria-pressed", String(dark));
};
open(0);
