/* Amgad Library 4.16 — أصوات جوجل (Gemini TTS) من Firebase AI Logic، والرجوع لصوت الجهاز */
import { AL, save, toast, speak, deviceSpeak, voiceFail } from './core.js';
import { CFG } from './cloud.js';
import { APP_KEY, glKeys as glKeysAll, viaWorker } from './ai.js';
import { fbSpeak } from './fbvoice.js';

/* الأصوات الـ٣٠ المتاحة فعلاً في جوجل، بأسماءها الحقيقية وطابع كل صوت */
export const VOICES = [
  ['Kore', 'نسائي دافي — هادية ومريحة'],
  ['Sulafat', 'نسائي دافي — حنون'],
  ['Aoede', 'نسائي شابة — خفيفة'],
  ['Leda', 'نسائي شابة — حيوية'],
  ['Callirrhoe', 'نسائي هادية — راسية'],
  ['Autonoe', 'نسائي مشرقة — مبسوطة'],
  ['Despina', 'نسائي ناعمة — هادية'],
  ['Erinome', 'نسائي واضحة — بتشرح كويس'],
  ['Laomedeia', 'نسائي حيوية — سريعة'],
  ['Achernar', 'نسائي ناعمة — دافية'],
  ['Vindemiatrix', 'نسائي لطيفة — ودودة'],
  ['Pulcherrima', 'نسائي مباشرة — واثقة'],
  ['Zephyr', 'نسائي مشرقة — منعشة'],
  ['Umbriel', 'نسائي هادية — عميقة شوية'],
  ['Algieba', 'نسائي ناعمة — بتقرأ بهدوء'],
  ['Sadachbia', 'نسائي مفعمة — متحمسة'],
  ['Puck', 'رجالي حيوي — نشيط'],
  ['Charon', 'رجالي عميق — معلوماتي'],
  ['Fenrir', 'رجالي متحمس — قوي'],
  ['Orus', 'رجالي راسخ — واثق'],
  ['Enceladus', 'رجالي هامس — نفسي'],
  ['Iapetus', 'رجالي واضح — بيشرح'],
  ['Algenib', 'رجالي أجش — عميق'],
  ['Rasalgethi', 'رجالي عميق — معلوماتي'],
  ['Alnilam', 'رجالي راسخ — هادي'],
  ['Schedar', 'رجالي متوازن — طبيعي'],
  ['Gacrux', 'رجالي ناضج — دافي'],
  ['Achird', 'رجالي ودود — قريب'],
  ['Zubenelgenubi', 'رجالي عفوي — بسيط'],
  ['Sadaltager', 'رجالي واسع المعرفة — بيحكي'],
];

/* نوع كل صوت (رجالي/نسائي) — مأخوذ من وصف الصوت نفسه في القايمة، مش تخمين */
export const VOICE_GENDER = VOICES.reduce((m, [n, d]) => { m[n] = String(d).indexOf('رجالي') === 0 ? 'm' : 'f'; return m; }, {});
export const VOICES_M = VOICES.filter(([n]) => VOICE_GENDER[n] === 'm');
export const VOICES_F = VOICES.filter(([n]) => VOICE_GENDER[n] === 'f');

/* اللهجات: كل لهجة بتتغير باختيار الصوت، مش بكلام بنبعته للموديل */
export const DIALECTS = [
  ['eg', 'مصري (القاهرة)'],
  ['alex', 'إسكندراني'],
  ['beh', 'بحيري'],
  ['said', 'صعيدي'],
  ['sy', 'سوري'],
  ['iq', 'عراقي'],
  ['gulf', 'خليجي'],
  ['fusha', 'عربي فصيح'],
];

/* بالترتيب: الأسرع الأول، وكل موديل ليه حصة يومية لوحده فبنلف بينهم */
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'];
/* الطرق اللي رجعت 429 بنسيبها شوية بدل ما نضيع وقت في كل رد */
const TTS_DOWN = {};
const TTS_DOWN_MS = 10 * 60 * 1000;

