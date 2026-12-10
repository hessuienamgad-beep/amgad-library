/* Amgad Library 4.16 — الطبقات المدفوعة: كود تنشيط متوقّع offline
   الكود موقّع بمفتاح خاص عند أمجد، والتطبيق بيتحقق بالمفتاح العام بس. */
import { AL, save } from './core.js';

export const PAID_PUB = {"kty": "EC", "crv": "P-256", "x": "kYcaOMXXFuqoseVyyWjHYquMN2NVINdoxysVWZuMj4w", "y": "C5Q1ouSrubQHYMXMrixF9ypDmDGUkgaVPU5HTY8j8FA"};

export const FREE_SUMS = 4;
export const FREE_EXAMS = 2;
export const VCASH = '01024847509';
/* لينك وكيل الذكاء الاصطناعي على واتساب — في مكان واحد بس، عشان يتغيّر بسهولة لما يبقى فيه بوت حقيقي */
export const AGENT_LINK = 'https://wa.me/16283637411';

function dayKey(d) {
  const t = d || new Date();
  return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
}

export function paidState() {
  const p = AL.S.paid || (AL.S.paid = {});
  if (!p.sum) p.sum = { day: dayKey(), n: 0 };
  if (!p.exam) p.exam = { day: dayKey(), n: 0 };
  if (!p.tiers) p.tiers = { examsUntil: 0, voices: {} };
  const today = dayKey();
  if (p.sum.day !== today) { p.sum = { day: today, n: 0 }; }
  if (p.exam.day !== today) { p.exam = { day: today, n: 0 }; }
  return p;
}

export function examUnlimited() {
  const p = paidState();
  return Number(p.tiers.examsUntil || 0) > Date.now();
}

/* الاشتراك الكامل ٢٠٠٠ جنيه — نفس حالة الطبقات المدفوعة، مش علم لوحده */
export function fullActive() {
  const p = paidState();
  return Number(p.tiers.fullUntil || 0) > Date.now();
}

/* اشتراك وكيل أمجد AI: ٢٥٠٠ جنيه كل ٧ شهور */
export function agentAiActive() {
  const p = paidState();
  return Number(p.tiers.agentAiUntil || 0) > Date.now();
}
export function agentAiDays() {
  const p = paidState();
  const until = Number(p.tiers.agentAiUntil || 0);
  return until > Date.now() ? Math.ceil((until - Date.now()) / 86400000) : 0;
}
/* اشتراك المتابعة والدعم: ٢٥٠٠ جنيه كل ٣ شهور */
export function instinctActive() {
  const p = paidState();
  return Number(p.tiers.instinctUntil || 0) > Date.now();
}
export function instinctDays() {
  const p = paidState();
  const until = Number(p.tiers.instinctUntil || 0);
  return until > Date.now() ? Math.ceil((until - Date.now()) / 86400000) : 0;
}

export function fullDays() {
  const p = paidState();
  const until = Number(p.tiers.fullUntil || 0);
  return until > Date.now() ? Math.ceil((until - Date.now()) / 86400000) : 0;
}

export function agentLink() {
  return AGENT_LINK;
}

export function voiceUnlocked(name) {
  const p = paidState();
  const until = Number((p.tiers.voices || {})[name] || 0);
  return until > Date.now();
}

export function left(kind) {
  const p = paidState();
  if (kind === 'exam') return examUnlimited() ? Infinity : Math.max(0, FREE_EXAMS - p.exam.n);
  return Math.max(0, FREE_SUMS - p.sum.n);
}

export function bump(kind) {
  const p = paidState();
  if (kind === 'exam') { if (!examUnlimited()) { p.exam.n += 1; } }
  else p.sum.n += 1;
  save();
  return true;
}

