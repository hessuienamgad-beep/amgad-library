/* Amgad Library 4.16 — الفريق: كل ميزة ليها فريق ومساعدين بيفتحوا الشغل على طول */
import { AL, esc, go, render, save, toast, speak } from './core.js';
import { CFG } from './cloud.js';

export const TEAMS = [
  {
    id: 'sum', name: 'فريق التلخيص', line: 'يلخص الكتاب كله ويطلع أهم النقاط والمصطلحات',
    helpers: [
      { name: 'لخّص الكتاب كله', line: 'أقسم الكتاب أجزاء وأدمجهم في ملخص واحد', act: 'sum:book' },
      { name: 'ملخص سريع للصفحة', line: 'ملخص قصير للصفحة اللي أنت واقف عليها', q: 'لخصلي الصفحة اللي أنا واقف عليها في نقط قصيرة.' },
    ],
  },
  {
    id: 'exam', name: 'فريق الامتحانات', line: 'إنشاء الامتحان وتصحيحه وشرح الغلطات',
    helpers: [
      { name: 'ولّد امتحان', line: '٢٠ اختياري و٢٠ صح أو خطأ و٢٠ مقالي في ساعة', act: 'nav:exam' },
      { name: 'صحح إجاباتي', line: 'يراجع إجاباتك ويوريك الصح', q: 'راجع إجاباتي في الامتحان وقوللي غلطاتي إيه.' },
    ],
  },
  {
    id: 'explain', name: 'فريق الشرح', line: 'يشرح أي حاجة في كتابك أو بره كتابك',
    helpers: [
      { name: 'اشرحلي', line: 'شرح مبسط بالعربي لأي فكرة', q: 'اشرحلي الفكرة اللي بسأل عليها ببساطة.' },
      { name: 'اختبرني', line: 'أسئلة سريعة على اللي ذاكرته', q: 'اختبرني في اللي ذاكرته النهاردة بأسئلة قصيرة.' },
    ],
  },
  {
    id: 'find', name: 'فريق البحث', line: 'يلاقي كتاب أو صفحة أو معلومة',
    helpers: [
      { name: 'دوّر في كتبي', line: 'بحث في كل الكتب اللي عندك', act: 'nav:search' },
      { name: 'دوّر في النت', line: 'بحث في النت بخلاصة واضحة', q: 'دورلي في النت على اللي بسأل عليه وقوللي الخلاصة.' },
    ],
  },
  {
    id: 'acct', name: 'فريق الحساب', line: 'الدخول واستعادة كلمة السر والصورة',
    helpers: [
      { name: 'نسيت كلمة السر', line: 'يرجّعلك حسابك خطوة بخطوة', act: 'acct:forgot' },
      { name: 'صورة الحساب', line: 'تغيير صورتك من الكاميرا أو الصور', act: 'nav:settings' },
    ],
  },
  {
    id: 'lib', name: 'فريق المكتبة', line: 'إضافة الكتب وترتيبها',
    helpers: [
      { name: 'ضيف كتاب', line: 'ارفع ملف أو الصق نص', act: 'nav:home' },
      { name: 'نظّم مكتبتي', line: 'يرتب كتبك وملاحظاتك', q: 'ساعدني أنظم مكتبتي وملاحظاتي.' },
    ],
  },
  {
    id: 'app', name: 'فريق التطبيق', line: 'الإعدادات والتحديث والإبلاغ عن مشكلة',
    helpers: [
      { name: 'التحديثات', line: 'يتأكد لو فيه نسخة أحدث', act: 'upd:check' },
      { name: 'بلّغ عن مشكلة', line: 'يبعتلنا اللي حصل في التطبيق بكلمة واحدة', act: 'rep:send' },
    ],
  },
];

