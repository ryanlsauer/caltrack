// CalTrack month widget for Scriptable
// Shows this month like CalTrack's History calendar: green days with a check are days you hit both goals.
// It shares sign-in with the "CalTrack Widget" script. Run either one once in Scriptable to sign in.

const CONFIG = {
  apiKey: "AIzaSyDx-nYmzqeQ0WL7gAsXX0PT31B4myG6TTI", // Firebase web key (public by design; your Firestore rules protect your data)
  projectId: "caltrack-2026e",
  siteURL: "https://ryanlsauer.github.io/caltrack/",
  refreshMinutes: 30
};

const C = {
  bg: new Color("#1A1838"),
  text: new Color("#FFFFFF"),
  text2: new Color("#FFFFFF", 0.6),
  text3: new Color("#FFFFFF", 0.3),
  hit: new Color("#3DDC97"),
  hitText: new Color("#0E2A1D"),
  tracked: new Color("#FFFFFF", 0.08),
  today: new Color("#FF7A33"),
  cal: new Color("#FF7A33"),
  pro: new Color("#3FD0EA")
};
const KEY = { refresh: "caltrack.refreshToken", email: "caltrack.email" };
const DEFAULTS = { goalCal: 2200, goalPro: 150, calMode: "atleast", tol: 10 };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const pad = n => String(n).padStart(2, "0");
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const num = v => { const n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : 0; };

// ---------- Firebase (same sign-in as the other CalTrack widget) ----------
function req(url, method = "GET", headers) {
  const r = new Request(url);
  r.method = method;
  r.headers = headers || { "Referer": CONFIG.siteURL, "Content-Type": "application/json" };
  r.timeoutInterval = 15;
  return r;
}
async function signInWithPassword(email, password) {
  const r = req(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${CONFIG.apiKey}`, "POST");
  r.body = JSON.stringify({ email, password, returnSecureToken: true });
  const j = await r.loadJSON();
  if (!j.idToken) throw new Error((j.error && j.error.message) || "Sign-in failed");
  Keychain.set(KEY.refresh, j.refreshToken); Keychain.set(KEY.email, email);
}
async function freshToken() {
  if (!Keychain.contains(KEY.refresh)) return null;
  const r = req(`https://securetoken.googleapis.com/v1/token?key=${CONFIG.apiKey}`, "POST", { "Referer": CONFIG.siteURL, "Content-Type": "application/x-www-form-urlencoded" });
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
  return null;
}
function decodeFields(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = decode(f[k]); return o; }
const base = `https://firestore.googleapis.com/v1/projects/${CONFIG.projectId}/databases/(default)/documents`;
async function getSettings(auth) {
  const r = req(`${base}/users/${auth.uid}`, "GET", { "Authorization": `Bearer ${auth.token}`, "Referer": CONFIG.siteURL });
  const j = await r.loadJSON();
  if (j && j.fields) return decodeFields(j.fields);
  if (j && j.error && (j.error.code === 401 || j.error.code === 403)) { const e = new Error(j.error.message); e.auth = true; throw e; }
  return {};
}
async function getDays(auth, from, to) {
  const r = req(`${base}/users/${auth.uid}:runQuery`, "POST", { "Authorization": `Bearer ${auth.token}`, "Referer": CONFIG.siteURL, "Content-Type": "application/json" });
  r.body = JSON.stringify({ structuredQuery: {
    from: [{ collectionId: "days" }],
    where: { compositeFilter: { op: "AND", filters: [
      { fieldFilter: { field: { fieldPath: "date" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: from } } },
      { fieldFilter: { field: { fieldPath: "date" }, op: "LESS_THAN_OR_EQUAL", value: { stringValue: to } } }
    ] } }
  } });
  const j = await r.loadJSON();
  if (!Array.isArray(j)) { const e = new Error((j && j.error && j.error.message) || "Couldn’t read your days"); if (j && j.error && (j.error.code === 401 || j.error.code === 403)) e.auth = true; throw e; }
  const out = {};
  j.forEach(row => { if (row.document && row.document.fields) { const d = decodeFields(row.document.fields); if (d.date) out[d.date] = d; } });
  return out;
}

// ---------- the same hit logic as the app ----------
function goalsAt(s, date) {
  const hist = Array.isArray(s.goalHist) ? s.goalHist : []; let g = null;
  for (const x of hist) if (x && x.from <= date && (!g || x.from >= g.from)) g = x;
  const b = { goalCal: num(s.goalCal) || DEFAULTS.goalCal, goalPro: num(s.goalPro ?? DEFAULTS.goalPro), calMode: s.calMode || DEFAULTS.calMode, tol: num(s.tol) || DEFAULTS.tol };
  return g ? { goalCal: num(g.goalCal), goalPro: num(g.goalPro), calMode: g.calMode || b.calMode, tol: g.tol ?? b.tol } : b;
}
function evalDay(s, day, date, today) {
  const entries = Object.values(day.entries || {}).filter(Boolean);
  if (!entries.length) return { tracked: false };
  const cal = entries.reduce((a, e) => a + num(e.cal), 0), pro = entries.reduce((a, e) => a + num(e.pro), 0);
  let g = goalsAt(s, date);
  if (day.gCal != null) g = { ...g, goalCal: num(day.gCal), goalPro: num(day.gPro ?? g.goalPro) };
  else {
    const tr = { on: false, cal: g.goalCal + 300, pro: g.goalPro, days: [1, 3, 5], ...(s.train || {}) };
    const training = typeof day.training === "boolean" ? day.training : (date < today && typeof day.wasTraining === "boolean") ? day.wasTraining : (tr.days || []).includes(parseKey(date).getDay());
    if (tr.on && training) g = { ...g, goalCal: num(tr.cal) || g.goalCal, goalPro: num(tr.pro) || g.goalPro };
  }
  const calOK = g.calMode === "under" ? cal <= g.goalCal : g.calMode === "near" ? Math.abs(cal - g.goalCal) <= g.goalCal * num(g.tol) / 100 : cal >= g.goalCal;
  const proOK = g.goalPro <= 0 || pro >= g.goalPro;
  return { tracked: true, hit: calOK && proOK, calOK, proOK };
}
async function loadMonth() {
  const auth = await freshToken();
  if (!auth) { const e = new Error("Not signed in"); e.auth = true; throw e; }
  const now = new Date(), today = dkey(now), y = now.getFullYear(), m = now.getMonth();
  const first = dkey(new Date(y, m, 1)), last = dkey(new Date(y, m + 1, 0));
  const from = addDays(first, -40) < addDays(today, -40) ? addDays(first, -40) : addDays(today, -40);
  const [s, days] = await Promise.all([getSettings(auth), getDays(auth, from, last)]);
  const status = {};
  Object.keys(days).forEach(k => { status[k] = evalDay(s, days[k], k, today); });
  let streak = 0, k = status[today] && status[today].hit ? today : addDays(today, -1);
  while (status[k] && status[k].hit) { streak++; k = addDays(k, -1); }
  let hits = 0, tracked = 0;
  for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) { const st = status[dkey(new Date(y, m, d))]; if (st && st.tracked) { tracked++; if (st.hit) hits++; } }
  const data = { y, m, today, status, streak, hits, tracked, at: Date.now() };
  try { fm.writeString(cachePath, JSON.stringify(data)); } catch (e) {}
  return data;
}
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "caltrack-month.json");
function readCache() { try { if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath)); } catch (e) {} return null; }

