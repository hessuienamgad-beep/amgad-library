/* Amgad Library 4.16 — أمجد AI: مساعد واحد بأربع شخصيات، صوت ودردشة، وبحث حي */
import { AL, $, esc, save, render, go, toast, speak, stopSpeak, listen, dictate, micOn, micOff, micPump, ICON, dedupeSentences, stripSources, stripStall } from './core.js';
import { currentBook, sentences, normalize, keywords, summarize } from './books.js';
import { searchBooks } from './exam.js';
import { CFG } from './cloud.js';
import { webSearch, searxSearch, webSearchChain } from './search.js';

/* ---------- الشبكة ---------- */
const FB_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
const KEY_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash'];

/* مفتاح التطبيق نفسه: بيتكلم مع جوجل على طول من غير Firebase */
export const APP_KEY = '';
const APP_MODEL = 'gemini-3.5-flash-lite';
function scrub(x) { return String(x || '').replace(/key=[A-Za-z0-9._%\-]+/gi, 'key=***'); }

/* مفتاح أمجد الجديد: بيتحط وقت البناء من خزنته في USER_KEY، ومش بيتكتب في السورس
   اللي بيتحفظ. لو اترفض أو خلصت حصته، التطبيق بيرجع لمفتاحه القديم بدل ما يقف. */
const USER_KEY = '';
/* سيرفر المفتاح: بيتحط وقت البناء لما يبقى جاهز. فاضي = التطبيق بيكلم جوجل على طول زي دلوقتي */
const WORKER = '';
const WORKER_TOKEN = '';
export function viaWorker(url) {
  if (!WORKER) return url;
  const m = /models\/([^:]+):([A-Za-z]+)/.exec(String(url));
  if (!m || String(url).indexOf('generativelanguage.googleapis.com') < 0) return url;
  return WORKER.replace(/\/+$/, '') + '/g?t=' + encodeURIComponent(WORKER_TOKEN) + '&m=' + encodeURIComponent(m[1]);
}
export function usingWorker() { return !!WORKER; }
export function glKeys() {
  const out = [];
  const u = String(USER_KEY || '').trim();
  if (u) out.push(u);
  const a = String(APP_KEY || '').trim();
  if (a && a !== u) out.push(a);
  return out;
}
export function gemKeyEff() { return glKeys()[0] || APP_KEY; }

/* تجربة مفتاح: طلب صغير جدًا، وبيرجع سبب عربي واضح بدل أي كود */
export async function gemTestKey(key) {
  const k = String(key || '').trim();
  if (!k) return { ok: false, why: 'nokey' };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${APP_MODEL}:generateContent?key=${encodeURIComponent(k)}`;
  try {
    const raw = await post(url, bodyOf('اكتب كلمة: تمام', { max: 16 }));
    const t = textOf(raw);
    if (t) return { ok: true, why: '' };
    return { ok: false, why: 'empty' };
  } catch (e) {
    const m = String((e && e.message) || 'err');
    if (/timeout/.test(m)) return { ok: false, why: 'timeout' };
    const h = /http(\d{3})/.exec(m);
    if (h) return { ok: false, why: 'http' + h[1] };
    return { ok: false, why: 'net' };
  }
}

function post(url, body) {
  const payload = JSON.stringify(body);
  const wu = viaWorker(url);
  /* مع السيرفر: بنجرب السيرفر الأول، ولو رفض أو خلص حده أو وقع، بنرجع لمفتاح التطبيق على طول */
  if (wu !== url) return doPost(wu, payload).catch(() => (glKeys().length ? doPost(url, payload) : Promise.reject(new Error('http503'))));
  return doPost(url, payload);
}

function doPost(url, payload) {
  if (AL.N && AL.N.gemPost) {
    return new Promise((resolve, reject) => {
      const id = 'g' + Math.random().toString(36).slice(2);
      AL.gemWait = AL.gemWait || {};
      const timer = setTimeout(() => { delete AL.gemWait[id]; reject(new Error('timeout')); }, 60000);
      AL.gemWait[id] = (status, text) => {
        clearTimeout(timer);
        if (status === 200) resolve(text);
        else reject(new Error('http' + status));
      };
      try { AL.N.gemPost(url, '', payload, id); } catch (e) { clearTimeout(timer); delete AL.gemWait[id]; reject(e); }
    });
  }
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload })
    .then((r) => r.text().then((t) => { if (!r.ok) throw new Error('http' + r.status); return t; }));
}

function bodyOf(prompt, opts) {
  const b = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: (opts && opts.max) || 900 },
  };
  if (opts && opts.grounded) b.tools = [{ google_search: {} }];
  return b;
}

function textOf(raw) {
  try {
    const j = JSON.parse(raw);
    const c = (j.candidates || [])[0] || {};
    const parts = (c.content && c.content.parts) || [];
    return parts.map((p) => p.text || '').join('').trim();
  } catch (e) { return ''; }
}


/* ---------- تحويل تسجيل صوتي لكلام مكتوب (المسار الجديد للمايك) ---------- */
const STT_PROMPT = 'اكتب اللي في التسجيل الصوتي ده بالحرف بالعربي المصري، من غير أي زيادة ولا تعليق ولا ترجمة. لو مفيش كلام مفهوم اكتب: فاضي';
function sttBody(b64) {
  return { contents: [{ role: 'user', parts: [{ text: STT_PROMPT }, { inlineData: { mimeType: 'audio/wav', data: b64 } }] }], generationConfig: { temperature: 0, maxOutputTokens: 400 } };
}
export async function transcribe(b64) {
  const body = sttBody(b64);
  for (const m of FB_MODELS) {
    try {
      const url = `https://firebasevertexai.googleapis.com/v1beta/projects/${CFG.projectId}/models/${m}:generateContent?key=${encodeURIComponent(CFG.apiKey)}`;
      const t = textOf(await post(url, body));
      if (t) return t;
    } catch (e) {}
  }
  for (const k of glKeys()) {
    for (const m of KEY_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(k)}`;
        const t = textOf(await post(url, body));
        if (t) return t;
      } catch (e) {}
    }
  }
  return '';
}
AL.transcribe = transcribe;


/* نتائج بحث حقيقية من جوجل عن طريق أداة google_search بتاعة الموديل.
   بترجع نفس شكل نتائج البحث (عنوان، مقتطف، رابط) عشان شاشة البحث تستخدمها. */
export async function groundedHits(q) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: 'ابحث في جوجل عن: ' + q + '\nرد بجملة واحدة قصيرة عن أهم نتيجة.' }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0, maxOutputTokens: 200 },
  };
  for (const m of FB_MODELS) {
    try {
      const url = `https://firebasevertexai.googleapis.com/v1beta/projects/${CFG.projectId}/models/${m}:generateContent?key=${encodeURIComponent(CFG.apiKey)}`;
      const raw = await post(url, body);
      const j = JSON.parse(raw);
      const c = (j.candidates || [])[0] || {};
      const chunks = ((c.groundingMetadata || {}).groundingChunks) || [];
      const text = textOf(raw);
      const out = [];
      chunks.forEach((ch) => {
        const w = (ch && ch.web) || {};
        if (w.uri) out.push({ title: w.title || 'نتيجة', snippet: text.slice(0, 200), url: w.uri, source: 'جوجل' });
      });
      if (out.length) return out.slice(0, 6);
    } catch (e) {}
  }
  return [];
}
AL.groundedHits = groundedHits;

async function viaFirebase(prompt, opts) {
  let last = null;
  for (const m of FB_MODELS) {
    const url = `https://firebasevertexai.googleapis.com/v1beta/projects/${CFG.projectId}/models/${m}:generateContent?key=${encodeURIComponent(CFG.apiKey)}`;
    try {
      const t = textOf(await post(url, bodyOf(prompt, opts)));
      if (t) return { ok: true, text: t, model: m };
      last = new Error('empty');
    } catch (e) { last = e; }
  }
  return { ok: false, err: last };
}

async function viaAppKey(prompt, opts) {
  let last = new Error('nokey');
  for (const k of glKeys()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${APP_MODEL}:generateContent?key=${encodeURIComponent(k)}`;
    try {
      const t = textOf(await post(url, bodyOf(prompt, { max: (opts && opts.max) || 900 })));
      if (t) return { ok: true, text: t, model: APP_MODEL, direct: true };
      last = new Error('empty');
    } catch (e) {
      last = new Error(scrub((e && e.message) || 'err'));
      /* مفتاح مرفوض أو حصته خلصت: نجرب اللي بعده بدل ما نقف */
      if (!/http(400|401|403|429)|timeout/.test(String(last.message))) break;
    }
  }
  return { ok: false, err: last };
}

async function viaKey(prompt, opts) {
  const keys = [(AL.S.settings.key || '').trim(), (AL.S.settings.key2 || '').trim()].filter(Boolean);
  if (!keys.length) return { ok: false, err: new Error('nokey') };
  let last = null;
  for (const key of keys)
  for (const m of KEY_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(key)}`;
    try {
      const t = textOf(await post(url, bodyOf(prompt, opts)));
      if (t) return { ok: true, text: t, model: m };
      last = new Error('empty');
    } catch (e) { last = e; }
  }
  return { ok: false, err: last };
}

/* ---------- الشخصيات ---------- */
const PERSONAS = [
  {
    id: 'explain',
    name: 'شرح الكتب',
    words: ['اشرح', 'اشرحلي', 'شرح', 'فسر', 'فسّر', 'فسرلي', 'وضح', 'وضّح', 'يعني ايه', 'يعني إيه', 'معنى', 'حلل', 'حلّل', 'بين', 'علل'],
    instr: 'أنت مساعد متخصص في شرح وتحليل كتب الطالب الجامعي. فكّك الفكرة، واشرح الغامض بكلام بسيط، واربط الأجزاء ببعضها، واضرب مثال من نفس الكتاب لو موجود. متخرجش عن موضوع الكتاب. اتكلم عربي مصري بسيط.',
  },
  {
    id: 'exam',
    name: 'توليد الامتحانات',
    words: ['امتحان', 'امتحانات', 'أسئلة', 'اسئلة', 'سؤال', 'اختبرني', 'كويز', 'اختبر'],
    instr: 'أنت مساعد متخصص في توليد أسئلة امتحانات من محتوى الكتاب. رتّب الأسئلة من الأسهل للأصعب، وغطّي كل أجزاء الموضوع، وحدد لكل سؤال نوعه (اختياري / صح أو خطأ / مقالي) والإجابة الصح. اعتمد على نص الكتاب اللي معاك بس.',
  },
  {
    id: 'summary',
    name: 'التلخيص',
    words: ['لخص', 'لخصلي', 'ملخص', 'تلخيص', 'نقاط', 'أهم', 'اهم', 'خلاصة', 'اختصر'],
    instr: 'أنت مساعد متخصص في تلخيص المحتوى الدراسي. لخّص في نقاط قصيرة مرتبة، وسيبللي أهم المصطلحات وأهم الأفكار اللي بتيجي في الامتحان. من غير حشو.',
  },
  {
    id: 'qa',
    name: 'سؤال وجواب',
    words: [],
    instr: 'أنت مساعد دراسي عربي واضح ومباشر. جاوب على سؤال الطالب في حدود 150 كلمة، بالعربي المصري البسيط، من غير أي إعلان إنك بتبحث. متألّفش معلومات.',
  },
];

export function personaFor(q) {
  const t = String(q || '');
  for (const p of PERSONAS) {
    for (const w of p.words) if (t.includes(w)) return p;
  }
  return PERSONAS[PERSONAS.length - 1];
}

const WEBQ = /النهاردة|النهارده|دلوقتي|دلوقت|آخر|اخر|أخبار|اخبار|سعر|أسعار|اسعار|مباراة|نتيجة|حديث|جديد|مواعيد|تذاكر|طقس|الجو|2026|2027/i;


