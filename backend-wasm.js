import { LANES, MAX_SECONDS } from "./l2m-engine.js";
import { notesOf, ROW_MAX } from "./share.js";

export { LANES };
export const NAMES = { kick: "Kick", snare: "Snare", chat: "Closed Hat", ohat: "Open Hat", perc: "Perc", clap: "Clap",
                       cymbal: "Ride / Crash", lowperc: "Low Perc / Toms" };
const AUDIO = [".wav", ".mp3", ".aif", ".aiff", ".flac"];
const ROW_KEYS = ["bpm", "bars", "offset_ms", "rotate", "kind", "cut"];
const DEFAULT_KIT = "Kong";
const DEFAULT_DENSITY = 72;
const FLAG_TEMPO = 0.55, NOTE_PHASE = 0.55;
export const SHEET = "loop2midi-sheet.tsv", REPORT = "loop2midi-report.tsv";
export const COLS = ["file", "size", "bpm", "bars", "offset_ms", "rotate", "kind", "swing", "roles", "density", "trims", "exp",
                     "cut", "feel", "dyn", "spread", "seed", "moves"];
export const HEADER = "# loop2midi's sheet: one row per loop (file name + size). Edit bpm / bars / offset_ms / rotate /\n" +
  "# kind (mix or stem:KICK|SNR|HAT|PERC) / swing / cut (1 = a cut from a song), or leave 'auto'.\n" +
  "# roles, density, trims, exp, feel, dyn (Feel / Dynamics %), spread, seed, moves (lanes 6-8): the page's.\n";
export const REPORT_COLS = ["file", "subfolder", "seconds", "bpm", "bpm_source", "bpm_conf", "bars", "bar1", "bar1_conf", "swing",
  "source", ...LANES.map(l => `n_${l}`), "n_total", "kick_push_ms", "snare_push_ms", "flags", "notes", "mid"];
const SONG_MSG = s => `${s.toFixed(1)} s: over ${MAX_SECONDS} s: a song: Song → loops needs the local app`;

export function pyRound(x, nd) {
  if (!Number.isFinite(x)) return x;
  const s = Math.abs(x).toFixed(100), dot = s.indexOf(".");
  const ip = s.slice(0, dot), frac = s.slice(dot + 1), keep = frac.slice(0, nd), rest = frac.slice(nd);
  const last = +(keep.length ? keep[keep.length - 1] : ip[ip.length - 1]);
  const up = rest[0] > "5" || (rest[0] === "5" && (/[1-9]/.test(rest.slice(1)) || last % 2 === 1));
  let d = (BigInt(ip + keep) + (up ? 1n : 0n)).toString();
  if (nd > 0) { d = d.padStart(nd + 1, "0"); d = d.slice(0, d.length - nd) + "." + d.slice(d.length - nd); }
  const v = Number(d);
  return x < 0 || Object.is(x, -0) ? -v : v;
}
export function pyFloat(x) {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Object.is(x, -0)) return "-0.0";
  const ax = Math.abs(x);
  if (ax !== 0 && (ax < 1e-4 || ax >= 1e16)) {
    const [m, e] = x.toExponential().split("e");
    return `${m}e${+e < 0 ? "-" : "+"}${String(Math.abs(+e)).padStart(2, "0")}`;
  }
  const s = String(x);
  return s.includes(".") ? s : s + ".0";
}
export function pyStr(v) {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : pyFloat(v);
  return String(v);
}

const keyOf = (name, size) => `${name}\t${size}`;
export const encMap = d => Object.entries(d).map(([k, v]) => `${k}=${pyStr(v)}`).join(",");
export function decMap(s, cast = String) {
  const out = {};
  if (s && s !== "auto") for (const part of s.split(",")) { const i = part.indexOf("="); if (i >= 0) out[part.slice(0, i)] = cast(part.slice(i + 1)); }
  return out;
}
export function uiOf(r) {
  const num = k => (r[k] !== undefined && !["", "auto", null].includes(r[k])) ? parseFloat(r[k]) : null;
  return { roles: decMap(r.roles), density: num("density"), trims: decMap(r.trims, parseFloat), exp: r.exp === "1",
           feel: num("feel"), dyn: num("dyn"), spread: num("spread") || 0, seed: Math.trunc(num("seed") || 0),
           moves: ["", "auto", null, undefined].includes(r.moves) ? "" : r.moves };
}

