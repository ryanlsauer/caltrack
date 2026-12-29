// CalTrack widget for Scriptable
// Shows today's track (calories in lane 1, protein in lane 2) on your Home Screen or Lock Screen.
// Setup: run this script once inside Scriptable to sign in, then add a Scriptable widget and pick "CalTrack Widget".

const CONFIG = {
  apiKey: "AIzaSyDx-nYmzqeQ0WL7gAsXX0PT31B4myG6TTI",
  projectId: "caltrack-2026e",
  siteURL: "https://ryanlsauer.github.io/caltrack/",
  refreshMinutes: 15
};

const COLORS = {
  bg: new Color("#1A1838"),
  text: new Color("#FFFFFF"),
  text2: new Color("#FFFFFF", 0.62),
  cal: new Color("#FF7A33"),
  calDim: new Color("#FF7A33", 0.16),
  calLap: new Color("#FFAA70"),
  pro: new Color("#3FD0EA"),
  water: new Color("#93A6FF"),
  waterDim: new Color("#93A6FF", 0.14),
  waterLap: new Color("#C9D3FF"),
  proDim: new Color("#3FD0EA", 0.14),
  proLap: new Color("#9DEBF8"),
  line: new Color("#FFFFFF", 0.5),
  bar: new Color("#FFFFFF", 0.1)
};
const KEY = { refresh: "caltrack.refreshToken", email: "caltrack.email" };
const DEFAULTS = { goalCal: 2200, goalPro: 150, calMode: "atleast", tol: 10 };

// ---------- small helpers ----------
const pad = n => String(n).padStart(2, "0");
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = v => { const n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : 0; };
const fmt = n => Math.round(num(n)).toLocaleString("en-US");
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const fmtL = ml => { ml = Math.round(num(ml)); return ml >= 1000 ? `${Math.round(ml / 100) / 10} L` : `${ml} mL`; };
const timeText = d => { const h = d.getHours(), m = pad(d.getMinutes()); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };

// ---------- Firebase ----------
function req(url, method = "GET") {
  const r = new Request(url);
  r.method = method;
  r.headers = { "Referer": CONFIG.siteURL, "Content-Type": "application/json" };
  r.timeoutInterval = 15;
  return r;
}
async function signInWithPassword(email, password) {
  const r = req(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${CONFIG.apiKey}`, "POST");
  r.body = JSON.stringify({ email, password, returnSecureToken: true });
  const j = await r.loadJSON();
  if (!j.idToken) throw new Error((j.error && j.error.message) || "Sign-in failed");
  Keychain.set(KEY.refresh, j.refreshToken);
  Keychain.set(KEY.email, email);
  return { token: j.idToken, uid: j.localId };
}
async function freshToken() {
  if (!Keychain.contains(KEY.refresh)) return null;
  const r = req(`https://securetoken.googleapis.com/v1/token?key=${CONFIG.apiKey}`, "POST");
  r.headers = { "Referer": CONFIG.siteURL, "Content-Type": "application/x-www-form-urlencoded" };
  r.body = `grant_type=refresh_token&refresh_token=${encodeURIComponent(Keychain.get(KEY.refresh))}`;
  const j = await r.loadJSON();
  if (!j.id_token) { const e = new Error((j.error && j.error.message) || "Session expired"); e.auth = true; throw e; }
  if (j.refresh_token) Keychain.set(KEY.refresh, j.refresh_token);
  return { token: j.id_token, uid: j.user_id };
}
function decode(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("mapValue" in v) return decodeFields(v.mapValue.fields || {});
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decode);
  if ("timestampValue" in v) return v.timestampValue;
  return null;
}
function decodeFields(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = decode(f[k]); return o; }
async function getDoc(auth, path) {
  const r = req(`https://firestore.googleapis.com/v1/projects/${CONFIG.projectId}/databases/(default)/documents/${path}`);
  r.headers = { "Authorization": `Bearer ${auth.token}`, "Referer": CONFIG.siteURL };
  const j = await r.loadJSON();
  if (j && j.fields) return decodeFields(j.fields);
  if (j && j.error && j.error.code === 404) return null;
  if (j && j.error) { const e = new Error(j.error.message || "Couldn’t read your data"); if (j.error.code === 401 || j.error.code === 403) e.auth = true; throw e; }
  return null;
}