/* ---------- كلام طبيعي زي صاحبك ---------- */
function myName() {
  const n = ((AL.S.user && AL.S.user.name) || '').trim();
  if (!n) return '';
  return n.split(/\s+/).slice(0, 2).join(' ');
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const GREETS = [
  { re: /(السلام عليكم|سلام عليكم)/, say: () => pick(['وعليكم السلام ورحمة الله وبركاته، عامل إيه؟', 'وعليكم السلام ورحمة الله وبركاته' + '، أخبارك إيه؟', 'وعليكم السلام ورحمة الله وبركاته، نورت']) },
  { re: /(الحمد لله|الحمدلله)/, say: () => pick(['تستاهل الحمد', 'تستاهل الحمد' , 'تستاهل كل خير', 'ربنا يديمها عليك']) },
  { re: /(إزيك|ازيك|إزايك|ازايك|عامل إيه|عامل ايه|إيه أخبارك|اخبارك|أخبارك ايه)/, say: () => pick(['الحمد لله' + '، وانت عامل إيه؟', 'تمام' + '، وانت أخبارك؟', 'الحمد لله، كله تمام. وانت؟']) },
  { re: /(صباح الخير|صباح الفل|صباح النور)/, say: () => pick(['صباح النور', 'صباح النور' , 'صباح النور، نبدأ إيه النهاردة؟']) },
  { re: /(مساء الخير|مساء الفل|مساء النور)/, say: () => pick(['مساء النور' , 'مساء النور' + '، أقدر أساعدك في إيه؟', 'مساءك فل' ]) },
  { re: /(تصبح على خير|تصبح بخير)/, say: () => pick(['وانت من أهله' , 'وانت من أهله، تصبح على خير']) },
  { re: /^(شكرا|شكراً|متشكر|تسلم|تسلملي|ميرسي)/, say: () => pick(['العفو' , 'تحت أمرك' , 'ولا يهمك' ]) },
  { re: /(الله يكرمك|ربنا يخليك|ربنا يكرمك|الله يسلمك)/, say: () => pick(['وليك بالمثل' , 'ربنا يخليك انت كمان']) },
  { re: /(مين انت|انت مين|اسمك ايه|اسمك إيه)/, say: () => pick(['أنا أمجد AI، مساعدك في المذاكرة والكتب' + '.', 'أنا أمجد AI' + '، معاك في الكتب والمذاكرة.']) },
];

function greetReply(q) {
  const t = String(q || '').trim();
  if (t.length > 40) return '';
  for (const g of GREETS) if (g.re.test(t)) return g.say();
  return '';
}

function cleanReply(t, q) {
  let s = String(t || '')
    .replace(/^(بناءً على|بناء على|حسب ما ذكرت|حسب ما قلت|وفقاً لـ|وفقا لـ|بالطبع|بالتأكيد|أكيد|سؤال جميل|سؤال ممتاز)[^\n]{0,60}[،:.\n]\s*/i, '')
    .replace(/^\s*(الإجابة هي|الجواب هو|الإجابة:|خليني أقولك|هقولك|هشرحلك|هجاوبك)\s*[:：]?\s*/i, '')
    .trim();
  s = s.replace(/([\u0600-\u06FF]{2,})([a-z]{1,5})(?=[\s\u0600-\u06FF]|$)/g, '$1');
  /* لو الموديل نادى عليه باسمه، بنشيل الاسم: هو زهق من «يا أمجد حسين» في كل رد */
  s = s.replace(/(^|[\s،.؟!\n])(?:يا\s+)?(?:أمجد|امجد)(?:\s+(?:حسين|الحسيني|حسيني))?\s*[،,]?\s*/g, '$1');
  s = dedupeSentences(stripStall(stripSources(s)));
  /* ممنوع حكاية «دورت في كتبك وملقيتش»: بنشيل الجملة كلها لو ظهرت */
  const noBookTalk = /(لم\s*[أا]جد|مالقيتش|مش\s*لاقي|بدور\s*في|دورت\s*في|بحثت\s*في|فتشت\s*في)[^.؟!\n]{0,60}(كتب|كتاب)/i;
  if (noBookTalk.test(s)) {
    const kept = s.split(/(?<=[.!?؟…])\s+/).filter((x) => !noBookTalk.test(x));
    s = kept.join(' ').trim();
    if (!s) s = 'قولّي أنت عايز تفهم إيه بالظبط، وأنا أشرحهولك على طول.';
  }
  const lines = s.split('\n');
  if (lines.length > 1 && /[؟?]\s*$/.test(lines[0])) {
    const qw = new Set(String(q || '').split(/\s+/).filter((w) => w.length > 2));
    const lw = lines[0].split(/\s+/).filter((w) => w.length > 2);
    const hit = lw.filter((w) => qw.has(w)).length;
    if (qw.size && lw.length && hit / lw.length > 0.6) s = lines.slice(1).join('\n').trim();
  }
  return s;
}

AL.greetReply = greetReply;

/* ---------- الإجابة ---------- */
function localAnswer(q, p) {
  const b = currentBook();
  if (p.id === 'summary' && b) {
    const s = summarize(b.text, 'full');
    if (s && s.length > 40) return s;
  }
  if (p.id === 'exam' && b) {
    return 'أقدر أعملك امتحان كامل من «' + b.name + '». افتح تبويب الامتحان واضغط «ولّد امتحان من الكتاب»، وهتلاقي اختياري وصح أو خطأ ومقالي.';
  }
  const hits = searchBooks(q);
  if (hits.length) {
    const top = hits.slice(0, 3);
    return 'خلاصة اللي عندك:\n' + top.map((h) => '• ' + h.s).join('\n');
  }
  if (b) {
    const kws = keywords(q, 3);
    const ss = sentences(b.text).filter((s) => kws.some((k) => normalize(s).includes(k))).slice(0, 3);
    if (ss.length) return `أقرب حاجة في «${b.name}»:\n${ss.map((s) => '• ' + s).join('\n')}`;
  }
  return 'قولّي أنت عايز تفهم إيه بالظبط، وأنا أشرحهولك على طول. ولو تحب أدورلك على النت قوللي.';
}

/* ---------- مصادر مجانية من غير أي مفتاح ---------- */
const WEBCACHE = new Map();
function webGetText(url, ms) {
  const ck = String(url || '');
  const hit = WEBCACHE.get(ck);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return Promise.resolve(hit.v);
  return webGetText0(url, ms).then((t) => {
    if (t) WEBCACHE.set(ck, { t: Date.now(), v: t });
    if (WEBCACHE.size > 120) WEBCACHE.clear();
    return t;
  });
}

function webGetText0(url, ms) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(''); } }, (ms || 7000) + 1500);
    const finish = (t) => { if (done) return; done = true; clearTimeout(timer); resolve(t || ''); };
    try {
      if (AL.N && AL.N.webGet && AL.webGetP) {
        AL.webGetP(url, ms || 7000).then((r) => finish(r && r.status === 200 ? r.body : '')).catch(() => finish(''));
      } else {
        fetch(url).then((r) => (r.ok ? r.text() : '')).then(finish).catch(() => finish(''));
      }
    } catch (e) { finish(''); }
  });
}

