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
  pro: new Color("#3FD0EA"),
  calDim: new Color("#FF7A33", 0.18),
  proDim: new Color("#3FD0EA", 0.16),
  water: new Color("#93A6FF"),
  waterDim: new Color("#93A6FF", 0.14),
  line: new Color("#FFFFFF", 0.5)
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
    else if (tr.on && tr.restOn) g = { ...g, goalCal: num(tr.restCal) || g.goalCal, goalPro: num(tr.restPro) || g.goalPro };
  }
  const calOK = g.calMode === "under" ? cal <= g.goalCal : g.calMode === "near" ? Math.abs(cal - g.goalCal) <= g.goalCal * num(g.tol) / 100 : cal >= g.goalCal;
  const proOK = g.goalPro <= 0 || pro >= g.goalPro;
  return { tracked: true, hit: calOK && proOK, calOK, proOK, cal, pro, goalCal: g.goalCal, goalPro: g.goalPro, calMode: g.calMode, tol: g.tol, cf: g.goalCal ? cal / g.goalCal : 0, pf: g.goalPro ? pro / g.goalPro : 0 };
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
  const td = days[today] || {}, te = status[today] && status[today].tracked ? status[today] : { ...evalDay(s, { entries: { x: { cal: 0, pro: 0 } } , gCal: td.gCal, gPro: td.gPro, training: td.training }, today, today), cal: 0, pro: 0, cf: 0, pf: 0 };
  const todayData = { cal: te.cal || 0, pro: te.pro || 0, goalCal: te.goalCal, goalPro: te.goalPro, calMode: te.calMode, calOK: !!te.calOK && te.tracked !== false && (te.cal || 0) > 0, proOK: !!te.proOK && (te.pro || 0) > 0,
    water: Object.values(td.water || {}).reduce((a, x) => a + num(x && x.ml), 0), waterGoal: num(s.waterGoal) || 3000, waterOn: s.waterOn !== false };
  const data = { y, m, today, status, streak, hits, tracked, todayData, at: Date.now() };
  try { fm.writeString(cachePath, JSON.stringify(data)); } catch (e) {}
  return data;
}
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "caltrack-month.json");
function readCache() { try { if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath)); } catch (e) {} return null; }

