"use strict";
/* Mime Dittos: host runs Pokémon Stadium in EmulatorJS from their own ROM; guest gets video + a METRONOME button.
   Menu path, button map and screen fingerprints were measured on 2026-11-29 (see Rotom's notes). */

const EJS_VERSION = "4.2.3";
const CDN = `https://cdn.emulatorjs.org/${EJS_VERSION}/data/`;
const SETUP_VERSION = 1;                 // bump when the menu macro changes (invalidates cached snapshots)
const KNOWN_ROMS = { "502f6082a6436012a8b61419435dec1388869a90ed870e87e2d7bee88f831519": "Pokémon Stadium (USA) v1.0" };
const PEER_PREFIX = "mimedittos-";
const BTN = { A: 0, B: 1, START: 3, DUP: 4, DDOWN: 5, DLEFT: 6, DRIGHT: 7, CDOWN: 22 };
const AXIS_IDS = new Set([22]);
const SIGS = {"screens":{"title":[76,117,180,207,220,243,79,115,150,79,120,173,127,154,181,96,134,185,129,159,212,13,70,156,72,98,148,113,123,167,146,127,87,129,132,96,134,140,103,146,133,75,131,134,138,65,109,156,72,68,76,102,82,101,151,14,35,142,26,43,151,30,38,165,15,35,141,76,93,116,108,96,107,91,85,121,127,92,93,96,88,132,128,113,82,160,122,81,128,110,136,106,93,120,100,86,159,124,71,207,193,84,165,124,108,117,115,98,120,139,123,124,124,108,134,84,76,181,111,88,154,132,119,153,142,121,175,158,141,172,160,146,149,137,125,161,138,120,156,142,133,197,173,158],"gamepak":[131,125,77,125,120,95,129,124,93,144,139,85,145,139,85,154,151,79,125,133,70,135,134,70,129,123,78,103,99,97,112,108,95,103,100,87,104,101,89,123,121,90,95,100,84,127,124,73,107,101,84,65,65,124,78,77,117,74,74,119,74,74,125,77,76,117,65,65,124,108,103,79,112,107,86,106,105,132,91,91,118,104,104,125,107,106,131,88,87,117,110,110,133,110,105,80,134,126,75,129,114,89,110,82,78,109,82,80,108,80,79,112,86,82,106,71,72,123,106,65,129,121,65,132,118,69,117,94,68,115,90,64,115,91,65,116,89,63,113,78,52,119,105,59],"mainmenu":[131,126,77,114,109,94,118,113,97,121,117,98,120,116,97,117,113,97,114,109,94,133,127,77,140,134,73,140,132,80,144,138,86,132,133,134,129,129,130,141,135,84,140,133,80,141,135,73,123,118,86,105,96,108,89,86,111,137,146,145,120,129,129,117,107,84,86,80,107,107,102,82,133,128,75,124,117,84,129,124,89,84,78,117,65,64,123,96,112,76,79,101,86,110,114,70,126,121,78,112,109,106,113,111,107,94,87,110,89,87,109,101,99,103,98,95,102,124,119,77,121,116,70,109,104,86,111,107,89,110,106,88,110,106,88,111,107,89,109,104,87,123,117,70],"hub":[107,125,166,113,136,183,135,164,229,148,170,220,158,176,221,153,164,207,145,152,201,121,139,191,158,169,180,144,149,135,191,199,208,204,202,156,196,199,200,167,187,198,155,170,170,174,185,209,155,173,132,177,199,159,165,187,123,220,225,211,184,190,150,153,177,92,176,184,134,130,153,89,134,168,53,194,213,183,197,196,169,190,193,140,156,170,151,174,187,98,203,222,64,154,175,55,150,166,183,159,171,186,140,146,138,150,175,122,164,185,131,153,169,141,152,169,148,160,171,184,114,138,186,108,127,177,110,127,177,111,129,175,111,129,177,109,126,177,109,128,185,119,141,188]},"p1face":[34,66,90,185,157,166,96,95,120,173,89,103,212,177,177,186,120,128,167,154,152,183,160,163,92,87,96],"p2face":[46,74,99,181,152,157,33,67,93,184,96,109,221,188,188,179,121,133,99,94,98,166,130,134,180,157,157]};
const FACE_MAX = 22;                     // portrait fingerprint distance that still counts as "Mr. Mime"
// A snapshot loaded into a freshly booted game shows blank trainer portraits (they live on the GPU side),
// so each session runs the menu setup once; Rematch reuses the in-session snapshot, which looks right.
const USE_CACHE = false;

const $ = id => document.getElementById(id);
const hash = new URLSearchParams(location.hash.slice(1));
const joinId = hash.get("join");
const DEV = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("dev");

// keep the WebGL picture readable (screen checks + screenshots)
const _getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (type, attrs) {
  if (type === "webgl" || type === "webgl2") attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
  return _getContext.call(this, type, attrs);
};

