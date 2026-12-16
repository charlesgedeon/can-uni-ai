#!/usr/bin/env node
/* ------------------------------------------------------------------
   validate-data.js — check every CSV against datapackage.json

     node tools/validate-data.js

   datapackage.json (the Frictionless Data "Tabular Data Package" format)
   is the codebook: every table, every column, what it means and which
   values are allowed. This script checks the files against it:

     - the header has exactly the listed columns, in order
     - required cells are filled, enum cells use an allowed value,
       pattern cells match, integer/number cells are numbers
     - primary keys are unique, foreign keys point at real rows
     - tags.csv: a Yes has a quote and a URL
     - resources.csv and units.csv: faculty and department names match
       the Level
     - units.csv: an "Own guidance" unit links to its guidance

   Exits 1 if anything in data/ or history/ is wrong, so the check in
   .github/workflows/validate.yml fails. Problems in reports/ (machine
   output that's replaced every week) are printed as warnings only.
   No dependencies.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const pkg = JSON.parse(fs.readFileSync(path.join(L.ROOT, "datapackage.json"), "utf8"));
const tables = {};
const errors = [], warnings = [];

for (const res of pkg.resources) {
  const file = path.join(L.ROOT, res.path);
  const strict = !res.path.startsWith("reports/");
  const report = (msg) => (strict ? errors : warnings).push(`${res.path}: ${msg}`);
  if (!fs.existsSync(file)) { if (strict && res.schema.fields.some(f => f.constraints?.required)) report("missing file"); continue; }

  const text = fs.readFileSync(file, "utf8");
  const header = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0];
  const cols = Object.keys(L.parseCsv(header + "\nx\n")[0]);   // a dummy row, just to read the header
  const want = res.schema.fields.map(f => f.name);
  if (cols.join("|") !== want.join("|")) {
    const missing = want.filter(c => !cols.includes(c)), extra = cols.filter(c => !want.includes(c));
    report(`columns differ from datapackage.json` + (missing.length ? `; missing: ${missing.join(", ")}` : "") +
      (extra.length ? `; not in schema: ${extra.join(", ")}` : "") + (!missing.length && !extra.length ? "; same columns, different order" : ""));
  }
  const rows = L.parseCsv(text);
  tables[res.name] = rows;

  rows.forEach((row, i) => {
    const at = `row ${i + 2}`;
    for (const f of res.schema.fields) {
      const v = row[f.name] ?? "", c = f.constraints || {};
      if (c.required && !v) { report(`${at}: "${f.name}" is empty`); continue; }
      if (!v) continue;
      if (c.enum && !c.enum.includes(v)) report(`${at}: "${f.name}" is "${v}"; allowed: ${c.enum.filter(Boolean).join(" · ")}`);
      if (c.pattern && !new RegExp(c.pattern).test(v)) report(`${at}: "${f.name}" "${v.slice(0, 80)}" doesn't match the expected format`);
      if (f.type === "integer" && !/^-?\d+$/.test(v)) report(`${at}: "${f.name}" should be a whole number, is "${v}"`);
      if (f.type === "number" && !Number.isFinite(Number(v))) report(`${at}: "${f.name}" should be a number, is "${v}"`);
    }
  });

  const pk = res.schema.primaryKey;
  if (pk) {
    const seen = new Map();
    rows.forEach((row, i) => {
      const k = pk.map(c => row[c]).join(" | ");
      if (seen.has(k)) report(`row ${i + 2}: duplicate ${pk.join(" + ")} "${k}" (first at row ${seen.get(k)})`);
      else seen.set(k, i + 2);
    });
  }
}

for (const res of pkg.resources) {
  const rows = tables[res.name];
  if (!rows) continue;
  const strict = !res.path.startsWith("reports/");
  for (const fk of res.schema.foreignKeys || []) {
    const target = tables[fk.reference.resource];
    if (!target) continue;
    const keys = new Set(target.map(r => fk.reference.fields.map(c => r[c]).join(" | ")));
    rows.forEach((row, i) => {
      const k = fk.fields.map(c => row[c]).join(" | ");
      if (k.replace(/[ |]/g, "") && !keys.has(k))
        (strict ? errors : warnings).push(`${res.path}: row ${i + 2}: "${k}" is not in ${fk.reference.resource} (${fk.reference.fields.join(", ")})`);
    });
  }
}

(tables.tags || []).forEach((t, i) => {
  if (t.Value !== "Not found" && (!t["Evidence (quote)"] || !t.URL)) errors.push(`data/tags.csv: row ${i + 2}: a ${t.Value} needs a quote and a URL`);
});

// resources.csv and units.csv: the unit names go with the Level.
for (const tab of ["resources", "units"]) (tables[tab] || []).forEach((r, i) => {
  const at = `data/${tab}.csv: row ${i + 2}`;
  if (r.Level === "Institution" && (r["Faculty or School"] || r["Department or Program"]))
    errors.push(`${at}: an Institution row should leave "Faculty or School" and "Department or Program" blank`);
  if (r.Level === "Faculty or School" && !r["Faculty or School"]) errors.push(`${at}: a Faculty or School row needs the faculty's name`);
  if (r.Level === "Faculty or School" && r["Department or Program"]) errors.push(`${at}: a Faculty or School row should leave "Department or Program" blank`);
  if (r.Level === "Department or Program" && !r["Department or Program"]) errors.push(`${at}: a Department or Program row needs the department's or program's name`);
});

// units.csv: a unit with its own guidance says where it is.
(tables.units || []).forEach((u, i) => {
  if (u.Approach === "Own guidance" && !u["Own Guidance URL"]) errors.push(`data/units.csv: row ${i + 2}: an "Own guidance" unit needs its Own Guidance URL`);
  if (u.Approach === "Central only" && u["Own Guidance URL"]) errors.push(`data/units.csv: row ${i + 2}: a "Central only" unit shouldn't have an Own Guidance URL`);
});

warnings.forEach(w => console.log("warning  " + w));
errors.forEach(e => console.log("ERROR    " + e));
const n = Object.values(tables).reduce((s, r) => s + r.length, 0);
console.log(`\n${Object.keys(tables).length} tables, ${n} rows: ${errors.length} errors, ${warnings.length} warnings.`);
process.exit(errors.length ? 1 : 0);