/* اللهجة بتتغير بنبرة الصوت، مش بكلام بنقوله للموديل */
export const DIALECT_VOICE = {
  eg: 'Charon', alex: 'Iapetus', beh: 'Schedar', said: 'Alnilam',
  sy: 'Zubenelgenubi', iq: 'Algenib', gulf: 'Achird', fusha: 'Rasalgethi',
};

export function voiceForDialect() {
  const d = AL.S.settings.dialect || 'eg';
  const cur = AL.S.settings.gemVoice || '';
  if (cur) return cur;
  return DIALECT_VOICE[d] || 'Charon';
}

/* كل مفتاح بياخد حصة يومية لوحده، فبنلف على كل المفاتيح وكل الموديلات قبل ما نستسلم */
const TTS_EXTRA_KEYS = [];

function glKeys() {
  const out = [];
  for (const k of glKeysAll()) { const kk = String(k || '').trim(); if (kk && !out.includes(kk)) out.push(kk); }
  for (const k of TTS_EXTRA_KEYS) { const kk = String(k || '').trim(); if (kk && !out.includes(kk)) out.push(kk); }
  return out;
}

function routesFor(model) {
  const out = [];
  const ks = glKeys();
  ks.forEach((k, i) => {
    const raw = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(k)}`;
    out.push({ id: model + '|gl' + i, url: viaWorker(raw) });
  });
  /* من غير مفتاح في التطبيق: السيرفر هو اللي بيكلم جوجل */
  if (!ks.length) {
    const raw = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=`;
    const wu = viaWorker(raw);
    if (wu !== raw) out.push({ id: model + '|w', url: wu });
  }
  if (CFG.apiKey) out.push({ id: model + '|fb', url: `https://firebasevertexai.googleapis.com/v1beta/projects/${CFG.projectId}/models/${model}:generateContent?key=${encodeURIComponent(CFG.apiKey)}` });
  return out;
}

/* لو جوجل قالت «جرّب بعد كذا» بنقرا المدة ونستناها بدل ما نضرب الطلب كل شوية */
export function retryHint(text) {
  const t = String(text || '');
  let sec = 0;
  const h = /retry in\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?/i.exec(t);
  if (h && (h[1] || h[2] || h[3])) sec = (Number(h[1] || 0) * 3600) + (Number(h[2] || 0) * 60) + Number(h[3] || 0);
  const daily = /per day limit|daily limit/i.test(t);
  const free = /free_tier|Free Tier/i.test(t);
  return { sec: sec, daily: daily, free: free };
}

function postRaw(url, body, ms) {
  return new Promise((resolve, reject) => {
    const fail = (status, txt) => {
      const e = new Error('http' + status);
      try { const h = retryHint(txt); e.retrySec = h.sec; e.daily = h.daily; e.free = h.free; } catch (x) {}
      reject(e);
    };
    if (AL.N && AL.N.gemPost) {
      const id = 't' + Math.random().toString(36).slice(2);
      AL.gemWait = AL.gemWait || {};
      const timer = setTimeout(() => { delete AL.gemWait[id]; reject(new Error('timeout')); }, (ms || 25000));
      AL.gemWait[id] = (status, t) => {
        clearTimeout(timer);
        if (status === 200) resolve(t); else fail(status, t);
      };
      try { AL.N.gemPost(url, '', body, id); } catch (e) { clearTimeout(timer); delete AL.gemWait[id]; reject(e); }
      return;
    }
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
      .then((r) => r.text().then((t) => (r.ok ? resolve(t) : fail(r.status, t))))
      .catch(reject);
  });
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function wavFromPcm(bytes, rate) {
  const n = bytes.length;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n, true); ws(8, 'WAVE');
  ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate || 24000, true); v.setUint32(28, (rate || 24000) * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).set(bytes);
  return buf;
}

let current = null;

function stopAudio() {
  try { if (current) { current.pause(); current.src = ''; current = null; } } catch (e) {}
}

export function stopAll() {
  stopAudio();
  try { if (AL.N && AL.N.stopSpeaking) AL.N.stopSpeaking(); } catch (e) {}
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
}

