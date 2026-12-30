import {
  el,
  box,
  summary,
  figures,
  status,
  explorer,
  raw,
  badge,
} from "./viewer.js";
import { prompts } from "./prompts.js";
export const samples = [
  { file: "tasks.json", label: "Live evaluation · 3 repeats" },
  { file: "routing.json", label: "Live routing · 3 repeats" },
  { file: "simulation.json", label: "Simulation · Replay adapter" },
];
const names = [
  "Renewal status",
  "Help text spelling",
  "Date threshold",
  "JSON sorting",
  "Signed addition",
  "Dashboard title",
];
const kinds = {
  retained: ["Retained", "good"],
  gains: ["Gain", "good"],
  regressions: ["Regression", "bad"],
  persistent: ["Both failed", "bad"],
  incomplete: ["Incomplete", "warn"],
};
const pct = (x) =>
  x == null ? "—" : Number(x).toFixed(1).replace(/\.0$/, "") + "%";
const source = [
  "View benchmark ↗",
  "https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52654835481",
];
function bar(label, value) {
  const fill = box("fill" + (label === "Baseline" ? " other" : ""));
  fill.style.width = Math.max(0, Math.min(100, Number(value))) + "%";
  return box(
    "",
    box("smallrow", el("span", label), el("b", pct(value))),
    box("track", fill),
  );
}
function arm(name, a) {
  const outcome = a.pass === null ? "Incomplete" : a.pass ? "Passed" : "Failed";
  const info = box(
    "box",
    el("h3", name),
    badge(outcome, a.pass === null ? "warn" : a.pass ? "good" : "bad"),
  );
  info.append(el("p", a.selected?.join(", ") || "No skill selected"));
  if (a.error) info.append(el("p", "Check · " + a.error, "muted"));
  if (a.tokens != null)
    info.append(
      el(
        "p",
        a.tokens + " tokens · " + (a.ms / 1000).toFixed(1) + " s",
        "muted",
      ),
    );
  for (const event of a.events)
    info.append(
      el(
        "code",
        event === "preserved_line_ending"
          ? "Preserved original line ending"
          : event,
      ),
      el("br"),
    );
  return info;
}
function tasks(r, index) {
  const c = r.counts;
  const group = new Map();
  for (const p of r.pairs) {
    if (!group.has(p.id)) group.set(p.id, []);
    group.get(p.id).push(p);
  }
  const rows = [...group].map(([id, pairs]) => {
    const kind = pairs.every((p) => p.category === pairs[0].category)
      ? pairs[0].category
      : "mixed";
    const [label, color] = kinds[kind] ?? ["Mixed", "warn"];
    return {
      title: index === 0 ? (names[Number(id.split("-").pop())] ?? id) : id,
      subtitle:
        pairs.length +
        " " +
        (pairs.length === 1 ? "pair" : "pairs") +
        " · " +
        id,
      label,
      color,
      kind,
      pairs,
    };
  });
  const delta =
    r.delta == null
      ? "—"
      : (r.delta > 0 ? "+" : "") + r.delta.toFixed(1) + " pp";
  summary(
    r.simulation
      ? "Simulated results"
      : r.complete
        ? "Measured outcomes"
        : "Incomplete run",
    "",
    delta + " in pass rate",
    r.simulation
      ? "Replay data illustrates the scoring rules. No model ran."
      : group.size +
          " distinct tasks · " +
          c.valid +
          " valid pairs · " +
          c.incomplete +
          " incomplete",
    box(
      "",
      bar("Baseline", r.baseline),
      bar("With candidate", r.candidate),
      box(
        "smallrow",
        el("span", c.gains + " gains"),
        el("span", c.regressions + " regressions"),
        el("span", c.persistent + " both failed"),
      ),
    ),
  );
  status(
    (r.identity?.catalogId ?? "Candidate") +
      " · " +
      (r.simulation ? "Replay" : r.settings.model) +
      " · " +
      r.settings.repeat +
      " repeat" +
      (r.settings.repeat === 1 ? "" : "s"),
    index === 0 ? source : null,
  );
  explorer(
    "Tasks",
    rows,
    [
      ["", "All outcomes"],
      ...Object.entries(kinds).map(([id, v]) => [id, v[0]]),
      ["mixed", "Mixed"],
    ],
    (item) => {
      const detail = box(
        "",
        el("div", "Paired comparison", "kicker"),
        el("h2", item.title),
        badge(item.label, item.color),
      );
      if (index === 0)
        detail.append(el("p", prompts.tasks[item.pairs[0].id], "muted"));
      if (
        index === 0 &&
        item.pairs[0].id === "positive-1" &&
        r.settings.editor === "preserve-single-line-text-endings-v1"
      ) {
        detail.append(
          el(
            "p",
            "The validator checks the entire help file, including the final newline. Both arms use the same plain-text editor.",
            "muted",
          ),
        );
      }
      const show = (p) =>
        box(
          "columns",
          arm("Baseline", p.baseline),
          arm("Candidate", p.candidate),
        );
      const panel = show(item.pairs[0]);
      if (item.pairs.length > 1) {
        const select = el("select");
        select.setAttribute("aria-label", "Select repeat");
        item.pairs.forEach((p, i) => {
          const option = el(
            "option",
            "Repeat " + (i + 1) + " · " + kinds[p.category][0],
          );
          option.value = i;
          select.append(option);
        });
        select.onchange = () =>
          panel.replaceChildren(
            ...show(item.pairs[Number(select.value)]).children,
          );
        detail.append(box("toolbar", select));
      }
      detail.append(panel, raw(item.pairs));
      return detail;
    },
    "No paired tasks",
  );
  const notes = box("panel section", el("h2", "Run details"));
  if (!r.simulation)
    notes.append(
      el(
        "p",
        "Mean difference per valid pair · " +
          (r.meanTokenDelta == null
            ? "Unknown"
            : Math.round(r.meanTokenDelta) + " tokens") +
          " · " +
          (r.meanMsDelta == null
            ? "Unknown"
            : (r.meanMsDelta / 1000).toFixed(1) + " seconds"),
      ),
      el(
        "p",
        "Open Routing to see selection accuracy across the full inventory.",
        "muted",
      ),
    );
  notes.append(raw(r));
  document.querySelector("#workspace").append(notes);
}
function routing(r, index) {
  const metrics = r.routing;
  const groups = new Map();
  for (const item of r.observations) {
    if (!groups.has(item.id)) groups.set(item.id, []);
    groups.get(item.id).push(item);
  }
  const rows = [...groups]
    .map(([id, items]) => {
      const first = items[0];
      const kinds = items.map((x) =>
        x.selected === null
          ? "Unknown"
          : (x.selected[0] ?? null) === x.expected
            ? "Correct"
            : !x.expected
              ? "False activation"
              : !x.selected.length
                ? "Missed"
                : "Wrong skill",
      );
      const label = kinds.every((k) => k === kinds[0]) ? kinds[0] : "Mixed";
      return {
        title:
          index === 1
            ? prompts.routing[id]
            : (first.expected ?? "No skill expected"),
        subtitle:
          (first.expected ?? "No skill expected") +
          " · " +
          items.length +
          " observations",
        label,
        kind: label,
        color: label === "Correct" ? "good" : "warn",
        items,
        search: items.map((x) => x.selected).join(" "),
      };
    })
    .sort(
      (a, b) => Number(a.kind === "Correct") - Number(b.kind === "Correct"),
    );
  summary(
    "Selection accuracy",
    "",
    pct(metrics.accuracy == null ? null : 100 * metrics.accuracy),
    metrics.correct +
      " of " +
      metrics.total +
      " observed choices correct across " +
      groups.size +
      " prompts. " +
      metrics.unknown +
      " unknown.",
    figures([
      [metrics.missed, "Missed"],
      [metrics.falseActivations, "False activations"],
      [metrics.wrong, "Wrong skill"],
    ]),
  );
  status(
    r.settings.model +
      " · " +
      r.settings.repeat +
      " repeats · " +
      r.observations.length +
      " attempts",
    index === 1 ? source : null,
  );
  explorer(
    "Prompts",
    rows,
    [
      ["", "All decisions"],
      ...[
        "Correct",
        "Missed",
        "False activation",
        "Wrong skill",
        "Unknown",
        "Mixed",
      ].map((x) => [x, x]),
    ],
    (x) => {
      const detail = box(
        "",
        el("div", x.items[0].id, "kicker"),
        el("h2", x.title),
        badge(x.label, x.color),
        el("p", "Expected · " + (x.items[0].expected ?? "No skill"), "muted"),
      );
      for (const [i, item] of x.items.entries())
        detail.append(
          box(
            "smallrow",
            el("p", "Repeat " + (i + 1)),
            el(
              "code",
              item.selected === null
                ? "Unknown"
                : item.selected.join(", ") || "No skill selected",
            ),
          ),
        );
      detail.append(raw(x.items));
      return detail;
    },
    "No routing observations",
  );
}
function inspection(r) {
  summary(
    "Static inspection",
    "",
    r.candidate.id,
    r.candidate.description,
    figures([
      [r.counts.installed, "Installed"],
      [r.counts.identical, "Identical"],
      [r.counts.excluded, "Excluded"],
    ]),
  );
  status(r.mode + " · Similarity reflects description overlap.");
  const rows = r.matches.map((x) => ({
    title: x.id,
    subtitle: x.shared.join(", ") || "No shared terms",
    kind: x.identical ? "duplicate" : x.duplicateName ? "name" : "similar",
    label: x.identical
      ? "Identical"
      : x.duplicateName
        ? "Name collision"
        : "RRF " + x.rrf.toFixed(3),
    color: x.identical || x.duplicateName ? "warn" : "",
    match: x,
  }));
  explorer(
    "Matches",
    rows,
    [
      ["", "All matches"],
      ["duplicate", "Identical"],
      ["name", "Name collision"],
      ["similar", "Similarity"],
    ],
    ({ match: x }) =>
      box(
        "",
        el("h2", x.id),
        el("p", x.next),
        el(
          "p",
          "BM25 " +
            x.bm25.toFixed(2) +
            " · Cosine " +
            (x.cosine?.toFixed(3) ?? "Unavailable"),
        ),
        raw(x),
      ),
    "No installed skills found.",
  );
}
export function display(r, index) {
  if (Array.isArray(r.matches) && r.candidate) return inspection(r);
  if (
    !Array.isArray(r.pairs) ||
    !r.settings ||
    !r.routing ||
    !Array.isArray(r.observations)
  )
    throw Error();
  if (r.pairs.length) return tasks(r, index);
  routing(r, index);
}
