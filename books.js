/* Amgad Library 4.13 — library, reader, summaries */
import { AL, $, esc, uid, save, render, go, toast, speak, stopSpeak, tombAdd, ICON } from './core.js';
import { startLesson, sayClosing } from './tts.js';
import { viaWorker } from './ai.js';
import { left, bump } from './paid.js';

const STOP = new Set(['في','من','على','إلى','عن','أن','إن','و','أو','ثم','قد','لا','ما','هذا','هذه','ذلك','التي','الذي','مع','بعد','قبل','كل','بعض','حتى','إذا','كان','كانت','هو','هي','هم','كما','بين','عند','غير','سوى','ومن','وفي','وعلى','وهو','وهي','لكن','بل','ولا','فإن','وقد','إلا','أي','أما','قال','وقال','الله','عليه','صلى','وسلم','تعالى','وهذا','وهذه','يا','أيها','كذلك','أيضا','أيضاً']);

export function normalize(s) {
  return String(s || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, 'ا')
    .replace(/\u0649/g, 'ي')
    .replace(/\u0629/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}
export function sentences(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/(?<=[.!؟?؛;:])\s+|\n{2,}/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 25);
}
/* للبحث: نفس تقطيع الجمل بس من غير شرط الطول، لأن الجمل القصيرة
   (والشعر والعناوين) كانت بتتشال فالبحث ما كانش بيلاقيها */