function tidy(s) {
  return String(s || '').replace(/<!\[CDATA\[|\]\]>/g, ' ')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(/&[a-zA-Z#0-9]+;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

async function wikiSearch(q) {
  const out = [];
  const urls = [
    'https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&format=json&srlimit=4&origin=*',
    'https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&format=json&srlimit=3&origin=*',
  ];
  for (const u of urls) {
    if (out.length >= 4) break;
    const t = await webGetText(u, 6000);
    if (!t) continue;
    try {
      const d = JSON.parse(t);
      for (const it of (((d.query || {}).search) || [])) {
        const sn = tidy(it.snippet);
        if (it.title) out.push({ title: tidy(it.title), snippet: sn, source: 'wiki' });
      }
    } catch (e) {}
  }
  return out;
}

/* بحث جوّه موقع معيّن: بيستغل فهرس داك داك لما الموقع نفسه يرفض طلبنا */
async function siteSearch(domain, q, need) {
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const u = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent('site:' + domain + ' ' + term);
  const t = await webGetText(u, 7000);
  if (!t || t.indexOf('result__a') < 0) return [];
  const out = [];
  const parts = String(t).split('result__a');
  for (let i = 1; i < parts.length && out.length < (need || 3); i++) {
    const chunk = parts[i];
    const tm = chunk.match(/^[^>]*>([\s\S]*?)<\/a>/);
    if (!tm) continue;
    const title = cleanTitle(tm[1]);
    if (!title) continue;
    let snip = '';
    const sm = chunk.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    if (sm) snip = tidy(sm[1]).slice(0, 220);
    out.push({ title: title, snippet: snip, source: 'web' });
  }
  return out;
}

/* ---------- محرّك بحث أوسع: أخبار عربية، كتب إسلامية، بحث أكاديمي ---------- */
const ARFEEDS = {
  sky: 'https://www.skynewsarabia.com/rss',
  aj: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9',
  bbc: 'https://feeds.bbci.co.uk/arabic/rss.xml',
  amay: 'https://www.almasryalyoum.com/rss/rssfeed',
  dw: 'https://rss.dw.com/rdf/rss-ar-all',
  fr24: 'https://www.france24.com/ar/rss',
  rt: 'https://arabic.rt.com/rss/',
  youm7: 'https://www.youm7.com/rss/SectionRss?SectionID=65',
  hespress: 'https://www.hespress.com/feed',
};
const GTOPIC = { world: 'WORLD', sport: 'SPORTS', tech: 'TECHNOLOGY', egypt: 'NATION' };
/* صحف عالمية اتأكدنا إن الـRSS بتاعها بيرد فعلاً */
const WORLDFEEDS = {
  bbcw: 'http://feeds.bbci.co.uk/news/world/rss.xml',
  ajen: 'https://www.aljazeera.com/xml/rss/all.xml',
  skyen: 'https://feeds.skynews.com/feeds/rss/world.xml',
  fr24en: 'https://www.france24.com/en/rss',
  nytw: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
  cnn: 'http://rss.cnn.com/rss/edition_world.rss',
  arabnews: 'https://www.arabnews.com/rss.xml',
};
/* الصحف والمحطات بالاسم: بنسأل فهرس الأخبار عن الموقع نفسه، فيشتغل حتى لو الموقع قافل الـRSS */
const OUTLETS = [
  ['اليوم السابع', 'youm7.com'],
  ['أخبار اليوم', 'akhbarelyom.com'],
  ['الشروق', 'shorouknews.com'],
  ['مصراوي', 'masrawy.com'],
  ['الوطن', 'elwatannews.com'],
  ['القاهرة 24', 'cairo24.com'],
  ['صدى البلد', 'elbalad.news'],
  ['المصري اليوم', 'almasryalyoum.com'],
  ['الأهرام', 'ahram.org.eg'],
  ['العربية', 'alarabiya.net'],
  ['الجزيرة', 'aljazeera.net'],
  ['سكاي نيوز', 'skynewsarabia.com'],
  ['بي بي سي', 'bbc.com'],
  ['سي إن إن', 'cnn.com'],
  ['رويترز', 'reuters.com'],
  ['فرانس 24', 'france24.com'],
  ['العين', 'al-ain.com'],
  ['الخليج', 'alkhaleej.ae'],
  ['عربي 21', 'arabi21.com'],
  ['ميدل إيست آي', 'middleeasteye.net'],
];

/* أخبار موقع بعينه: الفهرس بيجيب أحدث اللي عنده منه */
async function outletSearch(q) {
  const s = String(q || '');
  const term = qterms(s) || s;
  const named = OUTLETS.filter((o) => s.indexOf(o[0]) >= 0);
  const picks = named.length ? named.slice(0, 2) : [OUTLETS[(term.length + s.length) % OUTLETS.length]];
  const jobs = picks.map((o) => {
    const query = 'site:' + o[1] + (term ? ' ' + term : '');
    const u = 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=ar&gl=EG&ceid=EG:ar';
    return feedFrom(u, 6);
  });
  const res = await Promise.all(jobs.map((j) => Promise.resolve(j).catch(() => [])));
  const out = [];
  for (const list of res) for (const it of (list || [])) { if (out.length < 4) out.push(it); }
  return out;
}

function feedItems(xml, max) {
  const out = [];
  const re = /<item[ >]([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(String(xml || ''))) && out.length < (max || 5)) {
    const b = m[1];
    const title = tidy((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
    const desc = tidy((b.match(/<description>([\s\S]*?)<\/description>/) || [])[1]);
    const src = tidy((b.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1]);
    if (title) out.push({ title: title, snippet: desc.slice(0, 220), source: 'news', outlet: arOutlet(src) });
  }
  return out;
}

/* أسماء الصحف بالعربي: مفيش حرف إنجليزي يظهر على الشاشة */
const OUTLET_AR = [
  [/masrawy|مصراوي/i, 'مصراوي'],
  [/al ?jazeera|الجزيرة/i, 'الجزيرة'],
  [/bbc|بي بي سي/i, 'بي بي سي عربي'],
  [/sky ?news|سكاي/i, 'سكاي نيوز عربية'],
  [/youm ?7|اليوم السابع/i, 'اليوم السابع'],
  [/al ?arabiya|العربية/i, 'العربية'],
  [/ahram|الأهرام/i, 'الأهرام'],
  [/masry|المصري/i, 'المصري اليوم'],
  [/cnn/i, 'سي إن إن'],
  [/reuters|رويترز/i, 'رويترز'],
  [/google|جوجل/i, 'جوجل'],
  [/bing|بينج/i, 'بينج'],
];

function arOutlet(name) {
  const s = tidy(name);
  if (!s) return '';
  for (const [re, ar] of OUTLET_AR) if (re.test(s)) return ar;
  if (/[A-Za-z]/.test(s)) return 'خبر';
  return s;
}

/* اسم الموقع بيتشال من عنوان الخبر عشان مفيش مصدر يتقال */
function cleanTitle(t) {
  let x = tidy(t);
  x = x.replace(/\s+[-–—|]\s+[^-–—|]{2,40}$/, '');
  x = x.replace(/^(عاجل|breaking)\s*[:：\-–—]\s*/i, '');
  return x.trim();
}

function qwords(s) {
  return normalize(String(s || '')).split(/[^\w\u0600-\u06FF]+/).filter((w) => w.length >= 4);
}

function keepRelevant(list, q, need) {
  const ws = qwords(q);
  if (!ws.length) return [];
  const hit = (it) => ws.some((w) => normalize(it.title + ' ' + it.snippet).includes(w));
  return list.filter(hit).slice(0, need || 2);
}

async function gnSearch(q, max) {
  const u = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ar&gl=EG&ceid=EG:ar';
  const t = await webGetText(u, 6000);
  return feedItems(t, max || 4).map((it) => ({ title: cleanTitle(it.title), snippet: it.snippet, source: 'news', outlet: arOutlet(it.outlet) }));
}

async function feedFrom(url, max, outlet) {
  const t = await webGetText(url, 6000);
  return feedItems(t, max || 4).map((it) => ({ title: cleanTitle(it.title), snippet: it.snippet, source: 'news', outlet: arOutlet(outlet || it.outlet) }));
}

/* الصحف العربية: RSS بتاعها لو رد، وإلا فهرس أخبار جوجل على الدومين بتاعها */
const OUTLET_FEEDS = [
  { name: 'الجزيرة', rss: ARFEEDS.aj, domain: 'aljazeera.net' },
  { name: 'بي بي سي عربي', rss: ARFEEDS.bbc, domain: 'bbc.com' },
  { name: 'سكاي نيوز عربية', rss: ARFEEDS.sky, domain: 'skynewsarabia.com' },
  { name: 'اليوم السابع', rss: ARFEEDS.youm7, domain: 'youm7.com' },
  { name: 'مصراوي', rss: 'https://www.masrawy.com/rss', domain: 'masrawy.com' },
];

async function outletFeed(o, q, max) {
  let list = [];
  try { list = await feedFrom(o.rss, 8, o.name); } catch (e) { list = []; }
  if (!list.length) {
    const u = 'https://news.google.com/rss/search?q=' + encodeURIComponent('site:' + o.domain + (q ? ' ' + q : '')) + '&hl=ar&gl=EG&ceid=EG:ar';
    try { list = await feedFrom(u, 8, o.name); } catch (e) { list = []; }
  }
  return q ? keepRelevant(list, q, max || 2) : list.slice(0, max || 2);
}

async function bingNews(q, max) {
  const u = 'https://www.bing.com/news/search?q=' + encodeURIComponent(q || 'أخبار') + '&format=RSS&setlang=ar';
  const t = await webGetText(u, 7000);
  return feedItems(t, max || 6).map((it) => ({ title: cleanTitle(it.title), snippet: it.snippet, source: 'news', outlet: arOutlet(it.outlet) || 'بينج' }));
}

/* كل الأخبار في مكان واحد: جوجل ← بينج ← الصحف العربية، ومن غير تكرار */
export async function newsAll(q, max) {
  const want = max || 6;
  const term = String(q || '').trim() || 'أخبار مصر';
  const jobs = [gnSearch(term, 6), bingNews(term, 6)];
  for (const o of OUTLET_FEEDS) jobs.push(outletFeed(o, String(q || '').trim(), 2));
  const res = await Promise.all(jobs.map((j) => Promise.resolve(j).catch(() => [])));
  const out = [];
  const seen = new Set();
  for (const list of res) {
    for (const it of (list || [])) {
      const k = normalize(cleanTitle(it.title)).replace(/\s+/g, '').slice(0, 40);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push({ title: cleanTitle(it.title), snippet: it.snippet || '', outlet: arOutlet(it.outlet), source: 'news' });
      if (out.length >= want) break;
    }
    if (out.length >= want) break;
  }
  return out;
}

function topicFor(q) {
  const s = String(q || '');
  if (/رياضة|مباراة|ماتش|دوري|كورة|منتخب|هدف|ملعب/.test(s)) return GTOPIC.sport;
  if (/تقنية|تكنولوجيا|موبايل|هاتف|إنترنت|انترنت|ذكاء اصطناعي|تطبيق|كمبيوتر/.test(s)) return GTOPIC.tech;
  if (/مصر|القاهرة|الداخل|الجيش|البرلمان|الجنيه/.test(s)) return GTOPIC.egypt;
  if (/عالم|دولي|خارجية|حرب|غزة|سوريا|السودان|أمريكا|اوروبا|أوروبا/.test(s)) return GTOPIC.world;
  return '';
}

function pickFeeds(q, n) {
  const keys = Object.keys(ARFEEDS);
  const h = qwords(q).join('').length + String(q || '').length;
  const out = [];
  for (let i = 0; i < (n || 2); i++) out.push(ARFEEDS[keys[(h + i * 3) % keys.length]]);
  return out;
}

async function newsSearch(q) {
  const out = await newsAll(q, 6).catch(() => []);
  if (out.length >= 4) return out;
  const tp = topicFor(q);
  const extra = [];
  if (tp === GTOPIC.world || /[a-z]{4,}/i.test(String(q || '').replace(/[\u0600-\u06FF]/g, ''))) {
    const wk = Object.keys(WORLDFEEDS);
    const w1 = WORLDFEEDS[wk[(String(q || '').length) % wk.length]];
    const w2 = WORLDFEEDS[wk[(String(q || '').length + 3) % wk.length]];
    extra.push(feedFrom(w1, 8).then((l) => keepRelevant(l, q, 2)));
    extra.push(feedFrom(w2, 8).then((l) => keepRelevant(l, q, 2)));
  }
  const more = await Promise.all(extra.map((j) => Promise.resolve(j).catch(() => [])));
  const seen = new Set(out.map((i) => normalize(i.title).slice(0, 40)));
  for (const list of more) {
    for (const it of (list || [])) {
      const k = normalize(it.title).slice(0, 40);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(it);
      if (out.length >= 8) break;
    }
  }
  return out.slice(0, 8);
}

async function islamicSearch(q) {
  const out = [];
  const tj = webGetText('https://api.turath.io/search?q=' + encodeURIComponent(q), 7000);
  const qj = webGetText('https://api.quran.com/api/v4/search?q=' + encodeURIComponent(q) + '&size=3', 6000);
  const both = await Promise.all([tj, qj]);
  try {
    const d = JSON.parse(both[0]);
    for (const it of ((d && d.data) || []).slice(0, 4)) {
      let m = {};
      try { m = JSON.parse(it.meta || '{}'); } catch (e) { m = {}; }
      const txt = tidy(it.text || it.snip || '').slice(0, 240);
      if (!txt) continue;
      const name = (m.book_name || 'كتاب') + (m.author_name ? ' — ' + m.author_name : '');
      out.push({ title: name, snippet: txt, source: 'ref' });
    }
  } catch (e) {}
  try {
    const d = JSON.parse(both[1]);
    for (const it of (((d && d.search) || {}).results || []).slice(0, 2)) {
      const txt = tidy(it.text || '');
      if (txt) out.push({ title: 'آية ' + (it.verse_key || ''), snippet: txt, source: 'ref' });
    }
  } catch (e) {}
  return out;
}

async function iaBooks(q) {
  const u = 'https://archive.org/services/search/beta/page_production/?service_backend=fts&user_query=' +
    encodeURIComponent(q) + '&hits_per_page=3&page=1';
  const t = await webGetText(u, 8000);
  const out = [];
  try {
    const d = JSON.parse(t);
    const hits = ((((d || {}).response || {}).body || {}).hits || {}).hits || [];
    for (const h of hits.slice(0, 3)) {
      const f = h.fields || {};
      const hl = (((h.highlight || {}).text) || [])[0] || '';
      const sn = tidy(String(hl).replace(/\{\{\{|\}\}\}/g, '')).replace(/\([٠-٩0-9]{1,3}\)/g, ' ').slice(0, 240);
      const name = tidy(f.title || f.file_basename || '');
      if (sn) out.push({ title: name || 'صفحة من كتاب', snippet: sn, source: 'ref' });
    }
  } catch (e) {}
  return out;
}

const STOPAR = ['ايه','عايز','عاوز','ممكن','مين','فين','امتي','ليه','ازاي','هل','عن','في','من','علي','مع','او','و','اللي','التي','الذي','ده','دي','هو','هي','كذا','يا','صاحبي','قولي','قول','قلي','عرفني','اشرحلي','اشرح','يعني','اخبار','اخر','احدث','دلوقتي','النهارده','دراسه','بحث','كتاب','صفحه','مصدر','مرجع','حكم','علاج','اعراض','مرض','عايزه','حديث','جديد','مواعيد','تذاكر','طقس','الجو','سعر','اسعار','نتيجه','مباراه'];
function anorm(w) {
  return String(w || '').replace(/[\u064B-\u0652]/g, '').replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
}
function qterms(q) {
  const ws = String(q || '').replace(/[؟?!.،,«»"']/g, ' ').split(/\s+/).filter(Boolean);
  const keep = [];
  for (const w of ws) {
    let n = anorm(w);
    if (n.length > 2 && n.indexOf('و') === 0 && STOPAR.indexOf(n.slice(1)) >= 0) n = n.slice(1);
    if (n.length > 2 && STOPAR.indexOf(n) < 0 && keep.indexOf(w) < 0) keep.push(w);
  }
  return (keep.length ? keep : ws).slice(0, 5).join(' ');
}

async function enFromTitle(title) {
  if (!title) return '';
  const u = 'https://ar.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=en&format=json&origin=*&titles=' +
    encodeURIComponent(title);
  const r = await webGetText(u, 6000);
  try {
    const pages = ((JSON.parse(r) || {}).query || {}).pages || {};
    for (const k in pages) {
      const ll = pages[k].langlinks || [];
      if (ll.length && ll[0]['*']) return String(ll[0]['*']);
    }
  } catch (e) {}
  return '';
}

async function trEn(text) {
  const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t&q=' + encodeURIComponent(text);
  const t = await webGetText(u, 6000);
  try {
    const d = JSON.parse(t);
    const parts = ((d && d[0]) || []).map((x) => (x && x[0]) || '').join(' ').trim();
    if (parts && !/[؀-ۿ]/.test(parts)) return parts;
  } catch (e) {}
  const u2 = 'https://api.mymemory.translated.net/get?langpair=ar|en&q=' + encodeURIComponent(text);
  const t2 = await webGetText(u2, 7000);
  try {
    const d2 = JSON.parse(t2);
    const s2 = String((((d2 || {}).responseData) || {}).translatedText || '').trim();
    if (s2 && !/[\u0600-\u06FF]/.test(s2)) return s2;
  } catch (e) {}
  return '';
}

async function toEnglish(q) {
  const base = qterms(q);
  const tr = await trEn(base || q);
  if (tr) return tr;
  const tries = [];
  const t1 = qterms(q);
  if (t1) tries.push(t1);
  const ws = t1.split(/\s+/);
  if (ws.length > 2) tries.push(ws.slice(-2).join(' '));
  for (const t of tries) {
    const u = 'https://ar.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=1&srsearch=' +
      encodeURIComponent(t);
    const r = await webGetText(u, 6000);
    let title = '';
    try { title = ((((JSON.parse(r) || {}).query || {}).search) || [])[0].title || ''; } catch (e) { title = ''; }
    const en = await enFromTitle(title);
    if (en) return en;
  }
  return '';
}

async function medSearch(q) {
  const out = [];
  const en = await toEnglish(q);
  const term = en || qterms(q);
  const t2 = await webGetText('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=4&sort=relevance&term=' +
    encodeURIComponent(term), 7000);
  let ids = [];
  try { ids = (((JSON.parse(t2) || {}).esearchresult) || {}).idlist || []; } catch (e) { ids = []; }
  if (ids.length) {
    const t3 = await webGetText('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=' +
      ids.join(','), 7000);
    try {
      const res = ((JSON.parse(t3) || {}).result) || {};
      for (const id of ids) {
        const it = res[id] || {};
        const title = tidy(it.title || '');
        if (!title) continue;
        const jr = tidy(it.fulljournalname || it.source || '');
        const yr = it.pubdate ? ' (' + String(it.pubdate).split(' ')[0] + ')' : '';
        out.push({ title: title + yr, snippet: jr, source: 'med' });
      }
    } catch (e) {}
  }
  if (!out.length) {
    const t = await webGetText('https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&pageSize=3&resultType=lite&query=' +
      encodeURIComponent(term), 9000);
    try {
      for (const r of (((JSON.parse(t) || {}).resultList) || {}).result || []) {
        const title = tidy(r.title || '');
        if (title) out.push({ title: title, snippet: tidy(r.journalTitle || '') + (r.pubYear ? ' (' + r.pubYear + ')' : ''), source: 'med' });
      }
    } catch (e) {}
  }
  return out.slice(0, 4);
}

async function booksSearch(q) {
  const out = [];
  const en = await toEnglish(q);
  const term = en || qterms(q);
  const t = await webGetText('https://openlibrary.org/search.json?limit=4&q=' + encodeURIComponent(term), 7000);
  try {
    for (const it of ((JSON.parse(t) || {}).docs || []).slice(0, 4)) {
      const title = tidy(it.title || '');
      if (!title) continue;
      const au = tidy((it.author_name || [])[0] || '');
      const yr = it.first_publish_year ? ' (' + it.first_publish_year + ')' : '';
      out.push({ title: title, snippet: (au + yr).trim(), source: 'book' });
    }
  } catch (e) {}
  return out;
}

async function academicSearch(q) {
  const out = [];
  const en = await toEnglish(q);
  const term = en || qterms(q);
  const ou = 'https://api.openalex.org/works?per-page=3&search=' + encodeURIComponent(term);
  const cu = 'https://api.crossref.org/works?rows=2&query=' + encodeURIComponent(term);
  const both = await Promise.all([webGetText(ou, 7000), webGetText(cu, 7000)]);
  try {
    for (const w of ((JSON.parse(both[0]) || {}).results || []).slice(0, 3)) {
      const title = tidy(w.display_name || w.title || '');
      if (!title) continue;
      const yr = w.publication_year ? ' (' + w.publication_year + ')' : '';
      out.push({ title: title, snippet: (tidy(w.type || '') + yr).trim(), source: 'acad' });
    }
  } catch (e) {}
  try {
    for (const w of ((((JSON.parse(both[1]) || {}).message || {}).items) || []).slice(0, 2)) {
      const title = tidy(((w.title || [])[0]) || '');
      if (!title) continue;
      const jr = tidy(((w['container-title'] || [])[0]) || '');
      const yr = (((w.issued || {})['date-parts'] || [])[0] || [])[0] || '';
      out.push({ title: title, snippet: (jr + ' ' + yr).trim(), source: 'acad' });
    }
  } catch (e) {}
  return out.slice(0, 4);
}

async function wikidataSearch(q) {
  const out = [];
  const u = 'https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&limit=3&language=ar&uselang=ar&search=' +
    encodeURIComponent(q);
  const t = await webGetText(u, 6000);
  try {
    const d = JSON.parse(t);
    for (const it of ((d && d.search) || []).slice(0, 3)) {
      const lab = tidy(it.label || it.title || '');
      const desc = tidy(it.description || '');
      if (lab) out.push({ title: lab, snippet: desc, source: 'ent' });
    }
  } catch (e) {}
  return out;
}

/* ---------- بحث نت حقيقي بمفتاح (Serper أولاً، وبعده Tavily) ---------- */
/* حط المفتاح هنا بين علامتين التنصيص، وهو كفاية عشان يشتغل */
const SERPER_KEY = '';
const TAVILY_KEY = '';
/* محرّك البحث المخصّص بتاع جوجل: بيشتغل من غير مفتاح، الصفحة بتتقرا جوه التطبيق */
const CSE_CX = '';

function apiKeyOf(name) {
  return name === 'serper' ? SERPER_KEY : name === 'tavily' ? TAVILY_KEY : '';
}

function webPostText(url, headers, body, ms) {
  return new Promise((resolve) => {
    if (!(AL.N && AL.N.webPost && AL.webPostP)) { resolve(''); return; }
    AL.webPostP(url, headers, body, ms || 15000)
      .then((r) => resolve(r && r.status === 200 ? r.body : ''))
      .catch(() => resolve(''));
  });
}

async function serperSearch(q) {
  if (!SERPER_KEY) return [];
  const body = JSON.stringify({ q: qterms(q) || String(q || ''), gl: 'eg', hl: 'ar', num: 10 });
  const t = await webPostText('https://google.serper.dev/search', { 'X-API-KEY': SERPER_KEY }, body, 15000);
  const out = [];
  try {
    const d = JSON.parse(t);
    const push = (title, snip) => {
      const tt = cleanTitle(title || '');
      const ss = tidy(snip || '').slice(0, 240);
      if (tt && ss) out.push({ title: tt, snippet: ss, source: 'web' });
      else if (tt) out.push({ title: tt, snippet: '', source: 'web' });
    };
    const ab = d.answerBox || {};
    if (ab.answer || ab.snippet) push(ab.title || 'إجابة سريعة', ab.answer || ab.snippet);
    const kg = d.knowledgeGraph || {};
    if (kg.title) push(kg.title, kg.description);
    for (const it of (d.organic || []).slice(0, 6)) push(it.title, it.snippet);
  } catch (e) {}
  return out.slice(0, 6);
}

async function tavilySearch(q) {
  if (!TAVILY_KEY) return [];
  const body = JSON.stringify({ query: qterms(q) || String(q || ''), search_depth: 'basic', max_results: 5 });
  const t = await webPostText('https://api.tavily.com/search', { Authorization: 'Bearer ' + TAVILY_KEY }, body, 18000);
  const out = [];
  try {
    const d = JSON.parse(t);
    for (const it of ((d && d.results) || []).slice(0, 5)) {
      const tt = cleanTitle(it.title || '');
      const ss = tidy(it.content || '').slice(0, 240);
      if (tt) out.push({ title: tt, snippet: ss, source: 'web' });
    }
  } catch (e) {}
  return out.slice(0, 5);
}

/* ---------- بحث ويب عام من غير أي مفتاح (احتياطي أخير) ---------- */
function ddgUnwrap(href) {
  let h = String(href || '');
  const m = h.match(/[?&]uddg=([^&]+)/);
  if (m) { try { h = decodeURIComponent(m[1]); } catch (e) {} }
  if (h.indexOf('//duckduckgo.com/l/') === 0) h = 'https://' + h.slice(2);
  return h;
}

async function ddgSearch(q) {
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const u = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(term);
  const t = await webGetText(u, 9000);
  if (!t || t.indexOf('result__a') < 0) return [];
  const out = [];
  const parts = String(t).split('result__a');
  for (let i = 1; i < parts.length && out.length < 5; i++) {
    const chunk = parts[i];
    const hm = chunk.match(/^[^>]*href="([^"]+)"/);
    const tm = chunk.match(/^[^>]*>([\s\S]*?)<\/a>/);
    if (!hm || !tm) continue;
    const title = cleanTitle(tm[1]);
    if (!title) continue;
    let snip = '';
    const sm = chunk.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    if (sm) snip = tidy(sm[1]).slice(0, 220);
    out.push({ title: title, snippet: snip, source: 'web' });
  }
  return out;
}

/* ---------- حقائق من مصادر مجانية: من غير مفتاح ولا تسجيل ولا سيرفر ---------- */
const CITIES = {
  'القاهرة': { ar: 'القاهرة', en: 'Cairo', country: 'Egypt', lat: 30.06, lon: 31.25 },
  'الجيزة': { ar: 'الجيزة', en: 'Giza', country: 'Egypt', lat: 30.01, lon: 31.21 },
  'الإسكندرية': { ar: 'الإسكندرية', en: 'Alexandria', country: 'Egypt', lat: 31.2, lon: 29.92 },
  'اسكندرية': { ar: 'الإسكندرية', en: 'Alexandria', country: 'Egypt', lat: 31.2, lon: 29.92 },
  'المنصورة': { ar: 'المنصورة', en: 'Mansoura', country: 'Egypt', lat: 31.04, lon: 31.38 },
  'طنطا': { ar: 'طنطا', en: 'Tanta', country: 'Egypt', lat: 30.79, lon: 31 },
  'أسيوط': { ar: 'أسيوط', en: 'Asyut', country: 'Egypt', lat: 27.18, lon: 31.18 },
  'اسيوط': { ar: 'أسيوط', en: 'Asyut', country: 'Egypt', lat: 27.18, lon: 31.18 },
  'سوهاج': { ar: 'سوهاج', en: 'Sohag', country: 'Egypt', lat: 26.56, lon: 31.69 },
  'الأقصر': { ar: 'الأقصر', en: 'Luxor', country: 'Egypt', lat: 25.69, lon: 32.64 },
  'الاقصر': { ar: 'الأقصر', en: 'Luxor', country: 'Egypt', lat: 25.69, lon: 32.64 },
  'أسوان': { ar: 'أسوان', en: 'Aswan', country: 'Egypt', lat: 24.09, lon: 32.9 },
  'اسوان': { ar: 'أسوان', en: 'Aswan', country: 'Egypt', lat: 24.09, lon: 32.9 },
  'المنيا': { ar: 'المنيا', en: 'Minya', country: 'Egypt', lat: 28.11, lon: 30.75 },
  'بورسعيد': { ar: 'بورسعيد', en: 'Port Said', country: 'Egypt', lat: 31.26, lon: 32.3 },
  'السويس': { ar: 'السويس', en: 'Suez', country: 'Egypt', lat: 29.97, lon: 32.53 },
  'الإسماعيلية': { ar: 'الإسماعيلية', en: 'Ismailia', country: 'Egypt', lat: 30.6, lon: 32.27 },
  'الغردقة': { ar: 'الغردقة', en: 'Hurghada', country: 'Egypt', lat: 27.26, lon: 33.81 },
  'شرم الشيخ': { ar: 'شرم الشيخ', en: 'Sharm el-Sheikh', country: 'Egypt', lat: 27.92, lon: 34.33 },
  'قنا': { ar: 'قنا', en: 'Qina', country: 'Egypt', lat: 26.16, lon: 32.72 },
  'مكة': { ar: 'مكة', en: 'Makkah', country: 'Saudi Arabia', lat: 21.42, lon: 39.83 },
  'المدينة': { ar: 'المدينة', en: 'Medina', country: 'Saudi Arabia', lat: 24.47, lon: 39.61 },
  'الرياض': { ar: 'الرياض', en: 'Riyadh', country: 'Saudi Arabia', lat: 24.71, lon: 46.68 },
  'جدة': { ar: 'جدة', en: 'Jeddah', country: 'Saudi Arabia', lat: 21.49, lon: 39.19 },
  'دبي': { ar: 'دبي', en: 'Dubai', country: 'United Arab Emirates', lat: 25.2, lon: 55.27 },
  'الكويت': { ar: 'الكويت', en: 'Kuwait City', country: 'Kuwait', lat: 29.38, lon: 47.98 },
  'الدوحة': { ar: 'الدوحة', en: 'Doha', country: 'Qatar', lat: 25.29, lon: 51.53 },
  'عمان': { ar: 'عمّان', en: 'Amman', country: 'Jordan', lat: 31.95, lon: 35.93 },
  'بيروت': { ar: 'بيروت', en: 'Beirut', country: 'Lebanon', lat: 33.89, lon: 35.5 },
  'بغداد': { ar: 'بغداد', en: 'Baghdad', country: 'Iraq', lat: 33.31, lon: 44.36 },
  'الخرطوم': { ar: 'الخرطوم', en: 'Khartoum', country: 'Sudan', lat: 15.5, lon: 32.56 },
  'تونس': { ar: 'تونس', en: 'Tunis', country: 'Tunisia', lat: 36.8, lon: 10.18 },
  'الجزائر': { ar: 'الجزائر', en: 'Algiers', country: 'Algeria', lat: 36.75, lon: 3.06 },
  'الرباط': { ar: 'الرباط', en: 'Rabat', country: 'Morocco', lat: 34.02, lon: -6.84 },
  'دمشق': { ar: 'دمشق', en: 'Damascus', country: 'Syria', lat: 33.51, lon: 36.29 },
  'صنعاء': { ar: 'صنعاء', en: "Sana'a", country: 'Yemen', lat: 15.37, lon: 44.19 },
  'اسطنبول': { ar: 'إسطنبول', en: 'Istanbul', country: 'Turkey', lat: 41.01, lon: 28.98 },
};
const HOME_CITY = CITIES['قنا'];

/* لو السؤال فيه مدينة معروفة نسأل عنها، وإلا فمدينته هو */
function cityFor(q) {
  const s = String(q || '');
  const keys = Object.keys(CITIES).sort((a, b) => b.length - a.length);
  for (const k of keys) if (s.indexOf(k) >= 0) return CITIES[k];
  return HOME_CITY;
}

/* أكواد حالة الجو: من أرقام قياسية لوصف بالعربي المفهوم */
function wxText(code) {
  const c = Number(code);
  if (!isFinite(c)) return '';
  if (c === 0) return 'صافي';
  if (c === 1) return 'صافي معظم الوقت';
  if (c === 2) return 'سحاب متفرق';
  if (c === 3) return 'غايم';
  if (c === 45 || c === 48) return 'شبورة';
  if (c >= 51 && c <= 57) return 'رذاذ';
  if (c >= 61 && c <= 67) return 'مطر';
  if (c >= 71 && c <= 77) return 'تلج';
  if (c >= 80 && c <= 82) return 'زخات مطر';
  if (c >= 85 && c <= 86) return 'زخات تلج';
  if (c >= 95) return 'عواصف رعدية';
  return '';
}

function jparse(t) { try { return JSON.parse(String(t || '')); } catch (e) { return null; } }

const WXQ = /طقس|الجو|حرارة|حراره|رطوبة|رطوبه|مطر|رياح/;
const PRAYQ = /مواقيت|الصلاة|الصلاه|وقت الصلاة|الفجر|العشاء|أذان|اذان|هجري|هجرية|هجريه|رمضان/;
const FXQ = /الدولار|دولار|اليورو|يورو|الريال|ريال|الدرهم|درهم|الجنيه|العملات|العملة|العمله|سعر الصرف/;
const GOLDQ = /الذهب|الدهب|جرام|عيار/;
const TECHQ = /برمجة|برمجه|كود|جافا|بايثون|جافاسكريبت|أندرويد|اندرويد|خطأ|error|exception/i;
const FACTQ = new RegExp([WXQ, PRAYQ, FXQ, GOLDQ, TECHQ].map((r) => r.source).join('|'), 'i');

async function weatherFact(q) {
  const c = cityFor(q);
  const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + c.lat + '&longitude=' + c.lon +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
  const d = jparse(await webGetText(u, 4500));
  const cur = (d && d.current) || {};
  const day = (d && d.daily) || {};
  const temp = Math.round(Number(cur.temperature_2m));
  if (!isFinite(temp)) return [];
  const bits = ['دلوقتي ' + temp + ' درجة'];
  const feel = Math.round(Number(cur.apparent_temperature));
  if (isFinite(feel) && Math.abs(feel - temp) >= 2) bits.push('حاسس إنها ' + feel);
  const w = wxText(cur.weather_code);
  if (w) bits.push(w);
  const mx = Math.round(Number((day.temperature_2m_max || [])[0]));
  const mn = Math.round(Number((day.temperature_2m_min || [])[0]));
  if (isFinite(mx) && isFinite(mn)) bits.push('النهاردة من ' + mn + ' لـ ' + mx);
  const pr = Number((day.precipitation_probability_max || [])[0]);
  if (isFinite(pr) && pr >= 20) bits.push('احتمال مطر ' + Math.round(pr) + '٪');
  const ws = Math.round(Number(cur.wind_speed_10m));
  if (isFinite(ws)) bits.push('الريح ' + ws + ' كم/س');
  return [{ title: 'الجو في ' + c.ar, snippet: bits.join('، '), source: 'fact' }];
}

async function prayerFact(q) {
  const c = cityFor(q);
  const u = 'https://api.aladhan.com/v1/timingsByCity?city=' + encodeURIComponent(c.en) +
    '&country=' + encodeURIComponent(c.country) + '&method=5';
  const d = jparse(await webGetText(u, 4500));
  const tm = (d && d.data && d.data.timings) || null;
  if (!tm || !tm.Fajr) return [];
  let snip = ['الفجر ' + tm.Fajr, 'الظهر ' + tm.Dhuhr, 'العصر ' + tm.Asr, 'المغرب ' + tm.Maghrib, 'العشاء ' + tm.Isha].join('، ');
  const hj = (d.data.date || {}).hijri;
  if (hj && hj.day && hj.month && hj.month.ar) snip += ' — ' + hj.day + ' ' + hj.month.ar + ' ' + hj.year;
  return [{ title: 'مواقيت الصلاة في ' + c.ar, snippet: snip, source: 'fact' }];
}

function fxLines(rates) {
  if (!rates || !rates.EGP) return [];
  const egp = Number(rates.EGP);
  const per = (code) => (rates[code] ? egp / Number(rates[code]) : 0);
  const rows = [['الدولار', per('USD')], ['اليورو', per('EUR')], ['الجنيه الإسترليني', per('GBP')], ['الريال السعودي', per('SAR')], ['الدرهم الإماراتي', per('AED')], ['الدينار الكويتي', per('KWD')]];
  const out = [];
  for (const r of rows) if (isFinite(r[1]) && r[1] > 0) out.push(r[0] + ' ' + r[1].toFixed(2) + ' جنيه');
  return out;
}

async function fxFact() {
  const d = jparse(await webGetText('https://open.er-api.com/v6/latest/USD', 4500));
  const lines = fxLines((d && d.rates) || null);
  if (!lines.length) return [];
  return [{ title: 'سعر العملات بالجنيه', snippet: lines.join('، '), source: 'fact' }];
}

async function goldFact() {
  const both = await Promise.all([
    webGetText('https://api.gold-api.com/price/XAU', 4500),
    webGetText('https://open.er-api.com/v6/latest/USD', 4500),
  ]);
  const g = jparse(both[0]);
  const usd = Number(g && g.price);
  if (!isFinite(usd) || usd <= 0) return [];
  const d = jparse(both[1]);
  const egp = Number((d && d.rates && d.rates.EGP) || 0);
  const gram24 = usd / 31.1035;
  let snip;
  if (isFinite(egp) && egp > 0) {
    const g24 = gram24 * egp;
    snip = 'عيار 24 ' + Math.round(g24) + ' جنيه للجرام، عيار 21 ' + Math.round(g24 * 0.875) + '، عيار 18 ' + Math.round(g24 * 0.75);
  } else {
    snip = 'الأونصة ' + Math.round(usd) + ' دولار';
  }
  return [{ title: 'سعر الذهب', snippet: snip, source: 'fact' }];
}

async function techFact(q) {
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const both = await Promise.all([
    webGetText('https://hn.algolia.com/api/v1/search?query=' + encodeURIComponent(term) + '&hitsPerPage=3', 4500),
    webGetText('https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=' + encodeURIComponent(term) + '&site=stackoverflow&pagesize=3', 4500),
  ]);
  const out = [];
  const hj = jparse(both[0]);
  for (const it of ((hj && hj.hits) || []).slice(0, 3)) {
    const t = tidy(it.title || '');
    if (t) out.push({ title: t, snippet: tidy(it.story_text || '').slice(0, 180), source: 'fact' });
  }
  const sj = jparse(both[1]);
  for (const it of ((sj && sj.items) || []).slice(0, 3)) {
    const t = tidy(it.title || '');
    if (t) out.push({ title: t, snippet: tidy((it.tags || []).join(' ')), source: 'fact' });
  }
  return out;
}

async function factSearch(q) {
  const s = String(q || '');
  const jobs = [];
  if (WXQ.test(s)) jobs.push(weatherFact(s));
  if (PRAYQ.test(s)) jobs.push(prayerFact(s));
  if (FXQ.test(s)) jobs.push(fxFact());
  if (GOLDQ.test(s)) jobs.push(goldFact());
  if (TECHQ.test(s)) jobs.push(techFact(s));
  if (!jobs.length) return [];
  const res = await Promise.all(jobs.map((p) => Promise.resolve(p).catch(() => [])));
  const out = [];
  for (const l of res) for (const it of (l || [])) out.push(it);
  return out;
}

/* أخبار حديثة من فهرس تاني غير جوجل: بيغطي عربي وإنجليزي، ولو الخدمة زحمت بيسكت */
async function gdeltSearch(q) {
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const ck = 'gd:' + term;
  const hit = WEBCACHE.get(ck);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.v;
  const ar = /[\u0600-\u06FF]/.test(String(q || ''));
  const query = term + (ar ? ' sourcelang:ara' : '');
  const u = 'https://api.gdeltproject.org/api/v2/doc/doc?query=' + encodeURIComponent(query) +
    '&mode=artlist&format=json&maxrecords=6&sort=datedesc';
  const d = jparse(await webGetText(u, 6000));
  const out = [];
  for (const a of ((d && d.articles) || [])) {
    const t = cleanTitle(a.title || '');
    if (t) out.push({ title: t, snippet: '', source: 'news' });
    if (out.length >= 4) break;
  }
  if (out.length) {
    WEBCACHE.set(ck, { t: Date.now(), v: out });
    if (WEBCACHE.size > 120) WEBCACHE.clear();
  }
  return out;
}

/* ---------- محرّك البحث المخصّص: الأولوية الأولى للويب العام ---------- */
/* وظيفة ليها وقتها الخاص: المصادر البطيئة بتاخد وقت أطول من غير ما تعطّل الباقي */
function job(p, ms) { const x = Promise.resolve(p).catch(() => []); x.cap = ms || 1400; return x; }

function withCap(p, ms) {
  return Promise.race([
    Promise.resolve(p).catch(() => []),
    new Promise((r) => setTimeout(() => r([]), ms || 4000)),
  ]);
}

/* لو المحرّك اتأخر أو اتحجب مرة، منحاولش تاني لمدة 10 دقايق عشان الرد يفضل سريع */
let CSE_DOWN_UNTIL = 0;

async function cseSearch(q) {
  if (!CSE_CX) return [];
  if (!(AL.N && AL.N.cseSearch && AL.cseP)) return [];
  if (Date.now() < CSE_DOWN_UNTIL) return [];
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const ck = 'cse:' + term;
  const hit = WEBCACHE.get(ck);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.v;
  let out = [];
  try {
    const r = await AL.cseP(CSE_CX, term, 7000);
    if (r && r.status === 200 && r.body) {
      const arr = JSON.parse(r.body);
      for (const it of (arr || []).slice(0, 6)) {
        const tt = cleanTitle(it && it.t ? it.t : '');
        if (!tt) continue;
        out.push({ title: tt, snippet: tidy(it.s || '').slice(0, 240), source: 'web' });
      }
    } else {
      CSE_DOWN_UNTIL = Date.now() + 10 * 60 * 1000;
    }
  } catch (e) { out = []; }
  if (out.length) {
    WEBCACHE.set(ck, { t: Date.now(), v: out });
    if (WEBCACHE.size > 120) WEBCACHE.clear();
  }
  return out;
}

async function webApiSearch(q) {
  let out = [];
  if (SERPER_KEY) out = await serperSearch(q);
  if (!out.length && TAVILY_KEY) out = await tavilySearch(q);
  return out;
}

/* مراجع عربية وإسلامية مجانية من غير مفتاح: ويكي مصدر والقرآن الكريم */
async function wikisourceSearch(q) {
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const u = 'https://ar.wikisource.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(term) + '&format=json&srlimit=4&origin=*';
  const t = await webGetText(u, 7000);
  const out = [];
  try {
    const d = JSON.parse(t);
    for (const it of (((d.query || {}).search) || [])) {
      const tt = tidy(it.title || '').replace(/\/$/, '').replace(/\//g, ' — ');
      if (!tt) continue;
      out.push({ title: tt, snippet: tidy(it.snippet).slice(0, 200), source: 'books' });
    }
  } catch (e) {}
  return out;
}

async function quranSearch(q) {
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const u = 'https://api.alquran.cloud/v1/search/' + encodeURIComponent(term) + '/all/ar';
  const t = await webGetText(u, 8000);
  const out = [];
  try {
    const d = JSON.parse(t);
    for (const it of ((((d || {}).data || {}).matches) || []).slice(0, 4)) {
      const sn = tidy(it.text).slice(0, 220);
      if (!sn) continue;
      const sn2 = it.surah && it.surah.name ? tidy(it.surah.name) : '';
      out.push({ title: sn2 || 'آية', snippet: sn, source: 'quran' });
    }
  } catch (e) {}
  return out;
}

const RELIGQ = /(قرآن|قران|آية|ايه قرآن|سورة|سوره|تفسير|حديث|أحاديث|احاديث|سنة نبوية|صلاة|صلاه|زكاة|زكاه|صوم|صيام|حج|عمرة|عمره|فقه|مذهب|فتوى|حلال|حرام|ربا|عقيدة|توحيد|أذكار|اذكار|دعاء|صحابي|صحابة|بخاري|مسلم|الترمذي|أبو داود|النسائي|ابن ماجه|إسلام|اسلام|شريعة|شريعه|ميراث|طلاق|جنازة|وضوء|الوضوء)/;
const MEDQ = /(مرض|أعراض|اعراض|علاج|دواء|جرعة|جرعه|فيتامين|سكري|ضغط الدم|التهاب|فيروس|بكتيريا|سرطان|تطعيم|لقاح|صحة|صحه|طبيب|دكتور|مستشفى|تحليل دم|اكتئاب|قلق|أرق|تغذية|تغذيه|رجيم|مناعة|مناعه|كلى|كبد|قلب|صداع|سخونية|أنيميا|انيميا|سمنة|سمنه|هرمون)|(^|\s)(ألم|الم|وجع|حرارة)(\s|$)/;
const BOOKQ = /(كتاب|روايه|رواية|مؤلف|مولف|ديوان|سلسلة كتب)/;
const ACADQ = /(بحث علمي|دراسة|دراسه|ورقة بحثية|ورقه بحثيه|أكاديمي|اكاديمي|مرجع علمي|مقال علمي|رسالة ماجستير|دكتوراه)/;

const ACACHE = new Map();

/* نتائج جوجل نفسها: بتتقري من صفحة البحث جوه التطبيق، من غير أي مفتاح ولا حساب */
let GOOGLE_DOWN_UNTIL = 0;
async function googleSearch(q) {
  if (!(AL.N && AL.N.googleSearch && AL.googleP)) return [];
  if (Date.now() < GOOGLE_DOWN_UNTIL) return [];
  const term = qterms(q) || String(q || '');
  if (!term) return [];
  const ck = 'g:' + term;
  const hit = WEBCACHE.get(ck);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.v;
  let out = [];
  try {
    const r = await AL.googleP(term, 8000);
    if (r && r.status === 200 && r.body) {
      const arr = JSON.parse(r.body);
      for (const it of (arr || []).slice(0, 6)) {
        const tt = cleanTitle(it && it.t ? it.t : '');
        if (!tt) continue;
        out.push({ title: tt, snippet: tidy(it.s || '').slice(0, 240), source: 'web' });
      }
    } else {
      /* لو جوجل ردت بحاجة تانية (تحقق أو رفض)، منحاولش تاني لمدة 10 دقايق */
      GOOGLE_DOWN_UNTIL = Date.now() + 10 * 60 * 1000;
    }
  } catch (e) { out = []; }
  if (out.length) {
    WEBCACHE.set(ck, { t: Date.now(), v: out });
    if (WEBCACHE.size > 120) WEBCACHE.clear();
  }
  return out;
}

/* الرد مايتقطعش: بنعرف اللي اتقال بدري وبنكمّل الباقي بالظبط */
export function remainderAfter(full, spoken) {
  const f = String(full || '');
  const sp = String(spoken || '').trim();
  if (!sp) return f;
  const i = f.indexOf(sp);
  if (i >= 0) return f.slice(i + sp.length).trim();
  /* لو التنضيف غيّر النص: بنقارن بالجمل */
  const last = sp.split(/(?<=[.!?؟…])\s+/).filter(Boolean).slice(-1)[0] || '';
  const j = last ? f.indexOf(last) : -1;
  return j >= 0 ? f.slice(j + last.length).trim() : f;
}

export async function answerEx(q) {
  const ck = normalize(String(q || ''));
  const h = ck ? ACACHE.get(ck) : null;
  if (h && Date.now() - h.t < 10 * 60 * 1000) return h.v;
  const v = await answerCore(q);
  try {
    if (ck && v && v.text) {
      ACACHE.set(ck, { t: Date.now(), v: v });
      if (ACACHE.size > 60) ACACHE.delete(ACACHE.keys().next().value);
    }
  } catch (e) {}
  return v;
}

/* الرد بيتدفق كلمة بكلمة: بنسمّع أول جملة كاملة أول ما تتكون */
async function streamAppKey(prompt, onText) {
  /* مع السيرفر مفيش بث: الرد بييجي كامل عن طريقه، والكلام بيطلع بعد ما يوصل */
  if (WORKER) throw new Error('worker');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${APP_MODEL}:streamGenerateContent?alt=sse&key=${encodeURIComponent(gemKeyEff())}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 900 } }),
  });
  if (!res.ok || !res.body) throw new Error('http' + res.status);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', full = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines2 = buf.split('\n');
    buf = lines2.pop() || '';
    for (const ln of lines2) {
      const t = ln.trim();
      if (t.indexOf('data:') !== 0) continue;
      const j = t.slice(5).trim();
      if (!j || j === '[DONE]') continue;
      try {
        const d = JSON.parse(j);
        for (const c of (d.candidates || [])) {
          for (const pt of (((c.content || {}).parts) || [])) {
            if (pt && pt.text) { full += pt.text; onText(full); }
          }
        }
      } catch (e) {}
    }
  }
  return full;
}

async function answerCore(q) {
  const g = greetReply(q);
  if (g) return { text: g, via: 'local', persona: { name: 'حديث' }, web: [] };
  const p = personaFor(q);
  const hits = searchBooks(q).slice(0, 5);
  const b = currentBook();
  const web = [];
  let webSrc = '';
  /* سلسلة المصادر الستة، بنفس ترتيب شاشة البحث وبنفس شرط النتيجتين على الأقل */
  const chainP = webSearchChain(q, 5).then((r) => {
    if (r && r.hits && r.hits.length) { webSrc = r.source || ''; return r.hits; }
    return [];
  }).catch(() => []);
  const webP = withCap(chainP, WEBQ.test(String(q)) ? 6500 : 2600);
  try {
    const fresh = WEBQ.test(String(q));
    const extra = [];
    const Q = String(q);
    const isRelig = RELIGQ.test(Q);
    const isAcad = ACADQ.test(Q);
    const isMed = MEDQ.test(Q);
    const isBook = BOOKQ.test(Q);
    const jobs = [webP, withCap(wikiSearch(q), 1200)];
    if (WEBQ.test(String(q))) jobs.push(job(googleSearch(q), 4200));
    if (/قنا|جامعة|كلية|أستاذ|استاذ|دكتور|عميد|قسم/.test(Q)) {
      jobs.push(withCap(siteSearch('qu.edu.eg', q, 3), 1400));
      jobs.push(withCap(siteSearch('azhar.edu.eg', q, 2), 1400));
    }
    if (isAcad) {
      jobs.push(academicSearch(q));
      if (isRelig) jobs.push(islamicSearch(q));
    } else if (isRelig) {
      jobs.push(withCap(islamicSearch(q), 1200));
      if (/آية|ايه|سورة|قرآن|قران|تفسير|حديث|سنة|سنه/.test(Q)) jobs.push(withCap(quranSearch(q), 900));
      jobs.push(withCap(wikisourceSearch(q), 900));
      if (/كتاب|مخطوط|نسخة|نسخه|صفحة|صفحه|مجلد|مصدر|مرجع/.test(Q)) jobs.push(iaBooks(q));
    } else if (isMed) {
      jobs.push(medSearch(q));
    } else if (isBook) {
      jobs.push(booksSearch(q));
      jobs.push(gnSearch(q, 3));
    } else {
      if (CSE_CX) jobs.push(withCap(cseSearch(q), 4500));
      if (SERPER_KEY || TAVILY_KEY) jobs.push(webApiSearch(q));
      jobs.push(newsSearch(q));
      jobs.push(withCap(outletSearch(q), 1500));
      if (fresh) jobs.push(gnSearch(q, 3));
      else jobs.push(wikidataSearch(q));
    }
    let factAt = -1;
    if (FACTQ.test(Q)) { factAt = jobs.length; jobs.push(withCap(factSearch(q), 1400)); }
    const res = await Promise.all(jobs.map((j) => withCap(j, (j && j.cap) || 1400)));
    for (let i = 0; i < res.length; i++) {
      const list = res[i] || [];
      if (i === factAt) { for (let k = list.length - 1; k >= 0; k--) extra.unshift(list[k]); }
      else for (const w of list) extra.push(w);
    }
    const seen = new Set(web.map((w) => normalize(w.title || '')));
    for (const w of extra) {
      const k = normalize(w.title || '');
      if (!k || seen.has(k)) continue;
      seen.add(k);
      web.push(w);
      if (web.length >= 9) break;
    }
  } catch (e) {}
  /* لو اللي وصل قليل، ندّي فرصة لمصدرين أبطأ شوية في نفس الوقت، من غير ما نطوّل الرد */
  if (web.length < 3) {
    try {
      const slow = await Promise.race([
        Promise.all([Promise.resolve(ddgSearch(q)).catch(() => []), Promise.resolve(gdeltSearch(q)).catch(() => [])]),
        new Promise((r) => setTimeout(() => r([[], []]), 2600)),
      ]);
      for (const list of (slow || [])) for (const w of (list || [])) {
        if (web.length >= 6) break;
        const k = normalize(w.title || '');
        if (!k || web.some((x) => normalize(x.title || '') === k)) continue;
        web.push(w);
      }
    } catch (e) {}
  }
  if (!web.length) {
    try {
      const sx = await searxSearch(q);
      for (const w of sx) { if (web.length >= 6) break; web.push(w); }
    } catch (e) {}
  }
  if (!web.length) {
    try {
      const d = await ddgSearch(q);
      for (const w of d) { if (web.length >= 6) break; web.push(w); }
    } catch (e) {}
  }
  const bookCtx =
    (b ? `الكتاب المفتوح: ${b.name}\n` : '') +
    (hits.length ? `مقتطفات من كتب الطالب:\n${hits.map((h) => '• ' + h.s).join('\n')}\n\n` : '');
  const webCtx = web.length
    ? `نتائج بحث من النت (استخدمها بصيغتك، ومتذكرش مصدرها):\n${web.slice(0, 6).map((w) => `• ${w.title}: ${w.snippet}`).join('\n')}\n\n`
    : '';
  const LANGN = { ar:'العربية', en:'الإنجليزية', fr:'الفرنسية', de:'الألمانية', tr:'التركية', ur:'الأردية', fa:'الفارسية', id:'الإندونيسية', ru:'الروسية', es:'الإسبانية', it:'الإيطالية', hi:'الهندية', zh:'الصينية', ja:'اليابانية', ko:'الكورية' };
  const langId = (AL.S.settings && AL.S.settings.lang) || 'ar';
  const langLine = langId === 'ar' ? '' : `جاوب باللغة ${LANGN[langId] || 'العربية'} بنفس الترتيب والأسلوب.\n`;
  const DIALECT_TXT = { eg: 'عامية مصرية', alex: 'عامية إسكندرانية', beh: 'عامية بحيري', said: 'عامية صعيدية', sy: 'عامية سورية', iq: 'عامية عراقية', gulf: 'خليجي بسيط', fusha: 'عربي فصيح بسيط' };
  const diaId = (AL.S.settings && AL.S.settings.dialect) || 'eg';
  const diaTxt = DIALECT_TXT[diaId] || 'عامية مصرية';
  const styleLine = `اتكلم معاه ${diaTxt} دافي، زي صاحبك اللي يرد عليك على طول: سؤال وجواب، وابدأ بالإجابة من أول كلمة. لو طلب منك لهجة تانية (خليجي، شامي، عراقي، صعيدي، فصحى) اتكلم بيها على طول من غير ما تسأله.
خلي الرد جملتين تلاتة قصار على قد السؤال بالظبط، ومتزوّدش شرح هو مطلبهوش.
ممنوع تبدأ بـ«بناءً على» أو «حسب ما ذكرت» أو «سؤالك» أو أي مقدمة.
ممنوع تكرر نفس الجملة أو نفس المعنى مرتين في نفس الرد.
ممنوع تنادي المستخدم باسمه أو بأي لقب: مفيش «يا أمجد» ولا «يا أمجد حسين» ولا «يا أستاذ» ولا أي لقب. اتكلم معاه كصاحبك، مش كمساعد رسمي.
ممنوع تعيد صياغة سؤاله أو تلخّص اللي قاله قبل ما تجاوب.
ممنوع تمامًا تقول إنك دورت في كتبه أو إنك مش لاقي فيها حاجة: مفيش «بدور في كتبك» ولا «لم أجد في كتبك» ولا «مالقيتش في كتبك» ولا أي جملة زي دي. لو مفيش مادة عنده، اسأله سؤال يوضّح اللي عايزه، أو ادّيه أقرب حاجة مفيدة، من غير ما تحكي إنك دورت.
ممنوع تتكلم عن نفسك أو تصف صوتك أو تقول هتعمل إيه: مفيش «هشرحلك» ولا «هجاوبك» ولا «خليني أوضح» ولا أي إعلان.
ممنوع تمامًا تقول «هبحث» أو «هتحقق» أو «هرد عليك» أو «استنى» أو «لحظة» أو أي وعد إنك ترجع له بعدين: جاوب في نفس الرد على طول، زي الصاحب اللي بيرد فورًا.
مفيش حشو ولا كلام زيادة عن المطلوب. جاوب، وبعد ما تخلص اقف.
خلي كل جملة قصيرة وبشكل طبيعي كأنك بتتكلم، ومفيش رموز ولا نقاط مرقّمة جوه الكلام المتكلم.
التحية والمجاملات (سلام، صباح الخير، الحمد لله، شكراً، تصبح على خير) ليها رد إنساني قصير زي اللي الصاحب بيرد بيه، ومتشرحش معنى التحية ولا تعلّق عليها.
لكن لو سأل عن معنى كلمة أو فكرة، ادّيه شرح كامل ومفصل، لأن ده اللي طلبه.\n`;
  const prompt = `${p.instr}\n${styleLine}${langLine}\nالسؤال ممكن يكون عن أي حاجة، مش لازم عن كتبه. لو نتائج النت فيها الإجابة استخدمها بصيغتك انت، ومتقلش جبتها منين ولا تذكر اسم أي موقع أو مصدر ولا تحط روابط.\n${bookCtx}${webCtx}سؤال الطالب: ${q}`;
  /* أي سؤال محتاج معلومة حقيقية، أو مفيش نتائج من المصادر، بيتبحث في جوجل نفسها
     عن طريق أداة google_search بتاعة الموديل */
  const needsGrounding = WEBQ.test(String(q)) || (web.length < 2);

  let spokeEarly = false;
  let spokenAt = 0;
  const spokenParts = [];
  const speakReady = (full) => {
    const txt = String(full || '');
    const parts = txt.split(/(?<=[.!?؟…])\s+/);
    if (parts.length < 2) return;
    for (let i = spokenAt; i < parts.length - 1; i++) {
      const one = stripSources(String(parts[i] || '').trim());
      if (one.length > 3) { try { speak(one); spokenParts.push(one); spokeEarly = true; } catch (e) {} }
      spokenAt = i + 1;
    }
  };
  let r = { ok: false };
  try {
    const st = await streamAppKey(prompt, speakReady);
    if (st && st.trim()) r = { ok: true, text: st, direct: true };
  } catch (e) { r = { ok: false, err: e }; }
  if (spokeEarly) {
    const rest = String(r.text || '').split(/(?<=[.!?؟…])\s+/).slice(spokenAt).join(' ');
    const tail = stripSources(rest).trim();
    if (tail.length > 3) { try { speak(tail); } catch (e) {} }
  }
  if (!r.ok) r = await viaAppKey(prompt, { max: 900 });
  if (needsGrounding) {
    const g = await viaFirebase(prompt, { grounded: true, max: 900 });
    if (g.ok) return { text: cleanReply(g.text, q), via: 'ai', persona: p, web, src: webSrc, earlySpoken: spokeEarly, spoken: spokenParts.join(' ') };
  }
  if (!r.ok) r = await viaFirebase(prompt, { grounded: needsGrounding, max: 900 });
  if (!r.ok && needsGrounding) r = await viaFirebase(prompt, { max: 900 });
  if (r.ok) return { text: cleanReply(r.text, q), via: r.direct ? 'appkey' : 'ai', persona: p, web, src: webSrc, earlySpoken: spokeEarly, spoken: spokenParts.join(' ') };

  const k = await viaKey(prompt, { max: 900 });
  if (k.ok) return { text: cleanReply(k.text, q), via: 'key', persona: p, web, src: webSrc };

  if (web.length) {
    const body = web.slice(0, 3).map((w) => `• ${w.title}: ${w.snippet}`).join('\n');
    return {
      text: `الخلاصة:\n\n${body}`,
      via: 'web', persona: p, web, src: webSrc,
    };
  }

  const local = localAnswer(q, p);
  const why = scrub((r.err && r.err.message) || '');
  const note = /http429/.test(why) ? 'الذكاء الاصطناعي وصل حده اليومي.' : 'الذكاء الاصطناعي مش متاح دلوقتي.';
  return { text: note + ' دي إجابة من كتبك:\n\n' + local, via: 'local', persona: p, web };
}

/* ---------- الأماكن والخريطة: من غير أي مفتاح ---------- */
const PLACEQ = /(فين|وين|أقرب|اقرب|مكان|أماكن|اماكن|عنوان|خريطة|الخريطة|جوجل ماب|طريق|أروح|اروح|أوصل|اوصل|المسافة|مسافة|فرع|مطعم|صيدلية|مستشفى|بنك|كافيه|قهوة|مول|محطة|مطار|فندق|جامع|مسجد)/;

export function placeQuery(q) {
  let s = String(q || '').replace(/[؟?]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(فين|وين|عايز أروح|عايز اروح|إزاي أروح|ازاي اروح|إزاي أوصل|ازاي اوصل|كام|قد إيه|قد ايه|وريني|قولي|هات|افتح)\s+/g, '');
  s = s.replace(/\s+(يا أمجد|لو سمحت|من فضلك|بسرعة)$/g, '');
  return s.trim();
}

export function mapQueryFor(q) {
  const s = String(q || '');
  if (!PLACEQ.test(s)) return '';
  return placeQuery(s);
}

export function mapUrl(q) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(String(q || ''));
}

