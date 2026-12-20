import { COLS, pyStr } from "./backend-wasm.js";
import { LANES } from "./l2m-engine.js";

export const HOLD_S = 96;
export const LOCK_BARS = 32;
export const READ_BARS = 8;
export const DENSITY = 72;
export const TRIM_MAX = 50;
export const CYCLE = 32;
const EDGE_S = 0.15, TAIL_S = 0.1;
const MIN_S = 2.0;
const SLOW_BPM = 85;
export const NAMES = { kick: "Kick", snare: "Snare", chat: "Closed Hat", ohat: "Open Hat", perc: "Perc", clap: "Clap",
                       cymbal: "Ride / Crash", lowperc: "Low Perc / Toms" };

export function seg(x, a, n) {
  const out = new Float32Array(n), lo = Math.max(0, a), hi = Math.min(x.length, a + n);
  if (hi > lo) out.set(x.subarray(lo, hi), lo - a);
  return out;
}
export function wavF32(x, sr) {
  const n = x.length, b = new ArrayBuffer(44 + 4 * n), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + 4 * n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 3, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, 4 * sr, true);
  v.setUint16(32, 4, true); v.setUint16(34, 32, true); w(36, "data"); v.setUint32(40, 4 * n, true);
  new Float32Array(b, 44, n).set(x);
  return new Uint8Array(b);
}
export function octOk(bpm, bars) {
  return { half: bars > 1 && bars % 2 === 0 && bpm / 2 >= 42.5, double: bpm * 2 <= 370 && bars * 2 <= 64 };
}
export function pinsAt(row, k, rotate = null) {
  const f = 2 ** k, bpm = parseFloat(row.bpm) * f, bars = Math.round(parseInt(row.bars, 10) * f);
  const p = { bpm: k ? pyStr(bpm) : row.bpm, bars: String(bars), offset_ms: row.offset_ms, kind: "mix", out_bars: row.out_bars || "2" };
  if (rotate !== null) p.rotate = String(rotate);
  return p;
}
export const rotOf = (coreRot, shift) => (((coreRot + shift) % CYCLE) + CYCLE) % CYCLE;
export const trimOf = fader => fader ? -fader / 100 : 0;
export function levelsOf(a, density, kick = 0, snare = 0) {
  const trim = { kick: trimOf(kick), snare: trimOf(snare) }, levels = {}, timing = {};
  for (const s of LANES) {
    const t = Math.min(1, Math.max(0.02, 1 - density / 100 + (trim[s] || 0))), lane = a.lanes[s];
    levels[s] = lane.rel.map(v => v > 0 && v >= t ? Math.max(1, Math.round(93 * v)) : 0);
    timing[s] = lane.timing_ms;
  }
  return { levels, timing };
}
export function swingUsed(a) { const s = a.swing; return s.source === "override" || (s.confidence >= .6 && Math.abs(s.value - 50) >= 4) ? s.value : 50; }
export function midArgs(a, { density, kick, snare }, kit, layout) {
  const { levels, timing } = levelsOf(a, density, kick, snare);
  return { levels, timing, steps: a.lanes.kick.rel.length, bpm: a.tempo.value, swing: swingUsed(a), kit, feel: 0, dyn: 100, layout };
}
export function keepRow(pins, rotate, { density, kick, snare }) {
  const trims = [["kick", kick], ["snare", snare]].filter(([, v]) => v).map(([s, v]) => `${s}=${pyStr(trimOf(v))}`).join(",");
  const r = { bpm: pins.bpm, bars: pins.bars, offset_ms: pins.offset_ms, rotate: String(rotate), kind: "mix", density: String(density),
              trims: trims || "auto" };
  return COLS.slice(2).map(c => r[c] ?? "auto");
}
export const bpmText = bpm => (+bpm).toFixed(2).replace(/\.?0+$/, "");
export function keepName(date, bpm) {
  const p = n => String(n).padStart(2, "0");
  return `Listen ${p(date.getHours())}.${p(date.getMinutes())} ${bpmText(bpm)}bpm.wav`;
}
export const firstSpan = bars => bars * 240 / SLOW_BPM + 60 / SLOW_BPM * 2 + EDGE_S + TAIL_S + 0.2;
export const spanAt = (bars, bpm) => (bars * 4 + 2) * 60 / bpm + EDGE_S + TAIL_S + 0.15;
const PRE_SIX = 0.5, LOCK_MARGIN_S = 0.05;
const preOf = (bpm, sr) => Math.round(PRE_SIX * 60 / bpm / 4 * sr);
export function lockOf(abs, a, rotate, sr) {
  const bpm = a.tempo.value, bars = a.bars.value, line = abs + Math.round(a.offset_ms.value / 1000 * sr);
  return { line, bpm, rotate, bars, lastEnd: line + bars * 240 / bpm * sr };
}
export function lockPlan(lock, total, held, sr, cap = LOCK_BARS) {
  const { line, bpm } = lock, q = 15 / bpm * sr, bar = 240 / bpm * sr, P = 2 * bar, pre = preOf(bpm, sr);
  const m = Math.floor((total - TAIL_S * sr - q - line) / P), end = line + m * P;
  if (end < lock.lastEnd + P - 1) return null;
  const room = Math.floor((end - (total - held + pre + q + LOCK_MARGIN_S * sr)) / bar);
  const grown = lock.bars + 2 * Math.round((end - lock.lastEnd) / P);
  const bars = Math.min(cap, room - (room % 2), grown);
  if (bars < Math.max(2, lock.bars)) return null;
  const sl = Math.round(end - bars * bar), a0 = sl - pre - Math.round(q) - Math.round(LOCK_MARGIN_S * sr);
  return { a0, len: total - a0, start: sl - pre - a0, bars, end };
}
export function lockAfter(lock, plan, lr, sr) {
  const line = plan.a0 + lr.cut.value.start_sample + preOf(lock.bpm, sr);
  return { ...lock, line, bars: plan.bars, lastEnd: line + plan.bars * 240 / lock.bpm * sr };
}
export const shiftText = sh => {
  const n = ((sh + CYCLE / 2) % CYCLE + CYCLE) % CYCLE - CYCLE / 2;
  if (!n) return "as read";
  const b = Math.abs(n) / 4, whole = Math.floor(b), half = b - whole >= .5 ? "½" : "";
  return `${n < 0 ? "−" : "+"}${whole || !half ? whole : ""}${half} beat${b > 1 ? "s" : ""}`;
};

