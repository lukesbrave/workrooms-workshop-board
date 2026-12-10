// node --test tests/workshop.test.mjs  — where the Workshop page puts each piece.
import test from "node:test";
import assert from "node:assert/strict";
import { workshopItems, emptyDoc } from "../plugin.js";

const now = Date.parse("2026-12-07T00:00:00Z");
const data = {
  cards: [
    { id: "a", title: "Garden idea", created: "2026-12-01" },
    { id: "b", title: "Explored idea" },
    { id: "c", title: "Parked idea", parked: true },
    { id: "d", title: "Let go idea" },
  ],
  pipeline: [
    { id: "p1", title: "Scripting", type: "youtube_long", status: "idea", since: "2026-12-01" },
    { id: "p2", title: "Waiting", type: "youtube_long", status: "waiting_for_luke", since: "2026-12-01" },
    { id: "p3", title: "Shooting", type: "youtube_long", status: "in_progress", since: "2026-12-01" },
    { id: "p4", title: "Review", type: "youtube_long", status: "for_review", since: "2026-12-01", youtube: "https://youtu.be/x" },
    { id: "p5", title: "Clip", type: "reel", status: "idea", parent: "p4", since: "2026-12-01" },
    { id: "p6", title: "Posted clip", type: "reel", status: "published", parent: "p4", since: "2026-12-01" },
    { id: "p7", title: "Fresh video", type: "youtube_long", status: "published", since: "2026-11-20" },
    { id: "p8", title: "Old video", type: "youtube_long", status: "published", since: "2026-09-01" },
    { id: "p9", title: "Scheduled", type: "youtube_long", status: "scheduled", since: "2026-12-05" },
    { id: "p10", title: "Unknown", type: "youtube_long", status: "weird" },
  ],
};
const doc = { ...emptyDoc(), pos: { d: { x: 0, y: 0, where: "gone" } }, chats: { b: { chat: "chat-b" } }, pending: { q1: { text: "Added on board\nmore", at: 1 } }, settings: { "learn:s2": { d: "added" } } };
const sug = { read: "2026-12-07", items: [{ id: "s1", title: "Suggested" }, { id: "s2", title: "Taken" }] };

test("each piece lands at its station", () => {
  const items = workshopItems(data, doc, sug, now);
  const at = Object.fromEntries(items.map((i) => [i.title, i.station]));
  assert.deepEqual(at, {
    "Garden idea": 0, "Explored idea": 1, "Added on board": 0, Scripting: 1, Waiting: 1, Shooting: 2, Review: 3,
    Clip: 4, "Fresh video": 7, Scheduled: 6, Suggested: 8,
  });
});

test("needs-you, types and what a click opens", () => {
  const items = workshopItems(data, doc, sug, now), by = Object.fromEntries(items.map((i) => [i.title, i]));
  assert.deepEqual(items.filter((i) => i.needs).map((i) => i.title).sort(), ["Review", "Suggested", "Waiting"]);
  assert.equal(by.Clip.type, "clip");
  assert.equal(by.Suggested.type, "lesson");
  assert.deepEqual(by["Explored idea"].open, { chat: "chat-b" });
  assert.deepEqual(by["Garden idea"].open, { garden: true });
  assert.deepEqual(by.Review.open, { link: "https://youtu.be/x" });
  assert.equal(by.Shooting.open, null);
});

test("empty or missing data never throws", () => {
  assert.deepEqual(workshopItems({}, emptyDoc(), null, now), []);
  assert.deepEqual(workshopItems({ cards: [] }, null, null, now), []);
});

import { watchersOf } from "../plugin.js";
test("explore watchers: valid pubkeys only, never the agent itself", () => {
  const a = "a".repeat(64), b = "b".repeat(64);
  assert.deepEqual(watchersOf({ settings: { explore: { watchers: [b, a, "x", null] } } }, a), [b]);
  assert.deepEqual(watchersOf({}, a), []);
});
