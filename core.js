/* Amgad Library 4.16 — core: state, storage, shell, navigation, welcome + account + theme */
export const AL = {
  N: window.AmgadNative || null,
  S: null,
  screens: {},
  after: {},
  acts: {},
  tts: 'init',
  listening: false,
  live: { on: false, listening: false, turns: [] },
  exam: { qs: [], answers: {}, bookId: '', submitted: false, result: null },
  cards: { items: [], i: 0, open: false },
  reader: { page: 0 },
  draft: '',
  focus: '',
};

const KEY = 'amgad.v13';
const KEYKEY = 'amgad.key';
const KEY2KEY = 'amgad.key2';
try { window.AL = AL; } catch (e) {}

export function defaults() {
  return {
    user: { name: '', photo: '' },
    books: [],
    notes: [],
    results: [],
    chat: [],
    chats: [],
    settings: { rate: 1, voice: '', key: '', gemKey: '', theme: 'dark', gemVoice: '', gemGender: '', dialect: 'eg', voiceSource: 'gemini', fbvOn: false, fbvToken: '', engines: ['جوجل', 'بينج', 'دَك دَك جو'] },
    plan: { running: false, left: 25 * 60, mode: 'focus' },
    seen: {},
    acct: { email: '', uid: '', anon: false },
    screen: 'home',
    sums: [],
    pos: { bookId: '', page: 0, updatedAt: 0 },
    cards: { bookId: '', items: [], i: 0, open: false, updatedAt: 0 },
    examDraft: { bookId: '', qs: [], answers: {}, submitted: false, updatedAt: 0 },
    bookPos: {},
    tomb: { books: {}, notes: {}, results: {}, sums: {} },
    sync: { sent: {}, lastAt: 0 },
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    AL.S = raw ? Object.assign(defaults(), JSON.parse(raw)) : defaults();
  } catch (e) { AL.S = defaults(); }
  if (!AL.S.books) AL.S.books = [];
  const d = defaults();
  for (const k of ['sums', 'tomb', 'sync', 'pos', 'bookPos', 'cards', 'examDraft']) {
    if (!AL.S[k] || typeof AL.S[k] !== 'object') AL.S[k] = d[k];
  }
  if (!Array.isArray(AL.S.notes)) AL.S.notes = [];
  if (!Array.isArray(AL.S.results)) AL.S.results = [];
  if (!Array.isArray(AL.S.sums)) AL.S.sums = [];
  for (const k of Object.keys(d.tomb)) if (!AL.S.tomb[k]) AL.S.tomb[k] = {};
  if (!AL.S.sync || !AL.S.sync.sent) AL.S.sync = { sent: {}, lastAt: 0 };
  if (!AL.S.acct || typeof AL.S.acct !== 'object') AL.S.acct = { email: '', uid: '', anon: false };
  if (!AL.S.user || typeof AL.S.user !== 'object') AL.S.user = { name: '', photo: '' };
  if (typeof AL.S.user.photo !== 'string') AL.S.user.photo = '';
  if (!AL.S.settings || typeof AL.S.settings !== 'object') AL.S.settings = defaults().settings;
  try { const kk = localStorage.getItem(KEYKEY); if (kk) AL.S.settings.key = kk; } catch (e) {}
  if (AL.S.settings.theme !== 'light') AL.S.settings.theme = 'dark';
  /* ترحيل v90: صوت جوجل الجميل رجع هو الأساسي، والمصري هو اللهجة الأساسية */
  if (!AL.S.settings.v90) {
    AL.S.settings.voiceSource = 'gemini';
    AL.S.settings.dialect = 'eg';
    AL.S.settings.gemVoice = '';
    AL.S.settings.v90 = true;
  }
  /* ترحيل v99: صوت جوجل الجميل الرجالي هو الأساسي، وبعده صوت جهاز رجالي، والترجمة آخر حل */
  if (!AL.S.settings.v99voice) {
    AL.S.settings.voiceSource = 'gemini';
    AL.S.settings.v98voice = true;
    AL.S.settings.v99voice = true;
  }
  /* ترحيل بسيط: الملاحظات القديمة من غير معرّف */
  AL.S.notes.forEach((n, i) => { if (!n.id) n.id = 'n' + (n.at || Date.now()) + i; });
  AL.S.results.forEach((r, i) => { if (!r.id) r.id = 'r' + (r.at || Date.now()) + i; });
  /* الصوت اللي اختاره من أصوات الجهاز يترجع تلقائي بعد ما التطبيق يفتح */
  if (AL.S.settings.devVoice) {
    const dv = AL.S.settings.devVoice;
    setTimeout(() => { try { if (AL.N && AL.N.setVoice) AL.N.setVoice(dv); } catch (e) {} }, 1200);
  }
  /* ربط الحالة المحفوظة بالواجهة */
  AL.cards = AL.S.cards;
  AL.reader = AL.S.pos;
  AL.exam = AL.S.examDraft;
}
export function save() {
  try { if (AL.S && AL.S.settings && AL.S.settings.key) localStorage.setItem(KEYKEY, AL.S.settings.key); } catch (e) {}
  try { localStorage.setItem(KEY, JSON.stringify(AL.S)); }
  catch (e) { toast('مساحة التخزين على الجهاز اتملأت. امسح كتاب قديم.'); }
  try { if (AL.saveHook) AL.saveHook(); } catch (e) {}
}

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function toast(msg, ms = 1900) {
  /* الرسالة بتظهر في سطر العنوان، مش فوق أي زرار أو صف */
  const sub = document.querySelector('.appbar .sub');
  if (sub) {
    if (!sub.dataset.orig) sub.dataset.orig = sub.textContent || '';
    const short = String(msg || '');
    sub.textContent = short.length > 70 ? short.slice(0, 68) + '…' : short;
    sub.title = short;
    sub.classList.add('saying');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      if (sub.dataset.orig) sub.textContent = sub.dataset.orig;
      sub.classList.remove('saying');
    }, ms);
    return;
  }
  /* على شاشات الدخول الرسالة بتتكتب في سطر الحالة اللي جوه الشاشة، مش فوق الأزرار */
  const gateLine = document.getElementById('fgtMsg') || document.getElementById('acctMsg');
  if (document.querySelector('.gate') && gateLine) {
    /* الرسالة المهمة بتقعد في مكانها، وأي رسالة تانية بتستنى دورها */
    if (Date.now() < (toast._lock || 0)) return;
    gateLine.textContent = msg;
    toast._lock = Date.now() + ms + 400;
    clearTimeout(toast._g);
    toast._g = setTimeout(() => { if (gateLine.textContent === msg) gateLine.textContent = ''; }, ms + 600);
    return;
  }
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.style.top = 'auto';
  t.style.bottom = '28px';
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), ms);
}

export function tombAdd(kind, id) {
  if (!AL.S.tomb) AL.S.tomb = {};
  if (!AL.S.tomb[kind]) AL.S.tomb[kind] = {};
  AL.S.tomb[kind][id] = Date.now();
}

export function go(screen) {
  AL.S.screen = screen;
  save();
  render();
  window.scrollTo(0, 0);
  try { const mm = document.getElementById('main'); if (mm) mm.scrollTop = 0; } catch (e) {}
}

/* ---------- native bridge wrappers ---------- */
export function dedupeSentences(t) {
  const seen = new Set();
  const out = [];
  for (const chunk of String(t || '').split(/\n+/)) {
    const parts = chunk.split(/(?<=[.!?؟…])\s+/);
    for (const part of parts) {
      const key = part.replace(/[\s\u200e\u200f]+/g, ' ').replace(/[.،,!?؟:;…]+$/g, '').trim().toLowerCase();
      if (!key) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(part.trim());
    }
  }
  return out.join(' ');
}