// ---------- drawing the calendar ----------
function drawCalendar(data, W, H, opts = {}) {
  const ctx = new DrawContext(); ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const { y, m, today, status } = data;
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), rows = Math.ceil((first + days) / 7);
  const headH = opts.dow ? Math.round(H * 0.1) : 0, gap = Math.max(2, Math.round(W * 0.012));
  const cw = (W - gap * 6) / 7, ch = Math.min(cw, (H - headH - gap * (rows - 1)) / rows), r = Math.min(cw, ch) * 0.28;
  ctx.setTextAlignedCenter();
  if (opts.dow) {
    ctx.setFont(Font.semiboldSystemFont(headH * 0.62)); ctx.setTextColor(C.text3); ctx.setTextAlignedCenter();
    "SMTWTFS".split("").forEach((l, i) => ctx.drawTextInRect(l, new Rect(i * (cw + gap), 0, cw, headH)));
  }
  for (let d = 1; d <= days; d++) {
    const idx = first + d - 1, col = idx % 7, row = Math.floor(idx / 7);
    const x = col * (cw + gap), yy = headH + row * (ch + gap), k = dkey(new Date(y, m, d)), st = status[k] || { tracked: false };
    const rect = new Rect(x, yy, cw, ch), p = new Path(); p.addRoundedRect(rect, r, r);
    const future = k > today;
    if (st.hit) { ctx.addPath(p); ctx.setFillColor(C.hit); ctx.fillPath(); }
    else if (st.tracked) { ctx.addPath(p); ctx.setFillColor(C.tracked); ctx.fillPath(); }
    if (k === today) { const q = new Path(); q.addRoundedRect(new Rect(x + 1, yy + 1, cw - 2, ch - 2), r, r); ctx.addPath(q); ctx.setStrokeColor(C.today); ctx.setLineWidth(Math.max(1.5, cw * 0.06)); ctx.strokePath(); }
    if (opts.numbers) {
      const fs = ch * 0.38;
      ctx.setFont(st.hit ? Font.heavySystemFont(fs) : Font.semiboldSystemFont(fs));
      ctx.setTextColor(st.hit ? C.hitText : future ? C.text3 : st.tracked ? C.text : C.text2);
      ctx.setTextAlignedCenter();
      ctx.drawTextInRect(String(d), new Rect(x, yy + ch / 2 - fs * 0.62, cw, fs * 1.3));
      if (st.hit) {
        const s = cw * 0.2, cx = x + cw - s * 0.95, cy = yy + s * 0.95;
        const c = new Path(); c.addEllipse(new Rect(cx - s / 2, cy - s / 2, s, s)); ctx.addPath(c); ctx.setFillColor(C.hitText); ctx.fillPath();
        const t = new Path(); t.addLines([new Point(cx - s * 0.22, cy), new Point(cx - s * 0.05, cy + s * 0.17), new Point(cx + s * 0.24, cy - s * 0.17)]);
        ctx.addPath(t); ctx.setStrokeColor(C.hit); ctx.setLineWidth(Math.max(1, s * 0.16)); ctx.strokePath();
      }
    } else if (!st.tracked && !future) {
      const dot = new Path(); const s = Math.min(cw, ch) * 0.18; dot.addEllipse(new Rect(x + cw / 2 - s / 2, yy + ch / 2 - s / 2, s, s)); ctx.addPath(dot); ctx.setFillColor(C.text3); ctx.fillPath();
    }
  }
  return ctx.getImage();
}