export { factSearch, weatherFact, prayerFact, fxFact, goldFact, techFact, gdeltSearch, ddgSearch, cityFor };

AL.answerEx = answerEx;

export async function answer(q) {
  const r = await answerEx(q);
  return r.text;
}

/* ---------- شاشة أمجد AI ---------- */
function msgHtml(m, idx) {
  const cls = m.who === 'me' ? 'me' : m.who === 'note' ? 'note' : 'bot';
  const tag = m.tag ? `<div><span class="chip">${esc(m.tag)}</span></div>` : '';
  const src = m.src ? `<div class="muted tiny">المصدر: ${esc(m.src)}</div>` : '';
  const mapBtn = m.map
    ? `<div><button class="btn sm ghost" data-act="ai:map" data-q="${esc(m.map)}" aria-label="افتح الخريطة على جوجل ماب">افتح الخريطة</button></div>`
    : '';
  const i = (idx === undefined || idx < 0) ? -1 : idx;
  const acts = (cls === 'bot' && i >= 0)
    ? `<div class="row wrap msgacts" style="margin-top:8px;gap:8px">
        <button class="btn sm" data-act="ai:listen" data-i="${i}" aria-label="استمع للرد ده بصوت عالي">استماع</button>
        <button class="btn sm" data-act="ai:copyreply" data-i="${i}" aria-label="انسخ نص الرد ده">نسخ</button>
        <button class="btn sm" data-act="ai:sharereply" data-i="${i}" aria-label="شارك الرد ده مع حد">مشاركة</button>
      </div>`
    : '';
  return `<div class="msg ${cls}">${esc(m.text)}${mapBtn}${tag}${src}${acts}</div>`;
}