async function synth(text, voice, model, url) {
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
    },
  });
  const raw = await postRaw(url, body, 25000);
  const j = JSON.parse(raw);
  const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  for (const p of parts) {
    const d = p.inlineData || p.inline_data;
    if (d && d.data) return { data: d.data, mime: d.mimeType || d.mime_type || '' };
  }
  throw new Error('noaudio');
}

/* التشغيل مبيبقاش ناجح غير لما الصوت يبدأ فعلاً (onplaying).
   قبل كده كنا بنعتبره ناجح لو play() قبلت، وده كان بيخلينا ساكتين من غير ما نعرف */
function playOnce(audio) {
  return new Promise((resolve, reject) => {
    let done = false, started = false;
    const fin = (fn, v) => { if (done) return; done = true; clearTimeout(t); fn(v); };
    const t = setTimeout(() => { if (!started) fin(reject, new Error('silent')); }, 1500);
    audio.onplaying = () => {
      started = true;
      try { if (window.onTtsStart) window.onTtsStart('audio'); } catch (e) {}
    };
    audio.onended = () => fin(resolve, true);
    audio.onerror = () => fin(reject, new Error('play'));
    let pr = null;
    try { pr = audio.play(); } catch (e) { fin(reject, new Error('play')); }
    if (pr && pr.catch) pr.catch(() => fin(reject, new Error('play')));
  });
}

async function playGemini(text, voiceOverride) {
  const voice = voiceOverride || voiceForDialect();
  let last = null;
  let tried = 0;
  for (const m of TTS_MODELS) {
    for (const rt of routesFor(m)) {
      const rk = rt.id;
      if (TTS_DOWN[rk] && Date.now() < TTS_DOWN[rk]) continue;
      tried++;
      try {
        const r = await synth(text, voice, m, rt.url);
        const bytes = b64ToBytes(r.data);
        let blob;
        if (bytes.length > 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
          blob = new Blob([bytes], { type: 'audio/wav' });
        } else {
          const rate = /rate=(\d+)/.exec(r.mime || '');
          blob = new Blob([wavFromPcm(bytes, rate ? Number(rate[1]) : 24000)], { type: 'audio/wav' });
        }
        const objUrl = URL.createObjectURL(blob);
        let audio = boostAudio(objUrl);
        current = audio;
        try {
          await playOnce(audio);
        } catch (e) {
          /* لو التشغيل اترفض (سياق صوت مقفول أو تشغيل تلقائي ممنوع)، بنجرب عادي */
          audio = new Audio(objUrl);
          current = audio;
          await playOnce(audio);
        }
        try { URL.revokeObjectURL(objUrl); } catch (e) {}
        if (current === audio) current = null;
        return true;
      } catch (e) {
        last = e;
        /* 429 معناها الحصة اليومية خلصت على الطريق ده: نسيبها شوية ونروح للي بعده.
           ولو جوجل قالت «جرّب بعد كذا» بنستنى المدة اللي قالتها بالظبط */
        if (/http429/.test(String(e && e.message))) {
          const sec = Number(e && e.retrySec) || 0;
          const wait = sec > 0 ? Math.min(sec, 18 * 3600) : TTS_DOWN_MS / 1000;
          TTS_DOWN[rk] = Date.now() + (wait * 1000);
          if (sec > 0) {
            AL.ttsQuota = { at: Date.now(), until: Date.now() + (wait * 1000), model: m, free: !!(e && e.free), daily: !!(e && e.daily) };
            try { save(); } catch (x) {}
          }
        }
      }
    }
  }
  /* لو كل الطرق كانت مقفولة من قبل ما نحاول، صوت الجهاز على طول من غير انتظار */
  if (!tried) throw new Error('http429');
  throw last || new Error('tts');
}

/* ---------- صوت جوجل من غير مفتاح: الطبقة الوسطى ---------- */
const GT_CHUNK = 190;
const GT_DOWN = { until: 0 };