// ---------- small helpers ----------
function log(...a) {
  console.log("[mime]", ...a);
  if (DEV) fetch("/log", { method: "POST", body: JSON.stringify({ role: joinId ? "guest" : "host", msg: a.join(" "), frame: frame() }) }).catch(() => {});
}
function setStatus(el, text, cls = "") { el.textContent = text; el.className = "status " + cls; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const emu = () => window.EJS_emulator;
const gm = () => emu() && emu().gameManager;
function frame() { try { return parseInt(gm().getFrameNum()); } catch (e) { return -1; } }

// ---------- frame clock: resolves waits / applies inputs right after each emulated frame ----------
let waiters = [];
function tick() {
  const f = frame();
  if (f < 0) return;
  const due = waiters.filter(w => f >= w.target);
  waiters = waiters.filter(w => f < w.target);
  due.forEach(w => w.resolve());
}
function installClock() {
  const M = emu().Module;
  const prev = M.postMainLoop;
  M.postMainLoop = () => { if (prev) prev(); tick(); };
  setInterval(tick, 4);                   // fallback
}
function waitFrames(n) { return new Promise(resolve => waiters.push({ target: frame() + n, resolve })); }
async function press(player, name, hold = 15) {
  const id = BTN[name];
  gm().simulateInput(player - 1, id, AXIS_IDS.has(id) ? 32767 : 1);
  await waitFrames(hold);
  gm().simulateInput(player - 1, id, 0);
}

// ---------- screen fingerprints ----------
const probe = document.createElement("canvas"); probe.width = 160; probe.height = 120;
const pctx = probe.getContext("2d", { willReadFrequently: true });
function grab() {
  pctx.imageSmoothingQuality = "high";
  pctx.drawImage(emu().canvas, 0, 0, 160, 120);
  return pctx.getImageData(0, 0, 160, 120).data;
}
function grid(px, x0, y0, x1, y1, gx, gy) {
  const out = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const xa = x0 + Math.floor((x1 - x0) * i / gx), xb = x0 + Math.floor((x1 - x0) * (i + 1) / gx);
    const ya = y0 + Math.floor((y1 - y0) * j / gy), yb = y0 + Math.floor((y1 - y0) * (j + 1) / gy);
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { const k = (y * 160 + x) * 4; r += px[k]; g += px[k + 1]; b += px[k + 2]; n++; }
    out.push(Math.round(r / n), Math.round(g / n), Math.round(b / n));
  }
  return out;
}
const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);
function classify() {
  const f = grid(grab(), 0, 0, 160, 120, 8, 6);
  let best = null, bd = 1e9;
  for (const [name, sig] of Object.entries(SIGS.screens)) { const d = dist(f, sig); if (d < bd) { bd = d; best = name; } }
  return { name: bd < 40 ? best : "unknown", d: Math.round(bd) };
}
function mimesOnScreen() {
  const px = grab();
  const d1 = dist(grid(px, 11, 36, 30, 54, 3, 3), SIGS.p1face);
  const d2 = dist(grid(px, 129, 63, 148, 81, 3, 3), SIGS.p2face);
  return { ok: d1 < FACE_MAX && d2 < FACE_MAX, d1: Math.round(d1), d2: Math.round(d2) };
}

// ---------- ROM check ----------
function toZ64(u8) {
  const magic = ((u8[0] << 24) | (u8[1] << 16) | (u8[2] << 8) | u8[3]) >>> 0;
  if (magic === 0x80371240) return u8;
  const out = new Uint8Array(u8.length);
  if (magic === 0x37804012) { for (let i = 0; i + 1 < u8.length; i += 2) { out[i] = u8[i + 1]; out[i + 1] = u8[i]; } return out; }
  if (magic === 0x40123780) { for (let i = 0; i + 3 < u8.length; i += 4) { out[i] = u8[i + 3]; out[i + 1] = u8[i + 2]; out[i + 2] = u8[i + 1]; out[i + 3] = u8[i]; } return out; }
  return null;
}
async function sha256(u8) {
  const h = await crypto.subtle.digest("SHA-256", u8);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// ---------- shipped snapshot (battle.bin) ----------
// A snapshot is a copy of the game's memory, so the repo only holds it ENCRYPTED with a key computed from the ROM
// itself (not from its public SHA-256): without the ROM the file is noise; with it, the battle loads in seconds.
const STATE_FILE = "battle.bin";
const STATE_MAGIC = [0x4D, 0x44, 0x53, 0x31];            // "MDS1"
async function stateKey(rom) {
  const salt = new TextEncoder().encode("mime-dittos battle state key v1|");
  const buf = new Uint8Array(salt.length + rom.length); buf.set(salt); buf.set(rom, salt.length);
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", buf), "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function gzip(u8, decompress) {
  const s = new Blob([u8]).stream().pipeThrough(decompress ? new DecompressionStream("gzip") : new CompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function packState(state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await stateKey(romBytes), await gzip(state)));
  const out = new Uint8Array(4 + 12 + ct.length); out.set(STATE_MAGIC); out.set(iv, 4); out.set(ct, 16);
  return out;
}
async function unpackState(buf) {
  if (STATE_MAGIC.some((b, i) => buf[i] !== b)) throw new Error("not a Mime Dittos snapshot");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(4, 16) }, await stateKey(romBytes), buf.slice(16));  // fails on a different ROM
  return gzip(new Uint8Array(plain), true);
}
let shippedState = null;                                 // promise, started while the emulator downloads
function fetchShippedState() {
  shippedState = (async () => {
    if (DEV && window.__noShipped) return null;
    const r = await fetch(STATE_FILE, { cache: "no-cache" });
    if (!r.ok) return null;
    return unpackState(new Uint8Array(await r.arrayBuffer()));
  })().catch(e => { log("shipped snapshot unusable: " + e); return null; });
}