/* أسماء المصادر والروابط مش بتتقال بصوت، مهما كانت جوه النص */
const SRC_NAMES = 'ويكيبيديا العربية|ويكيبيديا|Wikipedia|بينج|Bing|دَك دَك جو|دك دك جو|DuckDuckGo|جوجل سيرش|GDELT|Open-Meteo|Aladhan|Stack Overflow|StackOverflow|Hacker News|CoinGecko|gold-api|er-api';
export function stripSources(t) {
  return String(t || '')
    .replace(/(?:المصدر|المصادر)\s*:\s*[^.\n]*/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(new RegExp('(?:بحسب|حسب|وفق(?:اً|ا)?\\s*(?:لـ|ل)?|من)\\s*(?:' + SRC_NAMES + ')\\s*[،,:]?', 'g'), ' ')
    .replace(new RegExp(SRC_NAMES, 'g'), ' ')
    .replace(/(?:المصدر|المصادر)\s*:\s*\S+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/* ممنوع كلام الاستنى: «هبحث وهرد عليك» مش من طبع الصاحب. الجملة دي بتتشال من الكلام */
const STALL = /(سأبحث|هبحث|سوف أبحث|سأتحقق|هتحقق|سوف أتحقق|دعني أتحقق|دعني أبحث|خليني أتحقق|خليني أبحث|سأرد عليك|هرد عليك|هرد بعدين|سأعود إليك|سأرجعلك|هبعتلك|استنى|استناني|انتظر لحظة|لحظة من فضلك|سأتحقق من ذلك|هشوف وأقولك|سأقوم بالبحث|حالًا سأبحث)/;
export function stripStall(t) {
  const s = String(t || '');
  if (!STALL.test(s)) return s;
  const parts = s.split(/(?<=[.!?؟…])\s+|\n+/);
  const keep = parts.filter((p) => p && !STALL.test(p));
  return keep.join(' ').replace(/\s{2,}/g, ' ').trim();
}

export function cleanForSpeech(t) {
  return dedupeSentences(stripStall(stripSources(String(t || ''))
    .replace(/[\u2022\u25CF\u25AA\u00B7]/g, ' ')
    .replace(/^\s*[-*–—]\s*/gm, ' ')
    .replace(/^\s*\d+[.)\-]\s*/gm, ' ')
    .replace(/[*_`#>|]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, ' ')
    .replace(/\([^)]{0,40}\)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()));
}

/* جمل ثابتة: لو عنده تسجيل ليها بنشغّله، ولو مفيش نرجع لصوت جوجل أو الجهاز */
const OWN_PHRASES = [
  ['أهلاً', 'greet'], ['اهلا', 'greet'],
  ['أنا أمجد', 'intro'],
  ['ثانية واحدة', 'thinking'], ['استنى لحظة', 'wait'],
  ['تمام', 'ok'],
  ['مش قادر', 'noans'],
  ['خرجت', 'signout'],
  ['اتحفظ', 'saved'],
  ['مفيش نت', 'offline'],
  ['حصلت مشكلة', 'error'],
];
export function ownPhraseId(text) {
  try { if (!(AL.S && AL.S.settings && AL.S.settings.ownVoice)) return ''; } catch (e) { return ''; }
  const t = String(text || '').trim();
  for (const pair of OWN_PHRASES) if (t.indexOf(pair[0]) === 0) return pair[1];
  return '';
}

/* كل نداء كلام بياخد رقم، ولو مفيش إشارة إن الصوت بدأ فعلاً بنصعد للطريق اللي بعده
   وبعدها بنقول الحقيقة بدل ما نسيب المستخدم في سكوت ومحسب إن التطبيق باظ */
let SPEAKSEQ = 0;
window.onTtsStart = (src) => { AL.ttsStarted = true; AL.ttsStartedBy = String(src || ''); };
window.onTtsStatus = (st) => {
  AL.ttsNative = String(st || '');
  if (AL.ttsNative && AL.ttsNative !== 'ok') {
    AL.voiceTrouble = 'صوت الموبايل مش جاهز للعربي. نزّل صوت عربي من إعدادات النطق في الموبايل، أو جرّب صوت جوجل من الإعدادات.';
  }
};
export function voiceTroubleText() { return AL.voiceTrouble || ''; }
export function clearVoiceTrouble() { AL.voiceTrouble = ''; }

export function speak(text, opts = {}) {
  text = cleanForSpeech(text);
  AL.speakingNow = !!text;
  if (!text) return;
  const pid = ownPhraseId(text);
  if (pid && AL.N && AL.N.playPhrase) { try { if (AL.N.playPhrase(pid)) return; } catch (e) {} }
  const seq = ++SPEAKSEQ;
  AL.ttsSeq = seq;
  AL.ttsStarted = false;
  let viaHook = false;
  if (AL.speakHook) { try { if (AL.speakHook(text, opts) === true) viaHook = true; } catch (e) { viaHook = false; } }
  if (!viaHook) deviceSpeak(text, opts);
  setTimeout(() => {
    if (AL.ttsSeq !== seq || AL.ttsStarted) return;
    if (viaHook) { try { deviceSpeak(text, opts); } catch (e) {} }   /* طريق تاني فورًا */
    setTimeout(() => {
      if (AL.ttsSeq !== seq || AL.ttsStarted) return;
      voiceFail();
    }, 1600);
  }, 1300);
}

/* صوت مش شغال: بنقولها بالكتابة والاهتزاز، مش بالصوت (الصوت هو اللي باظ).
   مهم: مش بنعيد رسم الشاشة هنا — إعادة الرسم بتمسح أي نتايج بحث أو ملخص ظاهر،
   فبنحط الشريط في مكانه في الصفحة من غير ما نلمس المحتوى */
export function voiceFail() {
  /* على شاشات الدخول والتسجيل مفيش أي رسالة صوت، بأي شكل: لا شريط ولا تוסט ولا اهتزاز */
  if (needsAccount()) { AL._voiceFailQuiet = (AL._voiceFailQuiet || 0) + 1; return; }
  AL.voiceTrouble = 'الصوت مش طالع من الموبايل. اتأكد إن صوت الوسائط مفتوح، وإن فيه صوت عربي متسطب في إعدادات النطق.';
  try { if (AL.N && AL.N.vibrate) AL.N.vibrate(220); } catch (e) {}
  try { toast('الصوت مش شغال'); } catch (e) {}
  /* بنقولها بصوت الجهاز كمان لو الجهاز نفسه سليم، عشان يسمعها مش بس يشوفها */
  try {
    if (!AL._vfSpoke && (!AL.ttsNative || AL.ttsNative === 'ok') && AL.N && AL.N.speak) {
      AL._vfSpoke = true;
      AL.N.speak('الصوت مش شغال. اتأكد من صوت الموبايل.', 1);
    }
  } catch (e) {}
  try {
    if (document.getElementById('voiceWarn')) return;
    const m = document.getElementById('main');
    const app = document.getElementById('app');
    const d = document.createElement('div');
    d.className = 'card tight';
    d.id = 'voiceWarn';
    d.setAttribute('role', 'status');
    d.style.margin = '8px 12px';
    d.innerHTML = '<b class="small">الصوت مش شغال</b><p class="muted small" style="margin:6px 0">' + esc(AL.voiceTrouble) + '</p><button class="btn sm" data-act="voice:retry">جرّب الصوت تاني</button>';
    if (m && m.parentNode) m.parentNode.insertBefore(d, m);
    else if (app) app.appendChild(d);
  } catch (e) {}
}

/* كلمة سريعة بصوت الجهاز بس — من غير أي نت، عشان مفيش لحظة سكوت */
export function sayNow(text) {
  try { deviceSpeak(String(text || '')); } catch (e) {}
}

export function deviceSpeak(text, opts = {}) {
  if (!text) return;
  if (AL.N && AL.N.speak) {
    try { AL.N.speak(text, (AL.S.settings && AL.S.settings.rate) || 1); return; } catch (e) {}
  }
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG';
      u.rate = (AL.S.settings && AL.S.settings.rate) || 1;
      u.onend = () => { if (window.onTtsDone) window.onTtsDone('web'); };
      window.speechSynthesis.speak(u);
    }
  } catch (e) {}
}
export function stopSpeak() {
  AL.ttsSeq = ++SPEAKSEQ;
  try { if (AL.N && AL.N.stopPhrase) AL.N.stopPhrase(); } catch (e) {}
  AL.speakingNow = false;
  if (AL.stopHook) { try { AL.stopHook(); } catch (e) {} }
  try { if (AL.N && AL.N.stopSpeaking) AL.N.stopSpeaking(); } catch (e) {}
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
}

export function listen() {
  if (AL.N && AL.N.startListening) { AL.N.startListening(); return true; }
  toast('المايك شغال جوه التطبيق على الموبايل بس. اكتب سؤالك.');
  return false;
}
export function notifyLater(min, title, body, tag) {
  try { if (AL.N && AL.N.notifyLater) { AL.N.notifyLater(min, title, body, tag); return true; } } catch (e) {}
  return false;
}

/* ---------- شبكة أو صلاحيات: مانخليش التطبيق يقع ---------- */
window.addEventListener('unhandledrejection', (e) => {
  try {
    const m = String((e.reason && (e.reason.message || e.reason.code)) || e.reason || '');
    AL.log = (AL.log || []).concat(['net:' + m.slice(0, 60)]);
    if (AL.log.length > 20) AL.log = AL.log.slice(-20);
    e.preventDefault();
  } catch (x) {}
});

/* ---------- global native callbacks ---------- */
window.onTtsStatus = (s) => { AL.tts = s; if (s === 'missing') toast('مفيش صوت عربي على الجهاز. من الإعدادات ثبّت صوت عربي.'); };
window.onTtsDone = () => {
  AL.speakingNow = false;
  try { micPump(true); } catch (e) {}
  if (AL.afterSpeak) { const f = AL.afterSpeak; AL.afterSpeak = null; try { f(); } catch (e) {} return; }
  if (AL.live.on && AL.live.listening === false) AL.liveListenAgain && AL.liveListenAgain();
};
/* ---------- المايك المستمر: بيفضل شغال لوحده، هو اللي بيوقفه ----------
   أندرويد بيقفل جلسة التعرّف بعد سكتة، فبنفتحها تاني في نفس اللحظة (من غير تأخير)
   عشان يبقى الإحساس إن المايك شغال على طول. */
AL.mic = AL.mic || { on: false, muted: false, hold: false, onText: null, tries: 0, lastAt: 0 };

export function micOn(onText) {
  AL.mic.on = true;
  try { clearTimeout(AL.mic.wd); } catch (e) {}
  /* حارس: لو مفيش أي نتيجة ولا خطأ لمدة ٢٠ ثانية، بنعيد الفتح بدل ما يفضل ساكت */
  AL.mic.wd = setTimeout(() => {
    if (AL.mic.on && !AL.mic.muted) { try { micPump(true); } catch (e) {} }
  }, 20000);
  AL.mic.muted = false;
  AL.mic.tries = 0;
  if (onText) AL.mic.onText = onText;
  micPump(true);
  try { if (AL.N && AL.N.vibrate) AL.N.vibrate(12); } catch (e) {}
  sayNow('بسمعك');
}

export function micOff() {
  AL.mic.on = false;
  try { clearTimeout(AL.mic.wd); } catch (e) {}
  AL.mic.muted = false;
  AL.mic.hold = false;
  try { if (AL.N && AL.N.stopListening) AL.N.stopListening(); } catch (e) {}
}

export function micMute() {
  AL.mic.muted = true;
  try { if (AL.N && AL.N.stopListening) AL.N.stopListening(); } catch (e) {}
  try { if (AL.N && AL.N.vibrate) AL.N.vibrate(20); } catch (e) {}
}

export function micUnmute() {
  AL.mic.muted = false;
  AL.mic.tries = 0;
  if (AL.mic.on) micPump(true);
}

export function micPump(force) {
  if (!AL.mic.on || AL.mic.muted) return;
  const now = Date.now();
  /* مش بنضرب startListening مرتين ورا بعض في نفس اللحظة */
  if (!force && now - (AL.mic.lastAt || 0) < 60) return;
  AL.mic.lastAt = now;
  try {
    if (AL.N && AL.N.startListening) { AL.N.startListening(); AL.mic.busy = true; }
  } catch (e) {}
}

/* نتيجة كلام: لو المايك مقفول أو بنتكلم/بنفكر، النتيجة بتترمي والباب بيفضل مفتوح */
window.onSpeechResult = (t) => {
  AL.listening = false;
  AL.mic.err5 = 0;
  try { render(); } catch (e) {}
  const txt = String(t || '').trim();
  if (AL.mic.on) {
    AL.mic.busy = false;
    /* نتيجة قصيرة جدًا (نفس أو ضوضاء) مش سؤال: المايك يفضل مفتوح */
    if (txt && txt.trim().length < 3 && !AL.mic.muted) { micPump(true); return; }
    if (!AL.mic.muted && txt && !AL.speakingNow && !AL.mic.hold) {
      sayNow('ثانية واحدة');
      try { if (AL.mic.onText) AL.mic.onText(txt); } catch (e) {}
      /* دوسة واحدة = سؤال واحد: المايك بيقفل لوحده أول ما يسكت */
      micOff();
      try { if (AL.live && AL.live.on) setLiveIdle(); } catch (e) {}
      try { render(); } catch (e) {}
      return;
    }
    micPump(true);
    return;
  }
  if (AL.onSpeech) AL.onSpeech(t);
};

/* ---------- المايك الجديد: بنسجل بصوت التطبيق نفسه، والسيرفر/جوجل بيحوّل الكلام لنص ---------- */
async function pullAudio(len) {
  let out = '';
  const CH = 120000;
  for (let i = 0; i < len; i += CH) {
    let piece = '';
    try { piece = (AL.N && AL.N.recSlice) ? (AL.N.recSlice(i, Math.min(CH, len - i)) || '') : ''; } catch (e) { piece = ''; }
    if (!piece) break;
    out += piece;
  }
  return out;
}

async function runStt(b64) {
  const d = AL.diag;
  let txt = '';
  try {
    if (!b64) throw new Error('التسجيل مش وصل');
    if (!AL.transcribe) throw new Error('التحويل مش متاح');
    txt = String(await AL.transcribe(b64) || '').trim();
  } catch (e) {
    try { if (d) { d.lines.push('stt-fail ' + String((e && e.message) || e || '').slice(0, 120)); d.sttDone = true; } } catch (x) {}
    return '';
  }
  try {
    if (d) { d.lines.push(txt ? ('stt-ok ' + txt.slice(0, 120)) : 'stt-fail نص فاضي'); d.sttDone = true; }
  } catch (x) {}
  return txt;
}

window.onSttReady = async (len) => {
  AL.listening = true;
  try { if (AL.ldiag) { AL.ldiag.cap = { bytes: Number(len) || 0, text: '' }; } } catch (e) {}
  try { render(); } catch (e) {}
  const b64 = await pullAudio(Number(len) || 0);
  const txt = await runStt(b64);
  const bad = !txt || txt.length < 2 || /^(فاضي|لا شيء|لا يوجد)$/.test(txt);
  if (bad) {
    try { if (AL.N && AL.N.useRecognizer) { AL.N.useRecognizer(); return; } } catch (e) {}
    window.onSpeechError && window.onSpeechError('');
    return;
  }
  try { if (AL.ldiag) { AL.ldiag.cap = { bytes: Number(len) || 0, text: txt.slice(0, 60) }; } } catch (e) {}
  window.onSpeechResult(txt);
};

/* توافق: بعض الشاشات القديمة بتنادي على onSttAudio بالنص مباشرة */
window.onSttAudio = async (b64) => {
  AL.listening = true;
  try { render(); } catch (e) {}
  const txt = await runStt(String(b64 || ''));
  const bad = !txt || txt.length < 2 || /^(فاضي|لا شيء|لا يوجد)$/.test(txt);
  if (bad) {
    try { if (AL.N && AL.N.useRecognizer) { AL.N.useRecognizer(); return; } } catch (e) {}
    window.onSpeechError && window.onSpeechError('');
    return;
  }
  window.onSpeechResult(txt);
};

window.onSttFail = (why) => {
  try { if (AL.diag) { AL.diag.lines.push('stt-fail تسجيل ' + String(why || '')); AL.diag.sttDone = true; } } catch (e) {}
  try { if (AL.N && AL.N.useRecognizer) { AL.N.useRecognizer(); return; } } catch (e) {}
  if (AL.mic && AL.mic.onError) { try { AL.mic.onError('', 0); } catch (e) {} }
  else window.onSpeechError && window.onSpeechError('');
};


/* سجل المشاكل: بيحفظ آخر المشاكل بالعربي، ومن غير أي مفاتيح أو بيانات شخصية */
export function pushErr(kind, text) {
  try {
    const scrub = (t) => String(t == null ? '' : t)
      .replace(/AIza[0-9A-Za-z_\-]{6,}/g, '[محذوف]')
      .replace(/Bearer\s+[^\s]+/gi, '[محذوف]')
      .replace(/[\w.+\-]+@[\w\-]+\.[\w.\-]+/g, '[بريد محذوف]')
      .replace(/[A-Za-z0-9_\-\.]{48,}/g, '[محذوف]')
      .replace(/\s+/g, ' ')
      .trim();
    const d = new Date();
    const hh = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    const line = hh + ' | ' + String(kind || 'خطأ') + ' | ' + scrub(text).slice(0, 150);
    AL.errLog = (AL.errLog || []).concat([line]).slice(-40);
    if (AL.S) { AL.S.errLog = AL.errLog.slice(-20); try { save(); } catch (e) {} }
  } catch (e) {}
}

export function errLogLines() {
  const a = (AL.S && Array.isArray(AL.S.errLog) && AL.S.errLog.length) ? AL.S.errLog : (AL.errLog || []);
  return a.slice(-20);
}

/* أي خطأ جافاسكريبت بيتسجل في تقرير الفحص بسطر الكود، مش بكود رقمي بس */
window.addEventListener('error', (e) => {
  try {
    if (!AL.diag) return;
    const msg = (e && e.message) || 'خطأ';
    const where = (e && e.filename ? String(e.filename).split('/').pop() : '') + ':' + ((e && e.lineno) || 0);
    AL.diag.lines.push('js-error ' + msg.slice(0, 120) + ' @ ' + where);
    pushErr('js-error', msg + ' @ ' + where);
  } catch (x) {}
});
window.addEventListener('unhandledrejection', (e) => {
  try {
    if (!AL.diag) return;
    const r = e && e.reason;
    AL.diag.lines.push('js-reject ' + String((r && r.message) || r || '').slice(0, 120));
    pushErr('js-reject', String((r && r.message) || r || ''));
  } catch (x) {}
});

window.onSpeechPartial = (t) => { const el = $('#partial'); if (el) el.textContent = t; };
window.onSpeechError = (m) => {
  AL.listening = false;
  try { render(); } catch (e) {}
  if (AL.mic.on) {
    /* الأخطاء الصامتة بتعيد الفتح فورًا من غير ما تزعق */
    if (!m) { micPump(true); return; }
    if (AL.mic.onError) { try { AL.mic.onError(String(m), 0); } catch (e) {} return; }
    return;
  }
  if (AL.onSpeechError) AL.onSpeechError(m); else if (m) toast(m);
};

/* أكواد أندرويد: 6 و7 سكوت، 2 مشغول، 3 صوت، 9 إذن */
window.onSpeechErrorCode = (code) => {
  if (!AL.mic.on) { if (window.__liveFail) { try { window.__liveFail('', code); } catch (e) {} } return; }
  const c = Number(code || 0);
  if (c === 6 || c === 7) { micPump(true); return; }
  /* ٥ (خطأ من التطبيق) و٣ (الصوت): قبل كده كنا بنعيد التشغيل على طول، وده كان بيعمل
     حلقة لا نهائية: كل إعادة تشغيل بترجع خطأ ٥ من جديد. دلوقتي بنعدّهم، وبعد محاولتين
     بنغيّر المسار خالص (تسجيل داخلي) أو بنقفل بهدوء. */
  AL.mic.err5 = (c === 5 || c === 3) ? (AL.mic.err5 || 0) + 1 : 0;
  if (AL.mic.err5 > 2) {
    AL.mic.err5 = 0;
    try { if (AL.N && AL.N.useRecorder) { AL.N.useRecorder(); } } catch (e) {}
    if (AL.mic.onText || AL.mic.onError) {
      if (AL.mic.onError) { try { AL.mic.onError('', c); } catch (e) {} }
      micOff();
      return;
    }
  }
  if (c === 5 || c === 3) { setTimeout(() => { if (AL.mic.on && !AL.mic.muted) micPump(true); }, 600); return; }
  if (c === 9) { AL.mic.muted = true; try { if (AL.N && AL.N.stopListening) AL.N.stopListening(); } catch (e) {} }
  if (AL.mic.onError) { try { AL.mic.onError('', c); } catch (e) {} return; }
  setTimeout(() => micPump(true), c === 2 ? 900 : 400);
};
window.onPermNote = (m) => { toast(m); speak(m); };
window.onNotifyScheduled = (ok) => { if (!ok) toast('مش قادر أجدول الإشعار. هنبهك جوه التطبيق.'); };
/* بيتنده مرة واحدة لو الجهاز مفيهوش غير صوت عربي واحد بس */
window.onVoiceTip = () => { try { toast('ينفع ننزّل صوت عربي أحلى من إعدادات النطق في الموبايل، وأنا أوريك فين'); } catch (e) {} };
window.onGemResponse = (id, status, body) => {
  const w = AL.gemWait && AL.gemWait[id];
  if (w) { delete AL.gemWait[id]; try { w(status, body); } catch (e) {} return; }
  if (AL.onGem) AL.onGem(id, status, body);
};
window.onResetLink = (code) => { try { openReset(code); } catch (e) {} };
/* ---------- شبكة: أكتر من طلب في نفس الوقت من غير ما يضيع رد ---------- */
const WEBW = new Map();
let WEBSEQ = 0;
function webQueue(launch, ms) {
  return new Promise((resolve) => {
    let done = false;
    const id = 'w' + (++WEBSEQ) + '-' + Math.random().toString(36).slice(2, 6);
    const timer = setTimeout(() => {
      if (done) return;
      done = true; WEBW.delete(id); resolve({ status: 0, body: '' });
    }, ms || 8000);
    WEBW.set(id, (status, body) => {
      if (done) return;
      done = true; clearTimeout(timer); WEBW.delete(id); resolve({ status: status, body: body || '' });
    });
    try { launch(id); } catch (e) {
      if (!done) { done = true; clearTimeout(timer); WEBW.delete(id); resolve({ status: 0, body: '' }); }
    }
  });
}
AL.webGetP = (url, ms) => {
  if (!(AL.N && AL.N.webGet)) return Promise.resolve({ status: 0, body: '' });
  return webQueue((id) => AL.N.webGet(url, id), ms || 8000);
};
AL.webPostP = (url, headers, body, ms) => {
  if (!(AL.N && AL.N.webPost)) return Promise.resolve({ status: 0, body: '' });
  const t = ms || 20000;
  return webQueue((id) => AL.N.webPost(url, JSON.stringify(headers || {}), body || '', t, id), t + 2000);
};
/* بحث في المحرّك المخصّص: الصفحة بتتحمّل في WebView مخفي جوه التطبيق، والرد بيرجع هنا */
AL.cseP = (cx, q, ms) => {
  if (!(AL.N && AL.N.cseSearch)) return Promise.resolve({ status: 0, body: '' });
  const t = ms || 7000;
  return webQueue((id) => AL.N.cseSearch(cx, q, t, id), t + 2500);
};
AL.googleP = (q, ms) => {
  if (!(AL.N && AL.N.googleSearch)) return Promise.resolve({ status: 0, body: '' });
  const t = ms || 8000;
  return webQueue((id) => AL.N.googleSearch(q, t, id), t + 2500);
};
window.onWebResponse = (id, status, body) => {
  const f = WEBW.get(id);
  if (f) { WEBW.delete(id); try { f(status, body); } catch (e) {} return; }
  if (AL.onWeb) AL.onWeb(id, status, body);
};

/* ---------- icons ---------- */
export const ICON = {
  phone: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 3.5c.5-.5 1.3-.5 1.8 0l2.3 2.3c.5.5.5 1.3 0 1.8L9.5 8.8c-.3.3-.4.8-.2 1.2.9 1.9 2.4 3.4 4.3 4.3.4.2.9.1 1.2-.2l1.2-1.2c.5-.5 1.3-.5 1.8 0l2.3 2.3c.5.5.5 1.3 0 1.8l-1.1 1.1c-1.3 1.3-3.3 1.7-5 1C9.9 18 7.2 15.3 5.2 11.4c-.7-1.7-.3-3.7 1-5l1.1-1.1Z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/></svg>',
  ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"/><path d="M19 12a7 7 0 0 1-6 6.9V21h-2v-2.1A7 7 0 0 1 5 12h2a5 5 0 0 0 10 0h2Z"/></svg>',
  live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M4.2 7.2l2.1 2.1M17.7 14.7l2.1 2.1M3 12h3M18 12h3M4.2 16.8l2.1-2.1M17.7 9.3l2.1-2.1"/><circle cx="12" cy="12" r="3.2"/></svg>',
  exam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6"/><path d="M15.5 15.5 20 20"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3H9l-.3 2.9a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1c.5.4 1.1.8 1.7 1L9 21h6l.3-2.9c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.4-2-1.7ZM12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5Z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-4 4.9V20h-2v-3.1A5 5 0 0 1 7 12h2a3 3 0 0 0 6 0h2Z"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 11.5 21 4l-7.5 17-2.2-7.3L3 11.5Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5V5.5"/></svg>',
  cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h13v11H3z"/><path d="M7 4h14v11"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
};

/* ---------- shell ---------- */
function navItem(id, label, icon) {
  const on = AL.S.screen === id ? ' on' : '';
  return `<button class="${on}" data-act="nav:${id}" aria-label="${label}" ${on ? 'aria-current="page"' : ''}>${icon}<span>${label}</span>${on ? '<i class="dot"></i>' : ''}</button>`;
}

export function shell() {
  const name = AL.S.user.name ? `، ${esc(AL.S.user.name)}` : '';
  const ph = (AL.S.user && AL.S.user.photo) || '';
  return `
  <header class="appbar">
    <div class="brand"><div class="mark" aria-hidden="true">${ph ? `<img src="${esc(ph)}" alt="" />` : 'أ'}</div>
      <div class="titles"><h1>Amgad Library</h1><div class="sub">رفيق المذاكرة${name}</div></div>
    </div>
    <div class="spacer"></div>
  </header>
  ${AL.voiceTrouble && AL.signedIn ? `<div class="card tight" role="status" id="voiceWarn" style="margin:8px 12px"><b class="small">الصوت مش شغال</b>
    <p class="muted small" style="margin:6px 0">${esc(AL.voiceTrouble)}</p>
    <button class="btn sm" data-act="voice:retry">جرّب الصوت تاني</button></div>` : ''}
  <main id="main"></main>
  <nav class="nav" aria-label="أقسام التطبيق"><div class="inner">
    ${navItem('home', 'المكتبة', ICON.home)}
    ${navItem('ai', 'أمجد AI', ICON.ai)}
    ${navItem('live', 'اللايف', ICON.live)}
    ${navItem('exam', 'الامتحان', ICON.exam)}
    ${navItem('search', 'البحث', ICON.search)}
    ${navItem('settings', 'الإعدادات', ICON.gear)}
  </div></nav>`;
}

export function applyTheme(t) {
  const th = t === 'light' ? 'light' : 'dark';
  try { document.documentElement.setAttribute('data-theme', th); } catch (e) {}
  try {
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', th === 'light' ? '#f5f7f6' : '#070d0c');
  } catch (e) {}
  try { if (AL.N && AL.N.setDark) AL.N.setDark(th === 'dark'); } catch (e) {}
}

export function render() {
  try { renderBody(); return; }
  catch (e) {
    pushErr('render', (e && e.message) || 'خطأ في الشاشة');
    try {
      const app = document.getElementById('app');
      if (app) app.innerHTML = '<div class="card stack"><p class="small">حصلت مشكلة في الشاشة دي، والشاشة ماقفلتش. المشكلة اتسجلت في سجل المشاكل جوه الإعدادات.</p><button class="btn primary" data-act="nav:settings">روح للإعدادات</button></div>';
      try { speak('حصلت مشكلة في الشاشة دي. المشكلة اتسجلت، وتقدر تكمل من الإعدادات.'); } catch (x) {}
    } catch (x) {}
  }
}

function renderBody() {
  /* لو خرج من شاشة اللايف والكلام لسه بيتكتب، نقفل المؤقّت بدل ما يفضل شغال */
  try { if (AL.S.screen !== 'live' && AL.live && AL.live.stopReveal) AL.live.stopReveal(); } catch (e) {}
  /* أول ما يفتح أمجد AI أو اللايف وهو داخل بحسابه: الصوت يبدأ لوحده من غير ما يدوس */
  try {
    const scr = AL.S.screen;
    if (scr !== AL._lastScreen) {
      AL._lastScreen = scr;
      const signed = !!(AL.S.user && (AL.S.user.email || AL.S.user.name)) && !AL.S.guest;
      /* شبكة أمان: كل دخول لـAI أو اللايف بيفتح الصوت تاني بهدوء */
      if (scr === 'ai' || scr === 'live') { try { if (AL.primeAudio) AL.primeAudio(); } catch (e) {} }
      if (signed && (scr === 'ai' || scr === 'live') && !AL._autoGreeted) {
        AL._autoGreeted = true;
        setTimeout(() => {
          try {
            if (AL.S.screen !== scr) return;
            speak(scr === 'live' ? 'أهلاً بيك. أنا معاك، اسأل براحتك.' : 'أهلاً بيك. اسأل أي حاجة.');
          } catch (e) {}
        }, 500);
      }
    }
  } catch (e) {}
  applyTheme(AL.S && AL.S.settings ? AL.S.settings.theme : 'dark');
  const app = $('#app');
  if (needsAccount()) {
    app.innerHTML = gate();
    try { bindAuth(); } catch (e) {}
    /* الصوت بيشتغل من أول لحظة: بنقولله هو فين وإيه اللي مطلوب منه، من غير ما يدوس حاجة */
    try {
      const mode = gateMode;
      if (AL._gateSaid !== mode) {
        AL._gateSaid = mode;
        const line = mode === 'forgot'
          ? 'نسيت كلمة السر. اكتب بريدك، وأنا أبعتلك رابط تغيير كلمة السر.'
          : mode === 'form'
            ? 'إنشاء حساب جديد. اكتب اسمك وبريدك وكلمة السر، وبعد كده اضغط إنشاء حساب.'
            : 'أهلاً بيك في أمجد ليبراري. سجّل دخولك، أو استخدم التطبيق من غير حساب. الصوت شغال من غير أي إعداد.';
        setTimeout(() => { try { if (needsAccount()) speak(line); } catch (e) {} }, 400);
      }
    } catch (e) {}
    return;
  }
  app.innerHTML = shell();
  const main = $('#main');
  const fn = AL.screens[AL.S.screen] || AL.screens.home;
  main.innerHTML = (AL.updateBar ? AL.updateBar() : '') + (fn ? fn() : '') + (AL.helperBar ? AL.helperBar(AL.S.screen) : '');
  if (AL.__navAt && Date.now() - AL.__navAt < 80) {
    main.classList.add('screen-in');
    setTimeout(() => { try { main.classList.remove('screen-in'); } catch (e) {} }, 400);
  }
  try { if (AL.S.screen === 'settings') accordionize(); } catch (e) {}
  if (AL.after[AL.S.screen]) { try { AL.after[AL.S.screen](); } catch (e) {} }
  if (AL.focus) {
    const el = document.getElementById(AL.focus);
    if (el) { el.focus(); if (el.setSelectionRange && el.value) { const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) {} } }
    AL.focus = '';
  }
}

/* ---------- أكورديون الإعدادات: كل قسم بعنوانه، يتفتح لما يتلمس ---------- */
const ACC_OPEN = {};
function accordionize() {
  const main = document.getElementById('main');
  if (!main) return;
  [...main.children].forEach((card) => {
    if (!card.classList || !card.classList.contains('card')) return;
    const t = card.querySelector('.section-title');
    if (!t) return;
    const label = t.textContent.replace(/\s+/g, ' ').trim();
    const d = document.createElement('details');
    d.className = 'acc';
    const s = document.createElement('summary');
    s.innerHTML = '<span class="acc-t">' + esc(label) + '</span>';
    const body = document.createElement('div');
    body.className = 'acc-body';
    while (card.firstChild) body.appendChild(card.firstChild);
    const dup = body.querySelector('.section-title');
    if (dup) dup.remove();
    d.appendChild(s);
    d.appendChild(body);
    card.appendChild(d);
    const def = /الحساب|الصوت|المزامنة/.test(label);
    d.open = (label in ACC_OPEN) ? ACC_OPEN[label] : def;
    d.addEventListener('toggle', () => { ACC_OPEN[label] = d.open; });
  });
}

/* ---------- شاشة الترحيب والحساب ---------- */
let gateMode = 'welcome';
const FORGOT = { step: 'email', email: '', code: '', p1: '', p2: '' };
const SIGNUP = { gender: '' };

export function openGate(mode) {
  gateMode = mode || 'form';
  AL.S.seen.acct = false;
  save();
  render();
}

/* رابط الاستعادة لو التطبيق اتفتح منه */
export function openReset(code) {
  gateMode = 'forgot';
  FORGOT.step = 'code';
  FORGOT.code = String(code || '');
  AL.S.seen.acct = false;
  save();
  render();
}

function photoHtml(cls, letter) {
  const p = (AL.S.user && AL.S.user.photo) || '';
  if (p) return `<div class="${cls}"><img src="${esc(p)}" alt="صورتك" /></div>`;
  return `<div class="${cls}" aria-hidden="true">${esc(letter)}</div>`;
}

function needsAccount() {
  if (AL.signedIn) return false;
  if (AL.S.session && AL.S.session.email) return false;
  if (AL.S.seen.acct) return false;
  return true;
}

/* ---------- حالة الزرار الأساسي في الدخول والتسجيل ---------- */
function authMissing(kind) {
  const val = (id) => ((document.getElementById(id) || {}).value || '').trim();
  const raw = (id) => ((document.getElementById(id) || {}).value || '');
  const miss = [];
  if (kind === 'signup') {
    const name = val('acctName').replace(/\s+/g, ' ');
    if (name.split(' ').filter(Boolean).length < 2) miss.push('الاسم الأول واسم العيلة');
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val('acctEmail'))) miss.push('البريد الإلكتروني');
  const pass = raw('acctPass');
  if (kind === 'signup') { if (pass.length < 6) miss.push('كلمة سر ٦ حروف أو أكتر'); }
  else if (!pass) miss.push('كلمة السر');
  if (kind === 'signup' && SIGNUP.gender !== 'm' && SIGNUP.gender !== 'f') miss.push('ولد ولا بنت');
  return miss;
}

/* لو البريد أطول من عرض الحقل (زي الموبايل)، بنعرضه كامل تحته بدل ما يتقطع */
function tooWide(el, txt) {
  try {
    const cs = getComputedStyle(el);
    const cv = document.createElement('canvas').getContext('2d');
    cv.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const w = cv.measureText(txt).width;
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return w > inner + 1;
  } catch (e) { return false; }
}
function paintFull() {
  const mail = document.getElementById('acctEmail');
  const box = document.getElementById('mailFull');
  if (!mail || !box) return;
  const txt = (mail.value || '').trim();
  if (txt && tooWide(mail, txt)) {
    const brk = esc(txt).replace(/@/g, '@<wbr>');
    box.innerHTML = '<span class="fv-label">البريد كامل:</span><span class="fv-mail" dir="ltr">' + brk + '</span>';
    try { mail.classList.add('shrink'); } catch (e) {}
  } else {
    box.textContent = '';
    try { mail.classList.remove('shrink'); } catch (e) {}
  }
}

/* الزرار بيقول حالته بصراحة: «لسه» أو «تمام»، وبيقول الناقص بالاسم */
export function paintAuth() {
  const btn = document.getElementById('authGo');
  if (!btn) return true;
  const kind = btn.getAttribute('data-kind') === 'login' ? 'login' : 'signup';
  const miss = authMissing(kind);
  const ready = miss.length === 0;
  try { btn.setAttribute('aria-disabled', ready ? 'false' : 'true'); } catch (e) {}
  try { btn.classList.toggle('wait', !ready); } catch (e) {}
  const line = document.getElementById('authState');
  if (line) {
    line.textContent = ready
      ? (kind === 'signup' ? 'تمام، كل حاجة اتكتبت. اضغط إنشاء حساب.' : 'تمام. اضغط تسجيل الدخول.')
      : 'لسه محتاج: ' + miss.join('، ') + '.';
    try { line.classList.toggle('ready', ready); } catch (e) {}
  }
  try { paintFull(); } catch (e) {}
  /* تلميحات الحقول بتختفي لما الحقل يبقى تمام، عشان الشاشة تلم نفسها */
  try {
    const nh = document.getElementById('nameHint');
    if (nh) {
      const nm = ((document.getElementById('acctName') || {}).value || '').trim().replace(/\s+/g, ' ');
      nh.hidden = nm.split(' ').filter(Boolean).length >= 2;
    }
    const ph = document.getElementById('passHint');
    if (ph) ph.hidden = raw('acctPass').length >= 6;
  } catch (e) {}
  return ready;
}

function bindAuth() {
  const btn = document.getElementById('authGo');
  if (!btn) return;
  ['acctName', 'acctEmail', 'acctPass'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const upd = () => { try { paintAuth(); } catch (e) {} };
    el.addEventListener('input', upd);
    el.addEventListener('change', upd);
  });
  try { paintAuth(); } catch (e) {}
}

function gate() {
  const inner = gateMode === 'forgot' ? gateForgot() : (gateMode === 'form' ? gateForm() : gateWelcome());
  return inner + (AL.helperBar ? AL.helperBar('acct') : '');
}

function gateWelcome() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('amgad.login') || '{}') || {}; } catch (e) { saved = {}; }
  const email = saved.email || (AL.S.acct && AL.S.acct.email) || '';
  /* كلمة السر مش بتتخزن على الجهاز خالص. لو نسخة قديمة كانت خزنتها، بنمسحها هنا */
  if (saved && saved.pass) { try { delete saved.pass; localStorage.setItem('amgad.login', JSON.stringify(saved)); } catch (e) {} }
  return `<div class="gate">
    <div class="hero">
      ${photoHtml('logo', 'أ')}
      <h1>تسجيل الدخول</h1>
      <p class="lead">ببريدك وكلمة السر اللي عملت بيهم حسابك.</p>
    </div>
    <div class="card stack">
      <div class="field"><label for="acctEmail">البريد الإلكتروني</label>
        <input id="acctEmail" class="big-in ltr" type="email" inputmode="email" autocomplete="username" dir="ltr" placeholder="name@gmail.com" value="${esc(email)}" aria-describedby="mailFull" />
        <p class="tiny fullval" id="mailFull" role="status" aria-live="polite"></p></div>
      <div class="field"><label for="acctPass">كلمة السر</label>
        <input id="acctPass" class="big-in ltr" type="password" autocomplete="current-password" dir="ltr" placeholder="كلمة السر" value="" /></div>
      <button class="btn wide" data-act="acct:show" aria-pressed="false" aria-label="إظهار كلمة السر">إظهار كلمة السر</button>
      <div class="authfoot">
        <p id="authState" role="status" aria-live="polite" class="small"></p>
        <button class="btn primary wide big" id="authGo" data-act="acct:signin" data-kind="login" aria-disabled="true">تسجيل الدخول</button>
      </div>
      <p id="acctMsg" role="status" aria-live="assertive" class="small">${esc(AL.gateMsg || '')}</p>
      <button class="btn wide big" data-act="acct:form" aria-label="إنشاء حساب جديد">إنشاء حساب جديد</button>
      <div class="links">
        <button class="btn linkbtn" data-act="acct:forgot" aria-label="نسيت كلمة المرور">نسيت كلمة المرور</button>
        <button class="btn linkbtn" data-act="acct:remember">حفظ تسجيل الدخول</button>
      </div>
      <button class="btn ghost wide" data-act="acct:skip" aria-label="استخدام التطبيق من غير حساب، كتبك بتفضل على الجهاز بس">استخدام من غير حساب (على الجهاز بس)</button>
      <p class="muted tiny">من غير حساب، كتبك وملاحظاتك بتفضل على الجهاز ومش بتتزامن مع أي حاجة تانية.</p>
    </div>
  </div>`;
}

function gateForm() {
  const email = (AL.S.acct && AL.S.acct.email) || '';
  return `<div class="gate">
    <div class="hero">
      ${photoHtml('logo', 'أ')}
      <h1>إنشاء حساب</h1>
      <p class="lead">اسمك، وبريدك، وكلمة سر، وصورتك لو حبيت.</p>
    </div>
    <div class="card stack authgrid">
      <div class="photo-row">
        ${photoHtml('pv', 'أ')}
        <div class="grow stack" style="gap:8px">
          <span class="small">صورتك ${(AL.S.user && AL.S.user.photo) ? '— فيه صورة' : '— لسه مفيش صورة (اختياري)'}</span>
          <div class="row wrap" style="gap:8px">
            <button class="btn sm" data-act="photo:edit" aria-label="تعديل الصورة">تعديل الصورة</button>
            <button class="btn sm" data-act="photo:gal" aria-label="اختار صورة من الصور">من الصور</button>
            <button class="btn sm" data-act="photo:cam" aria-label="صوّر صورة جديدة">صوّر صورة</button>
            ${(AL.S.user && AL.S.user.photo) ? '<button class="btn sm danger" data-act="photo:del" aria-label="امسح الصورة">امسح</button>' : ''}
          </div>
        </div>
      </div>
      <div class="field"><label for="acctName">الاسم الكامل</label>
        <input id="acctName" class="big-in" type="text" autocomplete="name" placeholder="مثال: أمجد حسين محمد" aria-describedby="nameHint" value="${esc(AL.S.user.name)}" />
        <p class="muted small" id="nameHint" role="status" aria-live="polite">${esc(nameHintText(AL.S.user.name))}</p>
        </div>
      <div class="field"><label for="acctEmail">البريد الإلكتروني</label>
        <input id="acctEmail" class="big-in ltr" type="email" inputmode="email" autocomplete="email" dir="ltr" placeholder="مثال: name@gmail.com" value="${esc(email)}" aria-describedby="mailFull" />
        <p class="tiny fullval" id="mailFull" role="status" aria-live="polite"></p></div>
      <div class="field"><label for="acctPass">كلمة السر</label>
        <input id="acctPass" class="big-in ltr" type="text" autocomplete="new-password" dir="ltr" placeholder="٦ حروف أو أكتر" aria-describedby="passHint" />
        <p class="muted tiny" id="passHint" role="status" aria-live="polite">ظاهرة عشان تشوف اللي بتكتبه.</p></div>
      <button class="btn wide" id="acctShow" data-act="acct:show" aria-pressed="true" aria-label="إخفاء كلمة السر">إخفاء كلمة السر</button>
      <div class="field"><span class="small muted" style="display:block;margin-bottom:6px">انت ولد ولا بنت؟ اختار واحد</span>
        <div class="seg" role="group" aria-label="اختار ولد أو بنت">
          <button class="${SIGNUP.gender === 'm' ? 'on' : ''}" id="acctGm" data-act="acct:g-m" aria-pressed="${SIGNUP.gender === 'm'}" aria-label="ولد — ${SIGNUP.gender === 'm' ? 'مختار' : 'مش مختار'}">ولد</button>
          <button class="${SIGNUP.gender === 'f' ? 'on' : ''}" id="acctGf" data-act="acct:g-f" aria-pressed="${SIGNUP.gender === 'f'}" aria-label="بنت — ${SIGNUP.gender === 'f' ? 'مختار' : 'مش مختار'}">بنت</button>
        </div>
        <p class="small" id="genderState" role="status" aria-live="polite">${SIGNUP.gender === 'm' ? 'المختار: ولد.' : (SIGNUP.gender === 'f' ? 'المختار: بنت.' : 'لسه مختارش.')}</p>
        </div>
      <div class="authfoot">
        <p id="authState" role="status" aria-live="polite" class="small"></p>
        <button class="btn primary wide big" id="authGo" data-act="acct:save" data-kind="signup" aria-disabled="true">إنشاء حساب</button>
      </div>
      <p id="acctMsg" role="status" aria-live="assertive" class="small"></p>
      <div class="links"><button class="btn linkbtn" data-act="acct:back">عندي حساب بالفعل</button></div>
    </div>
  </div>`;
}

function gateForgot() {
  const step = FORGOT.step === 'code' ? 'code' : 'email';
  const head = `<div class="hero">
      ${photoHtml('logo', 'أ')}
      <h1>نسيت كلمة المرور</h1>
      <p class="lead">${step === 'email' ? 'اكتب البريد اللي عملت بيه الحساب، وإحنا نبعتلك رابط عليه.' : 'بعتنالك رابط على ' + esc(FORGOT.email || '') + '.'}</p>
    </div>`;
  const emailBlock = `<div class="field"><label for="fgtEmail">البريد الإلكتروني</label>
        <input id="fgtEmail" class="big-in ltr" type="email" inputmode="email" autocomplete="email" dir="ltr" placeholder="مثال: name@gmail.com" value="${esc(FORGOT.email || (AL.S.acct && AL.S.acct.email) || '')}" /></div>`;
  const codeBlock = `<div class="field"><label for="fgtCode">الرابط اللي وصلك</label>
        <input id="fgtCode" class="big-in ltr" type="text" dir="ltr" autocomplete="off" placeholder="الصق الرابط هنا" value="${esc(FORGOT.code || '')}" /></div>
      <div class="field"><label for="fgtPass">كلمة السر الجديدة</label>
        <input id="fgtPass" class="big-in ltr" type="text" autocomplete="new-password" dir="ltr" placeholder="٦ حروف أو أكتر" value="" /></div>
      <div class="field"><label for="fgtPass2">تأكيد كلمة المرور</label>
        <input id="fgtPass2" class="big-in ltr" type="text" autocomplete="new-password" dir="ltr" placeholder="اكتبها تاني" value="" /></div>
      <button class="btn wide" id="fgtShow" data-act="acct:show3" aria-pressed="true" aria-label="إخفاء كلمة السر">إخفاء كلمة السر</button>`;
  return `<div class="gate">
    ${head}
    <div class="card stack">
      ${step === 'email' ? emailBlock : codeBlock}
      <p id="fgtMsg" role="status" aria-live="assertive" class="small"></p>
      <div class="authfoot">
        <button class="btn primary wide big" id="authGo" data-act="acct:resetgo">${step === 'email' ? 'ابعتلي رابط الاستعادة' : 'احفظ وادخل'}</button>
      </div>
      ${step === 'email' ? '' : '<button class="btn wide" data-act="acct:resend">ابعت الرابط تاني</button>'}
      <button class="btn ghost wide" data-act="acct:back">رجوع لتسجيل الدخول</button>
    </div>
  </div>`;
}

AL.acts['acct:form'] = () => {
  gateMode = 'form';
  SIGNUP.gender = (AL.S.user && AL.S.user.gender) || '';
  render();
  const el = document.getElementById('acctName');
  if (el) { try { el.focus(); } catch (e) {} }
};
AL.acts['acct:back'] = () => { gateMode = 'welcome'; FORGOT.step = 'email'; render(); };
AL.acts['acct:forgot'] = () => {
  gateMode = 'forgot';
  FORGOT.step = 'email';
  FORGOT.code = '';
  FORGOT.email = (AL.S.acct && AL.S.acct.email) || '';
  render();
  const el = document.getElementById('fgtEmail');
  if (el) { try { el.focus(); } catch (e) {} }
};
AL.acts['acct:show3'] = (a, el) => {
  const ps = [document.getElementById('fgtPass'), document.getElementById('fgtPass2')].filter(Boolean);
  if (!ps.length) return;
  const show = ps[0].type === 'password';
  ps.forEach((p) => { p.type = show ? 'text' : 'password'; });
  if (el) {
    el.setAttribute('aria-pressed', show ? 'true' : 'false');
    el.setAttribute('aria-label', show ? 'إخفاء كلمة السر' : 'إظهار كلمة السر');
    el.textContent = show ? 'إخفاء كلمة السر' : 'إظهار كلمة السر';
  }
  try { ps[0].focus(); } catch (e) {}
};
AL.acts['acct:resend'] = async () => {
  const email = String(FORGOT.email || (AL.S.acct && AL.S.acct.email) || '').trim();
  const say = (m) => { const b = document.getElementById('fgtMsg'); if (b) b.textContent = m; toast(m); speak(m); };
  if (!email) { FORGOT.step = 'email'; render(); say('اكتب بريدك الأول وأنا أبعتلك الرابط.'); return; }
  if (!AL.acctHook || !AL.acctHook.sendReset) { say('الاستعادة مش متاحة دلوقتي.'); return; }
  const btn = document.querySelector('[data-act="acct:resend"]');
  const lb = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'ببعت…'; }
  let r = null;
  try { r = await AL.acctHook.sendReset(email); }
  catch (e) { r = { ok: false, msg: 'مش قادر أبعت الرابط دلوقتي. اتأكد من النت وجرّب تاني.' }; }
  if (btn) { btn.disabled = false; btn.textContent = lb || 'ابعت الرابط تاني'; }
  if (r && r.ok) { FORGOT.step = 'code'; FORGOT.code = ''; render(); speak('بعتلك رابط جديد على ' + email + '.'); toast('الرابط اتبعت تاني'); }
  else say((r && r.msg) || 'مش قادر أبعت الرابط دلوقتي. جرّب تاني.');
};

AL.acts['acct:resetgo'] = async () => {
  const mailEl = document.getElementById('fgtEmail');
  const codeEl = document.getElementById('fgtCode');
  const p1El = document.getElementById('fgtPass');
  const p2El = document.getElementById('fgtPass2');
  const email = ((mailEl && mailEl.value) || FORGOT.email || '').trim();
  const code = codeFrom(((codeEl && codeEl.value) || '').trim());
  const p1 = (p1El && p1El.value) || '';
  const p2 = (p2El && p2El.value) || '';
  const say = (m) => { const b = document.getElementById('fgtMsg'); if (b) b.textContent = m; toast(m); speak(m); };
  const back = (el) => { if (el) { try { el.focus(); } catch (e) {} } };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('البريد مش مكتوب صح. اكتب نفس البريد اللي عملت بيه الحساب.'); back(mailEl); return; }
  /* الخطوة الأولى: نبعت الرابط بس */
  if (FORGOT.step !== 'code') {
    if (!AL.acctHook || !AL.acctHook.sendReset) { say('الاستعادة مش متاحة دلوقتي.'); return; }
    const btn1 = document.querySelector('[data-act="acct:resetgo"]');
    const lb1 = btn1 ? btn1.textContent : '';
    if (btn1) { btn1.disabled = true; btn1.textContent = 'ببعت…'; }
    let r1 = null;
    try { r1 = await AL.acctHook.sendReset(email); }
    catch (e) { r1 = { ok: false, msg: 'مش قادر أبعت الرابط دلوقتي. اتأكد من النت وجرّب تاني.' }; }
    if (btn1) { btn1.disabled = false; btn1.textContent = lb1; }
    if (r1 && r1.ok) {
      FORGOT.email = r1.email || email;
      FORGOT.step = 'code';
      render();
      speak('الرابط اتبعت.');
    } else {
      say((r1 && r1.msg) || 'مش قادر أبعت الرابط دلوقتي. جرّب تاني.');
    }
    return;
  }
  if (p1.length < 6) { say('كلمة السر قصيرة. خليها ٦ حروف أو أكتر.'); back(p1El); return; }
  if (p1 !== p2) { say('كلمة السر والتأكيد مش زي بعض.'); back(p2El); return; }
  if (!AL.acctHook) { say('الاستعادة مش متاحة دلوقتي.'); return; }
  if (!code) { say('الصق الرابط اللي وصلك في البريد الأول، وبعدها اكتب كلمة السر الجديدة.'); back(codeEl); return; }
  if (!AL.acctHook.doReset) { say('الاستعادة مش متاحة دلوقتي.'); return; }
  let r = null;
  try { r = await AL.acctHook.doReset(code, p1); }
  catch (e) { r = { ok: false, msg: 'مش قادر أغيّر كلمة السر دلوقتي. اتأكد من النت وجرّب تاني.' }; }
  if (r && r.ok) {
    if (r.email) { AL.S.acct = { email: r.email, uid: (AL.S.acct && AL.S.acct.uid) || '', anon: false }; }
    FORGOT.email = '';
    FORGOT.code = '';
    FORGOT.p1 = '';
    FORGOT.p2 = '';
    /* لو الدخول التلقائي مانفعش، بنقوله يدخل بكلمة السر الجديدة بدل ما نسيبه فاكر نفسه داخل */
    if (r.signedIn === false) {
      save();
      gateMode = 'welcome';
      AL.gateMsg = 'كلمة السر اتغيرت. ادخل بكلمة السر الجديدة.';
      render();
      say('كلمة السر اتغيرت. ادخل بكلمة السر الجديدة.');
      return;
    }
    AL.signedIn = true;
    AL.S.seen.acct = true;
    save();
    gateMode = 'welcome';
    go('home');
    toast('كلمة السر اتغيرت.');
    speak('كلمة السر اتغيرت.');
  } else {
    say((r && r.msg) || 'الكود مش صح. انسخه من الرسالة تاني.');
  }
};

/* بناخد الكود من الرابط أو من الرسالة زي ما هي */
export function codeFrom(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/[?&]oobCode=([^&\s"'>]+)/i);
  if (m && m[1]) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
  if (/^[A-Za-z0-9_\-]{10,}$/.test(s)) return s;
  return '';
}
AL.acts['acct:hear'] = () => speak('اعمل حساب عشان كتبك ترجعلك لو غيّرت الموبايل، أو استخدم التطبيق من غير حساب.');
AL.acts['acct:show'] = (a, el) => {
  const p = document.getElementById('acctPass');
  if (!p) return;
  const show = p.type === 'password';
  const hint = document.getElementById('passHint');
  if (hint) hint.textContent = show ? 'كلمة السر ظاهرة عشان تشوف اللي بتكتبه.' : 'كلمة السر مخفية. اضغط «إظهار كلمة السر» لو عايز تشوفها.';
  p.type = show ? 'text' : 'password';
  if (el) {
    el.setAttribute('aria-pressed', show ? 'true' : 'false');
    el.setAttribute('aria-label', show ? 'إخفاء كلمة السر' : 'إظهار كلمة السر');
    el.textContent = show ? 'إخفاء كلمة السر' : 'إظهار كلمة السر';
  }
  try { p.focus(); } catch (e) {}
};
/* ---------- صورة الحساب ---------- */
async function fileToSquare(file, size) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('img'));
      i.src = url;
    });
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (!w || !h) throw new Error('size');
    const s = Math.min(w, h);
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    g.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { try { URL.revokeObjectURL(url); } catch (e) {} }
}

async function takePhoto(file) {
  if (!file) return;
  toast('بجهز الصورة…');
  try {
    const data = await fileToSquare(file, 320);
    if (!data || data.length < 200) throw new Error('empty');
    AL.S.user.photo = data;
    AL.S.user.updatedAt = Date.now();
    save();
    render();
    toast('صورتك اتحفظت');
    speak('صورتك اتحفظت.');
  } catch (e) {
    toast('مقدرتش أقرأ الصورة دي. جرّب صورة تانية.');
  }
}

function pickFile(capture) {
  const old = document.getElementById('photoIn');
  if (old) old.remove();
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.id = 'photoIn';
  if (capture) inp.setAttribute('capture', 'environment');
  inp.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;opacity:0';
  document.body.appendChild(inp);
  inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0];
    takePhoto(f);
    setTimeout(() => { try { inp.remove(); } catch (e) {} }, 500);
  });
  inp.click();
}

AL.acts['photo:gal'] = () => { try { AL.N && AL.N.requestPermission && AL.N.requestPermission('photos'); } catch (e) {} pickFile(false); };
AL.acts['photo:cam'] = () => { try { AL.N && AL.N.requestPermission && AL.N.requestPermission('camera'); } catch (e) {} pickFile(true); };
AL.acts['photo:del'] = () => {
  AL.S.user.photo = '';
  AL.S.user.updatedAt = Date.now();
  save(); render();
  toast('الصورة اتمسحت');
};

/* ---------- الإملاء ---------- */
export function dictate(onText, hint) {
  AL.onSpeech = (t) => { if (t) onText(t); };
  AL.onSpeechError = (m) => toast(m);
  if (!listen()) return false;
  toast(hint || 'اتكلم دلوقتي…');
  return true;
}

function paintGender() {
  const m = document.getElementById('acctGm');
  const f = document.getElementById('acctGf');
  const st = document.getElementById('genderState');
  const on = (el, isOn, label) => {
    if (!el) return;
    el.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    el.setAttribute('aria-label', label + ' — ' + (isOn ? 'مختار' : 'مش مختار'));
    el.className = isOn ? 'on' : '';
  };
  on(m, SIGNUP.gender === 'm', 'ولد');
  on(f, SIGNUP.gender === 'f', 'بنت');
  if (st) st.textContent = SIGNUP.gender === 'm' ? 'المختار: ولد.' : (SIGNUP.gender === 'f' ? 'المختار: بنت.' : 'لسه مختارش.');
}
AL.acts['acct:g-m'] = () => { SIGNUP.gender = 'm'; paintGender(); try { paintAuth(); } catch (e) {} speak('ولد.'); };
AL.acts['acct:g-f'] = () => { SIGNUP.gender = 'f'; paintGender(); try { paintAuth(); } catch (e) {} speak('بنت.'); };

AL.acts['acct:skip'] = () => {
  AL.S.seen.acct = true;
  speak('تمام، من غير حساب. كتبك هتفضل على الجهاز بس.');
  save();
  try { if (AL.acctHook && AL.acctHook.skip) AL.acctHook.skip(); } catch (e) {}
  gateMode = 'welcome';
  go('home');
};
AL.acts['acct:save'] = async () => {
  const nameEl = document.getElementById('acctName');
  const mailEl = document.getElementById('acctEmail');
  const passEl = document.getElementById('acctPass');
  const name = (nameEl && nameEl.value || '').trim().replace(/\s+/g, ' ');
  const email = (mailEl && mailEl.value || '').trim();
  const pass = (passEl && passEl.value) || '';
  const say = (m) => {
    const el = document.getElementById('acctMsg');
    if (el) el.textContent = m;
    toast(m);
    speak(m);
  };
  const back = (el) => { if (el) { try { el.focus(); } catch (e) {} } };
  if (name.replace(/\s+/g, ' ').length < 2) { say('اكتب اسمك، اسم واحد يكفي.'); back(nameEl); return; }
  if (name.split(' ').filter(Boolean).length > 4) { say('الاسم أطول من أربع أسماء. اختصره أربع بالكتير.'); back(nameEl); return; }
  if (SIGNUP.gender !== 'm' && SIGNUP.gender !== 'f') { say('اختار ولد ولا بنت الأول.'); const g = document.getElementById('acctGm'); if (g) { try { g.focus(); } catch (e) {} } return; }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('البريد مش مكتوب صح. اتأكد إن فيه علامة @ ونقطة بعدها.'); back(mailEl); return; }
  if (pass.length < 6) { say('كلمة السر قصيرة. خليها ٦ حروف أو أكتر.'); back(passEl); return; }
  const btn = document.querySelector('[data-act="acct:save"]');
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'بسجّل…'; }
  const restore = () => { const b = document.querySelector('[data-act="acct:save"]'); if (b) { b.disabled = false; b.textContent = label || 'احفظ وادخل'; } };
  try { if (AL.N && AL.N.requestPermission) AL.N.requestPermission('all'); } catch (e) {}
  if (!AL.acctHook || !AL.acctHook.create) { say('الحساب مش متاح دلوقتي. تقدر تكمل من غير حساب.'); restore(); return; }
  let r = null;
  try { r = await AL.acctHook.create(name, email, pass); }
  catch (e) { r = { ok: false, msg: 'مش قادر أعمل الحساب دلوقتي. اتأكد من النت وجرّب تاني.' }; }
  if (r && r.ok) {
    AL.S.user.name = name;
    AL.S.user.gender = SIGNUP.gender;
    AL.S.user.updatedAt = Date.now();
    AL.S.settings.gemGender = SIGNUP.gender;
    if (!AL.S.settings.gemVoice || AL.S.settings.gemVoice === 'Kore' || AL.S.settings.gemVoice === 'Schedar' || AL.S.settings.gemVoice === 'Orus') {
      AL.S.settings.gemVoice = SIGNUP.gender === 'm' ? 'Charon' : 'Kore';
    }
    AL.signedIn = true;
    AL.S.seen.acct = true;
    save();
    gateMode = 'welcome';
    go('home');
    toast('اتعمل حسابك، ودخلت على طول.');
    speak('اتعمل حسابك يا ' + String(name).split(' ')[0] + '.');
  } else {
    say((r && r.msg) || 'مش قادر أعمل الحساب دلوقتي. جرّب تاني.');
    restore();
  }
};

/* الاسم: بيقول له بالظبط هو كتب اسم كامل ولا لسه ناقص، بالكلام اللي على الشاشة */
export function nameHintText(v) {
  const parts = String(v || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'اكتب اسمك الأول واسم العيلة، عشان يبان اسمك كامل.';
  if (parts.length === 1) return 'كتبت اسم واحد: ' + parts[0] + '. زوّد اسم العيلة عشان يبقى اسمك كامل.';
  return 'تمام، ده اسم كامل: ' + parts.join(' ') + ' (' + parts.length + ' كلمات).';
}

/* ---------- global events ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.getAttribute('data-act');
  const segs = act.split(':');
  if (segs[0] === 'nav') {
    const to = segs.slice(1).join(':');
    const same = AL.S.screen === to;
    AL.__navAt = Date.now();
    go(to);
    if (same) { try { window.scrollTo(0, 0); } catch (e) {} try { const mm = document.getElementById('main'); if (mm) mm.scrollTop = 0; } catch (e) {} }
    return;
  }
  let fn = AL.acts[act];
  let arg = segs.slice(2).join(':');
  if (!fn && segs[1]) { fn = AL.acts[segs[0] + ':' + segs[1]]; }
  if (!fn) { fn = AL.acts[segs[0]]; arg = segs.slice(1).join(':'); }
  if (fn) { AL.log = (AL.log || []).concat([act]); if (AL.log.length > 20) AL.log = AL.log.slice(-20); fn(arg, el); return; }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.bind) { AL.draft = el.value; }
  if (el.id === 'acctName') {
    const hint = document.getElementById('nameHint');
    if (hint) hint.textContent = nameHintText(el.value);
  }
});

AL.codeFrom = codeFrom;
/* شبكة الأمان بتاعة الصوت: بتتنده من الشاشات ومن أول لمسة */
try { import('./tts.js').then((m) => { AL.primeAudio = m.primeAudio; AL.unlockAudio = m.unlockAudio; }).catch(() => {}); } catch (e) {}
AL.acts['voice:retry'] = () => {
  AL.voiceTrouble = '';
  try { const w = document.getElementById('voiceWarn'); if (w) w.remove(); } catch (e) {}
  try { if (AL.N && AL.N.ttsStatus) { const st = AL.N.ttsStatus(); if (st) { try { const o = JSON.parse(st); AL.ttsNative = o.state || ''; } catch (e) { AL.ttsNative = String(st); } } } } catch (e) {}
  render();
  speak('الصوت شغال كده؟ لو سمعت الكلام ده يبقى تمام.');
  toast('بجرّب الصوت…');
};
AL.voiceStatus = () => ({
  mode: (AL.S.settings && AL.S.settings.voiceSource) || 'gemini',
  lastVoice: AL.lastVoice || '',
  started: !!AL.ttsStarted,
  startedBy: AL.ttsStartedBy || '',
  native: AL.ttsNative || '',
  trouble: AL.voiceTrouble || '',
});

export function boot() {
  try { const k2 = localStorage.getItem(KEY2KEY); if (k2) AL.S.settings.key2 = k2; } catch (e) {}
  load();
  /* الجلسة المحفوظة بتدخل على طول. شاشة الدخول بس لو مفيش جلسة أو بعد الخروج */
  gateMode = 'welcome';
  if (AL.S.session && AL.S.session.email) AL.signedIn = true;
  applyTheme(AL.S.settings.theme);
  render();
  if (AL.S.screen === 'gate') AL.S.screen = 'home';
  setInterval(() => { if (AL.tick) AL.tick(); }, 1000);
}

/* ---------- تسجيل الدخول ---------- */
AL.acts['acct:signin'] = async () => {
  const mailEl = document.getElementById('acctEmail');
  const passEl = document.getElementById('acctPass');
  const nameEl = document.getElementById('acctName');
  const email = (mailEl && mailEl.value || '').trim();
  const pass = (passEl && passEl.value) || '';
  const name = (nameEl && nameEl.value || '').trim();
  const say = (m) => { const el = document.getElementById('acctMsg'); if (el) el.textContent = m; toast(m); speak(m); };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('البريد مش مكتوب صح.'); if (mailEl) mailEl.focus(); return; }
  if (!pass) { say('اكتب كلمة السر.'); if (passEl) passEl.focus(); return; }
  if (!AL.acctHook || !AL.acctHook.signIn) { say('الدخول مش متاح دلوقتي. تقدر تكمل من غير حساب.'); return; }
  const btn = document.querySelector('[data-act="acct:signin"]');
  if (btn) btn.disabled = true;
  let r = null;
  try { r = await AL.acctHook.signIn(email, pass); }
  catch (e) { r = { ok: false, msg: 'مش قادر أدخل دلوقتي. اتأكد من النت وجرّب تاني.' }; }
  if (btn) btn.disabled = false;
  if (r && r.ok) {
    if (name && name.trim().length >= 2) { AL.S.user.name = name.trim(); AL.S.user.updatedAt = Date.now(); }
    AL.signedIn = true;
    AL.S.seen.acct = true;
    AL.gateMsg = '';
    save();
    go('home');
    toast('أهلًا بك في أمجد لايبراري');
    speak('أهلًا بك في أمجد لايبراري.');
  } else {
    say((r && r.msg) || 'البريد أو كلمة السر مش صح.');
  }
};

AL.acts['acct:remember'] = () => {
  const email = ((document.getElementById('acctEmail') || {}).value || '').trim();
  const pass = ((document.getElementById('acctPass') || {}).value || '');
  if (!email || !pass) { toast('اكتب البريد وكلمة السر الأول'); return; }
  /* مش بنخزن كلمة السر على الجهاز. بنخزن الإيميل بس، والجلسة نفسها محفوظة في بيانات الحساب */
  try { localStorage.setItem('amgad.login', JSON.stringify({ email: email })); } catch (e) {}
  toast('حفظت تسجيل الدخول على جهازك');
  speak('حفظت تسجيل الدخول.');
};

AL.acts['photo:save'] = () => {
  if (!AL.S.user.photo) { toast('اختار صورة الأول'); return; }
  AL.S.user.updatedAt = Date.now();
  save();
  render();
  toast('صورتك اتحفظت');
  speak('صورتك اتحفظت.');
};

AL.acts['photo:edit'] = () => {
  try { AL.N && AL.N.requestPermission && AL.N.requestPermission('photos'); } catch (e) {}
  toast('اختار الصورة الجديدة');
  pickFile(false);
};