export class Sheet {
  constructor(store) { this.store = store; this.rows = new Map(); }
  async load() { for (const r of await this.store.all()) this.rows.set(keyOf(r.file, r.size), r); return this; }
  get(name, size) { return { ...(this.rows.get(keyOf(name, String(size))) || {}) }; }
  async put(name, size, kv = {}) {
    const k = keyOf(name, String(size));
    const r = this.rows.get(k) || Object.fromEntries(COLS.map(c => [c, "auto"]));
    r.file = name; r.size = String(size);
    for (const [c, v] of Object.entries(kv)) if (COLS.includes(c)) r[c] = v === null || v === undefined || v === "" ? "auto" : pyStr(v);
    this.rows.set(k, r);
    await this.store.put(k, { ...r });
    return { ...r };
  }
  text(keys) {
    const only = keys && new Set(keys.map(([n, s]) => keyOf(n, String(s))));
    const rows = [...this.rows].filter(([k]) => !only || only.has(k)).map(([, r]) => r);
    return HEADER + COLS.join("\t") + "\n" + rows.map(r => COLS.map(c => String(r[c] ?? "auto").replace(/\t/g, " ")).join("\t") + "\n").join("");
  }
  async import(text) {
    let n = 0;
    for (const line of text.split("\n")) {
      if (line.startsWith("#") || !line.trim()) continue;
      const parts = line.replace(/\r$/, "").split("\t");
      if (parts[0] === "file") continue;
      const r = Object.fromEntries(COLS.map((c, i) => [c, i < parts.length ? parts[i] : "auto"]));
      const k = keyOf(r.file, r.size);
      this.rows.set(k, r);
      await this.store.put(k, { ...r });
      n++;
    }
    return n;
  }
  async clear() { this.rows.clear(); await this.store.clear(); }
}

export function memoryStore() {
  const m = new Map();
  return { all: async () => [...m.values()], put: async (k, v) => { m.set(k, v); }, clear: async () => m.clear() };
}

