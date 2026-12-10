// node --test tests/handoff.test.mjs  — which drags the Workshop board allows, and what they leave behind.
import test from "node:test";
import assert from "node:assert/strict";
import { workshopItems, emptyDoc, dropRule, brief } from "../plugin.js";

const data = {
  pipeline: [{ id: "s1", title: "Shot video", type: "youtube_long", status: "in_progress", since: "2026-12-01", script: "https://scripts.example/s1" }],
  live: {
    youtube: [{ id: "yt1", title: "Out", at: "2026-12-05", url: "https://youtu.be/a", thumb: "https://i.ytimg.com/vi/a/mqdefault.jpg" }],
    social: [{ id: "post:1", title: "Reel", status: "posted", at: "2026-12-05", brand: "bravebrand", platforms: ["instagram"], links: [] }],
    edits: [
      { id: "cut:e1", title: "Long edit", who: "Otto", clip: false, rendered: true, at: "2026-12-08", brand: "bravebrand", url: "https://edit.example/#/p/e1" },
      { id: "cut:c1", title: "A clip", who: "Otto", clip: true, rendered: false, at: "2026-12-08", brand: "bravebrand", url: "https://edit.example/#/p/c1" },
    ],
  },
};
const now = Date.parse("2026-12-10T00:00:00Z");
const byId = (items) => Object.fromEntries(items.map((x) => [x.id, x]));

test("allowed and refused drops", () => {
  const it = byId(workshopItems(data, emptyDoc(), null, now));
  assert.deepEqual(dropRule(it.s1, 3), { ok: true, kind: "edit" });
  assert.equal(dropRule(it.s1, 4).ok, false);
  assert.equal(dropRule(it.s1, 1).ok, false, "backwards");
  assert.match(dropRule(it.s1, 1).why, /forward/);
  assert.deepEqual(dropRule(it["cut:e1"], 4), { ok: true, kind: "clips" });
  assert.match(dropRule(it["cut:e1"], 5).why, /Lock/);
  assert.match(dropRule(it["cut:c1"], 5).why, /clips don't go/);
  assert.equal(dropRule(it.yt1, 6).ok, false);
  assert.match(dropRule(it["post:1"], 7).why, /live/);
  assert.deepEqual(dropRule(it.s1, 2), { ok: false, why: "" });
});

test("a locked long edit can go to Package; moves place cards and block repeats", () => {
  const doc = { ...emptyDoc(), locks: { "cut:e1": { on: true } }, moves: {
    s1: { to: 3, kind: "edit", chat: "ch-edit" },
    "clips:cut:e1": { to: 4, kind: "clips", chat: "ch-clips", at: "2026-12-09" },
  } };
  const it = byId(workshopItems(data, doc, null, now));
  assert.equal(it["cut:e1"].locked, true);
  assert.deepEqual(dropRule(it["cut:e1"], 5), { ok: true, kind: "package" });
  assert.match(dropRule(it["cut:e1"], 4).why, /already/);
  assert.equal(it.s1.station, 3);
  assert.equal(it.s1.handed, "edit");
  assert.deepEqual(it.s1.open, { chat: "ch-edit" });
  assert.equal(dropRule(it.s1, 4).ok, false);
  const clips = it["clips:cut:e1"];
  assert.equal(clips.station, 4);
  assert.deepEqual(clips.open, { chat: "ch-clips" });
});

test("briefs go to the right agent and ask for a plan first", () => {
  const it = byId(workshopItems(data, emptyDoc(), null, now));
  const e = brief("edit", it.s1);
  assert.match(e.name, /^✂️ Edit · Shot video/);
  assert.match(e.text, /recording is in Cutline/);
  assert.match(e.text, /edit plan, not cuts/);
  assert.match(e.text, /scripts\.example/);
  assert.equal(e.agent.slice(0, 8), "81c09ef8");
  const p = brief("package", { ...it["cut:e1"], locked: true });
  assert.equal(p.agent.slice(0, 8), "6b990127");
  assert.match(p.text, /project e1/);
  assert.match(brief("clips", it["cut:e1"]).text, /edit\.example/);
});

test("removed cards leave the board; ideas let go the garden's way", () => {
  const doc = { ...emptyDoc(), settings: { "hide:cut:c1": { on: true }, "hide:yt1": { on: false } } };
  const it = byId(workshopItems(data, doc, null, now));
  assert.equal(it["cut:c1"], undefined);
  assert.ok(it.yt1);
});

test("published videos carry a short stats line", async () => {
  const { statLine } = await import("../plugin.js");
  assert.equal(statLine({ views: 8991, vs: 1.81, age: 17 }), "9k views · 1.81× typical");
  assert.equal(statLine({ views: 686, age: 3 }), "686 views · day 3");
  assert.equal(statLine({ views: 1647 }), "1.6k views");
  assert.equal(statLine(null), "");
});

test("a packaged edit goes on to Publish, once", () => {
  const doc = { ...emptyDoc(), locks: { "cut:e1": { on: true } }, moves: { "cut:e1": { to: 5, kind: "package", chat: "ch-pkg" } } };
  const it = byId(workshopItems(data, doc, null, now));
  assert.equal(it["cut:e1"].station, 5);
  assert.deepEqual(dropRule(it["cut:e1"], 6), { ok: true, kind: "publish" });
  const b = brief("publish", it["cut:e1"]);
  assert.ok(b.same);
  assert.match(b.text, /UNLISTED/);
  assert.match(b.text, /127\.0\.0\.1:4747\/api\/projects\/e1\/youtube/);
  const doc2 = { ...doc, moves: { "cut:e1": { to: 6, kind: "publish", chat: "ch-pkg" } } };
  const it2 = byId(workshopItems(data, doc2, null, now));
  assert.equal(it2["cut:e1"].station, 6);
  assert.match(dropRule(it2["cut:e1"], 7).why, /on its way|forward|station|board/);
});