function b64urlToBytes(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = t.length % 4 ? '='.repeat(4 - (t.length % 4)) : '';
  const bin = atob(t + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function verifyCode(code) {
  const c = String(code || '').trim().replace(/\s+/g, '');
  const parts = c.split('.');
  if (parts.length !== 3 || parts[0] !== 'AMG1') return { ok: false, why: 'شكل الكود مش صح' };
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1]))); } catch (e) { return { ok: false, why: 'الكود مش مقروء' }; }
  try {
    const key = await crypto.subtle.importKey('jwk', PAID_PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64urlToBytes(parts[2]), new TextEncoder().encode(parts[1]));
    if (!ok) return { ok: false, why: 'الكود مش صحيح' };
  } catch (e) { return { ok: false, why: 'مش قادر أتحقق من الكود' }; }
  const exp = Date.parse(String(payload.exp || ''));
  if (!exp || exp < Date.now()) return { ok: false, why: 'الكود انتهت مدته' };
  if (payload.t !== 'exam' && payload.t !== 'voice' && payload.t !== 'full' && payload.t !== 'agentai' && payload.t !== 'instinct') return { ok: false, why: 'نوع الكود مش معروف' };
  return { ok: true, payload, exp };
}

export async function activate(code) {
  const v = await verifyCode(code);
  if (!v.ok) return v;
  const p = paidState();
  /* الكود الواحد بيتفعّل مرة واحدة بس: قبل كده كان يقدر يلصق نفس الكود عشر مرات
     وياخد عشر شهور بدل شهر */
  const sig = String(code || '').trim().replace(/\s+/g, '').split('.')[2] || '';
  p.used = Array.isArray(p.used) ? p.used : [];
  if (sig && p.used.indexOf(sig) >= 0) return { ok: false, why: 'الكود ده اتحسب قبل كده. لو عندك كود جديد اكتبه.' };
  if (v.payload.t === 'agentai') {
    const base = Math.max(Date.now(), Number(p.tiers.agentAiUntil || 0));
    p.tiers.agentAiUntil = base + 7 * 30 * 24 * 3600 * 1000;
  } else if (v.payload.t === 'instinct') {
    const base = Math.max(Date.now(), Number(p.tiers.instinctUntil || 0));
    p.tiers.instinctUntil = base + 3 * 30 * 24 * 3600 * 1000;
  } else if (v.payload.t === 'full') {
    const base = Math.max(Date.now(), Number(p.tiers.fullUntil || 0));
    p.tiers.fullUntil = base + 30 * 24 * 3600 * 1000;
  } else if (v.payload.t === 'exam') {
    const base = Math.max(Date.now(), Number(p.tiers.examsUntil || 0));
    p.tiers.examsUntil = base + 30 * 24 * 3600 * 1000;
  } else {
    const name = String(v.payload.v || '').trim();
    if (!name) return { ok: false, why: 'الكود مفيهوش اسم الصوت' };
    const base = Math.max(Date.now(), Number(p.tiers.voices[name] || 0));
    p.tiers.voices[name] = base + 30 * 24 * 3600 * 1000;
  }
  if (sig) { p.used.push(sig); if (p.used.length > 60) p.used = p.used.slice(-60); }
  p.lastCode = String(code || '').trim();
  p.lastAt = Date.now();
  save();
  return { ok: true, payload: v.payload };
}

export function tierLine() {
  const p = paidState();
  const out = [];
  if (agentAiActive()) out.push('اشتراك وكيل أمجد AI شغال — باقي ' + agentAiDays() + ' يوم');
  if (instinctActive()) out.push('اشتراك المتابعة والدعم شغال — باقي ' + instinctDays() + ' يوم');
  if (fullActive()) out.push('الاشتراك الكامل شغال — باقي ' + fullDays() + ' يوم');
  if (examUnlimited()) {
    const days = Math.ceil((p.tiers.examsUntil - Date.now()) / 86400000);
    out.push('امتحانات غير محدودة — باقي ' + days + ' يوم');
  } else {
    out.push('امتحانات النهاردة: ' + Math.max(0, FREE_EXAMS - p.exam.n) + ' من ' + FREE_EXAMS);
  }
  const vs = Object.keys(p.tiers.voices || {}).filter((k) => p.tiers.voices[k] > Date.now());
  if (vs.length) out.push('أصوات مفتوحة: ' + vs.join('، '));
  out.push('ملخصات النهاردة: ' + Math.max(0, FREE_SUMS - p.sum.n) + ' من ' + FREE_SUMS);
  return out;
}
