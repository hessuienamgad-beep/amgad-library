/* Amgad Library 4.16 — حساب بالبريد وكلمة السر + استعادة كلمة المرور + مزامنة على قاعدة بيانات أمجد (Realtime Database) */
import { AL, save, render, toast, speak, openGate } from './core.js';

export const CFG = {
  apiKey: 'AIzaSyBqbmVq1G7da01MZ2OMs8tavEkZTUSnr58',
  authDomain: 'amgad66-43ba8.firebaseapp.com',
  databaseURL: 'https://amgad66-43ba8-default-rtdb.firebaseio.com',
  projectId: 'amgad66-43ba8',
  storageBucket: 'amgad66-43ba8.firebasestorage.app',
  messagingSenderId: '649433308269',
  appId: '1:649433308269:web:06c692802542a3d520b364',
  measurementId: 'G-SLXEVGJ992',
};

const C = (AL.cloud = AL.cloud || {
  on: false, why: '', uid: '', email: '', anon: false, busy: false, lastAt: 0, sent: {}, pendingDel: [], anonUid: '',
});

const WHY = {
  net: 'مفيش نت على الجهاز',
  off: 'الدخول المجهول مقفول من إعدادات فايربيز',
  denied: 'قاعدة البيانات رافضة الدخول',
  quota: 'مساحة السحابة اتملأت',
  key: 'مفتاح المشروع مش مقبول',
  noacct: 'مفيش حساب',
  unknown: 'مش قادر أوصل للسحابة',
};

/* ---------- نص الحالة (عربي بسيط، من غير أكواد) ---------- */
export function lineText() {
  if (!AL.signedIn) return 'الحفظ على النت بيفتح لما تعمل حساب';
  if (C.on) return 'المزامنة شغالة';
  return 'الحفظ على النت مش شغال دلوقتي';
}
/* قبل تسجيل الدخول مفيش عطل، فمفيش أحمر: الحالة عادية مش خطأ */
export function syncTone() {
  if (!AL.signedIn) return 'pre';
  return C.on ? 'on' : 'off';
}
export function noteText() {
  if (!AL.signedIn) return 'كل حاجة محفوظة على جهازك. اعمل حساب عشان كتبك وملاحظاتك تتحفظ على النت وترجعلك لو مسحت التطبيق أو غيّرت الموبايل.';
  if (C.on) {
    const t = C.lastAt ? new Date(C.lastAt).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) : '';
    const who = C.email ? 'كتبك وملاحظاتك محفوظة في حسابك على النت. ' : 'كتبك وملاحظاتك محفوظة على النت. ';
    return who + (t ? 'آخر حفظ الساعة ' + t + '.' : '');
  }
  return 'كل حاجة محفوظة على جهازك. أول ما الحفظ على النت يرجع، اللي على الجهاز بيترفع لوحده.';
}

export function acctText() {
  if (C.email) return 'مسجل بحساب: ' + C.email;
  if (AL.S && AL.S.acct && AL.S.acct.email) return 'مسجل بحساب: ' + AL.S.acct.email;
  if (C.anon) return 'مسجل من غير حساب. اعمل حساب عشان بياناتك ترجعلك بعد أي مسح.';
  return 'لسه مفيش حساب. اعمل حساب عشان بياناتك ترجعلك بعد أي مسح.';
}

export function paint() {
  const el = document.getElementById('syncLine');
  if (el) { el.textContent = lineText(); el.className = 'sync-line ' + syncTone(); }
  const nt = document.getElementById('syncNote');
  if (nt) nt.textContent = noteText();
  const al = document.getElementById('acctLine');
  if (al) { al.textContent = acctText(); al.className = 'sync-line ' + (C.email ? 'on' : 'pre'); }
}

/* ---------- أدوات ---------- */
function h32(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16) + ':' + s.length;
}
function strip(o) {
  if (!o || typeof o !== 'object') return o;
  const c = Object.assign({}, o);
  delete c.updatedAt;
  return c;
}
function sig(o) { try { return h32(JSON.stringify(strip(o))); } catch (e) { return 'x'; } }

