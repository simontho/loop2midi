"use strict";

const SLOTS = ["kick", "snare", "chat", "ohat", "perc", "clap", "cymbal", "lowperc"];
const NAME = { kick: "Kick", snare: "Snare", chat: "Closed Hat", ohat: "Open Hat", perc: "Perc", clap: "Clap", cymbal: "Ride / Crash", lowperc: "Low Perc / Toms" };
const ROLES = { snare: ["snare", "clap"], ohat: ["ohat", "cymbal"], perc: ["perc", "lowperc"] };
const SRC = { name: "from the file name", autocorr: "from the audio", snap: "snapped to bars", override: "you set it", default: "default", bars: "best bar count",
              kick: "from the kicks", timing: "off-beat timing", spectrum: "from the sound" };
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteName = n => NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 2);
const css = v => getComputedStyle(document.documentElement).getPropertyValue("--" + v).trim();
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const DEFAULT_DENSITY = 72;
const sq = s => `var(--sq-${s})`;
const lvl = v => (0.25 + 0.75 * v).toFixed(2);
const SHORT = { kick: "Kick", snare: "Snare", chat: "C hat", ohat: "O hat", perc: "Perc", clap: "Clap", cymbal: "Crash", lowperc: "Toms" };
const playLabel = on => on ? `${ICON.stop}<span>Stop</span>` : `${ICON.play}<span>Play</span>`;
const FLAG_TEMPO = 0.55;
const SURE = 0.8;
const ICON = {
  sliders: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>`,
  down: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>`,
  grip: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r=".6"/><circle cx="15" cy="6" r=".6"/><circle cx="9" cy="12" r=".6"/><circle cx="15" cy="12" r=".6"/><circle cx="9" cy="18" r=".6"/><circle cx="15" cy="18" r=".6"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l16 9-16 9z"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/></svg>`,
  sound: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>`,
  link: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14l4-4M8.5 11.5l-2 2a3.5 3.5 0 005 5l2-2M15.5 12.5l2-2a3.5 3.5 0 00-5-5l-2 2"/></svg>`,
  share: `<svg class="i ish" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M8 10H5v11h14V10h-3"/></svg>`,
};

const PHONE = matchMedia("(max-width: 720px)");
const G = { kits: {}, kit: "Kong", bars: "2", layout: "single", sep: false, view: "loop",
            sel: -1, playing: false, outdir: "", drumsep: false, mode: "loops", song: false, songStems: false, menu: false, more: false };
const DATA = [];
const S = [];

function newState(a) {
  const ui = (a && a.ui) || {};
  return { density: ui.density != null ? ui.density : DEFAULT_DENSITY,
           trim: Object.fromEntries(SLOTS.map(s => [s, (ui.trims || {})[s] || 0])),
           roles: Object.assign({ snare: "snare", ohat: "ohat", perc: "perc" }, ui.roles || {}),
           exp: !!ui.exp, feel: ui.feel != null ? ui.feel : 0, dyn: ui.dyn != null ? ui.dyn : 100,
           spread: +ui.spread || 0, seed: Math.trunc(+ui.seed || 0), moves: decMoves(ui.moves || ""),
           mute: {}, solo: {}, saved: null, savedSig: null, buffer: null };
}

const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
                del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
