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
let histF = -1;
function tick() {
  const f = frame();
  if (f < 0) return;
  const due = waiters.filter(w => f >= w.target);
  waiters = waiters.filter(w => f < w.target);
  due.forEach(w => w.resolve());
  if (movesLog.on && (f - histF >= 2 || f < histF)) {     // moves history: a few RAM reads every 2 frames
    histF = f;
    try { historyFrame(); } catch (e) { log("history error: " + e); movesLog.on = false; renderHistory(); }
  }
  try { faceTick(f); } catch (e) { log("face error: " + e); }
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
// The HP-box portraits are live renders of the 3D models, so once a player's face is on their Mime the portrait
// shows that face. For those, check the HP box is there and the portrait isn't blank (the old snapshot bug).
const HUD = { 1: { box: [11, 17, 46, 35], face: [11, 36, 30, 54],
  sig: [67,98,185,89,118,196,61,88,182,101,100,171,66,76,151,40,58,143,74,66,136,61,72,123,68,71,129] },
  2: { box: [114, 83, 148, 101], face: [129, 63, 148, 81],
  sig: [83,114,66,96,125,77,69,103,45,98,121,81,68,102,45,53,91,27,90,110,75,73,112,67,84,121,77] } };
function spread(g) {                      // how much the 9 cells' brightness varies (a blank portrait is flat)
  const v = []; for (let i = 0; i < g.length; i += 3) v.push((g[i] + g[i + 1] + g[i + 2]) / 3);
  const m = v.reduce((a, b) => a + b) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length);
}
function battleOnScreen() {
  const px = grab(), r = { ok: true };
  for (const p of [1, 2]) {
    const h = HUD[p], g = grid(px, ...h.face, 3, 3), hud = dist(grid(px, ...h.box, 3, 3), h.sig);
    const face = facePainted[p] ? (spread(g) > 15 ? 0 : 99) : dist(g, p === 1 ? SIGS.p1face : SIGS.p2face);
    r["d" + p] = Math.round(facePainted[p] ? hud : face);
    r.ok = r.ok && face < FACE_MAX && (!facePainted[p] || hud < 25);
  }
  return r;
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
    const r = indexedDB.open("mime-dittos", 2);        // v2 adds "photos" (Become Mr. Mime: saved only on this device)
    r.onupgradeneeded = () => { for (const s of ["states", "photos"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, s === "photos" ? { keyPath: "id" } : undefined); };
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
function loadBattle() {
  gm().loadState(battleState); lastLoadFrame = frame();
  faceNewLoad();
  if (movesLog.on) newMatch();
  return reseed();
}

let progress = 0, progressMax = 1;
function setProgress(done, text) {
  if (text) $("overlay-text").textContent = text;
  $("bar-fill").style.width = Math.min(100, Math.round(100 * done / progressMax)) + "%";
}
function showOverlay(text, sub = "") { $("overlay").hidden = false; $("overlay-text").textContent = text; $("overlay-sub").textContent = sub; }
function hideOverlay() { $("overlay").hidden = true; }

async function toHub() {
  // "hub" only counts after a menu screen: after a restart the game shows an underwater intro scene that the
  // screen matcher can mistake for the hub (found 2026-11-30)
  // Also, ~50 frames after a restart one frame passes for the main menu, so that screen isn't trusted that early.
  let seen = false;
  const f0 = frame();
  const menu = n => { if (n === "mainmenu" && frame() - f0 < 150) return "unknown"; if (n === "title" || n === "gamepak" || n === "mainmenu") seen = true; return n; };
  if (T.mash) {
    // tap A through the intro, title and Game Pak Check; one A on the main menu, then hands off until the hub
    for (let i = 0; i < 400; i++) {
      const name = menu(classify().name);
      if (name === "hub" && seen) { await waitFrames(T.hubSettle); return true; }   // the hub fades in; early inputs are ignored
      if (name === "mainmenu") {
        await press(1, "A", 6);
        for (let k = 0; k < 60; k++) {
          await waitFrames(10); const n = classify().name;
          if (n === "hub") { await waitFrames(T.hubSettle); return true; }
          if (n === "title" || n === "gamepak") break;     // that wasn't the main menu after all: keep tapping A
        }
        continue;
      }
      await press(1, "A", 4); await waitFrames(12);
      setProgress(Math.min(10, i / 8));
    }
    return false;
  }
  for (let i = 0; i < 80; i++) {
    const c = { name: menu(classify().name) };
    if (c.name === "hub" && seen) return true;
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
    moveNames = readMoveNames(z64);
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
    await waitFrames(window.__bootWait || BOOT_WAIT);     // let the core finish booting first
    battleState = shipped;
    gm().loadState(shipped);                               // load once to find the game's memory (behind this screen)…
    await setupHistory();
    await loadBattle();                                    // …then play the intro from the top with a fresh random seed
    log(`shipped snapshot loaded in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    ready();
    watchFirstBattle();                                    // checks the Mimes really appear while the intro plays
    return;
  }
  if (await setupFromMenus()) ready();
}

// The shipped snapshot is checked in the background while the real intro plays (it used to be checked with a
// silent fast-forward run first, which cost ~3 s on every start). If the battle menu with both Mr. Mime portraits
// hasn't shown up within INTRO_CHECK frames of the latest load, set the battle up from the menus instead.
const BOOT_WAIT = 120;
const INTRO_CHECK = 2400;
let lastLoadFrame = 0;
async function watchFirstBattle() {
  for (;;) {
    await waitFrames(30);
    const m = battleOnScreen();
    if (m.ok) { log(`intro check: both Mr. Mimes on screen ${frame() - lastLoadFrame} frames after the load (d1=${m.d1} d2=${m.d2})`); return; }
    if (frame() - lastLoadFrame > INTRO_CHECK) break;
  }
  log("intro check FAILED: the shipped snapshot didn't reach the battle; setting up from the menus");
  battleState = null; movesLog.on = false; hs = null;
  $("metronome").disabled = true; $("rematch").disabled = true;
  gm().restart(); await waitFrames(30);
  if (!(await setupFromMenus())) return;
  hideOverlay();
  $("metronome").disabled = false; $("rematch").disabled = false;
}

async function setupFromMenus() {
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
  if (!ok) { showOverlay("Couldn't reach the battle 😢", "Reload the page to try again. If it keeps failing, your ROM may be a different version."); return false; }
  battleState = introState;
  log("snapshot saved, bytes " + battleState.length);
  await setupHistory();
  await loadBattle();                                     // play the intro (Poké Balls) for the first battle too
  return true;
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
  $("again").onclick = () => rematch("Player 1");
  setupBothPlayers();
  setupFaces();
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
  // 0x6FFF = the game's own default level (measured); cheat codes want 4 hex digits
  const v = Math.round(0x6FFF * pct / 100).toString(16).toUpperCase().padStart(4, "0");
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

// ---------- moves history ----------
// Battle memory, Pokémon Stadium US 1.0 (measured 2026-11-30 from RAM dumps; the battle engine is Gen 1's).
// Each player's battle struct is 0xA20 apart: +0x00 = Metronome's PP (drops by 1 on every use), +0x26 = the move
// being used (0x76 = Metronome when picked, then the move Metronome called). 0x800FCBC3 = turn counter (goes up ~50
// frames after the first mover's move is decided). 0x800FCCAC = move of the attack animation now playing,
// 0x800FCCAE = its place in the turn (1 = first attacker, 2 = second, 0 = none).
// The game decides a move seconds before it shows it (the first mover's is in RAM ~3 s before its text box), so a
// move stays hidden until its own animation starts, with fallbacks for moves that never animate (e.g. a miss).
const MEM = { pp: [0x80287B00, 0x80288520], chosen: [0x80287B26, 0x80288546], hp: [0x80287AD8, 0x802884F8],
  turn: 0x800FCBC3, animMove: 0x800FCCAC, animSlot: 0x800FCCAE };
const METRONOME_ID = 0x76;
const REVEAL_TIMEOUT = 600;               // frames (10 s): a hidden move is shown at the latest this long after it was decided
const TURN_AFTER = 120;                   // frames after a decision when its turn number is read (the counter lags behind)
const WINNER_DELAY = 300;
const PP_FULL = 10;                       // Metronome's PP: refilled after every use (at 0 the game says "No PP" and that player is stuck)                 // frames after the knockout move is shown before the winner is shown
let moveNames = [];                       // index = move id, read from the host's own ROM (the game's own spelling)
function readMoveNames(rom) {
  const key = new TextEncoder().encode("POUND\0KARATE CHOP\0");
  outer: for (let i = 0; i < rom.length - key.length; i++) {
    for (let k = 0; k < key.length; k++) if (rom[i + k] !== key[k]) continue outer;
    const names = [""]; let s = "";
    for (let j = i; names.length <= 165 && j < i + 4000; j++) { if (rom[j] === 0) { names.push(s); s = ""; } else s += String.fromCharCode(rom[j]); }
    return names;
  }
  return [];
}
const moveName = id => moveNames[id] || `Move #${id}`;
const isMove = v => v > 0 && v <= 165 && v !== METRONOME_ID;

// RDRAM lives inside EmulatorJS's WebAssembly heap. Find it once: look for a block of battle memory taken from a save
// state, then keep the copy that changes from frame to frame (getState() leaves stale copies in the heap too).
let ramBase = -1;
function ramByte(a) { return emu().Module.HEAPU8[ramBase + ((a & 0x7FFFFF) ^ 3)]; }
function ramU16(a) { return (ramByte(a) << 8) | ramByte(a + 1); }
function ramWrite(a, v) { emu().Module.HEAPU8[ramBase + ((a & 0x7FFFFF) ^ 3)] = v; }
function ramCandidates(st, H) {
  // landmark: 256 bytes of RAM that are busy enough to be unique (the battle data at 0x287A00 is still all zeros at
  // the start of the intro, and a zero landmark would match almost everywhere in the heap)
  let OFF = -1;
  for (const o of [0x287A00, 0x0FC000, 0x078E00, 0x1E9000, 0x300000, 0x100000, 0x200000, 0x050000]) {
    const w = new Uint32Array(st.buffer.slice(st.byteOffset + 460 + o, st.byteOffset + 460 + o + 256));
    if (new Set(w).size >= 40) { OFF = o; break; }
  }
  if (OFF < 0) return [];
  const sig = new Uint32Array(st.buffer.slice(st.byteOffset + 460 + OFF, st.byteOffset + 460 + OFF + 256));
  let k = 0; while (k < 63 && (sig[k] === 0 || sig[k] === 0xFFFFFFFF || (sig[k] & 0xFF) === (sig[k] >>> 24))) k++;
  const H32 = new Uint32Array(H.buffer, 0, H.length >> 2), want = sig[k], out = [];
  for (let i = k; i < H32.length - 64; i++) {
    if (H32[i] !== want) continue;
    let ok = true;
    for (let j = 0; j < 64; j++) if (H32[i - k + j] !== sig[j]) { ok = false; break; }
    if (ok) out.push((i - k) * 4 - OFF);
    if (out.length > 64) return [];                       // not unique: give up rather than stall the page
  }
  return out;
}
function sampleSum(H, base) { let s = 0; for (let a = 0; a < 0x800000; a += 997) s = (s * 31 + H[base + a]) | 0; return s; }
async function findRam() {
  const t0 = performance.now();
  let cands = ramCandidates(new Uint8Array(gm().getState()), emu().Module.HEAPU8);
  const before = cands.map(b => sampleSum(emu().Module.HEAPU8, b));
  await waitFrames(4);
  cands = cands.filter((b, i) => sampleSum(emu().Module.HEAPU8, b) !== before[i]);     // the live copy has moved on
  const st = new Uint8Array(gm().getState()), H = emu().Module.HEAPU8;
  cands = cands.filter(b => { for (let n = 0; n < 4096; n++) { const a = (n * 2053) & 0x7FFFFF; if (H[b + a] !== st[460 + a]) return false; } return true; });
  ramBase = cands.length === 1 ? cands[0] : -1;
  log(`findRam: base=${ramBase} candidates=${cands.length} in ${Math.round(performance.now() - t0)} ms`);
  return ramBase >= 0;
}

// movesLog.matches = [{ n, entries: [{ p, ids: [move, chained…], at, turn, shown }], winner }]
const movesLog = { on: false, matches: [], cur: null };
let hs = null;                            // live tracking state for the current match
async function setupHistory() {
  try { movesLog.on = moveNames.length > 100 && await findRam(); } catch (e) { log("findRam failed: " + e); movesLog.on = false; }
  renderHistory();
}
function newMatch() {
  if (movesLog.cur) {
    if (!movesLog.cur.entries.length) movesLog.matches.pop();          // nobody moved: reuse this match number
    else { movesLog.cur.entries.forEach(e => { e.shown = true; if (!e.turn) e.turn = 1; }); if (hs && hs.ko && !movesLog.cur.winner) movesLog.cur.winner = hs.ko; }
  }
  movesLog.cur = { n: movesLog.matches.length ? movesLog.matches[movesLog.matches.length - 1].n + 1 : 1, entries: [], winner: null };
  movesLog.matches.push(movesLog.cur);
  if (movesLog.matches.length > 30) movesLog.matches.shift();
  hs = { prev: null, skip: 8, newUse: [false, false], last: [null, null], ko: null, koAt: 0 };
  renderHistory(); sendHistory();
  showGameOver(null); send({ type: "over", winner: null });
}
let revealCount = 0;
function reveal(e, why, turnNow) {
  if (e.shown) return false;
  e.shown = true;
  if (!e.turn) e.turn = Math.max(1, turnNow);
  if (DEV) { log(`history: P${e.p} ${e.ids.map(moveName).join(" > ")} shown by ${why}, turn ${e.turn} (decided ${frame() - e.at} frames ago)`); devShot("rev" + String(++revealCount).padStart(2, "0")); }
  return true;
}
function historyFrame() {
  if (!movesLog.on || !hs || ramBase < 0) return;
  if (hs.skip > 0) { hs.skip--; return; }               // just after a snapshot load the memory isn't settled yet
  const f = frame(), m = movesLog.cur;
  if (m.winner) return;                                   // match over: the game moves on to menus (their memory is junk)
  const now = { pp: MEM.pp.map(ramByte), chosen: MEM.chosen.map(ramByte), hp: MEM.hp.map(ramU16),
    turn: ramByte(MEM.turn), animMove: ramByte(MEM.animMove), animSlot: ramByte(MEM.animSlot) };
  const was = hs.prev;
  hs.prev = now;
  if (!was) return;
  let changed = false;
  for (let p = 0; p < 2; p++) {
    if (now.pp[p] < was.pp[p]) hs.newUse[p] = true;        // Metronome was used (any drop: TRANSFORM sets PP to 5 in the same frame)
    const v = now.chosen[p];
    if (hs.newUse[p] && isMove(v) && !hs.ko) {
      for (const e of m.entries) if (e.p === p + 1 && reveal(e, "next use", now.turn)) changed = true;
      const e = { p: p + 1, ids: [v], at: f, turn: 0, shown: false };
      m.entries.push(e); hs.last[p] = e; hs.newUse[p] = false;
      if (DEV) log(`history: P${p + 1} decided ${moveName(v)} (hidden), counter ${now.turn}`);
    } else if (!hs.newUse[p] && !hs.ko && isMove(v) && v !== was.chosen[p] && hs.last[p] && !hs.last[p].ids.includes(v)) {
      hs.last[p].ids.push(v);                               // same use, new move: e.g. METRONOME → MIRROR MOVE → the copy
      if (DEV) log(`history: P${p + 1} chain + ${moveName(v)}`);
      changed = changed || hs.last[p].shown;
    } else if (v === METRONOME_ID && was.chosen[p] !== METRONOME_ID) {
      for (const e of m.entries) if (e.p === p + 1 && reveal(e, "new selection", now.turn)) changed = true;
    }
  }
  // refill Metronome's PP once the use has been counted above (only in battle; values outside 0-9 aren't PP)
  for (let p = 0; p < 2; p++) if (!hs.ko && now.pp[p] < PP_FULL) { ramWrite(MEM.pp[p], PP_FULL); now.pp[p] = PP_FULL; }
  for (const e of m.entries) if (!e.turn && f - e.at >= TURN_AFTER) e.turn = Math.max(1, now.turn);
  // an attack animation starts: show that move, and anything decided before it (already announced)
  if (now.animSlot && (now.animSlot !== was.animSlot || now.animMove !== was.animMove)) {
    const hit = m.entries.find(e => !e.shown && e.ids.includes(now.animMove));
    if (hit) for (const e of m.entries) if (e.at <= hit.at && reveal(e, e === hit ? "animation" : "later animation", now.turn)) changed = true;
    if (now.animMove === TRANSFORM_ID) {            // TRANSFORM: that Mime takes on its target's face (see faceTransform)
      const t = m.entries.find(e => !e.tf && e.ids.includes(TRANSFORM_ID));
      if (t) { t.tf = true; faceTransform(t.p); }
    }
  }
  for (const e of m.entries) if (f - e.at > REVEAL_TIMEOUT && reveal(e, "timeout", now.turn)) changed = true;
  // knockout: remember it, show the winner once every move is visible + a short delay (the faint plays first)
  if (!m.winner && !hs.ko && m.entries.length && (now.hp[0] === 0 || now.hp[1] === 0)) {
    hs.ko = now.hp[0] === 0 && now.hp[1] === 0 ? "draw" : now.hp[0] === 0 ? 2 : 1; hs.koAt = f;
    if (DEV) log(`history: knockout in RAM, winner ${hs.ko} (hidden)`);
  }
  if (hs.ko && !m.winner) {
    if (m.entries.some(e => !e.shown)) hs.koAt = f;
    else if (f - hs.koAt > WINNER_DELAY) { m.winner = hs.ko; changed = true; showGameOver(m.winner); send({ type: "over", winner: m.winner }); if (DEV) { log("history: winner shown " + hs.ko); devShot("winner"); } }
  }
  if (changed) { renderHistory(); sendHistory(); }
}

// "Play again" on the battle screen once the winner is shown (host and guest)
function showGameOver(winner) {
  $("gameover").hidden = !winner;
  if (winner) $("gameover-text").textContent = winner === "draw" ? "Both fainted: draw!" : `🏆 Player ${winner} wins!`;
}

// the shareable (and guest-side) view: only moves the game has already shown, grouped by turn
function historyView() {
  return { on: movesLog.on, matches: movesLog.matches.map(m => {
    const turns = [];
    for (const e of m.entries) {
      if (!e.shown) continue;
      let t = turns.find(t => t.n === e.turn);
      if (!t) { t = { n: e.turn, moves: [] }; turns.push(t); }
      t.moves.push({ p: e.p, names: e.ids.map(moveName) });
    }
    turns.sort((a, b) => a.n - b.n);
    return { n: m.n, winner: m.winner, turns };
  }) };
}
function sendHistory() { send({ type: "history", view: historyView() }); }
function renderHistory(view = historyView()) {
  const body = $("hist-body");
  $("history").hidden = false;
  if (!view.on) { body.innerHTML = '<div class="small">Moves history isn\'t available for this battle.</div>'; return; }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const matchHtml = m => {
    const rows = m.turns.map(t => `<div class="turn"><span class="tn" title="Turn ${t.n}">${t.n}</span><div class="mvs">` + t.moves.map(e =>
      `<span class="mv p${e.p}"><b>P${e.p}</b> ${e.names.map(esc).join(' <span class="arrow">→</span> ')}</span>`).join("") + "</div></div>").join("");
    const win = m.winner === "draw" ? '<div class="win">Both fainted: draw!</div>' : m.winner ? `<div class="win p${m.winner}">🏆 Player ${m.winner} wins!</div>` : "";
    return (rows || '<div class="small">No moves yet.</div>') + win;
  };
  const ms = view.matches.slice().reverse();
  if (!ms.length) { body.innerHTML = '<div class="small">No moves yet.</div>'; return; }
  const [cur, ...old] = ms;
  $("hist-match").textContent = `· Match ${cur.n}`;
  body.innerHTML = `<div class="match">${matchHtml(cur)}</div>` + old.map(m =>
    `<details class="old"><summary>Match ${m.n}${m.winner === "draw" ? " · draw" : m.winner ? ` · P${m.winner} won` : ""}</summary>${matchHtml(m)}</details>`).join("");
}

// ---------- "Become Mr. Mime": a player's face on their own Mr. Mime ----------
// Measured 2026-11-30 (US 1.0): Mr. Mime's face is two 64x32 RGBA16 textures, the eyes (upper face, 6 expression
// frames) and the mouth + cheeks (lower face, 5 frames), 0x1000 bytes per frame, all 11 frames in one block. Each
// Mime model (one per player) lists them in a table of 11 entries [00020040 00200800 <frame address>]: mouth frames
// 0-4, then eye frames 5-10. The entry just before them [00020004 00040010 <address>] is a 4x4 texture of solid pink
// that colours the rest of the HEAD only (arms and legs use other textures). The live models show up after each load;
// an older, half-overwritten table from the rental menu also sits in memory, so a table only counts while its pictures
// are exactly the game's own face (or ours).
// A face is 64x64: its top half goes into every eye frame, its bottom half into every mouth frame (no blinking).
// The head texture gets the face's head colour (matched to the photo's skin by default), and the face's soft edges
// blend into that same colour.
const FACE_N = 11, FACE_WORDS = FACE_N * 1024, FACE_PX = 64 * 64, HEAD_WORDS = 8, LIMB_WORDS = 64;   // limbs: the 4x32 arm/leg shading strip
const MIME_PINK = [255, 197, 197];        // Mr. Mime's own skin colour
const TRANSFORM_ID = 144;
// a face = { rgba: Uint8Array(64*64*4) with a soft-edge mask in alpha, head: [r, g, b] }
const faceSrc = { mine: null, p2local: null, guest: null };
const faceMeta = { mine: null, p2local: null };   // { photo: id in the photo library, place: editor settings }
let guestHere = false;                    // host: a Player 2 is connected (their own face, or none, is used)
const faceLook = { 1: 1, 2: 2 };          // whose face each Mime shows (TRANSFORM copies its target's)
let faceTabs = null;                      // { 1: {tab, at, head}, 2: … } word indexes for the current load
let faceOrig = null, headOrig = null, limbOrig = null;   // the game's own face, head and arm/leg words (memory only, for "back to normal")
const facePainted = { 1: null, 2: null }; // what we last wrote into each Mime: { words, head }
const faceShown = { 1: null, 2: null };   // what each Mime should show now (null = the game's own face)
let faceF = -1, faceMiss = 0;

function faceOf(p) { return p === 1 ? faceSrc.mine : guestHere ? faceSrc.guest : faceSrc.p2local; }
function ram32() { const H = emu().Module.HEAPU8; return new Uint32Array(H.buffer, H.byteOffset + ramBase, 0x200000); }
const rgba16 = c => ((c[0] >> 3) << 11) | ((c[1] >> 3) << 6) | ((c[2] >> 3) << 1) | 1;
function encodeFace(src) {                // -> { words: the 11 frames as big-endian RGBA16 words, head: 8 words, limbs }
  const hc = src.head, enc = (rgba, i) => { const a = rgba[4 * i + 3] / 255, c = k => Math.round(rgba[4 * i + k] * a + hc[k] * (1 - a)); return rgba16([c(0), c(1), c(2)]); };
  const words = new Uint32Array(FACE_WORDS);
  for (let f = 0; f < FACE_N; f++) {
    const top = f >= 5 ? 0 : 32;          // eye frames take rows 0-31, mouth frames rows 32-63
    for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x += 2) {
      const pick = xx => src.expr ? enc(src.expr, f * 2048 + y * 64 + xx) : enc(src.rgba, (y + top) * 64 + xx);   // expr = the half each frame shows
      words[f * 1024 + y * 32 + x / 2] = ((pick(x) << 16) | pick(x + 1)) >>> 0;
    }
  }
  const h = rgba16(hc);
  return { words, head: new Uint32Array(HEAD_WORDS).fill(((h << 16) | h) >>> 0), limbs: tintLimbs(hc) };
}
// arms and legs: the game's shaded strip, recoloured so its lightest shade matches the head colour (null until the game's strip is known)
function tintLimbs(hc) {
  if (!limbOrig) return null;
  const px = [], out = new Uint32Array(LIMB_WORDS);
  for (const w of limbOrig) px.push(w >>> 16, w & 0xFFFF);
  const rgb = p => [(p >> 11) << 3, ((p >> 6) & 31) << 3, ((p >> 1) & 31) << 3];
  const top = [0, 1, 2].map(k => Math.max(8, ...px.map(p => rgb(p)[k])));       // 232,176,176 in the game's strip
  const t = px.map(p => rgba16(rgb(p).map((v, k) => Math.min(255, Math.round(v / top[k] * hc[k])))));
  for (let i = 0; i < LIMB_WORDS; i++) out[i] = ((t[2 * i] << 16) | t[2 * i + 1]) >>> 0;
  return out;
}
function sameWords(R, at, words) {
  const n = words.length;
  for (let i = 0; i < n; i += 7) if (R[at + i] !== words[i]) return false;
  for (let i = 0; i < n; i++) if (R[at + i] !== words[i]) return false;
  return true;
}
function faceTables(R) {                  // -> every 11-frame block whose table is intact (+ its head texture)
  const out = [];
  for (let i = 0x40000; i < R.length - 34; i++) {
    if (R[i] !== 0x00020040 || R[i + 1] !== 0x00200800) continue;
    const a0 = R[i + 2];
    if ((a0 >>> 24) !== 0x80 || (a0 & 3)) continue;
    let ok = true;
    for (let k = 1; ok && k < FACE_N; k++) ok = R[i + 3 * k] === 0x00020040 && R[i + 3 * k + 1] === 0x00200800 && R[i + 3 * k + 2] === a0 + k * 0x1000;
    if (ok && (a0 & 0x7FFFFF) + FACE_N * 0x1000 <= 0x800000) {
      const ha = R[i - 1], head = R[i - 3] === 0x00020004 && R[i - 2] === 0x00040010 && (ha >>> 24) === 0x80 && !(ha & 3) ? (ha & 0x7FFFFF) >> 2 : -1;
      const la = R[i - 13], limbs = R[i - 15] === 0x00020004 && R[i - 14] === 0x00200080 && (la >>> 24) === 0x80 && !(la & 3) ? (la & 0x7FFFFF) >> 2 : -1;
      out.push({ tab: i, at: (a0 & 0x7FFFFF) >> 2, head, limbs });
      i += 32;
    }
  }
  return out;
}
function tableStill(R, t) { return R[t.tab] === 0x00020040 && R[t.tab + 2] === ((t.at << 2) | 0x80000000) >>> 0 && R[t.tab + 30] === 0x00020040; }
function faceNewLoad() { faceTabs = null; faceLook[1] = 1; faceLook[2] = 2; facePainted[1] = facePainted[2] = null; faceMiss = 0; refreshFaces(); }
function refreshFaces() { for (const p of [1, 2]) { const s = faceOf(faceLook[p]); faceShown[p] = s ? encodeFace(s) : null; } faceF = -99; }

// keep one block of the game's memory showing `want`; only ever overwrite the game's own picture or one we painted
function syncBlock(R, at, want, ours) {
  if (sameWords(R, at, want)) return true;
  if (ours.some(w => w && w.length === want.length && sameWords(R, at, w))) { R.set(want, at); return true; }
  return false;
}
function ourFaces(part) {                 // every picture the page may have put into a Mime (+ the game's own)
  const out = [part === "words" ? faceOrig : part === "head" ? headOrig : limbOrig];
  for (const p of [1, 2]) for (const x of [faceShown[p], facePainted[p]]) if (x) out.push(x[part]);
  for (const p of [1, 2]) { const s = faceOf(p); if (s) out.push(encodeFace(s)[part]); }
  return out;
}
function faceTick(f) {
  if (!battleState || ramBase < 0 || f - faceF < 10 && f >= faceF) return;
  faceF = f;
  if (!faceShown[1] && !faceShown[2] && !facePainted[1] && !facePainted[2]) return;   // nobody has a face: nothing to do
  const R = ram32();
  if (faceTabs && !(tableStill(R, faceTabs[1]) && tableStill(R, faceTabs[2]))) faceTabs = null;
  if (!faceTabs) {
    const c = faceTables(R);
    if (!faceOrig) {                      // the two live Mimes start out identical; the stale rental copy doesn't match
      for (let i = 0; i < c.length && !faceOrig; i++) for (let j = i + 1; j < c.length; j++)
        if (sameWords(R, c[j].at, R.subarray(c[i].at, c[i].at + FACE_WORDS))) {
          faceOrig = R.slice(c[i].at, c[i].at + FACE_WORDS);
          if (c[i].head >= 0 && c[j].head >= 0 && sameWords(R, c[j].head, R.subarray(c[i].head, c[i].head + HEAD_WORDS))) headOrig = R.slice(c[i].head, c[i].head + HEAD_WORDS);
          if (c[i].limbs >= 0 && c[j].limbs >= 0 && sameWords(R, c[j].limbs, R.subarray(c[i].limbs, c[i].limbs + LIMB_WORDS))) { limbOrig = R.slice(c[i].limbs, c[i].limbs + LIMB_WORDS); refreshFaces(); faceF = f; }
          break;
        }
      if (!faceOrig) return;
    }
    const known = ourFaces("words");      // normally the game's own face; ours too if we lost track mid-battle
    const live = c.filter(t => known.some(w => sameWords(R, t.at, w))).sort((a, b) => b.at - a.at);   // P1's model sits higher
    if (live.length !== 2) { if (DEV && ++faceMiss % 30 === 1) log(`faces: ${c.length} tables, ${live.length} live`); return; }
    faceTabs = { 1: live[0], 2: live[1] };
    if (DEV) log(`faces: P1 block 0x${(0x80000000 + live[0].at * 4).toString(16)} head 0x${(0x80000000 + live[0].head * 4).toString(16)}, P2 block 0x${(0x80000000 + live[1].at * 4).toString(16)} head 0x${(0x80000000 + live[1].head * 4).toString(16)}, at frame ${f - lastLoadFrame} after the load`);
  }
  let oursW = null, oursH = null, oursL = null;
  for (const p of [1, 2]) {
    const t = faceTabs[p], s = faceShown[p], was = facePainted[p];
    const wantW = s ? s.words : faceOrig, wantH = s ? s.head : headOrig, wantL = s && s.limbs || limbOrig;
    let okFace = sameWords(R, t.at, wantW), okHead = !headOrig || t.head < 0 || sameWords(R, t.head, wantH);
    let okLimb = !limbOrig || t.limbs < 0 || sameWords(R, t.limbs, wantL);
    if (!okFace) okFace = syncBlock(R, t.at, wantW, oursW || (oursW = ourFaces("words")));
    if (!okHead) okHead = syncBlock(R, t.head, wantH, oursH || (oursH = ourFaces("head")));
    if (!okLimb) okLimb = syncBlock(R, t.limbs, wantL, oursL || (oursL = ourFaces("limbs")));
    if (okFace && okHead && okLimb) {
      if (DEV && was !== s) log(`faces: P${p} now shows ${s ? "player " + faceLook[p] + "'s face" : "Mr. Mime's own face"}`);
      facePainted[p] = s;
    } else if (DEV && ++faceMiss % 30 === 1) log(`faces: P${p}'s face pictures changed to something unknown; left alone`);
  }
}
// TRANSFORM: the user's Mime copies whatever face its target shows right now, until the next load
function faceTransform(p) {
  const q = 3 - p;
  faceLook[p] = faceLook[q];
  log(`faces: P${p} used TRANSFORM and now shows player ${faceLook[p]}'s face`);
  refreshFaces();
}

// --- the current face: the 64x64 picture + head colour (+ which saved photo it came from), on this device ---
const FACE_KEYS = { mine: "mimeDittosFace", p2local: "mimeDittosFaceP2" };
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s, n = FACE_PX * 4) => { try { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.length === n ? u : null; } catch (e) { return null; } };
const okColor = c => Array.isArray(c) && c.length === 3 && c.every(v => Number.isInteger(v) && v >= 0 && v <= 255) ? c : null;
function loadSavedFaces() {
  for (const k in FACE_KEYS) {
    const raw = localStorage.getItem(FACE_KEYS[k]) || "";
    let rec = null;
    try { rec = raw.startsWith("{") ? JSON.parse(raw) : { rgba: raw }; } catch (e) {}   // version 1 stored the bare picture
    const rgba = rec && unb64(rec.rgba || "");
    faceSrc[k] = rgba ? { rgba, head: okColor(rec.head) || MIME_PINK, expr: typeof rec.expr === "string" ? unb64(rec.expr, EXPR_BYTES) : null } : null;
    faceMeta[k] = rgba && rec.photo ? { photo: rec.photo, place: rec.place || null } : null;
  }
}
function setFace(slot, src, meta = null) {
  faceSrc[slot] = src; faceMeta[slot] = src ? meta : null;
  try {
    if (src) localStorage.setItem(FACE_KEYS[slot], JSON.stringify({ v: 3, rgba: b64(src.rgba), head: src.head, expr: src.expr ? b64(src.expr) : null, photo: meta && meta.photo, place: meta && meta.place }));
    else localStorage.removeItem(FACE_KEYS[slot]);
  } catch (e) { log("face not saved: " + e); }
  drawThumbs();
  if (joinId) sendFaceToHost(); else refreshFaces();
}
function setGuestFace(data, head, expr) { // host: Player 2 sent their face (or null = back to normal)
  const u = typeof data === "string" ? unb64(data) : null;
  faceSrc.guest = u ? { rgba: u, head: okColor(head) || MIME_PINK, expr: typeof expr === "string" ? unb64(expr, EXPR_BYTES) : null } : null;
  refreshFaces();
  log(`faces: Player 2 ${u ? "sent their face" : "went back to normal"}`);
  if (u) { setStatus($("conn"), "Player 2 became Mr. Mime! 🎭", "ok"); send({ type: "event", text: "Your face is on your Mr. Mime! 🎭" }); }
}
function drawThumbs() {
  for (const [id, slot] of [["face-thumb1", "mine"], ["face-thumb2", "p2local"], ["face-thumb-g", "mine"]]) {
    const c = $(id); if (!c) continue;
    const src = faceSrc[slot];
    c.hidden = !src;
    if (src) c.getContext("2d").putImageData(new ImageData(flatten(src), 64, 64), 0, 0);
  }
  for (const [id, slot] of [["face-btn1", "mine"], ["face-btn2", "p2local"], ["face-btn-g", "mine"]]) {
    const b = $(id); if (!b) continue;
    b.textContent = slot === "p2local" ? (faceSrc[slot] ? "🎭 Change Player 2's face" : "🎭 Player 2's face") : (faceSrc[slot] ? "🎭 Change my face" : "🎭 Become Mr. Mime");
  }
}
function flatten(src) {                   // what the game will show: soft edges blended into the head colour, 5 bits a channel
  const rgba = src.rgba, out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    for (let k = 0; k < 3; k++) out[i + k] = (Math.round(rgba[i + k] * a + src.head[k] * (1 - a)) >> 3) * 255 / 31;
    out[i + 3] = 255;
  }
  return out;
}

// --- saved photos: kept ONLY in this browser (IndexedDB), so a face can be adjusted or reused without re-uploading ---
const PHOTO_MAX = 24, PHOTO_SIDE = 1600;
async function photoStore(mode) { return (await db()).transaction("photos", mode).objectStore("photos"); }
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function photoList() { try { return (await req((await photoStore("readonly")).getAll())).sort((a, b) => b.used - a.used); } catch (e) { log("photo list: " + e); return []; } }
async function photoGet(id) { try { return id ? await req((await photoStore("readonly")).get(id)) : null; } catch (e) { return null; } }
async function photoDelete(id) { try { await req((await photoStore("readwrite")).delete(id)); } catch (e) { log("photo delete: " + e); } }
const toBlob = (c, q) => new Promise(r => c.toBlob(r, "image/jpeg", q));
async function photoSave() {              // the photo in the editor (+ where it's placed); returns its id
  const thumb = document.createElement("canvas"); thumb.width = thumb.height = 96; paintPhoto(thumb.getContext("2d"), 96);
  let rec = ed.photoId && await photoGet(ed.photoId);
  if (!rec && ed.srcHash) rec = (await photoList()).find(p => p.hash === ed.srcHash);   // same file chosen again: reuse it
  if (rec) { rec.place = placement(); rec.used = Date.now(); rec.thumb = await toBlob(thumb, 0.85); const st = await photoStore("readwrite"); await req(st.put(rec)); return rec.id; }
  const img = ed.img, k = Math.min(1, PHOTO_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
  const id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const rec2 = { id, hash: ed.srcHash, blob: await toBlob(c, 0.9), thumb: await toBlob(thumb, 0.85), place: placement(), used: Date.now() };
  await req((await photoStore("readwrite")).put(rec2));   // encode first: an IndexedDB transaction closes while you await
  const all = await photoList();          // keep the newest PHOTO_MAX
  for (const old of all.slice(PHOTO_MAX)) await photoDelete(old.id);
  return id;
}
let libDraw = 0;
async function drawLibrary() {
  const n = ++libDraw, box = $("face-lib"), list = await photoList();
  if (n !== libDraw) return;              // a newer redraw started meanwhile
  $("face-lib-wrap").hidden = !list.length;
  box.innerHTML = "";
  for (const p of list) {
    const b = document.createElement("div"); b.className = "lib-item" + (p.id === ed.photoId ? " on" : "");
    const im = document.createElement("img"); im.src = URL.createObjectURL(p.thumb); im.alt = "Saved photo"; im.title = "Use this photo";
    im.onclick = () => faceEditorLoad(p.blob, p.place, p.id).then(drawLibrary).catch(() => {});
    const x = document.createElement("button"); x.className = "lib-del"; x.textContent = "×"; x.title = "Delete this photo from this device";
    x.onclick = async () => { await photoDelete(p.id); if (ed.photoId === p.id) ed.photoId = null; for (const s in faceMeta) if (faceMeta[s] && faceMeta[s].photo === p.id) faceMeta[s].photo = null; drawLibrary(); };
    b.append(im, x); box.append(b);
  }
}

// --- the face editor: pick (or reuse) a photo, drag/zoom it so the eyes and mouth sit on the guides ---
// Guides match where Mr. Mime's own eyes and mouth sit on his head (slightly narrowed for human proportions).
const ed = { img: null, photoId: null, cx: 0.5, cy: 0.5, zoom: 1, rot: 0, bright: 1, soft: true, expr: true, headMode: "auto", headColor: MIME_PINK.slice(),
  picking: false, slot: "mine", ptrs: new Map(), pinch: null, touched: false, pts: null, ptsImg: null };
const placement = () => ({ cx: ed.cx, cy: ed.cy, zoom: ed.zoom, rot: ed.rot, bright: ed.bright, soft: ed.soft, expr: ed.expr, headMode: ed.headMode, headColor: ed.headColor.slice() });
function applyPlacement(pl) {
  pl = pl || {};
  ed.cx = isFinite(pl.cx) ? pl.cx : 0.5; ed.cy = isFinite(pl.cy) ? pl.cy : 0.5; ed.zoom = isFinite(pl.zoom) ? Math.max(1, Math.min(8, pl.zoom)) : 1;
  ed.rot = isFinite(pl.rot) ? pl.rot : 0; ed.bright = isFinite(pl.bright) ? pl.bright : 1; ed.soft = pl.soft !== false; ed.expr = pl.expr !== false;
  ed.headMode = ["auto", "pink", "custom"].includes(pl.headMode) ? pl.headMode : "auto"; ed.headColor = okColor(pl.headColor) || MIME_PINK.slice();
  $("face-rot").value = ed.rot; $("face-bright").value = Math.round(ed.bright * 100); $("face-soft").checked = ed.soft; $("face-expr").checked = ed.expr;
}
async function openFaceEditor(slot) {
  ed.slot = slot;
  $("face-who").textContent = slot === "p2local" ? "· Player 2" : "";
  $("face-private").textContent = (joinId
    ? "🔒 Only the tiny 64×64 face is sent, to Player 1's game. "
    : "🔒 Only the tiny 64×64 face goes into the game (and Player 2's video). ") +
    "Photos you use are saved only in this browser on this device, never uploaded, so you can adjust or reuse them. Delete them with × any time.";
  $("face-forget").disabled = !faceSrc[slot];
  ed.img = null; ed.photoId = null; ed.srcHash = null; ed.picking = false; ed.pts = ed.ptsImg = null; $("face-file").value = ""; $("face-use").disabled = true;
  setAutoNote(""); $("face-expr-strip").hidden = true;
  $("face-empty").hidden = false; $("face-empty").textContent = "Choose a photo of a face to start";
  applyPlacement(null);
  $("face-dlg").showModal();
  drawEditor(); drawHeadUI(); drawLibrary();
  const cur = faceSrc[slot], meta = faceMeta[slot];
  if (cur) showPreview(cur);
  else $("face-preview").getContext("2d").clearRect(0, 0, 64, 64);
  const rec = meta && await photoGet(meta.photo);
  if (rec) await faceEditorLoad(rec.blob, meta.place || rec.place, rec.id).catch(() => {});   // pick up where you left off
  else if (cur) $("face-empty").textContent = "Choose a photo to change your face (this one was made before photos were saved)";
  drawLibrary();
}
function faceEditorLoad(blob, place = null, photoId = null) {
  const url = URL.createObjectURL(blob), img = new Image();
  const hashing = photoId ? Promise.resolve(null) : blob.arrayBuffer().then(b => sha256(new Uint8Array(b))).catch(() => null);
  return new Promise((res, rej) => {
    img.onload = async () => { ed.img = img; ed.photoId = photoId; ed.srcHash = await hashing; ed.touched = false; applyPlacement(place);
      $("face-empty").hidden = true; $("face-use").disabled = false; drawEditor(); drawHeadUI(); res();
      ed.finding = faceFinder(img, !place); };         // in the background: line a new photo up, and find the points for expressions
    img.onerror = () => { $("face-empty").hidden = false; $("face-empty").textContent = "That file couldn't be opened as a picture. Try a JPG or PNG."; rej(new Error("bad image")); };
    img.src = url;
  });
}
function paintPhoto(ctx, S) {             // the photo as placed in the editor, on an S x S canvas
  const img = ed.img, base = S / Math.min(img.naturalWidth, img.naturalHeight);
  ctx.save(); ctx.fillStyle = `rgb(${MIME_PINK})`; ctx.fillRect(0, 0, S, S);
  ctx.translate(ed.cx * S, ed.cy * S); ctx.rotate(ed.rot * Math.PI / 180); ctx.scale(base * ed.zoom, base * ed.zoom);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
}
// skin colour for the head: the median of the cheeks and forehead in the 64x64 face (eyes and mouth stay out of it)
function skinColor(rgba) {
  const ch = [[], [], []];
  for (const [x0, y0, x1, y1] of [[10, 34, 18, 42], [46, 34, 54, 42], [26, 5, 38, 10]])
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) ch[k].push(rgba[(y * 64 + x) * 4 + k]);
  return ch.map(v => v.sort((a, b) => a - b)[v.length >> 1]);
}
function headColorFor(rgba) { return ed.headMode === "pink" ? MIME_PINK.slice() : ed.headMode === "custom" ? ed.headColor.slice() : skinColor(rgba); }
// -> { rgba: 64x64 (soft oval edge in alpha), head: [r, g, b], expr: the 11 expression half-pictures or null }
function renderFace(withExpr = false) {
  const big = document.createElement("canvas"); big.width = big.height = XS;
  const bx = big.getContext("2d", { willReadFrequently: true }); paintPhoto(bx, XS);
  const shrink = id => {                  // XS square -> 64x64 in halving steps, + brightness and the soft edge
    if (id) bx.putImageData(id, 0, 0);
    let c = big;
    for (const S of [256, 128, 64]) { const d = document.createElement("canvas"); d.width = d.height = S; const x = d.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, S, S); c = d; }
    const px = c.getContext("2d").getImageData(0, 0, 64, 64).data, out = new Uint8Array(FACE_PX * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 4, dx = (x + 0.5) / 32 - 1, dy = (y + 0.5) / 32 - 1, r = Math.sqrt(dx * dx + dy * dy);
      for (let k = 0; k < 3; k++) out[i + k] = Math.max(0, Math.min(255, Math.round(px[i + k] * ed.bright)));
      out[i + 3] = ed.soft ? Math.round(255 * Math.max(0, Math.min(1, (1.08 - r) / 0.3))) : 255;
    }
    return out;
  };
  const neutral = withExpr && ed.expr ? bx.getImageData(0, 0, XS, XS) : null, rgba = shrink(null);
  let expr = null;
  if (neutral) {
    const F = exprFrames(neutral, faceGeometry());
    expr = new Uint8Array(EXPR_BYTES);
    for (let f = 0; f < FACE_N; f++) {
      const pic = F[f] === neutral ? rgba : shrink(F[f]);
      expr.set(pic.subarray(f >= 5 ? 0 : 8192, (f >= 5 ? 0 : 8192) + 8192), f * 8192);
    }
  }
  return { rgba, head: headColorFor(rgba), expr };
}
// --- expressions: Mr. Mime blinks, chants and shouts by swapping 11 face pictures; we make all 11 from the one photo ---
// Google's MediaPipe Face Landmarker (copied into site/vendor/mediapipe, runs in this browser, nothing is uploaded)
// finds the eyelids, brows and lips; then the photo is gently warped: lids closed, eyes widened, brows lowered,
// mouth opened. If no face is found (a drawing, a dark photo) the guides stand in for the face points.
// The game shows the TOP half of eye frames 5-10 and the BOTTOM half of mouth frames 0-4 (measured 2026-11-30):
// 5 normal, 6 half-closed and 7 closed (blinks, sleep, the Metronome chant), 8 wide (hit, confused), 9 angry
// (the move fires), 10 looking aside (never seen); 0 neutral, 1-3 talking (the chant), 4 shout.
const XS = 512, EXPR_BYTES = FACE_N * 32 * 64 * 4;      // working size; expr = the 11 half-pictures the game uses
const LM = {
  eA: { inner: 133, outer: 33, upper: [246, 161, 160, 159, 158, 157, 173], lower: [7, 163, 144, 145, 153, 154, 155], iris: 468,
        brow: [70, 63, 105, 66, 107, 46, 53, 52, 65, 55], browInner: 107, browOuter: 70 },      // the eye on the photo's left
  eB: { inner: 362, outer: 263, upper: [398, 384, 385, 386, 387, 388, 466], lower: [382, 381, 380, 374, 373, 390, 249], iris: 473,
        brow: [300, 293, 334, 296, 336, 276, 283, 282, 295, 285], browInner: 336, browOuter: 300 },
  mouth: { left: 61, right: 291, upIn: 13, loIn: 14 }, chin: 152,
};
let lmLoad = null;
function landmarker() {                   // loaded the first time a photo is opened (~18 MB, then cached by the browser)
  if (!lmLoad) {
    lmLoad = (async () => {
      const base = new URL("vendor/mediapipe/", location.href).href;
      const { FaceLandmarker, FilesetResolver } = await import(base + "vision_bundle.mjs");
      const files = await FilesetResolver.forVisionTasks(base + "wasm");
      return FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: base + "face_landmarker.task", delegate: "CPU" }, runningMode: "IMAGE", numFaces: 1 });
    })();
    lmLoad.catch(e => { log("face finder unavailable: " + e); lmLoad = null; });   // try again with the next photo
  }
  return lmLoad;
}
async function findFace(img) {            // -> 478 [x, y] points in image pixels, or null
  const r = (await landmarker()).detect(img), p = r && r.faceLandmarks && r.faceLandmarks[0];
  return p && p.length >= 474 ? p.map(q => [q.x * img.naturalWidth, q.y * img.naturalHeight]) : null;
}
function toSq(q) {                        // photo pixel -> pixel of the XS square, with the editor's placement
  const img = ed.img, k = XS / Math.min(img.naturalWidth, img.naturalHeight) * ed.zoom, a = ed.rot * Math.PI / 180;
  const dx = (q[0] - img.naturalWidth / 2) * k, dy = (q[1] - img.naturalHeight / 2) * k;
  return [ed.cx * XS + dx * Math.cos(a) - dy * Math.sin(a), ed.cy * XS + dx * Math.sin(a) + dy * Math.cos(a)];
}
function autoPlace(pts) {                 // irises onto the eye guides (29%, 28%) and (71%, 28%)
  const img = ed.img, a = pts[LM.eA.iris], b = pts[LM.eB.iris], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(d > 2)) return false;
  ed.rot = Math.max(-30, Math.min(30, -Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI));
  ed.zoom = Math.max(1, Math.min(8, 0.42 * Math.min(img.naturalWidth, img.naturalHeight) / d));
  ed.cx = ed.cy = 0;
  const m = toSq([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  ed.cx = 0.5 - m[0] / XS; ed.cy = 0.28 - m[1] / XS;
  $("face-rot").value = ed.rot;
  return true;
}
function faceGeometry() {                 // eyes, brows and mouth in the XS square
  const pts = ed.pts && ed.ptsImg === ed.img ? ed.pts : null;
  if (!pts) {
    const eye = (cx, flip) => ({ c: [cx * XS, 0.28 * XS], ux: [flip, 0], vy: [0, 1], hw: 0.075 * XS, up: 0.03 * XS, lo: 0.022 * XS });
    return { guessed: true, eyes: [eye(0.29, -1), eye(0.71, 1)], mouth: { c: [0.5 * XS, 0.73 * XS], ux: [1, 0], vy: [0, 1], hw: 0.13 * XS, chin: [0.5 * XS, 0.92 * XS] } };
  }
  const Q = i => toSq(pts[i]);
  const axes = (p0, p1) => { const ux = [p1[0] - p0[0], p1[1] - p0[1]], w = Math.hypot(...ux) || 1; ux[0] /= w; ux[1] /= w;
    const vy = [-ux[1], ux[0]]; if (vy[1] < 0) { vy[0] = -vy[0]; vy[1] = -vy[1]; } return { ux, vy, w }; };   // vy points down the face
  const eye = e => {
    const inner = Q(e.inner), outer = Q(e.outer), c = [(inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2], { ux, vy, w } = axes(inner, outer);
    const v = p => (p[0] - c[0]) * vy[0] + (p[1] - c[1]) * vy[1];
    const up = Math.max(...e.upper.map(i => -v(Q(i)))), lo = Math.max(...e.lower.map(i => v(Q(i))));
    return { c, ux, vy, hw: w / 2, up: Math.max(up, w * 0.12), lo: Math.max(lo, w * 0.08), browInner: Q(e.browInner), browOuter: Q(e.browOuter) };
  };
  const ui = Q(LM.mouth.upIn), li = Q(LM.mouth.loIn), { ux, vy, w } = axes(Q(LM.mouth.left), Q(LM.mouth.right));
  return { eyes: [eye(LM.eA), eye(LM.eB)], mouth: { c: [(ui[0] + li[0]) / 2, (ui[1] + li[1]) / 2], ux, vy, hw: w / 2, chin: Q(LM.chin) } };
}
// warps: each returns a new ImageData, sampling the source backwards (bilinear); fn(x, y) -> [sx, sy (, colour, mix)] | null
function warp(img, box, fn) {
  const d = img.data, out = new ImageData(new Uint8ClampedArray(d), XS, XS), o8 = out.data, t = [0, 0, 0];
  const [x0, y0, x1, y1] = box.map(v => Math.round(v));
  for (let y = Math.max(0, y0); y < Math.min(XS, y1); y++) for (let x = Math.max(0, x0); x < Math.min(XS, x1); x++) {
    const r = fn(x + 0.5, y + 0.5); if (!r) continue;
    const sx = Math.max(0, Math.min(XS - 1.001, r[0] - 0.5)), sy = Math.max(0, Math.min(XS - 1.001, r[1] - 0.5));
    const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, i = (iy * XS + ix) * 4, W4 = XS * 4;
    for (let k = 0; k < 3; k++) t[k] = (d[i + k] * (1 - fx) + d[i + 4 + k] * fx) * (1 - fy) + (d[i + W4 + k] * (1 - fx) + d[i + W4 + 4 + k] * fx) * fy;
    const o = (y * XS + x) * 4, col = r[2], mix = r[3] || 0;
    for (let k = 0; k < 3; k++) o8[o + k] = col ? t[k] * (1 - mix) + col[k] * mix : t[k];
  }
  return out;
}
const eyeLocal = (e, x, y) => { const dx = x - e.c[0], dy = y - e.c[1]; return [(dx * e.ux[0] + dy * e.ux[1]) / e.hw, dx * e.vy[0] + dy * e.vy[1]]; };
const eyeWorld = (e, u, v) => [e.c[0] + u * e.hw * e.ux[0] + v * e.vy[0], e.c[1] + u * e.hw * e.ux[1] + v * e.vy[1]];
const eyeBox = (e, k = 2.2) => [e.c[0] - e.hw * k, e.c[1] - e.hw * k * 1.2, e.c[0] + e.hw * k, e.c[1] + e.hw * k];
function lid(img, e, t) {                 // close the eye by t (1 = shut): pull the lid skin down to a lash line
  const LASH = [45, 30, 30];
  return warp(img, eyeBox(e), (x, y) => {
    const [u, v] = eyeLocal(e, x, y); if (Math.abs(u) > 1.15) return null;
    const s = Math.sqrt(Math.max(0, 1 - u ** 4));          // a full almond, so the corners close too
    const up = -e.up * s, lo = e.lo * s, lidLine = up + (lo * 0.55 - up) * t, band = e.up * 0.9, top = up - band;
    const shut = t >= 0.99, bandLo = e.lo * 0.9 + e.hw * 0.05, bottom = lo + bandLo;   // fully shut: the lower lid comes up too
    if (v < top || v > (shut ? bottom : lidLine + e.hw * 0.06)) return null;
    let sv = v;
    if (v <= lidLine) sv = top + (v - top) * band / Math.max(1, lidLine - top);
    else if (shut) sv = bottom - (bottom - v) * bandLo / Math.max(1, bottom - lidLine);
    const p = eyeWorld(e, u, sv), dl = Math.abs(v - lidLine), w = e.hw * (0.05 + 0.05 * t);
    if (t > 0 && dl < w && Math.abs(u) < 1.05) return [p[0], p[1], LASH, Math.min(0.85, (1 - dl / w) * (0.55 + 0.3 * Math.max(0, u * Math.sign(e.ux[0]))))];
    return p;
  });
}
function brow(img, e, dv) {               // move the brow by dv(along) (negative = up); along: 0 inner end, 1 outer end
  const bi = e.browInner, bo = e.browOuter, bx = [bo[0] - bi[0], bo[1] - bi[1]], bl = Math.hypot(...bx) || 1, R = e.hw * 1.1;
  return warp(img, [Math.min(bi[0], bo[0]) - R, Math.min(bi[1], bo[1]) - R, Math.max(bi[0], bo[0]) + R, Math.max(bi[1], bo[1]) + R * 0.9], (x, y) => {
    const t = Math.max(0, Math.min(1, ((x - bi[0]) * bx[0] + (y - bi[1]) * bx[1]) / (bl * bl)));
    const d = Math.hypot(x - bi[0] - bx[0] * t, y - bi[1] - bx[1] * t) / R; if (d >= 1) return null;
    const m = dv(t) * (1 - d * d) ** 2;
    return [x - e.vy[0] * m, y - e.vy[1] * m];
  });
}
function wideEye(img, e, browsToo) {      // surprised: magnify the eye, lift the brow
  const im = warp(img, eyeBox(e, 1.6), (x, y) => {
    const dx = x - e.c[0], dy = y - e.c[1], r = Math.hypot(dx, dy) / (e.hw * 1.5); if (r >= 1) return null;
    const k = 1 - 0.28 * (1 - r * r);
    return [e.c[0] + dx * k, e.c[1] + dy * k];
  });
  return browsToo ? brow(im, e, () => -e.hw * 0.45) : im;
}
function openMouth(img, m, open, smile = 0, teeth = false) {   // lower lip and jaw drop by open × width; dark mouth inside
  const O = open * m.hw * 2, chinV = (m.chin[0] - m.c[0]) * m.vy[0] + (m.chin[1] - m.c[1]) * m.vy[1], reach = Math.max(chinV * 1.25, O * 2);
  const CAV = [55, 12, 18], TEETH = [235, 228, 215], TONGUE = [170, 60, 70];
  return warp(img, [m.c[0] - m.hw * 1.9, m.c[1] - m.hw * 0.8, m.c[0] + m.hw * 1.9, m.c[1] + reach + O], (x, y) => {
    const dx = x - m.c[0], dy = y - m.c[1], u = (dx * m.ux[0] + dy * m.ux[1]) / m.hw, v = dx * m.vy[0] + dy * m.vy[1];
    if (Math.abs(u) > 1.8 || v < -m.hw * 0.6) return null;
    const gap = O * Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(u)) ** 2)), corner = smile * m.hw * 0.25 * Math.min(1, u * u);
    const fall = Math.max(0, 1 - Math.max(0, v - gap) / (reach + 1)) * Math.max(0, 1 - Math.max(0, Math.abs(u) - 1) / 0.8);
    if (v >= 0 && v < gap && Math.abs(u) < 1) {
      const fy = v / gap;
      return [x, y, teeth && fy < 0.28 ? TEETH : fy > 0.7 && gap > m.hw * 0.35 ? TONGUE : CAV, 0.92];
    }
    const shift = (v >= gap ? gap * fall + O * 0.15 * fall : 0) - corner * Math.max(0, 1 - Math.abs(v) / (m.hw * 0.5));
    return shift ? [x - m.vy[0] * shift, y - m.vy[1] * shift] : null;
  });
}
function exprFrames(neutral, g) {         // the 11 game frames as XS×XS ImageData
  const real = !g.guessed, both = f => g.eyes.reduce((im, e) => f(im, e), neutral);
  return [neutral,
    openMouth(neutral, g.mouth, 0.10, 1), openMouth(neutral, g.mouth, 0.16),
    openMouth(neutral, g.mouth, 0.28, 0, true), openMouth(neutral, g.mouth, 0.55, 0, true),
    neutral,
    both((im, e) => lid(im, e, 0.5)), both((im, e) => lid(im, e, 1)),
    both((im, e) => wideEye(im, e, real)),
    both((im, e) => lid(real ? brow(im, e, t => e.hw * (0.8 * (1 - t) - 0.15 * t)) : im, e, real ? 0.3 : 0.45)),
    neutral];
}
// one game frame (expression or neutral) as a full 64×64 picture: eye frames use the neutral mouth and vice versa
function exprPicture(src, f) {
  const out = new Uint8Array(src.rgba);
  if (src.expr) out.set(src.expr.subarray(f * 8192, f * 8192 + 8192), f >= 5 ? 0 : 8192);
  return out;
}
let exprTimer = 0;
function drawExprStrip() {                // the little Blink / Chant / Shout / Surprised / Angry previews
  clearTimeout(exprTimer);
  const strip = $("face-expr-strip");
  if (!ed.img || !ed.expr) { strip.hidden = true; return; }
  exprTimer = setTimeout(() => {
    if (!ed.img || !ed.expr || !$("face-dlg").open) return;
    const src = renderFace(true), cvs = strip.querySelectorAll("canvas");
    [7, 3, 4, 8, 9].forEach((f, i) => cvs[i].getContext("2d").putImageData(new ImageData(flatten({ rgba: exprPicture(src, f), head: src.head }), 64, 64), 0, 0));
    strip.hidden = false;
  }, 250);
}
function setAutoNote(text) { const n = $("face-auto"); n.textContent = text || ""; n.hidden = !text; }
async function faceFinder(img, newPhoto) {   // find the face points for the photo in the editor; line it up if it's new
  ed.pts = null; ed.ptsImg = null;
  setAutoNote("🔍 Finding your face… (the first time downloads the face finder, about 18 MB)");
  let pts = null;
  try { pts = await findFace(img); }
  catch (e) { if (ed.img === img) setAutoNote("The face finder couldn't load. Line your face up by hand; expressions will follow the guides."); return; }
  if (ed.img !== img) return;             // another photo was chosen meanwhile
  if (!pts) { setAutoNote("No face found. Line it up by hand; expressions will follow the guides."); drawEditor(); return; }
  ed.pts = pts; ed.ptsImg = img;
  if (newPhoto && !ed.touched && autoPlace(pts)) setAutoNote("✅ Lined up automatically. Drag or zoom to adjust.");
  else setAutoNote("✅ Face found: expressions follow your eyes and mouth.");
  drawEditor();
}
const hex = c => "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
function showPreview(src) {
  $("face-preview").getContext("2d").putImageData(new ImageData(flatten(src), 64, 64), 0, 0);
  $("face-preview-wrap").style.background = `rgb(${src.head.map(v => Math.round((v >> 3) * 255 / 31))})`;   // the head, in the game's 5-bit colour
  $("face-headcolor").value = hex(src.head);
}
function drawHeadUI() {
  for (const m of ["auto", "pink", "custom"]) $("face-head-" + m).classList.toggle("on", ed.headMode === m && !ed.picking);
  $("face-head-pick").classList.toggle("on", ed.picking);
  $("face-edit").classList.toggle("picking", ed.picking);
  $("face-pick-hint").hidden = !ed.picking;
}
function drawEditor() {
  const cv = $("face-canvas"), S = cv.clientWidth || 300, dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(S * dpr)) { cv.width = cv.height = Math.round(S * dpr); }
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!ed.img) return;
  paintPhoto(ctx, cv.width);
  $("face-zoom").value = Math.round(100 * Math.log(ed.zoom) / Math.log(8));   // follows pinch / scroll zoom too
  cv.style.filter = `brightness(${ed.bright})`;
  $("face-guides").classList.toggle("soft", ed.soft);
  clearTimeout(drawEditor.t);
  drawEditor.t = setTimeout(() => showPreview(renderFace()), 60);
  drawExprStrip();
}
function pickColor(e) {                   // "Pick from photo": the colour under the finger/cursor becomes the head colour
  const cv = $("face-canvas"), r = cv.getBoundingClientRect(), k = cv.width / r.width;
  const x = Math.round((e.clientX - r.left) * k), y = Math.round((e.clientY - r.top) * k), n = Math.max(2, Math.round(3 * k));
  const d = cv.getContext("2d").getImageData(Math.max(0, x - n), Math.max(0, y - n), 2 * n + 1, 2 * n + 1).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c];
  ed.headColor = sum.map(v => Math.max(0, Math.min(255, Math.round(v / (d.length / 4) * ed.bright))));
  ed.headMode = "custom"; ed.picking = false; drawHeadUI(); drawEditor();
}
function setupFaceEditor() {
  const box = $("face-edit");
  $("face-file").onchange = e => { if (e.target.files[0]) faceEditorLoad(e.target.files[0]).then(drawLibrary).catch(() => {}); };
  // zoom slider is logarithmic: 0 -> 1x (the photo just covers the square), 100 -> 8x
  const setZoom = z => { ed.zoom = Math.max(1, Math.min(8, z)); };
  $("face-zoom").oninput = e => { ed.zoom = Math.pow(8, e.target.value / 100); ed.touched = true; drawEditor(); };
  $("face-rot").oninput = e => { ed.rot = +e.target.value; ed.touched = true; drawEditor(); };
  $("face-expr").onchange = e => { ed.expr = e.target.checked; drawEditor(); };
  $("face-bright").oninput = e => { ed.bright = e.target.value / 100; drawEditor(); };
  $("face-soft").onchange = e => { ed.soft = e.target.checked; drawEditor(); };
  $("face-head-auto").onclick = () => { ed.headMode = "auto"; ed.picking = false; drawHeadUI(); drawEditor(); };
  $("face-head-pink").onclick = () => { ed.headMode = "pink"; ed.picking = false; drawHeadUI(); drawEditor(); };
  $("face-head-pick").onclick = () => { if (!ed.img) return; ed.picking = !ed.picking; drawHeadUI(); };
  $("face-head-custom").onclick = () => $("face-headcolor").click();
  $("face-headcolor").oninput = e => { const v = e.target.value; ed.headColor = [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)); ed.headMode = "custom"; ed.picking = false; drawHeadUI(); drawEditor(); };
  box.addEventListener("pointerdown", e => {
    if (!ed.img) return;
    if (ed.picking) { pickColor(e); return; }
    ed.touched = true;
    try { box.setPointerCapture(e.pointerId); } catch (err) {}
    ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); ed.pinch = null;
  });
  box.addEventListener("pointermove", e => {
    if (!ed.ptrs.has(e.pointerId)) return;
    const W = box.clientWidth, prev = ed.ptrs.get(e.pointerId);
    ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ed.ptrs.size === 1) { ed.cx += (e.clientX - prev.x) / W; ed.cy += (e.clientY - prev.y) / W; drawEditor(); return; }
    const [a, b] = [...ed.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (ed.pinch) {                         // pinch: zoom around the middle of the two fingers
      const k = d / ed.pinch.d, mx = ((a.x + b.x) / 2 - box.getBoundingClientRect().left) / W, my = ((a.y + b.y) / 2 - box.getBoundingClientRect().top) / W;
      const z0 = ed.zoom; setZoom(z0 * k); const kk = ed.zoom / z0;
      ed.cx = mx + (ed.cx - mx) * kk; ed.cy = my + (ed.cy - my) * kk; drawEditor();
    }
    ed.pinch = { d };
  });
  const up = e => { ed.ptrs.delete(e.pointerId); ed.pinch = null; };
  box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
  box.addEventListener("wheel", e => {
    if (!ed.img) return; e.preventDefault(); ed.touched = true;
    const r = box.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.width;
    const z0 = ed.zoom; setZoom(z0 * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); const k = ed.zoom / z0;
    ed.cx = mx + (ed.cx - mx) * k; ed.cy = my + (ed.cy - my) * k; drawEditor();
  }, { passive: false });
  $("face-use").onclick = async () => {
    if (!ed.img) return;
    $("face-use").disabled = true;
    if (ed.finding && ed.expr) {          // let the face finder finish (it's usually done already), so expressions fit
      const t = $("face-use").textContent; $("face-use").textContent = "Finding your face…";
      await Promise.race([ed.finding, sleep(15000)]); $("face-use").textContent = t;
    }
    let photo = null;
    try { photo = await photoSave(); } catch (e) { log("photo not saved: " + e); }   // the face still works if saving fails
    setFace(ed.slot, renderFace(true), { photo, place: placement() });
    $("face-dlg").close();
  };
  $("face-forget").onclick = () => { setFace(ed.slot, null); $("face-dlg").close(); };
  $("face-cancel").onclick = () => $("face-dlg").close();
  $("face-lib-clear").onclick = async () => {
    if (!confirm("Delete all your saved photos from this device? Faces that are on a Mr. Mime right now stay on.")) return;
    for (const p of await photoList()) await photoDelete(p.id);
    ed.photoId = null; for (const s in faceMeta) if (faceMeta[s]) faceMeta[s].photo = null;
    drawLibrary();
  };
  window.addEventListener("resize", () => { if ($("face-dlg").open) drawEditor(); });
}
function setupFaces() {                   // called once the play screen shows (host and guest)
  loadSavedFaces();
  setupFaceEditor();
  if (joinId) { $("face-row-g").hidden = false; $("face-btn-g").onclick = () => openFaceEditor("mine"); }
  else {
    $("face-row1").hidden = false;
    $("face-btn1").onclick = () => openFaceEditor("mine");
    $("face-btn2").onclick = () => openFaceEditor("p2local");
    refreshFaces();
  }
  drawThumbs();
}
let guestLink = null;
function sendFaceToHost() {
  const f = faceSrc.mine;
  if (guestLink && guestLink.open) guestLink.send({ type: "face", data: f ? b64(f.rgba) : null, head: f ? f.head : null, expr: f && f.expr ? b64(f.expr) : null });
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
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || $("face-dlg").open || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "checkbox" && e.target.type !== "range") return;
    if (e.key === "t" || e.key === "T") { theatre(); e.preventDefault(); }
    else if (e.key === "f" || e.key === "F") { full(); e.preventDefault(); }
    else if (e.key === "Escape" && play.classList.contains("theatre") && !document.fullscreenElement) theatre();
  });
  sync();
  updateKeys();
}
function updateKeys() {
  const both = $("both") && $("both").checked && !joinId;
  $("keys").innerHTML = "Keys: " + (both ? "<b>Space</b> or <b>1</b> Metronome · <b>R</b> Rematch · " : "") + "<b>T</b> theatre · <b>F</b> full screen";
}