// ---------- tracks ----------
function stadiumPoints(x, y, w, h, n = 160) {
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
function strokeLine(ctx, pts, color, width) { if (pts.length < 2) return; const p = new Path(); p.addLines(pts); ctx.addPath(p); ctx.setStrokeColor(color); ctx.setLineWidth(width); ctx.strokePath(); }
function part(pts, to) { const b = Math.round(Math.max(0, Math.min(1, to)) * (pts.length - 1)); return b >= 1 ? pts.slice(0, b + 1) : []; }
function miniTrack(ctx, x, y, w, cf, pf, hitC, hitP) {
  const h = w * 0.62, sw = w * 0.12, gap = w * 0.04, i1 = sw / 2, i2 = i1 + sw + gap;
  const o = stadiumPoints(x + i1, y + i1, w - 2 * i1, h - 2 * i1), n = stadiumPoints(x + i2, y + i2, w - 2 * i2, h - 2 * i2);
  strokeLine(ctx, o, C.calDim, sw); strokeLine(ctx, n, C.proDim, sw);
  strokeLine(ctx, part(o, cf), hitC ? C.hit : C.cal, sw); strokeLine(ctx, part(n, pf), hitP ? C.hit : C.pro, sw);
  ctx.setFillColor(new Color("#FFFFFF", 0.7)); ctx.fillRect(new Rect(x + w / 2 - 0.5, y, 1, i2 + sw / 2));
  return h;
}
function drawToday(W, t) {
  const three = t.waterOn, H = Math.round(W * (three ? 0.7 : 0.656));
  const ctx = new DrawContext(); ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const sw = W * (three ? 0.054 : 0.068), gap = W * (three ? 0.014 : 0.019), ins = [sw / 2, sw / 2 + sw + gap, sw / 2 + 2 * (sw + gap)].slice(0, three ? 3 : 2);
  const fr = [t.goalCal ? t.cal / t.goalCal : 0, t.goalPro ? t.pro / t.goalPro : 0, t.waterGoal ? t.water / t.waterGoal : 0];
  const hit = [t.calOK, t.proOK, t.water >= t.waterGoal && t.waterGoal > 0], cols = [C.cal, C.pro, C.water], dims = [C.calDim, C.proDim, C.waterDim];
  ins.forEach((i, k) => { const pts = stadiumPoints(i, i, W - 2 * i, H - 2 * i, 300); strokeLine(ctx, pts, dims[k], sw); strokeLine(ctx, part(pts, fr[k]), hit[k] ? C.hit : cols[k], sw); });
  const last = ins[ins.length - 1], edgeI = last + sw / 2 + 0.5, lw = Math.max(0.8, W / 320);
  strokeLine(ctx, stadiumPoints(0.5, 0.5, W - 1, H - 1, 300), C.line, lw);
  ins.slice(0, -1).forEach(i => { const m = i + sw / 2 + gap / 2; strokeLine(ctx, stadiumPoints(m, m, W - 2 * m, H - 2 * m, 300), C.line, lw); });
  strokeLine(ctx, stadiumPoints(edgeI, edgeI, W - 2 * edgeI, H - 2 * edgeI, 300), C.line, lw);
  ctx.setFillColor(C.text); ctx.fillRect(new Rect(W / 2 - lw, 0, lw * 2.2, edgeI));
  const left = t.goalCal - t.cal, innerH = H - 2 * edgeI;
  ctx.setTextAlignedCenter(); ctx.setTextColor(C.text); ctx.setFont(Font.heavySystemFont(innerH * 0.34));
  ctx.drawTextInRect(t.calMode === "atleast" && left < 0 ? "+" + Math.round(-left).toLocaleString("en-US") : Math.round(Math.abs(left)).toLocaleString("en-US"), new Rect(edgeI, edgeI + innerH * 0.12, W - 2 * edgeI, innerH * 0.46));
  ctx.setTextAlignedCenter(); ctx.setTextColor(C.text2); ctx.setFont(Font.semiboldSystemFont(innerH * 0.15));
  ctx.drawTextInRect(t.calMode === "atleast" ? (left > 0 ? "cal to go" : "past goal") : left >= 0 ? "cal left" : "cal over", new Rect(edgeI, edgeI + innerH * 0.56, W - 2 * edgeI, innerH * 0.24));
  return ctx.getImage();
}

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
    const future = k > today, tw = cw * 0.86, tx = x + (cw - tw) / 2, numH = opts.numbers ? ch * 0.32 : 0, ty = yy + Math.max(1, (ch - numH - tw * 0.62) / 2);
    if (k === today) { const q = new Path(); q.addRoundedRect(new Rect(x + 0.5, yy + 0.5, cw - 1, ch - 1), r, r); ctx.addPath(q); ctx.setStrokeColor(C.today); ctx.setLineWidth(Math.max(1.2, cw * 0.05)); ctx.strokePath(); }
    if (future) {
      const tp = new Path(); const th = tw * 0.62; tp.addRoundedRect(new Rect(tx, ty, tw, th), th / 2, th / 2); ctx.addPath(tp); ctx.setStrokeColor(C.text3); ctx.setLineWidth(Math.max(0.8, tw * 0.05)); ctx.strokePath();
    } else {
      miniTrack(ctx, tx, ty, tw, st.cf || 0, st.pf || 0, st.tracked && st.calOK, st.tracked && st.proOK);
    }
    if (st.hit) {
      const s = cw * 0.3, cx = x + cw - s * 0.5, cy = yy + s * 0.5;
      const c = new Path(); c.addEllipse(new Rect(cx - s / 2, cy - s / 2, s, s)); ctx.addPath(c); ctx.setFillColor(C.hit); ctx.fillPath();
      const tk = new Path(); tk.addLines([new Point(cx - s * 0.24, cy), new Point(cx - s * 0.06, cy + s * 0.18), new Point(cx + s * 0.25, cy - s * 0.18)]);
      ctx.addPath(tk); ctx.setStrokeColor(C.hitText); ctx.setLineWidth(Math.max(1, s * 0.16)); ctx.strokePath();
    }
    if (opts.numbers) {
      const fs = numH * 0.8;
      ctx.setFont(st.hit ? Font.heavySystemFont(fs) : Font.semiboldSystemFont(fs));
      ctx.setTextColor(k === today ? C.today : st.hit ? C.hit : future ? C.text3 : st.tracked ? C.text : C.text2);
      ctx.setTextAlignedCenter();
      ctx.drawTextInRect(String(d), new Rect(x, yy + ch - numH, cw, numH));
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
  const img = w.addImage(drawCalendar(data, 600, 560, { dow: true, numbers: true })); img.imageSize = new Size(300, 280); img.centerAlignImage();
  w.addSpacer(8);
  const foot = w.addStack(); foot.centerAlignContent();
  line(foot, `● ${summaryText(data)} this month`, Font.semiboldSystemFont(11), C.hit); foot.addSpacer();
  line(foot, stale ? "Offline" : "", Font.mediumSystemFont(10), C.text3);
  return w;
}
function mediumWidget(data, stale) {
  const w = base_(); w.setPadding(12, 14, 12, 14);
  const row = w.addStack(); row.centerAlignContent(); row.spacing = 12;
  const left = row.addStack(); left.layoutVertically(); left.spacing = 3;
  const lh = left.addStack(); lh.centerAlignContent();
  line(lh, MONTHS[data.m].slice(0, 3), Font.heavySystemFont(13), C.text); lh.addSpacer();
  line(lh, `${data.hits}/${data.tracked}`, Font.heavySystemFont(13), C.hit);
  const cal = left.addImage(drawCalendar(data, 340, 300, { dow: true, numbers: false })); cal.imageSize = new Size(150, 132);
  const right = row.addStack(); right.layoutVertically(); right.centerAlignContent(); right.spacing = 4;
  const tr = right.addImage(drawToday(300, data.todayData)); tr.imageSize = new Size(146, data.todayData.waterOn ? 102 : 96);
  const t = data.todayData, pl = t.goalPro - t.pro;
  line(right, pl > 0 ? `${Math.round(pl)} g protein to go` : "Protein goal hit", Font.boldSystemFont(11), t.proOK ? C.hit : C.pro);
  line(right, data.streak ? `🔥 ${data.streak}-day streak` : stale ? "Offline" : "Today", Font.semiboldSystemFont(10), data.streak ? C.today : C.text3);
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