// ---------- layouts ----------
function base_() { const w = new ListWidget(); w.backgroundColor = C.bg; w.url = CONFIG.siteURL; w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000); return w; }
function line(stack, text, font, color) { const t = stack.addText(text); t.font = font; t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.7; return t; }
function summaryText(data) { return `${data.hits} of ${data.tracked} day${data.tracked === 1 ? "" : "s"} hit`; }
function largeWidget(data, stale) {
  const w = base_(); w.setPadding(14, 14, 12, 14);
  const head = w.addStack(); head.centerAlignContent();
  line(head, MONTHS[data.m], Font.heavySystemFont(20), C.text); head.addSpacer();
  line(head, data.streak ? `🔥 ${data.streak}-day streak` : summaryText(data), Font.semiboldSystemFont(12), data.streak ? C.today : C.text2);
  w.addSpacer(10);
  const img = w.addImage(drawCalendar(data, 600, 520, { dow: true, numbers: true })); img.imageSize = new Size(300, 260); img.centerAlignImage();
  w.addSpacer(8);
  const foot = w.addStack(); foot.centerAlignContent();
  line(foot, `● ${summaryText(data)} this month`, Font.semiboldSystemFont(11), C.hit); foot.addSpacer();
  line(foot, stale ? "Offline" : "", Font.mediumSystemFont(10), C.text3);
  return w;
}
function mediumWidget(data, stale) {
  const w = base_(); w.setPadding(14, 16, 14, 16);
  const row = w.addStack(); row.centerAlignContent(); row.spacing = 16;
  const left = row.addStack(); left.layoutVertically(); left.spacing = 4;
  line(left, MONTHS[data.m], Font.heavySystemFont(19), C.text);
  line(left, summaryText(data), Font.boldSystemFont(14), C.hit);
  if (data.streak) line(left, `🔥 ${data.streak}-day streak`, Font.semiboldSystemFont(12), C.today);
  left.addSpacer();
  line(left, stale ? "Offline" : "Hit both goals", Font.mediumSystemFont(10), C.text3);
  row.addSpacer();
  const img = row.addImage(drawCalendar(data, 380, 300, { dow: true, numbers: true })); img.imageSize = new Size(178, 140);
  return w;
}
function smallWidget(data, stale) {
  const w = base_(); w.setPadding(12, 12, 12, 12);
  const head = w.addStack(); head.centerAlignContent();
  line(head, MONTHS[data.m].slice(0, 3), Font.heavySystemFont(15), C.text); head.addSpacer();
  line(head, `${data.hits}/${data.tracked}`, Font.heavySystemFont(15), C.hit);
  w.addSpacer(6);
  const img = w.addImage(drawCalendar(data, 300, 230, { dow: false, numbers: false })); img.imageSize = new Size(130, 100); img.centerAlignImage();
  w.addSpacer(4);
  line(w, data.streak ? `🔥 ${data.streak}-day streak` : stale ? "Offline" : "days hit both goals", Font.semiboldSystemFont(10), data.streak ? C.today : C.text2);
  return w;
}
function lockWidget(data, family) {
  const w = new ListWidget(); w.url = CONFIG.siteURL;
  if (family === "accessoryInline") { w.addText(`${MONTHS[data.m]}: ${summaryText(data)}`); return w; }
  if (family === "accessoryCircular") { const a = w.addText(`${data.hits}`); a.font = Font.heavySystemFont(18); a.centerAlignText(); const b = w.addText("hit"); b.font = Font.mediumSystemFont(10); b.centerAlignText(); return w; }
  const a = w.addText(MONTHS[data.m]); a.font = Font.heavySystemFont(12);
  const b = w.addText(summaryText(data)); b.font = Font.semiboldSystemFont(13);
  if (data.streak) { const c = w.addText(`${data.streak}-day streak`); c.font = Font.mediumSystemFont(12); }
  return w;
}
function messageWidget(title, body) {
  const w = base_(); w.setPadding(14, 14, 14, 14);
  line(w, title, Font.heavySystemFont(14), C.text); w.addSpacer(4);
  const b = w.addText(body); b.font = Font.mediumSystemFont(11); b.textColor = C.text2;
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  return w;
}
function build(data, family, stale) {
  if (family && family.startsWith("accessory")) return lockWidget(data, family);
  if (family === "large" || family === "extraLarge") return largeWidget(data, stale);
  if (family === "medium") return mediumWidget(data, stale);
  return smallWidget(data, stale);
}

