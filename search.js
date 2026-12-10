/* Amgad Library 4.16 — بحث حي في مصادر حقيقية، مع نسبة كل نتيجة لمصدرها */
import { AL } from './core.js';

function getJson(url) {
  if (AL.N && AL.N.webGet) {
    return new Promise((resolve, reject) => {
      const id = 'w' + Math.random().toString(36).slice(2);
      const timer = setTimeout(() => { AL.onWeb = null; reject(new Error('timeout')); }, 20000);
      AL.onWeb = (rid, status, body) => {
        if (rid !== id) return;
        clearTimeout(timer);
        AL.onWeb = null;
        if (status === 200) {
          try { resolve(JSON.parse(body)); } catch (e) { reject(new Error('json')); }
        } else reject(new Error('http' + status));
      };
      try { AL.N.webGet(url, id); } catch (e) { clearTimeout(timer); reject(e); }
    });
  }
  return fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error('http' + r.status))));
}

function clean(s) {
  return String(s || '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(/[.#][A-Za-z][\w-]*\s*(?=[,{]|$)/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function wiki(q, lang) {
  const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&srprop=snippet`;
  const j = await getJson(u);
  const list = (j && j.query && j.query.search) || [];
  return list.map((r) => ({
    title: r.title,
    snippet: clean(r.snippet),
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(r.title).replace(/ /g, '_'))}`,
    source: lang === 'ar' ? 'ويكيبيديا العربية' : 'Wikipedia (EN)',
  })).filter((r) => r.snippet);
}

async function ddg(q) {
  const u = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;
  const j = await getJson(u);
  const out = [];
  if (j && j.AbstractText) {
    out.push({
      title: j.Heading || 'ملخص',
      snippet: clean(j.AbstractText),
      url: j.AbstractURL || 'https://duckduckgo.com/?q=' + encodeURIComponent(q),
      source: 'DuckDuckGo',
    });
  }
  for (const t of (j && j.RelatedTopics) || []) {
    if (out.length >= 2) break;
    const txt = clean(t.Text || '');
    if (txt) out.push({ title: (t.Name || 'نتيجة'), snippet: txt, url: t.FirstURL || '', source: 'DuckDuckGo' });
  }
  return out;
}

/* ---------- بحث الويب: كل المصادر اللي من غير مفتاح، بالترتيب ---------- */
function enc(q) { return encodeURIComponent(String(q || '')); }

/* طلب صفحة نصية: الأول عن طريق الجسر بتاع الموبايل، ولو مش موجود بـfetch */
export function htmlGet(url, ms) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(''); } }, (ms || 9000) + 1200);
    const fin = (t) => { if (done) return; done = true; clearTimeout(timer); resolve(String(t || '')); };
    try {
      if (AL.N && AL.N.webGet && AL.webGetP) {
        AL.webGetP(url, ms || 9000).then((r) => fin(r && r.status === 200 ? r.body : '')).catch(() => fin(''));
      } else {
        fetch(url, { headers: { 'Accept-Language': 'ar,en;q=0.8' } }).then((r) => (r.ok ? r.text() : '')).then(fin).catch(() => fin(''));
      }
    } catch (e) { fin(''); }
  });
}

function ddgUrl(href) {
  const h = String(href || '');
  const m = /[?&]uddg=([^&]+)/.exec(h);
  if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return h; } }
  if (h.indexOf('//') === 0) return 'https:' + h;
  return h;
}

function parseGoogle(html) {
  const out = [];
  const re = /<a[^>]+href="\/url\?q=(https?:\/\/[^&"]+)[^"]*"[^>]*>([\s\S]{0,400}?)<\/a>/g;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 8) {
    const url = decodeURIComponent(m[1]);
    const title = clean(m[2]);
    if (!title || /^https?:/.test(title) || title.length < 8) continue;
    if (/google\.|gstatic\.|youtube\.com\/redirect/.test(url)) continue;
    out.push({ title, snippet: '', url, source: 'جوجل' });
  }
  if (out.length) return out;
  const re2 = /<h3[^>]*>([\s\S]{2,160}?)<\/h3>[\s\S]{0,400}?href="(https?:\/\/[^"]+)"/g;
  while ((m = re2.exec(String(html || ''))) && out.length < 8) {
    const title = clean(m[1]);
    if (title) out.push({ title, snippet: '', url: m[2], source: 'جوجل' });
  }
  return out;
}

function parseBing(html) {
  const out = [];
  const re = /<li class="b_algo"[\s\S]*?<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<p[^>]*>([\s\S]*?)<\/p>)?/g;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 8) {
    const title = clean(m[2]);
    if (!title) continue;
    out.push({ title, snippet: clean(m[3] || '').slice(0, 220), url: m[1], source: 'بينج' });
  }
  return out;
}

function parseDdg(html) {
  const out = [];
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>)?/g;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 8) {
    const title = clean(m[2]);
    if (!title) continue;
    out.push({ title, snippet: clean(m[3] || '').slice(0, 220), url: ddgUrl(m[1]), source: 'دَك دَك جو' });
  }
  return out;
}

function parseMojeek(html) {
  const out = [];
  const re = /<a[^>]+class="ob"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<p class="s">([\s\S]*?)<\/p>)?/g;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 8) {
    const title = clean(m[2]);
    if (!title) continue;
    out.push({ title, snippet: clean(m[3] || '').slice(0, 220), url: m[1], source: 'موجيك' });
  }
  return out;
}