export function gtChunks(text) {
  const out = [];
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  while (s.length > GT_CHUNK) {
    let cut = s.lastIndexOf(' ', GT_CHUNK);
    if (cut < 80) cut = s.lastIndexOf('،', GT_CHUNK);
    if (cut < 80) cut = GT_CHUNK;
    const piece = s.slice(0, cut).trim();
    if (piece) out.push(piece);
    s = s.slice(cut).trim();
  }
  if (s) out.push(s);
  return out;
}

function gtUrl(part) {
  return 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=' + encodeURIComponent(part);
}


/* ---------- صوت أعلى من غير ما نلمس شريط الصوت ---------- */
/* بنمرر الصوت على GainNode + محدّد ذروة، فاللي بيتكلم أعلى فعليًا
   من غير ما يقطع (clipping). لو Web Audio مش متاح بنرجع لـ Audio عادي. */
let AC = null;
let AC_GAIN = 1.9;
let AC_BLOCKED = false;

/* فتح الصوت: المتصفح جوه التطبيق بيمنع تشغيل الصوت قبل أول لمسة،
   وأي صوت بيتبعت على سياق مقفول بيفضل ساكت تمامًا. بنفتح السياق عند أول لمسة */
export function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!AC) AC = new Ctx();
    if (AC.state === 'suspended') AC.resume();
    AC_BLOCKED = AC.state !== 'running';
  } catch (e) { AC_BLOCKED = true; }
}
/* بنفتح سياق الصوت من أول لحظة في التطبيق (حتى على شاشة الدخول)، وبنجهّز عنصر
   صوت صامت صغير: أول لمسة في أي مكان بتخلي الصوت جاهز قبل ما يوصل لـAI أو اللايف */
try { const Ctx0 = window.AudioContext || window.webkitAudioContext; if (Ctx0 && !AC) AC = new Ctx0(); } catch (e) {}
export function primeAudio() {
  try {
    unlockAudio();
    if (AC && AC.state === 'running') {
      const b = AC.createBuffer(1, 1, 22050);
      const src = AC.createBufferSource();
      src.buffer = b; src.connect(AC.destination); src.start(0);
    }
    /* عنصر صوت صامت كمان: بيفتح مسار التشغيل العادي (مش Web Audio) */
    const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=');
    a.volume = 0.01;
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => {});
    setTimeout(() => { try { a.pause(); } catch (e) {} }, 120);
  } catch (e) {}
}
try {
  ['pointerdown', 'touchstart', 'keydown', 'click', 'focusin'].forEach((ev) => {
    document.addEventListener(ev, () => { unlockAudio(); primeAudio(); }, { passive: true });
  });
} catch (e) {}

function boostAudio(url) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return new Audio(url);
    if (!AC) AC = new Ctx();
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    /* السياق مقفول = الصوت هيبقى ساكت. بنشغّل عادي من غير مضخم بدل ما يبان إن التطبيق باظ */
    if (AC.state !== 'running') { AC_BLOCKED = true; return new Audio(url); }
    AC_BLOCKED = false;
    const el = new Audio(url);
    el.crossOrigin = 'anonymous';
    const src = AC.createMediaElementSource(el);
    const gain = AC.createGain();
    gain.gain.value = AC_GAIN;
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -3;
    comp.knee.value = 6;
    comp.ratio.value = 12;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;
    src.connect(gain);
    gain.connect(comp);
    comp.connect(AC.destination);
    return el;
  } catch (e) {
    AC_BLOCKED = true;
    return new Audio(url);
  }
}
export function audioBlocked() { return AC_BLOCKED; }
export function setBoost(v) {
  const n = Number(v);
  AC_GAIN = isFinite(n) && n >= 1 && n <= 3 ? n : 1.9;
  return AC_GAIN;
}
export function getBoost() { return AC_GAIN; }

