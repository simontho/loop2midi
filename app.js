"use strict";

const SLOTS = ["kick", "snare", "chat", "ohat", "perc", "clap", "cymbal", "lowperc"];
const NAME = { kick: "Kick", snare: "Snare", chat: "Closed Hat", ohat: "Open Hat", perc: "Perc", clap: "Clap", cymbal: "Ride / Crash", lowperc: "Low Perc / Toms" };
const ROLES = { snare: ["snare", "clap"], ohat: ["ohat", "cymbal"], perc: ["perc", "lowperc"] };
const SRC = { name: "file name", autocorr: "autocorrelation", snap: "snapped to bars", override: "you", default: "default", bars: "bar count first",
              kick: "kick on 1", timing: "off-beat timing", spectrum: "spectrum" };
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteName = n => NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 2);
const css = v => getComputedStyle(document.documentElement).getPropertyValue("--" + v).trim();
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const DEFAULT_DENSITY = 72;
const FLAG_TEMPO = 0.55;

const G = { kits: {}, kit: "Picoplex / Drum Sequencer", bars: "2", layout: "tracks", sep: false, view: "loop",
            sel: -1, playing: false, outdir: "", drumsep: false, mode: "loops", song: false, songStems: false };
const DATA = [];
const S = [];

function newState(a) {
  const ui = (a && a.ui) || {};
  return { density: ui.density != null ? ui.density : DEFAULT_DENSITY,
           trim: Object.fromEntries(SLOTS.map(s => [s, (ui.trims || {})[s] || 0])),
           roles: Object.assign({ snare: "snare", ohat: "ohat", perc: "perc" }, ui.roles || {}),
           exp: !!ui.exp, feel: ui.feel != null ? ui.feel : 0, dyn: ui.dyn != null ? ui.dyn : 100,
           mute: {}, solo: {}, saved: null, buffer: null };
}

const STATIC = !!window.L2M_STATIC;
const backend = () => window.L2M_BACKEND;
const DRAG_DATA = /[?&]drag=data\b/.test(location.search);
const DRAG_TIP = "drag into Reason (if the drop does nothing, use Save .mid: it downloads the file)";