function why(err) {
  const s = ((err && err.code) || '') + ' ' + ((err && err.message) || '');
  if (/admin-restricted|operation-not-allowed|ADMIN_ONLY_OPERATION/i.test(s)) return WHY.off;
  if (/permission|PERMISSION_DENIED/i.test(s)) return WHY.denied;
  if (/network|offline|unavailable|timeout|failed to fetch|ERR_/i.test(s)) return WHY.net;
  if (/quota|maximum|too large|size/i.test(s)) return WHY.quota;
  if (/api-key|api key|invalid-api-key|referrer/i.test(s)) return WHY.key;
  return WHY.unknown;
}

/* أخطاء الحساب — جملة عربية واحدة، من غير أكواد */
function authWhy(e) {
  const s = ((e && e.code) || '') + ' ' + ((e && e.message) || '');
  if (/operation-not-allowed|admin-restricted|ADMIN_ONLY_OPERATION|OPERATION_NOT_ALLOWED/i.test(s))
    return 'الحساب مش متاح دلوقتي. تقدر تكمل من غير حساب، وكل حاجة بتتحفظ على جهازك.';
  if (/email-already-in-use/i.test(s))
    return 'البريد ده متسجل قبل كده. اكتب كلمة السر بتاعته، أو جرّب بريد تاني.';
  if (/wrong-password|invalid-credential|invalid-login-credentials/i.test(s))
    return 'كلمة السر مش صح. جرّب تاني.';
  if (/user-not-found/i.test(s))
    return 'مفيش حساب بالبريد ده. اكتب اسمك واعمل حساب جديد.';
  if (/invalid-email/i.test(s))
    return 'البريد مش مكتوب صح. اتأكد إن فيه علامة @ ونقطة بعدها.';
  if (/weak-password/i.test(s))
    return 'كلمة السر قصيرة. خليها ٦ حروف أو أكتر.';
  if (/network|offline|unavailable|timeout|failed to fetch/i.test(s))
    return 'مفيش نت دلوقتي. جرّب لما النت يرجع، أو كمّل من غير حساب.';
  if (/too-many-requests/i.test(s))
    return 'جرّبت كتير. استنى شوية وجرّب تاني.';
  return 'مش قادر أعمل الحساب دلوقتي. جرّب تاني، أو كمّل من غير حساب.';
}

function setOff(reason) {
  C.on = false;
  C.why = reason || WHY.unknown;
  paint();
}

/* ---------- مجموعات البيانات ---------- */
const COLLS = {
  books: { list: () => AL.S.books, id: (r) => r.id, ts: (r) => r.updatedAt || r.addedAt || 0 },
  notes: { list: () => AL.S.notes, id: (r) => r.id, ts: (r) => r.updatedAt || r.at || 0 },
  results: { list: () => AL.S.results, id: (r) => r.id, ts: (r) => r.updatedAt || r.at || 0 },
  sums: { list: () => AL.S.sums, id: (r) => r.id, ts: (r) => r.updatedAt || r.at || 0 },
};

function single(key) {
  if (key === 'settings') {
    return {
      rate: AL.S.settings.rate,
      voice: AL.S.settings.voice || '',
      theme: AL.S.settings.theme === 'light' ? 'light' : 'dark',
      engines: AL.S.settings.engines,
      updatedAt: AL.S.settings.updatedAt || 0,
    };
  }
  if (key === 'pos') return { bookId: AL.S.pos.bookId || '', page: AL.S.pos.page || 0, updatedAt: AL.S.pos.updatedAt || 0 };
  if (key === 'cards') {
    const c = AL.S.cards;
    if (!c || !c.items || !c.items.length) return null;
    return { bookId: c.bookId || '', items: c.items, i: c.i || 0, updatedAt: c.updatedAt || 0 };
  }
  if (key === 'exam') {
    const e = AL.S.examDraft;
    if (!e || !e.qs || !e.qs.length) return null;
    return { bookId: e.bookId || '', qs: e.qs, answers: e.answers || {}, submitted: !!e.submitted, submittedAt: e.submittedAt || 0, updatedAt: e.updatedAt || 0 };
  }
  if (key === 'profile') return { name: AL.S.user.name || '', photo: AL.S.user.photo || '', updatedAt: AL.S.user.updatedAt || 0 };
  return null;
}
const SINGLES = ['settings', 'pos', 'cards', 'exam', 'profile'];

