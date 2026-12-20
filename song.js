"use strict";

const SG = { songs: [], sel: -1, lens: new Set([1, 2, 4]), fills: true, src: "mix", fades: true,
             hear: {}, keep: {}, playing: null, last: null, extra: {}, exported: null, busy: "" };
const STAGE_NAME = { separate: "Drums from the mix", stems: "Drum stems (drumsep)", beats: "Bar grid (Beat This!)", cuts: "Cuts ranked + MIDI" };
const songOf = () => SG.songs[SG.sel];
const clipKey = (e, c) => `${e.id}:${c.bars}:${c.bar}`;
const fmtT = s => { const m = Math.floor(s / 60); return `${m}:${(s - 60 * m).toFixed(1).padStart(4, "0")}`; };
const ALONE = 0.7, FILL = 0.2, QUIET = 0.6;

async function addSongs(files) {
  for (const f of files) {
    const e = { id: null, file: f.name, job: { status: "uploading", stages: {} } };
    SG.songs.push(e); if (SG.sel < 0) SG.sel = SG.songs.length - 1; renderAll();
    try { const j = await api(`/api/song?name=${encodeURIComponent(f.name)}`, await f.arrayBuffer(), true); e.id = j.id; poll(e); }
    catch (err) { e.job = { status: "error", error: err.message, stages: {} }; renderAll(); }
  }
}
async function songFromCache(id, name) {
  const e = { id: null, file: name, job: { status: "starting", stages: {} } };
  SG.songs.push(e); SG.sel = SG.songs.length - 1;
  try { const j = await api(`/api/song?id=${encodeURIComponent(id)}`, "", true); e.id = j.id; poll(e); }
  catch (err) { e.job = { status: "error", error: err.message, stages: {} }; }
  renderAll();
}
async function addSongPath(p) {
  const e = { id: null, file: p.split("/").pop(), job: { status: "starting", stages: {} } };
  SG.songs.push(e); SG.sel = SG.songs.length - 1; setMode("song");
  try { const j = await api(`/api/song?path=${encodeURIComponent(p)}`, "", true); e.id = j.id; poll(e); }
  catch (err) { e.job = { status: "error", error: err.message, stages: {} }; renderAll(); }
}
window.addSongPath = addSongPath;
async function poll(e) {
  try { e.job = await api(`/api/song/${e.id}`); } catch (err) { e.job = { status: "error", error: err.message, stages: e.job.stages || {} }; }
  if (G.mode === "song") { if (e.job.status === "running") renderSongList(); if (e === songOf() || e.job.status !== "running") renderAll(); }
  if (e.job.status === "running") setTimeout(() => poll(e), 500);
}
async function pin(body) {
  const e = songOf(); if (!e || !e.id) return;
  songStop();
  try { e.job = await api(`/api/song/${e.id}/pin`, body); poll(e); } catch (err) { fail(err); }
  renderAll();
}

function stageRows(job) {
  return Object.entries(job.stages || {}).map(([k, v]) => {
    const st = v.status, mark = st === "done" || st === "cached" ? `<span class="ok">✓</span>` : st === "start" ? `<span class="busy">…</span>` : `<span class="wait">·</span>`;
    const t = st === "done" ? `${(+v.seconds || 0).toFixed(v.seconds < 10 ? 1 : 0)} s` : st === "cached" ? "cached" : st === "start" ? "working" : "";
    return `<span>${mark} ${STAGE_NAME[k] || k}</span><span>${t}</span>`;
  }).join("");
}
function renderSongList() {
  $("songlist").innerHTML = SG.songs.map((e, i) => {
    const s = e.job.song;
    const m = s ? `<span>${s.tempo.value.toFixed(2)} bpm</span><span>${s.grid.nbars} bars</span><span>${s.clips.length} cuts</span>${s.grid.drift ? `<span class="flagm">⚑ drifts</span>` : ""}`
      : e.job.status === "error" ? `<span class="err">${esc(e.job.error || "failed")}</span>` : `<span class="busy">${e.job.status}…</span>`;
    return `<button class="item ${i === SG.sel ? "sel" : ""}" data-song="${i}" ${i === SG.sel ? `aria-current="true"` : ""}><div class="n">${esc(e.file)}</div><div class="m">${m}</div>
      <div class="stages">${stageRows(e.job)}</div></button>`;
  }).join("");
  document.querySelectorAll("[data-song]").forEach(el => el.onclick = () => { songStop(); SG.sel = +el.dataset.song; renderAll(); });
}