export function playTranslate(text) {
  const parts = gtChunks(text);
  if (!parts.length) return Promise.reject(new Error('empty'));
  if (GT_DOWN.until && Date.now() < GT_DOWN.until) return Promise.reject(new Error('http429'));
  return new Promise((resolve, reject) => {
    let i = 0;
    const next = () => {
      if (i >= parts.length) { current = null; resolve(true); return; }
      const audio = boostAudio(gtUrl(parts[i]));
      current = audio;
      i++;
      let settled = false;
      let started = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        GT_DOWN.until = Date.now() + TTS_DOWN_MS;
        reject(new Error('gtfail'));
      };
      /* نفس القاعدة: لازم الصوت يبدأ فعلاً، وإلا بنعتبره فشل ونروح لصوت الجهاز */
      const startTimer = setTimeout(() => { if (!started && !settled) fail(); }, 1500);
      audio.onplaying = () => {
        started = true;
        clearTimeout(startTimer);
        try { if (window.onTtsStart) window.onTtsStart('gt'); } catch (e) {}
      };
      audio.onended = () => { if (settled) return; settled = true; next(); };
      audio.onerror = fail;
      try {
        const pr = audio.play();
        if (pr && pr.catch) pr.catch(fail);
      } catch (e) { fail(); }
      /* لو الملف مفتحش في وقت معقول نعتبره فشل */
      setTimeout(() => { if (!settled && (!audio.duration || audio.currentTime === 0)) fail(); }, 6000);
    };
    next();
  });
}

/* الترتيب اللي أمجد اختاره:
   1) صوت جوجل ترجمة  2) طارق = صوت جوجل العربي على الجهاز (من غير نت ومن غير حد)  3) سكوت.
   صوت جيميني بيشتغل بس لو هو اختاره من الإعدادات. */
/* تجربة صوت قبل الاختيار: بيسمّع جملة قصيرة بالصوت المطلوب بس */
export async function previewVoice(text, voiceName) {
  const t = String(text || 'اللهم صل على محمد.');
  const v = String(voiceName || '').trim();
  if (!v) return false;
  try {
    await playGemini(t, v);
    return true;
  } catch (e) {
    try { deviceSpeak(t); return true; } catch (x) { return false; }
  }
}

/* الحصة اليومية خلصت: بنقولها بالكلام والكتابة مرة واحدة، ومعاها طريق الترقية.
   مكانش صح إن الصوت يقع ساكت من غير ما أمجد يعرف السبب. */
export function quotaNote() {
  /* على شاشات الدخول والتسجيل مفيش صوت أصلاً، فمفيش رسالة حصة تتقال هناك */
  if (!AL.signedIn) return false;
  const q = AL.ttsQuota;
  if (!q || !q.daily) return false;
  if (AL.ttsQuotaSaid && AL.ttsQuotaSaid >= q.at) return false;
  AL.ttsQuotaSaid = q.at;
  const msg = 'خلصت حصة صوت جوجل المجانية النهاردة، عشرة طلبات في اليوم. هكمل بصوت تاني عادي. لو عايز صوت جوجل من غير حد يومي، افتح الإعدادات واشترك.';
  AL.lastQuotaNote = msg;
  try { if (AL.N && AL.N.vibrate) AL.N.vibrate(180); } catch (e) {}
  try { toast('حصة صوت جوجل خلصت النهاردة'); } catch (e) {}
  try { deviceSpeak(msg); } catch (e) {}
  return true;
}