// ---------- the same goal logic as the app ----------
function goalsAt(s, date) {
  const hist = Array.isArray(s.goalHist) ? s.goalHist : [];
  let g = null;
  for (const x of hist) if (x && x.from <= date && (!g || x.from >= g.from)) g = x;
  const base = { goalCal: num(s.goalCal) || DEFAULTS.goalCal, goalPro: num(s.goalPro ?? DEFAULTS.goalPro), calMode: s.calMode || DEFAULTS.calMode, tol: num(s.tol) || DEFAULTS.tol };
  return g ? { goalCal: num(g.goalCal), goalPro: num(g.goalPro), calMode: g.calMode || base.calMode, tol: g.tol ?? base.tol } : base;
}
function goalsFor(s, day, date) {
  const base = goalsAt(s, date);
  if (day.gCal != null) return { ...base, goalCal: num(day.gCal), goalPro: num(day.gPro ?? base.goalPro) };
  const tr = { on: false, cal: base.goalCal + 300, pro: base.goalPro, days: [1, 3, 5], ...(s.train || {}) };
  const dow = new Date().getDay();
  const training = typeof day.training === "boolean" ? day.training : (tr.days || []).includes(dow);
  if (tr.on && training) return { ...base, goalCal: num(tr.cal) || base.goalCal, goalPro: num(tr.pro) || base.goalPro, training: true };
  if (tr.on && tr.restOn) return { ...base, goalCal: num(tr.restCal) || base.goalCal, goalPro: num(tr.restPro) || base.goalPro, rest: true };
  return base;
}
async function loadToday() {
  const auth = await freshToken();
  if (!auth) { const e = new Error("Not signed in"); e.auth = true; throw e; }
  const date = dkey(new Date());
  const [settings, day] = await Promise.all([getDoc(auth, `users/${auth.uid}`), getDoc(auth, `users/${auth.uid}/days/${date}`)]);
  const s = settings || {}, d = day || {};
  const entries = Object.values(d.entries || {}).filter(Boolean);
  const plan = Array.isArray(d.plan) ? d.plan : [];
  const g = goalsFor(s, d, date);
  const data = {
    date, at: Date.now(),
    cal: Math.round(entries.reduce((a, e) => a + num(e.cal), 0)),
    pro: Math.round(entries.reduce((a, e) => a + num(e.pro), 0) * 10) / 10,
    planCal: plan.reduce((a, x) => a + num(x.cal), 0),
    planPro: plan.reduce((a, x) => a + num(x.pro), 0),
    water: Object.values(d.water || {}).reduce((a, x) => a + num(x && x.ml), 0),
    waterGoal: num(s.waterGoal) || 3000, waterOn: s.waterOn !== false,
    n: entries.length, ...g
  };
  saveCache(data);
  return data;
}

// ---------- offline cache ----------
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "caltrack-widget.json");
function saveCache(d) { try { fm.writeString(cachePath, JSON.stringify(d)); } catch (e) {} }
function readCache() { try { if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath)); } catch (e) {} return null; }