/* ---------- دمج اللي في السحابة مع اللي على الجهاز ---------- */
function mergeRemote(remote, mark) {
  const keep = mark !== false;
  const sent = C.sent;
  C.pendingDel = [];
  for (const name of Object.keys(COLLS)) {
    const c = COLLS[name];
    const arr = c.list();
    const rmap = (remote && remote[name]) || {};
    const lmap = new Map();
    for (const r of arr) { const id = c.id(r); if (id) lmap.set(id, r); }
    const tomb = (AL.S.tomb && AL.S.tomb[name]) || {};
    for (const id of Object.keys(rmap)) {
      const rec = rmap[id];
      if (!rec || typeof rec !== 'object') continue;
      if (!rec.id) rec.id = id;
      const lt = lmap.get(id);
      const t = tomb[id] || 0;
      if (t && t >= c.ts(rec)) { C.pendingDel.push(name + '/' + id); continue; }
      if (!lt) { arr.push(rec); lmap.set(id, rec); if (keep) sent[name + ':' + id] = sig(rec); }
      else if (c.ts(rec) > c.ts(lt)) { Object.assign(lt, rec); if (keep) sent[name + ':' + id] = sig(lt); }
    }
  }
  for (const key of SINGLES) {
    const r = remote && remote[key];
    if (!r || typeof r !== 'object') continue;
    const rt = r.updatedAt || 0;
    if (key === 'settings') {
      if (rt > (AL.S.settings.updatedAt || 0)) {
        if (typeof r.rate === 'number') AL.S.settings.rate = r.rate;
        if (typeof r.voice === 'string') AL.S.settings.voice = r.voice;
        if (r.theme === 'light' || r.theme === 'dark') AL.S.settings.theme = r.theme;
        if (Array.isArray(r.engines) && r.engines.length) AL.S.settings.engines = r.engines;
        AL.S.settings.updatedAt = rt;
        if (keep) sent.settings = sig(single('settings'));
      }
    } else if (key === 'pos') {
      if (rt > (AL.S.pos.updatedAt || 0)) {
        AL.S.pos.bookId = r.bookId || '';
        AL.S.pos.page = r.page || 0;
        AL.S.pos.updatedAt = rt;
        if (keep) sent.pos = sig(single('pos'));
      }
    } else if (key === 'cards') {
      if (rt > ((AL.S.cards && AL.S.cards.updatedAt) || 0) && Array.isArray(r.items) && r.items.length) {
        AL.S.cards = { bookId: r.bookId || '', items: r.items, i: r.i || 0, open: false, updatedAt: rt };
        AL.cards = AL.S.cards;
        if (keep) sent.cards = sig(single('cards'));
      }
    } else if (key === 'exam') {
      if (rt > ((AL.S.examDraft && AL.S.examDraft.updatedAt) || 0) && Array.isArray(r.qs) && r.qs.length) {
        /* كان بيرجع الامتحان «مش مسلّم» دايمًا، فامتحان اتسلّم على جهاز تاني
           كان بيرجع مسودة مفتوحة تاني. بنحافظ على حالة التسليم */
        AL.S.examDraft = { bookId: r.bookId || '', qs: r.qs, answers: r.answers || {}, submitted: !!r.submitted, submittedAt: r.submittedAt || 0, grading: false, updatedAt: rt };
        AL.exam = AL.S.examDraft;
        if (keep) sent.exam = sig(single('exam'));
      }
    } else if (key === 'profile') {
      if (rt > (AL.S.user.updatedAt || 0) && (r.name || typeof r.photo === 'string')) {
        if (r.name) AL.S.user.name = r.name;
        if (typeof r.photo === 'string') AL.S.user.photo = r.photo;
        AL.S.user.updatedAt = rt;
        if (keep) sent.profile = sig(single('profile'));
      }
    }
  }
  if (AL.S.sync) AL.S.sync.sent = sent;
}

/* ---------- الرفع ---------- */
let timer = null;
export function kick() {
  if (C.saving) return;
  if (!C.on || C.busy) { if (C.on) schedule(); return; }
  schedule();
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => { push(); }, 1200);
}