G.more = store.get("l2m.more") === "1";
G.squares = store.get("l2m.squares") === "grey" ? "grey" : "color";
document.body.classList.toggle("sq-color", G.squares === "color");
const SQUARES = (id, cls = "") => `<div class="tgrp${cls ? " " + cls : ""}"><span id="${id}l">Squares</span><div class="seg" id="${id}" data-sq role="group" aria-labelledby="${id}l"><button data-v="grey">Grey</button><button data-v="color">Color</button></div></div>`;
function markSquares() {
  document.querySelectorAll(".seg[data-sq] button").forEach(b => { const on = b.dataset.v === G.squares; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
}
function setSquares(v) {
  G.squares = v === "grey" ? "grey" : "color"; store.set("l2m.squares", G.squares);
  document.body.classList.toggle("sq-color", G.squares === "color");
  markSquares();
}
G.snd = L2MV.readSound(store.get("l2m.sound"));
G.sndctl = L2MV.readCtl(store.get("l2m.soundctl"));
G.lanectl = L2MV.readLanes(store.get("l2m.lanectl"));
G.spacectl = L2MV.readSpace(store.get("l2m.spacectl"));
G.matchnew = store.get("l2m.matchnew") === "1";
G.undo = null;
G.msay = null;
G.matching = null;
G.shapePick = "set";
G.shapeOpen = false;
const SHAPE_PICK = ["set", ...[...SLOTS].reverse()];
const SHAPE_KNOB = k => { const c = L2MV.CTL[k];
  return `<div class="knob"><div class="top"><label for="shp-${k}">${c.name}</label><span class="val" id="shpv-${k}"></span></div>
    <div class="rng"><input type="range" id="shp-${k}" data-ctl="${k}" min="${c.min}" max="${c.max}" step="1">${c.min < 0 ? `<span class="tick" style="left:${-c.min / (c.max - c.min) * 100}%"></span>` : ""}</div><div class="say" id="shps-${k}">${c.say}</div></div>`; };
const SPACE_OFF = L2MV.SPACE.min - 1;
const SPACE_KNOB = `<div class="knob spknob" id="spknob"><div class="top"><label for="shp-space">Space</label><span class="val" id="shpv-space"></span></div>
    <div class="rng"><input type="range" id="shp-space" min="${SPACE_OFF}" max="${L2MV.SPACE.max}" step="1"><span class="tick off" style="left:${1 / (L2MV.SPACE.max - SPACE_OFF) * 100}%"></span></div><div class="say" id="shps-space"></div></div>`;
const SHAPE_RADIO = (p, cls) => `<button class="mini ${cls}" role="radio" data-pick="${p}" aria-checked="false" tabindex="-1" aria-label="${p === "set" ? "Global" : NAME[p]}">${p === "set" ? "Global" : `<span class="ln">${NAME[p]}</span><span class="sn">${SHORT[p]}</span>`}</button>`;
const SOUND = `<div class="tgrp" id="sndgrp"><span id="sndl">Sound</span><span class="kitc sndc" role="group" aria-labelledby="sndl"><button class="mini" id="sndprev" aria-label="Previous sound (Shift + [)" title="previous sound (Shift + [)">‹</button><select id="snd" aria-label="Sound">${L2MV.ORDER.map(id => `<option value="${id}" title="${esc(L2MV.title(id))}">${L2MV.label(id)}</option>`).join("")}</select><button class="mini" id="sndnext" aria-label="Next sound (Shift + ])" title="next sound (Shift + ])">›</button></span>
  <div class="pchips" id="sndchips" role="radiogroup" aria-labelledby="sndl">${L2MV.ORDER.map(id => `<button class="mini" role="radio" data-snd="${id}" aria-checked="false" title="${esc(L2MV.title(id))}">${L2MV.label(id)}</button>`).join("")}</div>
  <span class="popwrap" id="shapewrap"><button class="mini shapebtn" id="shapebtn" aria-haspopup="dialog" aria-expanded="false" aria-controls="shapepop">Shape ▾</button>
    <div class="pop shapepop" id="shapepop" role="dialog" aria-labelledby="shapeh" hidden><h4 id="shapeh"></h4><div class="pshl">Shape</div><div class="sub">the preview only: the .mid doesn't change</div>
      <div class="mrow"><button class="mini" id="matchbtn">Match the loop</button><button class="mini" id="matchundo" title="put back what the match changed in this set" hidden>Undo match</button><span class="msay" id="matchsay" role="status"></span></div>
      <div class="mhint" id="matchhint" hidden></div>
      <div class="pbody"><div class="lpick" id="shapepick" role="radiogroup" aria-orientation="vertical" aria-label="What the faders shape: Global or one lane">
        ${SHAPE_RADIO("set", "glob")}<div class="hr"></div>${SHAPE_PICK.slice(1).map(s => (s === "perc" ? `<div class="rule"></div>` : "") + SHAPE_RADIO(s, "")).join("")}</div>
        <div class="k4">${Object.keys(L2MV.CTL).map(SHAPE_KNOB).join("")}${SPACE_KNOB}</div></div>
      <div class="foot"><span id="shapest"></span><span class="btns"><button class="mini" id="shapelanes" title="every lane of this set back to Global" hidden>Reset lanes</button><button class="mini" id="shapereset">Reset Global</button></span></div>
      <div class="foot2"><label title="when a dropped loop opens selected, match it as the button does (your kit stays when it doesn't pass)"><input type="checkbox" id="matchnew"> Match each new loop</label></div></div></span></div>`;
const sndCtl = () => L2MV.ctlOf(G.sndctl, G.snd);
const spaceOf = id => (id !== "clicks" && G.spacectl[id]) || null;
const fmtDb = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " dB";
const laneCtl = s => L2MV.laneOf(G.lanectl, G.snd, s);
const lanesEd = () => SLOTS.filter(s => !L2MV.isCentre(laneCtl(s)));
const shapeLane = () => SLOTS.includes(G.shapePick) ? G.shapePick : null;
function fmtLane(k, v) {
  if (k !== "dec") return L2MV.CTL[k].fmt(v);
  return "× " + (4 ** (v / 100)).toFixed(2).replace(/\.?0+$/, "");
}
function laneSay(k, s) {
  const c = sndCtl(), l = laneCtl(s), F = L2MV.CTL[k].fmt;
  if (k === "drive") return l.drive ? `then Global's ${F(c.drive)}` : `off (Global ${F(c.drive)})`;
  return `plays ${F(c[k] + l[k])} (Global ${F(c[k])})`;
}
function globalSay(k) {
  const ch = SLOTS.filter(s => laneCtl(s)[k] !== 0).map(s => `${NAME[s]} ${fmtLane(k, laneCtl(s)[k])}`);
  return ch.length ? `lanes: ${ch.length > 2 ? `${ch.slice(0, 2).join(", ")} + ${ch.length - 2}` : ch.join(", ")}` : L2MV.CTL[k].say;
}
function syncSound() {
  const clicks = G.snd === "clicks", c = sndCtl(), sp = spaceOf(G.snd), led = lanesEd(), ged = !L2MV.isCentre(c) || !!sp, ed = !clicks && (ged || led.length > 0);
  if (eng) { eng.set = G.snd; eng.c = c; eng.lc = G.lanectl[G.snd] || {}; eng.space = sp; eng.apply(); }
  const sb = $("sndbtn"); if (sb) sb.title = `${sndLabel()}: sound, kit, volume`;
  const sel = $("snd"); if (!sel) return;
  sel.value = G.snd; sel.title = L2MV.title(G.snd);
  for (const el of document.querySelectorAll("#sndchips [data-snd]")) { const on = el.dataset.snd === G.snd; el.setAttribute("aria-checked", String(on)); el.tabIndex = on ? 0 : -1; }
  $("sndsheet").classList.toggle("noshape", clicks);
  const what = [ged ? "Global" : "", led.length ? `${led.length} lane${led.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" + ");
  const b = $("shapebtn"); b.disabled = clicks; b.classList.toggle("edited", ed);
  b.title = clicks ? "Clicks has no shape" : `shape the preview sound: Decay, Tone, Tune, Drive, for every lane (Global) or one (the .mid doesn't change)${ed ? `; changed for this set: ${what}` : ""}`;
  $("shapeh").textContent = `${L2MV.label(G.snd)} · shape the preview sound`;
  const lane = shapeLane(), l = lane && laneCtl(lane);
  for (const el of document.querySelectorAll("#shapepick [data-pick]")) {
    const q = el.dataset.pick, on = q === G.shapePick, e = q === "set" ? ged : led.includes(q);
    el.setAttribute("aria-checked", String(on)); el.tabIndex = on ? 0 : -1; el.classList.toggle("edited", e);
    el.title = (q === "set" ? "every lane at once, kept per sound set" : `${NAME[q]}'s own Decay, Tone, Tune, Drive, on top of Global's (a click plays one hit)`) + (e ? "; changed" : "");
  }
  for (const k of Object.keys(L2MV.CTL)) {
    const v = lane ? l[k] : c[k], txt = lane ? fmtLane(k, v) : L2MV.CTL[k].fmt(v), el = $("shp-" + k), say = $("shps-" + k);
    el.value = v; el.setAttribute("aria-valuetext", txt); el.setAttribute("aria-label", `${lane ? NAME[lane] : "Global"} ${L2MV.CTL[k].name}`);
    $("shpv-" + k).textContent = txt;
    say.textContent = lane ? laneSay(k, lane) : globalSay(k); say.title = say.textContent; say.classList.toggle("eff", !!lane && v !== 0);
  }
  { const el = $("shp-space"), txt = sp ? fmtDb(sp.amt) : "Off";
    $("spknob").hidden = !!lane; el.value = sp ? sp.amt : SPACE_OFF;
    el.setAttribute("aria-valuetext", sp ? `${txt}, a ${sp.size} s room` : "Off"); el.setAttribute("aria-label", "Global Space");
    $("shpv-space").textContent = txt;
    const say = $("shps-space"); say.textContent = sp ? `a ${sp.size} s room, wet against dry` : "dry: no room on the drums"; say.title = say.textContent; }
  const lv = l && l.lvl ? ` · level ${fmtDb(l.lvl)} from the match` : "";
  $("shapest").textContent = lane ? (led.includes(lane) ? `${NAME[lane]}: changed${lv} · kept for ${L2MV.label(G.snd)}` : `${NAME[lane]}: plays Global's Shape`)
    : ed ? `changed: ${what} · kept for ${L2MV.label(G.snd)} in this browser` : "as designed";
  const r = $("shapereset");
  r.textContent = lane ? `Reset ${NAME[lane]}` : "Reset Global"; r.disabled = lane ? !led.includes(lane) : !ged;
  r.title = lane ? `${NAME[lane]} back to Global` : "Global's four and Space back to the design (the lanes keep theirs)";
  $("shapelanes").hidden = !!lane || !led.length;
  syncMatch();
}
function setSound(id, refocus) {
  G.snd = L2MV.readSound(id); store.set("l2m.sound", G.snd);
  if (G.snd === "clicks" && G.shapeOpen) setShape(false, false);
  syncSound();
  const el = refocus && (refocus.startsWith("#") ? document.querySelector(refocus) : $(refocus)); if (el) el.focus({ preventScroll: true });
  if (G.sndOpen) hintPass(G.sel, G.snd);
}
function stepSound(d, refocus) { const o = L2MV.ORDER, j = o.indexOf(G.snd); setSound(o[((j + d) % o.length + o.length) % o.length], refocus); }
function setCtl(k, v) {
  v = L2MV.clampCtl(k, v); dropUndo();
  const lane = shapeLane();
  if (lane) {
    const s = (G.lanectl[G.snd] = G.lanectl[G.snd] || {}), c = { ...laneCtl(lane), [k]: v };
    if (L2MV.isCentre(c)) delete s[lane]; else s[lane] = c;
    if (!Object.keys(s).length) delete G.lanectl[G.snd];
    store.set("l2m.lanectl", JSON.stringify(G.lanectl));
  } else {
    const c = { ...sndCtl(), [k]: v };
    if (L2MV.isCentre(c)) delete G.sndctl[G.snd]; else G.sndctl[G.snd] = c;
    store.set("l2m.soundctl", JSON.stringify(G.sndctl));
  }
  syncSound();
}
function resetShape(what) {
  dropUndo();
  if (what === "set") { delete G.sndctl[G.snd]; store.set("l2m.soundctl", JSON.stringify(G.sndctl)); setSpaceCtl(G.snd, null); }
  else {
    if (what === "lanes") delete G.lanectl[G.snd];
    else if (G.lanectl[G.snd]) { delete G.lanectl[G.snd][what]; if (!Object.keys(G.lanectl[G.snd]).length) delete G.lanectl[G.snd]; }
    store.set("l2m.lanectl", JSON.stringify(G.lanectl));
  }
  syncSound(); $("shp-dec").focus();
}
function setPick(p, hear) {
  G.shapePick = SHAPE_PICK.includes(p) ? p : "set"; syncSound();
  const el = document.querySelector(`#shapepick [data-pick="${G.shapePick}"]`); if (el) el.focus();
  if (hear && shapeLane()) hearLane(G.shapePick);
}
function setShape(open, refocus = true) {
  const pop = $("shapepop"), btn = $("shapebtn"); if (!pop || !btn) { G.shapeOpen = false; syncSheets(); return; }
  if (open && G.snd === "clicks") open = false;
  G.shapeOpen = open; pop.hidden = !open; btn.setAttribute("aria-expanded", String(open)); btn.classList.toggle("on", open);
  pop.style.left = pop.style.right = "";
  if (open && !PHONE.matches) {
    const vw = document.documentElement.clientWidth;
    pop.style.left = pop.style.right = "";
    pop.classList.toggle("flip", btn.getBoundingClientRect().left + pop.offsetWidth > vw - 16);
    const r = pop.getBoundingClientRect(), dx = r.left < 16 ? 16 - r.left : Math.min(0, vw - 16 - r.right);
    if (dx) { pop.style.left = `${r.left + dx - $("shapewrap").getBoundingClientRect().left}px`; pop.style.right = "auto"; }
  }
  if (open) { if (G.menu) setMenu(false, false); if (G.shareOpen) setSharePop(false, false); if (refocus) document.querySelector(`#shapepick [data-pick="${G.shapePick}"]`).focus(); hintPass(G.sel, G.snd); }
  else if (refocus) btn.focus();
  syncSheets();
}
function hearLane(s) { audioReady(); voice(s, ctx.currentTime + .02, 110); }
function wireSound() {
  const sel = $("snd"); if (!sel) return;
  sel.onchange = () => setSound(sel.value, "snd");
  $("sndprev").onclick = () => stepSound(-1, "sndprev"); $("sndnext").onclick = () => stepSound(1, "sndnext");
  document.querySelectorAll("#sndchips [data-snd]").forEach(b => {
    b.onclick = () => setSound(b.dataset.snd, `#sndchips [data-snd="${b.dataset.snd}"]`);
    b.onkeydown = e => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d) return;
      e.preventDefault(); const o = L2MV.ORDER, j = (o.indexOf(G.snd) + d + o.length) % o.length; setSound(o[j], `#sndchips [data-snd="${o[j]}"]`); };
  });
  $("shapebtn").onclick = () => setShape(!G.shapeOpen);
  $("shapereset").onclick = () => resetShape(shapeLane() || "set");
  $("shapelanes").onclick = () => resetShape("lanes");
  $("matchbtn").onclick = () => runMatch(G.sel, G.snd);
  $("matchundo").onclick = undoMatch;
  $("matchnew").checked = G.matchnew;
  $("matchnew").onchange = e => { G.matchnew = e.target.checked; if (G.matchnew) store.set("l2m.matchnew", "1"); else store.del("l2m.matchnew"); };
  { const el = $("shp-space"), SP = L2MV.SPACE;
    el.oninput = () => setSpace(+el.value);
    el.onkeydown = e => {
      const sp = spaceOf(G.snd), v = sp ? sp.amt : SPACE_OFF, st = e.shiftKey ? 5 : 1;
      const to = { ArrowLeft: v - st, ArrowDown: v - st, ArrowRight: v + st, ArrowUp: v + st, PageDown: v - 6, PageUp: v + 6, Home: SPACE_OFF, End: SP.max }[e.key];
      if (to === undefined) return;
      e.preventDefault(); setSpace(Math.max(SPACE_OFF, Math.min(SP.max, to)));
    }; }
  document.querySelectorAll("#shapepick [data-pick]").forEach(b => {
    b.onclick = () => setPick(b.dataset.pick, true);
    b.onkeydown = e => {
      const o = SHAPE_PICK, j = o.indexOf(G.shapePick);
      const to = { ArrowUp: j - 1, ArrowLeft: j - 1, ArrowDown: j + 1, ArrowRight: j + 1, Home: 0, End: o.length - 1 }[e.key];
      if (to === undefined || e.altKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); setPick(o[(to + o.length) % o.length], false);
    };
  });
  const KEYS = ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "PageDown", "PageUp", "Home", "End"];
  const hearLet = () => { const lane = shapeLane(); if (lane && !G.playing) hearLane(lane); };
  document.querySelectorAll("#shapepop [data-ctl]").forEach(el => {
    const k = el.dataset.ctl, c = L2MV.CTL[k];
    el.oninput = () => setCtl(k, +el.value);
    el.onchange = hearLet;
    el.onkeydown = e => {
      const lane = shapeLane(), v = lane ? laneCtl(lane)[k] : sndCtl()[k], st = e.shiftKey ? 5 : 1;
      const to = { ArrowLeft: v - st, ArrowDown: v - st, ArrowRight: v + st, ArrowUp: v + st, PageDown: v - c.page, PageUp: v + c.page, Home: c.min, End: c.max }[e.key];
      if (to === undefined) return;
      e.preventDefault(); setCtl(k, to);
    };
    el.onkeyup = e => { if (KEYS.includes(e.key)) hearLet(); };
  });
  syncSound();
  if (G.shapeOpen) setShape(true, false);
}
function setSpaceCtl(id, sp) {
  if (sp) G.spacectl[id] = sp; else delete G.spacectl[id];
  G.spacectl = L2MV.readSpace(JSON.stringify(G.spacectl));
  store.set("l2m.spacectl", JSON.stringify(G.spacectl));
}
function setSpace(v) {
  dropUndo();
  const sp = spaceOf(G.snd);
  setSpaceCtl(G.snd, v <= SPACE_OFF ? null : { amt: v, size: sp ? sp.size : L2MV.SPACE.size });
  syncSound();
}
function dropUndo() { if (G.undo || G.msay) { G.undo = null; G.msay = null; } }
async function loopBuf(i) {
  if (S[i].buffer) return S[i].buffer;
  const bytes = await audioBytes(DATA[i].id), dc = ctx || new OfflineAudioContext(1, 1, 48000), b = await dc.decodeAudioData(bytes);
  if (!S[i].buffer) S[i].buffer = b;
  return S[i].buffer;
}
const rowsKey = rows => SLOTS.map(s => rows[s].rel.join(",") + "|" + (rows[s].timing_ms || []).join(",")).join(";");
function gateText(g) {
  return g.why === "nokick" ? "This loop has no kick lane to match on: your kit stays"
    : `This loop doesn't sound like drum-machine one-shots (its kick is still ${g.kickD.toFixed(1)} dB away): your kit stays`;
}
function syncMatch() {
  const b = $("matchbtn"); if (!b) return;
  const i = G.sel, shared = G.view === "shared", ok = !shared && !!(DATA[i] && DATA[i].lanes) && G.snd !== "clicks", run = G.matching;
  b.disabled = !ok || !!run;
  b.title = shared ? "needs the loop's audio: drop the loop itself to match it" : `set ${L2MV.label(G.snd)}'s Global, its lanes and Space so it sounds like this loop's drums (the preview only: the .mid doesn't change)`;
  $("matchundo").hidden = !(G.undo && G.undo.set === G.snd) || !!run;
  const say = $("matchsay");
  say.textContent = run ? `matching ${L2MV.label(run.set)}… (${((performance.now() - run.t0) / 1000).toFixed(1)} s)`
    : shared ? "needs the loop's audio" : G.msay && G.msay.i === i && G.msay.set === G.snd ? G.msay.text : "";
  say.title = say.textContent;
  const m = ok && S[i].match, h = m && m.hints[G.snd], el = $("matchhint");
  el.hidden = !h || !!run;
  if (h === "busy") el.innerHTML = `<span class="dim">comparing the other sets…</span>`;
  else if (h) {
    el.innerHTML = `Closest set: <b>${esc(L2MV.label(h.set))}</b> · <button class="link" id="matchthere" title="switch Sound to ${esc(L2MV.label(h.set))} and match there (${h.lead.toFixed(1)} dB closer than the next set)">Match there</button>`;
    $("matchthere").onclick = () => { const to = h.set; setSound(to); runMatch(G.sel, to); };
  }
}
async function runMatch(i, set, auto = false) {
  const a = DATA[i];
  if (G.matching || !a || !a.lanes || G.view !== "loop" || !L2MV.SETS[set]) return;
  const tok = {}, t0 = performance.now();
  G.matching = { i, set, t0, tok }; G.msay = null;
  const live = () => !!G.matching && G.matching.tok === tok && DATA[i] === a && G.sel === i && G.snd === set && G.view === "loop";
  const tick = setInterval(syncMatch, 100); syncMatch();
  let done = false;
  try {
    const buf = await loopBuf(i); if (!live()) throw new Error("aborted");
    const rows = slots(i), key = rowsKey(rows);
    let m = S[i].match;
    if (!m || m.key !== key || m.buf !== buf) m = S[i].match = { key, buf, sr: buf.sampleRate, M: L2MM.measureLoop(L2MM.mono(buf), buf.sampleRate, a, rows), per: {}, space: {}, hints: {} };
    if (m.M.kick && !m.per[set]) { const r = await L2MM.match(L2MV, m.sr, m.M, { sets: [set], alive: live }); m.per[set] = r.per[set]; }
    if (!live()) throw new Error("aborted");
    const P = m.per[set], g = L2MM.gate(m.M, P);
    if (!g.pass) G.msay = { i, set, text: gateText(g) };
    else {
      const sp = L2MM.split(m.M, P);
      if (!(set in m.space)) m.space[set] = (await L2MM.fitSpace(L2MV, m.sr, m.M, { set, per: m.per, ...sp }, { alive: live })).space;
      if (!live()) throw new Error("aborted");
      writeMatch(set, sp, m.space[set]);
      const n = Object.keys(sp.lanes).length, room = m.space[set];
      G.msay = { i, set, text: `Matched: ${L2MV.label(set)} · ${n} lane${n === 1 ? "" : "s"} · ${room ? `Space ${room.size} s ${fmtDb(room.amt)}` : "no Space"}` };
      if (auto) toast(`Matched <b>${esc(L2MV.label(set))}</b> to <b>${esc(a.file)}</b> (the preview only)`, "ok", "", { label: "Undo match", fn: undoMatch });
    }
    done = true;
  } catch (e) {
    if (e.message !== "aborted") { G.msay = { i, set, text: "the match failed: " + plainError(e.message) }; console.error(e); }
  } finally {
    clearInterval(tick);
    if (G.matching && G.matching.tok === tok) G.matching = null;
    syncSound();
  }
  if (done && shapeShown()) hintPass(i, set);
}
const shapeShown = () => G.shapeOpen || (!!G.sndOpen && G.snd !== "clicks");
async function hintPass(i, set) {
  const m = S[i] && S[i].match;
  if (!m || !m.per[set] || set in m.hints || G.matching || G.view !== "loop" || G.sel !== i || !m.M.kick) return;
  const have = Object.fromEntries(Object.entries(m.per).filter(([, p]) => p.toned));
  m.hints[set] = "busy"; syncMatch();
  const live = () => S[i] && S[i].match === m && shapeShown() && !G.matching && G.sel === i;
  try {
    const R = await L2MM.match(L2MV, m.sr, m.M, { sets: L2MM.SETS, have, alive: live });
    for (const [s, p] of Object.entries(R.per)) if (p.toned) m.per[s] = p;
    m.hints[set] = L2MM.hintOf(m.M, R, set);
  } catch (e) { delete m.hints[set]; if (e.message !== "aborted") console.error(e); }
  syncMatch();
}
function writeMatch(set, sp, room) {
  G.undo = { set, ctl: G.sndctl[set], lanes: G.lanectl[set], space: G.spacectl[set] };
  putSet(set, sp.global, Object.keys(sp.lanes).length ? sp.lanes : undefined, room ? { amt: room.amt, size: room.size } : undefined);
}
function putSet(set, ctl, lanes, space) {
  if (ctl && !L2MV.isCentre(ctl)) G.sndctl[set] = { ...ctl }; else delete G.sndctl[set];
  if (lanes) G.lanectl[set] = JSON.parse(JSON.stringify(lanes)); else delete G.lanectl[set];
  G.sndctl = L2MV.readCtl(JSON.stringify(G.sndctl)); G.lanectl = L2MV.readLanes(JSON.stringify(G.lanectl));
  store.set("l2m.soundctl", JSON.stringify(G.sndctl)); store.set("l2m.lanectl", JSON.stringify(G.lanectl));
  setSpaceCtl(set, space || null);
}
function undoMatch() {
  const u = G.undo; if (!u) return;
  putSet(u.set, u.ctl, u.lanes, u.space);
  G.undo = null; G.msay = { i: G.sel, set: u.set, text: "Match undone: the set is as it was" };
  syncSound();
}
const KITC = `<div class="tgrp kitg"><span id="kitcl">Kit</span><span class="kitc" role="group" aria-labelledby="kitcl"><button class="mini" id="kitprev" aria-label="Previous kit ([)" title="previous kit ([)">‹</button><select id="kitc" aria-label="Kit"></select><button class="mini" id="kitnext" aria-label="Next kit (])" title="next kit (])">›</button></span><div class="pchips" id="kitchips" role="radiogroup" aria-labelledby="kitcl"></div></div>`;
function setKit(name, refocus) {
  if (!G.kits[name] || name === G.kit) return;
  G.kit = name; $("kit").value = name; renderAll();
  const el = refocus && document.querySelector(refocus); if (el) el.focus({ preventScroll: true });
}
function stepKit(d, refocus) { const ks = Object.keys(G.kits), j = ks.indexOf(G.kit); if (ks.length) setKit(ks[((j + d) % ks.length + ks.length) % ks.length], refocus); }
function wireKit() {
  const sel = $("kitc"); if (!sel) return;
  sel.innerHTML = Object.keys(G.kits).map(k => `<option ${k === G.kit ? "selected" : ""}>${esc(k)}</option>`).join("");
  sel.onchange = () => setKit(sel.value, "#kitc");
  $("kitprev").onclick = () => stepKit(-1, "#kitprev"); $("kitnext").onclick = () => stepKit(1, "#kitnext");
  const ks = Object.keys(G.kits), kc = $("kitchips");
  kc.innerHTML = ks.map((k, j) => `<button class="mini" role="radio" data-k="${j}" aria-checked="${k === G.kit}" tabindex="${k === G.kit ? 0 : -1}">${esc(k.split(" /")[0])}</button>`).join("");
  kc.querySelectorAll("[data-k]").forEach(b => {
    b.onclick = () => setKit(ks[+b.dataset.k], `#kitchips [data-k="${b.dataset.k}"]`);
    b.onkeydown = e => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d) return;
      e.preventDefault(); const j = (ks.indexOf(G.kit) + d + ks.length) % ks.length; setKit(ks[j], `#kitchips [data-k="${j}"]`); };
  });
}
function wireSquares() { document.querySelectorAll(".seg[data-sq] button").forEach(b => b.onclick = () => setSquares(b.dataset.v)); markSquares(); }