function parseStartpage(html) {
  const out = [];
  const re = /<a[^>]+class="[^"]*result-link[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div)>)?/g;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 8) {
    const title = clean(m[2]);
    if (!title) continue;
    out.push({ title, snippet: clean(m[3] || '').slice(0, 220), url: m[1], source: 'ستارتبيج' });
  }
  return out;
}

/* جوجل نفسها بترجّع نتيجة من غير ما تتحجب عن طريق خلاصة الأخبار بتاعتها (RSS)،
   فبقت مصدر حقيقي جوه التطبيق مش بس عن طريق الموديل */
function unesc(s) {
  return String(s || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'").replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (m, d) => { try { return String.fromCharCode(Number(d)); } catch (e) { return ' '; } })
    .replace(/&amp;/g, '&');
}

export function parseGNews(xml) {
  const out = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(String(xml || ''))) && out.length < 8) {
    const b = m[1];
    const t = unesc((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const l = unesc((b.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
    const d = unesc((b.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '');
    const title = clean(t).replace(/\s+-\s+[^-]{2,40}$/, '');
    if (!title || title.length < 4) continue;
    out.push({ title, snippet: clean(d.replace(/<[^>]+>/g, ' ')).slice(0, 220), url: l, source: 'جوجل' });
  }
  return out;
}

/* الترتيب اللي أمجد طلبه. كل واحد لو اتحجب أو اتحدّ بيعدّي للي بعده من غير كلام. */
export const WEB_ENGINES = [
  /* بينج ودَك دَك جو وموجيك وستارتبيج اتشالوا: كلهم بيرجعوا صفحات محتاجة
     جافاسكريبت أو تحدي أو ٤٠٣، فما كانوش بيرجعوا ولا نتيجة. */
  { id: 'wiki', name: 'ويكيبيديا', wiki: true, own: /^$/ },
  {
    id: 'gnews', name: 'جوجل',
    url: (q) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ar&gl=EG&ceid=EG:ar',
    parse: parseGNews, own: /^$/,
  },
];

/* نتيجة واحدة ضعيفة مش دليل إن المصدر ده بيرد كويس: بنكمّل وبنرجعلها في الآخر بس */
const WEAK = 2;

export async function webSearchChain(q, max) {
  const tried = [];
  const all = [];
  const seen = new Set();
  for (const e of WEB_ENGINES) {
    try {
      let hits = [];
      if (e.wiki) hits = await wiki(q, 'ar');
      else {
        const html = await htmlGet(e.url(q), 9000);
        hits = (e.parse(html) || []).filter((h) => !e.own.test(String(h.url || '')));
      }
      hits = (hits || []).filter((h) => h && h.title && h.title.length >= 4);
      if (!hits.length) { tried.push(e.name); continue; }
      for (const h of hits) {
        const k = String(h.title || '').trim();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        all.push(h);
        if (all.length >= (max || 5) * 2) break;
      }
    } catch (err) {
      tried.push(e.name);
    }
  }
  /* لو المصادر رجّعت قليل، بنسأل جوجل نفسها عن طريق الموديل ونضيف نتايجها */
  if (all.length < 2) {
    try {
      if (AL.groundedHits) {
        const g = await AL.groundedHits(q);
        for (const h of (g || [])) {
          const k = String((h && h.title) || '').trim();
          if (!k || seen.has(k)) continue;
          seen.add(k);
          all.push(h);
          if (all.length >= (max || 5) * 2) break;
        }
      }
    } catch (e) {}
  }
  const src = all.some((h) => h.source === 'جوجل') ? 'جوجل' : (all.length ? 'ويكيبيديا' : '');
  return { hits: all.slice(0, max || 5), source: src, tried };
}

/* السلسلة: ويكيبيديا العربية، بعدها الإنجليزية، بعدها داك داك جو */
export async function webSearch(q) {
  const out = [];
  try {
    const r = await webSearchChain(q, 4);
    if (r.hits && r.hits.length) return r.hits;
  } catch (e) {}
  try { out.push(...(await wiki(q, 'ar'))); } catch (e) {}
  if (out.length < 2) { try { out.push(...(await wiki(q, 'en'))); } catch (e) {} }
  if (!out.length) { try { out.push(...(await ddg(q))); } catch (e) {} }
  return out.slice(0, 4);
}

export function sourcesLine(hits) {
  const names = [];
  for (const h of hits) if (h.source && names.indexOf(h.source) < 0) names.push(h.source);
  return names.join('، ');
}

/* عنوان محرك البحث بتاعنا. فاضي لحد ما الجهاز يبقى شغال، وبعدها بيتكتب هنا مرة واحدة. */
const DEFAULT_SEARX = '';
/* محرك بحث خاص بينا: لو العنوان متظبط نسأله، ولو مش متاح نسكت ونكمل بغيره */
export async function searxSearch(q) {
  let base = '';
  try { base = String((AL.S.settings && AL.S.settings.searx) || DEFAULT_SEARX || '').replace(/\/+$/, ''); } catch (e) { return []; }
  if (!base) return [];
  const u = base + '/search?q=' + encodeURIComponent(q) + '&format=json&language=ar';
  const timed = Promise.race([
    getJson(u),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000)),
  ]);
  let j = null;
  try { j = await timed; } catch (e) { return []; }
  const rows = (j && j.results) || [];
  const out = [];
  for (const r of rows) {
    const title = clean(String(r.title || ''));
    const snip = clean(String(r.content || ''));
    if (!title || !snip) continue;
    out.push({ title, snippet: snip, url: String(r.url || ''), source: '' });
    if (out.length >= 6) break;
  }
  return out;
}