function replyAt(el) {
  const i = parseInt((el && el.getAttribute && el.getAttribute('data-i')) || '-1', 10);
  const m = (i >= 0 && AL.S.chat && AL.S.chat[i]) ? AL.S.chat[i] : null;
  return (m && m.who === 'bot') ? m : null;
}

AL.acts['ai:listen'] = (a, el) => {
  const m = replyAt(el);
  if (!m) { toast('مفيش رد هنا'); return; }
  if (AL.voiceTrouble) AL.voiceTrouble = false;
  speak(m.text);
  toast('بسمعك الرد');
};

AL.acts['ai:copyreply'] = (a, el) => {
  const m = replyAt(el);
  if (!m) { toast('مفيش رد هنا'); return; }
  try {
    if (AL.N && AL.N.copyText) { AL.N.copyText(m.text); toast('الرد اتنسخ'); speak('الرد اتنسخ'); return; }
    if (AL.N && AL.N.copy) { AL.N.copy(m.text); toast('الرد اتنسخ'); speak('الرد اتنسخ'); return; }
  } catch (e) {}
  try { navigator.clipboard.writeText(m.text); toast('الرد اتنسخ'); speak('الرد اتنسخ'); }
  catch (e) { toast('مش عارف أنسخ'); }
};

AL.acts['ai:sharereply'] = (a, el) => {
  const m = replyAt(el);
  if (!m) { toast('مفيش رد هنا'); return; }
  try {
    if (AL.N && AL.N.shareText) { AL.N.shareText(m.text); return; }
    if (navigator.share) { navigator.share({ text: m.text }).catch(() => {}); return; }
  } catch (e) {}
  try { if (AL.N && AL.N.openUrl) { AL.N.openUrl('https://wa.me/?text=' + encodeURIComponent(m.text)); return; } } catch (e) {}
  toast('مش عارف أشارك');
};