const STATIC = !!window.L2M_STATIC;
const backend = () => window.L2M_BACKEND;
const SHARE = STATIC ? import("./share.js") : null;
G.shareMatch = store.get("l2m.sharematch") === "1";
G.shared = null;
const DRAG_DATA = /[?&]drag=data\b/.test(location.search);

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
const midHref = st => STATIC ? (DRAG_DATA ? st.savedData : st.savedUrl) : `/api/mid?path=${encodeURIComponent(st.saved)}`;
const dragUrl = st => STATIC ? (DRAG_DATA ? st.savedData : st.savedUrl) : `${location.origin}/api/mid?path=${encodeURIComponent(st.saved)}`;
function downloadUrl(url, name) { const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

let toastTimer;
function toast(html, kind = "ok", detail = "", act = null, ms = 0) {
  const el = $("toast");
  el.innerHTML = (kind === "tip" ? "" : `<span class="${kind === "ok" ? "ok" : "bad"}" aria-hidden="true">${kind === "ok" ? "✓" : "!"}</span>`) + `<span>${html}</span>`;
  if (act) { const b = document.createElement("button"); b.className = "mini"; b.textContent = act.label; b.onclick = act.fn; el.append(b); }
  el.title = detail; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), ms || (act ? 8000 : kind === "ok" ? 2800 : 6500));
}
const folderName = d => esc(String(d || "").replace(/\/+$/, "").split("/").pop() || d || "");
const showIn = path => ({ label: "Show in Finder", fn: () => api("/api/reveal", { path }).catch(e => fail(e, "Reveal")) });
function plainError(raw) {
  let s = String(raw || "failed").split("\n")[0].replace(/^[A-Za-z]*(Error|Exception): */, "");
  s = s.replace(/'[^']*\/[^']*'|"[^"]*\/[^"]*"/g, "the file").replace(/(^|\s)\/\S+/g, "$1…");
  return s.length > 140 ? s.slice(0, 137) + "…" : s;
}
function fail(e, what = "") { const raw = (e && e.message) || String(e); toast(esc((what ? what + ": " : "") + plainError(raw)), "bad", raw); }

const PARENTS = ["snare", "ohat", "perc"], SPLITS = ["clap", "cymbal", "lowperc"];
function fmix32(h) { h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return h >>> 0; }
const spreadSteps = sp => Math.max(0, Math.min(10, Math.floor((+sp || 0) / 10 + 0.5)));
const spreadPicks = (sp10, seed, pair, step) => sp10 > 0 && (fmix32(Math.imul(seed, 0x9E3779B1) ^ Math.imul(pair, 0x85EBCA77) ^ Math.imul(step, 0xC2B2AE3D)) & 0xFFFF) < sp10 * 6554;
function decMoves(text) {
  const out = {};
  for (const part of String(text || "").split(",")) {
    const m = /^([a-z]+):([0-9]{1,3})>([a-z]+)$/.exec(part.replace(/^ +| +$/g, ""));
    if (!m) continue;
    const lane = m[1], step = +m[2], to = m[3];
    if (SLOTS.indexOf(lane) >= 0 && SLOTS.indexOf(lane) < 5 && step >= 1 && step <= 64 && (SPLITS.includes(to) || to === lane)) out[`${lane}:${step - 1}`] = to;
  }
  return out;
}
const encMoves = mv => Object.keys(mv).map(key => { const [lane, k] = key.split(":"); return [SLOTS.indexOf(lane), +k, lane, mv[key]]; })
  .sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(([, k, lane, to]) => `${lane}:${k + 1}>${to}`).join(",");
function spreadMoves(out, n, roles, spread, seed, moves) {
  const sp = spreadSteps(spread);
  for (const s of SLOTS) out[s] = { ...out[s], rel: [...out[s].rel], timing_ms: [...out[s].timing_ms], org: [], hand: [] };
  if (sp <= 0 && !Object.keys(moves).length) return;
  const held = {};
  SPLITS.forEach((to, r) => { held[to] = out[to].rel.map(v => roles[PARENTS[r]] !== PARENTS[r] || v > 0); });
  const move = (x, y, k, hand) => {
    out[y].rel[k] = out[x].rel[k]; out[y].timing_ms[k] = out[x].timing_ms[k]; out[x].rel[k] = 0; out[x].timing_ms[k] = 0;
    held[y][k] = true; out[y].org[k] = x; if (hand) out[y].hand[k] = true;
  };
  for (let k = 0; k < n; k++) {
    const done = new Set();
    for (const lane of SLOTS.slice(0, 5)) {
      const to = moves[`${lane}:${k}`];
      if (SPLITS.includes(to) && out[lane].rel[k] > 0 && !held[to][k]) { move(lane, to, k, true); done.add(lane); }
    }
    PARENTS.forEach((lane, r) => {
      const to = SPLITS[r];
      if (done.has(lane) || !spreadPicks(sp, seed, r, k) || held[to][k] || !(out[lane].rel[k] > 0)) return;
      if (moves[`${lane}:${k}`] === lane) out[lane].hand[k] = true;
      else move(lane, to, k, false);
    });
  }
}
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
  spreadMoves(out, n, st.roles, st.spread, st.seed, st.moves);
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
  const qf = k % 2 ? (swingFound(a) - 50) / 50 * six : 0;
  return Math.max(-lim, Math.min(lim, q + f * ((raw || 0) - qf)));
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
function fmtPush(ms) { return Math.abs(ms) < 1.5 ? `on grid` : ms < 0 ? `<span class="push">−${Math.abs(ms).toFixed(0)} ms</span>` : `<span class="drag">+${ms.toFixed(0)} ms</span>`; }
function readoutTip(r) {
  const p = Math.abs(r.push) < 1.5 ? "on the grid" : r.push < 0 ? `${Math.abs(r.push).toFixed(0)} ms early (a push)` : `${r.push.toFixed(0)} ms late (a drag)`;
  return `Timing of the ${r.n} hits written: the on-beats sit ${p}; ±${r.tight.toFixed(0)} ms = how tight the hits sit around that; ` +
    (r.swing != null ? `the off-beats swing ${r.swing.toFixed(0)} %.` : "no swing read (too few off-beats).") +
    " Each step's timing is a mean over the loop's cycles, so in a loop longer than the output the tightness under-reads the jitter between cycles.";
}
const flags = a => a.tempo && a.tempo.confidence < FLAG_TEMPO ? ["tempo unsure"] : [];

function confWord(c) { return c >= SURE ? ["sure", "ok"] : c >= FLAG_TEMPO ? ["check", "mid"] : ["unsure", "low"]; }
function confColor(c) { return css(confWord(c)[1]); }
function conf(c) { const [w, k] = confWord(c); return `<span class="dot" style="background:var(--${k})" role="img" aria-label="confidence ${Math.round(c * 100)} % (${w})" title="confidence ${Math.round(c * 100)} % (${w})"></span>`; }

const sigOf = i => JSON.stringify(payload(i));
function stateOf(i) { const a = DATA[i], st = S[i]; if (!a || !a.lanes || !st || !st.savedSig) return ""; return sigOf(i) === st.savedSig ? "saved" : "edited"; }
const STATE_TIP = { saved: "the saved .mid matches what you see", edited: "changed since it was saved: drag or save again" };
const loopsReady = () => DATA.filter(a => a.lanes).length;
function markState() {
  renderList();
  const el = $("lstatus"), i = G.sel;
  if (el) { const s = stateOf(i); el.className = "status" + (s === "saved" ? " ok" : ""); el.title = STATE_TIP[s] || "";
            el.textContent = s === "saved" ? "✓ saved" : s === "edited" ? "● edited since saved" : ""; }
  const so = $("saveone"); if (so && G.view === "loop") so.dataset.st = stateOf(i);
  renderHeader();
}

function renderHeader() {
  const kit = G.kit.split(" /")[0], song = G.mode === "song";
  $("setsum").textContent = `${kit}${song ? "" : ` · ${G.bars} bar${G.bars === "1" ? "" : "s"}`} · ${G.layout === "tracks" ? "8 tracks" : "1 track"}`;
  const n = loopsReady();
  $("saveallt").textContent = n ? `Save all (${n})` : "Save all";
  $("saveall").disabled = !n;
  { const w = STATIC ? "Download all" : "Save all"; $("saveall2t").textContent = n > 1 ? `${w} (${n})` : w; $("saveall2").disabled = !n; }
  $("saveall").title = STATIC ? "download every open loop's .mid (one zip for two or more)" : `write every open loop's .mid into the output folder: ${G.outdir || ""}`;
  document.body.classList.toggle("view-batch", G.view === "batch" && !song);
  document.body.classList.toggle("view-shared", G.view === "shared" && !song);
  const k = G.kits[G.kit];
  if (k) $("kitnotes").textContent = `Kick ${k.kick} · Snare ${k.snare} · C.Hat ${k.chat} · O.Hat ${k.ohat} · Perc ${k.perc} · Clap ${k.clap}`;
}
function setMenu(open, refocus = true) {
  G.menu = open; $("pop").hidden = !open; $("setbtn").setAttribute("aria-expanded", String(open));
  if (open) { if (G.sndOpen) setSndSheet(false, false); if (G.shapeOpen) setShape(false, false); if (G.shareOpen) setSharePop(false, false); if (PHONE.matches) $("pop").focus({ preventScroll: true }); else $("kit").focus(); }
  else if (refocus) $("setbtn").focus();
  syncSheets();
}
function syncSheets() {
  if (!$("sndsheet")) G.sndOpen = false;
  document.body.classList.toggle("snd-open", !!G.sndOpen && PHONE.matches);
  document.body.classList.toggle("sheet-open", (!!G.sndOpen && PHONE.matches) || ["pop", "shapepop", "sharepop"].some(id => $(id) && !$(id).hidden));
}
const sndLabel = () => `${L2MV.label(G.snd)} · ${G.kit}`;
function setSndSheet(open, refocus = true) {
  G.sndOpen = open && PHONE.matches; const b = $("sndbtn"); if (b) b.setAttribute("aria-expanded", String(G.sndOpen));
  if (G.sndOpen) { if (G.menu) setMenu(false, false); if (G.shareOpen) setSharePop(false, false); $("sndsheet").focus({ preventScroll: true }); hintPass(G.sel, G.snd); }
  else { if (G.shapeOpen) setShape(false, false); if (refocus && b) b.focus({ preventScroll: true }); }
  syncSheets();
}
function closeSheets() { if (G.shapeOpen) { setShape(false, false); if (G.sndOpen) return syncSheets(); } if (G.sndOpen) setSndSheet(false, false); if (G.menu) setMenu(false, false); if (G.shareOpen) setSharePop(false, false); if (G.shapeOpen) setShape(false, false); syncSheets(); }

function renderList() {
  document.body.classList.toggle("no-loops", !DATA.length);
  $("list").innerHTML = DATA.map((a, i) => {
    if (a.busy) return `<div class="item skip"><div class="n">${esc(a.file)}</div><div class="m busy">analysing…</div></div>`;
    if (a.error) return `<div class="item skip" title="${esc(a.error)}"><div class="n">${esc(a.file)}</div><div class="m err">${esc(plainError(a.error))}</div></div>`;
    if (a.skipped) return `<div class="item skip"><div class="n">${esc(a.file)}</div><div class="m">skipped: ${esc(a.skipped)}</div></div>`;
    const st = S[i], s = stateOf(i), name = st.saved ? st.saved.split("/").pop() : "";
    const tip = `${a.file}${a.cut && a.cut.value ? " · cut" : ""}`;
    const state = s ? `<span class="st ${s}" title="${STATE_TIP[s]}">${s === "saved" ? "✓ saved" : "● edited"}</span>` : "";
    const fl = flags(a).length ? `<div class="flagm" title="tempo confidence under ${FLAG_TEMPO}: check the tempo and bars (÷2 / ×2)">⚑ ${flags(a).join(" · ")}</div>` : "";
    const drag = s === "saved" ? `<a class="drag" draggable="true" data-i="${i}" href="${esc(midHref(st))}" download="${esc(name)}" aria-label="Drag ${esc(name)} into Reason" title="drag into Reason">⤓ .mid</a>` : "";
    return `<div class="itemw"><button class="item ${i === G.sel ? "sel" : ""} ${drag ? "has-drag" : ""}" data-i="${i}" title="${esc(tip)}" ${i === G.sel ? `aria-current="true"` : ""}><div class="n">${esc(a.file)}</div>
      <div class="m">${conf(Math.min(a.tempo.confidence, a.phase.confidence))}
      ${(+a.tempo.value).toFixed(a.tempo.value % 1 ? 2 : 0)} bpm · ${a.bars.value} bar${a.bars.value > 1 ? "s" : ""}${a.kind.value === "stem" ? " · stem " + a.kind.detail.lane : ""}${state}</div>${fl}</button>${drag}</div>`;
  }).join("");
  document.querySelectorAll("#list .item[data-i]").forEach(el => {
    el.onclick = () => select(+el.dataset.i);
    el.onkeydown = e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const d = e.key === "ArrowDown" ? 1 : -1;
      for (let k = +el.dataset.i + d; k >= 0 && k < DATA.length; k += d) if (DATA[k].lanes) {
        select(k); const nx = document.querySelector(`#list .item[data-i="${k}"]`); if (nx) nx.focus(); return; }
    };
  });
  document.querySelectorAll("#list a.drag").forEach(el => el.addEventListener("dragstart", e => {
    const i = +el.dataset.i, st = S[i];
    if (stateOf(i) !== "saved") { e.preventDefault(); return; }
    e.dataTransfer.setData("DownloadURL", `audio/midi:${st.saved.split("/").pop()}:${dragUrl(st)}`);
  }));
}

function card(label, stp, val, unit, opt = {}) {
  const c = stp.confidence, ov = stp.source === "override", src = SRC[stp.source] || stp.source;
  const reset = ov ? `<button class="mini" data-reset="${opt.field}" aria-label="${label}: back to the suggestion" title="back to the suggestion (${esc(stp.detail && stp.detail.suggested != null ? stp.detail.suggested : "auto")})">↺</button>` : "";
  const why = !opt.noWhy && c < SURE && stp.detail && stp.detail.why ? `<div class="why">${esc(stp.detail.why)}</div>` : "";
  const act = (opt.act || "") + reset;
  return `<div class="card ${c < SURE ? "unsure" : ""}"><div class="k">${conf(c)}<span>${label}</span><span class="src ${ov ? "ov" : ""}" title="${esc(src)}">${esc(src)}</span></div>
    <div class="v">${val}${unit ? `<span class="u">${unit}</span>` : ""}${opt.extra || ""}</div>${act ? `<div class="act">${act}</div>` : ""}${why}${opt.below || ""}</div>`;
}

function octButtons(a) {
  const b = a.bars.value;
  const half = b <= 1 ? `disabled title="already 1 bar: it can't be halved"` : `title="half time: half the tempo, half the bars (same length)"`;
  const dbl = b >= 16 ? `disabled title="already 16 bars: the most there is"` : `title="double time: twice the tempo, twice the bars (same length)"`;
  return `<button class="mini" data-oct="0.5" aria-label="Half time" ${half}>÷2</button><button class="mini" data-oct="2" aria-label="Double time" ${dbl}>×2</button>`;
}
function barAlternatives(a) {
  const c = a.bars.source === "bars" && a.bars.detail && a.bars.detail.candidates;
  if (!c || !c.length) return "";
  return `<div class="alts"><span class="u">or</span>${c.map(x => `<button class="chip alt" data-cand="${x.bars},${x.bpm}" title="its score: ${Math.max(0, Math.round(x.rel * 100))} % of the best. Click to use it (pins the bars and the tempo).">${x.bars} bar${x.bars > 1 ? "s" : ""} · ${x.bpm}</button>`).join("")}</div>`;
}

const cutLive = a => ((a.cut.detail || {}).cycles || {}).lanes > 1;
function cutRow(a) {
  const c = a.cut, d = c.detail || {}, cyc = d.cycles || {}, on = !!c.value, ov = c.source === "override", live = cutLive(a);
  const tip = live ? "keep only hits every 2-bar cycle repeats: for cuts from songs, where bass and synths drift"
    : `no effect on the grid here: at Length ${a.out_bars} this ${a.bars.value}-bar loop gives the lanes only one cycle, so there is nothing to compare` +
      ((cyc.layers || 1) > 1 ? " (the main layers still fold 2-bar cycles)" : "");
  const reset = ov ? ` <button class="mini" data-cutreset aria-label="Cut from a song: back to the default (off)" title="back to the default (off)">↺</button>` : "";
  return `<span><label class="switch ${live ? "" : "dis"} ${ov ? "override" : ""}" title="${esc(tip)}"><input type="checkbox" id="cut" ${on ? "checked" : ""} ${live ? "" : "disabled"}> Cut from a song</label>${reset}</span>`;
}
function cutHint(a) {
  const d = a.cut.detail || {};
  return d.suggested && !a.cut.value && cutLive(a)
    ? `<button class="chip hint" id="cuthint" title="spectral flatness ${d.flatness} (under 0.45 = tonal). Click to switch Cut from a song on.">sounds tonal: a cut from a song?</button>` : "";
}

