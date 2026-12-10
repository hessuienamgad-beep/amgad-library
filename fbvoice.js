/* Amgad Library 4.16 — صوت فايربيس: مرحلة اختيارية في سلسلة الصوت
   بتشتغل بس لو أمجد فعّلها وسجّل الكود في مشروعه. لو أي حاجة ناقصة بترجع
   فورًا وبنسيب السلسلة تكمل زي ما هي (ترجمة ← صوت الجهاز). */
import { AL, save, render, toast, speak, esc } from './core.js';
import { VOICES_M } from './tts.js';

const CFG = {
  apiKey: 'AIzaSyBqbmVq1G7da01MZ2OMs8tavEkZTUSnr58',
  authDomain: 'amgad66-43ba8.firebaseapp.com',
  projectId: 'amgad66-43ba8',
  storageBucket: 'amgad66-43ba8.firebasestorage.app',
  messagingSenderId: '649433308269',
  appId: '1:649433308269:web:06c692802542a3d520b364',
};

/* الكود اللي بيتسجل في الكونسول. ثابت عشان يفضل هو هو بعد أي تحديث. */
export const FB_TOKEN = '7f2c1a94-3b6d-4e58-9a10-c5d2b84e6f31';

const F = (AL.fbv = AL.fbv || { on: false, ready: false, why: '', busy: false, last: '' });

function token() {
  const t = ((AL.S.settings && AL.S.settings.fbvToken) || '').trim();
  return t || FB_TOKEN;
}

export function fbOn() { return !!(AL.S.settings && AL.S.settings.fbvOn); }

function setWhy(w) { F.why = String(w || ''); }

function arabReason(e) {
  const m = String((e && (e.code || e.message)) || e || '');
  if (/^(off|empty|busy)$/.test(m)) return 'مقفول';
  if (/app.?check|unauthenticated|permission|403|401|debug token|token/i.test(m)) return 'الكود مش متسجل في الكونسول';
  if (/not.?found|404|not enabled|not been used|API/i.test(m)) return 'المشروع مش مفعّل عليه AI Logic';
  if (/network|fetch|Failed to fetch|offline|timeout/i.test(m)) return 'مفيش نت';
  if (/quota|429|resource.?exhausted/i.test(m)) return 'الحصة خلصت على مشروعه';
  if (/unauth|unauthenticat|permission|forbidden|app.?check|token/i.test(m)) return 'فايربيس رفض الطلب: الكود مش متسجل في الكونسول';
  if (/not.?found|404|not enabled|has not been used|SERVICE_DISABLED/i.test(m)) return 'المشروع مش مفعّل عليه AI Logic';
  return 'فايربيس رفض الطلب (' + (m || 'بدون سبب') + '). اتأكد إن AI Logic مفعّل والكود متسجل';
}