export function mountListen(app) {
  const $ = id => document.getElementById(id), esc = app.esc;
  const L = { ctx: null, node: null, src: null, stream: null, media: null, ring: null, wpos: 0, filled: 0, sr: 48000, peak: 0,
              kind: "", busy: false, R: null, playing: false, hear: "both", solo: null, open: false, names: new Set(), total: 0, lock: null, resumeAt: 0, playAt: 0 };
  let worker = null, seq = 0;
  const waiting = new Map();
  const run = (op, ...args) => {
    if (!worker) {
      worker = new Worker(new URL("./l2m-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ev => { const { id, ok, value, error } = ev.data, w = waiting.get(id); waiting.delete(id);
        if (ok) w.resolve(value); else w.reject(new Error(error)); };
    }
    return new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); worker.postMessage({ id, op, args }); });
  };
  const testUrl = new URLSearchParams(location.search).get("test");
  const sameOrigin = u => { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } };

  const btn = $("listenbtn"), panel = $("listen");
  btn.hidden = false;
  panel.innerHTML = `
    <div class="lhead"><h2>Listen</h2><span class="notes">Play drums in another tab or into an input, then read the last bars as a loop.</span>
      <span class="spacer"></span><button class="btn" id="lclose">Back to loops</button></div>
    <div class="panel lsrc">
      <div class="lrow">
        <button class="btn" id="ltab" title="Chrome or Edge on a computer: pick a tab and tick “Share tab audio”"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="13" rx="2"/><path d="M3 9h18"/></svg>Listen to a tab…</button>
        <span class="lin"><select id="ldev" aria-label="Input"><option value="">Default input</option></select>
          <button class="btn" id="lmic" title="a microphone, a line in, or a loopback input"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>Listen to the input</button></span>
        ${testUrl && sameOrigin(testUrl) ? `<button class="btn" id="ltest">Test clip</button>` : ""}
        <button class="btn" id="lstop" disabled>Stop</button>
      </div>
      <div class="lrow lstat"><div class="meter" role="meter" aria-label="Input level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="lmeter"></i></div>
        <span id="lheld" class="notes">not listening</span><span id="lmsg" class="lmsg" role="status" aria-live="polite"></span></div>
      <div class="lrow">
        <button class="btn primary" id="lread8" disabled>Read last ${READ_BARS} bars</button>
        <button class="btn" data-ls="16" disabled>Read 16 s</button><button class="btn" data-ls="32" disabled>Read 32 s</button>
        <span id="lbusy" class="notes"></span>
      </div>
    </div>
    <div id="lcard"></div>`;

  const msg = (t, bad = false) => { const m = $("lmsg"); m.textContent = t; m.classList.toggle("err", bad); };
  const setOpen = open => {
    L.open = open; panel.hidden = !open; document.body.classList.toggle("listen-open", open);
    btn.classList.toggle("on", open); btn.setAttribute("aria-expanded", String(open));
    if (open) { app.stopPage(); listDevices(); } else if (L.playing) togglePlay();
  };
  btn.onclick = () => setOpen(!L.open);
  $("lclose").onclick = () => setOpen(false);

  async function start(kind, make) {
    await stopCapture();
    msg("");
    try {
      L.ctx = new AudioContext();
      L.sr = L.ctx.sampleRate;
      L.ring = new Float32Array(HOLD_S * L.sr); L.wpos = 0; L.filled = 0; L.peak = 0; L.total = 0; L.lock = null; L.resumeAt = 0;
      await L.ctx.audioWorklet.addModule(new URL("./listen-worklet.js", import.meta.url));
      L.node = new AudioWorkletNode(L.ctx, "l2m-listen-tap", { numberOfInputs: 1, numberOfOutputs: 0 });
      L.node.port.onmessage = ev => {
        const c = ev.data, ring = L.ring; if (!ring) return;
        let p = 0;
        for (let i = 0; i < c.length; i++) { ring[L.wpos] = c[i]; L.wpos = (L.wpos + 1) % ring.length; const v = Math.abs(c[i]); if (v > p) p = v; }
        L.peak = Math.max(L.peak, p); L.filled = Math.min(ring.length, L.filled + c.length); L.total += c.length;
      };
      L.src = await make(L.ctx);
      L.src.connect(L.node);
      L.kind = kind;
      if (L.ctx.state === "suspended") await L.ctx.resume();
      setCapturing(true);
    } catch (e) {
      await stopCapture();
      msg(plain(e, kind), true);
    }
  }
  function plain(e, kind) {
    const m = (e && e.message) || String(e), n = e && e.name;
    if (n === "NotAllowedError" || n === "AbortError") return kind === "tab" ? "No tab was shared." : "The browser wasn't allowed to use the input.";
    if (n === "NotFoundError") return "No input found: plug one in, or pick another.";
    if (n === "NotReadableError") return "The input is busy in another app.";
    return m;
  }
  async function stopCapture() {
    if (L.stream) L.stream.getTracks().forEach(t => t.stop());
    if (L.media) { L.media.pause(); L.media = null; }
    const c = L.ctx;
    L.ctx = L.node = L.src = L.stream = null;
    if (c) try { await c.close(); } catch (e) { }
    setCapturing(false);
    lockText();
  }
  function setCapturing(on) {
    $("lstop").disabled = !on;
    btn.classList.toggle("live", on);
    btn.querySelector(".lt").textContent = on ? "Listening" : "Listen";
    if (!on) { $("lmeter").style.width = "0%"; $("lheld").textContent = L.filled ? `stopped · ${Math.round(L.filled / L.sr)} s held` : "not listening"; }
    readable();
  }
  const held = () => L.filled / L.sr;
  function readable() {
    const ok = !L.busy && held() >= MIN_S;
    $("lread8").disabled = !ok;
    panel.querySelectorAll("[data-ls]").forEach(b => { b.disabled = !ok || held() < Math.min(+b.dataset.ls, MIN_S + 1); });
  }

  $("ltab").onclick = () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function")
      return msg("This browser can listen to an input, not a tab. Chrome or Edge on a computer can listen to a tab.", true);
    start("tab", async c => {
      L.stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        suppressLocalAudioPlayback: false }, preferCurrentTab: false, selfBrowserSurface: "exclude", systemAudio: "include" });
      L.stream.getVideoTracks().forEach(t => t.stop());
      if (!L.stream.getAudioTracks().length) {
        const isChromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some(b => /Chromium/.test(b.brand)));
        throw new Error(isChromium ? "No audio track: tick “Share tab audio” in the picker." : "This browser can listen to an input, not a tab.");
      }
      L.stream.getAudioTracks()[0].onended = () => { stopCapture(); msg("The tab stopped sharing."); };
      return c.createMediaStreamSource(L.stream);
    });
  };
  async function listDevices() {
    try {
      const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default");
      const cur = $("ldev").value;
      $("ldev").innerHTML = `<option value="">Default input</option>` + ds.map(d => `<option value="${esc(d.deviceId)}">${esc(d.label || "Input " + d.deviceId.slice(0, 6))}</option>`).join("");
      $("ldev").value = cur;
    } catch (e) { }
  }
  $("lmic").onclick = () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") return msg("This browser can't listen to an input here.", true);
    start("input", async c => {
      const id = $("ldev").value;
      L.stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: false,
        noiseSuppression: false, autoGainControl: false, channelCount: 2 } });
      listDevices();
      return c.createMediaStreamSource(L.stream);
    });
  };
  if ($("ltest")) $("ltest").onclick = () => start("test", async c => {
    L.media = new Audio(testUrl); L.media.loop = true;
    const s = c.createMediaElementSource(L.media);
    s.connect(c.destination);
    await L.media.play();
    return s;
  });
  $("lstop").onclick = () => stopCapture();

  setInterval(() => {
    if (!L.ctx) return;
    const lv = Math.min(100, Math.round(100 * Math.sqrt(L.peak)));
    $("lmeter").style.width = lv + "%"; $("lmeter").parentElement.setAttribute("aria-valuenow", String(lv)); L.peak *= 0.6;
    $("lheld").textContent = `${L.kind === "tab" ? "tab" : L.kind === "test" ? "test clip" : "input"} · held ${Math.floor(held())} s`;
    readable();
    if (L.lock && L.R && L.open && !L.playing && !L.busy) {
      const plan = lockPlan(L.lock, L.total, Math.min(L.filled, L.total - L.resumeAt), L.sr);
      if (plan) update(plan);
    }
  }, 100);

  function wentQuiet(a, b) {
    a = Math.max(a, L.total - L.filled);
    const blk = Math.round(L.sr / 4);
    for (let t = a; t + blk <= b; t += blk) {
      const x = samplesFrom(t, blk);
      let pk = 0; for (let i = 0; i < blk; i++) pk = Math.max(pk, Math.abs(x[i]));
      if (pk < 1e-4) return true;
    }
    return false;
  }
  function lastSeconds(s) {
    const n = Math.min(L.filled, Math.round(s * L.sr));
    return samplesFrom(L.total - n, n);
  }
  function samplesFrom(a0, n) {
    const out = new Float32Array(n), ring = L.ring, back = L.total - a0;
    for (let i = 0; i < n; i++) out[i] = ring[(L.wpos - back + i + 2 * ring.length) % ring.length];
    return out;
  }
  async function read(spanS, bars) {
    if (L.busy) return;
    L.busy = true; readable(); $("lbusy").textContent = "reading…"; msg("");
    try {
      const sr = L.sr;
      let x = lastSeconds(spanS), x0 = L.total - x.length;
      let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
      if (peak < 1e-4) throw new Error(L.kind === "tab" ? "Only silence came in: is the tab playing, and was “Share tab audio” ticked? Some players send silence." : "Only silence came in: is the source playing?");
      let r = await run("excerpt", x, sr);
      if (bars && r.status === "ok" && r.cut.value.bars > bars) {
        const y = x.subarray(Math.max(0, x.length - Math.ceil(spanAt(bars, r.tempo.value) * sr)));
        const r2 = await run("excerpt", y, sr);
        if (r2.status === "ok") { x0 += x.length - y.length; x = y; r = r2; }
      }
      if (r.status !== "ok") throw new Error("Not enough to read yet: let it play a few more seconds.");
      const c = r.cut.value, pcm = seg(x, c.start_sample, c.samples);
      if (L.playing) togglePlay();
      L.R = { pcm, sr, row: r.row, a0: r.analysis, rot0: r.analysis.phase.value, shift0: 0, k: 0, k0: 0, shift: 0,
              coreRot: r.analysis.phase.value, a: r.analysis, wav: null, buf: null, abs: x0 + c.start_sample, updates: 0,
              when: new Date(), density: L.R ? L.R.density : DENSITY, kick: 0, snare: 0 };
      L.solo = null;
      relock();
      renderCard();
    } catch (e) { msg(e.message, true); }
    finally { L.busy = false; readable(); $("lbusy").textContent = ""; }
  }
  $("lread8").onclick = () => read(firstSpan(READ_BARS), READ_BARS);
  panel.querySelectorAll("[data-ls]").forEach(b => b.onclick = () => read(+b.dataset.ls, 0));

  const wavOf = R => R.wav || (R.wav = wavF32(R.pcm, R.sr));
  const analyseCut = async (R, pins) => { const { text } = await run("analyse", wavOf(R), "listen.wav", pins, Infinity); return JSON.parse(text); };
  async function reread(R, k, shift) {
    if (L.busy) return;
    L.busy = true; readable(); $("lbusy").textContent = "reading…";
    try {
      let coreRot = R.coreRot, a = null;
      if (k !== R.k) {
        if (k === 0) coreRot = rotOf(R.rot0, -R.shift0);
        else { const base = await analyseCut(R, pinsAt(R.row, k)); coreRot = base.phase.value; if (!shift) a = base; }
      }
      if (!a) a = k === 0 && shift === R.shift0 ? R.a0 : await analyseCut(R, pinsAt(R.row, k, rotOf(coreRot, shift)));
      Object.assign(R, { k, shift, coreRot, a });
      relock();
      const was = L.playing; if (was) togglePlay();
      paint(true); if (was) togglePlay();
    } catch (e) { msg(e.message, true); }
    finally { L.busy = false; readable(); $("lbusy").textContent = ""; }
  }
  function relock() {
    const R = L.R;
    L.lock = R && L.ctx && R.abs !== null ? lockOf(R.abs, R.a, rotOf(R.coreRot, R.shift), R.sr) : null;
    lockText();
  }
  async function update(plan) {
    const R = L.R, lock = L.lock;
    L.busy = true; readable();
    try {
      const x = samplesFrom(plan.a0, plan.len);
      const lr = await run("excerptLocked", x, R.sr, { bpm: lock.bpm, bars: plan.bars, start: plan.start, rotate: lock.rotate });
      if (L.R !== R || L.lock !== lock) return;
      if (lr.status !== "ok") { L.lock = { ...lock, lastEnd: plan.end }; return; }
      const c = lr.cut.value, shift = R.shift;
      L.R = { ...R, pcm: seg(x, c.start_sample, c.samples), row: lr.row, a0: lr.analysis, rot0: lock.rotate, shift0: shift,
              k: 0, k0: R.k0 + R.k, coreRot: rotOf(lock.rotate, -shift), a: lr.analysis, wav: null, buf: null,
              abs: plan.a0 + c.start_sample, updates: R.updates + 1 };
      L.lock = lockAfter(lock, plan, lr, R.sr);
      paint(true);
    } catch (e) { L.lock = null; msg(e.message, true); }
    finally { L.busy = false; readable(); lockText(); }
  }
  function lockText() {
    const el = $("llock"); if (!el) return;
    const R = L.R;
    el.textContent = !R ? "" : !L.lock ? (R.updates ? "grid was locked · stopped listening" : "")
      : L.playing ? "grid locked · updates paused while playing"
      : R.a.bars.value >= LOCK_BARS ? `grid locked · the newest ${LOCK_BARS} bars, every 2 bars`
      : `grid locked · grows to ${LOCK_BARS} bars as it listens`;
  }

  const fader = (id, label, min, max, v) => `<label class="lfad"><span class="lk"><span>${label}</span> <b id="${id}v"></b></span>
    <input type="range" id="${id}" min="${min}" max="${max}" step="1" value="${v}" aria-label="${label}"></label>`;
  function renderCard() {
    const R = L.R;
    $("lcard").innerHTML = `<div class="panel lcard">
      <div class="transport">
        <button class="play" id="lplay" aria-label="Play (Space)" title="play / stop (Space)"></button>
        <div class="seg" id="lhear" role="group" aria-label="Hear"><button data-v="audio">Audio</button><button data-v="both">Both</button><button data-v="midi">MIDI</button></div>
        <span class="notes">Pause the source while you listen back: the page can't pause a tab.</span>
        ${app.squares("lsq")}
      </div>
      <div class="lfacts">
        <div class="lfact"><span class="lk">Tempo</span><span class="lval"><b id="lbpm"></b> bpm</span>
          <span class="act"><button class="mini" id="lhalf" aria-label="Half the tempo">÷2</button><button class="mini" id="ldbl" aria-label="Double the tempo">×2</button></span></div>
        <div class="lfact"><span class="lk">Bar 1</span><span class="lval" id="lbar1"></span>
          <span class="act"><button class="mini" data-sh="-2" aria-label="Bar 1 half a beat earlier">◀ ½ beat</button><button class="mini" data-sh="2" aria-label="Bar 1 half a beat later">½ beat ▶</button></span></div>
        <div class="lfact"><span class="lk">Read</span><span class="lval" id="lbars"></span><span class="notes" id="lnotes"></span></div>
        <div class="lfact llockf"><span class="notes" id="llock" role="status" aria-live="off"></span></div>
      </div>
      <div class="lfads">${fader("ldens", "Density", 0, 100, R.density)}${fader("lkick", "Kick", -TRIM_MAX, TRIM_MAX, R.kick)}${fader("lsnare", "Snare", -TRIM_MAX, TRIM_MAX, R.snare)}</div>
      <div class="lgridw"><table class="lgrid" id="lgrid"></table></div>
      <div class="lacts"><button class="btn primary" id="lkeep">Keep</button><button class="btn" id="lmid">Download .mid</button>
        <span class="notes">Keep opens it as a loop with these settings, for the full editing, Save and Share. The audio stays in this page only.</span></div>
    </div>`;
    const hear = v => { L.hear = v; $("lhear").querySelectorAll("button").forEach(b => { b.classList.toggle("on", b.dataset.v === v); b.setAttribute("aria-pressed", String(b.dataset.v === v)); });
      if (L.loopGain) L.loopGain.gain.value = v === "midi" ? 0 : 0.8; };
    $("lhear").querySelectorAll("button").forEach(b => b.onclick = () => hear(b.dataset.v));
    hear(L.hear);
    $("lplay").onclick = togglePlay;
    app.wireSquares();
    for (const [id, key] of [["ldens", "density"], ["lkick", "kick"], ["lsnare", "snare"]])
      $(id).oninput = e => { L.R[key] = +e.target.value; paint(false); };
    $("lhalf").onclick = () => reread(L.R, L.R.k - 1, L.R.shift);
    $("ldbl").onclick = () => reread(L.R, L.R.k + 1, L.R.shift);
    panel.querySelectorAll("[data-sh]").forEach(b => b.onclick = () => reread(L.R, L.R.k, rotOf(L.R.shift, +b.dataset.sh)));
    $("lkeep").onclick = keep;
    $("lmid").onclick = downloadMid;
    paint(true);
    setPlayIcon();
    lockText();
  }
  const signed = v => v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0";
  function paint(full) {
    const R = L.R, a = R.a, bpm = a.tempo.value, bars = a.bars.value, lim = octOk(bpm, bars);
    $("ldensv").textContent = R.density; $("lkickv").textContent = signed(R.kick); $("lsnarev").textContent = signed(R.snare);
    const { levels } = levelsOf(a, R.density, R.kick, R.snare);
    const count = LANES.reduce((t, s) => t + levels[s].filter(Boolean).length, 0);
    $("lnotes").textContent = `${count} notes`;
    if (full) {
      $("lbpm").textContent = bpmText(bpm);
      $("lhalf").disabled = !lim.half; $("ldbl").disabled = !lim.double;
      $("lhalf").title = lim.half ? `read it at ${bpmText(bpm / 2)} bpm` : "can't halve this read";
      $("ldbl").title = lim.double ? `read it at ${bpmText(bpm * 2)} bpm` : "can't double this read";
      $("lbar1").textContent = shiftText(R.shift);
      const kk = R.k0 + R.k;
      $("lbars").textContent = `${bars} bar${bars === 1 ? "" : "s"}${kk ? ` (${kk < 0 ? "÷" : "×"}${2 ** Math.abs(kk)})` : ""}`;
      const n = levels.kick.length;
      const gap = k => k % 16 === 0 && k ? '<td class="lsp" aria-hidden="true"></td>' : "";
      $("lgrid").innerHTML = `<thead><tr><th></th>${Array.from({ length: n }, (_, k) => `${gap(k)}<td class="num">${k % 4 === 0 ? k / 4 % 4 + 1 : ""}</td>`).join("")}</tr></thead><tbody>` +
        [...LANES].reverse().map(s => `<tr data-lane="${s}"><th><button class="lane" data-solo="${s}" aria-pressed="false" title="Solo ${NAMES[s]} (preview only)">${NAMES[s]}</button></th>${
          levels[s].map((_, k) => `${gap(k)}<td class="lc${k % 4 === 0 ? " beat" : ""}" data-k="${k}"></td>`).join("")}</tr>`).join("") + "</tbody>";
      $("lgrid").querySelectorAll("[data-solo]").forEach(b => b.onclick = () => { L.solo = L.solo === b.dataset.solo ? null : b.dataset.solo; paint(false); });
    }
    for (const s of LANES) {
      const tr = $("lgrid").querySelector(`tr[data-lane="${s}"]`);
      tr.classList.toggle("dim", !!L.solo && L.solo !== s);
      tr.querySelector("[data-solo]").setAttribute("aria-pressed", String(L.solo === s));
      tr.querySelectorAll("td.lc").forEach((td, k) => { const v = levels[s][k];
        td.classList.toggle("on", !!v); td.style.backgroundImage = v ? `linear-gradient(color-mix(in srgb, var(--sq-${s}) ${(25 + 75 * v / 93).toFixed(1)}%, transparent) 0 0)` : ""; });
    }
  }

  let pctx = null, ptimer = null, nextT = 0, stepI = 0, psrc = null, noiseBuf = null;
  const PH = new Set();
  const DEC = { kick: .35, snare: .18, clap: .2, chat: .05, ohat: .35, cymbal: 1.2, perc: .12, lowperc: .3 };
  function voice(s, t, vel) {
    const g = pctx.createGain(), v = (vel / 127) ** 2 * 0.7, dec = DEC[s];
    g.connect(pctx.destination);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dec);
    const tone = (f0, f1, dur) => { const o = pctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(g); o.start(t); o.stop(t + dur + .05); };
    const noise = (f, type) => { const n = pctx.createBufferSource(); n.buffer = noiseBuf; const fl = pctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; n.connect(fl); fl.connect(g); n.start(t); n.stop(t + dec + .05); };
    if (s === "kick") tone(150, 45, dec); else if (s === "lowperc") tone(180, 110, dec); else if (s === "perc") tone(520, 480, dec);
    else if (s === "snare") { noise(1500, "highpass"); tone(200, 180, .08); } else if (s === "clap") noise(1200, "bandpass");
    else noise(s === "cymbal" ? 4000 : 7000, "highpass");
  }
  function lightStep(k, at) {
    const t = setTimeout(() => { PH.delete(t); if (!L.playing) return;
      panel.querySelectorAll(".lc.now").forEach(c => c.classList.remove("now"));
      panel.querySelectorAll(`.lc[data-k="${k}"]`).forEach(c => c.classList.add("now")); }, Math.max(0, (at - pctx.currentTime) * 1000));
    PH.add(t);
  }
  function startPlay() {
    const R = L.R, a = R.a;
    pctx = pctx || new AudioContext();
    if (pctx.state === "suspended") pctx.resume();
    if (!noiseBuf) { noiseBuf = pctx.createBuffer(1, pctx.sampleRate * 1.5, pctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; }
    if (!R.buf) { R.buf = pctx.createBuffer(1, R.pcm.length, R.sr); R.buf.copyToChannel(R.pcm, 0); }
    const six = 60 / a.tempo.value / 4, n = a.lanes.kick.rel.length, loopLen = R.buf.duration;
    const bar1 = ((a.offset_ms.value / 1000 + a.phase.value * six) % loopLen + loopLen) % loopLen;
    const t0 = pctx.currentTime + .08;
    L.loopGain = pctx.createGain(); L.loopGain.gain.value = L.hear === "midi" ? 0 : 0.8; L.loopGain.connect(pctx.destination);
    psrc = pctx.createBufferSource(); psrc.buffer = R.buf; psrc.loop = true; psrc.loopStart = 0; psrc.loopEnd = loopLen; psrc.connect(L.loopGain);
    psrc.start(t0, bar1);
    nextT = t0; stepI = 0;
    ptimer = setInterval(() => {
      if (L.R !== R) return;
      const { levels } = levelsOf(R.a, R.density, R.kick, R.snare);
      while (nextT < pctx.currentTime + .12) {
        const k = stepI % n;
        if (L.hear !== "audio") for (const s of LANES) if (levels[s][k] && (!L.solo || L.solo === s)) voice(s, Math.max(pctx.currentTime, nextT), 40 + Math.floor(levels[s][k] * 87 / 93));
        lightStep(k, nextT);
        nextT += six; stepI++;
      }
    }, 25);
  }
  function stopPlay() {
    clearInterval(ptimer); ptimer = null;
    for (const t of PH) clearTimeout(t); PH.clear();
    if (psrc) { try { psrc.stop(); } catch (e) { } psrc = null; }
    panel.querySelectorAll(".lc.now").forEach(c => c.classList.remove("now"));
  }
  const PLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l16 9-16 9z"/></svg><span>Play</span>`, STOP = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/></svg><span>Stop</span>`;
  function setPlayIcon() { const b = $("lplay"); if (!b) return; b.innerHTML = L.playing ? STOP : PLAY; b.setAttribute("aria-label", `${L.playing ? "Stop" : "Play"} (Space)`); }
  function togglePlay() {
    if (!L.R) return;
    L.playing = !L.playing;
    if (L.playing) { if (L.media) L.media.pause(); L.playAt = L.total; startPlay(); }
    else { stopPlay(); if (L.ring && wentQuiet(L.playAt, L.total)) L.resumeAt = L.total; }
    setPlayIcon();
    lockText();
  }
  document.addEventListener("keydown", ev => {
    if (!L.open || ev.key !== " " || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || !L.R) return;
    const t = ev.target;
    if (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) && t.type !== "range" || t.isContentEditable) return;
    if (t.closest && t.closest("button, a, [role=slider], input[type=range]") && t.matches(":focus-visible") && t.id !== "lplay") return;
    ev.preventDefault(); togglePlay();
  });

  async function cardMid() {
    const be = await app.backend(), kit = Object.keys(be.kits).indexOf(app.kit());
    const { mid } = await run("midNotes", midArgs(L.R.a, L.R, Math.max(0, kit), app.layout()));
    return mid;
  }
  async function downloadMid() {
    try {
      const R = L.R, mid = await cardMid(), be = await app.backend();
      be.download(keepName(R.when, R.a.tempo.value).replace(/\.wav$/, ".mid"), mid, "audio/midi");
    } catch (e) { msg(e.message, true); }
  }
  async function keep() {
    const R = L.R;
    try {
      if (L.playing) togglePlay();
      const be = await app.backend(), bytes = wavOf(R);
      let name = keepName(R.when, R.a.tempo.value);
      for (let j = 2; L.names.has(name); j++) name = keepName(R.when, R.a.tempo.value).replace(/\.wav$/, ` ${j}.wav`);
      L.names.add(name);
      await be.adoptRow(name, bytes.length, keepRow(pinsAt(R.row, R.k), rotOf(R.coreRot, R.shift), R), { long: true });
      setOpen(false);
      await app.addKept(new File([bytes], name, { type: "audio/wav" }));
    } catch (e) { msg(e.message, true); }
  }

  window.L2M_LISTEN = { L, read: (s, b) => read(s, b), cardMid, keep, togglePlay, open: () => setOpen(true), lockPlan: () => L.lock && lockPlan(L.lock, L.total, Math.min(L.filled, L.total - L.resumeAt), L.sr) };
}