async function api(path, body, raw) {
  let j;
  if (STATIC) j = await (await backend()).route(path, body);
  else {
    const r = await fetch(path, body === undefined ? {} : { method: "POST", body: raw ? body : JSON.stringify(body) });
    j = await r.json();
  }
  if (j.error) throw new Error(j.error);
  return j;
}
const audioBytes = async id => STATIC ? (await backend()).audio(id) : (await fetch(`/api/audio?id=${id}`)).arrayBuffer();
const midHref = st => STATIC ? st.savedUrl : `/api/mid?path=${encodeURIComponent(st.saved)}`;
function downloadUrl(url, name) { const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

function slots(i) {
  const a = DATA[i], st = S[i], src = st.exp ? a.lanes_split : a.lanes, n = src.kick.rel.length;
  const out = {};
  for (const s of SLOTS) out[s] = { ...src[s], from: null };
  for (const lane of Object.keys(ROLES)) {
    const to = st.roles[lane];
    if (to && to !== lane) {
      const x = out[lane], y = out[to];
      out[to] = { rel: y.rel.map((v, k) => Math.max(v, x.rel[k])), timing_ms: x.timing_ms.map((t, k) => x.rel[k] >= y.rel[k] ? t : y.timing_ms[k]),
                  knee: x.knee, from: lane };
      out[lane] = { rel: Array(n).fill(0), timing_ms: Array(n).fill(0), knee: 0, moved: to };
    }
  }
  return out;
}
const thrOf = (i, s) => Math.min(1, Math.max(0.02, 1 - S[i].density / 100 + S[i].trim[s]));
function hitsOf(i) {
  const L = slots(i), H = {};
  for (const s of SLOTS) { const t = thrOf(i, s); H[s] = L[s].rel.map(v => v > 0 && v >= t ? Math.max(1, Math.round(93 * v)) : 0); }
  return { L, H };
}

const sixMs = a => 60000 / a.tempo.value / 4;
function shapedMs(a, f, k, raw) {
  const six = sixMs(a), q = k % 2 ? (swingUsed(a) - 50) / 50 * six : 0, lim = Math.max(0.45 * six, Math.abs(q));
  return Math.max(-lim, Math.min(lim, q + f * ((raw || 0) - q)));
}
function shapedLevels(row, d) {
  const on = row.filter(v => v > 0).sort((x, y) => x - y); if (!on.length) return row.map(() => 0);
  const med = on[Math.floor(on.length / 2)];
  return row.map(v => v > 0 ? Math.max(1, Math.min(93, Math.round(med + d * (v - med)))) : 0);
}
const wmed = (xs, ws) => { const o = xs.map((x, j) => [x, ws[j]]).sort((p, q) => p[0] - q[0]); const tot = ws.reduce((s, w) => s + w, 0);
  let acc = 0; for (const [x, w] of o) { acc += w; if (acc >= tot / 2) return x; } return 0; };
function readout(timing, rel, written, six) {
  const on = [], off = [];
  written.forEach((v, k) => { if (v > 0) (k % 2 ? off : on).push(k); });
  if (on.length + off.length < 2) return null;
  const base = on.length ? on : off, push = wmed(base.map(k => timing[k]), base.map(k => rel[k]));
  const swing = on.length && off.length >= 2 ? 50 + 50 * (wmed(off.map(k => timing[k]), off.map(k => rel[k])) - push) / six : null;
  const late = swing != null ? (swing - 50) / 50 * six : 0;
  const resid = [...on.map(k => Math.abs(timing[k] - push)), ...off.map(k => Math.abs(timing[k] - push - late))].sort((x, y) => x - y);
  return { push, swing, tight: resid[Math.floor(resid.length / 2)], n: on.length + off.length };
}
function fmtPush(ms) { return Math.abs(ms) < 1.5 ? `<b>on grid</b>` : ms < 0 ? `<b class="push">−${Math.abs(ms).toFixed(0)} ms</b> push` : `<b class="drag">+${ms.toFixed(0)} ms</b> drag`; }
const READOUT_TIP = "Over the hits written: the on-beats' timing against the grid (− = early, a push; + = late, a drag), " +
  "± = how tight the hits sit around that, then the off-beats' swing. Each step's timing is a mean over the loop's cycles, " +
  "so in a loop longer than the output the tightness under-reads the jitter between cycles.";
const flags = a => a.tempo && a.tempo.confidence < FLAG_TEMPO ? ["tempo unsure"] : [];

function confColor(c) { return c >= .8 ? css("ok") : c >= .55 ? css("mid") : css("low"); }
function conf(c) { const n = Math.round(c * 5), col = confColor(c);
  return `<span class="conf" title="confidence ${(c * 100).toFixed(0)} %">${[0, 1, 2, 3, 4].map(k => `<i style="background:${k < n ? col : ""}"></i>`).join("")}</span>`; }

function renderList() {
  $("list").innerHTML = DATA.map((a, i) => {
    if (a.busy) return `<div class="item skip"><div class="n">${esc(a.file)}</div><div class="m busy">analysing…</div></div>`;
    if (a.error) return `<div class="item skip"><div class="n">${esc(a.file)}</div><div class="m err">${esc(a.error)}</div></div>`;
    if (a.skipped) return `<div class="item skip"><div class="n">${esc(a.file)}</div><div class="m">skipped: ${esc(a.skipped)}</div></div>`;
    const st = S[i], saved = st.saved ? ` · <a class="drag" draggable="true" data-i="${i}" href="${esc(midHref(st))}" download="${esc(st.saved.split("/").pop())}" title="${STATIC ? DRAG_TIP : "drag into Reason"}">saved ⤓</a>` : "";
    const tip = `${a.file}${a.cut && a.cut.value ? " · cut" : ""}`;
    return `<div class="item ${i === G.sel ? "sel" : ""}" data-i="${i}" title="${esc(tip)}"><div class="n">${esc(a.file)}</div>
      <div class="m"><span class="dot" style="background:${confColor(Math.min(a.tempo.confidence, a.phase.confidence))}"></span>
      ${(+a.tempo.value).toFixed(a.tempo.value % 1 ? 2 : 0)} bpm · ${a.bars.value} bar${a.bars.value > 1 ? "s" : ""} · ${a.kind.value === "stem" ? "stem " + a.kind.detail.lane : "mix"}${saved}</div>${flags(a).length ? `<div class="flagm" title="tempo confidence under ${FLAG_TEMPO}: check the tempo and bars (÷2 / ×2)">⚑ ${flags(a).join(" · ")}</div>` : ""}</div>`;
  }).join("");
  document.querySelectorAll(".item[data-i]").forEach(el => el.onclick = e => { if (e.target.closest("a")) return; select(+el.dataset.i); });
  document.querySelectorAll("a.drag").forEach(el => el.addEventListener("dragstart", e => {
    const st = S[+el.dataset.i], name = st.saved.split("/").pop();
    const url = STATIC ? (DRAG_DATA ? st.savedData : st.savedUrl) : `${location.origin}/api/mid?path=${encodeURIComponent(st.saved)}`;
    e.dataTransfer.setData("DownloadURL", `audio/midi:${name}:${url}`);
  }));
}

function card(label, val, unit, stp, extra, field, below, noWhy) {
  const ov = stp.source === "override";
  const reset = ov ? ` <button class="mini" data-reset="${field}" title="back to the suggestion (${esc(stp.detail && stp.detail.suggested != null ? stp.detail.suggested : "auto")})">↺</button>` : "";
  return `<div class="card"><div class="k"><span>${label}</span><span>${conf(stp.confidence)}</span></div>
    <div class="v">${val}<span class="u">${unit}</span>${extra || ""}</div>
    <div class="why"><span class="chip ${ov ? "override" : ""}">${SRC[stp.source] || stp.source}</span>${reset} ${!noWhy && stp.detail && stp.detail.why ? esc(stp.detail.why) : ""}</div>${below || ""}</div>`;
}

function octButtons(a) {
  const b = a.bars.value;
  const half = b <= 1 ? `disabled title="already 1 bar: it can't be halved"` : `title="half time: half the tempo, half the bars (same length)"`;
  const dbl = b >= 16 ? `disabled title="already 16 bars: the most there is"` : `title="double time: twice the tempo, twice the bars (same length)"`;
  return `<span class="oct"><button class="mini" data-oct="0.5" ${half}>÷2</button><button class="mini" data-oct="2" ${dbl}>×2</button></span>`;
}
function barAlternatives(a) {
  const c = a.bars.source === "bars" && a.bars.detail && a.bars.detail.candidates;
  if (!c || !c.length) return "";
  return `<div class="alts"><span class="u">or</span>${c.map(x => `<button class="chip alt" data-cand="${x.bars},${x.bpm}" title="its score: ${Math.max(0, Math.round(x.rel * 100))} % of the best. Click to use it (pins the bars and the tempo).">${x.bars} bar${x.bars > 1 ? "s" : ""} · ${x.bpm}</button>`).join("")}</div>`;
}

function cutRow(a) {
  const c = a.cut, d = c.detail || {}, cyc = d.cycles || {}, on = !!c.value, ov = c.source === "override";
  const live = (cyc.lanes || 1) > 1;
  const tip = live ? "keep only hits every 2-bar cycle repeats: for cuts from songs, where bass and synths drift"
    : `no effect on the grid here: at Bars ${a.out_bars} this ${a.bars.value}-bar loop gives the lanes only one cycle, so there is nothing to compare` +
      ((cyc.layers || 1) > 1 ? " (the main layers still fold 2-bar cycles)" : "");
  const reset = ov ? ` <button class="mini" data-cutreset title="back to the default (off)">↺</button>` : "";
  const chip = d.suggested && !on && live
    ? ` <button class="chip hint" id="cuthint" title="spectral flatness ${d.flatness} (under 0.45 = tonal). Click to switch it on.">sounds tonal: a cut from a song?</button>` : "";
  return `<div class="cutrow"><label class="switch ${live ? "" : "dis"} ${ov ? "override" : ""}" title="${esc(tip)}"><input type="checkbox" id="cut" ${on ? "checked" : ""} ${live ? "" : "disabled"}> Cut from a song</label>${reset}${chip}</div>`;
}

function renderMain() {
  if (G.mode === "song") return renderSongMain();
  if (G.view === "batch") return renderBatch();
  const i = G.sel, main = $("main"), a = DATA[i];
  if (!a || a.busy || a.skipped || a.error) {
    main.innerHTML = `<div class="empty">${DATA.length ? "Pick a loop on the left." : "Drop drum loops on the left: each one becomes an 8-lane .mid."}</div>`;
    return;
  }
  const st = S[i], n = a.lanes.kick.rel.length, kit = G.kits[G.kit] || {};
  const { L, H } = hitsOf(i);
  const kind = a.kind.value === "stem" ? "stem:" + a.kind.detail.lane : "mix";
  const opts = [["mix", "Full mix"], ["stem:KICK", "Stem: Kick"], ["stem:SNR", "Stem: Snare / Clap"], ["stem:HAT", "Stem: Hats"], ["stem:PERC", "Stem: Perc"]];
  let html = `<div class="title"><h2>${esc(a.file)}</h2><span class="sub">${a.seconds.toFixed(2)} s · ${a.sr / 1000} kHz${a.separated ? " · separated (drumsep)" : ""}</span></div>`;
  html += `<div class="params">
    ${card("Tempo", `<input type="number" step="0.01" value="${a.tempo.value}" data-f="bpm">`, "bpm", a.tempo, octButtons(a), "bpm", "",
           a.tempo.source === "bars")}
    ${card("Loop length", `<input type="number" min="1" max="16" value="${a.bars.value}" data-f="bars">`, "bars", a.bars,
           a.bars.source !== "bars" && a.bars.detail && a.bars.detail.bars_raw ? `<span class="u" title="length in bars at this tempo">(${a.bars.detail.bars_raw})</span>` : "", "bars",
           barAlternatives(a))}
    ${card("Bar 1 starts at", `<input type="number" value="${a.phase.value}" data-f="rotate">`, "/16", a.phase,
           `<span style="margin-left:auto"><button class="mini" data-r="-1">−1</button> <button class="mini" data-r="1">+1</button> <button class="mini" data-r="8">½ bar</button></span>`, "rotate")}
    ${card("Swing", `<input type="number" step="0.5" min="40" max="75" value="${a.swing.value}" data-f="swing">`, "%", a.swing,
           `<span class="u" style="margin-left:auto" title="At Feel 0 the off-beat sixteenths are written this late when it's applied: a value you typed, or a clear detection (4 % or more off straight)">${swingUsed(a) !== 50 ? "applied" : "straight"} · ${(a.swing.detail && a.swing.detail.offbeats) || 0} off-beats</span>`, "swing")}
    ${card("Source", `<select data-f="kind">${opts.map(([v, t]) => `<option value="${v}" ${v === kind ? "selected" : ""}>${t}</option>`).join("")}</select>`, "", a.kind,
           a.kind.detail && a.kind.detail.hint ? `<span class="u">${esc(a.kind.detail.hint)}</span>` : "", "kind", cutRow(a))}
  </div>`;
  html += `<div class="transport"><button class="play" id="play">${G.playing ? "■" : "▶"}</button>
    <div class="vol">Loop <input type="range" min="0" max="100" value="${G.vloop}" id="vloop"></div>
    <div class="vol">MIDI <input type="range" min="0" max="100" value="${G.vmidi}" id="vmidi"></div>
    <div class="grp"><label>MIDI sound</label><div class="seg" id="snd"><button data-v="kit">Kit</button><button data-v="clicks">Clicks</button></div></div>
    <div class="grp"><label>Start</label><div class="seg" id="start"><button data-v="bar1">Bar 1</button><button data-v="loop">Loop start</button></div></div>
    <div class="grp"><label>Offset</label><input type="number" step="1" value="${a.offset_ms.value}" data-f="offset_ms" style="width:64px" title="fine phase: ms the grid starts after the loop's first sample"><span class="u" style="color:var(--dim)">ms</span></div>
    <span class="spacer"></span><span style="color:var(--dim)">${(+a.tempo.value).toFixed(2)} bpm · ${n / 16} bar${n > 16 ? "s" : ""} · ${Object.entries(H).filter(([s]) => !st.mute[s]).reduce((t, [, r]) => t + r.filter(Boolean).length, 0)} notes</span></div>`;
  html += `<div class="gridwrap"><table class="grid"><tr class="steps"><td></td><td><div class="cells">` +
    Array.from({ length: n }, (_, k) => `${k && k % 16 === 0 ? '<div class="bar"></div>' : ""}<div style="width:var(--cell)">${k % 4 === 0 ? (k % 16 === 0 ? (k / 16 + 1) : "·") : ""}</div>`).join("") +
    `</div></td><td class="thr" style="color:var(--faint);font-size:10.5px">strength 0 → 1 · ▲ knee · | threshold</td><td class="note" style="font-size:10.5px">note</td><td></td></tr>`;
  const anySolo = Object.values(st.solo).some(Boolean);
  [...SLOTS].reverse().forEach(s => { const li = SLOTS.indexOf(s);
    if (li === 4) html += `<tr class="sep"><td colspan="5"><div class="rule"></div></td></tr>`;
    const lane = L[s], col = css(s), t = thrOf(i, s), muted = st.mute[s] || (anySolo && !st.solo[s]);
    let name = `<div class="nm"><span class="sw" style="background:${col}"></span>`;
    name += ROLES[s] ? `<select data-role="${s}">${ROLES[s].map(o => `<option value="${o}" ${st.roles[s] === o ? "selected" : ""}>${NAME[o]}</option>`).join("")}</select>` : `<span>${NAME[s]}</span>`;
    name += `</div>`;
    if (lane.moved) name += `<div class="from">→ played as ${NAME[lane.moved]}</div>`;
    else if (lane.from) name += `<div class="from">from the ${NAME[lane.from]} lane</div>`;
    else if (s === "lowperc" && a.separated) name += `<div class="from">drumsep's toms stem</div>`;
    else if (li >= 5) name += `<div class="from">${st.exp ? "per-hit split (experimental)" : "set by a role below"}</div>`;
    if (!lane.moved && (li < 5 || ((lane.from || st.exp) && H[s].some(Boolean)))) {
      const r = readout(lane.timing_ms, lane.rel, H[s], sixMs(a));
      name += `<div class="tm" title="${esc(READOUT_TIP)}">${r ? `${fmtPush(r.push)} · ±${r.tight.toFixed(0)} ms · ${r.swing != null ? "swing " + r.swing.toFixed(0) + " %" : "no swing read"}` : "too few hits to time"}</div>`;
    }
    html += `<tr style="${muted ? "opacity:.45" : ""}"><td class="lname">${name}</td><td><div class="cells">` +
      lane.rel.map((v, k) => {
        const on = H[s][k] > 0, tm = lane.timing_ms[k];
        const tip = `${NAME[s]} step ${k + 1}: ${v > 0 ? Math.round(v * 100) + " %" + (tm ? `, ${tm > 0 ? "+" : ""}${tm} ms` : "") : "—"}`;
        const fill = v > 0 ? (on ? `<div class="f" style="background:${col};opacity:${(0.25 + 0.75 * v).toFixed(2)}"></div>`
                                 : `<div class="g" style="background:${col};opacity:${(0.35 + 0.5 * v).toFixed(2)}"></div>`) : "";
        const tick = on && st.feel > 0 ? `<div class="mt" style="left:${(50 + 100 * shapedMs(a, st.feel / 100, k, tm) / sixMs(a)).toFixed(1)}%"></div>` : "";
        return `${k && k % 16 === 0 ? '<div class="bar"></div>' : ""}<div class="c ${k % 4 === 0 ? "beat" : ""} ${v > 0 ? (on ? "on" : "off") : ""}" data-k="${k}" title="${tip}">${fill}${tick}<div class="ph"></div></div>`;
      }).join("") + `</div></td>`;
    const dots = lane.rel.map(v => v > 0 ? `<span class="d" style="left:${(v * 100).toFixed(1)}%;background:${v >= t ? col : css("faint")}"></span>` : "").join("");
    html += `<td class="thr"><div class="strip" title="drag: this lane's threshold (trim ${st.trim[s] >= 0 ? "+" : ""}${Math.round(st.trim[s] * 100)})"><div class="dim" style="width:${(t * 100).toFixed(1)}%"></div>${dots}` +
      (lane.knee > 0 ? `<span class="kn" style="left:${(lane.knee * 100).toFixed(1)}%" title="suggested threshold (knee) ${Math.round(lane.knee * 100)} %"></span>` : "") +
      `<span class="t" style="left:${(t * 100).toFixed(1)}%"></span><input type="range" min="2" max="100" value="${Math.round(t * 100)}" data-thr="${s}"></div></td>`;
    html += `<td class="note">${kit[s]} ${noteName(kit[s])}</td><td class="ms"><button class="${st.mute[s] ? "on" : ""}" data-m="${s}" title="mute (a muted lane isn't saved)">M</button> <button class="${st.solo[s] ? "on" : ""}" data-s="${s}" title="solo (preview only)">S</button></td></tr>`;
  });
  html += `</table>
    <div class="density"><div class="big"><b>DENSITY</b><input type="range" min="0" max="100" value="${st.density}" id="dens"><span class="val">${st.density} %</span></div>
      <button class="btn" id="knees" title="set every lane's threshold to its knee">Snap to knees</button>
      <button class="btn" id="resettrims">Reset trims</button>
      <label class="switch" title="Split Snare→Clap, Open Hat→Ride/Crash, Perc→Low Perc per hit. Weak on real loops (gate A)."><input type="checkbox" id="exp" ${st.exp ? "checked" : ""}> Per-hit splits (experimental)</label></div>
    ${shapeKnobs(a, st)}
    <div class="legend"><span><span class="lg" style="background:var(--kick)"></span>shade = level (velocity)</span>
      <span><span class="lg tickl"><span></span></span>where the note lands (Feel above 0)</span>
      <span><span class="lg" style="background:#262a30;position:relative"><span style="position:absolute;left:4px;top:3px;width:6px;height:6px;border-radius:50%;background:var(--kick);opacity:.6"></span></span>heard, but under the threshold: not written</span>
      <span>DENSITY 72 % ≈ Picoplex's map floor (26 of 93); the threshold is 1 − DENSITY + the lane's trim</span></div></div>`;
  if (STATIC) html += `<div class="foot">Save downloads <code>&lt;loop&gt;.mid</code>, Save all one <code>loop2midi-mids.zip</code>; drag a saved one from the list into Reason. Your edits to each loop are kept in this browser
    (clearing the site's data loses them): <u id="sheetexp2">export the sheet</u> to keep them, and import it here or into the local loop2midi.</div>`;
  else html += `<div class="foot"><div class="grp"><label>Output folder</label><input type="text" id="outdir" value="${esc(G.outdir)}" style="width:360px"> <button class="mini" id="reveal">Reveal in Finder</button>
    <span style="margin-left:10px">Save writes <code>&lt;loop&gt;.mid</code> there; drag a saved file from the list into Reason. Per-loop settings live in <code>loop2midi-sheet.tsv</code> in that folder.</span></div></div>`;
  main.innerHTML = html;
  wire();
}

function shapeKnobs(a, st) {
  const sw = swingUsed(a);
  const feelSay = st.feel === 0 ? `on the grid${sw !== 50 ? `, swing ${sw} %` : ""}` : st.feel < 100 ? `${st.feel} % of the loop's push, drag and swing`
    : st.feel === 100 ? "the loop's own timing" : `the loop's timing, ${st.feel - 100} % stronger (at most 0.45 of a step)`;
  const dynSay = st.dyn === 0 ? "every hit at its lane's middle velocity" : st.dyn === 100 ? "velocities as heard" : st.dyn < 100 ? "accents softened" : "accents stronger";
  const knob = (id, label, v, m0, say) => `<div class="knob"><b>${label}</b><span class="rng"><input type="range" min="0" max="150" value="${v}" id="${id}">` +
    `<span class="mark" style="left:2%">${m0}</span><span class="mark" style="left:66.7%">loop</span><span class="mark" style="left:98%">+50 %</span></span>` +
    `<span class="val">${v} %</span><span class="say">${say}</span></div>`;
  return `<div class="shape">${knob("feel", "FEEL", st.feel, "quantised", feelSay)}${knob("dyn", "DYNAMICS", st.dyn, "flat", dynSay)}</div>`;
}

function setSeg(id, val, cb) {
  const el = $(id); if (!el) return;
  el.querySelectorAll("button").forEach(b => { b.classList.toggle("on", b.dataset.v === String(val)); b.onclick = () => cb(b.dataset.v); });
}

function wire() {
  const i = G.sel, st = S[i], a = DATA[i];
  document.querySelectorAll("[data-role]").forEach(el => el.onchange = () => { st.roles[el.dataset.role] = el.value; renderMain(); });
  document.querySelectorAll("[data-thr]").forEach(el => el.oninput = () => { st.trim[el.dataset.thr] = +el.value / 100 - (1 - st.density / 100); renderMain(); });
  document.querySelectorAll("[data-m]").forEach(el => el.onclick = () => { st.mute[el.dataset.m] = !st.mute[el.dataset.m]; renderMain(); });
  document.querySelectorAll("[data-s]").forEach(el => el.onclick = () => { st.solo[el.dataset.s] = !st.solo[el.dataset.s]; renderMain(); });
  document.querySelectorAll("[data-f]").forEach(el => el.onchange = () => edit(i, { [el.dataset.f]: el.value }));
  document.querySelectorAll("[data-reset]").forEach(el => el.onclick = () => {
    const f = el.dataset.reset; edit(i, f === "bpm" || f === "bars" ? { bpm: "auto", bars: "auto" } : { [f]: "auto" }); });
  document.querySelectorAll("[data-oct]").forEach(el => el.onclick = () => { const m = +el.dataset.oct, b = a.bars.value * m;
    edit(i, Number.isInteger(b) && b >= 1 ? { bpm: (a.tempo.value * m).toFixed(2), bars: b } : { bpm: (a.tempo.value * m).toFixed(2), bars: "auto" }); });
  document.querySelectorAll("[data-cand]").forEach(el => el.onclick = () => { const [b, t] = el.dataset.cand.split(","); edit(i, { bars: b, bpm: t }); });
  $("feel").oninput = e => { st.feel = +e.target.value; renderMain(); $("feel").focus(); };
  $("dyn").oninput = e => { st.dyn = +e.target.value; renderMain(); $("dyn").focus(); };
  document.querySelectorAll("[data-r]").forEach(el => el.onclick = () => edit(i, { rotate: (((a.phase.value + +el.dataset.r) % 32) + 32) % 32 }));
  const dens = $("dens"); dens.oninput = () => { st.density = +dens.value; renderMain(); $("dens").focus(); };
  $("cut").onchange = e => edit(i, { cut: e.target.checked ? "1" : "0" });
  if ($("cuthint")) $("cuthint").onclick = () => edit(i, { cut: "1" });
  document.querySelectorAll("[data-cutreset]").forEach(el => el.onclick = () => edit(i, { cut: "auto" }));
  $("exp").onchange = e => { st.exp = e.target.checked; renderMain(); };
  $("knees").onclick = () => { const L = slots(i); for (const s of SLOTS) if (L[s].knee > 0) st.trim[s] = L[s].knee - (1 - st.density / 100); renderMain(); };
  $("resettrims").onclick = () => { for (const s of SLOTS) st.trim[s] = 0; renderMain(); };
  $("play").onclick = togglePlay;
  $("vloop").oninput = e => { G.vloop = +e.target.value; if (loopGain) loopGain.gain.value = G.vloop / 100; };
  $("vmidi").oninput = e => { G.vmidi = +e.target.value; };
  setSeg("snd", G.snd, v => { G.snd = v; renderMain(); });
  setSeg("start", G.start, v => { G.start = v; restart(); renderMain(); });
  if (STATIC) { $("sheetexp2").onclick = exportSheet; return; }
  $("outdir").onchange = async e => { try { G.outdir = (await api("/api/config", { outdir: e.target.value })).outdir; } catch (err) { alert(err.message); } renderMain(); };
  $("reveal").onclick = () => api("/api/reveal", { path: S[i].saved || G.outdir });
}

async function edit(i, row) {
  try {
    const a = await api("/api/analyse", { id: DATA[i].id, row, out_bars: +G.bars, separate: G.sep });
    DATA[i] = a; renderAll(); restart();
  } catch (e) { alert(e.message); }
}

async function reanalyseAll() {
  for (let i = 0; i < DATA.length; i++) {
    if (!DATA[i].id || DATA[i].skipped) continue;
    try { DATA[i] = await api("/api/analyse", { id: DATA[i].id, out_bars: +G.bars, separate: G.sep }); } catch (e) { DATA[i].error = e.message; }
    renderAll();
  }
  restart();
}

async function addFiles(files) {
  for (const f of files) {
    const i = DATA.length;
    DATA.push({ file: f.name, busy: true }); S.push(newState());
    renderList();
    try {
      const a = await api(`/api/load?name=${encodeURIComponent(f.name)}&out_bars=${G.bars}&separate=${G.sep ? 1 : 0}`, await f.arrayBuffer(), true);
      DATA[i] = a; S[i] = newState(a);
      if (G.sel < 0 && !a.skipped) G.sel = i;
      if (a.song && G.song) { a.skipped = `${a.seconds} s: opened in Song → loops`; songFromCache(a.id, a.file); setMode("song"); }
    } catch (e) { DATA[i] = { file: f.name, error: e.message }; }
    renderAll();
  }
}

async function addPaths(paths) {
  for (const p of paths) {
    const i = DATA.length;
    DATA.push({ file: p.split("/").pop(), busy: true }); S.push(newState()); renderList();
    try { const a = await api("/api/loadpath", { path: p, out_bars: +G.bars, separate: G.sep }); DATA[i] = a; S[i] = newState(a); if (G.sel < 0 && !a.skipped) G.sel = i; }
    catch (e) { DATA[i] = { file: p, error: e.message }; }
    renderAll();
  }
}
window.addPaths = addPaths;

function swingUsed(a) { const s = a.swing; return s.source === "override" || (s.confidence >= .6 && Math.abs(s.value - 50) >= 4) ? s.value : 50; }

function payload(i) {
  const a = DATA[i], st = S[i], { L, H } = hitsOf(i), lanes = {}, timing = {};
  for (const s of SLOTS) { lanes[s] = st.mute[s] ? H[s].map(() => 0) : H[s]; timing[s] = L[s].timing_ms; }
  return { id: a.id, lanes, timing, bpm: a.tempo.value, steps: L.kick.rel.length, layout: G.layout, kit: G.kit,
           swing: swingUsed(a), feel: st.feel, dyn: st.dyn,
           ui: { roles: st.roles, density: st.density, trims: st.trim, exp: st.exp, feel: st.feel, dyn: st.dyn } };
}
async function save(i, quiet = false) {
  const r = await api("/api/save", payload(i));
  S[i].saved = r.path;
  if (STATIC) { S[i].savedUrl = r.url; S[i].savedData = r.data; if (!quiet) downloadUrl(r.url, r.name); }
  renderList();
  return r;
}

let ctx, timer, nextT, stepI, src, loopGain;
G.vloop = 80; G.vmidi = 70; G.snd = "kit"; G.start = "bar1";
const DEC = { kick: .35, snare: .18, clap: .2, chat: .05, ohat: .35, cymbal: 1.2, perc: .12, lowperc: .3 };
const CLICK = { kick: 220, snare: 440, chat: 1760, ohat: 1320, perc: 660, clap: 520, cymbal: 2400, lowperc: 330 };
let noiseBuf;
function voice(s, t, vel) {
  const g = ctx.createGain(), v = (vel / 127) ** 2 * (G.vmidi / 100);
  g.connect(ctx.destination);
  const dec = G.snd === "clicks" ? .03 : DEC[s];
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dec);
  const tone = (f0, f1, dur) => { const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(g); o.start(t); o.stop(t + dur + .05); };
  const noise = (f, type) => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
    n.connect(fl); fl.connect(g); n.start(t); n.stop(t + dec + .05); };
  if (G.snd === "clicks") return tone(CLICK[s], CLICK[s], .03);
  if (s === "kick") tone(150, 45, dec); else if (s === "lowperc") tone(180, 110, dec); else if (s === "perc") tone(520, 480, dec);
  else if (s === "snare") { noise(1500, "highpass"); tone(200, 180, .08); } else if (s === "clap") noise(1200, "bandpass");
  else noise(s === "cymbal" ? 4000 : 7000, "highpass");
}
async function buffer(i) {
  if (!S[i].buffer) S[i].buffer = await ctx.decodeAudioData(await audioBytes(DATA[i].id));
  return S[i].buffer;
}
function stop() { clearInterval(timer); if (src) { try { src.stop(); } catch (e) { } src = null; }
  document.querySelectorAll(".c.play").forEach(c => c.classList.remove("play")); }