export function speakHook(text, opts) {
  const t = String(text || '');
  if (!t) return true;
  AL.lastSpoken = t;
  const mode = (AL.S.settings && AL.S.settings.voiceSource) || 'translate';
  const done = (id) => { try { if (window.onTtsDone) window.onTtsDone(id); } catch (e) {} };
  const tarek = () => { try { deviceSpeak(t, opts); } catch (e) { done('none'); } };

  /* صوت جوجل الجميل: الأساسي. لو الحصة اليومية خلصت أو النت قطع، بنرجع لصوت الجهاز
     لوحدنا من غير ما نسأله، والصوت مبيقفش أبداً */
  if (mode === 'gemini') {
    /* السلسلة: جوجل الجميل ← صوت فايربيس ← صوت جوجل الترجمة ← صوت الجهاز ← الصدق.
       كلها لوحدها من غير سؤال ومن غير ما الصوت يقف */
    AL.lastVoice = 'gem';
    playGemini(t).then(() => done('gem')).catch(() => {
      try { quotaNote(); } catch (e) {}
      /* المرحلة الجديدة: صوت فايربيس، بس لو أمجد فعّلها وسجّل الكود.
         لو أي حاجة ناقصة بترجع فورًا وبنسيب السلسلة تكمل زي ما هي. */
      const fb = (AL.S.settings && AL.S.settings.fbvOn && fbSpeak) ? fbSpeak(t) : Promise.reject(new Error('off'));
      fb.then(() => { AL.lastVoice = 'fb'; done('fb'); }).catch(() => {
        /* صوت الجهاز الرجالي قبل الترجمة: أمجد عايز صوت رجالي دايماً */
        AL.lastVoice = 'device';
        const viaDevice = () => {
          try {
            if (AL.N && AL.N.maleVoiceName) {
              const mv = AL.N.maleVoiceName();
              if (mv && AL.N.setVoice) AL.N.setVoice(mv);
            }
          } catch (e) {}
          tarek();
          try {
            if (!(AL.N && AL.N.speak) && 'speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(t));
          } catch (e) {}
        };
        if (AL.N && AL.N.speak) { viaDevice(); return; }
        /* مفيش صوت جهاز؟ ساعتها صوت الترجمة، وبعده الصدق: بنقولها كتابة وكلام */
        AL.lastVoice = 'gt';
        playTranslate(t).then(() => done('gt')).catch(() => { viaDevice(); setTimeout(() => { try { voiceFail(); } catch (e) {} }, 1200); });
      });
    });
    return true;
  }

  /* صوت الجهاز: مجاني، من غير نت، ومن غير أي حد أقصى */
  if (mode !== 'translate') { AL.lastVoice = 'device'; tarek(); return true; }

  /* صوت جوجل الترجمة: نبرته أوضح بس محتاج نت، ولو وقع بنرجع لصوت الجهاز */
  AL.lastVoice = 'gt';
  playTranslate(t).then(() => done('gt')).catch(() => { AL.lastVoice = 'device'; tarek(); });
  return true;
}

/* «جرّب الصوت» بيمسح علامة «وقع» عشان التجربة تجرب من الأول */
export function resetVoiceDown() {
  for (const k of Object.keys(TTS_DOWN)) delete TTS_DOWN[k];
  GT_DOWN.until = 0;
}

export function testVoice() {
  const t = 'هلا بيك يا صاحبي. الصوت ده عاجبك؟';
  stopAudio();
  resetVoiceDown();
  const mode = (AL.S.settings && AL.S.settings.voiceSource) || 'translate';
  const dev = () => { try { if (AL.N && AL.N.speak) { AL.N.speak(t, AL.S.settings.rate || 1); return; } } catch (e) {} deviceSpeak(t); };
  if (mode === 'gemini') { playGemini(t).catch(() => { dev(); }); return; }
  if (mode === 'translate') { playTranslate(t).catch(dev); return; }
  dev();
}

/* ---------- آية ختام الدرس ----------
   بتتقال مرة واحدة بعد ما صوت الدرس يخلص، بصوت جيميني رجالي.
   لو جيميني مش متاح، مبنقولش حاجة (صوت الدرس نفسه مش بيتأثر). */
const CLOSING_TEXT = 'اللهم صل على محمد';
const CLOSING_VOICES = ['Orus', 'Charon', 'Iapetus', 'Fenrir', 'Puck'];
export function sayClosing() {
  if (AL.closingDone) return;
  AL.closingDone = true;
  const pick = String((AL.S.settings && AL.S.settings.closeVoice) || 'Charon');
  const list = CLOSING_VOICES.indexOf(pick) >= 0 ? [pick] : CLOSING_VOICES;
  let i = 0;
  const tryNext = () => {
    if (i >= list.length) {
      /* لو جيميني كله مش متاح، بنقولها بصوت الجهاز عشان اللحظة متضيعش */
      try { deviceSpeak(CLOSING_TEXT); } catch (e) {}
      return;
    }
    const v = list[i++];
    playGemini(CLOSING_TEXT, v).catch(tryNext);
  };
  tryNext();
}
export function startLesson() { AL.closingDone = false; }

AL.speakHook = speakHook;
AL.stopHook = stopAll;