// "Control both players": the host gets a P2 button + keyboard shortcuts (handy when streaming the tab)
function setupBothPlayers() {
  const both = $("both");
  $("both-row").hidden = false;
  both.checked = localStorage.getItem("mimeDittosBoth") === "1";
  const apply = () => {
    $("me").textContent = both.checked ? "" : "You are Player 1 (top / blue).";
    $("face-row2").hidden = !both.checked;
    localStorage.setItem("mimeDittosBoth", both.checked ? "1" : "0");
    updateKeys();
  };
  both.onchange = apply;
  apply();
  document.addEventListener("keydown", e => {
    if (!both.checked || $("face-dlg").open || e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "checkbox" && e.target.type !== "range") return;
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
  if (hs && hs.ko) return;                              // match over: these inputs would only click through menus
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
      guestHere = true; faceSrc.guest = null; refreshFaces();      // Player 2's face comes from the guest now
      setStatus($("conn"), "Player 2 joined! 🎉", "ok");
      sendHistory();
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
      else if (msg.type === "face") setGuestFace(msg.data, msg.head, msg.expr);
    });
    conn.on("close", () => { if (guestConn === conn) { guestConn = null; guestHere = false; faceSrc.guest = null; refreshFaces(); setStatus($("conn"), "Player 2 left. Send the link again to play.", "warn"); if (mediaCall) mediaCall.close(); } });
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
    $("p1-box").hidden = true;
    $("p2-box").insertBefore(Object.assign(document.createElement("div"), { className: "small", textContent: "That's you (bottom / green)." }), $("face-row-g"));
    setupFaces();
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
      guestLink = conn;
      conn.on("open", () => { setStatus($("conn"), "Connected! Waiting for video…", "ok"); sendFaceToHost(); });
      conn.on("data", msg => {
        if (msg && msg.type === "event") setStatus($("conn"), msg.text, "ok");
        if (msg && msg.type === "history" && msg.view) renderHistory(msg.view);
        if (msg && msg.type === "over") showGameOver(msg.winner);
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
    $("again").onclick = () => $("rematch").onclick();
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
        else if (c === "romurl") { const r = new Uint8Array(await (await fetch("/rom.z64")).arrayBuffer()); romBytes = toZ64(r); moveNames = readMoveNames(romBytes); romKey = `${await sha256(romBytes)}|${EJS_VERSION}|${SETUP_VERSION}`; setStatus($("rom-status"), "dev ROM loaded", "ok"); $("start").disabled = false; log("dev rom loaded"); }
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
        else if (c === "js") { let r = await (0, eval)(line.trim().slice(3)); try { r = JSON.stringify(r); } catch (e) {} log("js " + String(r).slice(0, 3000)); }
        else if (c === "dumpram") {   // RDRAM in normal (big-endian) address order -> dev/<name>.ram
          const st = new Uint8Array(gm().getState()); const n = 8 * 1024 * 1024; const out = new Uint8Array(n);
          for (let i = 0; i < n; i++) out[i] = st[460 + (i ^ 3)];
          await fetch("/blob?n=" + (a[0] || "ram") + ".ram", { method: "POST", body: out }); log(`dumpram ${a[0]} at frame ${frame()}`);
        }
        else if (c === "face" || c === "faceopen") {   // face <slot mine|p2local> <test picture> [cx cy zoom rot bright]
          await openFaceEditor(a[0]);
          if (a[1] !== "-") await faceEditorLoad(await (await fetch("/devimg/" + a[1])).blob());   // "-" = keep the photo the editor reopened with
          if (ed.finding) await ed.finding;
          log(`face finder: ${ed.pts ? "found" : "no face"}, placement ${JSON.stringify(placement(), (k, v) => typeof v === "number" ? +v.toFixed(3) : v)}`);
          if (a[2] === "noexpr") { ed.expr = false; $("face-expr").checked = false; drawEditor(); }
          else if (a[2]) { ed.cx = +a[2]; ed.cy = +a[3]; ed.zoom = +a[4]; ed.rot = +(a[5] || 0); ed.bright = +(a[6] || 1); drawEditor(); }
          if (c === "face") { await sleep(100); $("face-use").click(); await sleep(300); }
          log(`${c} ${a.join(" ")} done`);
        }
        else if (c === "faceinfo") log("faceinfo " + JSON.stringify({ tabs: faceTabs && { 1: (faceTabs[1].at * 4).toString(16), 2: (faceTabs[2].at * 4).toString(16), h1: (faceTabs[1].head * 4).toString(16), h2: (faceTabs[2].head * 4).toString(16) }, look: faceLook, shown: [!!faceShown[1], !!faceShown[2]], heads: [faceSrc.mine && faceSrc.mine.head, faceOf(2) && faceOf(2).head], orig: !!faceOrig, headOrig: !!headOrig, guestHere, guest: !!faceSrc.guest }));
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
  if (PREVIEW.includes("guest")) { document.body.classList.add("guest"); $("metronome").classList.add("p2"); $("metronome2").replaceWith($("metronome")); $("p2-box").hidden = false; $("p1-box").hidden = true; }
  else { $("invite").hidden = false; $("invite-link").value = "https://hobbesosrs.github.io/mime-dittos/#join=abc123"; $("both-row").hidden = false;
         $("ingame-vol").hidden = false; if (PREVIEW.includes("both")) $("both").checked = true; }
  $("mixer").open = PREVIEW.includes("mixer"); setupViews(); setStatus($("conn"), "Waiting for Player 2…");
  if (PREVIEW.includes("theatre")) $("play").classList.add("theatre");
  if (PREVIEW.includes("face")) {                  // face editor preview: ?dev&preview=face&img=<test picture>&pos=cx,cy,zoom,rot
    setupFaces(); const q = new URLSearchParams(location.search);
    openFaceEditor("mine");
    if (q.has("tips")) $("face-tips").open = true;
    if (q.get("img")) {                            // an <img> in the page holds the load event (headless --screenshot waits for it)
      const img = document.body.appendChild(Object.assign(new Image(), { hidden: true, src: "/devimg/" + q.get("img") }));
      img.onload = () => {
        ed.img = img; $("face-empty").hidden = true; $("face-use").disabled = false;
        const p = (q.get("pos") || "").split(",").map(Number); if (p.length >= 3) { [ed.cx, ed.cy, ed.zoom] = p; ed.rot = p[3] || 0; }
        drawEditor(); drawHeadUI(); showPreview(renderFace());
        ed.finding = faceFinder(img, p.length < 3);
      };
      if (q.get("hold")) document.body.appendChild(Object.assign(new Image(), { hidden: true, src: "/hold?ms=" + q.get("hold") }));
    }
  }
  if (PREVIEW.includes("history")) renderHistory({ on: true, matches: [
    { n: 1, winner: 2, turns: [{ n: 1, moves: [{ p: 1, names: ["TWINEEDLE"] }] }, { n: 2, moves: [{ p: 2, names: ["SOLARBEAM"] }, { p: 1, names: ["ACID ARMOR"] }] }] },
    { n: 2, winner: null, turns: [{ n: 1, moves: [{ p: 1, names: ["PSYBEAM"] }] },
      { n: 2, moves: [{ p: 2, names: ["BONE CLUB"] }, { p: 1, names: ["THUNDERBOLT"] }] },
      { n: 3, moves: [{ p: 2, names: ["MIRROR MOVE", "THUNDERBOLT"] }, { p: 1, names: ["HI JUMP KICK"] }] },
      { n: 4, moves: [{ p: 1, names: ["SELFDESTRUCT"] }] }] }] });
} else if (joinId) guestInit(); else hostInit();