// ---------- drawing the track ----------
function stadiumPoints(x, y, w, h, n = 360) {
  const r = h / 2, cx = x + w / 2, L1 = w / 2 - r, La = Math.PI * r, L2 = w - 2 * r, total = 2 * L1 + 2 * La + L2, pts = [];
  for (let i = 0; i <= n; i++) {
    const s = total * i / n; let px, py;
    if (s <= L1) { px = cx + s; py = y; }
    else if (s <= L1 + La) { const a = (s - L1) / r; px = x + w - r + r * Math.sin(a); py = y + r - r * Math.cos(a); }
    else if (s <= L1 + La + L2) { px = x + w - r - (s - L1 - La); py = y + h; }
    else if (s <= L1 + 2 * La + L2) { const a = (s - L1 - La - L2) / r; px = x + r - r * Math.sin(a); py = y + r + r * Math.cos(a); }
    else { px = x + r + (s - L1 - 2 * La - L2); py = y; }
    pts.push(new Point(px, py));
  }
  return pts;
}
function strokeLine(ctx, pts, color, width) {
  if (pts.length < 2) return;
  const p = new Path(); p.addLines(pts);
  ctx.addPath(p); ctx.setStrokeColor(color); ctx.setLineWidth(width); ctx.strokePath();
}
function part(pts, from, to) {
  const n = pts.length - 1, a = Math.round(clamp(from, 0, 1) * n), b = Math.round(clamp(to, 0, 1) * n);
  return b - a >= 1 ? pts.slice(a, b + 1) : [];
}
function drawTrack(W, data, opts = {}) {
  const three = !!data.waterOn, H = Math.round(W * (three ? 0.7 : 0.656));
  const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const sw = W * (three ? 0.054 : 0.068), gap = W * (three ? 0.014 : 0.019), i1 = sw / 2, i2 = i1 + sw + gap, i3 = i2 + sw + gap;
  const outer = stadiumPoints(i1, i1, W - 2 * i1, H - 2 * i1), inner = stadiumPoints(i2, i2, W - 2 * i2, H - 2 * i2);
  const third = three ? stadiumPoints(i3, i3, W - 2 * i3, H - 2 * i3) : null, wf = three && data.waterGoal ? data.water / data.waterGoal : 0;
  const cf = data.goalCal ? data.cal / data.goalCal : 0, pf = data.goalPro ? data.pro / data.goalPro : 0;
  const gcf = data.goalCal ? (data.cal + data.planCal) / data.goalCal : 0, gpf = data.goalPro ? (data.pro + data.planPro) / data.goalPro : 0;
  strokeLine(ctx, outer, COLORS.calDim, sw);
  strokeLine(ctx, inner, COLORS.proDim, sw);
  if (three) { strokeLine(ctx, third, COLORS.waterDim, sw); strokeLine(ctx, part(third, 0, wf), COLORS.water, sw); if (wf > 1) strokeLine(ctx, part(third, 0, wf - 1), COLORS.waterLap, sw); }
  if (data.planCal > 0 && cf < 1) strokeLine(ctx, part(outer, cf, gcf), new Color("#FF7A33", 0.42), sw);
  if (data.planPro > 0 && pf < 1) strokeLine(ctx, part(inner, pf, gpf), new Color("#3FD0EA", 0.42), sw);
  strokeLine(ctx, part(outer, 0, cf), COLORS.cal, sw);
  strokeLine(ctx, part(inner, 0, pf), COLORS.pro, sw);
  if (cf > 1) strokeLine(ctx, part(outer, 0, cf - 1), COLORS.calLap, sw);
  if (pf > 1) strokeLine(ctx, part(inner, 0, pf - 1), COLORS.proLap, sw);
  const last = three ? i3 : i2, edgeO = 0.5, edgeI = last + sw / 2 + 0.5, lw = Math.max(0.8, W / 320);
  strokeLine(ctx, stadiumPoints(edgeO, edgeO, W - 2 * edgeO, H - 2 * edgeO), COLORS.line, lw);
  [i1, i2].concat(three ? [] : []).slice(0, three ? 2 : 1).forEach(i => { const mid = i + sw / 2 + gap / 2; strokeLine(ctx, stadiumPoints(mid, mid, W - 2 * mid, H - 2 * mid), COLORS.line, lw); });
  strokeLine(ctx, stadiumPoints(edgeI, edgeI, W - 2 * edgeI, H - 2 * edgeI), COLORS.line, lw);
  ctx.setFillColor(COLORS.text); ctx.fillRect(new Rect(W / 2 - lw, 0, lw * 2.2, edgeI));
  const nf = Font.boldSystemFont(Math.max(6, sw * 0.5));
  ctx.setFont(nf); ctx.setTextColor(new Color("#FFFFFF", 0.8)); ctx.setTextAlignedCenter();
  ctx.drawTextInRect("1", new Rect(W / 2 - sw * 1.05, i1 - sw * 0.34, sw * 0.8, sw * 0.8));
  ctx.drawTextInRect("2", new Rect(W / 2 - sw * 1.05, i2 - sw * 0.34, sw * 0.8, sw * 0.8));
  if (three) ctx.drawTextInRect("3", new Rect(W / 2 - sw * 1.05, i3 - sw * 0.34, sw * 0.8, sw * 0.8));
  if (opts.center) {
    const left = data.goalCal - data.cal, over = data.calMode === "atleast" ? left < 0 : left < 0;
    const big = (data.calMode === "atleast" && left < 0 ? "+" : "") + fmt(Math.abs(left));
    const label = data.calMode === "atleast" ? (left > 0 ? "cal to go" : "past goal") : (over ? "cal over" : "cal left");
    const innerH = H - 2 * edgeI;
    ctx.setTextColor(COLORS.text); ctx.setFont(Font.heavySystemFont(innerH * 0.34));
    ctx.drawTextInRect(big, new Rect(edgeI, edgeI + innerH * 0.12, W - 2 * edgeI, innerH * 0.46));
    ctx.setTextColor(COLORS.text2); ctx.setFont(Font.semiboldSystemFont(innerH * 0.15));
    ctx.drawTextInRect(label, new Rect(edgeI, edgeI + innerH * 0.56, W - 2 * edgeI, innerH * 0.24));
  }
  return ctx.getImage();
}

