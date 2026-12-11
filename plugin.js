// Workshop board: every piece of BraveBrand content as a card in the column of the station it is at
// (Idea garden, Script desk, Shoot, Edit, Clips, Package, Publish, Learn).
// Reads three Canvases: the board data (cards, Content OS pipeline, and `live`: YouTube, Social studio posts and
// Cutline edits, written by content-workshop tools/live-feed.py), the shared layout the Idea garden also writes,
// and Learn's suggestions. Dragging a card one station forward briefs the next desk in a new chat (after a
// 10-second Undo); the move and edit locks are kept in the shared layout (`moves`, `locks`), so the Idea garden
// plugin and every device agree.

export const inject = ["react", "pages", "relay", "navigation"];

const BOARD = "15621d03-a4b1-4409-8ced-b8abc1e125d3";
const LAYOUT = "73e784e1-45f9-4a52-ba64-0f1395914ca1";
const SUGGEST = "e9974f46-e6a3-451a-a830-855e53b33845";
const AGENT = "3b6b757e0baac9dfd36139e318c060869a121444d4852fce55faa17bcb1940ec";
const OTTO = "81c09ef87e22b91a293e65e164871389d48fef845148e0ce905ef4cfc4e3d5ef";
const PACKAGE_DESK = "6b99012791eefb0287acf73e04ddcf66ab387bbe725c70624ee51e0f68dc00d4";
const LANES = [["data", "From your data"], ["remake", "Remake a winner"], ["outside", "From outside"]];
const KEY = "bravebrand.idea-garden.layout.1"; // version 1: this device only
const KEY2 = "bravebrand.idea-garden.layout.2";

export const agentOf = (doc) => {
  const a = ((doc.settings || {}).explore || {}).agent;
  return /^[0-9a-f]{64}$/.test(a || "") ? a : AGENT;
};
/** Agents that also join every new Explore chat to follow it (e.g. the Traffic manager): layout settings.explore.watchers. */
export const watchersOf = (doc, agent) => {
  const w = ((doc.settings || {}).explore || {}).watchers;
  return (Array.isArray(w) ? w : []).filter((x) => /^[0-9a-f]{64}$/.test(x || "") && x !== agent).slice(0, 4);
};

export function parseCards(text) {
  const raw = JSON.parse(String(text).replace(/^\s*```(?:json)?\s*/, "").replace(/\s*```\s*$/, ""));
  if (!raw || !Array.isArray(raw.cards)) throw new Error("The board data has no cards in it.");
  return raw.cards.filter((c) => c && typeof c.id === "string" && typeof c.title === "string");
}

/** Learn's suggestions Canvas, or null when it is missing or not in a form this version knows. Never throws. */
export function parseSuggestions(text) {
  try {
    const d = JSON.parse(String(text).replace(/^\s*```(?:json)?\s*/, "").replace(/\s*```\s*$/, ""));
    if (!d || d.v !== 1 || !Array.isArray(d.suggestions)) return null;
    const lanes = LANES.map(([k]) => k);
    const items = d.suggestions
      .filter((x) => x && typeof x.id === "string" && x.id && typeof x.title === "string" && x.title.trim())
      .map((x) => ({
        id: x.id, title: x.title.trim(), lane: lanes.includes(x.lane) ? x.lane : "data",
        type: x.type === "essay" || x.type === "demo" ? x.type : "", why: typeof x.why === "string" ? x.why : "",
        verified: x.verified !== false, evidence: typeof x.evidence === "string" ? x.evidence : "",
        subtype: typeof x.subtype === "string" ? x.subtype.trim().slice(0, 30) : "",
      }));
    return { read: typeof d.read === "string" ? d.read : "", summary: typeof d.summary === "string" ? d.summary.trim() : "", items };
  } catch { return null; }
}
/** "2026-12-07" as "7 Dec 2026"; anything else as given. */
export const niceDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? `${+m[3]} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m[2] - 1]} ${m[1]}` : s || "an unknown date";
};
/** What Luke chose for one suggestion: "added", "dismissed" or null. */
/** A Learn suggestion as idea text, the same words the Idea garden writes when it adds one. */
export const learnText = (x, read) =>
  [x.title, x.why, `From Learn (station 8), read of ${read || "unknown date"}.${x.evidence ? ` Evidence: ${x.evidence};` : ""} bets in content-workshop/stations/8-learn/LEDGER.md.`]
    .filter(Boolean).join("\n\n");

export const decisionOf = (doc, id) => {
  const d = (((doc && doc.settings) || {})[`learn:${id}`] || {}).d;
  return d === "added" || d === "dismissed" ? d : null;
};

const PARTS = ["pos", "groups", "chats", "pending", "notes", "settings", "moves", "locks"];
export const emptyDoc = () => ({ v: 3, pos: {}, groups: {}, chats: {}, pending: {}, notes: {}, settings: {}, moves: {}, locks: {} });
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
/** Newest change to each entry wins; equal times pick the same side on every device. */
export function merge(a, b) {
  const out = emptyDoc();
  for (const part of PARTS) {
    const A = isObj(a && a[part]) ? a[part] : {}, B = isObj(b && b[part]) ? b[part] : {};
    for (const id of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) {
      const x = isObj(A[id]) ? A[id] : null, y = isObj(B[id]) ? B[id] : null;
      if (!x || !y) { if (x || y) out[part][id] = x || y; continue; }
      const tx = x.t || 0, ty = y.t || 0;
      out[part][id] = tx !== ty ? (tx > ty ? x : y) : stable(x) >= stable(y) ? x : y;
    }
  }
  return out;
}
export const stable = (x) => (isObj(x) ? "{" + Object.keys(x).sort().map((k) => JSON.stringify(k) + ":" + stable(x[k])).join(",") + "}" : JSON.stringify(x) || "null");
export const parseDoc = (text) => {
  const d = JSON.parse(text);
  if (!isObj(d) || (d.v !== 2 && d.v !== 3)) throw new Error("The saved board is in a form this version doesn't know. Update the plugin.");
  return merge(emptyDoc(), d);
};
/** Ideas added on the board itself, as cards: the title is the first line, the words are kept exactly. */
export const ownIdeas = (doc) =>
  Object.entries((doc && doc.pending) || {})
    .filter(([, q]) => q && !q.done && typeof q.text === "string" && q.text.trim())
    .map(([id, q]) => {
      const first = q.text.trim().split("\n")[0];
      return { id, title: first.length > 90 ? first.slice(0, 87) + "…" : first, words: q.text, kind: "unsorted", own: true };
    });
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, x) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch {} };

/** A version-1 layout on this device, as entries any newer change replaces. */
export function fromV1(old) {
  const d = emptyDoc();
  if (!isObj(old)) return d;
  for (const [id, p] of Object.entries(old.pos || {})) if (isObj(p)) d.pos[id] = { x: p.x, y: p.y, g: p.g || null, where: p.where || "canvas", t: 2 };
  for (const g of old.groups || []) d.groups[g.id] = { name: g.name, t: 2 };
  for (const [id, chat] of Object.entries(old.chats || {})) if (typeof chat === "string") d.chats[id] = { chat, t: 2 };
  return d;
}