export function searchLines(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/(?<=[.!؟?؛;:])\s+|\n+/)
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter((x) => x.length >= 2);
}
export function keywords(text, limit = 60) {
  const freq = new Map();
  for (const w of normalize(text).split(/[^\u0621-\u064Aa-zA-Z0-9]+/)) {
    if (w.length < 4 || STOP.has(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit).map((x) => x[0]);
}
/* الفقرة الطويلة من غير سطور بتتقسم عند آخر نقطة قبل الحد، عشان الصفحة
   متبقاش صفحة واحدة طويلة مالهاش آخر والمايك يقرأها كلها مرة واحدة */
function splitLong(s, size) {
  const parts = [];
  let rest = String(s || '').trim();
  while (rest.length > size) {
    const floor = Math.floor(size * 0.4);
    let cut = -1;
    for (let i = Math.min(size, rest.length - 1); i > floor; i--) {
      if (/[.!?؟…]/.test(rest[i]) && /\s/.test(rest[i + 1] || ' ')) { cut = i + 1; break; }
    }
    if (cut < 0) {
      for (let i = size; i > floor; i--) { if (/\s/.test(rest[i])) { cut = i; break; } }
    }
    if (cut < 0) cut = size;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/* الصفحات كانت بتتحسب من أول وجديد في كل رسم للشاشة، وده تقيل على كتاب كبير.
   بنحتفظ بآخر كتاب اتقسم وبطول نصه، وبنعيد التقسيم بس لو النص اتغير */
const PAGE_CACHE = { key: '', size: 0, out: null };
export function pages(text, size = 1100) {
  const raw = String(text || '');
  const key = raw.length + ':' + raw.slice(0, 40) + ':' + raw.slice(-40);
  if (PAGE_CACHE.out && PAGE_CACHE.key === key && PAGE_CACHE.size === size) return PAGE_CACHE.out;
  const res = pagesRaw(raw, size);
  PAGE_CACHE.key = key; PAGE_CACHE.size = size; PAGE_CACHE.out = res;
  return res;
}
function pagesRaw(text, size) {
  const out = [];
  let buf = '';
  const add = (s) => {
    if ((buf + '\n' + s).length > size && buf) { out.push(buf); buf = s; }
    else buf = buf ? buf + '\n' + s : s;
  };
  for (const s of String(text || '').split(/\n+/)) {
    if (!s.trim()) continue;
    if (s.length > size) {
      if (buf) { out.push(buf); buf = ''; }
      splitLong(s, size).forEach((c) => { if (c) out.push(c); });
    } else add(s);
  }
  if (buf) out.push(buf);
  return out.length ? out : [''];
}
export function wordsOf(t) { return normalize(t).split(/\s+/).filter(Boolean).length; }
export function book(id) { return AL.S.books.find((b) => b.id === id); }
export function currentBook() { return book(AL.reader.bookId) || AL.S.books[0]; }

/* ---------- home ---------- */
AL.screens.home = () => {
  const name = AL.S.user.name ? `أهلاً <span>${esc(AL.S.user.name)}</span>` : 'أهلاً بيك';
  const q = (AL.S.seen.libq || '').trim();
  const list = AL.S.books.filter((b) => !q || normalize(b.name).includes(normalize(q)));
  const heroSub = AL.S.books.length
    ? 'كتبك جاهزة، اقرأ أو اسمع في أي وقت.'
    : 'ابدأ برفع أول كتاب، وأنا أقرأه لك بصوت واضح.';
  return `
  <div class="homehero">
    <div class="hh-eyebrow">Amgad Library</div>
    <h2 class="greet">${name}</h2>
    <p class="hh-sub">${heroSub}</p>
  </div>
  <div class="quick">
    <button data-act="book:add">${ICON.plus}<span>أضف كتاب</span></button>
    <button data-act="nav:tools">${ICON.plan}<span>خطة اليوم</span></button>
    <button data-act="nav:cards">${ICON.cards}<span>بطاقات المراجعة</span></button>
    <button data-act="nav:notes">${ICON.book}<span>ملاحظاتي</span></button>
    <button data-act="nav:sumfile">${ICON.ai}<span>لخّص كتاب</span></button>
  </div>
  <div class="searchbar">
    <input id="libQ" type="search" placeholder="دوّر على كتاب في مكتبتك" value="${esc(q)}" aria-label="بحث في مكتبتي" data-libq="1" />
  </div>
  <div class="section-title"><i class="bar"></i>كتبك (${AL.S.books.length})</div>
  <div class="stack">
    ${list.length ? list.map(bookRow).join('') : `<div class="empty">${AL.S.books.length ? 'مفيش كتاب بالاسم ده.' : 'لسه مفيش كتب. اضغط «أضف كتاب» وارفع PDF أو TXT أو الصق نص محاضرة.'}</div>`}
  </div>
  <p class="muted tiny">${AL.cloud && AL.cloud.on ? 'كل حاجة بتتحفظ على جهازك وفي حسابك على النت.' : 'كل حاجة بتتحفظ على جهازك. التطبيق بيشتغل من غير نت.'}</p>`;
};

function bookRow(b) {
  const p = pages(b.text);
  return `<div class="book">
    <div class="avatar" aria-hidden="true">${esc((b.name || 'ك').trim().charAt(0))}</div>
    <div class="grow"><div class="name">${esc(b.name)}</div>
      <div class="meta">${wordsOf(b.text)} كلمة، ${p.length} صفحة</div></div>
    <button class="open" data-act="book:open:${b.id}" aria-label="افتح ${esc(b.name)}">افتح</button>
    <button class="iconbtn" data-act="book:del:${b.id}" aria-label="احذف ${esc(b.name)}" style="width:44px;height:44px">🗑</button>
  </div>`;
}

AL.acts['book:open'] = (id) => {
  /* بنرجّعه لنفس الصفحة اللي وقف عندها في الكتاب ده، مش لأول صفحة كل مرة */
  AL.S.bookPos = AL.S.bookPos || {};
  AL.reader.bookId = id;
  AL.reader.page = Math.max(0, Number(AL.S.bookPos[id] || 0));
  AL.reader.updatedAt = Date.now(); save(); go('book');
};
AL.acts['book:del'] = (id) => {
  const b = book(id); if (!b) return;
  if (!confirm(`تحذف «${b.name}» من مكتبتك؟`)) return;
  tombAdd('books', id);
  AL.S.books = AL.S.books.filter((x) => x.id !== id);
  if (AL.S.bookPos) { try { delete AL.S.bookPos[id]; } catch (e) {} }
  /* لوحذف الكتاب المفتوح، القارئ مايفضلش معلّق على كتاب مش موجود */
  if (AL.reader.bookId === id) { AL.reader.bookId = ''; AL.reader.page = 0; }
  if (AL.cards && AL.cards.bookId === id) { AL.cards = { bookId: '', items: [], i: 0, open: false }; AL.S.cards = AL.cards; }
  save(); toast('اتحذف'); render();
};
AL.acts['book:add'] = () => openAdd();

function openAdd() {
  let sh = $('#sheet'); if (sh) sh.remove();
  sh = document.createElement('div');
  sh.id = 'sheet'; sh.className = 'sheet on';
  sh.innerHTML = `<div class="panel" role="dialog" aria-label="أضف كتاب">
    <div class="row"><h2 class="grow">أضف كتاب</h2><button class="iconbtn" data-close="1" aria-label="إغلاق">✕</button></div>
    <label class="btn primary wide" style="position:relative;overflow:hidden">
      <input id="fileIn" type="file" accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/*" style="position:absolute;inset:0;opacity:0" />
      اختر ملف PDF أو TXT
    </label>
    <p class="muted tiny" id="addState">أو الصق نص المحاضرة تحت.</p>
    <div class="field"><label for="pasteName">اسم الكتاب</label>
      <input id="pasteName" type="text" placeholder="مثال: فقه المواريث — المحاضرة الأولى" /></div>
    <div class="field"><label for="pasteText">نص المحاضرة</label>
      <textarea id="pasteText" placeholder="الصق النص هنا"></textarea></div>
    <button class="btn wide" data-act="book:paste">حفظ النص ككتاب</button>
  </div>`;
  document.body.appendChild(sh);
  sh.addEventListener('click', (e) => { if (e.target === sh || e.target.dataset.close) sh.remove(); });
  $('#fileIn').addEventListener('change', onFile);
}
AL.acts['book:paste'] = () => {
  const name = ($('#pasteName').value || '').trim() || 'محاضرة بدون اسم';
  const text = ($('#pasteText').value || '').trim();
  if (text.length < 50) { toast('النص قصير جداً. الصق محاضرة كاملة.'); return; }
  addBook(name, text);
};
AL.acts['book:addclose'] = () => { const s = $('#sheet'); if (s) s.remove(); };

/* الملف ده PDF؟ بالاسم أو بالنوع أو بأول بايتات الملف (المزوّدات ساعات مش بتبعت الاسم) */
export async function isPdf(file) {
  try {
    if (file.type === 'application/pdf') return true;
    if (/\.pdf$/i.test(file.name || '')) return true;
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    return head.length >= 4 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
  } catch (e) { return false; }
}

export async function readTextSmart(f) {
  const buf = await f.arrayBuffer();
  const bytes = new Uint8Array(buf.slice(0, 4096));
  let zeros = 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0) zeros++;
  if (bytes.length && zeros / bytes.length > 0.05) throw new Error('binary');
  let txt = new TextDecoder('utf-8').decode(buf);
  const bad = (txt.match(/\uFFFD/g) || []).length;
  if (bad > 3 || (bad > 0 && bad / Math.max(1, txt.length) > 0.002)) {
    try { txt = new TextDecoder('windows-1256').decode(buf); } catch (e) {}
  }
  return txt;
}

async function onFile(e) {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const st = $('#addState');
  const say = (m) => { if (st) st.textContent = m; toast(m); };
  say('بقرأ الملف…');
  speak('بقرأ الملف.');
  try {
    let text = '';
    if (await isPdf(f)) {
      text = await pdfText(f, (n, total) => { if (st) st.textContent = `بستخرج النص… صفحة ${n} من ${total}`; });
    } else {
      text = await readTextSmart(f);
    }
    text = String(text || '').replace(/\u0000/g, '').trim();
    if (text.length < 80) {
      say('الملف مفيهوش نص كفاية. لو PDF مصوّر، اكتب النص أو الصقه.');
      speak('الملف مفيهوش نص كفاية. لو بي دي إف مصوّر، الصق النص.');
      return;
    }
    const nm = ($('#pasteName').value || '').trim() || f.name.replace(/\.[a-z]+$/i, '');
    addBook(nm, text);
  } catch (err) {
    if (err && String(err.message) === 'binary') {
      say('الملف ده مش PDF ولا نص. جرّب PDF أو ملف نصي.');
      speak('الملف ده مش بي دي إف ولا نص. جرّب بي دي إف أو ملف نصي.');
    } else {
      say('مقدرتش أقرأ الملف ده. جرّب PDF نصي أو الصق النص.');
      speak('مقدرتش أقرأ الملف ده. جرّب بي دي إف فيه نص، أو الصق النص.');
    }
  }
}

export async function pdfText(file, onPage) {
  const pdfjs = window.pdfjs;
  if (!pdfjs) throw new Error('no pdfjs');
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    out += content.items.map((it) => it.str).join(' ') + '\n\n';
    if (onPage) onPage(i, doc.numPages);
  }
  return out;
}

function addBook(name, text) {
  const b = { id: uid(), name, text, addedAt: Date.now() };
  AL.S.books.unshift(b);
  save();
  const sh = $('#sheet'); if (sh) sh.remove();
  AL.reader.bookId = b.id; AL.reader.page = 0; AL.reader.updatedAt = Date.now();
  save();
  toast('اتضاف: ' + name);
  speak('اتضاف ' + name + '. ' + wordsOf(text) + ' كلمة.');
  go('book');
}

/* ---------- reader ---------- */
AL.screens.book = () => {
  const b = currentBook();
  if (!b) return `<div class="empty">مفيش كتاب مفتوح. ارجع للمكتبة.</div>`;
  const ps = pages(b.text);
  const i = Math.min(AL.reader.page, ps.length - 1);
  AL.reader.page = i;
  return `
  <div class="row"><button class="iconbtn" data-act="nav:home" aria-label="رجوع للمكتبة">→</button>
    <div class="grow"><h2>${esc(b.name)}</h2><div class="muted tiny">${ps.length} صفحة، ${wordsOf(b.text)} كلمة</div></div></div>
  <div class="pager"><span>صفحة ${i + 1} من ${ps.length}</span>
    <span class="badge">${Math.round(((i + 1) / ps.length) * 100)}%</span></div>
  <div class="reader-text" id="rdText" tabindex="0">${esc(ps[i])}</div>
  <div class="row">
    <button class="btn sm" data-act="book:prev" ${i === 0 ? 'disabled' : ''}>السابقة</button>
    <button class="btn sm" data-act="book:next" ${i >= ps.length - 1 ? 'disabled' : ''}>التالية</button>
    <button class="btn primary sm grow" data-act="book:listen">🔊 اسمع الصفحة</button>
  </div>
  <div class="row wrap">
    <button class="btn sm soft" data-act="book:stop">إيقاف الصوت</button>
    <button class="btn sm" data-act="book:tools">أدوات الكتاب</button>
  </div>
  <div id="findOut"></div>
  <div class="card stack" id="bookTools">
    <div class="section-title" style="margin:0"><i class="bar"></i>ملخصات من الكتاب</div>
    <div class="row wrap">
      <button class="btn sm" data-act="sum:full">ملخص شامل</button>
      <button class="btn sm" data-act="sum:night">نقاط ليلة الامتحان</button>
      <button class="btn sm" data-act="sum:terms">مصطلحات وتعريفات</button>
      <button class="btn sm" data-act="sum:map">خريطة الموضوع</button>
    </div>
    <div class="row wrap">
      <button class="btn sm soft" data-act="nav:exam">امتحان من الكتاب</button>
      <button class="btn sm soft" data-act="nav:cards">بطاقات</button>
      <button class="btn sm soft" data-act="book:find">دوّر جوه الكتاب</button>
    </div>
  </div>
  <div id="sumOut"></div>
  ${savedSums(b.id)}`;
};
function savedSums(bookId) {
  const list = (AL.S.sums || []).filter((x) => x.bookId === bookId);
  if (!list.length) return '';
  return `<div class="section-title"><i class="bar"></i>ملخصات محفوظة (${list.length})</div>
  <div class="stack">${list.slice(0, 8).map((x) => `
    <div class="card tight row"><div class="grow"><b class="small">${esc(sumsName(x.style))}</b>
      <div class="muted tiny">${new Date(x.at).toLocaleString('ar-EG-u-nu-latn')}</div></div>
      <button class="btn sm" data-act="sumopen:${x.id}">اعرض</button></div>`).join('')}</div>`;
}

function sumsName(style) {
  return style === 'night' ? 'نقاط ليلة الامتحان' : style === 'terms' ? 'مصطلحات وتعريفات' : style === 'map' ? 'خريطة الموضوع' : 'ملخص شامل';
}

AL.acts['sumopen'] = (id) => {
  const x = (AL.S.sums || []).find((y) => y.id === id);
  if (!x) return;
  AL._lastSum = x.text;
  const box = $('#sumOut');
  if (!box) return;
  box.innerHTML = `<div class="card stack">
    <div class="row"><b class="grow">${esc(sumsName(x.style))}</b><span class="badge">${new Date(x.at).toLocaleDateString('ar-EG-u-nu-latn')}</span></div>
    <div class="reader-text" style="max-height:46vh">${esc(x.text)}</div>
    <div class="row wrap">
      <button class="btn sm" data-act="sum:say">اسمع الملخص</button>
      <button class="btn sm" data-act="sum:copy">انسخ</button>
    </div>
  </div>`;
  box.scrollIntoView({ block: 'start' });
};

function savePos() {
  try { AL.S.bookPos = AL.S.bookPos || {}; if (AL.reader.bookId) AL.S.bookPos[AL.reader.bookId] = AL.reader.page; } catch (e) {}
}
AL.acts['book:prev'] = () => { AL.reader.page = Math.max(0, AL.reader.page - 1); AL.reader.updatedAt = Date.now(); savePos(); save(); render(); };
AL.acts['book:next'] = () => { AL.reader.page += 1; AL.reader.updatedAt = Date.now(); savePos(); save(); render(); };
AL.acts['book:listen'] = () => {
  const b = currentBook(); if (!b) return;
  const ps = pages(b.text);
  /* بداية درس جديد: الآية الختامية هتتقال مرة واحدة بعد ما الصوت يخلص */
  try { startLesson(); } catch (e) {}
  AL.afterSpeak = () => { try { sayClosing(); } catch (e) {} };
  speak(ps[AL.reader.page] || '');
};
AL.acts['book:stop'] = () => { stopSpeak(); toast('القراءة وقفت'); };
AL.acts['book:tools'] = () => {
  const t = $('#bookTools'); if (!t) return;
  t.classList.toggle('hidden');
  const first = t.querySelector('button'); if (first) first.focus();
};
AL.acts['book:find'] = () => {
  const b = currentBook(); if (!b) return;
  const q = prompt('اكتب كلمة تدور عليها في الكتاب:');
  if (!q) return;
  const nq = normalize(q).trim();
  const hits = searchLines(b.text).filter((x) => normalize(x).includes(nq));
  /* النتايج كانت بتتحط في صندوق مش موجود في شاشة القارئ، فالبحث كان بيتم من غير
     ما يبان له أي حاجة. بقى ليه صندوقه في شاشة الكتاب */
  let box = $('#findOut') || $('#sumOut');
  if (!box) {
    const m = $('#main');
    if (m) { const d = document.createElement('div'); d.id = 'findOut'; m.appendChild(d); box = d; }
  }
  if (!box) return;
  box.innerHTML = `<div class="card stack"><b>نتايج «${esc(q)}» (${hits.length})</b>` +
    (hits.length ? hits.slice(0, 20).map((h) => `<div class="small">• ${esc(h)}</div>`).join('') : '<p class="muted small">مفيش نتيجة للكلمة دي في الكتاب.</p>') + '</div>';
  try { box.scrollIntoView({ block: 'start' }); } catch (e) {}
  speak(hits.length ? ('لقيت ' + hits.length + ' نتيجة') : 'مفيش نتيجة للكلمة دي في الكتاب');
  if (hits.length) toast('لقيت ' + hits.length + ' نتيجة');
};

/* ---------- summaries ---------- */
export function summarize(text, style) {
  const raw = sentences(text);
  const seen = new Set();
  const ss = [];
  for (const sn of raw) {
    const k = normalize(sn).replace(/[^\u0621-\u064aa-z0-9]+/g, ' ').trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    ss.push(sn);
  }
  if (!ss.length) return 'النص قصير جداً على الملخص.';
  const kw = new Map(keywords(text, 80).map((w, i) => [w, 80 - i]));
  const scored = ss.map((s, i) => {
    const t = normalize(s);
    let sc = 0;
    for (const w of t.split(/[^\u0621-\u064Aa-zA-Z0-9]+/)) sc += kw.get(w) || 0;
    return { s, i, sc: sc / Math.max(12, s.length) + (i < 3 ? 0.4 : 0) };
  }).sort((a, b) => b.sc - a.sc);
  if (style === 'night') {
    const top = scored.slice(0, Math.min(14, Math.max(6, Math.round(ss.length * 0.1)))).sort((a, b) => a.i - b.i);
    return 'أهم النقاط ليلة الامتحان:\n' + top.map((x, n) => `${n + 1}. ${x.s}`).join('\n');
  }
  if (style === 'terms') {
    const defs = ss.filter((s) => /(:|هو |هي |يعني|يُعرف|تعريف|هيئة|اصطلاحا|لغة)/.test(s)).slice(0, 25);
    const src = defs.length ? defs : scored.slice(0, 20).map((x) => x.s);
    return 'مصطلحات وتعريفات من الكتاب:\n' + src.map((s) => '• ' + s).join('\n');
  }
  if (style === 'map') {
    const top = scored.slice(0, 18).sort((a, b) => a.i - b.i);
    return 'خريطة الموضوع:\n' + top.map((x) => '— ' + x.s.slice(0, 120)).join('\n');
  }
  const top = scored.slice(0, Math.min(30, Math.max(8, Math.round(ss.length * 0.25)))).sort((a, b) => a.i - b.i);
  return 'ملخص شامل:\n' + top.map((x) => '• ' + x.s).join('\n');
}

/* ---------- ملخص من فريق الذكاء الاصطناعي ---------- */
const SUM_ASKS = {
  full: 'ملخص شامل ومحترف للكتاب: مقدمة قصيرة، وبعدها أهم الأفكار في نقاط واضحة مرتبة، وبعدها خلاصة في سطرين',
  night: 'نقاط ليلة الامتحان: أهم ١٢ نقطة لازم يراجعها، كل نقطة سطر واحد واضح',
  terms: 'مصطلحات وتعريفات: كل مصطلح مهم وتعريفه في سطر',
  map: 'خريطة الموضوع: الموضوعات الرئيسية والفرعية في شكل هرمي واضح بالكلام',
};

async function aiSum(text, style) {
  const ask = SUM_ASKS[style] || SUM_ASKS.full;
  const prompt = `انت فريق تلخيص محترف. ${ask}.
اكتب بالعربي الفصيح البسيط، من غير مقدمات ولا كلام عن نفسك، ومن غير أي إشارة إنك نموذج.
اعتمد على النص اللي تحت بس، ومتألفش حاجة مش موجودة فيه.
النص:
${String(text || '').slice(0, 14000)}`;
  const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 1600 } });
  const wu = viaWorker('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=');
  const urls = [];
  if (wu.indexOf('generativelanguage') < 0) urls.push(wu);
  if (AL.cloud && AL.cloud.cfgKey) urls.push('https://firebasevertexai.googleapis.com/v1beta/projects/amgad66-43ba8/models/gemini-3.5-flash-lite:generateContent?key=' + encodeURIComponent(AL.cloud.cfgKey));
  const key = (AL.S.settings.gemKey || AL.S.settings.key || '').trim();
  if (key) urls.push('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + encodeURIComponent(key));
  for (const url of urls) {
    try {
      const raw = await new Promise((resolve, reject) => {
        if (AL.N && AL.N.gemPost) {
          const id = 's' + Math.random().toString(36).slice(2);
          const timer = setTimeout(() => { reject(new Error('timeout')); }, 60000);
          AL.gemWait = AL.gemWait || {};
          AL.gemWait[id] = (st, tx) => { clearTimeout(timer); if (st === 200) resolve(tx); else reject(new Error('http' + st)); };
          AL.N.gemPost(url, '', body, id);
          return;
        }
        fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
          .then((r) => r.text().then((t) => (r.ok ? resolve(t) : reject(new Error('http' + r.status)))))
          .catch(reject);
      });
      const j = JSON.parse(raw);
      const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      const txt = parts.map((x) => x.text || '').join('').trim();
      if (txt && txt.length > 80) return txt;
    } catch (e) {}
  }
  return '';
}