const PARENTS = ["snare", "ohat", "perc"], SPLITS = ["clap", "cymbal", "lowperc"];
function fmix32(h) { h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return h >>> 0; }
export const spreadSteps = sp => Math.max(0, Math.min(10, Math.floor((+sp || 0) / 10 + 0.5)));
export const spreadPicks = (sp10, seed, pair, step) => sp10 > 0 && (fmix32(Math.imul(seed, 0x9E3779B1) ^ Math.imul(pair, 0x85EBCA77) ^ Math.imul(step, 0xC2B2AE3D)) & 0xFFFF) < sp10 * 6554;
export function decMoves(text) {
  const out = {};
  for (const part of String(text || "").split(",")) {
    const m = /^([a-z]+):([0-9]{1,3})>([a-z]+)$/.exec(part.replace(/^ +| +$/g, ""));
    if (!m) continue;
    const li = LANES.indexOf(m[1]), step = +m[2];
    if (li >= 0 && li < 5 && step >= 1 && step <= 64 && (SPLITS.includes(m[3]) || m[3] === m[1])) out[`${m[1]}:${step - 1}`] = m[3];
  }
  return out;
}
function spreadMoves(out, n, roles, spread, seed, movesText) {
  const sp = spreadSteps(spread), moves = decMoves(movesText);
  if (sp <= 0 && !Object.keys(moves).length) return;
  const held = {};
  SPLITS.forEach((to, r) => { held[to] = out[to].rel.map(v => (roles[PARENTS[r]] ?? PARENTS[r]) !== PARENTS[r] || v > 0); });
  const move = (x, y, k) => { out[y].rel[k] = out[x].rel[k]; out[y].timing_ms[k] = out[x].timing_ms[k]; out[x].rel[k] = 0; out[x].timing_ms[k] = 0; held[y][k] = true; };
  for (let k = 0; k < n; k++) {
    const done = new Set();
    for (const lane of LANES.slice(0, 5)) {
      const to = moves[`${lane}:${k}`];
      if (SPLITS.includes(to) && out[lane].rel[k] > 0 && !held[to][k]) { move(lane, to, k); done.add(lane); }
    }
    PARENTS.forEach((lane, r) => {
      if (done.has(lane) || !spreadPicks(sp, seed, r, k) || held[SPLITS[r]][k] || moves[`${lane}:${k}`] === lane) return;
      if (out[lane].rel[k] > 0) move(lane, SPLITS[r], k);
    });
  }
}
export function laneSlots(a, roles = {}, exp = false, spread = 0, seed = 0, moves = "") {
  const src = a[exp ? "lanes_split" : "lanes"], n = src.kick.rel.length, out = {};
  for (const s of LANES) out[s] = { rel: [...src[s].rel], timing_ms: [...src[s].timing_ms], knee: src[s].knee };
  for (const lane of ["snare", "ohat", "perc"]) {
    const to = roles[lane] ?? lane;
    if (to && to !== lane) {
      const x = out[lane], y = out[to];
      out[to] = { rel: y.rel.map((v, k) => Math.max(v, x.rel[k])), timing_ms: x.timing_ms.map((t, k) => x.rel[k] >= y.rel[k] ? t : y.timing_ms[k]),
                  knee: x.knee, from: lane };
      out[lane] = { rel: Array(n).fill(0), timing_ms: Array(n).fill(0), knee: 0, moved: to };
    }
  }
  spreadMoves(out, n, roles, spread, seed, moves);
  return out;
}
function wmedian(xs, ws) {
  const o = xs.map((x, j) => [x, ws[j]]).sort((p, q) => p[0] - q[0]);
  let tot = 0; for (const w of ws) tot += w;
  let acc = 0;
  for (const [x, w] of o) { acc += w; if (acc >= tot / 2) return x; }
  return 0;
}
export function laneTiming(T, R, written, six) {
  const on = [], off = [];
  written.forEach((v, k) => { if (v > 0) (k % 2 ? off : on).push(k); });
  const n = on.length + off.length;
  if (n < 2) return null;
  const base = on.length ? on : off, push = wmedian(base.map(k => T[k]), base.map(k => R[k]));
  const swing = on.length && off.length >= 2 ? 50 + 50 * (wmedian(off.map(k => T[k]), off.map(k => R[k])) - push) / six : null;
  const late = swing !== null ? (swing - 50) / 50 * six : 0;
  const resid = [...on.map(k => Math.abs(T[k] - push)), ...off.map(k => Math.abs(T[k] - push - late))].sort((x, y) => x - y);
  return { push, swing, tight: resid[Math.floor(resid.length / 2)], n };
}

export function shareTable(levelsByD, steps) {
  if (!Array.isArray(levelsByD) || levelsByD.length !== 101) throw new Error("the Density table needs 0..100");
  const out = [];
  for (let k = 0; k < steps; k++)
    LANES.forEach((s, l) => {
      let dmin = -1, level = 0;
      for (let d = 0; d <= 100; d++) {
        const v = ((levelsByD[d][s] || [])[k] | 0);
        if (dmin < 0) { if (v > 0) { dmin = d; level = v; } }
        else if (v !== level) throw new Error("a step's level moved with Density");
      }
      if (dmin >= 0) out.push([k, l, dmin, level]);
    });
  return out;
}

const CRC = (() => { const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t; })();
export function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export function zip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.path), data = f.bytes, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

export function memoryOutput(files = new Map()) {
  return folder => ({ label: folder, files,
    exists: async rel => files.has(`${folder}/${rel}`), write: async (rel, b) => { files.set(`${folder}/${rel}`, b); }, finish: async () => null });
}