/** Keeps cards and layout current for one connection; tells `changed` when either moves. */
export function createStore(session, scope, changed) {
  const key = `${KEY2}:${scope}`;
  const local = read(key);
  let doc = merge(emptyDoc(), local || fromV1(read(`${KEY}:${scope}`)));
  let remote = "", cards = null, cardsRev = "", sug = null, sugRev = "", status = "", closed = false, pushing = false, again = false, timer, retry = 2000, loaded = false, pulling = null, failing = 0, drawn = "";
  const self = {
    doc: () => doc,
    cards: () => cards,
    suggestions: () => sug,
    status: () => status,
    /** Set one entry (stamped now) and save soon. */
    set(part, id, value) {
      doc[part][id] = { ...value, t: Math.max(Date.now(), ((doc[part][id] || {}).t || 0) + 1) };
      keep();
    },
    /** Give a card its first place. Weak: any real change replaces it. */
    place(id, value) {
      if (!doc.pos[id]) { doc.pos[id] = { ...value, t: 1 }; keep(); }
    },
    pull() {
      return (pulling = pulling || pullOnce().finally(() => { pulling = null; }));
    },
    dispose() { closed = true; clearTimeout(timer); write(key, doc); },
  };
  const keep = () => { write(key, doc); schedule(3000); };
  function schedule(ms) {
    if (closed || !loaded) return;
    clearTimeout(timer);
    timer = setTimeout(push, ms);
  }
  const say = (s) => { if (status !== s) { status = s; if (!closed) changed(); } };
  async function pullOnce() {
    try {
      // Suggestions are extra: if their Canvas can't be read, the board carries on without them.
      const [c, l, g] = await Promise.all([session.canvas.read(BOARD), session.canvas.read(LAYOUT), session.canvas.read(SUGGEST).catch(() => undefined)]);
      if (closed) return;
      if (l) {
        const merged = merge(doc, parseDoc(l.content));
        remote = stable(parseDoc(l.content));
        doc = merged;
      }
      loaded = true;
      if (!c) throw new Error("The board has no ideas in it yet.");
      if (c.id !== cardsRev) { cards = parseCards(c.content); cardsRev = c.id; }
      if (g !== undefined) {
        const rev = g ? g.id : "";
        if (rev !== sugRev) { sug = g ? parseSuggestions(g.content) : null; sugRev = rev; }
      }
      write(key, doc);
      if (stable(doc) !== remote) schedule(3000);
      // A save can land even when Workrooms reported it as failed; once the shared copy matches, nothing is waiting.
      else { failing = 0; if (status.startsWith("Not synced")) status = ""; }
      status = status.startsWith("Couldn't load") ? "" : status;
      // Draw again only when something on the board is different: a full redraw every poll made dragging stutter.
      const seen = stable(doc) + "\n" + cardsRev + "\n" + sugRev + "\n" + status;
      if (seen !== drawn) { drawn = seen; changed(); }
    } catch (e) {
      if (!closed) say(`Couldn't load the latest. ${(e && e.message) || e}`);
      if (!cards) throw e;
    }
  }
  async function push() {
    if (closed) return;
    if (pushing) { again = true; return; }
    pushing = true;
    try {
      const head = await session.canvas.read(LAYOUT);
      if (closed) return;
      if (head) doc = merge(doc, parseDoc(head.content));
      // Workrooms refuses two saves of one Canvas in the same second: wait instead of counting it as a failure.
      if (head && head.created_at * 1000 > Date.now() - 1100) { pushing = false; again = false; return schedule(1200); }
      const body = stable(doc);
      if (!head || stable(parseDoc(head.content)) !== body) {
        try {
          await session.canvas.save(LAYOUT, body, head ? head.id : undefined);
        } catch (e) {
          // Workrooms gives up waiting for the relay's receipt, or a later read picks another copy, though the save
          // often landed all the same: look before calling it a failure.
          const now = await session.canvas.read(LAYOUT).catch(() => null);
          if (!now || stable(parseDoc(now.content)) !== body) throw e;
        }
      }
      remote = body;
      retry = 2000;
      failing = 0;
      write(key, doc);
      say("");
    } catch (e) {
      // A conflict or a slow relay: what changed is kept on this device and tried again, quietly.
      // Say so only when nothing has got through for over a minute.
      failing = failing || Date.now();
      if (Date.now() - failing > 60000) say(`Not synced yet. ${(e && e.message) || e}`);
      retry = Math.min(60000, retry * 2);
      again = false;
      schedule(retry);
    } finally {
      pushing = false;
      if (again) { again = false; schedule(500); }
    }
  }
  return self;
}


/* ---------- The workshop: every piece of content as a card in the column of the station it's at. ---------- */

export const STATIONS = [
  ["idea", "Idea garden"], ["script", "Script desk"], ["shoot", "Shoot"], ["edit", "Edit"],
  ["clips", "Clips"], ["package", "Package"], ["publish", "Publish"], ["learn", "Learn"], ["suggest", "Suggestions"],
];
export const DOT = {
  idea: ["#0E7A45", "Idea"], long: ["#3D8BFF", "Long video"], clip: ["#F2B705", "Clip or post"],
  thumb: ["#EB86C7", "Thumbnails"], lesson: ["#FF8A00", "Learn suggestion"],
  edit: ["#A78BFA", "Edit in Cutline"], reel: ["#FF5C8A", "Reel or post"],
};
// Content OS card status -> station (see content-workshop/AGENTS.md, Stations).
const AT = {
  idea: 1, waiting_for_luke: 1, ready_to_shoot: 2, in_progress: 2, ready_to_edit: 3, for_review: 3, revision: 3,
  ready_to_post: 5, angles: 5, scheduled: 6, published: 7,
};
const NEEDS = new Set(["waiting_for_luke", "for_review"]);
const LEARN_DAYS = 45;

/** Every dot: { id, title, station, type, needs, since, open }. `open` says what a click opens. */
export function workshopItems(data, doc, sug, now = Date.now()) {
  const out = [], pos = (doc && doc.pos) || {}, chats = (doc && doc.chats) || {};
  const live = (id) => { const p = pos[id]; return !p || (!p.into && (p.where || "canvas") === "canvas"); };
  const chatOf = (id) => (chats[id] && chats[id].chat) || null;
  const idea = (id, title, created) => {
    if (!live(id)) return;
    const chat = chatOf(id);
    // An idea being explored in its own chat is at the script desk.
    out.push({ id, title, station: chat ? 1 : 0, type: "idea", needs: false, since: created || "", open: chat ? { chat } : { garden: true } });
  };
  for (const c of (data && data.cards) || []) if (!c.parked || (pos[c.id] && pos[c.id].where === "canvas")) idea(c.id, c.title, c.created);
  for (const c of ownIdeas(doc)) idea(c.id, c.title, "");
  for (const p of (data && data.pipeline) || []) {
    const kid = !!p.parent;
    let st = kid ? (p.status === "published" || p.status === "scheduled" ? -1 : 4) : AT[p.status];
    if (st === undefined || st < 0) continue;
    const since = Date.parse(p.since || "");
    if (st === 7 && (isNaN(since) || now - since > LEARN_DAYS * 864e5)) continue;
    const link = p.youtube || p.script || p.link || "";
    out.push({ id: p.id, title: p.title, station: st, type: kid ? (p.type === "thumbnail" ? "thumb" : "clip") : "long", needs: NEEDS.has(p.status), since: p.since || "", open: link ? { link } : null, status: p.status });
  }
  if (sug) for (const x of sug.items) if (!decisionOf(doc, x.id)) out.push({ id: "learn:" + x.id, title: x.title, station: 8, type: "lesson", needs: true, since: sug.read || "", open: { garden: true }, why: x.why || "", evidence: x.evidence || "", lane: x.lane || "", sid: x.id, raw: x, read: sug.read || "" });
  // What's really out and really being cut (tools/live-feed.py): YouTube, Social studio, Cutline. Truer than the cards,
  // so a published card is dropped when the live list has published videos.
  const feed = data && data.live;
  if (feed) {
    const yt = Array.isArray(feed.youtube) ? feed.youtube : [];
    if (yt.length) for (let i = out.length - 1; i >= 0; i--) if (out[i].status === "published") out.splice(i, 1);
    for (const v of yt) out.push({ id: v.id, title: v.title, station: 7, type: "long", needs: false, since: v.at, open: { link: v.url }, status: "published", thumb: v.thumb, wide: true, brand: "bravebrand", live: true, stats: v.stats || null });
    for (const p of Array.isArray(feed.social) ? feed.social : [])
      out.push({ id: p.id, title: p.title, station: 6, type: "reel", needs: false, since: p.at, open: p.links && p.links[0] ? { link: p.links[0].url } : null,
        status: p.status === "scheduled" ? "scheduled" : "posted", thumb: p.thumb || null, brand: p.brand, platforms: p.platforms || [], when: p.at, live: true });
    for (const e of Array.isArray(feed.edits) ? feed.edits : [])
      out.push({ id: e.id, title: e.title, station: e.clip ? 4 : 3, type: e.clip ? "clip" : "edit", needs: false, since: e.at, open: { link: e.url },
        status: e.rendered ? "exported" : "editing", thumb: e.thumb || null, brand: e.brand, who: e.who, project: e.project || "", cut: e.id.replace(/^cut:/, "") });
  }
  // Removed from the board by Luke (settings "hide:<id>"): only the board forgets them; nothing is deleted at the source.
  const settings = (doc && doc.settings) || {};
  for (let k = out.length - 1; k >= 0; k--) if ((settings["hide:" + out[k].id] || {}).on) out.splice(k, 1);
  // Handoffs made by dragging (doc.moves) and edits Luke has locked (doc.locks).
  const moves = (doc && doc.moves) || {}, locks = (doc && doc.locks) || {};
  for (const it of out.slice()) {
    if (locks[it.id] && locks[it.id].on) it.locked = true;
    const m = moves[it.id];
    if (m && m.chat && typeof m.to === "number" && m.to > it.station) {
      it.station = m.to; it.handed = m.kind; it.open = { chat: m.chat }; it.who = m.kind === "package" || m.kind === "publish" ? "Package desk" : "Otto"; it.needs = false; it.live = false;
    }
    const c = moves["clips:" + it.id];
    if (c && c.chat) {
      it.clipsAsked = true;
      out.push({ id: "clips:" + it.id, title: `Clips from ${it.title}`, station: 4, type: "clip", needs: false, since: c.at || "", open: { chat: c.chat }, handed: "clips", who: "Otto", brand: it.brand });
    }
  }
  return out.filter((it) => !(settings["hide:" + it.id] || {}).on);
}