AL.acts['sum'] = async (style) => {
  const b = currentBook(); if (!b) { toast('افتح كتاب الأول'); return; }
  if (left('sum') <= 0) {
    toast('خلصت ملخصات النهاردة. تقدر تفتح اشتراك من الإعدادات.');
    speak('خلصت ملخصات النهاردة المجانية. من الإعدادات تقدر تفتح اشتراك.');
    go('paid');
    return;
  }
  let box = $('#sumOut');
  const title = style === 'night' ? 'نقاط ليلة الامتحان' : style === 'terms' ? 'مصطلحات وتعريفات' : style === 'map' ? 'خريطة الموضوع' : 'ملخص شامل';
  if (box) box.innerHTML = `<div class="card stack"><div class="row"><b class="grow">${title}</b><span class="badge">بيتجهز…</span></div><p class="muted small">فريق الذكاء الاصطناعي بيقرا الكتاب ويلخصه. استنى شوية.</p></div>`;
  let out = '';
  let fromAI = false;
  try { out = await aiSum(b.text, style); fromAI = !!out; } catch (e) { out = ''; }
  if (!out) out = summarize(b.text, style);
  bump('sum');
  /* الصندوق اللي اتاخد قبل الانتظار ممكن يكون اتشال في إعادة رسم حصلت وهو بيجهز
     (رد ذكاء اصطناعي وصل في النص)، فالملخص كان بيضيع. بنجيب الصندوق من جديد */
  let out2 = $('#sumOut');
  if (!out2) {
    const m2 = $('#main');
    if (m2) { const d2 = document.createElement('div'); d2.id = 'sumOut'; m2.appendChild(d2); out2 = d2; }
  }
  if (!out2) return;
  box = out2;
  box.innerHTML = `<div class="card stack">
    <div class="row"><b class="grow">${title}</b>
      <span class="badge">${fromAI ? 'من فريق الذكاء الاصطناعي' : 'من نص كتابك'}</span></div>
    <div class="reader-text" style="max-height:46vh">${esc(out)}</div>
    <div class="row wrap">
      <button class="btn sm" data-act="sum:say">اسمع الملخص</button>
      <button class="btn sm" data-act="sum:copy">انسخ</button>
      <button class="btn sm" data-act="sum:share">شارك</button>
    </div>
    <p class="muted tiny">${fromAI ? 'الملخص ده من فريق الذكاء الاصطناعي، مبني على نص كتابك.' : 'الملخص ده مقتطفات مرتبة من كتابك (استخراج، مش إعادة صياغة).'}</p>
  </div>`;
  AL._lastSum = out;
  const bid = b.id;
  AL.S.sums = (AL.S.sums || []).filter((x) => !(x.bookId === bid && x.style === style));
  AL.S.sums.unshift({ id: uid(), bookId: bid, book: b.name, style, text: out, at: Date.now() });
  if (AL.S.sums.length > 30) AL.S.sums.length = 30;
  save();
};
AL.acts['sum:say'] = () => speak(AL._lastSum || '');
AL.acts['sum:copy'] = () => {
  const t = AL._lastSum || '';
  if (AL.N && AL.N.copyText) { AL.N.copyText(t); toast('اتنسخ'); }
  else { navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast('اتنسخ'), () => toast('مش قادر أنسخ')); }
};
AL.acts['sum:share'] = () => {
  const t = AL._lastSum || '';
  if (AL.N && AL.N.shareText) AL.N.shareText(t);
  else if (navigator.share) navigator.share({ text: t }).catch(() => {});
  else toast('المشاركة على الموبايل بس');
};