async function push() {
  if (!C.on) return;
  if (C.busy) { schedule(); return; }
  C.busy = true;
  const now = Date.now();
  const db = C.db;
  let wrote = false;
  try {
    const root = 'users/' + C.uid;
    for (const name of Object.keys(COLLS)) {
      const c = COLLS[name];
      const arr = c.list();
      const seen = new Set();
      for (const rec of arr) {
        const id = c.id(rec);
        if (!id) continue;
        seen.add(id);
        const h = sig(rec);
        if (C.sent[name + ':' + id] === h) continue;
        rec.updatedAt = now;
        await db.ref(root + '/' + name + '/' + id).set(rec);
        C.sent[name + ':' + id] = h;
        wrote = true;
      }
      for (const k of Object.keys(C.sent)) {
        if (k.indexOf(name + ':') !== 0) continue;
        const id = k.slice(name.length + 1);
        if (seen.has(id)) continue;
        await db.ref(root + '/' + name + '/' + id).remove();
        delete C.sent[k];
        wrote = true;
      }
    }
    for (const key of SINGLES) {
      const val = single(key);
      if (!val) continue;
      const h = sig(val);
      if (C.sent[key] === h) continue;
      val.updatedAt = now;
      await db.ref(root + '/' + key).set(val);
      C.sent[key] = h;
      wrote = true;
      if (key === 'settings') AL.S.settings.updatedAt = now;
      if (key === 'pos') AL.S.pos.updatedAt = now;
      if (key === 'cards') AL.S.cards.updatedAt = now;
      if (key === 'exam') AL.S.examDraft.updatedAt = now;
      if (key === 'profile') AL.S.user.updatedAt = now;
    }
    for (const p of C.pendingDel) { await db.ref(root + '/' + p).remove(); wrote = true; }
    C.pendingDel = [];
    C.on = true;
    C.why = '';
    C.lastAt = now;
    AL.S.sync = { sent: C.sent, lastAt: now };
    if (wrote) { C.saving = true; try { save(); } catch (e) {} C.saving = false; }
    paint();
  } catch (e) {
    setOff(why(e));
  } finally {
    C.busy = false;
  }
}

/* ---------- السحب والدمج ---------- */
async function pull() {
  const snap = await C.db.ref('users/' + C.uid).once('value');
  mergeRemote(snap.val() || {});
  save();
  render();
}

async function afterSignIn(carry) {
  try {
    await pull();
    if (carry) { mergeRemote(carry, false); save(); render(); }
    C.on = true;
    C.why = '';
    paint();
    schedule();
  } catch (e) {
    setOff(why(e));
  }
}

/* ---------- هوية الحساب ---------- */
function adopt(u) {
  const prev = C.uid;
  C.uid = (u && u.uid) || '';
  if (prev && C.uid && prev !== C.uid) { C.sent = {}; if (AL.S.sync) AL.S.sync.sent = {}; }
  C.email = (u && u.email) || '';
  C.anon = !!(u && u.isAnonymous);
  AL.S.acct = { email: C.email, uid: C.uid, anon: C.anon };
  if (C.email) {
    AL.S.seen.acct = true;
    AL.S.session = { email: C.email, uid: C.uid, at: (AL.S.session && AL.S.session.email === C.email && AL.S.session.at) || Date.now() };
    AL.signedIn = true;
  }
  try { save(); } catch (e) {}
}

/* نسخة من بيانات الحساب المجهول قبل ما نغيّر الحساب، عشان ماتضيعش */
async function captureAnon() {
  try {
    const u = C.auth && C.auth.currentUser;
    if (!u || !u.isAnonymous || !C.db) return null;
    C.anonUid = u.uid;
    if (AL.S.sync) AL.S.sync.anonUid = u.uid;
    const snap = await C.db.ref('users/' + u.uid).once('value');
    return snap.val() || null;
  } catch (e) { return null; }
}

async function afterAuth(u, name, carry) {
  adopt(u);
  C.sent = {};
  if (AL.S.sync) AL.S.sync.sent = {};
  AL.S.seen.acct = true;
  if (name && String(name).trim()) {
    AL.S.user.name = String(name).trim();
    AL.S.user.updatedAt = Date.now();
  }
  if (C.anonUid && AL.S.sync) AL.S.sync.anonUid = C.anonUid;
  save();
  paint();
  await afterSignIn(carry);
}