/** May `it` be dropped on station `to`? `kind` names the handoff; `why` says why not (empty: say nothing). */
export function dropRule(it, to) {
  const from = it.station;
  if (to === from) return { ok: false, why: "" };
  if (it.live) return { ok: false, why: "This one is live on YouTube or Social studio, so it stays where it really is." };
  if (from === 5 && to === 6 && it.handed === "package") return it.cut ? { ok: true, kind: "publish" } : { ok: false, why: "This card has no Cutline edit to send." };
  if (it.handed) return { ok: false, why: it.handed === "publish" ? "Already on its way to YouTube. Open the card to see its chat." : "Already handed over. Open the card to see its chat." };
  if (to < from) return { ok: false, why: "Cards only move forward. Tell the desk in its chat what needs redoing." };
  if (to === 5 && (it.type === "clip" || it.type === "reel" || it.type === "thumb")) return { ok: false, why: "Package is for long-form YouTube videos, so clips don't go there." };
  if (from === 2 && to === 3 && it.type === "long") return { ok: true, kind: "edit" };
  if (from === 3 && to === 4 && it.type === "edit") return it.clipsAsked ? { ok: false, why: "Otto already has the clips for this one." } : { ok: true, kind: "clips" };
  if (from === 3 && to === 5 && it.type === "edit") return it.locked ? { ok: true, kind: "package" } : { ok: false, why: "Lock the edit first (the lock on its card): only a finished long-form edit goes to Package." };
  if (from === 5 && to === 6) return { ok: false, why: "Only a locked edit the Package desk has packaged goes to YouTube." };
  return { ok: false, why: to === from + 1 ? "That handoff isn't on the board yet." : "One station at a time." };
}

/** The chat a handoff opens: its name, who is briefed, the first message and the chat's Canvas. */
export function brief(kind, it) {
  const t = it.title || "Untitled";
  const link = it.open && it.open.link ? it.open.link : "";
  if (kind === "edit") {
    const text = `The shoot for "${t}" is done and the recording is in Cutline (look for the newest "Recording …" project).${link ? ` Script and notes: ${link}` : ""}\n\nStart with your edit plan, not cuts. Read the whole transcript first, then give me:\n1. The structure you propose, with timestamps\n2. What to cut and why (dead air, repeats, tangents)\n3. Where the hook and the payoff are\n4. Anything you're unsure of\n\nWait for my go before you cut. (Edit plan first: content-workshop AGENTS.md.)`;
    return { name: `✂️ Edit · ${t}`, agent: OTTO, who: "Otto", text, canvas: `# Edit · ${t}\n\nHanded over from the Workshop board.\n\n${text}\n` };
  }
  if (kind === "clips") {
    const text = `Cut clips from "${t}": ${link}\n\nFirst a short list of the moments you'd pull, with timestamps and why each works as a reel. Wait for my go before you cut.`;
    return { name: `🎬 Clips · ${t}`, agent: OTTO, who: "Otto", text, canvas: `# Clips · ${t}\n\n${text}\n` };
  }
  if (kind === "publish") {
    const text = `Luke approved uploading "${t}" to YouTube as UNLISTED (dropped on Publish in the Workshop board). Use the title he picked, the description from your DESCRIPTION.md with all its links, and the chosen thumbnail:\nPOST http://127.0.0.1:4747/api/projects/${it.cut}/youtube {"title", "description", "tags", "thumbnail": "<path to the JPEG/PNG, under 2 MB>"}\nIt stays unlisted: never ask for public. Check GET on the same address until it says done, then post the YouTube Studio link here so Luke can look it over and make it public himself. If he hasn't picked the title or thumbnail yet, ask him first and don't upload.`;
    return { name: "", agent: PACKAGE_DESK, who: "the Package desk", text, canvas: "", same: true };
  }
  const text = `Package "${t}" for YouTube. The locked edit is in Cutline: ${link}${it.cut ? ` (project ${it.cut}; read the transcript there)` : ""}\n\nSame as the Long Way: titles across angles first, then the thumbnail brief and description once I've picked.`;
  return { name: `📦 Package · ${t}`, agent: PACKAGE_DESK, who: "the Package desk", text, canvas: `# Package · ${t}\n\n${text}\n` };
}

const ST_ICON = {
  idea: '<path d="M-4 7h8M-3 10h6M0-10a7 7 0 0 0-4 12.7V5h8V2.7A7 7 0 0 0 0-10z"/>',
  script: '<path d="M5-9l4 4-11 11h-4v-4z"/><path d="M2-6l4 4"/>',
  shoot: '<rect x="-10" y="-6" width="14" height="12" rx="2"/><path d="M4-2l6-4v12l-6-4z"/>',
  edit: '<circle cx="-6" cy="6" r="3"/><circle cx="6" cy="6" r="3"/><path d="M-4 4L8-9M4 4L-8-9"/>',
  clips: '<rect x="-9" y="-9" width="18" height="18" rx="3"/><path d="M-3-4l7 4-7 4z"/>',
  package: '<rect x="-10" y="-8" width="20" height="16" rx="2"/><circle cx="-4" cy="-2" r="2"/><path d="M-10 6l6-5 5 4 3-2 6 5"/>',
  publish: '<path d="M10-10L-10-2l7 3 3 7z"/><path d="M10-10L-3 1"/>',
  learn: '<path d="M-10 9h20M-7 9V2M-2 9V-3M3 9V-7M8 9V-1"/>',
  suggest: '<path d="M0-10l2.6 6.2L9-3.2l-5 4.4L5.6 8 0 4.6-5.6 8-4 1.2-9-3.2l6.4-.6z"/>',
};
// One colour per station (column header and its count), so the line reads left to right at a glance.
export const ST_COL = ["#34C77B", "#8B7CFF", "#FF6B6B", "#F2B705", "#FF8A00", "#EB86C7", "#3D8BFF", "#2EC4B6", "#9FD8B4"];
// Who has a piece at each station: [name, initials, colour]. Ideas still in the garden are Luke's.
export const ST_WHO = [["Luke", "L", "#BDDDF0"], ["Script desk", "SD", "#8B7CFF"], ["Luke", "L", "#BDDDF0"], ["Otto", "O", "#F2B705"],
  ["Otto", "O", "#F2B705"], ["Package desk", "PD", "#EB86C7"], ["Luke", "L", "#BDDDF0"], ["Learn", "Le", "#2EC4B6"], ["Learn", "Le", "#2EC4B6"]];