/* library search input */
document.addEventListener('input', (e) => {
  if (e.target.id === 'libQ') { AL.S.seen.libq = e.target.value; AL.focus = 'libQ'; render(); }
});


/* ---------- لخّص كتاب من ملف، من غير ما تضيفه للمكتبة ---------- */
AL.screens.sumfile = () => {
  const uf = AL.sumFile || null;
  const out = AL._sumFileOut || '';
  return `<div class="section-title"><i class="bar"></i>لخّص كتاب</div>
  <div class="card stack">
    <label class="btn primary wide big" style="position:relative;overflow:hidden">
      <input id="sumFile" type="file" accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/*" style="position:absolute;inset:0;opacity:0" aria-label="ارفع الكتاب" />
      ارفع الكتاب
    </label>
    <p class="muted small" id="sumFileState">${uf && uf.name ? 'الملف جاهز: ' + esc(uf.name) : 'اختار ملف من الموبايل: المستندات، الملفات، التنزيلات، أو Drive.'}</p>
  </div>
  <div class="card stack">
    <button class="btn primary wide big" data-act="sumfile:go:all" aria-label="تلخيص الآن — بيعمل مقتطفات مرتبة من الملف اللي رفعته، مش ملخص مكتوب">تلخيص الآن</button>
    <p class="muted small"><b>تلخيص الآن</b> بيعمل مقتطفات مرتبة من ملفك نفسه، مش ملخص مكتوب بقلم حد. لو عايز ملخص مكتوب، احفظ الكتاب في مكتبتك واستخدم «ملخص شامل» من جوه الكتاب.</p>
    <p class="muted small">أو اختار شكل تاني للمقتطفات:</p>
    <div class="row wrap">
      <button class="btn sm" data-act="sumfile:go:night" aria-label="مقتطفات نقاط ليلة الامتحان">نقاط ليلة الامتحان</button>
      <button class="btn sm" data-act="sumfile:go:terms" aria-label="مقتطفات مصطلحات وتعريفات">مصطلحات وتعريفات</button>
      <button class="btn sm" data-act="sumfile:go:map" aria-label="مقتطفات خريطة الموضوع">خريطة الموضوع</button>
    </div>
  </div>
  <div id="sumFileOut">${out ? `<div class="card stack">
    <div class="row"><b class="grow">${esc(AL._sumFileTitle || 'الملخص')}</b><span class="badge">من الملف</span></div>
    <div class="reader-text" style="max-height:52vh">${esc(out)}</div>
    <div class="row wrap">
      <button class="btn sm primary" data-act="sumfile:say" aria-label="استمع إلى التلخيص — يقرا المقتطفات بصوت عالي">استمع إلى التلخيص</button>
      <button class="btn sm" data-act="sumfile:copy">انسخ</button>
      <button class="btn sm" data-act="sumfile:share">شارك</button>
    </div>
    <p class="small"><b>ده مش ملخص مكتوب:</b> دي مقتطفات مرتبة من ملفك نفسه.</p>
    ${AL.sumFile && AL.sumFile.bookId ? `<button class="btn sm primary" data-act="sumfile:written" aria-label="ملخص مكتوب من الكتاب — بيفتح الكتاب في مكتبتك وتطلب ملخص مكتوب">عايز ملخص مكتوب؟ افتح الكتاب واطلبه</button>` : ''}
  </div>` : ''}</div>`;
};