function songClips(e) { return [...e.job.song.clips, ...(SG.extra[e.id] || [])]; }
function keptOf(e) { return e && e.job.song ? songClips(e).filter(c => SG.keep[clipKey(e, c)] === "keep") : []; }
function exportNames(e) {
  const s = e.job.song, kept = keptOf(e), pfx = s.prefix;
  return kept.map(c => { const b = clipBase(s, c);
    return (SG.src === "both" ? `${b}.wav  ${b}_drums.wav` : `${b}${SG.src === "drums" ? "_drums" : ""}.wav`) + `  ${b}.mid`; });
}
function clipBase(s, c) { return `${s.prefix}_${+s.tempo.value.toFixed(2)}bpm_bar${String(c.bar).padStart(3, "0")}_${c.bars}bar`; }

function renderSongMain() {
  const main = $("main"), e = songOf();
  if (!G.song) { main.innerHTML = `<div class="empty">Song → loops needs the ML venv (<code>~/.drumsep_venv</code> with torch, demucs and Beat This!).</div>`; return; }
  if (!e) { main.innerHTML = `<div class="empty">Drop a whole song on the left: its drums are separated, the bar grid found, and the best 1 / 2 / 4-bar loops ranked, each with its MIDI.</div>`; return; }
  const job = e.job, s = job.song;
  if (!s) {
    main.innerHTML = `<div class="title"><h2>${esc(e.file)}</h2></div><div class="card songwait">${job.status === "error"
      ? `<div class="err">${esc(job.error || "failed")}</div>` : `<div class="busy">Working… about 40 s for a 5-minute song (the first run also loads the models).</div>`}
      <div class="stages big">${stageRows(job)}</div></div>`;
    return;
  }
  const g = s.grid, t = s.tempo, b1 = s.bar1, nd = s.nudge, kept = keptOf(e).length;
  const running = job.status === "running";
  const reset = (k, tip) => `<button class="mini" data-reset="${k}" title="${tip}">↺</button>`;
  let h = `<div class="title"><h2>${esc(s.title)}</h2><span class="sub">${fmtT(s.seconds)} · ${g.nbars} bars of 4/4 · drums by ${esc(s.separator)}${job.device || s.device ? " on " + (job.device || s.device).toUpperCase() : ""}${running ? ` · <span class="busy">re-running…</span>` : ""}</span></div>
  <div class="params song">
    <div class="card"><div class="k">${conf(t.confidence)}<span>Tempo</span><span class="src ${t.source === "override" ? "ov" : ""}">${t.source === "override" ? "you set it" : "from the beats"}</span></div>
      <div class="v"><input type="number" step="0.01" value="${t.value}" id="sbpm" aria-label="Tempo, bpm"><span class="u">bpm</span></div>
      <div class="act"><button class="mini" data-oct="0.5" aria-label="Half time" title="half time">÷2</button><button class="mini" data-oct="2" aria-label="Double time" title="double time">×2</button>${t.source === "override" ? reset("bpm", `back to the beats' ${t.detail.suggested} bpm`) : ""}</div>
      <div class="why">${t.source === "override" ? "" : `steady grid from the beats · ${Math.round(100 * g.on_grid)} % on it`}</div>
      ${g.drift ? `<div class="drift" title="${esc(g.windows.filter(w => w.drifts).map(w => `${fmtT(w.from_s)}: ${w.bpm} bpm, ${w.offset_ms} ms`).join(" · "))}">⚑ tempo drifts: cuts may slip</div>` : ""}</div>
    <div class="card"><div class="k">${conf(b1.confidence)}<span>Bar 1</span><span class="src ${b1.source === "override" ? "ov" : ""}">${b1.source === "override" ? "you set it" : "from the downbeats"}</span></div>
      <div class="v"><b class="big">${b1.value.toFixed(3)}</b><span class="u">s</span></div>
      <div class="act"><button class="mini" data-shift="-1" aria-label="Bar 1 a beat earlier">◀ beat</button><button class="mini" data-shift="1" aria-label="Bar 1 a beat later">beat ▶</button>${b1.source === "override" ? reset("shift", "back to the downbeats' vote") : ""}</div>
      <div class="why">${b1.source === "override" ? `moved ${b1.detail.shift > 0 ? "+" : ""}${b1.detail.shift} beat · ` : ""}${esc(b1.detail.why)} · <span title="${esc(nd.detail.why)}">nudge ${nd.value > 0 ? "+" : ""}${nd.value} ms</span></div></div>
    <div class="card"><div class="k"><span>Drums</span><span class="src">${esc(s.separator)}${s.device ? " · " + s.device.toUpperCase() : ""}</span></div>
      <div class="v"><label class="switch ${G.songStems ? "" : "dis"}" title="${G.songStems ? "drumsep splits the drum stem: Kick from its kick stem, Low Perc / Toms from its toms stem (about 20 s)" : "drumsep isn't installed"}"><input type="checkbox" id="sstems" ${s.stems ? "checked" : ""} ${G.songStems ? "" : "disabled"}> drum stems (drumsep)</label></div>
      <div class="why">MIDI is read from the drum stem, not the mix</div></div>
    <div class="card"><div class="k"><span id="ssrcl">Cut audio from</span></div><div class="v"><div class="seg" id="ssrc" role="group" aria-labelledby="ssrcl"><button data-v="mix">Mix</button><button data-v="drums">Drums</button><button data-v="both">Both</button></div></div><div class="why">what the exported WAV holds</div></div>
    <div class="card"><div class="k"><span id="slensl">Show</span></div><div class="v"><div class="seg" id="slens" role="group" aria-labelledby="slensl">${[1, 2, 4].map(l => `<button data-v="${l}" class="${SG.lens.has(l) ? "on" : ""}" aria-pressed="${SG.lens.has(l)}">${l} bar${l > 1 ? "s" : ""}</button>`).join("")}</div></div>
      <div class="why"><label class="switch"><input type="checkbox" id="sfills" ${SG.fills ? "checked" : ""}> fills too</label> · best ${s.top} grooves per length</div></div>
  </div>
  <div class="songstrip"><div class="k">Song · drums vs the rest
    <span class="lgtext"><b style="color:var(--accent)" aria-hidden="true">▮</b> drum level &nbsp; <b style="color:var(--faint)" aria-hidden="true">▮</b> rest of the mix &nbsp; ▯ a cut (click to hear) &nbsp; <b style="color:var(--ok)">▯</b> kept</span></div>
    <canvas id="strip"></canvas></div>
  <div class="clips" id="clips"></div>
  <div class="exportbar"><span class="sumline"><b>${kept}</b> kept → <code>${esc(job.export_dir || "")}/</code> · a WAV + <code>.mid</code> pair each, plus <code>loop2midi-sheet.tsv</code> · kit <b>${esc(G.kit)}</b>, ${G.layout === "tracks" ? "8 tracks" : "1 track"}</span>
    <span class="spacer"></span><label class="switch" title="2 ms fade in and out on each WAV (not the .mid)"><input type="checkbox" id="sfades" ${SG.fades ? "checked" : ""}> 2 ms fades</label>
    <button class="btn primary" id="sexp" ${kept && !SG.busy ? "" : "disabled"}>${ICON.down}Export ${kept} pair${kept === 1 ? "" : "s"}</button>
    ${kept ? `<details ${SG.filesOpen ? "open" : ""} id="sfiles"><summary>${2 * kept + (SG.src === "both" ? kept : 0) + 1} files</summary><div class="files">${esc(exportNames(e).join("\n") + "\nloop2midi-sheet.tsv")}</div></details>`
      : `<div class="notes" style="flex-basis:100%">keep a clip (✓ or K) first</div>`}
    ${SG.exported && SG.exported.id === e.id ? `<div class="done">${esc(SG.exported.msg)} <button class="mini" id="srev">Reveal in Finder</button></div>` : ""}</div>`;
  main.innerHTML = h;
  wireSong(e);
  renderClips(e);
  drawStrip(e);
}

function wireSong(e) {
  const s = e.job.song;
  $("sbpm").onchange = ev => pin({ bpm: ev.target.value || null });
  document.querySelectorAll("[data-oct]").forEach(el => el.onclick = () => pin({ bpm: +(s.tempo.value * +el.dataset.oct).toFixed(2) }));
  document.querySelectorAll("[data-shift]").forEach(el => el.onclick = () => pin({ shift: (s.pins.shift || 0) + +el.dataset.shift }));
  document.querySelectorAll("[data-reset]").forEach(el => el.onclick = () => pin(el.dataset.reset === "bpm" ? { bpm: null } : { shift: 0 }));
  $("sstems").onchange = ev => pin({ stems: ev.target.checked });
  setSeg("ssrc", SG.src, v => { SG.src = v; renderSongMain(); });
  document.querySelectorAll("#slens button").forEach(b => b.onclick = () => { const v = +b.dataset.v; SG.lens.has(v) ? SG.lens.delete(v) : SG.lens.add(v); renderSongMain(); });
  $("sfills").onchange = ev => { SG.fills = ev.target.checked; renderSongMain(); };
  $("sfades").onchange = ev => { SG.fades = ev.target.checked; };
  $("sexp").onclick = songExport;
  if ($("sfiles")) $("sfiles").ontoggle = ev => { SG.filesOpen = ev.target.open; };
  if ($("srev")) $("srev").onclick = () => api("/api/reveal", { path: SG.exported.dest }).catch(() => {});
}

function miniGrid(c) {
  const n = c.bars * 16, lanes = SLOTS.filter(l => c.hits[l].some(Boolean));
  let h = `<div class="mg" style="grid-template-columns:repeat(${n},${n > 32 ? 5 : 7}px)">`;
  for (const l of [...lanes].reverse()) for (let k = 0; k < n; k++) {
    const v = c.hits[l][k];
    h += `<i class="${k % 16 === 0 && k ? "bl" : ""}" style="${n > 32 ? "width:5px;" : ""}${v ? `background:var(--sq-${l});opacity:${(0.25 + 0.75 * v / 93).toFixed(2)}` : ""}" title="${NAME[l]}"></i>`;
  }
  return h + "</div>";
}

function renderClips(e) {
  const s = e.job.song, el = $("clips");
  let h = "";
  for (const L of [1, 2, 4]) {
    if (!SG.lens.has(L)) continue;
    const cs = songClips(e).filter(c => c.bars === L && (SG.fills || c.fill == null || c.fill < FILL));
    const cnt = s.counts[String(L)] || {};
    h += `<div class="lenhead"><span>${L} bar${L > 1 ? "s" : ""}</span><span class="lc">${cs.length} shown of ${cnt.grooves || "?"} grooves · ranked by how well they repeat</span></div>`;
    for (const c of cs) {
      const id = clipKey(e, c), k = SG.keep[id], hear = SG.hear[id] || "src";
      const b = [];
      if (c.covers != null) b.push(`<span class="badge groove" title="windows of the song with this groove (more than 0.92 alike)">groove ×${c.covers}</span>`);
      if (c.of) b.push(`<span class="badge groove" title="a member of the groove of bars ${c.of}">same groove as bar ${c.of}</span>`);
      if (c.alone >= ALONE) b.push(`<span class="badge alone" title="drums are ${Math.round(100 * c.alone)} % of the mix here: a break, clean as mix audio">drums alone</span>`);
      else for (const ab of (c.alone_bars || []).slice(0, 2)) if (!songClips(e).some(x => x.bars === L && x.bar === ab))
        b.push(`<button class="badge alone btnb" data-alone="${ab}" data-of="${c.bar}" data-l="${L}" title="the same groove with the drums alone at bar ${ab}: click to add it to the list">drums alone at bar ${ab} +</button>`);
      if (c.fill >= FILL) b.push(`<span class="badge fill" title="the last bar differs from the first (${c.fill})">has a fill</span>`);
      if (c.level != null && c.level < QUIET) b.push(`<span class="badge warn" title="drum level ${c.level} of the song's loud bars">quiet drums</span>`);
      const where = L > 1 ? `bars ${c.bar}–${c.bar + L - 1}` : `bar ${c.bar}`;
      h += `<div class="clip ${k === "keep" ? "kept" : k === "drop" ? "dropped" : ""} ${SG.playing === id ? "playing" : ""}" data-id="${id}">
        <button class="play" data-play="${id}" aria-label="${SG.playing === id ? "Stop" : "Play"} ${c.bars > 1 ? `bars ${c.bar}–${c.bar + c.bars - 1}` : `bar ${c.bar}`}">${SG.playing === id ? ICON.stop : ICON.play}</button>
        <div class="where"><b>${where}</b> <span class="t">${fmtT(c.start_s)}</span><div class="badges">${b.join("")}</div></div>
        <div>${miniGrid(c)}</div>
        <div class="hear"><div class="seg" role="group" aria-label="Hear">${[["src", "Audio"], ["drums", "Drums"], ["midi", "MIDI"], ["both", "Drums+MIDI"]].map(([v, t]) =>
          `<button data-hear="${id}" data-v="${v}" class="${hear === v ? "on" : ""}" title="${{ src: "the cut the export holds (Cut audio from)", drums: "the drum stem's cut", midi: "the MIDI alone", both: "the drum stem's cut with its MIDI" }[v]}">${t}</button>`).join("")}</div>
          <div class="meta">${c.loop != null ? `repeats <span class="scorebar"><i style="width:${Math.round(100 * c.loop)}%"></i></span> ${c.loop.toFixed(2)} · ` : ""}swing ${(+c.swing_used).toFixed(0)} % · ${c.notes} notes · <button class="link" data-open="${id}" title="the drum-stem cut in the Loops view, with bpm, bars and rotate pinned; its Save writes into the song's folder">open in Loops ↗</button></div></div>
        <div class="kd"><button class="k ${k === "keep" ? "on" : ""}" data-k="${id}" aria-label="Keep" aria-pressed="${k === "keep"}" title="keep (K)">✓</button><button class="d ${k === "drop" ? "on" : ""}" data-d="${id}" aria-label="Drop" aria-pressed="${k === "drop"}" title="drop (D)">✕</button></div>
      </div>`;
    }
  }
  el.innerHTML = h;
  const find = id => songClips(e).find(c => clipKey(e, c) === id);
  el.querySelectorAll("[data-play]").forEach(x => x.onclick = () => songToggle(x.dataset.play));
  el.querySelectorAll("[data-hear]").forEach(x => x.onclick = () => { const id = x.dataset.hear; SG.hear[id] = x.dataset.v;
    if (SG.playing === id) { songStop(); songPlay(id); } else renderSongMain(); });
  el.querySelectorAll("[data-k]").forEach(x => x.onclick = () => { SG.keep[x.dataset.k] = SG.keep[x.dataset.k] === "keep" ? null : "keep"; renderSongMain(); });
  el.querySelectorAll("[data-d]").forEach(x => x.onclick = () => { SG.keep[x.dataset.d] = SG.keep[x.dataset.d] === "drop" ? null : "drop"; renderSongMain(); });
  el.querySelectorAll("[data-open]").forEach(x => x.onclick = () => openInLoops(e, find(x.dataset.open)));
  el.querySelectorAll("[data-alone]").forEach(x => x.onclick = async () => {
    try {
      const c = await api(`/api/song/${e.id}/hits`, { bar: +x.dataset.alone, bars: +x.dataset.l });
      const ab = s.bars.slice(c.bar - 1, c.bar - 1 + c.bars), mean = f => ab.reduce((t, v) => t + v[f], 0) / ab.length;
      Object.assign(c, { of: +x.dataset.of, level: mean("drum"), alone: mean("drum") / (mean("drum") + mean("rest") + 1e-9) });
      (SG.extra[e.id] = SG.extra[e.id] || []).push(c); renderSongMain();
    } catch (err) { fail(err); } });
}

function drawStrip(e) {
  const s = e.job.song, cv = $("strip"); if (!cv) return;
  const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const W = r.width, H = r.height, n = Math.max(1, s.grid.nbars), bw = W / n, mid = 52;
  s.bars.forEach((b, i) => {
    g.fillStyle = css("accent"); g.globalAlpha = 0.85; const dh = Math.min(1.6, b.drum) / 1.6 * 44; g.fillRect(i * bw, mid - dh, Math.max(1, bw - .5), dh);
    g.fillStyle = css("faint"); g.globalAlpha = 0.9; const rh = Math.min(1.6, b.rest) / 1.6 * 30; g.fillRect(i * bw, mid + 1, Math.max(1, bw - .5), rh);
  });
  g.globalAlpha = 1;
  g.fillStyle = css("dim"); g.font = "10px Verdana, sans-serif";
  for (let i = 0; i < n; i += 16) g.fillText(String(i + 1), i * bw + 2, H - 2);
  const rows = { 1: 0, 2: 1, 4: 2 }, all = songClips(e).filter(c => SG.lens.has(c.bars));
  all.forEach(c => {
    const k = SG.keep[clipKey(e, c)], y = 2 + rows[c.bars] * 3;
    g.strokeStyle = k === "keep" ? css("ok") : k === "drop" ? css("hair") : css("text");
    g.lineWidth = 2; g.strokeRect((c.bar - 1) * bw, y, c.bars * bw, mid - y + 32);
    if (SG.playing === clipKey(e, c)) { g.fillStyle = css("accent"); g.globalAlpha = .27; g.fillRect((c.bar - 1) * bw, y, c.bars * bw, mid - y + 32); g.globalAlpha = 1; }
  });
  cv.onclick = ev => {
    const x = ev.clientX - cv.getBoundingClientRect().left, bar = Math.floor(x / bw) + 1;
    const hit = all.filter(c => bar >= c.bar && bar < c.bar + c.bars).sort((a, b) => a.bars - b.bars)[0];
    if (hit) { songToggle(clipKey(e, hit)); document.querySelector(`[data-id="${clipKey(e, hit)}"]`)?.scrollIntoView({ block: "nearest" }); }
  };
}

async function songExport() {
  const e = songOf(), kept = keptOf(e); if (!kept.length) return;
  SG.busy = "exporting"; renderSongMain();
  try {
    const r = await api(`/api/song/${e.id}/export`, { clips: kept.map(c => ({ bar: c.bar, bars: c.bars })), src: SG.src, fades: SG.fades, kit: G.kit, layout: G.layout });
    SG.exported = { id: e.id, dest: r.dest, msg: `Wrote ${r.files.length - 1} files and the sheet to ${r.dest}/` };
  } catch (err) { SG.exported = { id: e.id, dest: "", msg: "Export failed: " + err.message }; }
  SG.busy = ""; renderSongMain();
  if (SG.exported.dest) toast(`Exported ${kept.length} pair${kept.length === 1 ? "" : "s"}`, "ok", SG.exported.dest); else fail(SG.exported.msg);
}
async function openInLoops(e, c) {
  if (!c) return;
  songStop();
  try {
    const a = await api(`/api/song/${e.id}/open`, { bar: c.bar, bars: c.bars });
    G.bars = String(c.bars); if (G.segs) G.segs();
    const i = DATA.length; DATA.push(a); S.push(newState(a)); G.sel = i;
    setMode("loops");
  } catch (err) { fail(err, "Open in Loops"); }
}

const SBUF = new Map();
let snodes = [], stimer = null;
function ensureCtx() {
  ctx = ctx || new AudioContext();
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; }
}
function clipBuf(e, c, src) {
  const k = `${e.id}:${e.job.song.tempo.value}:${e.job.song.bar1.value}:${c.bars}:${c.bar}:${src}`;
  if (!SBUF.has(k)) SBUF.set(k, fetch(`/api/song/${e.id}/clip?bar=${c.bar}&bars=${c.bars}&src=${src}`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)));
  return SBUF.get(k);
}
function songStop() { snodes.forEach(n => { try { n.stop(); } catch (x) { } }); snodes = []; clearInterval(stimer); SG.playing = null; }
function songToggle(id) { const was = SG.playing; songStop(); if (was !== id) songPlay(id); else renderSongMain(); }
async function songPlay(id) {
  const e = songOf(); if (!e || !e.job.song) return;
  const c = songClips(e).find(x => clipKey(e, x) === id); if (!c) return;
  ensureCtx(); await ctx.resume();
  SG.playing = id; SG.last = id; renderSongMain();
  const s = e.job.song, hear = SG.hear[id] || "src", six = 60 / s.tempo.value / 4, n = c.bars * 16, loopLen = n * six, t0 = ctx.currentTime + 0.1;
  if (hear !== "midi") {
    const b = await clipBuf(e, c, hear === "src" ? (SG.src === "drums" ? "drums" : "mix") : "drums");
    if (SG.playing !== id) return;
    const g = ctx.createGain(); g.gain.value = G.vloop / 100; g.connect(ctx.destination);
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopEnd = Math.min(b.duration, loopLen); src.connect(g); src.start(t0); snodes.push(src);
  }
  if (hear === "midi" || hear === "both") {
    const late = (c.swing_used - 50) / 50 * six;
    let step = 0, nextT = t0;
    stimer = setInterval(() => {
      if (SG.playing !== id) return clearInterval(stimer);
      while (nextT < ctx.currentTime + 0.15) {
        const k = step % n;
        for (const l of SLOTS) { const v = c.hits[l][k]; if (v) voice(l, Math.max(ctx.currentTime, nextT + (k % 2 ? late : 0)), 40 + Math.floor(v * 87 / 93)); }
        nextT += six; step++;
      }
    }, 25);
  }
}
document.addEventListener("keydown", ev => {
  if (G.mode !== "song" || ["INPUT", "SELECT", "TEXTAREA"].includes(ev.target.tagName)) return;
  const id = SG.playing || SG.last; if (!id) return;
  if (ev.key === "k" || ev.key === "K") { SG.keep[id] = "keep"; renderSongMain(); }
  else if (ev.key === "d" || ev.key === "D") { SG.keep[id] = "drop"; renderSongMain(); }
  else if (ev.key === " ") { ev.preventDefault(); songToggle(id); }
});
window.addEventListener("resize", () => { if (G.mode === "song" && songOf() && songOf().job.song) drawStrip(songOf()); });

function setMode(m) {
  if (m === G.mode) return renderAll();
  if (m === "loops") songStop(); else if (G.playing) togglePlay();
  G.mode = m; if (m === "song") G.view = "loop";
  document.body.classList.toggle("mode-song", m === "song");
  setSeg("modes", G.mode, setMode);
  renderAll();
}
function renderSong() { renderSongList(); renderSongMain(); }