function swingCard(a) {
  const sw = swingUsed(a), read = +a.swing.value, off = (a.swing.detail && a.swing.detail.offbeats) || 0;
  const tip = `${off} off-beats read. At Feel 0 the off-beat sixteenths are written this late when it's applied: a value you typed, or a clear detection (4 % or more off straight, confidence 60 % or more)`;
  if (sw !== 50)
    return card("Swing", a.swing, `<input type="number" step="0.5" min="40" max="75" value="${a.swing.value}" data-f="swing" aria-label="Swing, %" title="${esc(tip)}">`, "%",
                { field: "swing", act: `<button class="mini" data-swing="50" title="write the off-beats straight (pins 50 %)">Straight</button>` });
  const offer = a.swing.source !== "override" && Math.abs(read - 50) >= 1;
  const why = offer ? `<div class="why" title="${esc(tip)}">read ${read} %, ${a.swing.confidence < 0.6 ? "not sure enough to apply" : "too close to straight to apply"}</div>` : "";
  return card("Swing", a.swing, `<span class="big" title="${esc(tip)}">Straight</span>`, "",
              { field: "swing", noWhy: true, below: why, act: offer ? `<button class="mini accent" data-swing="${read}" title="write the off-beats ${read} % late (pins it)">Use ${read} %</button>` : "" });
}

function laneShown() { return true; }
function laneSub(i, s, L, H) {
  const a = DATA[i], st = S[i], lane = L[s], li = SLOTS.indexOf(s);
  if (lane.moved) return `<div class="from">→ played as ${NAME[lane.moved]}</div>`;
  let pre = "";
  if (lane.from) pre = `from the ${NAME[lane.from]} lane`;
  else if (s === "lowperc" && a.separated) pre = "drumsep's toms stem";
  else if (li >= 5 && st.exp) pre = "per-hit split";
  let came = "";
  if (li >= 5) {
    const sp = lane.org.filter((o, k) => o && !lane.hand[k]).length, hd = lane.org.filter((o, k) => o && lane.hand[k]).length;
    came = [sp ? `${sp} hit${sp === 1 ? "" : "s"} moved here by Spread` : "", hd ? `${hd} by hand` : ""].filter(Boolean).join(", ");
    if (came) came += ". ";
  }
  let tm = "";
  if (li < 5 || H[s].some(Boolean)) {
    const r = readout(lane.timing_ms, lane.rel, H[s], sixMs(a));
    tm = r ? `<span title="${esc(came + readoutTip(r))}">${fmtPush(r.push)} · ±${r.tight.toFixed(0)}</span>` : `<span title="${esc(came)}fewer than 2 hits written: too few to time">—</span>`;
  } else if (li >= 5 && !lane.rel.some(v => v > 0)) tm = `<span title="drag a note up from Snare, Open Hat, Perc (any of lanes 1–5) to an empty cell here, or raise Spread">empty</span>`;
  return `<div class="tm">${pre ? esc(pre) + (tm ? " · " : "") : ""}${tm}</div>`;
}
const origin = (L, s, k) => L[s].rel[k] > 0 ? (SLOTS.indexOf(s) < 5 ? s : L[s].org[k] || null) : null;
function laneCells(i, s, L, H) {
  const a = DATA[i], st = S[i], lane = L[s], col = sq(s);
  return lane.rel.map((v, k) => {
    const o = origin(L, s, k), mv = o ? ` mv${lane.hand[k] ? " hand" : ""}" tabindex="-1" role="button" aria-roledescription="movable note` : "";
    const on = H[s][k] > 0, tm = lane.timing_ms[k];
    const from = o && o !== s ? ` (from ${NAME[o]}${lane.hand[k] ? ", by hand" : ", by Spread"})` : lane.hand[k] ? " (held here by hand)" : "";
    const tip = `${NAME[s]} step ${k + 1}: ${v > 0 ? Math.round(v * 100) + " %" + (tm ? `, ${tm > 0 ? "+" : ""}${tm} ms` : "") + (on ? "" : " (heard, not written: right of the lane density thumb)") + from : "—"}${o ? ". Drag it to a lane 6–8 or back home, or Alt + ↑ / ↓" : ""}`;
    const fill = v > 0 ? (on ? `<div class="f" style="background:${col};opacity:${lvl(v)}"></div>` : `<div class="g"></div>`) : "";
    const tick = on && st.feel > 0 ? `<div class="mt" style="left:${(50 + 100 * shapedMs(a, st.feel / 100, k, tm) / sixMs(a)).toFixed(1)}%"></div>` : "";
    return `${k && k % 16 === 0 ? '<div class="bar"></div>' : ""}<div class="c ${k % 4 === 0 ? "beat" : ""} ${on ? "on" : ""}${mv}" data-k="${k}" title="${tip}">${fill}${tick}</div>`;
  }).join("");
}
const laneDens = (i, s) => Math.round((1 - thrOf(i, s)) * 100);
const LD_MAX = 98;
function faderInner(i, s, L) {
  const lane = L[s], t = thrOf(i, s), p = 1 - t, col = sq(s);
  const dots = lane.rel.map(v => v > 0 ? `<span class="d ${v >= t ? "" : "out"}" style="left:${((1 - v) * 100).toFixed(1)}%${v >= t ? `;background:${col}` : ""}"></span>` : "").join("");
  return `<div class="ln"></div><div class="on" style="width:${(p * 100).toFixed(1)}%"></div>${dots}` +
    (lane.knee > 0 ? `<span class="kn" style="left:${((1 - lane.knee) * 100).toFixed(1)}%"></span>` : "") +
    `<span class="th" style="left:${(p * 100).toFixed(1)}%"></span>`;
}
const laneOff = (st, s) => -Math.round(st.trim[s] * 100);
const signed = v => v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0";
function faderAria(i, s, L) {
  const v = laneDens(i, s), off = laneOff(S[i], s), kn = L[s].knee;
  return { now: v, text: `${v} %${off ? `, Density ${signed(off)}` : ""}${kn > 0 ? `, knee ${Math.round((1 - kn) * 100)} %` : ""}` };
}
const isMuted = (st, s) => st.mute[s] || (Object.values(st.solo).some(Boolean) && !st.solo[s]);
function laneRow(i, s, L, H, r) {
  const st = S[i], kit = G.kits[G.kit] || {}, ar = faderAria(i, s, L), short = SHORT[ROLES[s] ? st.roles[s] : s];
  const nm = ROLES[s] ? `<select data-role="${s}" aria-label="${NAME[s]} lane plays as">${ROLES[s].map(o => `<option value="${o}" ${st.roles[s] === o ? "selected" : ""}>${NAME[o]}</option>`).join("")}</select>` : `<span class="ln">${NAME[s]}</span>`;
  return `<tr data-lane="${s}" class="${isMuted(st, s) ? "muted" : ""}" style="--r: ${r}"><td class="lname"><div class="nm${ROLES[s] ? " sel" : ""}">${nm}<span class="sn" aria-hidden="true">${short}</span></div><div class="tmw">${laneSub(i, s, L, H)}</div></td>
    <td class="cellsc"><div class="cells">${laneCells(i, s, L, H)}</div></td>
    <td class="thr"><span class="fn" aria-hidden="true">${short}</span><div class="lf" role="slider" tabindex="0" data-lf="${s}" aria-label="${NAME[s]} lane density" aria-valuemin="0" aria-valuemax="${LD_MAX}" aria-valuenow="${ar.now}" aria-valuetext="${ar.text}"
      title="${NAME[s]}'s lane density: right = more notes; the hits left of the thumb play. Drag, or ← → (Shift: 5), Home / End. ▲ = the knee, where the levels drop off">${faderInner(i, s, L)}</div><span class="lfv">${ar.now}</span></td>
    <td class="note">${kit[s]} ${noteName(kit[s])}</td>
    <td class="ms"><button class="${st.mute[s] ? "on" : ""}" data-m="${s}" aria-label="Mute ${NAME[s]}" aria-pressed="${!!st.mute[s]}" title="mute (a muted lane isn't saved)">M</button> <button class="${st.solo[s] ? "on" : ""}" data-s="${s}" aria-label="Solo ${NAME[s]}" aria-pressed="${!!st.solo[s]}" title="solo (preview only)">S</button></td></tr>`;
}
const noteCount = (st, H) => Object.entries(H).filter(([s]) => !st.mute[s]).reduce((t, [, r]) => t + r.filter(Boolean).length, 0);
function countText(i, H) { const a = DATA[i], n = a.lanes.kick.rel.length; return `${(+a.tempo.value).toFixed(2)} bpm · ${n / 16} bar${n > 16 ? "s" : ""} · ${noteCount(S[i], H)} notes`; }

const thumbAt = (v, max) => `calc(${(v / max * 100).toFixed(2)}% - ${(v / max * 14 - 7).toFixed(1)}px + ${(0.5 - v / max).toFixed(4)} * (var(--thumb) - 14px))`;
function densSay(st) {
  const offs = SLOTS.filter(s => laneOff(st, s)).map(s => `${NAME[s]} ${signed(laneOff(st, s))}`);
  return `default ${DEFAULT_DENSITY} %${offs.length ? ` · ${offs.length > 4 ? `${offs.slice(0, 3).join(", ")} + ${offs.length - 3} more` : offs.join(", ")}` : ""}`;
}
function shapeSay(a, st) {
  const sw = swingUsed(a);
  return {
    dens: densSay(st),
    feel: st.feel === 0 ? `on the grid${sw !== 50 ? `, swing ${sw} %` : ""}` : st.feel < 100 ? `${st.feel} % of the loop's push, drag and swing`
      : st.feel === 100 ? "the loop's own timing" : `the loop's timing, ${st.feel - 100} % stronger (at most 0.45 of a step)`,
    dyn: st.dyn === 0 ? "every hit at its lane's middle velocity" : st.dyn === 100 ? "velocities as heard" : st.dyn < 100 ? "accents softened" : "accents stronger",
    spread: st.spread === 0 ? "into Clap, Ride, Toms: off" : st.spread === 100 ? "into Clap, Ride, Toms: every hit" : "into Clap, Ride, Toms",
  };
}
function shapeRow(a, st) {
  const say = shapeSay(a, st);
  const knob = (id, label, mean, v, max, sayv, tick, phone) => `<div class="knob" id="k-${id}" title="${esc(sayv)}"><div class="top"><label for="${id}">${phone ? `<span class="dk">${label}</span><span class="pk">${phone}</span>` : label}</label><span class="say">${mean}</span><span class="val">${v} %</span></div>
    <div class="rng"><input type="range" min="0" max="${max}" value="${v}" id="${id}">${tick ? `<span class="tick" style="left:${thumbAt(100, 150)}" title="100 %: the loop"></span>` : ""}</div>
    <div class="say">${sayv}</div></div>`;
  return `<div class="shape s4"><h3 class="psect s-dens" title="right = more notes">Density<span class="sx">right = more notes</span></h3>
    ${knob("dens", "Density", "every lane at once", st.density, 100, say.dens, false, "All lanes")}
    <div class="eachl" title="M mute · S solo"><span>Each lane</span><span class="sx">M mute · S solo</span></div>
    <h3 class="psect s-feel">Feel and dynamics</h3>
    ${knob("feel", "Feel", "quantised → the loop's timing", st.feel, 150, say.feel, true)}
    ${knob("dyn", "Dynamics", "flat → as heard", st.dyn, 150, say.dyn, true)}
    <div class="knob" id="k-spread" title="${esc(say.spread)}"><div class="top"><label for="spread">Spread</label><span class="seed"><label for="seed">Seed</label><input type="number" id="seed" min="0" max="127" step="1" value="${st.seed}" title="which hits Spread moves: 0–127 (the same Seed as Screenprint's)"><button class="mini" id="seednext" aria-label="Next seed" title="next seed">⟳</button></span><span class="val">${st.spread} %</span></div>
      <div class="rng"><input type="range" min="0" max="100" step="10" value="${st.spread}" id="spread" title="moves a share of Snare, Open Hat and Perc hits into Clap, Ride / Crash and Low Perc / Toms; each is judged at its new lane's density"></div>
      <div class="say">${say.spread}</div></div></div>`;
}

const DEMO = { url: "demo/canopy-118.wav", name: "Canopy 118 BPM.wav" };
const HERO = `<div class="hero"><h2>Turn a drum loop into MIDI</h2>
  <p>Drop a loop and get its kick, snare, hats and percussion as up to 8 lanes of drum notes, for Kong, Redrum or any drum machine. It runs in your browser: nothing is uploaded.</p>
  <div class="cta"><button class="btn primary" id="herodemo" type="button">${ICON.play}Try a demo loop</button><button class="btn" id="herochoose" type="button">Choose loops…</button></div>
  <ol><li><span><b>Drop</b> a WAV, AIFF, MP3 or FLAC drum loop.</span></li>
    <li><span><b>Check</b> the tempo, where bar 1 starts and how many notes each lane writes.</span></li>
    <li><span><b>Drag</b> the MIDI into your DAW, or download the .mid.</span></li></ol>
  <div class="demo-note">The demo is Canopy, 118 bpm, one of Screenprint's factory loops.</div></div>`;