// ---------- in the Scriptable app ----------
async function promptSignIn() {
  const a = new Alert(); a.title = "Sign in to CalTrack";
  a.message = "Use your CalTrack email and password. Only a sign-in token is saved, in your iPhone’s keychain.";
  a.addTextField("Email", Keychain.contains(KEY.email) ? Keychain.get(KEY.email) : ""); a.addSecureTextField("Password", "");
  a.addAction("Sign in"); a.addCancelAction("Cancel");
  if (await a.presentAlert() === -1) return false;
  try { await signInWithPassword(a.textFieldValue(0).trim(), a.textFieldValue(1)); return true; }
  catch (e) { const b = new Alert(); b.title = "Couldn’t sign in"; b.message = /INVALID|PASSWORD|EMAIL|CREDENTIAL/i.test(String(e.message)) ? "That email and password don’t match your CalTrack account." : String(e.message); b.addAction("OK"); await b.presentAlert(); return false; }
}
async function runInApp() {
  if (!Keychain.contains(KEY.refresh)) { if (!(await promptSignIn())) return; }
  const a = new Alert(); a.title = "CalTrack month";
  a.message = "Long-press your Home Screen to add a Scriptable widget, then choose this script. Large shows the full calendar.";
  a.addAction("Preview small"); a.addAction("Preview medium"); a.addAction("Preview large"); a.addCancelAction("Done");
  const i = await a.presentSheet(); if (i < 0 || i > 2) return;
  let data, stale = false;
  try { data = await loadMonth(); } catch (e) { data = readCache(); stale = true; if (!data) { const m = new Alert(); m.title = "Couldn’t load this month"; m.message = String(e.message || e); m.addAction("OK"); await m.presentAlert(); return; } }
  const fam = ["small", "medium", "large"][i], w = build(data, fam, stale);
  if (fam === "small") await w.presentSmall(); else if (fam === "medium") await w.presentMedium(); else await w.presentLarge();
}
async function main() {
  if (config.runsInApp) { await runInApp(); Script.complete(); return; }
  const family = config.widgetFamily || "large";
  let w;
  try { w = build(await loadMonth(), family, false); }
  catch (e) {
    const cached = readCache(), now = new Date();
    if (e.auth) w = messageWidget("Sign in to CalTrack", "Tap here to open Scriptable and sign in.");
    else if (cached && cached.y === now.getFullYear() && cached.m === now.getMonth()) w = build(cached, family, true);
    else w = messageWidget("CalTrack", "Couldn’t reach your data. It will try again soon.");
  }
  Script.setWidget(w); Script.complete();
}
await main();