const WB_CSS = `
.wb{position:relative;width:100%;height:100%;min-height:70vh;display:flex;flex-direction:column;color:var(--text-standard);background:var(--surface-base);font-family:"BB Geist","Inter Variable",system-ui,sans-serif;font-size:13.5px}
.wb *{box-sizing:border-box}
.wb-top{display:flex;align-items:center;gap:14px;padding:14px 22px;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent)}
.wb-top b{font-size:12px;letter-spacing:.16em;text-transform:uppercase;font-weight:600}
.wb-top .sub{color:var(--text-subtle);font-size:12.5px}
.wb-top .sp{flex:1}
.wb-key{display:none;gap:14px;flex-wrap:wrap;color:var(--text-subtle);font-size:12px}.wb-key span{display:flex;align-items:center;gap:6px}.wb-key i{width:8px;height:8px;border-radius:2px}
.wb-cols{flex:1;min-height:0;display:flex;gap:10px;padding:14px 16px 16px;overflow-x:auto;overflow-y:hidden}
.wb-col{flex:0 0 268px;display:flex;flex-direction:column;min-height:0;border-radius:12px;background:color-mix(in srgb,currentColor 3.5%,var(--surface-base))}
.wb-ch{display:flex;align-items:center;gap:8px;padding:11px 12px 9px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:600}
.wb-ch svg{width:18px;height:18px;flex:none}.wb-ch svg *{fill:none;stroke:var(--c);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.wb-ch .n{color:var(--text-subtle);font-weight:500;letter-spacing:0}
.wb-ch .need{margin-left:auto;background:#BDDDF0;color:#16314C;border-radius:99px;padding:1px 8px;font-size:11px;letter-spacing:0;text-transform:none}
.wb-ch::after{content:"";position:absolute}
.wb-bar{height:3px;margin:0 12px 8px;border-radius:3px;background:var(--c)}
.wb-list{flex:1;min-height:0;overflow-y:auto;padding:2px 8px 10px;display:flex;flex-direction:column;gap:8px}
.wb-empty{color:var(--text-subtle);font-size:12.5px;padding:6px 6px}
.wb-card{flex:none;text-decoration:none;position:relative;text-align:left;font:inherit;color:inherit;width:100%;border:1px solid color-mix(in srgb,currentColor 9%,transparent);background:var(--surface-panel);border-radius:10px;padding:10px 11px 9px 11px;cursor:pointer;display:grid;gap:8px;overflow:hidden;transition:border-color .12s,transform .12s}
.wb-card:hover,.wb-card:focus-visible{border-color:color-mix(in srgb,currentColor 24%,transparent);outline:none;transform:translateY(-1px)}
.wb-card.needs{box-shadow:0 0 0 1.5px #BDDDF0 inset}
.wb-t{font-size:13.5px;line-height:1.35;font-weight:500;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;padding-right:26px}
.wb-av{position:absolute;top:9px;right:9px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:9.5px;font-weight:700;color:#16314C;background:var(--a)}
.wb-f{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--text-subtle)}
.wb-chip{display:inline-flex;align-items:center;gap:5px;border-radius:6px;padding:2px 7px;background:color-mix(in srgb,currentColor 7%,transparent);color:var(--text-subtle)}
.wb-chip i{display:none}
.wb-chip.you{background:#BDDDF0;color:#16314C}
.wb-img{display:block;width:calc(100% + 22px);margin:-10px -11px 0 -11px;aspect-ratio:16/9;object-fit:cover;background:color-mix(in srgb,currentColor 8%,transparent)}
.wb-row{display:flex;gap:10px;align-items:flex-start}.wb-rc{flex:1;min-width:0;display:grid;gap:8px;align-content:start}
.wb-mini{flex:none;width:64px;aspect-ratio:16/9;border-radius:5px;object-fit:cover;background:color-mix(in srgb,currentColor 8%,transparent)}
.wb-mini.tall{width:36px;aspect-ratio:9/16}
.wb-card.has-img .wb-t{padding-right:0}.wb-card.has-img .wb-av{top:auto;bottom:9px}
.wb-chip.brand{background:color-mix(in srgb,#C9A227 22%,transparent);color:color-mix(in srgb,#C9A227 70%,var(--text-standard))}
.wb-seg{display:flex;gap:2px;background:color-mix(in srgb,currentColor 6%,transparent);border-radius:8px;padding:2px}
.wb-seg button{font:inherit;font-size:12px;border:0;background:transparent;color:var(--text-subtle);padding:4px 10px;border-radius:6px;cursor:pointer}
.wb-seg button.on{background:var(--surface-panel);color:var(--text-standard)}
.wb-col.drop-ok{box-shadow:0 0 0 2px var(--c) inset;background:color-mix(in srgb,var(--c) 10%,var(--surface-base))}
.wb-col.drop-no{box-shadow:0 0 0 2px color-mix(in srgb,currentColor 18%,transparent) inset;opacity:.7}
.wb-card.dragging{opacity:.45}
.wb-lock{display:inline-grid;place-items:center;width:22px;height:20px;border-radius:5px;cursor:pointer;color:var(--text-subtle);background:color-mix(in srgb,currentColor 6%,transparent)}
.wb-lock svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.wb-lock:hover{color:var(--text-standard)}.wb-lock.on{color:#16314C;background:#9FD8B4}
.wb-chip.locked{background:color-mix(in srgb,#9FD8B4 25%,transparent);color:color-mix(in srgb,#9FD8B4 70%,var(--text-standard))}
.wb-toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;max-width:min(560px,90%);padding:10px 12px 10px 16px;border-radius:10px;background:var(--surface-panel);border:1px solid color-mix(in srgb,currentColor 14%,transparent);box-shadow:0 8px 28px rgba(0,0,0,.35);font-size:13px;z-index:5}
.wb-toast[hidden]{display:none}
.wb-toast button{font:inherit;font-size:12.5px;font-weight:600;border:0;border-radius:7px;padding:5px 11px;cursor:pointer;background:#BDDDF0;color:#16314C;flex:none}
.wb-col.extra{margin-left:14px;background:transparent;border:1.5px dashed color-mix(in srgb,currentColor 14%,transparent)}
.wb-zoom{display:flex;align-items:center;gap:2px;background:color-mix(in srgb,currentColor 6%,transparent);border-radius:8px;padding:2px}
.wb-zoom button{font:inherit;font-size:15px;line-height:1;border:0;background:transparent;color:var(--text-standard);width:26px;height:24px;border-radius:6px;cursor:pointer}
.wb-zoom button:hover{background:var(--surface-panel)}.wb-zoom .z{font-size:11.5px;color:var(--text-subtle);min-width:38px;text-align:center}
.wb-pop{position:absolute;inset:0;z-index:6;display:grid;place-items:center;padding:24px;background:rgba(0,0,0,.45);backdrop-filter:blur(2px)}
.wb-pop[hidden]{display:none}
.wb-sheet{position:relative;width:min(520px,100%);max-height:100%;overflow:auto;border-radius:16px;background:var(--surface-panel);border:1px solid color-mix(in srgb,currentColor 12%,transparent);box-shadow:0 20px 60px rgba(0,0,0,.45)}
.wb-hero{background:#000;display:grid;place-items:center}.wb-hero img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
.wb-hero.tall img{width:auto;height:300px;aspect-ratio:9/16}
.wb-sheet .x{all:unset;box-sizing:border-box;position:absolute;top:10px;right:10px;z-index:1;width:30px;height:30px;min-width:30px;padding:0;margin:0;border-radius:50%;display:grid;place-items:center;cursor:pointer;background:rgba(0,0,0,.55);color:#fff}
.wb-sheet .x svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round}
.wb-sheet .x:hover{background:rgba(0,0,0,.75)}.wb-sheet .x:focus-visible{outline:2px solid #BDDDF0}
.wb-sb{padding:18px 20px 20px;display:grid;gap:12px}
.wb-st{display:flex;align-items:center;gap:7px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;color:var(--c)}
.wb-st svg{width:16px;height:16px}.wb-st svg *{fill:none;stroke:var(--c);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.wb-ht{display:flex;gap:14px;align-items:flex-start}.wb-ht img{flex:none;width:112px;aspect-ratio:16/9;object-fit:cover;border-radius:8px}.wb-ht img.tall{width:64px;aspect-ratio:9/16}
.wb-sb h2{flex:1;margin:0;font-size:20px;line-height:1.25;font-weight:600;padding-right:24px}
.wb-facts{display:flex;flex-wrap:wrap;gap:6px}.wb-facts span{font-size:12px;color:var(--text-subtle);background:color-mix(in srgb,currentColor 7%,transparent);border-radius:6px;padding:3px 8px}
.wb-line{display:flex;gap:4px}.wb-line i{flex:1;height:5px;border-radius:3px;background:color-mix(in srgb,currentColor 10%,transparent)}
.wb-line i.done{background:color-mix(in srgb,var(--c) 45%,transparent)}.wb-line i.here{background:var(--c);box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 30%,transparent)}
.wb-sb p{margin:0;font-size:13.5px;line-height:1.5}.wb-sb p.ev{color:var(--text-subtle);font-size:12.5px}
.wb-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.wb-stats div{border-radius:10px;padding:10px 12px;background:color-mix(in srgb,currentColor 6%,transparent);display:grid;gap:2px}
.wb-stats b{font-size:20px;font-weight:650;letter-spacing:-.01em}.wb-stats span{font-size:12px;color:var(--text-subtle)}
.wb-stats small{font-size:11px;color:var(--text-subtle);opacity:.8}
.wb-stats .up b{color:#5BD08A}.wb-stats .down b{color:#F58078}
.wb-acts{display:flex;flex-wrap:wrap;gap:8px}
.wb-acts a,.wb-acts button{font:inherit;font-size:13px;font-weight:600;text-decoration:none;border-radius:9px;padding:8px 13px;cursor:pointer;border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:transparent;color:var(--text-standard)}
.wb-acts .main{background:#BDDDF0;color:#16314C;border-color:transparent}
.wb-acts .rm{margin-left:auto;color:#F58078;border-color:color-mix(in srgb,#F58078 35%,transparent)}
.wb-acts .go{background:var(--c);color:#16314C;border-color:transparent}
.wb-why{color:var(--text-subtle)!important;font-size:12.5px!important}
.wb-note{position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:10px;padding:24px;color:var(--text-subtle)}
`;
const STATUS_WORDS = {
  idea: "Idea, not scripted yet", waiting_for_luke: "Waiting on you", ready_to_shoot: "Ready to shoot", in_progress: "Being shot or made",
  ready_to_edit: "Ready to edit", for_review: "Cut ready for your review", revision: "Being revised", ready_to_post: "Ready to post",
  angles: "Titles and angles", scheduled: "Scheduled", published: "Published", posted: "Posted",
  editing: "In Cutline", exported: "Exported",
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const kfmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + "k" : String(n)).replace(".0", "");
/** One line for a published video's card: views, and how that compares with the typical video of its type. */
export function statLine(st) {
  if (!st || st.views == null) return "";
  const vs = st.vs != null ? ` · ${st.vs}× typical` : st.age != null && st.age < 7 ? ` · day ${st.age}` : "";
  return `${kfmt(st.views)} views${vs}`;
}
const ago = (s) => { const t = Date.parse(s || ""); if (isNaN(t)) return ""; const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? "today" : d === 1 ? "1 day" : `${d} days`; };