// ---------- widget layouts ----------
function addBar(stack, frac, color, width) {
  const ctx = new DrawContext(); ctx.size = new Size(width, 6); ctx.opaque = false; ctx.respectScreenScale = true;
  const bg = new Path(); bg.addRoundedRect(new Rect(0, 0, width, 6), 3, 3); ctx.addPath(bg); ctx.setFillColor(COLORS.bar); ctx.fillPath();
  const w = Math.max(0, Math.min(1, frac)) * width;
  if (w > 0.5) { const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(6, w), 6), 3, 3); ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath(); }
  const img = stack.addImage(ctx.getImage()); img.imageSize = new Size(width, 6);
}
function statBlock(stack, label, value, goal, unit, color, frac, barW) {
  const s = stack.addStack(); s.layoutVertically(); s.spacing = 3;
  const top = s.addStack(); top.centerAlignContent();
  const dot = top.addText("● "); dot.font = Font.systemFont(9); dot.textColor = color;
  const l = top.addText(label); l.font = Font.semiboldSystemFont(11); l.textColor = COLORS.text2;
  const v = s.addStack(); v.bottomAlignContent();
  const t1 = v.addText(typeof value === "string" ? value : fmt(value)); t1.font = Font.heavySystemFont(19); t1.textColor = COLORS.text;
  const t2 = v.addText(` / ${typeof goal === "string" ? goal : fmt(goal)}${unit}`); t2.font = Font.semiboldSystemFont(11); t2.textColor = COLORS.text2;
  addBar(s, frac, color, barW);
}
function baseWidget() {
  const w = new ListWidget();
  w.backgroundColor = COLORS.bg;
  w.url = CONFIG.siteURL;
  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000);
  return w;
}
function footer(w, data, stale) {
  const f = w.addText(stale ? `Offline · ${timeText(new Date(data.at))}` : `Updated ${timeText(new Date(data.at))}`);
  f.font = Font.mediumSystemFont(9); f.textColor = new Color("#FFFFFF", 0.4);
}
function smallWidget(data, stale) {
  const w = baseWidget(); w.setPadding(12, 12, 10, 12);
  const img = w.addImage(drawTrack(260, data, { center: true })); img.centerAlignImage();
  w.addSpacer(6);
  const row = w.addStack(); row.centerAlignContent();
  const pl = data.goalPro - data.pro;
  const t = row.addText(pl > 0 ? `${fmt(pl)} g protein to go` : "Protein goal hit");
  t.font = Font.boldSystemFont(11); t.textColor = COLORS.pro; t.lineLimit = 1; t.minimumScaleFactor = 0.7;
  if (data.waterOn) { const wl = data.waterGoal - data.water; const wt = w.addText(wl > 0 ? `${fmtL(wl)} water to go` : "Water goal hit"); wt.font = Font.boldSystemFont(10); wt.textColor = COLORS.water; wt.lineLimit = 1; wt.minimumScaleFactor = 0.7; }
  w.addSpacer(2); footer(w, data, stale);
  return w;
}
function mediumWidget(data, stale) {
  const w = baseWidget(); w.setPadding(12, 14, 12, 14);
  const row = w.addStack(); row.centerAlignContent(); row.spacing = 14;
  const img = row.addImage(drawTrack(300, data, { center: true })); img.imageSize = new Size(150, 98);
  const col = row.addStack(); col.layoutVertically(); col.spacing = 8;
  statBlock(col, "Calories", data.cal, data.goalCal, "", COLORS.cal, data.goalCal ? data.cal / data.goalCal : 0, 130);
  statBlock(col, "Protein", data.pro, data.goalPro, " g", COLORS.pro, data.goalPro ? data.pro / data.goalPro : 0, 130);
  if (data.waterOn) { const wt = col.addText(`💧 ${fmtL(data.water)} / ${fmtL(data.waterGoal)}`); wt.font = Font.boldSystemFont(11); wt.textColor = COLORS.water; }
  col.addSpacer(); footer(col, data, stale);
  return w;
}
function largeWidget(data, stale) {
  const w = baseWidget(); w.setPadding(16, 16, 14, 16);
  const head = w.addStack(); head.centerAlignContent();
  const h = head.addText(data.training ? "Today · Training day" : "Today"); h.font = Font.heavySystemFont(18); h.textColor = COLORS.text;
  head.addSpacer();
  const n = head.addText(`${data.n} item${data.n === 1 ? "" : "s"}`); n.font = Font.semiboldSystemFont(12); n.textColor = COLORS.text2;
  w.addSpacer(10);
  const img = w.addImage(drawTrack(600, data, { center: true })); img.centerAlignImage(); img.imageSize = new Size(290, 190);
  w.addSpacer(12);
  const row = w.addStack(); row.spacing = 16;
  statBlock(row, "Calories", data.cal, data.goalCal, "", COLORS.cal, data.goalCal ? data.cal / data.goalCal : 0, 130);
  statBlock(row, "Protein", data.pro, data.goalPro, " g", COLORS.pro, data.goalPro ? data.pro / data.goalPro : 0, 130);
  if (data.waterOn) { w.addSpacer(10); const wr = w.addStack(); statBlock(wr, "Water", String(Math.round(data.water / 100) / 10), String(Math.round(data.waterGoal / 100) / 10), " L", COLORS.water, data.waterGoal ? data.water / data.waterGoal : 0, 276); }
  if (data.planCal > 0) {
    w.addSpacer(8);
    const p = w.addText(`With your plan: ${fmt(data.cal + data.planCal)} cal · ${fmt(data.pro + data.planPro)} g`);
    p.font = Font.semiboldSystemFont(11); p.textColor = COLORS.text2;
  }
  w.addSpacer(); footer(w, data, stale);
  return w;
}
function lockWidget(data, family) {
  const w = new ListWidget(); w.url = CONFIG.siteURL;
  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000);
  const left = data.goalCal - data.cal, pl = data.goalPro - data.pro;
  const calText = data.calMode === "atleast" ? (left > 0 ? `${fmt(left)} cal to go` : "Calories done") : (left >= 0 ? `${fmt(left)} cal left` : `${fmt(-left)} cal over`);
  if (family === "accessoryInline") { w.addText(`${calText} · ${pl > 0 ? fmt(pl) + " g protein" : "protein done"}`); return w; }
  if (family === "accessoryCircular") {
    const t = w.addText(`${Math.round(clamp(data.goalCal ? data.cal / data.goalCal : 0, 0, 9.99) * 100)}%`); t.font = Font.heavySystemFont(16); t.centerAlignText();
    const s = w.addText("cal"); s.font = Font.mediumSystemFont(10); s.centerAlignText();
    return w;
  }
  const a = w.addText("CalTrack"); a.font = Font.heavySystemFont(12);
  const b = w.addText(calText); b.font = Font.semiboldSystemFont(13);
  const c = w.addText(pl > 0 ? `${fmt(pl)} g protein to go` : "Protein goal hit"); c.font = Font.mediumSystemFont(12);
  if (data.waterOn) { const wl = data.waterGoal - data.water; const x = w.addText(wl > 0 ? `${fmtL(wl)} water to go` : "Water goal hit"); x.font = Font.mediumSystemFont(12); }
  return w;
}
function messageWidget(title, body) {
  const w = baseWidget(); w.setPadding(14, 14, 14, 14);
  const t = w.addText(title); t.font = Font.heavySystemFont(14); t.textColor = COLORS.text;
  w.addSpacer(4);
  const b = w.addText(body); b.font = Font.mediumSystemFont(11); b.textColor = COLORS.text2;
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  return w;
}
function buildWidget(data, family, stale) {
  if (family && family.startsWith("accessory")) return lockWidget(data, family);
  if (family === "large" || family === "extraLarge") return largeWidget(data, stale);
  if (family === "medium") return mediumWidget(data, stale);
  return smallWidget(data, stale);
}