async function onSumFile(input) {
  const f = input.files && input.files[0];
  if (!f) return;
  const st = document.getElementById('sumFileState');
  const say = (m) => { if (st) st.textContent = m; toast(m); };
  say('بقرأ الملف…');
  speak('بقرأ الملف.');
  try {
    let text = '';
    if (await isPdf(f)) {
      text = await pdfText(f, (n, total) => { if (st) st.textContent = 'بستخرج النص… صفحة ' + n + ' من ' + total; });
    } else {
      text = await readTextSmart(f);
    }
    text = String(text || '').replace(/\u0000/g, '').trim();
    if (text.length < 80) {
      say('الملف مفيهوش نص كفاية. جرّب ملف فيه نص.');
      speak('الملف مفيهوش نص كفاية.');
      return;
    }
    const nm = (f.name || 'ملف').replace(/\.[a-z0-9]+$/i, '');
    /* الملف بيتحفظ في المكتبة كمان، عشان يقدر ياخد عليه ملخص مكتوب من جوه الكتاب */
    let bk = (AL.S.books || []).find((x) => x.name === nm && String(x.text || '').length === text.length);
    if (!bk) {
      bk = { id: uid(), name: nm, text: text, addedAt: Date.now() };
      AL.S.books.unshift(bk);
      save();
    }
    AL.sumFile = { name: nm, text: text, at: Date.now(), bookId: bk.id };
    AL._sumFileOut = '';
    say('الملف جاهز واتحفظ في مكتبتك. دوس «تلخيص الآن».');
    toast('الملف جاهز واتحفظ في مكتبتك');
    speak('الملف جاهز واتحفظ في مكتبتك. دوس تلخيص الآن.');
    render();
  } catch (e) {
    if (e && String(e.message) === 'binary') {
      say('الملف ده مش PDF ولا نص. جرّب PDF أو ملف نصي.');
      speak('الملف ده مش بي دي إف ولا نص.');
    } else {
      say('مقدرتش أقرأ الملف ده. جرّب PDF فيه نص أو ملف نصي.');
      speak('مقدرتش أقرأ الملف ده.');
    }
  }
}