/** Draws the board in `root`: one column per station, one card per piece. `open(item)` runs on click. */
/** `hooks.handoff(item, kind)` briefs the next desk (a promise of the chat id); `hooks.lock(item, on)` marks an edit locked. */
export function mountBoard(root, open, hooks = {}) {
  root.innerHTML = `<div class="wb-top"><b>The workshop</b><span class="sub"></span><span class="sp"></span><div class="wb-zoom" role="group" aria-label="Card size"><button type="button" data-z="-1" aria-label="Smaller">−</button><span class="z"></span><button type="button" data-z="1" aria-label="Bigger">+</button></div><div class="wb-key"></div><div class="wb-seg" role="group" aria-label="Whose work"><button type="button" data-b="all">All</button><button type="button" data-b="bravebrand">BraveBrand</button><button type="button" data-b="paul-counsel">Paul Counsel</button></div></div><div class="wb-cols"></div><div class="wb-toast" role="status" hidden></div><div class="wb-pop" hidden></div>`;
  const cols = root.querySelector(".wb-cols"), sub = root.querySelector(".sub");
  let items = [];
  const BKEY = "bravebrand.workshop.brand";
  let brand = (() => { try { return localStorage.getItem(BKEY) || "all"; } catch { return "all"; } })();
  const seg = root.querySelector(".wb-seg");
  const paintSeg = () => seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.b === brand));
  seg.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; brand = b.dataset.b; try { localStorage.setItem(BKEY, brand); } catch {} paintSeg(); draw(); };
  paintSeg();
  // Zoom: the buttons, or pinch / ⌘-scroll over the board. Kept per device.
  const ZKEY = "bravebrand.workshop.zoom", ZS = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75];
  let zoom = (() => { try { const z = Number(localStorage.getItem(ZKEY)); return ZS.includes(z) ? z : 1; } catch { return 1; } })();
  const zl = root.querySelector(".wb-zoom .z");
  const setZoom = (z) => { zoom = z; cols.style.zoom = String(z); zl.textContent = `${Math.round(z * 100)}%`; try { localStorage.setItem(ZKEY, String(z)); } catch {} };
  const step = (d) => { const i = ZS.indexOf(zoom); setZoom(ZS[Math.max(0, Math.min(ZS.length - 1, i + d))]); };
  root.querySelector(".wb-zoom").onclick = (e) => { const b = e.target.closest("button"); if (b) step(Number(b.dataset.z)); };
  let wheelAt = 0;
  cols.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (Date.now() - wheelAt < 120) return;
    wheelAt = Date.now(); step(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  setZoom(zoom);
  const WHO = { Otto: ["Otto", "O", "#F2B705"], Claude: ["Claude", "C", "#D97757"], Luke: ["Luke", "L", "#BDDDF0"], "Package desk": ["Package desk", "PD", "#EB86C7"] };
  const HANDED = { edit: "Briefed Otto: edit plan first", clips: "Asked Otto for clips", package: "With the Package desk", publish: "Uploading to YouTube, unlisted" };
  const toast = root.querySelector(".wb-toast");
  let dragIt = null, toastTimer = 0, waiting = null, lastUndo = null;
  function say(html, ms = 6000) {
    clearTimeout(toastTimer);
    toast.innerHTML = html; toast.hidden = false;
    if (ms) toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
  }
  toast.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.do === "unremove" && lastUndo) { lastUndo(); lastUndo = null; say("Back on the board.", 3000); }
    else if (b.dataset.do === "undo" && waiting) { clearTimeout(waiting.timer); waiting = null; say("Undone. Nothing was sent.", 3000); }
    else if (b.dataset.do === "open" && b.dataset.chat) { toast.hidden = true; open({ open: { chat: b.dataset.chat } }); }
  };
  /** A drop waits 10 seconds for Undo, then briefs the desk. One at a time. */
  function hand(it, kind) {
    if (waiting) { clearTimeout(waiting.timer); fire(waiting); }
    const who = kind === "package" || kind === "publish" ? "the Package desk" : "Otto";
    const w = { it, kind, timer: 0 };
    let left = 10;
    const tick = () => say(`<span>Briefing ${who} on <b>${esc(it.title)}</b> in ${left}s</span><button type="button" data-do="undo">Undo</button>`, 0);
    tick();
    w.timer = setInterval(() => { left -= 1; if (left > 0) tick(); else { clearInterval(w.timer); if (waiting === w) { waiting = null; fire(w); } } }, 1000);
    waiting = w;
  }
  function fire(w) {
    clearInterval(w.timer);
    const who = w.kind === "package" || w.kind === "publish" ? "the Package desk" : "Otto";
    say(`<span>Opening a chat with ${who}…</span>`, 0);
    Promise.resolve(hooks.handoff ? hooks.handoff(w.it, w.kind) : Promise.reject(new Error("This board can't hand over yet.")))
      .then((chat) => say(`<span>Briefed ${who} on <b>${esc(w.it.title)}</b>.</span><button type="button" data-do="open" data-chat="${esc(chat || "")}">Open chat</button>`, 12000))
      .catch((e) => say(`<span>Couldn't brief ${who}. ${esc((e && e.message) || e)}</span>`, 12000));
  }
  const clearDrop = () => cols.querySelectorAll(".wb-col").forEach((c) => c.classList.remove("drop-ok", "drop-no"));
  const day = (s) => { const t = new Date(s); return isNaN(t) ? "" : t.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); };
  const PL = { instagram: "IG", facebook: "FB", youtube: "YT" };
  const svgOf = (icon) => `<svg viewBox="-12 -12 24 24" aria-hidden="true">${ST_ICON[icon]}</svg>`;
  function words(it) {
    if (it.type === "idea") return it.open && it.open.chat ? "In its chat" : "In the garden";
    if (it.handed) return HANDED[it.handed] || "Handed over";
    if (it.stats && statLine(it.stats)) return statLine(it.stats);
    if (it.type === "lesson") return "Suggestion";
    if ((it.type === "clip" || it.type === "thumb") && it.status === "idea") return "Planned";
    if (it.type === "reel") return `${it.status === "scheduled" ? "Scheduled" : "Posted"} ${day(it.when)}${it.platforms && it.platforms.length ? " · " + it.platforms.map((x) => PL[x] || x).join(" ") : ""}`;
    return STATUS_WORDS[it.status] || it.status || "";
  }
  const pane = root.querySelector(".wb-pop");
  let popId = null;
  const close = () => { pane.hidden = true; pane.replaceChildren(); popId = null; };
  pane.addEventListener("click", (e) => { if (e.target === pane) close(); });
  root.ownerDocument.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pane.hidden) close(); });
  const LINKS = { long: "Watch on YouTube", reel: "Open the post", edit: "Open in Cutline", clip: "Open in Cutline" };
  const NEXT = { edit: ["Brief Otto to edit", "Otto gets the recording and sends an edit plan first."], clips: ["Ask Otto for clips", "Otto lists the moments first, then cuts after your go."], package: ["Send to the Package desk", "Titles across angles first, then thumbnails and description."], publish: ["Upload to YouTube (unlisted)", "The Package desk uploads it unlisted with your title, description and thumbnail, then posts the YouTube Studio link. You make it public."] };
  const tiles = (st) => {
    const t = [];
    if (st.views != null) t.push([kfmt(st.views), "views", st.vs != null ? `${st.vs}× typical at ${st.window === "d28" ? "28" : "7"} days` : st.age != null ? `day ${st.age}, too early to compare` : "", st.vs == null ? "" : st.vs >= 1.2 ? "up" : st.vs <= 0.8 ? "down" : ""]);
    if (st.ctr != null) t.push([`${st.ctr}%`, "click-through", "thumbnail, last 28 days", ""]);
    if (st.pct != null) t.push([`${st.pct}%`, "watched", "average of the video", ""]);
    return t.length ? `<div class="wb-stats">${t.map(([v, l, n, c]) => `<div class="${c}"><b>${esc(v)}</b><span>${esc(l)}</span>${n ? `<small>${esc(n)}</small>` : ""}</div>`).join("")}</div>` : "";
  };
  /** The detail pop-up: what the piece is, where it is in the line, and what can be done with it from here. */
  function pop(it) {
    popId = it.id;
    const i = it.station, who = (it.who && WHO[it.who]) || ST_WHO[i];
    const img = it.thumb && /^(https:|data:image\/)/.test(it.thumb) ? it.thumb : "";
    const tall = it.type === "reel" || it.type === "clip";
    const facts = [STATIONS[i][1], who[0], it.stats ? "Published" : words(it), it.since && it.type !== "reel" ? ago(it.since) : "", it.brand === "paul-counsel" ? "Paul Counsel" : "", it.project || ""].filter(Boolean);
    const line = STATIONS.slice(0, 8).map(([, n], k) => `<i class="${k < i ? "done" : k === i ? "here" : ""}" style="--c:${ST_COL[k]}" title="${esc(n)}"></i>`).join("");
    const acts = [];
    if (it.open && it.open.link) acts.push(`<a class="main" href="${esc(it.open.link)}" target="_blank" rel="noreferrer">${esc(LINKS[it.type] || "Open")}</a>`);
    if (it.open && it.open.chat) acts.push(`<button type="button" class="main" data-a="chat">Open its chat</button>`);
    if (it.open && it.open.garden && it.type === "idea") acts.push(`<button type="button" class="main" data-a="garden">Open in the Idea garden</button>`);
    if (it.type === "lesson") acts.push(`<button type="button" class="main" data-a="add">Add to the garden</button><button type="button" data-a="dismiss">Dismiss</button>`);
    const nextTo = i === 3 && it.locked ? 5 : i + 1;
    const r = i < 8 && it.type !== "lesson" ? dropRule(it, nextTo) : { ok: false, why: "" };
    const r2 = i === 3 && !it.locked ? dropRule(it, 4) : null;
    if (r.ok) acts.push(`<button type="button" class="go" data-a="next" data-k="${r.kind}">${esc(NEXT[r.kind][0])}</button>`);
    if (r2 && r2.ok && !r.ok) acts.push(`<button type="button" class="go" data-a="next" data-k="clips">${esc(NEXT.clips[0])}</button>`);
    if (it.type === "edit" && !it.handed && hooks.lock) acts.push(`<button type="button" data-a="lock">${it.locked ? "Unlock edit" : "Lock edit (final)"}</button>`);
    if (i === 3 && it.locked && dropRule(it, 4).ok) acts.push(`<button type="button" data-a="next" data-k="clips">${esc(NEXT.clips[0])}</button>`);
    if (hooks.remove) acts.push(`<button type="button" class="rm" data-a="remove">${it.type === "idea" ? "Let it go" : "Remove from board"}</button>`);
    const why = (r.why || (r2 && r2.why) || "");
    const note = it.live ? "" : r.ok ? NEXT[r.kind][1] : /isn't on the board yet|One station/.test(why) ? "" : why;
    const more = it.type === "lesson" ? `${it.why ? `<p>${esc(it.why)}</p>` : ""}${it.evidence ? `<p class="ev">Evidence: ${esc(it.evidence)}</p>` : ""}` : "";
    pane.innerHTML = `<div class="wb-sheet" role="dialog" aria-label="${esc(it.title || "Card")}" style="--c:${ST_COL[i]}">
      ${img && /^https:/.test(img) ? `<div class="wb-hero${tall ? " tall" : ""}"><img src="${esc(img)}" alt=""></div>` : ""}
      <button type="button" class="x" data-a="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="wb-sb">
        <div class="wb-st"><svg viewBox="-12 -12 24 24" aria-hidden="true">${ST_ICON[STATIONS[i][0]]}</svg>${esc(STATIONS[i][1])}</div>
        <div class="wb-ht">${img && !/^https:/.test(img) ? `<img class="${tall ? "tall" : ""}" src="${esc(img)}" alt="">` : ""}<h2>${esc(it.title || "Untitled")}</h2></div>
        <div class="wb-facts">${facts.slice(1).map((f) => `<span>${esc(f)}</span>`).join("")}</div>
        ${it.stats ? tiles(it.stats) : ""}
        ${i < 8 ? `<div class="wb-line">${line}</div>` : ""}
        ${more}
        <div class="wb-acts">${acts.join("")}</div>
        ${note ? `<p class="wb-why">${esc(note)}</p>` : ""}
      </div></div>`;
    pane.hidden = false;
    pane.querySelector(".wb-sheet").onclick = (e) => {
      const b = e.target.closest("[data-a]"); if (!b) return;
      const a = b.dataset.a;
      if (a === "close") close();
      else if (a === "chat" || a === "garden") { close(); open(it); }
      else if (a === "next") { close(); hand(it, b.dataset.k); }
      else if (a === "remove") {
        const undo = hooks.remove(it);
        close(); items = items.filter((z) => z !== it); draw();
        lastUndo = undo;
        say(`<span>${it.type === "idea" ? "Let go" : "Removed from the board"}: <b>${esc(it.title)}</b>${it.type === "idea" ? " (it's in the garden's Let go pile)" : ""}.</span><button type="button" data-do="unremove">Undo</button>`, 8000);
      }
      else if (a === "lock") { hooks.lock(it, !it.locked); it.locked = !it.locked; draw(); pop(it); }
      else if ((a === "add" || a === "dismiss") && hooks.decide) { hooks.decide(it, a === "add" ? "added" : "dismissed"); close(); items = items.filter((z) => z !== it); draw(); say(a === "add" ? `<span>Added <b>${esc(it.title)}</b> to the Idea garden.</span>` : "<span>Dismissed.</span>", 4000); }
    };
    const first = pane.querySelector(".wb-acts > *"); if (first) first.focus();
  }
  function draw() {
    const keep = [...cols.querySelectorAll(".wb-list")].map((l) => l.scrollTop), keepX = cols.scrollLeft;
    cols.replaceChildren();
    STATIONS.forEach(([icon, name], i) => {
      const shown = brand === "all" ? items : items.filter((z) => (z.brand || "bravebrand") === brand);
      const here = shown.filter((z) => z.station === i).sort((a, b) => (b.needs - a.needs) || String(b.since).localeCompare(String(a.since)));
      const needs = here.filter((z) => z.needs).length;
      const col = document.createElement("section");
      col.className = "wb-col" + (i === 8 ? " extra" : "");
      col.style.setProperty("--c", ST_COL[i]);
      col.innerHTML = `<div class="wb-ch">${svgOf(icon)}<span>${esc(name)}</span><span class="n">${here.length}</span>${needs ? `<span class="need" title="Waiting on a decision from you">${needs} waiting on you</span>` : ""}</div><div class="wb-bar"></div><div class="wb-list"></div>`;
      const list = col.querySelector(".wb-list");
      col.addEventListener("dragover", (e) => {
        if (!dragIt) return;
        const r = dropRule(dragIt, i);
        if (!r.ok && !r.why) return;
        e.preventDefault();
        if (!col.classList.contains(r.ok ? "drop-ok" : "drop-no")) { clearDrop(); col.classList.add(r.ok ? "drop-ok" : "drop-no"); }
      });
      col.addEventListener("drop", (e) => {
        e.preventDefault();
        const it = dragIt; dragIt = null; clearDrop();
        if (!it) return;
        const r = dropRule(it, i);
        if (r.ok) hand(it, r.kind); else if (r.why) say(`<span>${esc(r.why)}</span>`);
      });
      if (!here.length) list.innerHTML = `<div class="wb-empty">Nothing here</div>`;
      for (const it of here) {
        const who = (it.who && WHO[it.who]) || ST_WHO[i], since = it.type === "reel" ? "" : ago(it.since);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "wb-card" + (it.needs ? " needs" : "");
        b.style.setProperty("--k", DOT[it.type][0]);
        b.style.setProperty("--a", who[2]);
        b.title = `${it.title}\n${DOT[it.type][1]} · ${name} · ${words(it)}${since ? ` · ${since}` : ""}${it.open ? "" : " · no link on the card yet"}`;
        const img = it.thumb && /^(https:|data:image\/)/.test(it.thumb) ? it.thumb : "";
        const tall = it.type === "reel" || it.type === "clip" ? " tall" : "";
        const title = `<div class="wb-t">${esc(String(it.title || "Untitled").replace(/\s+\d+\s?m(in)?$/i, ""))}</div>`;
        const foot = `<div class="wb-f">${it.needs ? `<span class="wb-chip you">Needs you</span>` : ""}${it.brand === "paul-counsel" ? `<span class="wb-chip brand">Paul</span>` : ""}${it.locked && !it.handed ? `<span class="wb-chip locked">Locked</span>` : ""}${it.needs ? "" : `<span>${esc(words(it))}</span>`}</div>`;
        const row = !(img && it.wide) && (it.type === "reel" || it.type === "edit" || (it.type === "clip" && it.who));
        // With a small picture, the title and its status sit together beside it, so the card is only as tall as the picture.
        const top = img && it.wide ? `<img class="wb-img" src="${esc(img)}" alt="" loading="lazy">${title}${foot}`
          : row ? `<div class="wb-row">${img ? `<img class="wb-mini${tall}" src="${esc(img)}" alt="" loading="lazy">` : `<span class="wb-mini${tall}"></span>`}<div class="wb-rc">${title}${foot}</div></div>`
          : title + foot;
        if (img && it.wide) b.classList.add("has-img");
        b.innerHTML = `${top}<span class="wb-av" title="${esc(who[0])}">${esc(who[1])}</span>`;
        b.onclick = () => pop(it);
        if (!it.live && (!it.handed || it.handed === "package")) {
          b.draggable = true;
          b.addEventListener("dragstart", (e) => { dragIt = it; b.classList.add("dragging"); try { e.dataTransfer.setData("text/plain", it.title || ""); e.dataTransfer.effectAllowed = "move"; } catch {} });
          b.addEventListener("dragend", () => { dragIt = null; b.classList.remove("dragging"); clearDrop(); });
        } else b.draggable = false;
        if (it.type === "edit" && !it.handed && hooks.lock) {
          const l = document.createElement("span");
          l.className = "wb-lock" + (it.locked ? " on" : "");
          l.setAttribute("role", "button");
          l.tabIndex = 0;
          l.title = it.locked ? "Locked: the edit is final. Click to unlock." : "Lock this edit when it's final, so it can go to Package.";
          l.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="${it.locked ? "M8 11V7a4 4 0 0 1 8 0v4" : "M8 11V7a4 4 0 0 1 7.5-2"}"/></svg>`;
          const flip = (e) => { e.preventDefault(); e.stopPropagation(); hooks.lock(it, !it.locked); it.locked = !it.locked; draw(); };
          l.onclick = flip;
          l.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") flip(e); };
          b.querySelector(".wb-f").prepend(l);
        }
        list.append(b);
      }
      cols.append(col);
    });
    [...cols.querySelectorAll(".wb-list")].forEach((l, k) => { l.scrollTop = keep[k] || 0; });
    cols.scrollLeft = keepX;
    const all = items;
    items = brand === "all" ? all : all.filter((z) => (z.brand || "bravebrand") === brand);
    const needs = items.filter((z) => z.needs).length;
    sub.textContent = `${items.length} piece${items.length === 1 ? "" : "s"} in the loop${needs ? ` · ${needs} need${needs === 1 ? "s" : ""} you` : ""}`;
    const used = new Set(items.map((z) => z.type));
    root.querySelector(".wb-key").innerHTML = Object.entries(DOT).filter(([k]) => used.has(k)).map(([, [c, n]]) => `<span><i style="background:${c}"></i>${n}</span>`).join("");
    items = all;
  }
  return {
    update(next) { const sig = JSON.stringify(next); if (sig === this.sig) return; this.sig = sig; items = next; draw(); },
    dispose() { root.replaceChildren(); },
  };
}



export function apply(ctx) {
  const React = ctx.react;
  const h = React.createElement;
  // Geist, the Digital Home's font. Workrooms only allows its own font files, so it is loaded from bytes, not a URL.
  ctx.effect(() => {
    let face = null;
    try {
      const bin = atob(GEIST);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      face = new FontFace("BB Geist", bytes.buffer, { weight: "100 900", style: "normal" });
      document.fonts.add(face);
      face.load().catch(() => {});
    } catch {}
    return () => { if (face) document.fonts.delete(face); };
  });

  function go(snap, id) {
    return ctx.navigation.open({ version: 1, kind: "conversation", scope: { communityOrigin: snap.origin, viewer: snap.viewer }, channelId: id });
  }


  /** The workshop page: reads the board's three Canvases and draws the station board. Dragging a card forward
   * briefs the next desk in a new chat; the move and edit locks are kept in the shared layout (`moves`, `locks`). */
  function Workshop() {
    const host = React.useRef(null);
    const [snap, setSnap] = React.useState(() => ctx.relay.snapshot());
    React.useEffect(() => ctx.relay.subscribe(() => setSnap(ctx.relay.snapshot())), []);
    const [note, setNote] = React.useState("");
    const ready = snap.status === "ready";
    React.useEffect(() => {
      if (!ready || !host.current) return undefined;
      const s = snap.session;
      let gone = false, orbit = null;
      const st = createStore(s, snap.scope || "", () => { if (!gone) load(); });
      const hooks = {
        lock: (it, on) => st.set("locks", it.id, { on }),
        // Remove from the board, with an undo. An idea is let go the garden's way (it lands in the Let go pile);
        // anything else is only hidden here: no YouTube video, post, Cutline edit or Content OS card is deleted.
        remove(it) {
          const doc = st.doc();
          if (it.type === "idea") {
            const was = doc.pos[it.id] ? { ...doc.pos[it.id] } : null;
            const { t, ...keep } = was || {};
            st.set("pos", it.id, { x: 0, y: 0, g: null, into: null, c: null, ...keep, where: "gone" });
            load();
            return () => { if (was) { const { t: _t, ...back } = was; st.set("pos", it.id, back); } else st.set("pos", it.id, { x: 0, y: 0, g: null, where: "canvas", into: null, c: null }); load(); };
          }
          st.set("settings", "hide:" + it.id, { on: true });
          load();
          return () => { st.set("settings", "hide:" + it.id, { on: false }); load(); };
        },
        // Same entries the Idea garden writes: the idea as a pending card, and Luke's choice in settings ("learn:<id>").
        decide(it, d) {
          if (!it.sid) return;
          if (d === "added") {
            const id = "n" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
            st.set("pending", id, { text: learnText(it.raw || { title: it.title }, it.read), at: Date.now() });
            st.set("settings", `learn:${it.sid}`, { d, idea: id });
          } else st.set("settings", `learn:${it.sid}`, { d });
        },
        async handoff(it, kind) {
          const b = brief(kind, it);
          // Publishing carries on in the Package desk's chat for this video: no new chat.
          if (b.same && it.open && it.open.chat) {
            s.messages.send(it.open.chat, b.text, [b.agent]);
            st.set("moves", it.id, { to: 6, kind, chat: it.open.chat, at: new Date().toISOString(), title: it.title || "" });
            load();
            return it.open.chat;
          }
          const id = crypto.randomUUID();
          const members = [b.agent, ...watchersOf(st.doc(), b.agent)];
          const { ready } = s.channelWrites.start(id, b.name.slice(0, 110), members, undefined, true, { canvas: b.canvas, apply: () => s.canvas.save(id, b.canvas, undefined) });
          await ready;
          const to = kind === "edit" ? 3 : kind === "clips" ? 4 : 5;
          st.set("moves", kind === "clips" ? "clips:" + it.id : it.id, { to, kind, chat: id, at: new Date().toISOString(), title: it.title || "" });
          // Send only once the chat really exists, so a failure never leaves a stray message.
          s.messages.send(id, b.text, [b.agent]);
          load();
          return id;
        },
      };
      const open = (it) => {
        if (it.open && it.open.chat) go(snap, it.open.chat);
        // The garden opens on this idea (its page route takes { focus }); an older garden just opens.
        else if (it.open && it.open.garden) {
          const plain = { version: 1, kind: "plugin", pluginId: "bravebrand.idea-garden", pageId: "garden" };
          if (it.type !== "idea") ctx.navigation.open(plain);
          else Promise.resolve().then(() => ctx.navigation.open({ ...plain, params: { focus: it.id } })).catch(() => ctx.navigation.open(plain));
        }
      };
      async function load() {
        try {
          const [c, l, g] = await Promise.all([s.canvas.read(BOARD), s.canvas.read(LAYOUT).catch(() => null), s.canvas.read(SUGGEST).catch(() => null)]);
          if (gone) return;
          if (!c) throw new Error("The board has no data yet.");
          const data = JSON.parse(String(c.content).replace(/^\s*```(?:json)?\s*/, "").replace(/\s*```\s*$/, ""));
          let doc = emptyDoc();
          try { if (l) doc = parseDoc(l.content); } catch {}
          doc = merge(doc, st.doc());
          const sug = g ? parseSuggestions(g.content) : null;
          if (!orbit) orbit = mountBoard(host.current, open, hooks);
          orbit.update(workshopItems(data, doc, sug));
          setNote("");
        } catch (e) {
          if (!gone && !orbit) setNote(`Couldn't load the workshop. ${(e && e.message) || e}`);
        }
      }
      st.pull().catch(() => {});
      load();
      const tick = () => document.visibilityState !== "hidden" && (st.pull().catch(() => {}), load());
      const timer = setInterval(tick, 30000);
      window.addEventListener("focus", tick);
      return () => { gone = true; clearInterval(timer); window.removeEventListener("focus", tick); st.dispose(); if (orbit) orbit.dispose(); };
    }, [ready, snap.session]);
    return h("div", { className: "wb" }, h("style", null, WB_CSS), h("div", { ref: host, style: { position: "absolute", inset: 0, display: "flex", flexDirection: "column" } }), (note || !ready) && h("div", { className: "wb-note" }, note || "Connecting to Workrooms…"));
  }


  ctx.pages.register({ id: "workshop", title: "Workshop", primary: true, layout: "workspace", component: Workshop, icon: WORKSHOP_ICON });
}

const WORKSHOP_ICON = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8a8f98" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="4" r="2" fill="#8a8f98"/><circle cx="19" cy="15" r="2" fill="#8a8f98"/><circle cx="6" cy="18" r="2" fill="#8a8f98"/></svg>');

const GEIST = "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";