/* ---------- إنشاء حساب / دخول بحساب ---------- */
export async function createAccount(name, email, pass) {
  if (!C.auth) await start();
  if (!C.auth) return { ok: false, msg: 'الحساب مش متاح دلوقتي. تقدر تكمل من غير حساب.' };
  const cur = C.auth.currentUser;
  if (cur && cur.email && String(cur.email).toLowerCase() !== String(email).toLowerCase())
    return { ok: false, msg: 'انت مسجل بحساب تاني. سجّل خروجك من الإعدادات الأول.' };
  const carry = await captureAnon();
  try {
    const cred = await C.auth.createUserWithEmailAndPassword(email, pass);
    const u = cred && cred.user;
    if (!u) return { ok: false, msg: 'مش قادر أعمل الحساب دلوقتي. جرّب تاني.' };
    try { if (name && u.updateProfile) await u.updateProfile({ displayName: String(name).trim() }); } catch (e) {}
    await afterAuth(u, name, carry);
    return { ok: true, email: u.email || email };
  } catch (e) {
    const code = (e && e.code) || '';
    if (/email-already-in-use/i.test(code)) {
      const r = await signInAccount(email, pass, name, carry);
      if (r.ok) return r;
      if (/network|operation-not-allowed|admin-restricted/i.test(String(r.code || ''))) return r;
      return { ok: false, msg: 'البريد ده متسجل قبل كده. اكتب كلمة السر الصح بتاعته، أو جرّب بريد تاني.' };
    }
    return { ok: false, code, msg: authWhy(e) };
  }
}

export async function signInAccount(email, pass, name, carry) {
  if (!C.auth) await start();
  if (!C.auth) return { ok: false, code: 'unavailable', msg: 'الحساب مش متاح دلوقتي. تقدر تكمل من غير حساب.' };
  const c2 = carry || await captureAnon();
  try {
    const cred = await C.auth.signInWithEmailAndPassword(email, pass);
    const u = cred && cred.user;
    if (!u) return { ok: false, code: '', msg: 'مش قادر أدخل على الحساب دلوقتي. جرّب تاني.' };
    await afterAuth(u, name, c2);
    return { ok: true, email: u.email || email };
  } catch (e) {
    return { ok: false, code: (e && e.code) || '', msg: authWhy(e) };
  }
}

export async function signOutAccount() {
  try { if (C.auth) await C.auth.signOut(); } catch (e) {}
  C.uid = '';
  C.email = '';
  C.anon = false;
  C.on = false;
  C.why = '';
  C.sent = {};
  AL.S.acct = { email: '', uid: '', anon: false };
  AL.S.session = null;
  AL.S.seen.acct = false;
  AL.signedIn = false;
  if (AL.S.sync) AL.S.sync.sent = {};
  save();
  paint();
  return true;
}

export function openAccount() { openGate('form'); }

/* ---------- استعادة كلمة المرور ---------- */
function resetWhy(e) {
  const s = ((e && e.code) || '') + ' ' + ((e && e.message) || '');
  if (/user-not-found/i.test(s)) return 'مفيش حساب بالبريد ده. اتأكد من البريد، أو اعمل حساب جديد.';
  if (/invalid-email/i.test(s)) return 'البريد مش مكتوب صح. اتأكد إن فيه علامة @ ونقطة بعدها.';
  if (/expired-action-code/i.test(s)) return 'الرابط انتهت صلاحيته. اضغط «ابعت الرابط تاني».';
  if (/invalid-action-code/i.test(s)) return 'الرابط أو الكود مش صح. انسخه من الرسالة تاني.';
  if (/weak-password/i.test(s)) return 'كلمة السر قصيرة. خليها ٦ حروف أو أكتر.';
  if (/too-many-requests/i.test(s)) return 'جرّبت كتير. استنى شوية وجرّب تاني.';
  if (/operation-not-allowed|admin-restricted/i.test(s)) return 'الاستعادة بالبريد مش متاحة دلوقتي.';
  if (/network|offline|unavailable|timeout|failed to fetch/i.test(s)) return 'مفيش نت دلوقتي. جرّب لما النت يرجع.';
  return 'مش قادر أكمل الاستعادة دلوقتي. جرّب تاني.';
}

async function authReady() {
  if (!C.auth) await start();
  return !!C.auth;
}

export async function sendReset(email) {
  const mail = String(email || '').trim();
  if (!(await authReady())) return { ok: false, msg: 'الاستعادة مش متاحة دلوقتي. تقدر تكمل من غير حساب.' };
  try {
    await C.auth.sendPasswordResetEmail(mail);
    return { ok: true, email: mail };
  } catch (e) {
    return { ok: false, code: (e && e.code) || '', msg: resetWhy(e) };
  }
}