// ---------- snapshot cache (IndexedDB) ----------
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("mime-dittos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("states");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function cacheGet(key) {
  const d = await db();
  return new Promise(res => { const q = d.transaction("states").objectStore("states").get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
}
async function cachePut(key, val) {
  const d = await db();
  return new Promise(res => { const t = d.transaction("states", "readwrite"); t.objectStore("states").put(val, key); t.oncomplete = () => res(true); t.onerror = () => res(false); });
}

// ---------- the menu path into Mime vs. Mime ----------
// Two timing profiles: FAST (tuned 2026-11-29) and SAFE (the original, slower one, used if FAST fails).
const PROFILES = {
  fast: { scale: 0.45, tapHold: 6, tapGap: 8, mash: true, hubSettle: 120 },
  safe: { scale: 1, tapHold: 8, tapGap: 12, mash: false },
};
let T = PROFILES.fast;
const W = n => Math.max(6, Math.round(n * T.scale));            // scaled wait
function pickMime(p) {
  const s = [["press", p, "A", 8], ["wait", W(420)]];                       // Rental Only
  for (let i = 0; i < 40; i++) s.push(["press", p, "DDOWN", T.tapHold], ["wait", T.tapGap]); // dex order, 3 per row
  s.push(["wait", W(60)], ["press", p, "DRIGHT", 8], ["wait", W(60)],        // Mr. Mime (#122)
    ["press", p, "A", 8], ["wait", W(200)], ["press", p, "A", 8], ["wait", W(200)], // open card, Enter: Yes
    ["press", p, "START", 8], ["wait", W(200)], ["press", p, "A", 8], ["wait", W(420)]); // done, OK
  return s;
}
function buildMacro() {
  return [
    ["press", 1, "DDOWN", 8], ["wait", W(120)], ["press", 1, "DRIGHT", 8], ["wait", W(120)], // hub: Stadium -> Kids Club -> Free Battle
    ["press", 1, "A", 8], ["wait", W(420)],                                                  // Free Battle
    ["press", 1, "A", 8], ["wait", W(120)], ["press", 1, "A", 8], ["wait", W(120)],          // 1P vs 2P
    ["press", 1, "A", 8], ["wait", W(420)],                                                  // Anything Goes
    ["press", 1, "A", 8], ["wait", W(420)],                                                  // Battle
    ...pickMime(1), ...pickMime(2),
    ["wait", W(720)], ["press", 1, "B", 8], ["press", 2, "B", 8], ["wait", W(200)],        // order: Mr. Mime is on B
    ["press", 1, "A", 8], ["press", 2, "A", 8],                                              // Yes
  ];
}

// Rematch / start point: about 1 s after the order screen is confirmed, just before the Poké Balls are thrown.
const INTRO_AT = 60;
let introState = null;

// The snapshot also freezes the game's random seed, so the announcer would say the same line every time.
// After each load, write a fresh seed into libultra guRandom's xseed (0x8007A950, from disassembling guRandom
// at 0x8005D1B0) with a cheat that is on for 2 frames.
const SEED_CHEAT = 2;
async function reseed() {
  if (DEV && window.__noReseed) return;
  const r = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  const h = n => n.toString(16).toUpperCase().padStart(4, "0");
  const code = `8107A950 ${h(r >>> 16)} 8107A952 ${h(r & 0xFFFF)}`;
  try { gm().setCheat(SEED_CHEAT, 1, code); await waitFrames(2); gm().setCheat(SEED_CHEAT, 0, code); } catch (e) { log("reseed failed: " + e); }
}
function loadBattle() { gm().loadState(battleState); return reseed(); }

let progress = 0, progressMax = 1;
function setProgress(done, text) {
  if (text) $("overlay-text").textContent = text;
  $("bar-fill").style.width = Math.min(100, Math.round(100 * done / progressMax)) + "%";
}
function showOverlay(text, sub = "") { $("overlay").hidden = false; $("overlay-text").textContent = text; $("overlay-sub").textContent = sub; }
function hideOverlay() { $("overlay").hidden = true; }

async function toHub() {
  if (T.mash) {
    // tap A through the intro, title and Game Pak Check; one A on the main menu, then hands off until the hub
    for (let i = 0; i < 400; i++) {
      const c = classify();
      if (c.name === "hub") { await waitFrames(T.hubSettle); return true; }   // the hub fades in; early inputs are ignored
      if (c.name === "mainmenu") {
        await press(1, "A", 6);
        for (let k = 0; k < 60; k++) { await waitFrames(10); const n = classify().name; if (n === "hub") { await waitFrames(T.hubSettle); return true; } }
        continue;
      }
      await press(1, "A", 4); await waitFrames(12);
      setProgress(Math.min(10, i / 8));
    }
    return false;
  }
  for (let i = 0; i < 80; i++) {
    const c = classify();
    if (c.name === "hub") return true;
    if (c.name === "title") { await press(1, "A", 18); await waitFrames(150); }
    else if (c.name === "gamepak") { await press(1, "A", 18); await waitFrames(300); }
    else if (c.name === "mainmenu") { await press(1, "A", 18); await waitFrames(420); }
    else await waitFrames(60);              // intro logos, transitions
    setProgress(Math.min(i, 10));
  }
  return false;
}
async function waitForMimes(maxFrames) {
  for (let f = 0; f < maxFrames; f += 30) {
    const m = mimesOnScreen();
    if (m.ok) return m;
    await waitFrames(30);
  }
  return mimesOnScreen();
}
async function runSetup(fast, profile) {
  T = PROFILES[profile];
  const MACRO = buildMacro();
  progressMax = 10 + MACRO.length;
  const t0 = performance.now(), f0 = frame();
  if (fast) { gm().setFastForwardRatio(0); gm().toggleFastForward(1); }
  try {
    if (!(await toHub())) { log("setup: never reached hub"); return false; }
    log(`setup(${profile}): hub at frame ${frame() - f0}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    for (let i = 0; i < MACRO.length; i++) {
      const [kind, ...a] = MACRO[i];
      if (kind === "press") await press(a[0], a[1], a[2]); else await waitFrames(a[0]);
      if (DEV && window.__trace && kind === "wait" && a[0] >= 40) await devShot(`t${String(i).padStart(3, "0")}`);
      setProgress(10 + i);
    }
    log(`setup(${profile}): macro done at frame ${frame() - f0}`);
    await waitFrames(INTRO_AT);                                  // the order screen has faded; Poké Balls are about to fly
    introState = new Uint8Array(gm().getState());
    if (DEV && window.__introTrace) { gm().toggleFastForward(0); for (let k = 0; k < 40; k++) { await devShot(`i${String(k * 30).padStart(4, "0")}`); await waitFrames(30); } }
    const m = await waitForMimes(2400);
    log(`setup(${profile}): mimes ok=${m.ok} d1=${m.d1} d2=${m.d2} at frame ${frame() - f0}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    return m.ok;
  } finally {
    if (fast) gm().toggleFastForward(0);
  }
}

// ---------- host ----------
let romBytes = null, romKey = null, battleState = null, peer = null, guestConn = null, mediaCall = null;

function hostInit() {
  $("host-setup").hidden = false;
  $("rom").addEventListener("change", async e => {
    const file = e.target.files[0];
    $("start").disabled = true;
    if (!file) return;
    setStatus($("rom-status"), "Checking…");
    const raw = new Uint8Array(await file.arrayBuffer());
    const z64 = toZ64(raw);
    if (!z64) { setStatus($("rom-status"), "That doesn't look like an N64 ROM.", "bad"); return; }
    const h = await sha256(z64);
    romBytes = z64; romKey = `${h}|${EJS_VERSION}|${SETUP_VERSION}`;
    if (KNOWN_ROMS[h]) setStatus($("rom-status"), `✔ ${KNOWN_ROMS[h]}`, "ok");
    else setStatus($("rom-status"), "⚠ Unknown version. Only Pokémon Stadium (USA) v1.0 is tested; you can still try.", "warn");
    $("start").disabled = false;
  });
  $("start").addEventListener("click", startHost);
}

function startHost() {
  $("host-setup").hidden = true;
  $("play").hidden = false;
  showOverlay("Starting the game…");
  window.EJS_player = "#game";
  window.EJS_core = "n64";
  window.EJS_gameUrl = romBytes;           // bytes in memory: nothing is uploaded
  window.EJS_gameName = "Pokemon Stadium (USA)";
  window.EJS_pathtodata = CDN;
  window.EJS_startOnLoaded = true;
  window.EJS_volume = 0.5;
  window.EJS_defaultControls = { 0: {}, 1: {}, 2: {}, 3: {} };
  window.EJS_Buttons = { rightClick: false };
  window.EJS_disableDatabases = true;
  window.EJS_onGameStart = () => onGameStarted().catch(e => { log("ERROR", e && e.stack || e); showOverlay("Something went wrong 😢", String(e)); });
  fetchShippedState();
  const s = document.createElement("script"); s.src = CDN + "loader.js"; document.body.appendChild(s);
}

async function onGameStarted() {
  installClock();
  try { gm().setKeyboardEnabled(false); } catch (e) {}
  emu().setVolume(0);
  log("game started");
  const shipped = await shippedState;
  if (shipped) {
    showOverlay("Loading the battle…", "A few seconds.");
    const t0 = performance.now();
    await waitFrames(window.__bootWait || 120);           // let the core finish booting first
    gm().setFastForwardRatio(0); gm().toggleFastForward(1);
    gm().loadState(shipped);
    const m = await waitForMimes(1800);                    // silent fast-forward check that it really reaches the battle
    gm().toggleFastForward(0);
    log(`shipped snapshot ok=${m.ok} d1=${m.d1} d2=${m.d2} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    if (DEV) await devShot("shipped-check");
    if (m.ok) { battleState = shipped; await loadBattle(); return ready(); }
    gm().restart(); await waitFrames(30);
  }
  showOverlay("Setting up the battle…", "About 25 seconds.");
  let ok = await runSetup(true, window.__forceProfile || "fast");
  if (!ok) {
    log("fast setup failed; retrying with the safe timings");
    showOverlay("Setting up the battle…", "Second try with slower timings, about 40 seconds.");
    gm().restart(); await waitFrames(30);
    ok = await runSetup(true, "safe");
  }
  if (!ok) {
    log("safe setup failed; retrying at normal speed");
    showOverlay("Setting up the battle…", "Taking the slow road. This can take about 3 minutes.");
    gm().restart(); await waitFrames(30);
    ok = await runSetup(false, "safe");
  }
  if (!ok) { showOverlay("Couldn't reach the battle 😢", "Reload the page to try again. If it keeps failing, your ROM may be a different version."); return; }
  battleState = introState;
  log("snapshot saved, bytes " + battleState.length);
  await loadBattle();                                     // play the intro (Poké Balls) for the first battle too
  ready();
}

function ready() {
  hideOverlay();
  setupHostAudio();
  emu().setVolume(0.5);
  $("metronome").disabled = false;
  $("rematch").disabled = false;
  $("me").textContent = "You are Player 1 (top / blue).";
  $("metronome").onclick = hostMetronome;
  $("rematch").onclick = () => rematch("Player 1");
  setupBothPlayers();
  setupMixer(true);
  setupViews();
  startPeerHost();
}

// ---------- sound: local speakers vs. what Player 2 hears ----------
// EmulatorJS: per-source gain (its volume) -> ctx.gain -> speakers. We tap ctx.gain for Player 2's stream and put our
// own "local" gain between ctx.gain and the speakers, so the Master slider never changes what Player 2 hears.
let audioTap = null, localGain = null, guestGain = null, guestCtx = null;
function setupHostAudio() {
  try {
    const C = emu().Module.AL && emu().Module.AL.currentCtx;
    if (!C || audioTap) return;
    const from = C.gain || Object.values(C.sources)[0].gain;
    const dest = C.audioCtx.createMediaStreamDestination();
    from.connect(dest);
    if (C.gain) {
      localGain = C.audioCtx.createGain();
      try { C.gain.disconnect(C.audioCtx.destination); } catch (e) { log("gain disconnect: " + e); }
      C.gain.connect(localGain).connect(C.audioCtx.destination);
    }
    audioTap = { dest, from, localGain };
    window.__mimeAudioTap = audioTap;               // keep the nodes alive for the whole session
  } catch (e) { log("audio setup failed: " + e); }
}

// In-game music / sound-effect volumes (pret/pokestadium, US 1.0), held with GameShark-style constant-write cheats:
// libmus master volumes 0x800FC7DC (effects) / 0x800FC7DE (songs), plus the game's own saved copies (s32)
// 0x80078E64 (effects) / 0x80078E60 (songs), which it re-sends to libmus (e.g. when ducking for the announcer).
const VOL_CODES = { effects: v => `810FC7DC ${v} 81078E64 0000 81078E66 ${v}`, music: v => `810FC7DE ${v} 81078E60 0000 81078E62 ${v}` };
const VOL_CHEAT = { effects: 0, music: 1 };
function setGameVolume(kind, pct) {
  const v = Math.round(0x6FFF * pct / 100)     // 0x6FFF = the game's own default level (measured).toString(16).toUpperCase().padStart(4, "0");
  try { gm().setCheat(VOL_CHEAT[kind], 1, VOL_CODES[kind](v)); } catch (e) { log("cheat failed: " + e); }
}
function setupMixer(isHost) {
  const saved = JSON.parse(localStorage.getItem("mimeDittosVol") || "{}");
  const sliders = isHost ? ["master", "music", "effects"] : ["master"];
  $("ingame-vol").hidden = !isHost;
  const apply = (k, pct, user) => {
    $("vol-" + k + "-v").textContent = pct + "%";
    if (k === "master") {
      const g = isHost ? localGain : guestGain;
      if (g) g.gain.value = (pct / 100) ** 2;          // squared: feels more even to the ear
      if (!isHost && guestCtx && guestCtx.state !== "running") guestCtx.resume().catch(() => {});
    } else if (user || pct !== 100) setGameVolume(k, pct);   // untouched = the game's own volume handling
    saved[k] = pct; localStorage.setItem("mimeDittosVol", JSON.stringify(saved));
  };
  for (const k of sliders) {
    const el = $("vol-" + k);
    if (typeof saved[k] === "number") el.value = saved[k];
    el.oninput = () => apply(k, +el.value, true);
    apply(k, +el.value, false);
  }
}

// ---------- theatre / full screen ----------
function setupViews() {
  const play = $("play");
  const sync = () => {
    $("theatre").textContent = play.classList.contains("theatre") ? "▭ Exit theatre" : "▭ Theatre";
    $("fullscreen").textContent = document.fullscreenElement ? "⛶ Exit full screen" : "⛶ Full screen";
  };
  const theatre = () => { play.classList.toggle("theatre"); sync(); };
  const full = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (play.requestFullscreen) play.requestFullscreen().catch(e => log("fullscreen: " + e));
    else theatre();                                    // iPhone Safari: no element full screen
  };
  $("theatre").onclick = theatre;
  $("fullscreen").onclick = full;
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("keydown", e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "checkbox" && e.target.type !== "range") return;
    if (e.key === "t" || e.key === "T") { theatre(); e.preventDefault(); }
    else if (e.key === "f" || e.key === "F") { full(); e.preventDefault(); }
    else if (e.key === "Escape" && play.classList.contains("theatre") && !document.fullscreenElement) theatre();
  });
  sync();
  updateKeys();
}
function updateKeys() {
  const both = $("both") && $("both").checked && !joinId;
  $("keys").innerHTML = "Keys: " + (both ? "<b>Space</b> or <b>1</b> Metronome ×2 · <b>R</b> Rematch · " : "") + "<b>T</b> theatre · <b>F</b> full screen";
}

// "Control both players": the host gets a P2 button + keyboard shortcuts (handy when streaming the tab)
function setupBothPlayers() {
  const both = $("both");
  $("both-row").hidden = false;
  both.checked = localStorage.getItem("mimeDittosBoth") === "1";
  const apply = () => {
    $("metronome").textContent = both.checked ? "METRONOME ×2" : "METRONOME";
    $("me").textContent = both.checked ? "One press = Metronome for both Mr. Mimes." : "You are Player 1 (top / blue).";
    localStorage.setItem("mimeDittosBoth", both.checked ? "1" : "0");
    updateKeys();
  };
  both.onchange = apply;
  apply();
  document.addEventListener("keydown", e => {
    if (!both.checked || e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "checkbox" && e.target.type !== "range") return;
    if (e.key === "1" || e.key === " ") { hostMetronome(); e.preventDefault(); }
    else if (e.key === "r" || e.key === "R") { rematch("Player 1"); e.preventDefault(); }
  });
}

// host button: Player 1 only, or both Mr. Mimes in "Control both players" mode
function hostMetronome() {
  metronome(1, true);
  if ($("both").checked) metronome(2, false);
}

const lastPress = { 1: 0, 2: 0 };
async function metronome(player, fromHere) {
  const now = performance.now();
  if (now - lastPress[player] < 2500) return;          // ignore double taps
  lastPress[player] = now;
  if (fromHere) { const b = $("metronome"); b.disabled = true; setTimeout(() => { b.disabled = false; }, 2500); }
  log(`metronome P${player}`);
  await press(player, "A", 10);                          // BATTLE
  await waitFrames(30);
  await press(player, "CDOWN", 10);                      // C-Down = Metronome
  send({ type: "event", text: `Player ${player} used Metronome!` });
}
async function rematch(who) {
  if (!battleState) return;
  loadBattle();
  lastPress[1] = lastPress[2] = 0;
  log("rematch by " + who);
  setStatus($("conn"), `Rematch! (${who})`, "ok");
  send({ type: "event", text: `Rematch! (${who})` });
}

// video from the game canvas + audio tapped in setupHostAudio()
function captureStream() {
  const out = new MediaStream(emu().canvas.captureStream(30).getVideoTracks());
  if (!audioTap) setupHostAudio();
  if (audioTap) audioTap.dest.stream.getAudioTracks().forEach(t => out.addTrack(t));
  return out;
}

function send(msg) { if (guestConn && guestConn.open) guestConn.send(msg); }
function randomId() { const a = new Uint8Array(6); crypto.getRandomValues(a); return [...a].map(b => b.toString(36).padStart(2, "0")).join("").slice(0, 10); }

function startPeerHost() {
  $("invite").hidden = false;
  setStatus($("conn"), "Connecting to the matchmaking server…");
  peer = new Peer(PEER_PREFIX + randomId(), { debug: 1 });
  peer.on("open", id => {
    const link = `${location.origin}${location.pathname}#join=${id.slice(PEER_PREFIX.length)}`;
    $("invite-link").value = link;
    setStatus($("conn"), "Waiting for Player 2…");
    log("invite " + link);
  });
  $("copy").onclick = async () => { try { await navigator.clipboard.writeText($("invite-link").value); $("copy").textContent = "Copied!"; } catch (e) { $("invite-link").select(); } setTimeout(() => $("copy").textContent = "Copy", 1500); };
  peer.on("connection", conn => {
    if (guestConn && guestConn.open) { conn.on("open", () => { conn.send({ type: "full" }); setTimeout(() => conn.close(), 500); }); return; }
    guestConn = conn;
    conn.on("open", () => {
      setStatus($("conn"), "Player 2 joined! 🎉", "ok");
      log("guest joined " + conn.peer);
      const stream = captureStream();
      window.lastStream = stream;
      log("stream tracks: " + stream.getTracks().map(t => t.kind).join(","));
      mediaCall = peer.call(conn.peer, stream);
    });
    conn.on("data", msg => {
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "metronome") metronome(2, false);
      else if (msg.type === "rematch") rematch("Player 2");
    });
    conn.on("close", () => { if (guestConn === conn) { guestConn = null; setStatus($("conn"), "Player 2 left. Send the link again to play.", "warn"); if (mediaCall) mediaCall.close(); } });
  });
  peer.on("disconnected", () => { setStatus($("conn"), "Lost the matchmaking server; reconnecting…", "warn"); peer.reconnect(); });
  peer.on("error", e => { log("peer error " + e.type); setStatus($("conn"), "Connection problem: " + e.type, "bad"); });
}

// ---------- guest ----------
function guestInit() {
  $("guest-setup").hidden = false;
  $("join").addEventListener("click", () => {
    $("guest-setup").hidden = true;
    $("play").hidden = false;
    $("game").hidden = true;
    $("remote").hidden = false;
    showOverlay("Connecting to Player 1…");
    document.body.classList.add("guest");
    // the guest's button sits on the Player 2 side
    $("metronome").classList.add("p2");
    $("metronome2").replaceWith($("metronome"));
    $("p2-box").hidden = false;
    $("me").textContent = "Player 1 runs the game.";
    $("p2-box").appendChild(Object.assign(document.createElement("div"), { className: "small", textContent: "That's you (bottom / green)." }));
    // phones only allow sound started from a tap: unlock an AudioContext now and play the battle audio through it
    const AC = window.AudioContext || window.webkitAudioContext;
    const audioCtx = AC ? new AC() : null;
    guestCtx = audioCtx;
    if (audioCtx) audioCtx.resume().catch(() => {});
    document.addEventListener("pointerdown", () => { if (audioCtx && audioCtx.state !== "running") audioCtx.resume().catch(() => {}); });
    setupViews();
    peer = new Peer({ debug: 1 });
    let conn = null;
    peer.on("open", () => {
      conn = peer.connect(PEER_PREFIX + joinId, { reliable: true });
      conn.on("open", () => { setStatus($("conn"), "Connected! Waiting for video…", "ok"); });
      conn.on("data", msg => {
        if (msg && msg.type === "event") setStatus($("conn"), msg.text, "ok");
        if (msg && msg.type === "full") { showOverlay("This battle already has two players."); }
      });
      conn.on("close", () => { showOverlay("Player 1 closed the battle."); $("metronome").disabled = true; $("rematch").disabled = true; });
    });
    peer.on("call", call => {
      call.answer();
      call.on("stream", stream => {
        const v = $("remote");
        if (v.srcObject !== stream) {         // PeerJS fires "stream" once per track
          v.muted = true;                     // picture only; sound goes through audioCtx (always allowed to autoplay muted)
          v.srcObject = stream;
          v.play().catch(e => log("video play failed: " + e));
        }
        if (audioCtx && !guestGain && stream.getAudioTracks().length) {
          guestGain = audioCtx.createGain();
          window.__mimeGuestAudio = audioCtx.createMediaStreamSource(stream);   // keep it referenced
          window.__mimeGuestAudio.connect(guestGain).connect(audioCtx.destination);
          if (audioCtx.state !== "running") audioCtx.resume().catch(() => {});
          setupMixer(false);
          log("guest audio via AudioContext, state=" + audioCtx.state);
        } else if (!audioCtx && stream.getAudioTracks().length) { v.muted = false; }   // very old browsers only
        hideOverlay();
        $("metronome").disabled = false; $("rematch").disabled = false;
      });
    });
    peer.on("error", e => { showOverlay(e.type === "peer-unavailable" ? "That battle isn't running anymore. Ask Player 1 for a new link." : "Connection problem: " + e.type); });
    const lock = { t: 0 };
    $("metronome").onclick = () => {
      if (!conn || !conn.open || performance.now() - lock.t < 2500) return;
      lock.t = performance.now();
      conn.send({ type: "metronome" });
      $("metronome").disabled = true; setTimeout(() => $("metronome").disabled = false, 2500);
    };
    $("rematch").onclick = () => { if (conn && conn.open) conn.send({ type: "rematch" }); };
  });
}

async function devShot(name) {
  const c = document.createElement("canvas"); c.width = 400; c.height = 300;
  c.getContext("2d").drawImage(joinId ? $("remote") : emu().canvas, 0, 0, 400, 300);
  const b = await new Promise(r => c.toBlob(r, "image/png"));
  await fetch("/shot?n=" + name, { method: "POST", body: b });
}
// ---------- dev-only remote control (localhost + ?dev) ----------
if (DEV) {
  window.addEventListener("error", e => log("page error: " + e.message));
  window.addEventListener("unhandledrejection", e => log("promise error: " + (e.reason && (e.reason.stack || e.reason))));
  setInterval(async () => {
    let text = ""; try { text = await (await fetch("/cmd?role=" + (joinId ? "guest" : "host"))).text(); } catch (e) { return; }
    for (const line of text.split("\n").filter(Boolean)) {
      const [c, ...a] = line.trim().split(/\s+/);
      try {
        if (c === "reload") location.reload();
        else if (c === "shot") { const b = await new Promise(r => { probe.width = 800; probe.height = 600; pctx.drawImage(joinId ? $("remote") : emu().canvas, 0, 0, 800, 600); probe.toBlob(r, "image/png"); }); probe.width = 160; probe.height = 120; await fetch("/shot?n=" + (a[0] || "x"), { method: "POST", body: b }); log("shot " + a[0]); }
        else if (c === "classify") log("classify " + JSON.stringify(classify()) + " mimes " + JSON.stringify(mimesOnScreen()));
        else if (c === "metronome") metronome(+a[0] || 1, false);
        else if (c === "rematch") rematch("dev");
        else if (c === "clearcache") { indexedDB.deleteDatabase("mime-dittos"); log("cache cleared"); }
        else if (c === "romurl") { const r = new Uint8Array(await (await fetch("/rom.z64")).arrayBuffer()); romBytes = toZ64(r); romKey = `${await sha256(romBytes)}|${EJS_VERSION}|${SETUP_VERSION}`; setStatus($("rom-status"), "dev ROM loaded", "ok"); $("start").disabled = false; log("dev rom loaded"); }
        else if (c === "start") { $("start").click(); }
        else if (c === "join") { $("join").click(); }
        else if (c === "click") { $(a[0]).click(); }
        else if (c === "speakerlevel") {
          const an = localGain.context.createAnalyser(); localGain.connect(an); const buf = new Float32Array(an.fftSize); let peak = 0;
          for (let i = 0; i < 20; i++) { await sleep(100); an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
          localGain.disconnect(an); log(`speaker audio peak ${peak.toFixed(4)} gain=${localGain.gain.value}`);
        }
        else if (c === "exportstate") { const b = await packState(battleState); await fetch("/blob?n=battle.bin", { method: "POST", body: b }); log(`exported battle.bin ${b.length} bytes (raw ${battleState.length})`); }
        else if (c === "noreseed") { window.__noReseed = a[0] !== "off"; log("noreseed " + window.__noReseed); }
        else if (c === "envelopef") {     // rematch, then loudness every 6 emulated frames (frame-locked) + the seed
          const C = emu().Module.AL.currentCtx; const an = C.audioCtx.createAnalyser(); an.fftSize = 512; C.gain.connect(an); const buf = new Float32Array(an.fftSize); const env = [];
          await loadBattle(); const f0 = frame();
          for (let i = 0; i < (+a[0] || 600) / 6; i++) { await waitFrames(6); an.getFloatTimeDomainData(buf); let r = 0; for (const v of buf) r += v * v; env.push(Math.round(1000 * Math.sqrt(r / buf.length))); }
          C.gain.disconnect(an); log("envelope " + (a[1] || "") + " " + env.join(","));
        }
        else if (c === "envelope") {      // loudness every 100 ms for N seconds (to tell announcer lines apart)
          const C = emu().Module.AL.currentCtx; const an = C.audioCtx.createAnalyser(); C.gain.connect(an); const buf = new Float32Array(an.fftSize); const env = [];
          for (let i = 0; i < (+a[0] || 8) * 10; i++) { await sleep(100); an.getFloatTimeDomainData(buf); let r = 0; for (const v of buf) r += v * v; env.push(Math.round(1000 * Math.sqrt(r / buf.length))); }
          C.gain.disconnect(an); log("envelope " + (a[1] || "") + " " + env.join(","));
        }
        else if (c === "noshipped") { window.__noShipped = true; log("noshipped"); }
        else if (c === "bootwait") { window.__bootWait = +a[0]; log("bootwait " + a[0]); }
        else if (c === "introtrace") { window.__introTrace = true; log("introtrace on"); }
        else if (c === "trace") { window.__trace = true; log("trace on"); }
        else if (c === "profile") { window.__forceProfile = a[0]; log("profile " + a[0]); }
        else if (c === "tune") { PROFILES.fast[a[0]] = a[1] === "true" ? true : a[1] === "false" ? false : +a[1]; log("tune " + JSON.stringify(PROFILES.fast)); }
        else if (c === "press") { await press(+a[0], a[1], +(a[2] || 8)); }
        else if (c === "wait") { await waitFrames(+a[0]); }
        else if (c === "vol") { $("vol-" + a[0]).value = a[1]; $("vol-" + a[0]).oninput(); log(`vol ${a[0]} ${a[1]}`); }
        else if (c === "spectrum") {
          const C = emu().Module.AL.currentCtx; const an = C.audioCtx.createAnalyser(); an.fftSize = 4096; C.gain.connect(an);
          const fb = new Float32Array(an.frequencyBinCount), tb = new Float32Array(an.fftSize); let flat = 0, rms = 0, n = 0;
          const lo = Math.round(150 / (C.audioCtx.sampleRate / an.fftSize)), hi = Math.round(8000 / (C.audioCtx.sampleRate / an.fftSize));
          for (let i = 0; i < 30; i++) { await sleep(100); an.getFloatFrequencyData(fb); an.getFloatTimeDomainData(tb);
            let r = 0; for (const v of tb) r += v * v; r = Math.sqrt(r / tb.length); rms += r;
            let lg = 0, ar = 0; for (let k = lo; k < hi; k++) { const pw = Math.pow(10, fb[k] / 10) + 1e-20; lg += Math.log(pw); ar += pw; }
            const m = hi - lo; if (r > 1e-4) { flat += Math.exp(lg / m) / (ar / m); n++; } }
          C.gain.disconnect(an);
          log(`spectrum ${a[0] || ""} rms ${(rms / 30).toFixed(4)} flatness ${n ? (flat / n).toFixed(3) : "-"} (0 = tones/music, 1 = noise/crowd)`);
        }
        else if (c === "cheat") { gm().setCheat(+a[0], 1, a[1] + " " + a[2]); log(`cheat ${a.join(" ")}`); }
        else if (c === "ramword") {   // RDRAM starts 460 bytes into the state; words are stored little-endian
          const st = new Uint8Array(gm().getState()); const o = 460 + (parseInt(a[0], 16) & 0x7FFFFF);
          log(`ramword ${a[0]} = ${(((st[o + 3] << 24) | (st[o + 2] << 16) | (st[o + 1] << 8) | st[o]) >>> 0).toString(16).padStart(8, "0")}`);
        }
        else if (c === "statefind") {
          const st = new Uint8Array(gm().getState()); const pat = a[0].match(/../g).map(h => parseInt(h, 16)); const hits = [];
          for (let i = 0; i < st.length - pat.length && hits.length < 10; i++) { let ok = true; for (let k = 0; k < pat.length; k++) if (st[i + k] !== pat[k]) { ok = false; break; } if (ok) hits.push(i); }
          log(`statefind ${a[0]} len ${st.length} hits ${hits.join(",")} head ${[...st.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("")}`);
        }
        else if (c === "key") { document.dispatchEvent(new KeyboardEvent("keydown", { key: a[0], bubbles: true })); }
        else if (c === "audiolevel") {
          if (a[0] === "local") {
            const C = emu().Module.AL.currentCtx; const an = C.audioCtx.createAnalyser(); (C.gain || Object.values(C.sources)[0].gain).connect(an);
            const buf = new Float32Array(an.fftSize); let peak = 0;
            for (let i = 0; i < 20; i++) { await sleep(100); an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
            log(`local audio peak ${peak.toFixed(4)} ctx=${C.audioCtx.state} sources=${Object.keys(C.sources).length}`);
          } else {
            const st = joinId ? $("remote").srcObject : window.lastStream; const tr = st ? st.getAudioTracks() : [];
            if (!tr.length) log("no audio track");
            else {
              const ctx = new AudioContext(); await ctx.resume(); const an = ctx.createAnalyser(); ctx.createMediaStreamSource(new MediaStream([tr[0]])).connect(an);
              const buf = new Float32Array(an.fftSize); let peak = 0;
              for (let i = 0; i < 20; i++) { await sleep(100); an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
              log(`stream audio peak ${peak.toFixed(4)} ctx=${ctx.state} enabled=${tr[0].enabled} muted=${tr[0].muted} state=${tr[0].readyState} videoMuted=${joinId ? $("remote").muted : "-"}`);
              ctx.close();
            }
          }
        }
        log("cmd done " + c);
      } catch (e) { log("cmd error " + c + ": " + e); }
    }
  }, 300);
}

const PREVIEW = DEV && new URLSearchParams(location.search).get("preview");
if (PREVIEW) {                       // dev only: show the play layout without a game (for layout screenshots)
  $("play").hidden = false; showOverlay("Layout preview");
  if (PREVIEW.includes("guest")) { document.body.classList.add("guest"); $("metronome").classList.add("p2"); $("metronome2").replaceWith($("metronome")); $("p2-box").hidden = false; }
  else { $("invite").hidden = false; $("invite-link").value = "https://hobbesosrs.github.io/mime-dittos/#join=abc123"; $("both-row").hidden = false;
         $("ingame-vol").hidden = false; if (PREVIEW.includes("both")) { $("both").checked = true; $("metronome").textContent = "METRONOME ×2"; } }
  $("mixer").open = PREVIEW.includes("mixer"); setupViews(); setStatus($("conn"), "Waiting for Player 2…");
  if (PREVIEW.includes("theatre")) $("play").classList.add("theatre");
} else if (joinId) guestInit(); else hostInit();