AL.acts['ai:map'] = (a, el) => {
  const q = (el && el.getAttribute && el.getAttribute('data-q')) || AL.lastMapQ || '';
  if (!q) return;
  AL.lastMapQ = q;
  const url = mapUrl(q);
  try { if (AL.N && AL.N.openUrl) { AL.N.openUrl(url); toast('بفتح الخريطة'); return; } } catch (e) {}
  try { window.open(url, '_blank'); } catch (e) {}
};

AL.screens.ai = () => {
  const chat = AL.S.chat.slice(-30);
  const b = currentBook();
  const on = AL.aiLive && AL.aiLive.on;
  const noKey = (typeof glKeys === 'function' ? glKeys().length === 0 : true);
  return `<div class="section-title"><i class="bar"></i>أمجد AI</div>
  ${noKey ? `<div class="card tight" role="status">
    <p class="small" style="margin:0">المساعد محتاج مفتاح جوجل عشان يرد، ومفيش مفتاح على الجهاز ده دلوقتي. افتح الإعدادات وحط المفتاح، وبعدها المساعد هيشتغل.</p>
    <button class="btn sm" data-act="nav:settings" aria-label="روح للإعدادات وحط مفتاح جوجل">روح للإعدادات</button>
  </div>` : ''}
  <div class="row wrap" style="justify-content:center;margin:0 0 6px">
    <button class="btn sm primary" data-act="ai:new" aria-label="محادثة جديدة — المحادثة الحالية بتتحفظ في المحادثات القديمة">محادثة جديدة</button>
    <button class="btn sm" data-act="ai:chats" aria-label="المحادثات القديمة${chatsList().length ? ' — ' + chatsList().length + ' محادثة محفوظة' : ' — مفيش محادثات محفوظة'}">المحادثات القديمة${chatsList().length ? ' (' + chatsList().length + ')' : ''}</button>
  </div>
  <div class="aihero"><div class="orb orb-sm" id="aiOrb" data-s="${on ? 'speaking' : 'idle'}" role="img" aria-label="أمجد AI"><i class="orbglow" aria-hidden="true"></i><span></span></div></div>
  <div class="chat" id="chat">${chat.length ? chat.map((m, i) => msgHtml(m, AL.S.chat.length - chat.length + i)).join('') : `<div class="msg note">اسألني أي حاجة: اشرحلي، لخصلي، اعملّي امتحان، أو أي سؤال في كتابك. والمايك شغال.</div>`}</div>
  ${on ? `<p class="small" id="aiLiveState" style="text-align:center;color:var(--brand);font-weight:700">بتكلمك… اتكلم في أي وقت</p>` : ''}
  <p class="muted tiny" id="aiHint">${b ? 'بيرد من كتابك: ' + esc(b.name) : 'بيرد من كل كتبك'}. بيفهم لو قلت «اشرحلي» أو «لخصلي» أو «اختبرني».</p>
  <div class="dockbar"><div class="dock">
    <div class="pillwrap">
      <div class="pill">
        <input id="aiIn" type="text" placeholder="اسأل أمجد AI…" value="${esc(AL.draft)}" data-bind="ai" aria-label="سؤالك" enterkeyhint="send" />
        <button class="micin ${(AL.mic && AL.mic.on && !AL.mic.muted) ? 'rec' : ''}" data-act="ai:mic" aria-label="${(AL.mic && AL.mic.on && !AL.mic.muted) ? 'اقفل المايك' : 'اتكلم بدل ما تكتب — المايك بيفضل شغال'}">${ICON.mic}</button>
        <button class="sendin" data-act="ai:send" aria-label="إرسال">${ICON.send}</button>
      </div>
      <button class="livebtn ${on ? 'on' : ''}" data-act="ai:live" aria-pressed="${on ? 'true' : 'false'}" aria-label="${on ? 'اقفل المحادثة الصوتية' : 'ابدأ محادثة صوتية'}">${ICON.live}</button>
      <button class="livebtn" data-act="nav:studio" aria-label="أدوات: صورة من وصف، تعديل صورة، سكريبت فيديو">${ICON.plus}</button>
    </div>
  </div></div>`;
};