async function tryDemo(btn) {
  btn.disabled = true;
  try {
    const r = await fetch(DEMO.url);
    if (!r.ok) throw new Error(`the demo loop didn't load (HTTP ${r.status})`);
    await addFiles([new File([await r.blob()], DEMO.name, { type: "audio/wav" })]);
  } catch (e) { fail(e, "Demo"); if (btn.isConnected) btn.disabled = false; }
}
function renderMain() {
  G.shareOpen = false;
  const main = $("main");
  main.className = "";
  queueMicrotask(syncSheets);
  if (G.mode === "song") return renderSongMain();
  if (G.view === "shared") return renderShared();
  if (G.view === "batch") return renderBatch();
  const i = G.sel, a = DATA[i];
  if (!a || a.busy || a.skipped || a.error) {
    main.innerHTML = DATA.length ? `<div class="empty"><b>Pick a loop on the left</b></div>` : HERO;
    if (!DATA.length) { $("herodemo").onclick = e => tryDemo(e.currentTarget); $("herochoose").onclick = () => $("filepick").click(); }
    return;
  }
  main.className = "loopv";
  const st = S[i], n = a.lanes.kick.rel.length;
  const { L, H } = hitsOf(i);
  const kind = a.kind.value === "stem" ? "stem:" + a.kind.detail.lane : "mix";
  const opts = [["mix", "Full mix"], ["stem:KICK", "Stem: Kick"], ["stem:SNR", "Stem: Snare / Clap"], ["stem:HAT", "Stem: Hats"], ["stem:PERC", "Stem: Perc"]];
  let html = `<div class="titlebar"><h2 title="${esc(a.file)} · ${a.seconds.toFixed(2)} s · ${a.sr / 1000} kHz">${esc(a.file)}</h2><span class="meta">${a.seconds.toFixed(2)} s · ${a.sr / 1000} kHz${a.separated ? " · separated (drumsep)" : ""}</span>
    <span class="spacer"></span><span class="status" id="lstatus" role="status"></span>
    <div class="btn dragh" id="dragmidi" draggable="true" role="button" tabindex="0" aria-label="Drag MIDI into Reason" title="drag into Reason: always the MIDI you see now (it saves as you grab it)">${ICON.grip}Drag MIDI</div>
    <button class="btn" id="saveone" aria-label="${STATIC ? "Download .mid" : "Save .mid"}" title="${STATIC ? "download this loop's .mid" : `write this loop's .mid into the output folder: ${esc(G.outdir || "")}`}">${ICON.down}<span class="bl">${STATIC ? "Download .mid" : "Save .mid"}</span></button>
    ${STATIC ? `<div class="popwrap" id="sharewrap"><button class="btn" id="sharebtn" aria-label="Share" aria-haspopup="dialog" aria-expanded="false" aria-controls="sharepop" title="a link that plays this pattern and gives its .mid (no audio is sent)">${ICON.link}${ICON.share}<span class="bl">Share</span></button>
      <div class="pop sharepop" id="sharepop" role="dialog" aria-label="Share this pattern" tabindex="-1" hidden></div></div>` : ""}</div>`;
  html += `<div class="params"><h3 class="psect s-read">Read from the loop</h3>
    ${card("Tempo", a.tempo, `<input type="number" step="0.01" value="${a.tempo.value}" data-f="bpm" aria-label="Tempo, bpm">`, "bpm",
           { field: "bpm", act: octButtons(a), noWhy: a.tempo.source === "bars" })}
    ${card("Loop length", a.bars, `<input class="short" type="number" min="1" max="16" value="${a.bars.value}" data-f="bars" aria-label="Loop length, bars">`, "bars",
           { field: "bars", extra: a.bars.source !== "bars" && a.bars.detail && a.bars.detail.bars_raw ? `<span class="u" title="length in bars at this tempo">(${a.bars.detail.bars_raw})</span>` : "",
             below: barAlternatives(a) })}
    ${card("Bar 1 starts", a.phase, `<input class="short" type="number" value="${a.phase.value}" data-f="rotate" aria-label="Bar 1 starts, 16ths in">`, "16ths in",
           { field: "rotate", act: `<button class="mini" data-r="-1" aria-label="Bar 1 one 16th earlier">−1</button><button class="mini" data-r="1" aria-label="Bar 1 one 16th later">+1</button><button class="mini" data-r="8" aria-label="Bar 1 half a bar on">½ bar</button>` })}
    ${swingCard(a)}
    ${card("Source", a.kind, `<select data-f="kind" aria-label="Source">${opts.map(([v, t]) => `<option value="${v}" ${v === kind ? "selected" : ""}>${t}</option>`).join("")}</select>`, "",
           { field: "kind", noWhy: true, below: (a.kind.detail && a.kind.detail.hint ? `<div class="why">${esc(a.kind.detail.hint)}</div>` : "") + (cutHint(a) ? `<div class="chiprow">${cutHint(a)}</div>` : "") })}
  </div>`;
  html += `<div class="panel"><h3 class="psect s-prev">Preview</h3><div class="transport"><button class="play" id="play" aria-label="${G.playing ? "Stop" : "Play"} (Space)" title="play / stop (Space)">${playLabel(G.playing)}</button>
    <button class="sndbtn" id="sndbtn" aria-haspopup="dialog" aria-expanded="${G.sndOpen ? "true" : "false"}" aria-controls="sndsheet" title="${sndLabel()}: sound, kit, volume">${ICON.sound}<span class="sbl">Sound</span> ▾</button>
    <div class="sndsheet" id="sndsheet" role="dialog" aria-label="Preview sound" tabindex="-1"><h3 class="psect">Preview sound</h3>
    <div class="volg"><span class="vlab">Volume</span><label class="vol">Loop <input type="range" min="0" max="100" value="${G.vloop}" id="vloop" aria-label="Loop volume"></label>
    <label class="vol">MIDI <input type="range" min="0" max="100" value="${G.vmidi}" id="vmidi" aria-label="MIDI volume"></label></div>
    ${SOUND}${KITC}
    <div class="tgrp fromg"><span id="startl">From</span><div class="seg" id="start" role="group" aria-labelledby="startl"><button data-v="bar1">Bar 1</button><button data-v="loop">Loop start</button></div></div></div>
    ${SQUARES("sq", "sqt")}<span class="spacer"></span><span class="count" id="count">${countText(i, H)}</span></div>
    <h3 class="psect s-pat">Pattern<span class="sx count" id="count2">${countText(i, H)}</span></h3>`;
  html += `<div class="gridbox"><table class="grid"><tr class="steps"><td></td><td><div class="cells">` +
    Array.from({ length: n }, (_, k) => `${k && k % 16 === 0 ? '<div class="bar"></div>' : ""}<div class="stn">${k % 16 === 0 ? k / 16 + 1 : k % 4 === 0 ? "·" : ""}</div>`).join("") +
    `</div></td><td class="thr">lane density</td><td class="note">note</td><td></td></tr>`;
  let r = 0;
  [...SLOTS].reverse().forEach(s => {
    if (s === "perc") html += `<tr class="sep" style="--r: ${++r}"><td colspan="5"><div class="rule"></div></td></tr>`;
    if (laneShown(i, s, L)) html += laneRow(i, s, L, H, ++r);
  });
  html += `</table></div>${shapeRow(a, st)}
    <div class="more ${G.more ? "open" : ""}" id="more"><button class="tog" id="tog" aria-expanded="${G.more}" aria-controls="adv">${G.more ? "▾" : "▸"} More: trims, fine offset</button>
      <div class="adv" id="adv"><button class="btn" id="knees" title="set every lane's density to its knee (▲)">Snap to knees</button>
        <button class="btn" id="resettrims" title="every lane back to Density alone">Reset trims</button>
        ${st.exp ? `<label class="check" title="An older sheet's per-hit splits (retired: Spread replaced them). Untick to turn them off for this loop."><input type="checkbox" id="exp" checked> Per-hit splits (retired)</label>` : ""}
        <label class="vol" title="fine phase: ms the grid starts after the loop's first sample">Offset <input type="number" step="1" value="${a.offset_ms.value}" data-f="offset_ms" aria-label="Offset, ms"> ms</label>
        ${a.offset_ms.source === "override" ? `<button class="mini" data-reset="offset_ms" aria-label="Offset: back to the suggestion">↺</button>` : ""}
        ${cutRow(a)}<div class="sqmw">${SQUARES("sqm")}</div></div>
      <div class="legend"><span><span class="lg lvl"></span>shade = level (velocity): darker = quieter</span>
        <span><span class="lg tickl"><span></span></span>where the note lands (Feel above 0)</span>
        <span><span class="lg heard"></span>heard, but not written (right of the lane density thumb)</span>
        <span><span class="lg hand"></span>moved by hand: drag a note to a lane 6–8 or back home (or Alt + ↑ / ↓)</span>
        <span>▲ the knee: where a lane's levels drop off</span><span>a muted lane isn't saved; solo is for the preview only</span></div></div></div>`;
  main.innerHTML = html;
  wire();
  markState();
}

function patchRows(i) {
  if (i !== G.sel || !$("count")) return;
  const st = S[i], { L, H } = hitsOf(i);
  $("main").querySelectorAll("tr[data-lane]").forEach(tr => {
    const s = tr.dataset.lane;
    tr.querySelector(".cells").innerHTML = laneCells(i, s, L, H);
    tr.querySelector(".tmw").innerHTML = laneSub(i, s, L, H);
    const lf = tr.querySelector(".lf"), ar = faderAria(i, s, L);
    lf.innerHTML = faderInner(i, s, L); lf.setAttribute("aria-valuenow", ar.now); lf.setAttribute("aria-valuetext", ar.text);
    tr.querySelector(".lfv").textContent = ar.now;
    tr.classList.toggle("muted", isMuted(st, s));
  });
  $("count").textContent = countText(i, H);
  if ($("count2")) $("count2").textContent = $("count").textContent;
  const say = shapeSay(DATA[i], st);
  for (const [id, v] of [["dens", st.density], ["feel", st.feel], ["dyn", st.dyn], ["spread", st.spread]]) {
    const k = $("k-" + id); if (!k) continue;
    k.querySelector(".val").textContent = `${v} %`; k.querySelector(":scope > .say").textContent = say[id]; k.title = say[id];
  }
  if ($("seed") && document.activeElement !== $("seed")) $("seed").value = st.seed;
  const first = $("main").querySelector("table.grid .c.mv"); if (first) first.tabIndex = 0;
  if (G.fc) { const c = $("main").querySelector(`tr[data-lane="${G.fc.s}"] .c[data-k="${G.fc.k}"]`); if (c && c.classList.contains("mv")) c.focus({ preventScroll: true }); G.fc = null; }
  markState();
}

function rerender(sel) { renderMain(); const el = sel && document.querySelector(sel); if (el) el.focus({ preventScroll: true }); }

function setSeg(id, val, cb) {
  const el = $(id); if (!el) return;
  el.querySelectorAll("button").forEach(b => { const on = b.dataset.v === String(val); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.onclick = () => cb(b.dataset.v); });
}

function wireFader(el, i) {
  const s = el.dataset.lf, st = S[i];
  const set = v => { v = Math.max(0, Math.min(LD_MAX, Math.round(v))); st.trim[s] = (100 - v) / 100 - (1 - st.density / 100); patchRows(i); };
  const at = e => { const r = el.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); };
  let touch = null;
  el.addEventListener("pointerdown", e => { if (e.button !== 0) return; e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") touch = { x: e.clientX, y: e.clientY }; else at(e); });
  el.addEventListener("pointermove", e => {
    if (!el.hasPointerCapture(e.pointerId)) return;
    if (touch) { const dx = Math.abs(e.clientX - touch.x); if (dx < 6 || dx < Math.abs(e.clientY - touch.y)) return; touch = null; }
    at(e);
  });
  el.addEventListener("pointerup", e => { if (touch) at(e); touch = null; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); });
  el.addEventListener("pointercancel", () => { touch = null; });
  el.addEventListener("keydown", e => {
    const v = laneDens(i, s), step = e.shiftKey ? 5 : 1;
    const to = { ArrowLeft: v - step, ArrowDown: v - step, ArrowRight: v + step, ArrowUp: v + step, PageDown: v - 10, PageUp: v + 10, Home: 0, End: LD_MAX }[e.key];
    if (to === undefined) return;
    e.preventDefault(); set(to);
  });
}

const rowOf = (L, o, k) => L[o].rel[k] > 0 ? o : SPLITS.find(s => L[s].org[k] === o) || null;
function targetsOf(i, L, o, k, c) {
  const st = S[i], out = c !== o ? [o] : [];
  SPLITS.forEach((s, r) => { if (s !== c && !(L[s].rel[k] > 0) && st.roles[PARENTS[r]] === PARENTS[r]) out.push(s); });
  return out;
}
function placeNote(i, o, k, t) {
  const st = S[i], key = `${o}:${k}`, keep = st.moves[key];
  const tryWith = v => { if (v === undefined) delete st.moves[key]; else st.moves[key] = v; return rowOf(slots(i), o, k) === t; };
  if (tryWith(undefined) || tryWith(t)) return true;
  tryWith(keep);
  return false;
}
function moveNote(i, s, k, t) {
  const L = slots(i), o = origin(L, s, k);
  if (!o || !targetsOf(i, L, o, k, s).includes(t)) return false;
  if (!placeNote(i, o, k, t)) { toast("That cell is taken", "bad"); return false; }
  G.fc = { s: t, k }; patchRows(i);
  return true;
}
function wireNotes(i) {
  const grid = $("main").querySelector("table.grid");
  let drag = null;
  const cellAt = (s, k) => grid.querySelector(`tr[data-lane="${s}"] .c[data-k="${k}"]`);
  const clear = () => grid.querySelectorAll(".c.tgt, .c.dragging").forEach(c => c.classList.remove("tgt", "dragging"));
  grid.addEventListener("pointerdown", e => {
    const c = e.target.closest(".c.mv"); if (!c || e.button !== 0) return;
    const s = c.closest("tr").dataset.lane, k = +c.dataset.k, L = slots(i), o = origin(L, s, k);
    if (!o) return;
    e.preventDefault(); c.focus({ preventScroll: true });
    drag = { s, k, ts: targetsOf(i, L, o, k, s), t: null, id: e.pointerId };
    grid.setPointerCapture(e.pointerId); c.classList.add("dragging");
  });
  grid.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), tr = el && el.closest("tr[data-lane]");
    const t = tr && drag.ts.includes(tr.dataset.lane) ? tr.dataset.lane : null;
    if (t === drag.t) return;
    if (drag.t) cellAt(drag.t, drag.k).classList.remove("tgt");
    drag.t = t; if (t) cellAt(t, drag.k).classList.add("tgt");
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; clear();
    if (grid.hasPointerCapture(e.pointerId)) grid.releasePointerCapture(e.pointerId);
    if (e.type === "pointerup" && d.t) moveNote(i, d.s, d.k, d.t);
  };
  grid.addEventListener("pointerup", end); grid.addEventListener("pointercancel", end);
  grid.addEventListener("keydown", e => {
    const c = e.target.closest && e.target.closest(".c.mv"); if (!c) return;
    const s = c.closest("tr").dataset.lane, k = +c.dataset.k, li = SLOTS.indexOf(s), up = e.key === "ArrowUp";
    if (e.altKey && (up || e.key === "ArrowDown")) {
      const L = slots(i), o = origin(L, s, k), ts = targetsOf(i, L, o, k, s).map(t => SLOTS.indexOf(t)).filter(x => up ? x > li : x < li);
      e.preventDefault(); e.stopPropagation();
      if (ts.length) moveNote(i, s, k, SLOTS[up ? Math.min(...ts) : Math.max(...ts)]);
      return;
    }
    let next = null;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const cs = [...c.closest(".cells").querySelectorAll(".c.mv")], j = cs.indexOf(c);
      next = cs[j + (e.key === "ArrowRight" ? 1 : -1)];
    } else if (up || e.key === "ArrowDown") {
      const rows = SLOTS.map((x, j) => [x, j]).filter(([, j]) => up ? j > li : j < li).sort((x, y) => up ? x[1] - y[1] : y[1] - x[1]);
      for (const [x] of rows) { const n = cellAt(x, k); if (n && n.classList.contains("mv")) { next = n; break; } }
    }
    if (next) { e.preventDefault(); e.stopPropagation(); next.focus({ preventScroll: true }); }
  });
  const first = grid.querySelector(".c.mv"); if (first) first.tabIndex = 0;
}

function wireDrag(i) {
  const el = $("dragmidi");
  el.addEventListener("pointerdown", () => { if (stateOf(i) !== "saved") save(i, true).catch(e => fail(e, "Save")); });
  el.addEventListener("dragstart", e => {
    const st = S[i];
    if (stateOf(i) !== "saved") { e.preventDefault(); toast("Saving the .mid: drag again in a moment", "bad"); return; }
    const name = st.saved.split("/").pop();
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("DownloadURL", `audio/midi:${name}:${dragUrl(st)}`);
    e.dataTransfer.setData("text/uri-list", dragUrl(st));
  });
  el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); saveOne(); } });
}

function wire() {
  const i = G.sel, st = S[i], a = DATA[i];
  document.querySelectorAll("[data-role]").forEach(el => el.onchange = () => { st.roles[el.dataset.role] = el.value; rerender(`[data-role="${el.dataset.role}"]`); });
  $("main").querySelectorAll(".lf[data-lf]").forEach(el => wireFader(el, i));
  document.querySelectorAll("[data-m]").forEach(el => el.onclick = () => { st.mute[el.dataset.m] = !st.mute[el.dataset.m]; rerender(`[data-m="${el.dataset.m}"]`); });
  document.querySelectorAll("[data-s]").forEach(el => el.onclick = () => { st.solo[el.dataset.s] = !st.solo[el.dataset.s]; rerender(`[data-s="${el.dataset.s}"]`); });
  document.querySelectorAll("[data-f]").forEach(el => el.onchange = () => edit(i, { [el.dataset.f]: el.value }, `[data-f="${el.dataset.f}"]`));
  document.querySelectorAll("[data-reset]").forEach(el => el.onclick = () => {
    const f = el.dataset.reset; edit(i, f === "bpm" || f === "bars" ? { bpm: "auto", bars: "auto" } : { [f]: "auto" }); });
  document.querySelectorAll("[data-oct]").forEach(el => el.onclick = () => { const m = +el.dataset.oct, b = a.bars.value * m;
    edit(i, Number.isInteger(b) && b >= 1 ? { bpm: (a.tempo.value * m).toFixed(2), bars: b } : { bpm: (a.tempo.value * m).toFixed(2), bars: "auto" }, `[data-oct="${el.dataset.oct}"]`); });
  document.querySelectorAll("[data-cand]").forEach(el => el.onclick = () => { const [b, t] = el.dataset.cand.split(","); edit(i, { bars: b, bpm: t }); });
  document.querySelectorAll("[data-swing]").forEach(el => el.onclick = () => edit(i, { swing: el.dataset.swing }));
  document.querySelectorAll("[data-r]").forEach(el => el.onclick = () => edit(i, { rotate: (((a.phase.value + +el.dataset.r) % 32) + 32) % 32 }, `[data-r="${el.dataset.r}"]`));
  $("dens").oninput = e => { st.density = +e.target.value; patchRows(i); };
  $("feel").oninput = e => { st.feel = +e.target.value; patchRows(i); };
  $("dyn").oninput = e => { st.dyn = +e.target.value; patchRows(i); };
  $("cut").onchange = e => edit(i, { cut: e.target.checked ? "1" : "0" }, "#cut");
  if ($("cuthint")) $("cuthint").onclick = () => edit(i, { cut: "1" });
  document.querySelectorAll("[data-cutreset]").forEach(el => el.onclick = () => edit(i, { cut: "auto" }));
  if ($("exp")) $("exp").onchange = e => { st.exp = e.target.checked; rerender(st.exp ? "#exp" : "#tog"); };
  $("spread").oninput = e => { st.spread = +e.target.value; patchRows(i); };
  const setSeed = v => { st.seed = Math.max(0, Math.min(127, Math.trunc(+v) || 0)); patchRows(i); };
  $("seed").onchange = e => { setSeed(e.target.value); e.target.value = st.seed; };
  $("seednext").onclick = () => setSeed((st.seed + 1) % 128);
  wireNotes(i);
  $("knees").onclick = () => { const L = slots(i); for (const s of SLOTS) if (L[s].knee > 0) st.trim[s] = L[s].knee - (1 - st.density / 100); patchRows(i); };
  $("resettrims").onclick = () => { for (const s of SLOTS) st.trim[s] = 0; patchRows(i); };
  $("tog").onclick = () => { G.more = !G.more; store.set("l2m.more", G.more ? "1" : "0");
    $("more").classList.toggle("open", G.more); $("tog").setAttribute("aria-expanded", String(G.more)); $("tog").textContent = `${G.more ? "▾" : "▸"} More: trims, fine offset`; };
  $("play").onclick = togglePlay;
  $("vloop").oninput = e => { G.vloop = +e.target.value; if (loopGain) loopGain.gain.value = G.vloop / 100; };
  $("vmidi").oninput = e => setVmidi(+e.target.value);
  const startSeg = v => { G.start = v; setSeg("start", G.start, startSeg); restart(); };
  wireSound(); wireKit(); setSeg("start", G.start, startSeg); wireSquares();
  if ($("sndbtn")) $("sndbtn").onclick = () => setSndSheet(!G.sndOpen);
  $("saveone").onclick = saveOne;
  wireDrag(i);
  if ($("sharebtn")) $("sharebtn").onclick = () => setSharePop(!G.shareOpen);
}

async function edit(i, row, refocus) {
  try {
    const a = await api("/api/analyse", { id: DATA[i].id, row, out_bars: +G.bars, separate: G.sep });
    DATA[i] = a; renderList(); if (i === G.sel) rerender(refocus); restart();
  } catch (e) { fail(e); }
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
  const sh = leaveShared(), m = sh && sh.d.ok ? sh.d.match : null;
  if (sh) renderAll();
  for (const f of files) {
    const i = DATA.length;
    DATA.push({ file: f.name, busy: true }); S.push(newState());
    renderList();
    try {
      const buf = await f.arrayBuffer();
      let matched = false;
      if (m) { const be = await backend(); if (await be.matches(buf, m)) { await be.adoptRow(f.name, buf.byteLength, m.row); matched = true; } }
      const a = await api(`/api/load?name=${encodeURIComponent(f.name)}&out_bars=${G.bars}&separate=${G.sep ? 1 : 0}`, buf, true);
      DATA[i] = a; S[i] = newState(a);
      if (matched && a.lanes) {
        SLOTS.forEach((s, l) => { if (m.mutes >> l & 1) S[i].mute[s] = true; });
        G.sel = i;
        toast(`Opened <b>${esc(f.name)}</b> with the sender's settings`);
      } else if (m && !a.skipped) toast(`<b>${esc(f.name)}</b> isn't the shared loop, so it opened as an ordinary loop`, "bad");
      if (G.sel < 0 && !a.skipped) G.sel = i;
      if (a.song && G.song) { a.skipped = `${a.seconds} s: opened in Song → loops`; songFromCache(a.id, a.file); setMode("song"); }
    } catch (e) { DATA[i] = { file: f.name, error: e.message }; }
    renderAll();
    if (G.matchnew && G.sel === i && DATA[i].lanes && G.view === "loop" && G.mode === "loops" && G.snd !== "clicks") runMatch(i, G.snd, true);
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
function swingFound(a) { const s = a.swing; return s.source === "override" ? +((s.detail && s.detail.found) ?? s.value) : swingUsed(a); }