// ---------- running inside the Scriptable app: sign in, preview, sign out ----------
async function promptSignIn() {
  const a = new Alert();
  a.title = "Sign in to CalTrack";
  a.message = "Use the same email and password as the CalTrack app. Your password isn’t stored; only a sign-in token is saved in your iPhone’s keychain.";
  a.addTextField("Email", Keychain.contains(KEY.email) ? Keychain.get(KEY.email) : "");
  a.addSecureTextField("Password", "");
  a.addAction("Sign in"); a.addCancelAction("Cancel");
  if (await a.presentAlert() === -1) return false;
  try { await signInWithPassword(a.textFieldValue(0).trim(), a.textFieldValue(1)); return true; }
  catch (e) {
    const b = new Alert(); b.title = "Couldn’t sign in";
    const m = String(e.message || "");
    b.message = /INVALID|PASSWORD|EMAIL|CREDENTIAL/i.test(m) ? "That email and password don’t match your CalTrack account." : /referer|blocked|API_KEY/i.test(m) ? "Firebase blocked the request. See the setup guide’s note about the API key’s website restriction." : m;
    b.addAction("OK"); await b.presentAlert(); return false;
  }
}
async function runInApp() {
  if (!Keychain.contains(KEY.refresh)) { const ok = await promptSignIn(); if (!ok) return; }
  const a = new Alert();
  a.title = "CalTrack widget";
  a.message = `Signed in${Keychain.contains(KEY.email) ? " as " + Keychain.get(KEY.email) : ""}. Long-press your Home Screen to add a Scriptable widget, then choose this script.`;
  a.addAction("Preview small"); a.addAction("Preview medium"); a.addAction("Preview large");
  a.addDestructiveAction("Sign out"); a.addCancelAction("Done");
  const i = await a.presentSheet();
  if (i === 3) { Keychain.remove(KEY.refresh); try { fm.remove(cachePath); } catch (e) {} const d = new Alert(); d.title = "Signed out"; d.addAction("OK"); await d.presentAlert(); return; }
  if (i < 0 || i > 2) return;
  let data, stale = false;
  try { data = await loadToday(); } catch (e) { data = readCache(); stale = true; if (!data) { const m = new Alert(); m.title = "Couldn’t load today"; m.message = String(e.message || e); m.addAction("OK"); await m.presentAlert(); return; } }
  const fam = ["small", "medium", "large"][i];
  const w = buildWidget(data, fam, stale);
  if (fam === "small") await w.presentSmall(); else if (fam === "medium") await w.presentMedium(); else await w.presentLarge();
}

// ---------- main ----------
async function main() {
  if (config.runsInApp) { await runInApp(); Script.complete(); return; }
  const family = config.widgetFamily || "small";
  let w;
  try { w = buildWidget(await loadToday(), family, false); }
  catch (e) {
    const cached = readCache();
    if (e.auth) w = messageWidget("Sign in to CalTrack", "Tap here to open Scriptable and sign in.");
    else if (cached && cached.date === dkey(new Date())) w = buildWidget(cached, family, true);
    else w = messageWidget("CalTrack", "Couldn’t reach your data. It will try again soon.");
  }
  Script.setWidget(w);
  Script.complete();
}
await main();