AL.acts['tm:run'] = (arg) => {
  const parts = String(arg || '').split(':');
  const t = TEAMS.find((x) => x.id === parts[0]);
  const h = t && t.helpers[Number(parts[1])];
  if (!h) return;
  if (h.act) { const segs = h.act.split(':'); if (segs[0] === 'nav') { go(segs.slice(1).join(':')); return; } if (AL.acts[h.act]) { AL.acts[h.act](); return; } }
  AL.draft = h.q || '';
  save();
  go('ai');
  setTimeout(() => { try { AL.acts['ai:send'](); } catch (e) {} }, 320);
};

/* ---------- فحص التحديث ---------- */
AL.update = AL.update || { state: 'idle', latest: '', code: 0, url: '' };

AL.acts['upd:check'] = () => {
  AL.update.state = 'checking';
  render();
  const url = (CFG && CFG.host ? CFG.host : 'https://amgad66-43ba8.web.app') + '/version.json';
  const done = (obj) => {
    AL.update = Object.assign({ state: 'done' }, obj || {});
    render();
    const code = Number(AL.update.code || 0);
    if (code > 57) { speak('فيه نسخة أحدث من التطبيق. اضغط زرار التحميل.'); toast('فيه نسخة أحدث جاهزة'); }
    else { speak('التطبيق عندك آخر نسخة.'); toast('التطبيق آخر نسخة'); }
  };
  const fail = () => { AL.update = { state: 'done', latest: '', code: 0, url: '' }; render(); speak('مش قادر أتأكد من التحديث دلوقتي.'); };
  try {
    if (AL.N && AL.N.webGet) {
      const id = 'u' + Math.random().toString(36).slice(2);
      AL.onWeb = (rid, status, body) => { if (rid !== id) return; AL.onWeb = null; if (status === 200) { try { done(JSON.parse(body)); } catch (e) { fail(); } } else fail(); };
      AL.N.webGet(url, id);
      setTimeout(() => { if (AL.update.state === 'checking') fail(); }, 12000);
    } else {
      fetch(url).then((r) => r.json()).then(done).catch(fail);
    }
  } catch (e) { fail(); }
};

AL.screens.upd = () => {
  const u = AL.update || {};
  const newer = Number(u.code || 0) > 57;
  return `<div class="section-title"><i class="bar"></i>التحديثات</div>
  <div class="card stack">
    <p class="big">${u.state === 'checking' ? 'بتأكد لو فيه نسخة أحدث…' : newer ? 'فيه نسخة أحدث من التطبيق.' : u.state === 'done' ? 'التطبيق عندك آخر نسخة.' : 'اضغط تأكد عشان أعرف لو فيه نسخة أحدث.'}</p>
    ${newer && u.url ? `<a class="btn primary wide big" href="${esc(u.url)}" data-act="upd:open">حمّل النسخة الجديدة</a>` : ''}
    <button class="btn wide" data-act="upd:check">تأكد تاني</button>
  </div>`;
};

AL.acts['upd:open'] = () => {
  const u = AL.update || {};
  if (!u.url) return;
  if (AL.N && AL.N.openUrl) { try { AL.N.openUrl(u.url); return; } catch (e) {} }
  try { window.open(u.url, '_blank'); } catch (e) {}
};

/* ---------- بلّغ عن مشكلة ---------- */
AL.acts['rep:send'] = () => {
  const rep = {
    at: Date.now(),
    screen: AL.S.screen,
    version: '4.16',
    log: (AL.log || []).slice(-12),
    note: ((document.getElementById('repNote') || {}).value || AL.S.reportNote || '').slice(0, 400),
  };
  const list = (AL.S.reports = AL.S.reports || []);
  list.push(rep);
  save();
  let sent = false;
  try {
    const fb = window.firebase;
    if (fb && fb.database) { const pr = fb.database().ref('reports').push(rep); if (pr && pr.catch) pr.catch(() => {}); sent = true; }
  } catch (e) {}
  speak(sent ? 'وصلتنا. شكراً إنك قلتلنا.' : 'سجلت المشكلة على جهازك، وهتوصلنا مع النسخة الجاية.');
  toast(sent ? 'وصلتنا، شكراً' : 'اتسجلت على جهازك');
  render();
};