/* ---------- المحادثات: الجديدة والقديمة ---------- */
function arNum(n) { return String(n == null ? '' : n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]); }
function chatWhen(ts) {
  const d = new Date(Number(ts) || Date.now());
  const now = new Date();
  /* التواريخ والأوقات بأرقام إنجليزي زي باقي التطبيق — أسهل في القراءة بالتاكتوك */
  const hm = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return 'النهاردة ' + hm;
  const y = new Date(now.getTime() - 86400000);
  if (d.toDateString() === y.toDateString()) return 'امبارح ' + hm;
  return d.getDate() + '/' + (d.getMonth() + 1) + ' الساعة ' + hm;
}
function realMsgs(list) {
  return (Array.isArray(list) ? list : []).filter((m) => m && m.who !== 'note' && String(m.text || '').trim());
}
function chatTitle(list) {
  const ms = realMsgs(list);
  const first = ms.find((m) => m.who === 'me') || ms[0];
  const t = String((first && first.text) || '').replace(/\s+/g, ' ').trim();
  if (!t) return 'محادثة';
  return t.length > 40 ? t.slice(0, 40) + '…' : t;
}
function chatsList() {
  if (!Array.isArray(AL.S.chats)) AL.S.chats = [];
  return AL.S.chats;
}
/* بيحفظ المحادثة الحالية في القايمة ويفضي الشاشة — مفيش حاجة بتتمسح */
function archiveCurrent() {
  const msgs = realMsgs(AL.S.chat);
  if (!msgs.length) return false;
  const list = chatsList();
  const at = Date.now();
  list.unshift({ id: 'c' + at, at, title: chatTitle(msgs), msgs: msgs.map((m) => ({ who: m.who, text: m.text, at: m.at || at })) });
  AL.S.chats = list.slice(0, 50);
  AL.S.chat = [];
  save();
  return true;
}
AL.acts['ai:new'] = () => {
  const had = archiveCurrent();
  render();
  const m = had ? 'محادثة جديدة. اللي فات محفوظ في المحادثات القديمة.' : 'محادثة جديدة.';
  toast(m);
  speak(m);
};
AL.acts['ai:chats'] = () => { AL.S.screen = 'chats'; save(); render(); };
AL.acts['ai:open'] = (id) => {
  const found = chatsList().find((c) => c.id === id);
  if (!found) { toast('المحادثة مش موجودة'); speak('المحادثة مش موجودة.'); return; }
  if (realMsgs(AL.S.chat).length) archiveCurrent();
  const conv = chatsList().find((c) => c.id === id);
  if (!conv) { toast('المحادثة مش موجودة'); return; }
  AL.S.chats = chatsList().filter((c) => c.id !== id);
  AL.S.chat = realMsgs(conv.msgs);
  save();
  AL.S.screen = 'ai'; save(); render();
  const m = 'فتحت محادثة: ' + conv.title;
  toast(m);
  speak(m);
};

