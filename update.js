const BUILD_CODE = 72;
/* Amgad Library 4.16 — التحديث من غير متجر: عنوان واحد ثابت، وملف نسخة، وتنبيه عربي */
import { AL, render, save, toast, speak } from './core.js';

/* العنوان الوحيد اللي بيتغير لما يوافق: سيبه فاضي لحد ما الاستضافة تتنشر */
export const UP = {
  host: '',                       /* مثال: https://amgad66-43ba8.web.app */
  versionPath: '/version.json',   /* { "code": 66, "version": "4.17", "apk": "/AmgadLibrary.apk", "notes": "..." } */
  apkPath: '/AmgadLibrary.apk',
};

export const APP_CODE = 65;
AL.UP = UP;

function base() {
  const h = (UP.host || '').trim().replace(/\/+$/, '');
  return h;
}

export function updateReady() {
  return !!(AL.update && AL.update.newer && AL.update.url);
}

export function checkUpdate(manual) {
  const h = base();
  if (!h) {
    AL.update = { state: 'off', newer: false };
    if (manual) { toast('التحديث هيتظبط لما الاستضافة تتنشر.'); speak('التحديث مش متاح دلوقتي.'); }
    return;
  }
  AL.update = Object.assign({}, AL.update, { state: 'checking' });
  const url = h + UP.versionPath;
  const done = (obj) => {
    const code = Number(obj && obj.code || 0);
    const apk = obj && obj.apk ? (String(obj.apk).indexOf('http') === 0 ? obj.apk : h + obj.apk) : h + UP.apkPath;
    const newer = code > APP_CODE;
    AL.update = { state: 'done', newer: newer, code: code, version: (obj && obj.version) || '', url: apk, notes: (obj && obj.notes) || '' };
    save();
    render();
    if (newer) {
      toast('فيه نسخة جديدة من التطبيق');
      speak('فيه نسخة جديدة من التطبيق. اضغط تحديث.');
      try { if (AL.N && AL.N.notifyNow) AL.N.notifyNow('فيه تحديث جديد', 'اضغط عشان تحدّث التطبيق.', 'update'); } catch (e) {}
    } else if (manual) {
      toast('التطبيق عندك آخر نسخة');
      speak('التطبيق عندك آخر نسخة.');
    }
  };
  const fail = () => {
    AL.update = Object.assign({}, AL.update, { state: 'fail' });
    render();
    if (manual) { toast('مش قادر أتأكد من التحديث دلوقتي'); speak('مش قادر أتأكد من التحديث دلوقتي.'); }
  };
  try {
    if (AL.N && AL.N.webGet) {
      const id = 'u' + Math.random().toString(36).slice(2);
      AL.onWeb = (rid, status, body) => {
        if (rid !== id) return;
        AL.onWeb = null;
        if (status === 200) { try { done(JSON.parse(body)); } catch (e) { fail(); } } else fail();
      };
      AL.N.webGet(url, id);
      setTimeout(() => { if (AL.update && AL.update.state === 'checking') fail(); }, 15000);
    } else {
      fetch(url).then((r) => r.json()).then(done).catch(fail);
    }
  } catch (e) { fail(); }
}

AL.checkUpdate = checkUpdate;

AL.acts['upd:check'] = () => checkUpdate(true);

AL.acts['upd:install'] = () => {
  const u = AL.update || {};
  if (!u.url) { toast('مفيش تحديث جاهز'); return; }
  speak('بستنى إذن التثبيت.');
  try {
    if (AL.N && AL.N.installUpdate) { AL.N.installUpdate(u.url); return; }
  } catch (e) {}
  try { window.open(u.url, '_blank'); } catch (e) {}
};

window.onUpdateError = (m) => { toast(m || 'التحديث مش مظبوط'); speak(m || 'التحديث مش مظبوط'); };

/* فحص عند الفتح وعند الرجوع للتطبيق */
export function watchUpdates() {
  checkUpdate(false);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkUpdate(false);
  });
}

/* شريط التحديث فوق أي شاشة */
AL.updateBar = () => {
  const u = AL.update || {};
  if (!u.newer) return '';
  return `<div class="updbar"><span>فيه نسخة جديدة من التطبيق</span><button class="btn sm primary" data-act="upd:install">تحديث</button></div>`;
};
