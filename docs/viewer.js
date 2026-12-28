const impact = false,
  $ = (q) => document.querySelector(q),
  buttons = [...document.querySelectorAll("button")];
const el = (tag, text = "", cls = "") => {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
};
let sample, local;
function render(r, filter = 0) {
  if (
    r.schemaVersion !== 1 ||
    !r.counts ||
    !Array.isArray(impact ? r.findings : r.pairs)
  )
    throw Error();
  const c = r.counts,
    metrics = impact
      ? [
          [c.changes, "API changes"],
          [c.reads, "Template reads"],
          [c.confirmed, "Confirmed"],
        ]
      : [
          [c.valid, "Valid pairs"],
          [c.gains, "Gains"],
          [c.regressions, "Regressions"],
        ];
  $("#metrics").replaceChildren(
    ...metrics.map(([num, label]) => {
      const d = el("div", label);
      d.prepend(el("b", num));
      return d;
    }),
  );
  $("#status").textContent =
    (r.complete ? "" : "Incomplete · ") +
    (impact
      ? r.findings.length
        ? "Expand a field to trace the dependency"
        : "No outstanding reads found in this scan"
      : (r.simulation ? "Simulation · " : "") +
        (r.baseline ?? "—") +
        "% baseline → " +
        (r.candidate ?? "—") +
        "% candidate · " +
        c.incomplete +
        " incomplete");
  const list = $("#list");
  list.replaceChildren();
  const rows = impact
    ? r.findings
    : r.pairs.filter(
        (p) =>
          !filter || p.category === (filter === 1 ? "gains" : "regressions"),
      );
  for (const [idx, x] of rows.slice(0, 300).entries()) {
    const d = el("details"),
      s = el("summary");
    s.append(
      el("span", impact ? x.field : x.id),
      el("code", impact ? x.method + " " + x.route : x.category, "tag"),
    );
    d.append(s);
    if (impact) {
      const path = el("ol");
      for (const h of x.evidence) {
        const li = el("li", h.role);
        li.append(
          el("code", h.span.file + ":" + h.span.line + ":" + h.span.column),
        );
        path.append(li);
      }
      d.append(el("small", x.confidence + " · " + x.client), path);
      d.open = idx === 0;
    } else
      for (const key of ["baseline", "candidate"]) {
        const a = x[key];
        d.append(
          el(
            "p",
            key +
              " · " +
              (a.pass === null ? "Incomplete" : a.pass ? "Passed" : "Failed") +
              " · " +
              (a.events || []).join(" → "),
          ),
        );
      }
    list.append(d);
  }
  if (impact && !rows.length)
    for (const x of r.changes) list.append(el("p", x.field + " · " + x.kind));
}
function fail() {
  $("#metrics").replaceChildren();
  $("#list").replaceChildren();
  $("#status").textContent =
    "Cannot read this report. Choose a valid SkillProof JSON file.";
}
async function choose(j) {
  try {
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", k === j));
    if (impact) {
      render(await (await fetch(j ? "repair.json" : "breaking.json")).json());
    } else {
      sample ??= await (await fetch("simulation.json")).json();
      render(local || sample, j);
    }
  } catch {
    fail();
  }
}
buttons.forEach((b, j) => (b.onclick = () => choose(j)));
$("input").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f || f.size > 5000000) throw Error();
    const r = JSON.parse(await f.text());
    render(r);
    local = r;
    buttons.forEach((b) => b.setAttribute("aria-pressed", "false"));
  } catch {
    fail();
  }
};
choose(0);