let MODS = null;
async function ensure() {
  if (MODS) return MODS;
  const [appM, aiM, acM] = await Promise.all([
    import('./fb/firebase-app.js'),
    import('./fb/firebase-ai.js'),
    import('./fb/firebase-app-check.js'),
  ]);
  const t = token();
  try { window.FIREBASE_APPCHECK_DEBUG_TOKEN = t; self.FIREBASE_APPCHECK_DEBUG_TOKEN = t; } catch (e) {}
  let app = null;
  try {
    const list = appM.getApps ? appM.getApps() : [];
    app = list.find((a) => a && a.name === 'fbv') || null;
  } catch (e) {}
  if (!app) app = appM.initializeApp(CFG, 'fbv');
  try {
    acM.initializeAppCheck(app, {
      provider: new acM.ReCaptchaV3Provider('fbv-debug-only'),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) { /* متسجل قبل كده */ }
  const ai = aiM.getAI(app, { backend: new aiM.GoogleAIBackend() });
  MODS = { app, ai, aiM, acM };
  return MODS;
}

function playBytes(data, mime) {
  const bytes = b64ToBytes(data);
  if (!bytes || !bytes.length) throw new Error('noaudio');
  const wav = (bytes.length > 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46)
    ? bytes
    : wavFromPcm(bytes, (function () { const r = /rate=(\d+)/.exec(mime || ''); return r ? Number(r[1]) : 24000; })());
  const blob = new Blob([wav], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  return new Promise((resolve, reject) => {
    audio.onended = () => { try { URL.revokeObjectURL(url); } catch (e) {} resolve(true); };
    audio.onerror = () => { try { URL.revokeObjectURL(url); } catch (e) {} reject(new Error('play')); };
    const p = audio.play();
    if (p && p.catch) p.catch(reject);
  });
}

export async function fbSpeak(text) {
  const t = String(text || '').trim();
  if (!t) throw new Error('empty');
  if (!fbOn()) throw new Error('off');
  if (F.busy) throw new Error('busy');
  F.busy = true;
  try {
    const m = await ensure();
    const gen = m.aiM.getGenerativeModel(m.ai, {
      model: 'gemini-3.8-flash-tts',
      generationConfig: {
        responseModalities: [m.aiM.ResponseModality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Gacrux' } } },
      },
    });
    const res = await gen.generateContent({ contents: [{ role: 'user', parts: [{ text: t }] }] });
    const r = (res && res.response) || res;
    const parts = ((((r || {}).candidates || [])[0] || {}).content || {}).parts || [];
    let got = null;
    for (const p of parts) {
      const d = p.inlineData || p.inline_data;
      if (d && d.data) { got = d; break; }
    }
    if (!got) throw new Error('noaudio');
    F.ready = true; setWhy('');
    await playBytes(got.data, got.mimeType || got.mime_type || '');
    return true;
  } catch (e) {
    F.ready = false;
    F.raw = String((e && (e.code || e.message || e)) || '');
    setWhy(arabReason(e));
    throw e;
  } finally {
    F.busy = false;
  }
}

/* ---------- الشاشة ---------- */
export function fbvCard() {
  const on = fbOn();
  const t = token();
  const st = !on ? 'مقفول' : (F.why || (F.ready ? 'مفعّل وجاهز' : 'مفعّل، محتاج الكود يتسجل في الكونسول'));
  return `<div class="section-title"><i class="bar"></i>صوت فايربيس</div>
  <div class="card stack">
    <p class="muted small">طريق تاني لصوت جوجل، بيشتغل على مشروع فايربيس بتاعك. مش أحسن من الصوت اللي عندك دلوقتي، بس بياخد من حصة مشروعك.</p>
    <div class="row"><b class="grow">الحالة: ${esc(st)}</b>
      <button class="btn sm ${on ? 'soft' : 'primary'}" data-act="fbv:toggle" aria-pressed="${on ? 'true' : 'false'}">${on ? 'اقفله' : 'فعّله'}</button></div>
    ${on ? `
    <div class="field"><label for="fbvCode">الكود اللي تحطه في الكونسول</label>
      <div class="row"><code id="fbvCode" class="grow" style="direction:ltr;text-align:left;font-size:15px;word-break:break-all">${esc(t)}</code></div>
      <div class="row"><button class="btn sm" data-act="fbv:copy">انسخ الكود</button>
        <button class="btn sm" data-act="fbv:say">اسمع الكود</button></div>
      <p class="muted tiny">الخطوات بالتفصيل جاتلك على واتساب. الخلاصة: افتح لوحة فايربيس بتاعتك، وروح لقسم التحقق من التطبيق، وضيف الكود اللي فوق، وسمّيه «موبايلي»، واحفظ. وبعدين اضغط «جرّب الصوت».</p>
    </div>
    <div class="field"><label for="fbvTok">أو حط كود عملته في الكونسول</label>
      <input id="fbvTok" type="text" dir="ltr" value="${esc((AL.S.settings && AL.S.settings.fbvToken) || '')}" aria-label="كود فايربيس" placeholder="الصق الكود هنا" />
      <button class="btn sm" data-act="fbv:save">احفظ الكود</button></div>
    <button class="btn primary wide" data-act="fbv:test">جرّب الصوت</button>` : ''}
    <div class="section-title" style="margin:10px 0 0"><i class="bar"></i>مكتبة أصوات فايربيس (${VOICES_M.length})</div>
    <p class="muted tiny">دوس على أي صوت: بيشتغل على طول من مشروع فايربيس بتاعك، والتطبيق يقول «ده صوت كذا» ويسمّعك جملة بيه. لو فايربيس مش جاهز بيرجع لصوت التطبيق العادي.</p>
    <div class="row wrap" id="fbLib">
      ${VOICES_M.map(([n, d]) => `<button class="btn sm ${(AL.S.settings && AL.S.settings.gemVoice) === n ? 'primary' : ''}" data-act="fbv:pick:${esc(n)}" aria-label="${esc(d)}">${esc(String(d).split(' — ')[0])}</button>`).join('')}
    </div>
  </div>`;
}

/* اختيار صوت من قايمة فايربيس: بيتفعّل على طول وبيتسمّع من فايربيس نفسه */
AL.acts['fbv:pick'] = async (name) => {
  const v = String(name || '').trim();
  if (!v) return;
  AL.S.settings.gemVoice = v;
  AL.S.settings.voiceSource = 'gemini';
  AL.S.settings.fbvOn = true;
  save(); render();
  const label = (VOICES_M.filter(([n]) => n === v)[0] || ['', v])[1];
  toast('الصوت: ' + label);
  /* بنسمّعه من فايربيس نفسه؛ لو مش جاهز بنرجع لصوت التطبيق العادي بدل السكوت */
  try { await fbSpeak('ده صوت فايربيس. لو سمعتني كده يبقى شغال.'); }
  catch (e) { speak('ده صوت ' + String(label).split(' — ')[0] + '. فايربيس مش جاهز دلوقتي فبسمّعك بصوت التطبيق.'); }
};

AL.acts['fbv:toggle'] = () => {
  AL.S.settings.fbvOn = !AL.S.settings.fbvOn;
  F.ready = false; setWhy('');
  save();
  speak(AL.S.settings.fbvOn
    ? 'صوت فايربيس اتفعّل. لو الكود مش متسجل، الصوت هيكمل على الترتيب العادي.'
    : 'صوت فايربيس اتقفل. الصوت رجع للسلسلة العادية.');
  render();
};
AL.acts['fbv:copy'] = () => {
  const t = token();
  try {
    if (AL.N && AL.N.copyText) { AL.N.copyText(t); toast('اتنسخ'); speak('الكود اتنسخ.'); return; }
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = t; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
    toast('اتنسخ'); speak('الكود اتنسخ.');
  } catch (e) { toast('مقدرتش أنسخ'); speak('مقدرتش أنسخ. الكود مكتوب على الشاشة.'); }
};
AL.acts['fbv:say'] = () => speak(token().split('').join(' '));
AL.acts['fbv:save'] = () => {
  const el = document.getElementById('fbvTok');
  AL.S.settings.fbvToken = el ? String(el.value || '').trim() : '';
  F.ready = false; setWhy('');
  save();
  speak(AL.S.settings.fbvToken ? 'الكود اتحفظ. اضغط جرّب الصوت.' : 'مسحت الكود. هنستخدم الكود الافتراضي.');
  render();
};
AL.acts['fbv:test'] = async () => {
  toast('بجرب…');
  speak('بجرب صوت فايربيس.');
  try {
    await fbSpeak('صوت فايربيس شغال. أهلاً يا أمجد.');
    toast('صوت فايربيس شغال');
    speak('تمام. صوت فايربيس شغال.');
  } catch (e) {
    const why = arabReason(e);
    toast(why);
    speak(why + '. الصوت هيفضل شغال على الترتيب العادي.');
  }
  render();
};

/* أدوات صغيرة (نفس اللي في tts.js) */
function b64ToBytes(b64) {
  const s = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function wavFromPcm(pcm, rate) {
  const len = pcm.length;
  const buf = new ArrayBuffer(44 + len);
  const v = new DataView(buf);
  const wr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  wr(0, 'RIFF'); v.setUint32(4, 36 + len, true); wr(8, 'WAVE'); wr(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); wr(36, 'data'); v.setUint32(40, len, true);
  new Uint8Array(buf, 44).set(pcm);
  return new Uint8Array(buf);
}