function payload(i) {
  const a = DATA[i], st = S[i], { L, H } = hitsOf(i), lanes = {}, timing = {};
  for (const s of SLOTS) { lanes[s] = st.mute[s] ? H[s].map(() => 0) : H[s]; timing[s] = L[s].timing_ms; }
  return { id: a.id, lanes, timing, bpm: a.tempo.value, steps: L.kick.rel.length, layout: G.layout, kit: G.kit,
           swing: swingUsed(a), swing_found: swingFound(a), feel: st.feel, dyn: st.dyn,
           ui: { roles: st.roles, density: st.density, trims: st.trim, exp: st.exp, feel: st.feel, dyn: st.dyn,
                 spread: st.spread, seed: st.seed, moves: encMoves(st.moves) } };
}
async function save(i, quiet = false) {
  const p = payload(i), sig = JSON.stringify(p);
  const r = await api("/api/save", p);
  const st = S[i];
  st.saved = r.path; st.savedSig = sig;
  if (STATIC) { st.savedUrl = r.url; st.savedData = r.data; if (!quiet) downloadUrl(r.url, r.name); }
  markState();
  return r;
}
async function saveOne() {
  const i = G.sel; if (i < 0 || !DATA[i] || !DATA[i].lanes) return;
  try { const r = await save(i); const name = esc((r.name || r.path).split("/").pop());
        if (STATIC) toast(`Downloaded <b>${name}</b>`, "ok", r.path);
        else toast(`Saved <b>${name}</b> to the <b>${folderName(G.outdir)}</b> folder`, "ok", r.path, showIn(r.path)); }
  catch (e) { fail(e, "Save"); }
}
async function saveAll() {
  const got = [];
  for (let i = 0; i < DATA.length; i++) if (DATA[i].lanes) try { got.push(await save(i, STATIC)); } catch (e) { return fail(e, `Save ${DATA[i].file}`); }
  if (!got.length) return;
  if (!STATIC) return toast(`Saved ${got.length} .mid file${got.length === 1 ? "" : "s"} to the <b>${folderName(G.outdir)}</b> folder`, "ok", G.outdir, showIn(got[0].path));
  if (got.length === 1) { downloadUrl(got[0].url, got[0].name); return toast(`Downloaded <b>${esc(got[0].name)}</b>`); }
  const b = await backend(), seen = new Map();
  b.downloadZip("loop2midi-mids.zip", got.map(r => {
    const n = (seen.get(r.name) || 0) + 1; seen.set(r.name, n);
    return { path: n > 1 ? r.name.replace(/\.mid$/, ` (${n}).mid`) : r.name, bytes: b.midBytes(r.path) };
  }));
  toast(`Downloaded <b>loop2midi-mids.zip</b> · ${got.length} .mid files`);
}

const muteBits = st => SLOTS.reduce((x, s, l) => x | (st.mute[s] ? 1 << l : 0), 0);
const stemOf = f => { const b = String(f).split("/").pop(), k = b.lastIndexOf("."); return k > 0 ? b.slice(0, k) : b; };
const bpmText = bpm => (+bpm).toFixed(2).replace(/\.?0+$/, "");
function levelsByDensity(i) {
  const st = S[i], keep = st.density, out = [];
  try {
    for (let d = 0; d <= 100; d++) {
      st.density = d;
      const { H } = hitsOf(i);
      out.push(Object.fromEntries(SLOTS.map(s => [s, st.mute[s] ? H[s].map(() => 0) : H[s]])));
    }
  } finally { st.density = keep; }
  return out;
}
async function shareLink(i) {
  if (stateOf(i) !== "saved") await save(i, true);
  const SH = await SHARE, be = await backend(), st = S[i], sh = await be.shareOf(st.saved, levelsByDensity(i));
  if (!sh) throw new Error("save the loop first");
  const share = { usq: SH.usqOf(sh.bpm), steps: sh.steps, swing: sh.swing, density: sh.density, dyn: sh.dyn, cands: sh.cands };
  let match = G.shareMatch ? { ...(await be.matchOf(DATA[i].id)), mutes: muteBits(st) } : null;
  const base = location.origin + location.pathname, enc = () => SH.encode(share, { kit: sh.kit, single: sh.single, title: st.shareTitle || "", match, base });
  let code;
  try { code = enc(); } catch (e) {
    if (!(match && !match.movesLeft && e.message === SH.TOO_LONG)) throw e;
    match = { ...(await be.matchOf(DATA[i].id, { moves: false })), mutes: muteBits(st) }; code = enc();
  }
  return { link: base + "#s=" + code, share, notes: SH.notesAt(share), sh, match };
}
function buildSharePop(i) {
  const st = S[i], stem = stemOf(DATA[i].file), shown = stem.length > 30 ? stem.slice(0, 29) + "…" : stem;
  $("sharepop").innerHTML = PHONE.matches ? `<h4>Share this pattern</h4>
    <div class="outrow"><input type="text" id="shareurl" readonly aria-label="Share link" spellcheck="false"><button class="btn primary" id="sharecopy">Copy</button></div>
    <div class="psub">No audio and no file name are sent.</div>
    <div class="row"><label for="sharetitle">Title</label><input type="text" id="sharetitle" placeholder="optional" spellcheck="false" autocomplete="off" value="${esc(st.shareTitle || "")}">
      <div class="hint"><button class="link" id="sharestem" title="${esc(stem)}">use “${esc(shown)}”</button></div></div>
    <label class="check"><input type="checkbox" id="sharematch" ${G.shareMatch ? "checked" : ""}> <span>Same file opens with my settings<span class="notes">Adds the file's fingerprint, not the audio or its name.</span></span></label>
    <details><summary>What's in the link</summary><ul class="has" id="sharehas"></ul><div class="notes" id="sharelen" role="status">making the link…</div>
      <div class="notes">Everything is after the <b>#</b>: browsers never send that part to a server, so the link is the only copy.</div></details>`
  : `<h4>Share this pattern</h4>
    <div class="row"><label for="sharetitle">Title</label><input type="text" id="sharetitle" placeholder="untitled pattern" spellcheck="false" autocomplete="off" value="${esc(st.shareTitle || "")}">
      <div class="hint">Optional. The file name isn't sent: <button class="link" id="sharestem" title="${esc(stem)}">use “${esc(shown)}”</button></div></div>
    <div class="sect"><h4>In the link</h4><ul class="has" id="sharehas"></ul>
      <label class="check"><input type="checkbox" id="sharematch" ${G.shareMatch ? "checked" : ""}> <span>Let someone with the same file open it with my settings<br><span class="notes">Adds a fingerprint of the file (not the audio, not its name) and your settings for it, so only an identical file matches.</span></span></label></div>
    <div class="sect"><div class="outrow"><input type="text" id="shareurl" readonly aria-label="Share link" spellcheck="false"><button class="btn primary" id="sharecopy">Copy</button></div>
      <div class="notes" id="sharelen" role="status">making the link…</div>
      <div class="notes">Everything is after the <b>#</b>: browsers never send that part to a server, so the link is the only copy.</div></div>`;
  const title = $("sharetitle");
  title.oninput = async () => {
    const SH = await SHARE, v = SH.clipUtf8(title.value);
    if (v !== title.value) title.value = v;
    st.shareTitle = v; renderSharePop(i);
  };
  $("sharestem").onclick = async () => { title.value = (await SHARE).clipUtf8(stem); st.shareTitle = title.value; if (!PHONE.matches) title.focus(); renderSharePop(i); };
  $("sharematch").onchange = e => { G.shareMatch = e.target.checked; store.set("l2m.sharematch", G.shareMatch ? "1" : "0"); renderSharePop(i); };
  $("sharecopy").onclick = copyLink;
  $("shareurl").onfocus = e => e.target.select();
}
async function renderSharePop(i) {
  const seq = G.shareSeq = (G.shareSeq || 0) + 1;
  let r;
  try { r = await shareLink(i); }
  catch (e) { if (seq === G.shareSeq && $("sharelen")) $("sharelen").textContent = "Can't make a link: " + plainError(e.message); return; }
  if (seq !== G.shareSeq || !G.shareOpen || !$("shareurl")) return;
  const { share: p, notes, sh } = r, lanes = new Set(notes.map(n => n[1])).size, bars = p.steps / 16;
  const moved = p.cands.some(c => c[4] !== 0), kit = Object.keys(G.kits)[sh.kit] || "", more = p.cands.length - notes.length;
  $("sharehas").innerHTML = [
    `<li>The notes at Density ${p.density} %: ${notes.length} hit${notes.length === 1 ? "" : "s"} on ${lanes} lane${lanes === 1 ? "" : "s"}, with their velocities${moved ? " and timing" : ""}</li>`,
    `<li>What the rest of Density's range writes (${more} more hit${more === 1 ? "" : "s"} up to 100 %), so whoever opens it can move Density and Dynamics</li>`,
    `<li>${esc(kit)} · ${sh.single ? "1 track" : "8 tracks"} · ${bpmText(sh.bpm)} bpm · ${bars} bar${bars === 1 ? "" : "s"}</li>`,
    r.match ? `<li>Your settings for this loop (tempo, bars, Density, Feel, Dynamics, roles, Spread, mutes${r.match.movesLeft ? "; not the hand moves: too many for a link, the notes still carry them" : ", hand moves"}) and the file's fingerprint</li>` : "",
    `<li class="no">No audio, and no file name unless you type it as the title</li>`].join("");
  $("shareurl").value = r.link;
  $("sharelen").textContent = `${r.link.length} characters, well under the ~2,000 that browsers and chat apps keep whole.`;
}
function setSharePop(open, refocus = true) {
  const pop = $("sharepop"), btn = $("sharebtn"); if (!pop || !btn) return;
  G.shareOpen = open; pop.hidden = !open; btn.setAttribute("aria-expanded", String(open)); btn.classList.toggle("on", open);
  if (open) { if (G.menu) setMenu(false, false); if (G.sndOpen) setSndSheet(false, false); if (G.shapeOpen) setShape(false, false); buildSharePop(G.sel);
              if (PHONE.matches) pop.focus({ preventScroll: true }); else $("sharetitle").focus(); renderSharePop(G.sel); }
  else if (refocus) btn.focus();
  syncSheets();
}
async function copyLink() {
  const el = $("shareurl"), u = el.value;
  if (!u) return;
  try { await navigator.clipboard.writeText(u); }
  catch (e) { el.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { }
              if (!ok) return toast("Copy the link from the box (this browser didn't allow it)", "bad"); }
  toast("Link copied");
}