async function start() {
  const i = G.sel, a = DATA[i]; if (!a || !a.lanes) return;
  ctx = ctx || new AudioContext();
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; }
  const buf = await buffer(i);
  if (!G.playing || G.sel !== i) return;
  const six = 60 / a.tempo.value / 4, n = a.lanes.kick.rel.length;
  const loopLen = Math.min(buf.duration, a.bars.value * 16 * six);
  const t0 = ctx.currentTime + .08;
  const bar1 = ((a.phase.value * six + a.offset_ms.value / 1000) % loopLen + loopLen) % loopLen;
  loopGain = ctx.createGain(); loopGain.gain.value = G.vloop / 100; loopGain.connect(ctx.destination);
  src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = 0; src.loopEnd = loopLen; src.connect(loopGain);
  src.start(t0, G.start === "bar1" ? bar1 : 0);
  nextT = t0; stepI = G.start === "bar1" ? 0 : ((n - (a.phase.value % n)) % n);
  if (G.start !== "bar1") nextT += a.offset_ms.value / 1000;
  timer = setInterval(() => {
    if (G.sel !== i || !DATA[i].lanes) return;
    const st = S[i], { L, H } = hitsOf(i), anySolo = Object.values(st.solo).some(Boolean);
    const lv = Object.fromEntries(SLOTS.map(s => [s, shapedLevels(H[s], st.dyn / 100)]));
    while (nextT < ctx.currentTime + .12) {
      const k = stepI % n;
      for (const s of SLOTS) if (H[s][k] && !st.mute[s] && (!anySolo || st.solo[s])) {
        const dt = shapedMs(DATA[i], st.feel / 100, k, L[s].timing_ms[k]) / 1000;
        voice(s, Math.max(ctx.currentTime, nextT + dt), 40 + Math.floor(lv[s][k] * 87 / 93));
      }
      const at = nextT;
      setTimeout(() => { document.querySelectorAll(".c.play").forEach(c => c.classList.remove("play"));
        document.querySelectorAll(`.c[data-k="${k}"]`).forEach(c => c.classList.add("play")); }, Math.max(0, (at - ctx.currentTime) * 1000));
      nextT += six; stepI++;
    }
  }, 25);
}
function togglePlay() { G.playing = !G.playing; if (G.playing) start(); else stop(); renderMain(); }
function restart() { if (G.playing) { stop(); start(); } }

