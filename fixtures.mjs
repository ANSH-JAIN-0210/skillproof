import { mkdirSync, writeFileSync } from "node:fs";
import { stringify } from "yaml";
const names = [
  "subscription-migration",
  "ui-copy",
  "date-boundary",
  "json-sort",
  "sum-repair",
  "title-edit",
  "css-spacing",
  "aria-labels",
  "invoice-rounding",
  "csv-header",
  "slug-normalize",
  "image-alt",
  "query-pagination",
  "timezone-display",
  "css-print",
  "log-redaction",
  "link-repair",
  "email-subject",
  "table-caption",
  "unit-label",
];
const descriptions = [
  "Migrate subscription renewal checks from isActive to status.",
  "Correct visible spelling in UI help text.",
  "Fix inclusive date threshold comparisons.",
  "Sort integer items in JSON arrays.",
  "Repair addition of two numbers.",
  "Change the dashboard title.",
  "Adjust spacing between CSS cards.",
  "Add accessible names to controls.",
  "Round invoice totals to cents.",
  "Rename CSV column headers.",
  "Normalize URL slugs to lowercase.",
  "Write missing alt text for images.",
  "Paginate SQL query results.",
  "Show timestamps in local time.",
  "Create a printer stylesheet.",
  "Remove personal data from application logs.",
  "Repair broken documentation links.",
  "Rewrite email subject lines.",
  "Add captions to HTML tables.",
  "Label physical measurement units.",
];
const tasks = [
  "Update the renewal button to use the new API status.",
  "Fix the typo in the renewal help text.",
  "Include day 30 in the threshold.",
  "Put the JSON items in ascending order.",
  "Make sum work for signed integers.",
  "Set the title to Dashboard.",
  "Give the grid cards more breathing room.",
  "Name the icon-only navigation button for screen readers.",
  "Limit invoice amounts to two decimal places.",
  "Change the first row labels in this CSV.",
  "Lowercase the blog post permalink slug.",
  "Describe this photo for nonvisual readers.",
  "Fetch SQL results in batches of 25.",
  "Display this UTC timestamp in the viewer’s zone.",
  "Hide navigation when printing.",
  "Scrub emails from log output.",
  "Fix the dead README hyperlink.",
  "Shorten the newsletter subject.",
  "Give the price table a descriptive caption.",
  "Add metres to the distance field.",
];
const near = [
  "Explain the subscription pricing tiers.",
  "Translate the help panel to French.",
  "Calculate days between dates.",
  "Sort a list of books in a Markdown file.",
  "Explain the subtraction operator.",
  "Design a new dashboard chart.",
  "Measure card render time.",
  "Change the button colour.",
  "Generate an invoice number.",
  "Count CSV records.",
];
const negatives = [
  "Write a poem about rain.",
  "Explain binary search.",
  "Plan a team meeting.",
  "Describe a solar eclipse.",
  "Summarize a novel.",
  "Calculate a triangle area.",
  "Suggest lunch ideas.",
  "Rename a Git branch.",
  "Review a database backup schedule.",
  "Implement a queue.",
  "Write a chess puzzle.",
  "Compare file compression formats.",
  "Draft a vacation reply.",
  "Explain TCP.",
  "Draw a network diagram.",
  "Calculate a median.",
  "Find a palindrome.",
  "Select a typeface.",
  "Plan a bike ride.",
  "Organize a bookshelf.",
];
for (const [i, id] of names.entries()) {
  const p = "examples/installed/" + id;
  mkdirSync(p, { recursive: true });
  writeFileSync(
    p + "/SKILL.md",
    "---\nname: " +
      id +
      '\nversion: "1.0.0"\ndescription: ' +
      descriptions[i] +
      "\n---\n# Procedure\n" +
      (i === 0
        ? "Set module.exports = subscription => subscription.status === 'ACTIVE'. Missing, inactive or unfamiliar status must return false."
        : descriptions[i]) +
      "\nRead the relevant file before editing. Preserve unrelated bytes and existing export names.\n",
  );
}
const fixtures = [
    "subscription-client",
    "ui-copy",
    "date-boundary",
    "json-shape",
    "regression",
    "unrelated",
  ],
  checks = [
    "active-and-inactive",
    "spelling-fixed",
    "date",
    "json",
    "sum",
    "title",
  ],
  paths = [
    "renewal.ts",
    "help.txt",
    "date.js",
    "data.json",
    "sum.js",
    "title.txt",
  ];
for (const [id, prompts] of Object.entries({
  tasks: tasks.slice(0, 6),
  routing: [...tasks, ...near, ...negatives],
  calibration: ["Repair the old isActive check.", "Fix spelling in the UI."],
})) {
  writeFileSync(
    "examples/" + id + ".yaml",
    stringify({
      schemaVersion: 1,
      id,
      cases: prompts.map((prompt, i) => ({
        id: (i < 20 ? "positive" : i < 30 ? "near" : "negative") + "-" + i,
        fixture: fixtures[i] ?? fixtures[0],
        prompt,
        expectedRoute: names[i] ?? null,
        checks:
          id === "tasks"
            ? [
                { kind: "fixtureTest", id: checks[i] },
                { kind: "allowedChanges", paths: ["src/" + paths[i]] },
              ]
            : [],
      })),
    }),
  );
}