async function openShared(hash) {
  const SH = await SHARE, d = SH.decode(hash);
  if (G.playing) togglePlay();
  G.shared = { d, muted: 0, mid: null, density: d.density, dyn: d.dyn, at: (x, y) => SH.notesAt(d, x, y), cur: null };
  if (d.ok) {
    const names = Object.keys(G.kits), bars = String(d.steps / 16);
    if (names[d.kit]) { G.kit = names[d.kit]; $("kit").value = G.kit; }
    G.layout = d.single ? "single" : "tracks";
    if (["1", "2", "4"].includes(bars) && bars !== G.bars) { G.bars = bars; if (DATA.some(a => a.lanes)) reanalyseAll(); }
    if (G.segs) G.segs();
  }
  G.view = "shared"; G.mode = "loops";
  renderAll();
}
function leaveShared() {
  const sh = G.shared;
  if (!sh) return null;
  if (G.playing && G.view === "shared") togglePlay();
  G.shared = null;
  if (G.view === "shared") G.view = "loop";
  if (location.hash.startsWith("#s=")) history.replaceState(null, "", location.pathname + location.search);
  if (sh.mid) try { URL.revokeObjectURL(sh.mid.url); } catch (e) { }
  return sh;
}
const faders = d => !!(d && d.cands);
function sharedNotes(sh) {
  const key = `${sh.density}|${sh.dyn}`;
  if (!sh.cur || sh.cur.key !== key) sh.cur = { key, notes: faders(sh.d) ? sh.at(sh.density, sh.dyn) : sh.d.notes };
  return sh.cur.notes;
}
const asSent = sh => !faders(sh.d) || (sh.density === sh.d.density && sh.dyn === sh.d.dyn);
const sharedSig = () => { const sh = G.shared; return `${G.kit}|${G.layout}|${sh ? `${sh.muted}|${sh.density}|${sh.dyn}` : ""}`; };
const sharedName = d => (String(d.title || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim() || "shared pattern") + ".mid";
function sharedMid() {
  const sh = G.shared;
  if (!sh || !sh.d.ok) return Promise.resolve(null);
  const sig = sharedSig();
  if (sh.mid && sh.mid.sig === sig) return Promise.resolve(sh.mid);
  if (sh.pending && sh.pending.sig === sig) return sh.pending.p;
  const notes = sharedNotes(sh);
  const p = (async () => {
    const SH = await SHARE, be = await backend(), d = sh.d, kit = G.kits[G.kit];
    const bytes = await be.notesMid({ notes: SH.smfNotes(d, SLOTS.map(s => kit[s]), sh.muted, notes), steps: d.steps, usq: d.usq, layout: G.layout });
    let bin = ""; for (const x of bytes) bin += String.fromCharCode(x);
    const m = { sig, bytes, url: URL.createObjectURL(new Blob([bytes], { type: "audio/midi" })), data: "data:audio/midi;base64," + btoa(bin), name: sharedName(d) };
    if (G.shared === sh && sharedSig() === sig) { if (sh.mid) URL.revokeObjectURL(sh.mid.url); sh.mid = m; }
    else URL.revokeObjectURL(m.url);
    return m;
  })();
  sh.pending = { sig, p };
  return p;
}
function sharedCells(sh, s, notes) {
  const d = sh.d, l = SLOTS.indexOf(s), n = d.steps, tickMs = 60000 / d.bpm / 480, col = sq(s);
  const vel = new Array(n).fill(0), off = new Array(n).fill(0), dmin = new Array(n).fill(-1);
  for (const [k, slot, v, o] of notes) if (slot === l) { vel[k] = v; off[k] = o; }
  if (faders(d)) for (const [k, slot, dm] of d.cands) if (slot === l) dmin[k] = dm;
  const moved = faders(d) && sh.density !== d.density;
  return vel.map((v, k) => {
    const o = off[k], ms = o * tickMs, was = dmin[k] >= 0 && dmin[k] <= d.density;
    const mark = moved && dmin[k] >= 0 && (v > 0) !== was ? (v ? " add" : " gone") : "";
    const from = dmin[k] >= 0 ? ` · written from Density ${dmin[k]} %${mark === " add" ? " (added)" : mark ? " (in the link)" : ""}` : "";
    const tip = `${NAME[s]} step ${k + 1}: ${v ? `velocity ${v}${o ? `, ${ms > 0 ? "+" : ""}${ms.toFixed(0)} ms` : ""}` : "—"}${from}`;
    const fill = v ? `<div class="f" style="background:${col};opacity:${lvl(v / 127)}"></div>` : "";
    const tick = v && o ? `<div class="mt" style="left:${Math.max(0, Math.min(100, 50 + 100 * o / 120)).toFixed(1)}%"></div>` : "";
    return `${k && k % 16 === 0 ? '<div class="bar"></div>' : ""}<div class="c ${k % 4 === 0 ? "beat" : ""} ${v ? "on" : ""}${mark}" data-k="${k}" title="${tip}">${fill}${tick}</div>`;
  }).join("");
}
const liveCount = (sh, notes) => notes.filter(x => !(sh.muted >> x[1] & 1)).length;
const noteWord = n => `${n} note${n === 1 ? "" : "s"}`;

function dynSay(v) { return v === 0 ? "every hit at its lane's middle velocity" : v === 100 ? "velocities as heard" : v < 100 ? "accents softened" : "accents stronger"; }
function sharedSay(sh, notes) {
  const d = sh.d, n = notes.length;
  return {
    dens: sh.density === d.density ? `${noteWord(n)} · as sent` : `${noteWord(n)} · the link has ${d.density} %`,
    dyn: `${dynSay(sh.dyn)}${sh.dyn === d.dyn ? " · as sent" : ` · the link has ${d.dyn} %`}`,
  };
}
function sharedFaders(sh, notes) {
  const d = sh.d, say = sharedSay(sh, notes);
  const knob = (id, label, mean, v, sent, max, sayv, at100) => `<div class="knob" id="k-${id}"><div class="top"><label for="${id}">${label}</label><span class="say">${mean}</span>
      <button class="mini" id="${id}reset" ${v === sent ? "hidden" : ""} title="back to the link's ${label}">back to ${sent}</button><span class="val">${v} %</span></div>
    <div class="rng"><input type="range" min="0" max="${max}" value="${v}" id="${id}" aria-valuetext="${v} %${v === sent ? ", as sent" : `, the link has ${sent} %`}">
      ${at100 ? `<span class="tick" style="left:${thumbAt(100, max)}" title="100 %: as heard"></span>` : ""}<span class="sent" style="left:${thumbAt(sent, max)}" title="the link: ${sent} %"></span></div>
    <div class="say">${sayv}</div></div>`;
  return `<div class="shape shared">${knob("shdens", "Density", "how many hits become notes", sh.density, d.density, 100, say.dens, false)}
    <div class="knob dis" title="Feel moves each hit between the grid and the loop's own timing, which only the loop has. The link's notes keep the timing they were sent with.">
      <div class="top"><span class="lbl">Feel</span><span class="val">as sent</span></div>
      <div class="rng"><div class="track" aria-hidden="true"></div></div><div class="say">needs the loop${d.match ? ": drop it below" : ""}</div></div>
    ${knob("shdyn", "Dynamics", "flat → as heard", sh.dyn, d.dyn, 150, say.dyn, true)}</div>`;
}
const STATE_SHARED = { true: ["✓ as sent", "the .mid is the one the link was made with"],
                       false: ["● changed from the link", "Drag MIDI and Download .mid give the notes on the faders"] };
const sharedState = sh => { const [t, tip] = STATE_SHARED[asSent(sh)]; return `<span class="status${asSent(sh) ? " ok" : ""}" id="shstate" role="status" title="${tip}">${t}</span>`; };
function patchShared() {
  const sh = G.shared; if (!sh || !sh.d.ok || !$("count")) return;
  const notes = sharedNotes(sh), say = sharedSay(sh, notes), d = sh.d;
  $("main").querySelectorAll("tr[data-lane]").forEach(tr => { tr.querySelector(".cells").innerHTML = sharedCells(sh, tr.dataset.lane, notes); });
  $("count").textContent = `${G.kit} · ${G.layout === "tracks" ? "8 tracks" : "1 track"} · ${noteWord(liveCount(sh, notes))}`;
  $("shcount").textContent = noteWord(notes.length);
  const stEl = $("shstate"), [t, tip] = STATE_SHARED[asSent(sh)];
  if (stEl.textContent !== t) { stEl.textContent = t; stEl.title = tip; stEl.classList.toggle("ok", asSent(sh)); }
  for (const [id, v, sent] of [["shdens", sh.density, d.density], ["shdyn", sh.dyn, d.dyn]]) {
    const k = $("k-" + id); if (!k) continue;
    k.querySelector(".val").textContent = `${v} %`;
    k.querySelector(":scope > .say").textContent = say[id === "shdens" ? "dens" : "dyn"];
    $(id + "reset").hidden = v === sent;
    $(id).setAttribute("aria-valuetext", `${v} %${v === sent ? ", as sent" : `, the link has ${sent} %`}`);
  }
  clearTimeout(sh.ready); sh.ready = setTimeout(() => sharedMid().catch(() => {}), 120);
}
function renderShared() {
  const sh = G.shared, d = sh && sh.d, main = $("main");
  if (!d || !d.ok) {
    main.innerHTML = `<div class="empty"><b>${esc(d ? d.error : "")}</b>Or drop a drum loop on the left to make your own.</div>`;
    return;
  }
  const kit = G.kits[G.kit] || {}, bars = d.steps / 16, n = d.steps, notes = sharedNotes(sh), v2 = faders(d);
  const has = Object.fromEntries(SLOTS.map((s, l) => [s, (v2 ? d.cands : d.notes).some(x => x[1] === l)]));
  const title = d.title ? esc(d.title) : "A shared pattern";
  let html = `<div class="banner"><div class="bt"><b>${title}</b><p>${bpmText(d.bpm)} bpm · ${bars} bar${bars === 1 ? "" : "s"} · <span id="shcount">${noteWord(notes.length)}</span>. The MIDI came in the link; no audio was shared.</p></div>
    <span class="spacer"></span>${v2 ? sharedState(sh) : ""}
    <div class="btn dragh" id="dragmidi" draggable="true" role="button" tabindex="0" aria-label="Drag MIDI into Reason" title="drag into Reason: the MIDI you see, with this kit and tracks">${ICON.grip}Drag MIDI</div>
    <button class="btn" id="saveone" aria-label="Download .mid" title="download this pattern's .mid">${ICON.down}<span class="bl">Download .mid</span></button>
    <button class="mini" id="sharedclose" title="close it (the link comes off the address bar)">Close</button></div>`;
  html += `<div class="panel"><div class="transport"><button class="play" id="play" aria-label="${G.playing ? "Stop" : "Play"} (Space)" title="play / stop (Space)">${playLabel(G.playing)}</button>
    <div class="volg"><span class="vlab">Volume</span><label class="vol">MIDI <input type="range" min="0" max="100" value="${G.vmidi}" id="vmidi" aria-label="MIDI volume"></label></div>
    ${SOUND}
    ${SQUARES("sq")}<span class="spacer"></span><span class="count" id="count">${esc(G.kit)} · ${G.layout === "tracks" ? "8 tracks" : "1 track"} · ${noteWord(liveCount(sh, notes))}</span></div>`;
  html += `<div class="gridbox"><table class="grid"><tr class="steps"><td></td><td><div class="cells">` +
    Array.from({ length: n }, (_, k) => `${k && k % 16 === 0 ? '<div class="bar"></div>' : ""}<div class="stn">${k % 16 === 0 ? k / 16 + 1 : k % 4 === 0 ? "·" : ""}</div>`).join("") +
    `</div></td><td class="note">note</td><td></td></tr>`;
  [...SLOTS].reverse().forEach(s => {
    const l = SLOTS.indexOf(s);
    if (s === "perc") html += `<tr class="sep"><td colspan="4"><div class="rule"></div></td></tr>`;
    if (l >= 5 && !has[s]) return;
    const m = !!(sh.muted >> l & 1);
    html += `<tr data-lane="${s}" class="${m ? "muted" : ""}"><td class="lname"><div class="nm"><span class="ln">${NAME[s]}</span><span class="sn" aria-hidden="true">${SHORT[s]}</span></div></td>
      <td class="cellsc"><div class="cells">${sharedCells(sh, s, notes)}</div></td><td class="note">${kit[s]} ${noteName(kit[s])}</td>
      <td class="ms"><button class="${m ? "on" : ""}" data-sm="${l}" aria-label="Mute ${NAME[s]}" aria-pressed="${m}" title="mute (a muted lane isn't in the .mid)">M</button></td></tr>`;
  });
  html += `</table></div>`;
  html += v2 ? `${sharedFaders(sh, notes)}<div class="sharednote">Plays on the page's own drum sounds. Density, Dynamics, M, and Kit and Tracks (in the Export menu) change the .mid. A dashed step isn't in the link's notes: filled = added by a higher Density, empty = left out by a lower one. Feel, trims and roles need the loop itself.</div></div>`
    : `<div class="sharednote">Plays on the page's own drum sounds. Kit and Tracks (in the Export menu) and M change the .mid. Density, Feel, Dynamics, trims and roles need the loop itself.</div></div>`;
  if (d.match) html += `<div class="drop match" id="matchdrop"><b>Have this loop?</b> Drop it here to open it with the sender's settings and edit it fully.<br>Only an identical file matches · nothing is uploaded · or <button class="link" id="matchpick">choose the file</button></div>`;
  html += `<div class="drop make"><b>Make your own:</b> drop a drum loop on the left and get its MIDI. It never leaves your computer.</div>`;
  main.innerHTML = html;
  $("play").onclick = togglePlay;
  $("vmidi").oninput = e => setVmidi(+e.target.value);
  wireSound(); wireSquares();
  document.querySelectorAll("[data-sm]").forEach(el => el.onclick = () => { sh.muted ^= 1 << +el.dataset.sm; renderShared(); const b = document.querySelector(`[data-sm="${el.dataset.sm}"]`); if (b) b.focus(); });
  if (v2) {
    $("shdens").oninput = e => { sh.density = +e.target.value; patchShared(); };
    $("shdyn").oninput = e => { sh.dyn = +e.target.value; patchShared(); };
    $("shdensreset").onclick = () => { sh.density = d.density; $("shdens").value = d.density; patchShared(); $("shdens").focus(); };
    $("shdynreset").onclick = () => { sh.dyn = d.dyn; $("shdyn").value = d.dyn; patchShared(); $("shdyn").focus(); };
  }
  $("sharedclose").onclick = () => { leaveShared(); renderAll(); };
  $("saveone").onclick = async () => { try { const m = await sharedMid(); downloadUrl(m.url, m.name); toast(`Downloaded <b>${esc(m.name)}</b>`); } catch (e) { fail(e, "Download"); } };
  const dr = $("dragmidi");
  dr.addEventListener("pointerdown", () => { sharedMid().catch(e => fail(e, "Drag")); });
  dr.addEventListener("dragstart", e => {
    const m = sh.mid;
    if (!m || m.sig !== sharedSig()) { e.preventDefault(); toast("Making the .mid: drag again in a moment", "bad"); return; }
    const url = DRAG_DATA ? m.data : m.url;
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("DownloadURL", `audio/midi:${m.name}:${url}`);
    e.dataTransfer.setData("text/uri-list", url);
  });
  dr.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("saveone").click(); } });
  const md = $("matchdrop");
  if (md) {
    ["dragenter", "dragover"].forEach(t => md.addEventListener(t, ev => { ev.preventDefault(); md.classList.add("over"); }));
    ["dragleave", "drop"].forEach(t => md.addEventListener(t, () => md.classList.remove("over")));
    $("matchpick").onclick = () => $("filepick").click();
  }
  sharedMid().catch(() => {});
}
function startShared() {
  const sh = G.shared, d = sh && sh.d; if (!d || !d.ok) return;
  audioReady();
  const six = 60 / d.bpm / 4, tick = six / 120, n = d.steps;
  let at = null, from = null;
  nextT = ctx.currentTime + .08; stepI = 0;
  timer = setInterval(() => {
    if (G.shared !== sh || !G.playing) return;
    const notes = sharedNotes(sh);
    if (notes !== from) { from = notes; at = Array.from({ length: n }, () => []); for (const x of notes) at[x[0]].push(x); }
    while (nextT < ctx.currentTime + .12) {
      const k = stepI % n;
      for (const [, slot, vel, off] of at[k]) if (!(sh.muted >> slot & 1)) voice(SLOTS[slot], Math.max(ctx.currentTime, nextT + Math.max(-k * 120, off) * tick), vel);
      lightStep(k, nextT);
      nextT += six; stepI++;
    }
  }, 25);
}