const B = { folder: "", items: [], sub: true, knees: false, overwrite: false, busy: "", res: null };
const isAudio = n => /\.(wav|mp3|aif|aiff|flac)$/i.test(n) && !n.split("/").pop().startsWith(".");

function readEntry(entry, prefix, out) {
  return new Promise(resolve => {
    if (entry.isFile) return entry.file(f => { out.push({ file: f, rel: prefix + f.name }); resolve(); }, () => resolve());
    const rd = entry.createReader(), all = [];
    const more = () => rd.readEntries(async es => {
      if (es.length) { all.push(...es); return more(); }
      for (const e of all) await readEntry(e, prefix + entry.name + "/", out);
      resolve();
    }, () => resolve());
    more();
  });
}
async function onDrop(ev) {
  const entries = [...(ev.dataTransfer.items || [])].map(it => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  const dir = entries.find(e => e.isDirectory);
  if (!dir) return addFiles([...ev.dataTransfer.files]);
  const out = [];
  await readEntry(dir, "", out);
  openBatch(dir.name, out.map(o => ({ file: o.file, rel: o.rel.slice(dir.name.length + 1) })));
}
function openBatch(folder, items) {
  Object.assign(B, { folder: folder || "", items: (items || []).filter(o => isAudio(o.rel)), busy: "", res: null });
  G.view = "batch"; renderAll();
}
const batchItems = () => B.items.filter(o => B.sub || !o.rel.includes("/"));

function renderBatch() {
  const items = batchItems(), nsub = B.items.length - B.items.filter(o => !o.rel.includes("/")).length, r = B.res;
  const where = STATIC ? (G.canPick ? `<the folder you pick>/${B.folder || "<folder>"}/` : `${B.folder || "<folder>"}.zip (a download)`) : `${G.outdir}/${B.folder || "<folder>"}/`;
  let html = `<div class="batch"><h2>Batch a folder</h2><div class="sub">Every loop in the folder with the suggested values (or the pins in that folder's sheet), written without opening each one.</div>
    <div class="set">
      <label>Folder</label><div>${B.folder ? `<b>${esc(B.folder)}</b> · ${items.length} loop${items.length === 1 ? "" : "s"}` : "none yet: drop a folder on the left, or"} <button class="mini" id="batchpick">${B.folder ? "another folder…" : "choose a folder…"}</button>
        ${nsub ? `<label class="switch inl"><input type="checkbox" id="bsub" ${B.sub ? "checked" : ""}> subfolders too (${nsub})</label>` : ""}</div>
      <label>Writes to</label><div><code>${esc(where)}</code>: one <code>&lt;loop&gt;.mid</code> each (subfolders mirrored), <code>loop2midi-sheet.tsv</code>, <code>loop2midi-report.tsv</code></div>
      <label>With</label><div>Kit <b>${esc(G.kit)}</b> · Bars <b>${G.bars}</b> · <b>${G.layout === "tracks" ? "8 tracks" : "1 track"}</b> · DENSITY <b>${DEFAULT_DENSITY} %</b>
        <label class="switch inl" title="each lane's threshold at its knee, like Snap to knees"><input type="checkbox" id="bknees" ${B.knees ? "checked" : ""}> each lane at its knee</label>
        · Feel <b>0 %</b> · Dynamics <b>100 %</b>${G.sep ? " · drumsep first" : ""}<div class="hint">A loop's own settings in the sheet (from an earlier fix) win over these.</div></div>
      <label>Existing .mid</label><div><label class="switch inl"><input type="checkbox" id="bover" ${B.overwrite ? "checked" : ""}> overwrite</label> <span class="hint">(off: a loop whose .mid is already there is kept and listed)</span></div>
      <label></label><div><button class="btn primary" id="batchrun" ${!items.length || B.busy ? "disabled" : ""}>Run batch</button> <button class="btn" id="batchback">Back to the loop</button> <span class="hint">${esc(B.busy)}</span></div>
    </div>`;
  if (r) {
    const fl = r.rows.filter(x => x.flags);
    html += `<div class="tot"><span><b>${r.written}</b> written</span><span><b>${r.kept}</b> kept</span><span><b>${r.skipped}</b> skipped</span>
      <span class="${fl.length ? "low" : ""}"><b>${fl.length}</b> flagged for a look</span>
      ${fl.length ? `<button class="btn" id="openflag">Open the ${fl.length} flagged in the list</button>` : ""}
      ${STATIC ? `<span class="hint">in ${esc(r.dest)}</span>` : `<button class="mini" id="revealrep">Reveal the report</button>`}</div>
    <table class="rep"><tr><th>loop</th><th>bpm</th><th>bars</th><th>from</th><th>bar 1</th><th>swing</th><th>source</th><th>notes</th><th>check</th></tr>` +
      r.rows.map(x => { const name = esc(x.subfolder ? x.subfolder + "/" + x.file : x.file);
        if (x.status === "skipped") return `<tr class="flag"><td>${name}</td><td colspan="7" class="dim">${esc(x.mid)}</td><td class="fl">⚑ skipped</td></tr>`;
        const check = (x.flags ? `<span class="fl">⚑ ${esc(x.flags)}</span> ` : "") + (x.notes ? `<span class="dim">${esc(x.notes)}</span>` : "") || `<span class="okk">ok</span>`;
        return `<tr class="${x.flags ? "flag" : ""}"><td title="${esc(x.mid)}">${name}${x.status === "kept" ? ` <span class="dim">(kept)</span>` : ""}</td><td>${(+x.bpm).toFixed(2)} ${conf(x.bpm_conf)}</td><td>${x.bars}</td>
          <td class="dim">${SRC[x.bpm_source] || x.bpm_source}</td><td>${x.bar1} ${conf(x.bar1_conf)}</td><td>${x.swing} %</td><td>${esc(x.source)}</td><td>${x.n_total}</td><td>${check}</td></tr>`; }).join("") +
      `</table>`;
  }
  if (STATIC) html += `<div class="files">Flagged = tempo confidence under ${FLAG_TEMPO}, or skipped. "Bar 1 unsure" and "sounds tonal" are notes.
    ${G.canPick ? "Run asks for a folder to write into (it makes <code>&lt;folder&gt;/</code> inside it)." : "This browser can't write into a folder, so the batch downloads a zip."}
    Fixes made to the flagged loops are kept in this browser, and the next batch uses them.</div></div>`;
  else html += `<div class="files">Flagged = tempo confidence under ${FLAG_TEMPO}, or skipped. "Bar 1 unsure" and "sounds tonal" are notes. Opening the flagged sets the output folder to the batch folder, so fixes land in its sheet and Save overwrites their .mid.
    The same from a terminal: <code>.venv/bin/python -m loop2midi.batch FOLDER [--out DIR] [--kit Kong] [--bars 1|2|4] [--knees] [--overwrite]</code>.</div></div>`;
  $("main").innerHTML = html;
  $("batchback").onclick = () => { G.view = "loop"; renderAll(); };
  $("batchpick").onclick = () => $("dirpick").click();
  if ($("bsub")) $("bsub").onchange = e => { B.sub = e.target.checked; renderBatch(); };
  $("bknees").onchange = e => { B.knees = e.target.checked; };
  $("bover").onchange = e => { B.overwrite = e.target.checked; };
  $("batchrun").onclick = runBatch;
  if ($("openflag")) $("openflag").onclick = openFlagged;
  if ($("revealrep")) $("revealrep").onclick = () => api("/api/reveal", { path: r.report }).catch(() => {});
}

async function runBatch() {
  const items = batchItems(), ids = [], rels = [];
  B.res = null;
  if (STATIC && !(await (await backend()).pickOutput())) { B.busy = "no folder picked"; return renderBatch(); }
  try {
    for (let k = 0; k < items.length; k++) {
      B.busy = `${STATIC ? "reading" : "uploading"} ${k + 1} / ${items.length}…`; renderBatch();
      const o = items[k];
      const j = await api(`/api/load?name=${encodeURIComponent(o.file.name)}&relpath=${encodeURIComponent(o.rel)}&cache=1`, await o.file.arrayBuffer(), true);
      ids.push(j.id); rels.push(o.rel);
    }
    B.busy = `analysing and writing ${items.length} loop${items.length === 1 ? "" : "s"}…`; renderBatch();
    B.res = await api("/api/batch", { ids, folder: B.folder, relpaths: rels,
      settings: { kit: G.kit, out_bars: +G.bars, layout: G.layout, density: DEFAULT_DENSITY, knees: B.knees, feel: 0, dyn: 100,
                  separate: G.sep, overwrite: B.overwrite } });
    B.busy = "";
  } catch (e) { B.busy = "failed: " + e.message; }
  renderBatch();
}

async function openFlagged() {
  const r = B.res, fl = r.rows.filter(x => x.flags);
  if (!STATIC) try { G.outdir = (await api("/api/config", { outdir: r.dest })).outdir; } catch (e) { return alert(e.message); }
  G.view = "loop";
  const first = DATA.length;
  for (const x of fl) {
    const i = DATA.length;
    DATA.push({ file: x.file, busy: true }); S.push(newState()); renderList();
    try { const a = await api("/api/analyse", { id: x.id, out_bars: +G.bars, separate: G.sep }); DATA[i] = a; S[i] = newState(a); }
    catch (e) { DATA[i] = { file: x.file, error: e.message }; }
  }
  const k = DATA.findIndex((a, j) => j >= first && a.lanes);
  if (k >= 0) G.sel = k;
  renderAll(); restart();
}

function select(i) { G.sel = i; G.view = "loop"; renderAll(); restart(); }
function renderAll() { if (G.mode === "song") return renderSong(); renderList(); renderMain(); }

function exportSheet() { backend().then(b => b.exportSheet()); }

async function init() {
  if (STATIC) {
    document.body.classList.add("static");
    $("sheetexp").onclick = exportSheet;
    $("sheetimp").onclick = () => $("sheetfile").click();
    $("sheetfile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      try { const n = await (await backend()).importSheet(f); alert(`${n} loop${n === 1 ? "" : "s"} read from ${f.name}. Drop the loops again to use them.`); }
      catch (err) { alert(err.message); } };
    G.canPick = (await backend()).canPickFolder;
  }
  const c = await api("/api/config");
  G.kits = c.kits; G.outdir = c.outdir; G.drumsep = c.drumsep; G.song = c.song; G.songStems = c.song_stems;
  $("kit").innerHTML = Object.keys(G.kits).map(k => `<option ${k === G.kit ? "selected" : ""}>${k}</option>`).join("");
  $("kit").onchange = e => { G.kit = e.target.value; renderMain(); };
  setSeg("modes", G.mode, setMode);
  $("songexport").onclick = () => songExport();
  const sdrop = $("songdrop");
  ["dragenter", "dragover"].forEach(e => sdrop.addEventListener(e, ev => { ev.preventDefault(); sdrop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(e => sdrop.addEventListener(e, ev => { ev.preventDefault(); sdrop.classList.remove("over"); }));
  sdrop.addEventListener("drop", ev => addSongs([...ev.dataTransfer.files]));
  $("songpick").onclick = () => $("songfile").click();
  $("songfile").onchange = e => { addSongs([...e.target.files]); e.target.value = ""; };
  if (!G.drumsep) $("sepwrap").style.display = "none";
  $("sep").onchange = e => { G.sep = e.target.checked; reanalyseAll(); };
  const segs = G.segs = () => { setSeg("bars", G.bars, v => { G.bars = v; segs(); reanalyseAll(); });
                       setSeg("layout", G.layout, v => { G.layout = v; segs(); if (G.view === "batch" || G.mode === "song") renderMain(); }); };
  segs();
  $("saveone").onclick = async () => { if (G.sel >= 0 && DATA[G.sel].lanes) try { await save(G.sel); } catch (e) { alert(e.message); } };
  $("saveall").onclick = async () => {
    const got = [];
    for (let i = 0; i < DATA.length; i++) if (DATA[i].lanes) try { got.push(await save(i, STATIC)); } catch (e) { alert(e.message); return; }
    if (!STATIC || !got.length) return;
    if (got.length === 1) return downloadUrl(got[0].url, got[0].name);
    const b = await backend(), seen = new Map();
    b.downloadZip("loop2midi-mids.zip", got.map(r => {
      const n = (seen.get(r.name) || 0) + 1; seen.set(r.name, n);
      return { path: n > 1 ? r.name.replace(/\.mid$/, ` (${n}).mid`) : r.name, bytes: b.midBytes(r.path) };
    }));
  };
  const drop = $("drop");
  ["dragenter", "dragover"].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", onDrop);
  document.body.addEventListener("dragover", ev => ev.preventDefault());
  document.body.addEventListener("drop", ev => { ev.preventDefault();
    if (G.mode === "song") { if (!sdrop.contains(ev.target)) addSongs([...ev.dataTransfer.files]); }
    else if (!drop.contains(ev.target)) onDrop(ev); });
  $("pick").onclick = () => $("filepick").click();
  $("filepick").onchange = e => { addFiles([...e.target.files]); e.target.value = ""; };
  $("batchopen").onclick = () => openBatch(B.folder, B.items);
  $("dirpick").onchange = e => { const fs = [...e.target.files]; e.target.value = "";
    if (!fs.length) return;
    const folder = fs[0].webkitRelativePath.split("/")[0];
    openBatch(folder, fs.map(f => ({ file: f, rel: f.webkitRelativePath.split("/").slice(1).join("/") }))); };
  renderAll();
}
init().catch(e => { $("main").innerHTML = `<div class="empty">loop2midi couldn't start: ${esc(e.message)}</div>`; });