const basename = p => String(p).split("/").pop();
const dirname = p => { const s = String(p).split("/"); s.pop(); return s.join("/"); };
const extOf = n => { const b = basename(n), i = b.lastIndexOf("."); return i > 0 ? b.slice(i).toLowerCase() : ""; };
const stemOf = n => { const b = basename(n), i = b.lastIndexOf("."); return i > 0 ? b.slice(0, i) : b; };
const join = (...p) => p.filter(Boolean).join("/");
const enc = s => new TextEncoder().encode(s);
async function sha1key(bytes) {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-1", bytes));
  return [...h].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
const truthy = v => ["1", "true", "on", "yes"].includes(String(v).trim().toLowerCase());
export function pinsOf(r, outBars) {
  const pins = {};
  for (const k of ROW_KEYS) {
    const v = r[k] ?? "auto";
    if (v === null || v === "" || v === "auto") continue;
    pins[k] = k === "cut" ? (truthy(v) ? "1" : "0") : String(v);
  }
  if (outBars) pins.out_bars = String(outBars);
  return pins;
}
const swingUsedOf = s => s.source === "override" || (s.confidence >= 0.6 && Math.abs(s.value - 50) >= 4) ? +s.value : 50;
export function analyseLoop(text, r) {
  const a = JSON.parse(text);
  const sw = r.swing ?? "auto";
  if (!["", "auto", null].includes(sw)) a.swing = { value: parseFloat(sw), source: "override", confidence: 1.0, detail: { suggested: a.swing.value, found: swingUsedOf(a.swing) } };
  a.ui = uiOf(r);
  return a;
}
export function specOf(ui, r, { density, knees, feel, dyn, kitIndex }) {
  const roles = ui.roles || {};
  const parts = [`d=${ui.density ?? density}`, "on=11111111", `kit=${kitIndex}`, `feel=${ui.feel ?? feel}`, `dyn=${ui.dyn ?? dyn}`,
    `roles=${roles.snare === "clap" ? 1 : 0}${roles.ohat === "cymbal" ? 1 : 0}${roles.perc === "lowperc" ? 1 : 0}`,
    `knees=${knees && !Object.keys(ui.trims).length ? 1 : 0}`, `exp=${ui.exp ? 1 : 0}`, "bars=0"];
  if (ui.spread) parts.push(`sp=${ui.spread}`, `seed=${ui.seed || 0}`);
  if (ui.moves) parts.push(`mv=${String(ui.moves).replace(/,/g, ";")}`);
  const sw = r.swing ?? "auto";
  if (!["", "auto", null].includes(sw)) parts.push(`swing=${parseFloat(sw)}`);
  if (Object.keys(ui.trims).length) parts.push(`trim=${LANES.map(s => ui.trims[s] || 0).join(":")}`);
  return parts.join(",");
}
const FLOATS = new Set(["seconds", "bpm_conf", "bar1_conf", "swing", "kick_push_ms", "snare_push_ms"]);
function reportText(rows) {
  const cell = (row, c) => {
    const v = row[c];
    if (v === "" || v === undefined) return "";
    if (typeof v === "number") return (FLOATS.has(c) || (c === "bpm" && !row._bpm_int)) ? pyFloat(v) : String(v);
    return String(v);
  };
  return REPORT_COLS.join("\t") + "\n" + rows.map(r => REPORT_COLS.map(c => cell(r, c).replace(/[\t\n]/g, " ")).join("\t") + "\n").join("");
}

export async function createBackend({ pool, store = memoryStore(), output = memoryOutput() }) {
  const sheet = await new Sheet(store).load();
  const kits = await pool.run("kits");
  const kitNames = Object.keys(kits);
  const loops = new Map();
  const mids = new Map();
  const longOk = new Set();
  let nextOutput = null;

  async function runAnalysis(id, outBars) {
    const lp = loops.get(id), r = sheet.get(lp.name, lp.size);
    const { info, text } = await pool.run("analyse", lp.bytes, lp.name, pinsOf(r, outBars), ...(longOk.has(`${lp.name}\t${lp.size}`) ? [Infinity] : []));
    if (text === null) return { id, file: lp.name, song: true, seconds: pyRound(info.seconds, 2), skipped: SONG_MSG(info.seconds) };
    const a = analyseLoop(text, r);
    return Object.assign(a, { id, size: lp.size, relpath: lp.relpath ?? null });
  }

  function midUrl(bytes) {
    try { return URL.createObjectURL(new Blob([bytes], { type: "audio/midi" })); } catch (e) { return null; }
  }

  async function load(q, body) {
    const name = basename(q.get("name"));
    const ext = extOf(name);
    if (!AUDIO.includes(ext)) return { file: name, skipped: `not audio (${ext || "no extension"})` };
    const bytes = new Uint8Array(body instanceof ArrayBuffer ? body : body.buffer ? body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) : body);
    const id = await sha1key(bytes);
    loops.set(id, { name, size: bytes.length, bytes, relpath: q.get("relpath") });
    if (q.get("cache") === "1") return { id, file: name, size: bytes.length };
    return runAnalysis(id, q.get("out_bars"));
  }

  async function save(j) {
    const lp = loops.get(j.id);
    if (!lp) throw new Error("no such loop (drop it again)");
    const ui = j.ui || {};
    const trimText = Object.entries(ui.trims || {}).map(([k, v]) => `${k}=${Number.isInteger(v) ? String(v) : pyFloat(pyRound(v, 3))}`).join(",");
    await sheet.put(lp.name, lp.size, { roles: encMap(ui.roles || {}), density: ui.density, trims: trimText, exp: ui.exp ? "1" : "0",
                                        feel: ui.feel, dyn: ui.dyn, spread: ui.spread ?? 0, seed: ui.seed ?? 0, moves: ui.moves || "" });
    const kit = kitNames.indexOf(j.kit);
    if (kit < 0) throw new Error(`no kit ${j.kit}`);
    const levels = {};
    for (const s of LANES) if (j.lanes[s]) levels[s] = j.lanes[s].map(v => Math.trunc(+v));
    const args = { levels, timing: j.timing, steps: Math.trunc(+j.steps), bpm: +j.bpm, swing: +(j.swing ?? 50),
      swing_found: +(j.swing_found ?? j.swing ?? 50),
      kit, feel: +(j.feel || 0), dyn: j.dyn === null || j.dyn === undefined ? 100 : +j.dyn, layout: j.layout || "tracks" };
    const { mid: bytes, notes: coreNotes } = await pool.run("midNotes", args);
    const path = join(dirname(lp.relpath || ""), stemOf(lp.name) + ".mid");
    const old = mids.get(path);
    if (old && old.url) try { URL.revokeObjectURL(old.url); } catch (e) { }
    const url = midUrl(bytes);
    mids.set(path, { bytes, url, id: j.id, args, ui,
                     share: { bpm: args.bpm, steps: args.steps, swing: args.swing, kit, single: args.layout === "single", coreNotes } });
    let notes = 0;
    for (const v of Object.values(levels)) for (const x of v) if (x) notes++;
    let bin = ""; for (const x of bytes) bin += String.fromCharCode(x);
    return { path, notes, url, name: stemOf(lp.name) + ".mid", data: "data:audio/midi;base64," + btoa(bin) };
  }

  async function batch(j) {
    const ids = j.ids, rels = j.relpaths || ids.map(i => loops.get(i).name);
    const folder = basename(String(j.folder || "batch").replace(/\/+$/, "")) || "batch";
    const st = j.settings || {};
    const kitName = st.kit || DEFAULT_KIT, kitIndex = kitNames.indexOf(kitName);
    const outBars = Math.trunc(+(st.out_bars ?? 2)), layout = st.layout || "tracks";
    const density = +(st.density ?? DEFAULT_DENSITY), knees = !!st.knees, feel = +(st.feel ?? 0), dyn = +(st.dyn ?? 100);
    const overwrite = !!st.overwrite;
    ids.forEach((id, k) => { loops.get(id).relpath = rels[k]; });
    const out = (nextOutput || output)(folder);
    nextOutput = null;
    const jobs = ids.map((id, k) => {
      const lp = loops.get(id), name = basename(rels[k]);
      if (!AUDIO.includes(extOf(name))) return Promise.resolve({ error: "not audio" });
      const r0 = sheet.get(name, lp.size), r = Object.keys(r0).length ? r0 : Object.fromEntries(COLS.map(c => [c, "auto"]));
      const ui = uiOf(r);
      return pool.run("batchItem", lp.bytes, name, pinsOf(r, outBars), specOf(ui, r, { density, knees, feel, dyn, kitIndex }), layout)
        .then(v => ({ v, r }), e => ({ error: `can't read: ${e.message}` }));
    });
    const res = await Promise.all(jobs);
    const rows = [], keys = [];
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k], lp = loops.get(id), rel = rels[k], name = basename(rel), sub = dirname(rel);
      const row = Object.fromEntries(REPORT_COLS.map(c => [c, ""]));
      Object.assign(row, { file: name, subfolder: sub, status: "skipped" });
      rows.push(row);
      const x = res[k];
      if (x.error) { Object.assign(row, { flags: "skipped", mid: `skipped: ${x.error}` }); continue; }
      const { info, text, pattern, mid } = x.v;
      row.seconds = pyRound(info.seconds, 3);
      if (text === null) { Object.assign(row, { flags: "skipped", mid: `skipped: ${SONG_MSG(info.seconds)}` }); continue; }
      keys.push([name, lp.size]);
      if (!sheet.rows.has(keyOf(name, String(lp.size)))) await sheet.put(name, lp.size);
      const a = analyseLoop(text, x.r), ui = a.ui;
      const H = Object.fromEntries(LANES.map((s, l) => [s, pattern.levels[l]]));
      const L = laneSlots(a, ui.roles, ui.exp, ui.spread, ui.seed, ui.moves);
      const bpm = +a.tempo.value, six = 60000 / bpm / 4;
      const midRel = join(sub, stemOf(name) + ".mid"), midShown = join(out.label, midRel);
      if (await out.exists(midRel) && !overwrite) Object.assign(row, { status: "kept", mid: `kept: ${midShown} (already there; overwrite to replace)` });
      else { await out.write(midRel, mid); Object.assign(row, { status: "written", mid: midShown }); }
      const counts = Object.fromEntries(LANES.map(s => [s, H[s].filter(v => v).length]));
      const snareLane = (ui.roles || {}).snare ?? "snare";
      const push = lane => { const t = laneTiming(L[lane].timing_ms, L[lane].rel, H[lane], six); return t === null ? "" : pyRound(t.push, 1); };
      const notes = [];
      if (a.phase.confidence < NOTE_PHASE) notes.push("bar 1 unsure");
      if (a.cut && a.cut.detail && a.cut.detail.suggested) notes.push("sounds tonal (a song cut?)");
      Object.assign(row, { bpm: a.tempo.value, _bpm_int: a.tempo.source === "name", bpm_source: a.tempo.source,
        bpm_conf: pyRound(a.tempo.confidence, 2), bars: a.bars.value, bar1: a.phase.value, bar1_conf: pyRound(a.phase.confidence, 2),
        swing: a.swing.value, source: a.kind.value === "stem" ? "stem " + a.kind.detail.lane : "mix",
        n_total: Object.values(counts).reduce((s, c) => s + c, 0), kick_push_ms: push("kick"), snare_push_ms: push(snareLane),
        flags: a.tempo.confidence < FLAG_TEMPO ? "tempo unsure" : "", notes: notes.join(" · ") });
      for (const s of LANES) row[`n_${s}`] = counts[s];
    }
    const report = reportText(rows), sheetText = sheet.text(keys);
    await out.write(SHEET, enc(sheetText));
    await out.write(REPORT, enc(report));
    const download = await out.finish();
    const view = rows.map((r, k) => { const v = { ...r, id: ids[k] }; delete v._bpm_int; return v; });
    return { dest: out.label, rows: view, report: join(out.label, REPORT), sheet: join(out.label, SHEET), download,
             written: rows.filter(r => r.status === "written").length, kept: rows.filter(r => r.status === "kept").length,
             skipped: rows.filter(r => r.status === "skipped").length, flagged: rows.filter(r => r.flags).length,
             reportText: report, sheetText };
  }

  async function route(path, body) {
    const u = new URL(path, "http://l2m.local"), q = u.searchParams, p = u.pathname;
    const j = body === undefined || body instanceof ArrayBuffer || ArrayBuffer.isView(body) ? null
      : typeof body === "string" ? (body ? JSON.parse(body) : {}) : body;
    if (body === undefined) {
      if (p === "/api/config") return { static: true, outdir: null, drumsep: false, song: false, song_stems: false, kits, lanes: LANES, names: NAMES };
      if (p === "/api/mid") { const m = mids.get(q.get("path")); if (!m) throw new Error("not saved yet"); return { path: q.get("path"), url: m.url }; }
    } else {
      if (p === "/api/load") return load(q, body);
      if (p === "/api/analyse") {
        const lp = loops.get(j.id);
        if (!lp) throw new Error("no such loop (drop it again)");
        if (j.row !== null && j.row !== undefined) await sheet.put(lp.name, lp.size, j.row);
        return runAnalysis(j.id, j.out_bars);
      }
      if (p === "/api/save") return save(j);
      if (p === "/api/batch") return batch(j);
      if (p === "/api/config") return { outdir: null };
    }
    return { error: `${p}: not in the web app (it needs the local loop2midi)` };
  }

  async function shareOf(path, levelsByD) {
    const m = mids.get(path);
    if (!m) return null;
    if (m.share.cands) return m.share;
    const { args, ui } = m, density = ui.density, dyn = args.dyn;
    if (!(Number.isInteger(density) && density >= 0 && density <= 100)) throw new Error("Density must be a whole number from 0 to 100 for a link");
    if (!(Number.isInteger(dyn) && dyn >= 0 && dyn <= 150)) throw new Error("Dynamics must be a whole number from 0 to 150 for a link");
    const cands = shareTable(levelsByD, args.steps);
    for (const s of LANES)
      for (let k = 0; k < args.steps; k++) if (((args.levels[s] || [])[k] | 0) !== ((levelsByD[density][s] || [])[k] | 0)) throw new Error("the loop changed since it was saved");
    const all = Object.fromEntries(LANES.map(s => [s, levelsByD[100][s] || []]));
    const { notes } = await pool.run("midNotes", { ...args, levels: all });
    const off = new Map(notesOf(notes, args.bpm).map(([k, slot, , o]) => [slot * 256 + k, o]));
    m.share.density = density; m.share.dyn = dyn;
    m.share.cands = cands.map(([k, slot, dmin, level]) => [k, slot, dmin, level, off.get(slot * 256 + k)]);
    return m.share;
  }
  async function matchOf(id, opts = {}) {
    const lp = loops.get(id);
    if (!lp) throw new Error("no such loop (drop it again)");
    const hash = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", lp.bytes)).slice(0, 8);
    const r = sheet.get(lp.name, lp.size), row = COLS.slice(2).map(c => r[c] ?? "auto"), at = c => COLS.indexOf(c) - 2;
    const keep = (c, ok) => { const ps = ["", "auto"].includes(row[at(c)]) ? [] : String(row[at(c)]).split(",").filter(ok); row[at(c)] = ps.length ? ps.join(",") : "auto"; };
    keep("roles", p => { const [k, v] = p.split("="); return k !== v; });
    keep("trims", p => !(parseFloat(p.split("=")[1]) === 0));
    const bytes = () => new TextEncoder().encode(row.map(v => String(v).replace(/[\t\r\n]/g, " ")).join("\t")).length;
    let movesLeft = false;
    if ((opts.moves === false || bytes() > ROW_MAX) && row[at("moves")] !== "auto") { row[at("moves")] = "auto"; movesLeft = true; }
    return { hash, size: lp.size, row, movesLeft };
  }
  async function matches(bytes, m) {
    if (!m || bytes.byteLength !== m.size) return false;
    const h = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes)).slice(0, 8);
    return [...h].map(b => b.toString(16).padStart(2, "0")).join("") === m.hash;
  }
  const adoptRow = (name, size, row, opts = {}) => (opts.long && longOk.add(`${name}\t${size}`), sheet.put(name, size, Object.fromEntries(COLS.slice(2).map((c, k) => [c, row[k] ?? "auto"]))));
  const notesMid = args => pool.run("notesMid", args);

  return {
    route, sheet, kits, shareOf, matchOf, matches, adoptRow, notesMid,
    audio: id => { const lp = loops.get(id); return lp.bytes.slice().buffer; },
    midBytes: path => (mids.get(path) || {}).bytes,
    setNextOutput: o => { nextOutput = o; },
  };
}