document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'sumFile') onSumFile(e.target);
});

AL.acts['sumfile:written'] = () => {
  const uf = AL.sumFile;
  if (!uf || !uf.bookId) { toast('ارفع الكتاب الأول'); speak('ارفع الكتاب الأول.'); return; }
  AL.reader.bookId = uf.bookId; AL.reader.page = 0; AL.reader.updatedAt = Date.now();
  save();
  AL.S.screen = 'book'; save(); render();
  toast('فتحت الكتاب. من هنا تقدر تطلب «ملخص شامل» مكتوب.');
  speak('فتحت الكتاب. من هنا تقدر تطلب ملخص شامل مكتوب.');
};

/* التلخيص: بنقول إننا بنشتغل قبل ما نبدأ، والنتيجة بتوصل مرة واحدة كاملة.
   مفيش تأخير مصطنع: الشغل بيخلص في وقته، بس مفيش لحظة سكوت في نصه. */
AL.acts['sumfile:go'] = (style) => {
  const uf = AL.sumFile;
  if (!uf || !uf.text) { toast('ارفع الكتاب الأول'); speak('ارفع الكتاب الأول.'); return; }
  if (AL._sumBusy) { speak('لسه بجمع المقتطفات، ثانية واحدة.'); return; }
  const st = style || 'all';
  AL._sumBusy = true;
  const name = uf.name || 'الملف';
  /* لازم يقول إن دي مقتطفات مش ملخص مكتوب، ومن غير سكوت بعدها */
  speak('دي مقتطفات مرتبة من ملفك، مش ملخص مكتوب. ثانية واحدة، بقرا ' + name + ' وبجمع أهم اللي فيه.');
  toast('بجمع أهم النقط من الملف…');
  setTimeout(() => {
    let out = '';
    try { out = summarize(uf.text, st); }
    catch (e) { AL._sumBusy = false; toast('مش قادر ألخص الملف ده'); speak('مش قادر ألخص الملف ده. جرّب ملف تاني.'); return; }
    AL._sumBusy = false;
    AL._lastSum = out;
    AL._sumFileOut = out;
    AL._sumFileTitle = st === 'night' ? 'نقاط ليلة الامتحان' : st === 'terms' ? 'مصطلحات وتعريفات' : st === 'map' ? 'خريطة الموضوع' : 'ملخص شامل';
    render();
    const lines = out.split('\n').filter(Boolean).length;
    const line = 'المقتطفات جاهزة كلها: ' + lines + ' نقطة من ' + name + '. اضغط «استمع إلى التلخيص» لو عايز تسمعها.';
    toast(line);
    speak(line);
  }, 80);
};
AL.acts['sumfile:say'] = () => speak(AL._lastSum || '');
AL.acts['sumfile:copy'] = () => {
  const t = AL._lastSum || '';
  if (AL.N && AL.N.copyText) { AL.N.copyText(t); toast('اتنسخ'); }
  else { toast('النسخ على الموبايل بس'); }
};
AL.acts['sumfile:share'] = () => {
  const t = AL._lastSum || '';
  if (AL.N && AL.N.shareText) { AL.N.shareText(t); return; }
  if (AL.acts['sum:share']) { AL._lastSum = t; AL.acts['sum:share'](); return; }
  toast('المشاركة على الموبايل بس');
};
