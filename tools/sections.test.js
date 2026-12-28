/* node --test tools/sections.test.js — markup copied in shape from real pages. */
const test = require("node:test");
const assert = require("node:assert");
const L = require("./lib");
const { findSections, whereIs } = require("./sections");
const at = (html, quote) => whereIs(quote, L.htmlToText(html), findSections(html));

test("tab whose aria-controls names itself (McMaster)", () => {
  const h = `<nav role="tablist"></nav><div role="tablist">
    <a id="t1" data-toggle="tab" href="#c1" role="tab" aria-controls="t1" aria-selected="true">Overview</a>
    <a id="t2" data-toggle="tab" href="#c2" role="tab" aria-controls="t2" aria-selected="false">Resources</a></div>
    <div id="c1" role="tabpanel"><p>Shown first</p></div>
    <div id="c2" role="tabpanel"><h2>Supports</h2><p>We <b>design</b> work&shy;shops, l’équipe</p></div>`;
  assert.deepEqual(at(h, "We design"), { hidden: "under the “Resources” tab", heading: "Supports" });
  assert.deepEqual(at(h, "Shown first"), { hidden: "", heading: "" });
});

test("toggle blocks with the same name are told apart by the heading above (Simon Fraser)", () => {
  const h = ["Teaching", "Staff"].map((t, i) => `<h3>${t} Task Force</h3><div class="toggle item${i}"><p>Members</p></div>
    <div class="toggleContent item${i}"><p>Person ${i}</p></div>`).join("");
  assert.equal(at(h, "Person 1").hidden, "in the collapsed section “Members”, below the heading “Staff Task Force”");
});

test("details, open accordions, and a quote that is also in plain view", () => {
  const h = `<details><summary>More</summary><p>Closed text</p><p>Twice</p></details><details open><summary>Now</summary><p>Open text</p></details>
    <button aria-expanded="false" aria-controls="x">FAQ</button><div id="x"><p>Answer</p></div><p>Twice</p>`;
  assert.equal(at(h, "Closed text").hidden, "in the collapsed section “More”");
  assert.equal(at(h, "Open text").hidden, "");
  assert.equal(at(h, "Answer").hidden, "in the collapsed section “FAQ”");
  assert.equal(at(h, "Twice").hidden, "");
  assert.equal(at(h, "Not there").hidden, "");
});