let ctx, timer, nextT, stepI, src, loopGain, eng;
const PH = new Set();
G.vloop = 80; G.vmidi = 70; G.start = "bar1";
let noiseBuf;
const gmNote = s => ((/^GM/.test(G.kit) && G.kits[G.kit]) || G.kits.GM || {})[s];
function engReady() {
  if (!eng) { eng = L2MV.engine(ctx); eng.set = G.snd; eng.c = sndCtl(); eng.lc = G.lanectl[G.snd] || {}; eng.space = spaceOf(G.snd); eng.setVol(G.vmidi / 100); eng.apply(); }
  return eng;
}
function voice(s, t, vel) { engReady().hit(s, t, vel, G.snd === "gm" ? gmNote(s) : undefined); }
function setVmidi(v) { G.vmidi = v; if (eng) eng.setVol(v / 100); }
async function buffer(i) {
  if (!S[i].buffer) S[i].buffer = await ctx.decodeAudioData(await audioBytes(DATA[i].id));
  return S[i].buffer;
}
function stop() {
  clearInterval(timer); timer = null;
  for (const t of PH) clearTimeout(t); PH.clear();
  if (src) { try { src.stop(); } catch (e) { } src = null; }
  document.querySelectorAll(".c.now").forEach(c => c.classList.remove("now"));
}
function audioReady() {
  ctx = ctx || new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  engReady();
}
function lightStep(k, at) {
  const t = setTimeout(() => { PH.delete(t); if (!G.playing) return;
    document.querySelectorAll(".c.now").forEach(c => c.classList.remove("now"));
    document.querySelectorAll(`.c[data-k="${k}"]`).forEach(c => c.classList.add("now")); }, Math.max(0, (at - ctx.currentTime) * 1000));
  PH.add(t);
}
async function start() {
  if (G.view === "shared") return startShared();
  const i = G.sel, a = DATA[i]; if (!a || !a.lanes) return;
  audioReady();
  if (eng.latReady) await eng.latReady;
  const buf = await buffer(i);
  if (!G.playing || G.sel !== i || timer) return;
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
    if (G.sel !== i || !DATA[i].lanes || !G.playing) return;
    const st = S[i], { L, H } = hitsOf(i), anySolo = Object.values(st.solo).some(Boolean);
    const lv = Object.fromEntries(SLOTS.map(s => [s, shapedLevels(H[s], st.dyn / 100)]));
    while (nextT < ctx.currentTime + .12) {
      const k = stepI % n;
      for (const s of SLOTS) if (H[s][k] && !st.mute[s] && (!anySolo || st.solo[s])) {
        const dt = shapedMs(DATA[i], st.feel / 100, k, L[s].timing_ms[k]) / 1000;
        voice(s, Math.max(ctx.currentTime, nextT + dt), 40 + Math.floor(lv[s][k] * 87 / 93));
      }
      lightStep(k, nextT);
      nextT += six; stepI++;
    }
  }, 25);
}
function setPlayButton() { const b = $("play"); if (!b) return; b.innerHTML = playLabel(G.playing); b.setAttribute("aria-label", `${G.playing ? "Stop" : "Play"} (Space)`); }
function togglePlay() { G.playing = !G.playing; if (G.playing) start(); else stop(); setPlayButton(); }
function restart() { if (G.playing) { stop(); start(); } }
document.addEventListener("keydown", ev => {
  const br = ev.code === "BracketLeft" || ev.code === "BracketRight" || "[]{}".includes(ev.key) && ev.key.length === 1;
  if (!br || G.mode !== "loops" || document.body.classList.contains("listen-open") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const t = ev.target, up = ev.key === "]" || ev.key === "}" || (ev.key !== "[" && ev.key !== "{" && ev.code === "BracketRight");
  if (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) || t.isContentEditable) return;
  if (ev.shiftKey) { if (!["loop", "shared"].includes(G.view) || !$("snd")) return; ev.preventDefault(); stepSound(up ? 1 : -1); }
  else { if (G.view !== "loop" || !$("kitc")) return; ev.preventDefault(); stepKit(up ? 1 : -1); }
});
document.addEventListener("keydown", ev => {
  if (ev.key !== " " || G.mode !== "loops" || document.body.classList.contains("listen-open") || !["loop", "shared"].includes(G.view) || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const t = ev.target;
  if (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) || t.isContentEditable) return;
  if (t.closest && t.closest("button, a, [role=button], [role=slider]") && t.matches(":focus-visible") && t.id !== "play") return;
  if (G.view === "shared" ? !(G.shared && G.shared.d.ok) : !DATA[G.sel] || !DATA[G.sel].lanes) return;
  ev.preventDefault(); togglePlay();
});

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
  leaveShared();
  Object.assign(B, { folder: folder || "", items: (items || []).filter(o => isAudio(o.rel)), busy: "", res: null });
  if (G.playing) togglePlay();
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
      <label>With</label><div>Kit <b>${esc(G.kit)}</b> · Length <b>${G.bars} bar${G.bars === "1" ? "" : "s"}</b> · <b>${G.layout === "tracks" ? "8 tracks" : "1 track"}</b> · Density <b>${DEFAULT_DENSITY} %</b>
        <label class="switch inl" title="each lane's threshold at its knee, like Snap to knees"><input type="checkbox" id="bknees" ${B.knees ? "checked" : ""}> each lane at its knee</label>
        · Feel <b>0 %</b> · Dynamics <b>100 %</b>${G.sep ? " · drumsep first" : ""}<div class="hint">Kit, Length and Tracks are in the Export menu. A loop's own settings in the sheet (from an earlier fix) win over these.</div></div>
      <label>Existing .mid</label><div><label class="switch inl"><input type="checkbox" id="bover" ${B.overwrite ? "checked" : ""}> overwrite</label> <span class="hint">(off: a loop whose .mid is already there is kept and listed)</span></div>
      <label></label><div><button class="btn primary" id="batchrun" ${!items.length || B.busy ? "disabled" : ""}>Run batch</button> <button class="btn" id="batchback">Back to the loop</button> <span class="hint" role="status">${esc(B.busy)}</span></div>
    </div>`;
  if (r) {
    const fl = r.rows.filter(x => x.flags);
    html += `<div class="tot"><span><b>${r.written}</b> written</span><span><b>${r.kept}</b> kept</span><span><b>${r.skipped}</b> skipped</span>
      <span class="${fl.length ? "low" : ""}"><b>${fl.length}</b> flagged for a look</span>
      ${fl.length ? `<button class="btn" id="openflag">Open the ${fl.length} flagged in the list</button>` : ""}
      ${STATIC ? `<span class="hint">in ${esc(r.dest)}</span>` : `<button class="mini" id="revealrep">Reveal the report</button>`}</div>
    <div class="repwrap"><table class="rep"><tr><th>loop</th><th>bpm</th><th>bars</th><th>from</th><th>bar 1</th><th>swing</th><th>source</th><th>notes</th><th>check</th></tr>` +
      r.rows.map(x => { const name = esc(x.subfolder ? x.subfolder + "/" + x.file : x.file);
        if (x.status === "skipped") return `<tr class="flag"><td>${name}</td><td colspan="7" class="dim" title="${esc(x.mid)}">${esc(plainError(x.mid))}</td><td class="fl">⚑ skipped</td></tr>`;
        const check = (x.flags ? `<span class="fl">⚑ ${esc(x.flags)}</span> ` : "") + (x.notes ? `<span class="dim">${esc(x.notes)}</span>` : "") || `<span class="okk">ok</span>`;
        return `<tr class="${x.flags ? "flag" : ""}"><td title="${esc(x.mid)}">${name}${x.status === "kept" ? ` <span class="dim">(kept)</span>` : ""}</td><td>${(+x.bpm).toFixed(2)} ${conf(x.bpm_conf)}</td><td>${x.bars}</td>
          <td class="dim">${SRC[x.bpm_source] || x.bpm_source}</td><td>${x.bar1} ${conf(x.bar1_conf)}</td><td>${x.swing} %</td><td>${esc(x.source)}</td><td>${x.n_total}</td><td>${check}</td></tr>`; }).join("") +
      `</table></div>`;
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
  } catch (e) { B.busy = "failed: " + plainError(e.message); }
  renderBatch();
}

async function openFlagged() {
  const r = B.res, fl = r.rows.filter(x => x.flags);
  if (!STATIC) try { setOutdir((await api("/api/config", { outdir: r.dest })).outdir); } catch (e) { return fail(e); }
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

function setOutdir(d) {
  if (d !== G.outdir) for (const st of S) { st.saved = null; st.savedSig = null; }
  G.outdir = d; $("outdir").value = d || "";
}

function select(i) { leaveShared(); G.sel = i; G.view = "loop"; renderAll(); restart(); }
function renderAll() { renderHeader(); if (G.mode === "song") { $("main").className = ""; return renderSong(); } renderList(); renderMain(); }

async function exportSheet() {
  try {
    for (let i = 0; i < DATA.length; i++) if (DATA[i].lanes && stateOf(i) !== "saved") await save(i, true);
    await (await backend()).exportSheet();
    const n = loopsReady();
    toast(`Session saved as <b>loop2midi-sheet.tsv</b>${n ? ` · with your edits to the ${n} open loop${n === 1 ? "" : "s"}` : ""}`);
  } catch (e) { fail(e, "Export"); }
}
async function importSheet(f) {
  try {
    const be = await backend(), n = await be.importSheet(f);
    let k = 0;
    for (let i = 0; i < DATA.length; i++) {
      if (!DATA[i].lanes || !be.sheet.rows.has(`${DATA[i].file}\t${DATA[i].size}`)) continue;
      const a = await api("/api/analyse", { id: DATA[i].id, out_bars: +G.bars, separate: G.sep });
      const buf = S[i].buffer; DATA[i] = a; S[i] = newState(a); S[i].buffer = buf; k++;
    }
    renderAll(); restart();
    toast(n ? `Session imported: ${n} loop${n === 1 ? "" : "s"}${k ? ` · ${k} open loop${k === 1 ? "" : "s"} updated` : " · drop those loops and your edits come back"}`
            : `No loops in <b>${esc(f.name)}</b>: is it a session file (loop2midi-sheet.tsv)?`, n ? "ok" : "bad", "", null, n && !k ? 8000 : 0);
  } catch (e) { fail(e, "Import"); }
}

async function init() {
  if (STATIC) {
    document.body.classList.add("static");
    $("sheetexp").onclick = exportSheet;
    $("sheetimp").onclick = () => $("sheetfile").click();
    $("sheetfile").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) importSheet(f); };
    G.canPick = (await backend()).canPickFolder;
  }
  const c = await api("/api/config");
  G.kits = c.kits; G.drumsep = c.drumsep; G.song = c.song; G.songStems = c.song_stems;
  setOutdir(c.outdir);
  $("kit").innerHTML = Object.keys(G.kits).map(k => `<option ${k === G.kit ? "selected" : ""}>${esc(k)}</option>`).join("");
  $("kit").onchange = e => { G.kit = e.target.value; renderAll(); };
  setSeg("modes", G.mode, setMode);
  $("setbtn").onclick = () => setMenu(!G.menu);
  $("backdrop").onclick = closeSheets;
  document.addEventListener("click", e => { if (!PHONE.matches) return;
    const t = e.target.closest("main.loopv .knob .top > label, main.loopv .s-dens, main.loopv .eachl"); if (!t) return;
    const k = t.closest(".knob"), tip = (k || t).title || (k && k.querySelector(".say") ? k.querySelector(".say").textContent : "");
    if (tip) toast(esc(tip), "tip", "", null, 2500); });
  document.querySelector("header").addEventListener("click", e => { if (e.target === e.currentTarget && PHONE.matches && document.body.classList.contains("sheet-open")) closeSheets(); });
  document.addEventListener("pointerdown", e => { if (PHONE.matches && document.body.classList.contains("sheet-open")) return;
    if (G.menu && !e.target.closest("#setwrap")) setMenu(false, false);
    if (G.shareOpen && !e.target.closest("#sharewrap")) setSharePop(false, false);
    if (G.shapeOpen && !e.target.closest("#sndgrp")) setShape(false, false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && G.menu) { e.preventDefault(); setMenu(false); }
    else if (e.key === "Escape" && G.shareOpen) { e.preventDefault(); setSharePop(false); }
    else if (e.key === "Escape" && G.shapeOpen) { e.preventDefault(); setShape(false); }
    else if (e.key === "Escape" && G.sndOpen) { e.preventDefault(); setSndSheet(false); } });
  const sdrop = $("songdrop");
  ["dragenter", "dragover"].forEach(e => sdrop.addEventListener(e, ev => { ev.preventDefault(); sdrop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(e => sdrop.addEventListener(e, ev => { ev.preventDefault(); sdrop.classList.remove("over"); }));
  sdrop.addEventListener("drop", ev => addSongs([...ev.dataTransfer.files]));
  $("songpick").onclick = () => $("songfile").click();
  $("songfile").onchange = e => { addSongs([...e.target.files]); e.target.value = ""; };
  if (!G.drumsep) $("sepwrap").hidden = true;
  $("sep").onchange = e => { G.sep = e.target.checked; reanalyseAll(); };
  const segs = G.segs = () => { setSeg("bars", G.bars, v => { G.bars = v; segs(); renderHeader(); reanalyseAll(); });
                       setSeg("layout", G.layout, v => { G.layout = v; segs(); renderAll(); }); };
  segs();
  if (!STATIC) {
    $("outdir").onchange = async e => { try { setOutdir((await api("/api/config", { outdir: e.target.value })).outdir); renderAll(); } catch (err) { fail(err, "Output folder"); } };
    $("reveal").onclick = () => api("/api/reveal", { path: (S[G.sel] && S[G.sel].saved) || G.outdir }).catch(e => fail(e, "Reveal"));
  }
  $("saveall").onclick = saveAll;
  $("saveall2").onclick = () => { setMenu(false, false); saveAll(); };
  const drop = $("drop");
  ["dragenter", "dragover"].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", onDrop);
  document.body.addEventListener("dragover", ev => ev.preventDefault());
  document.body.addEventListener("drop", ev => { ev.preventDefault();
    if (G.mode === "song") { if (!sdrop.contains(ev.target)) addSongs([...ev.dataTransfer.files]); }
    else if (!drop.contains(ev.target)) onDrop(ev); });
  if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
    for (const id of ["filepick", "songfile"]) $(id).removeAttribute("accept");
  $("pick").onclick = () => $("filepick").click();
  $("addloops").onclick = () => $("filepick").click();
  $("filepick").onchange = e => { addFiles([...e.target.files]); e.target.value = ""; };
  $("batchopen").onclick = () => openBatch(B.folder, B.items);
  $("dirpick").onchange = e => { const fs = [...e.target.files]; e.target.value = "";
    if (!fs.length) return;
    const folder = fs[0].webkitRelativePath.split("/")[0];
    openBatch(folder, fs.map(f => ({ file: f, rel: f.webkitRelativePath.split("/").slice(1).join("/") }))); };
  renderAll();
  if (STATIC) {
    import("./listen.js").then(m => m.mountListen({
      backend, esc, kit: () => G.kit, layout: () => G.layout,
      stopPage: () => { if (G.playing) togglePlay(); },
      squares: SQUARES, wireSquares,
      addKept: async f => { await addFiles([f]); const i = DATA.length - 1; if (DATA[i] && DATA[i].lanes) { G.sel = i; renderAll(); } },
    })).catch(e => console.warn("Listen unavailable:", e));
    if (location.hash.startsWith("#s=")) openShared(location.hash);
    window.addEventListener("hashchange", () => {
      if (location.hash.startsWith("#s=")) openShared(location.hash);
      else if (G.shared) { leaveShared(); renderAll(); }
    });
  }
}
init().catch(e => { $("main").innerHTML = `<div class="empty"><b>loop2midi couldn't start</b>${esc(plainError(e.message))}</div>`; });