function workerPool(n) {
  const url = new URL("./l2m-worker.js", import.meta.url);
  const ws = Array.from({ length: n }, () => ({ w: new Worker(url, { type: "module" }), busy: false }));
  const queue = [], waiting = new Map();
  let seq = 0;
  const pump = () => {
    for (const x of ws) {
      if (x.busy || !queue.length) continue;
      const job = queue.shift();
      x.busy = true;
      waiting.set(job.id, { ...job, x });
      x.w.postMessage({ id: job.id, op: job.op, args: job.args });
    }
  };
  for (const x of ws) x.w.onmessage = ev => {
    const { id, ok, value, error } = ev.data, job = waiting.get(id);
    waiting.delete(id); x.busy = false;
    if (ok) job.resolve(value); else job.reject(new Error(error));
    pump();
  };
  return { run: (op, ...args) => new Promise((resolve, reject) => { queue.push({ id: ++seq, op, args, resolve, reject }); pump(); }) };
}

function idbStore() {
  const open = new Promise((res, rej) => {
    const r = indexedDB.open("loop2midi", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("sheet");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const db = await open; return new Promise((res, rej) => {
    const t = db.transaction("sheet", mode), s = t.objectStore("sheet"), r = fn(s);
    t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  return { all: () => tx("readonly", s => s.getAll()), put: (k, v) => tx("readwrite", s => s.put(v, k)), clear: () => tx("readwrite", s => s.clear()) };
}

export function download(name, bytes, type = "application/octet-stream") {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function zipOutput() {
  return folder => {
    const files = [];
    return { label: `${folder}.zip`, exists: async () => false, write: async (rel, b) => { files.push({ path: `${folder}/${rel}`, bytes: b }); },
             finish: async () => { download(`${folder}.zip`, zip(files), "application/zip"); return `${folder}.zip`; } };
  };
}

function dirOutput(root) {
  return folder => {
    const dir = async (parts, create) => { let d = await root.getDirectoryHandle(folder, { create });
      for (const p of parts) d = await d.getDirectoryHandle(p, { create }); return d; };
    return {
      label: `${root.name}/${folder}`,
      exists: async rel => { const ps = rel.split("/"), f = ps.pop();
        try { await (await dir(ps, false)).getFileHandle(f); return true; } catch (e) { return false; } },
      write: async (rel, b) => { const ps = rel.split("/"), f = ps.pop();
        const w = await (await (await dir(ps, true)).getFileHandle(f, { create: true })).createWritable(); await w.write(b); await w.close(); },
      finish: async () => null,
    };
  };
}

export async function browserBackend() {
  const n = Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2));
  let store;
  try { store = idbStore(); await store.all(); } catch (e) { store = memoryStore(); }
  const b = await createBackend({ pool: workerPool(n), store, output: zipOutput() });
  return Object.assign(b, {
    canPickFolder: typeof window.showDirectoryPicker === "function",
    async pickOutput() {
      if (typeof window.showDirectoryPicker !== "function") { b.setNextOutput(zipOutput()); return true; }
      try { b.setNextOutput(dirOutput(await window.showDirectoryPicker({ id: "loop2midi-batch", mode: "readwrite" }))); return true; }
      catch (e) { return false; }
    },
    download,
    downloadZip(name, files) { download(name, zip(files), "application/zip"); },
    exportSheet() { download(SHEET, enc(b.sheet.text()), "text/tab-separated-values"); },
    async importSheet(file) { return b.sheet.import(await file.text()); },
  });
}