export async function checkReset(code) {
  if (!(await authReady())) return { ok: false, msg: 'الاستعادة مش متاحة دلوقتي.' };
  try {
    const mail = await C.auth.verifyPasswordResetCode(String(code || '').trim());
    return { ok: true, email: mail || '' };
  } catch (e) {
    return { ok: false, msg: resetWhy(e) };
  }
}

export async function doReset(code, pass) {
  if (!(await authReady())) return { ok: false, msg: 'الاستعادة مش متاحة دلوقتي.' };
  const c = String(code || '').trim();
  try {
    const mail = await C.auth.verifyPasswordResetCode(c);
    await C.auth.confirmPasswordReset(c, pass);
    const r = await signInAccount(mail, pass);
    return { ok: true, email: mail, signedIn: !!(r && r.ok) };
  } catch (e) {
    return { ok: false, msg: resetWhy(e) };
  }
}

/* ---------- الدخول المجهول (المتابعة بدون حساب) ---------- */
async function anonStart() {
  if (!C.auth) await start();
  if (!C.auth) return false;
  if (C.auth.currentUser && C.auth.currentUser.uid) {
    adopt(C.auth.currentUser);
    await afterSignIn();
    return C.on;
  }
  C.why = '';
  paint();
  try {
    const cred = await C.auth.signInAnonymously();
    const u = cred && cred.user;
    if (!u) { setOff(WHY.unknown); return false; }
    await afterAuth(u, '', null);
    return C.on;
  } catch (e) {
    setOff(why(e));
    return false;
  }
}

/* ---------- البدء ---------- */
let started = false;
export async function start() {
  if (started) return C.on;
  started = true;
  if (!window.firebase || !window.firebase.initializeApp) { setOff(WHY.unknown); return false; }
  if (AL.S && AL.S.sync && AL.S.sync.sent) C.sent = AL.S.sync.sent;
  try {
    let app = null;
    try { app = window.firebase.app(); } catch (e) { app = window.firebase.initializeApp(CFG); }
    C.auth = app.auth();
    C.db = app.database();
  } catch (e) { setOff(why(e)); return false; }
  try {
    if (window.firebase.auth && window.firebase.auth.Auth && window.firebase.auth.Auth.Persistence)
      await C.auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
  } catch (e) { /* لو مش متاح، الحساب بيفضل شغال في الجلسة دي */ }
  C.auth.onAuthStateChanged((u) => {
    if (u && u.uid) {
      const same = u.uid === C.uid;
      adopt(u);
      if (!same) afterSignIn();
    } else if (C.uid) {
      C.uid = ''; C.email = ''; C.anon = false; C.on = false; C.why = '';
      AL.S.acct = { email: '', uid: '', anon: false };
      save(); paint();
    }
  });
  if (C.auth.currentUser && C.auth.currentUser.uid) {
    adopt(C.auth.currentUser);
    await afterSignIn();
    return C.on;
  }
  C.why = WHY.noacct;
  paint();
  return false;
}

/* ---------- زرار «جرّب المزامنة دلوقتي» ---------- */
export async function tryNow() {
  if (!C.auth) await start();
  if (C.auth && C.auth.currentUser && C.auth.currentUser.uid) {
    adopt(C.auth.currentUser);
    await afterSignIn();
  } else if (C.auth) {
    await anonStart();
  }
  const ok = C.on;
  toast(ok ? 'شغالة' : 'مش شغالة دلوقتي');
  speak(ok ? 'المزامنة شغالة' : 'الحفظ على النت مش شغال دلوقتي.');
  return ok;
}

/* ---------- مسح نسخة السحابة ---------- */
export async function wipeCloud() {
  if (!C.on || !C.db || !C.uid) return false;
  try { await C.db.ref('users/' + C.uid).remove(); return true; } catch (e) { return false; }
}

/* ---------- ربط شاشة الحساب في الواجهة ---------- */
AL.acctHook = {
  create: createAccount,
  signIn: signInAccount,
  skip: () => { anonStart(); },
  out: signOutAccount,
  open: openAccount,
  sendReset,
  checkReset,
  doReset,
};

AL.saveHook = (...a) => { try { const p = kick(...a); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