AL.screens.chats = () => {
  const list = chatsList();
  return `<div class="section-title"><i class="bar"></i>المحادثات القديمة</div>
  ${list.length
    ? `<div class="card stack">${list.map((c) => {
        const n = realMsgs(c.msgs).length;
        return `<button class="btn wide" style="display:block;text-align:right;padding:14px 16px;margin-bottom:10px" data-act="ai:open:${esc(c.id)}" aria-label="افتح محادثة: ${esc(c.title)} — ${chatWhen(c.at)}، ${n} رسالة"><span style="display:block;font-weight:700;font-size:17px;line-height:1.5;margin-bottom:6px">${esc(c.title)}</span><span class="muted tiny" style="display:block;line-height:1.4">${chatWhen(c.at)} — ${n} رسالة</span></button>`;
      }).join('')}</div>`
    : `<div class="card stack"><p class="small">مفيش محادثات قديمة لسه. لما تدوس «محادثة جديدة»، المحادثة اللي فاتت بتتحفظ هنا.</p></div>`}
  <div class="row wrap"><button class="btn" data-act="nav:ai" aria-label="ارجع لأمجد AI">ارجع لأمجد AI</button></div>`;
};

AL.acts['ai:send'] = () => send($('#aiIn') ? $('#aiIn').value : AL.draft);
/* مايك أمجد AI: بيفتح مرة وبيفضل شغال، وكل سؤال بيتبعت لوحده */
AL.acts['ai:mic'] = () => {
  if (AL.mic && AL.mic.on) {
    micOff();
    toast('قفلت المايك');
    render();
    return;
  }
  micOn((t) => send(t));
  toast('المايك شغال. اتكلم في أي وقت.');
  render();
};

AL.acts['ai:mic-once'] = () => {
  if (AL.listening) { AL.listening = false; render(); return; }
  AL.listening = true;
  render();
  const ok = dictate((t) => { AL.listening = false; render(); send(t); }, 'اتكلم دلوقتي…');
  if (!ok) { AL.listening = false; render(); }
};
AL.acts['ai:stop'] = () => { stopSpeak(); toast('الصوت وقف'); };
AL.acts['ai:clear'] = () => {
  if (!AL.S.chat || !AL.S.chat.length) { toast('المحادثة فاضية أصلاً'); return; }
  if (!confirm('تمسح المحادثة كلها؟ مش هترجع تاني.')) { toast('سيبناها زي ما هي'); return; }
  AL.S.chat = []; save(); render();
  toast('المحادثة اتمسحت');
  speak('المحادثة اتمسحت.');
};
AL.acts['ai:web'] = () => {
  const q = AL.S.chat.filter((m) => m.who === 'me').slice(-1)[0];
  if (!q) { toast('اكتب سؤالك الأول'); return; }
  AL.S.seen.webq = q.text; save(); go('search');
};

/* ---------- المحادثة الصوتية جوه التاب ---------- */
AL.aiLive = AL.aiLive || { on: false, listening: false };

AL.acts['ai:live'] = () => {
  if (AL.aiLive.on) aiLiveStop();
  else aiLiveStart();
};

function aiLiveStart() {
  AL.aiLive.on = true;
  AL.aiLive.listening = false;
  render();
  speak('أنا معاك. اسأل براحتك.');
  setTimeout(() => { if (AL.aiLive.on) aiTurn(); }, 1600);
}

AL.mic = AL.mic || { on: false, muted: false, hold: false };

/* هو بيطلب امتحان؟ «اعملّي امتحان» / «اعملي اختبار» / «ولّد كويز» */
function wantsExam(q) {
  const t = String(q || '');
  if (!/(امتحان|امتحانات|اختبار|كويز|كوِيز)/.test(t)) return false;
  return /(اعمل|اعملي|اعملّي|اعمللى|انشئ|أنشئ|انشاء|إنشاء|ولد|ولّد|جهز|جهّز|حضر|حضّر|عايز|عاوز|ممكن)/.test(t);
}

function aiLiveStop() {
  AL.aiLive.on = false;
  AL.aiLive.listening = false;
  AL.afterSpeak = null;
  stopSpeak();
  render();
  toast('قفلت المحادثة الصوتية');
}

function aiTurn() {
  if (!AL.aiLive.on) return;
  AL.aiLive.listening = true;
  AL.onSpeech = (t) => aiTurnDone(t);
  AL.onSpeechError = () => {
    AL.aiLive.listening = false;
    const st = $('#aiLiveState');
    if (st) st.textContent = 'مسمعتش. جرّب تاني…';
    if (AL.aiLive.on) setTimeout(() => { if (AL.aiLive.on) aiTurn(); }, 1200);
  };
  const st = $('#aiLiveState');
  if (st) st.textContent = 'بسمعك…';
  if (!listen()) { AL.aiLive.on = false; render(); }
}

async function aiTurnDone(t) {
  if (!t || !t.trim()) { if (AL.aiLive.on) aiTurn(); return; }
  AL.aiLive.listening = false;
  AL.S.chat.push({ who: 'me', text: t });
  save(); render();
  const st = $('#aiLiveState');
  if (st) st.textContent = 'بفكر…';
  let r;
  try { r = await answerEx(t); } catch (e) { r = { text: 'مش قادر أرد دلوقتي. جرّب تاني.', via: 'local', persona: personaFor(t) }; }
  const mq2 = mapQueryFor(t);
  AL.S.chat.push({ who: 'bot', text: r.text + (mq2 ? '\n\nوتحت زر يفتح الخريطة على جوجل ماب.' : ''), map: mq2, tag: r.persona ? r.persona.name : '' });
  save(); render();
  const st2 = $('#aiLiveState');
  if (st2) st2.textContent = 'برد عليك…';
  speak(String(r.text).replace(/\n/g, ' '));
  AL.afterSpeak = () => { if (AL.aiLive.on) aiTurn(); };
}

/* ---------- إرسال عادي ---------- */
async function send(text) {
  const q = String(text || '').trim();
  if (!q) return;
  /* دوسة على السؤال وهو لسه بيرد مش تبعته مرتين */
  if (AL.aiBusy) return;
  AL.aiBusy = true;
  AL.mic.hold = true;
  AL.draft = '';
  AL.S.chat.push({ who: 'me', text: q });
  save(); render();
  const box = $('#chat'); if (box) box.scrollTop = box.scrollHeight;
  /* «اعملّي امتحان» في الشات = امتحان بيتعمل فعلاً من الكتاب المفتوح، مش رد بيقولله يروح للتبويب */
  if (wantsExam(q) && currentBook()) {
    const b = currentBook();
    AL.S.chat.push({ who: 'bot', text: 'تمام، بجهّز الامتحان من «' + b.name + '» دلوقتي. هتلاقيه في تبويب الامتحان، وعندك ساعة.' });
    save(); render();
    speak('تمام، بجهز الامتحان من ' + b.name + ' دلوقتي.');
    try { await AL.acts['exam:gen'](); } catch (e) {}
    AL.aiBusy = false;
    AL.mic.hold = false;
    go('exam');
    return;
  }
  if (wantsExam(q) && !currentBook()) {
    AL.S.chat.push({ who: 'bot', text: 'عايز أعملك امتحان، بس مفيش كتاب مفتوح. افتح كتاب من المكتبة أو ارفع كتاب في تبويب الامتحان وأنا أجهزه على طول.' });
    save(); render();
    speak('عايز أعملك امتحان، بس مفيش كتاب مفتوح. افتح كتاب من المكتبة وأنا أجهزه.');
    AL.aiBusy = false;
    AL.mic.hold = false;
    return;
  }
  AL.S.chat.push({ who: 'note', text: 'بفكر…' });
  render();
  let r;
  try { r = await answerEx(q); } catch (e) { r = null; }
  if (!r || !String(r.text || '').trim()) r = { text: 'مش قادر أجاوب دلوقتي. جرّب تاني.', via: 'local', persona: personaFor(q) };
  AL.S.chat = AL.S.chat.filter((m) => m.text !== 'بفكر…');
  const mq = mapQueryFor(q);
  AL.S.chat.push({ who: 'bot', src: r.src || '', text: r.text + (mq ? '\n\nوتحت زر يفتح الخريطة على جوجل ماب.' : ''), map: mq, tag: r.persona ? r.persona.name : '' });
  /* المحادثة المحفوظة محدودة، وإلا التخزين على الجهاز بيتخنق مع الوقت */
  if (AL.S.chat.length > 200) AL.S.chat = AL.S.chat.slice(-200);
  save(); render();
  const b2 = $('#chat'); if (b2) b2.scrollTop = b2.scrollHeight;
  /* بعد الرد بنرجّع المؤشر على خانة السؤال عشان يكتب أو يتكلم على طول */
  try { const inp = $('#aiIn'); if (inp) inp.focus({ preventScroll: true }); } catch (e) {}
  AL.mic.hold = false;
  AL.aiBusy = false;
  /* لو اتنطق أول الرد بدري، بنكمّل الباقي — الرد مايتقطعش في نصه */
  if (!r.earlySpoken) speak(String(r.text).replace(/\n/g, ' '));
  else {
    const rest = remainderAfter(String(r.text || ''), r.spoken).replace(/\n/g, ' ');
    if (rest && rest.length > 3) speak(rest);
  }
}
