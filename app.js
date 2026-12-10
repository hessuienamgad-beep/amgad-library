import * as pdfjs from './pdf.min.mjs';
import workerCode from './pdf-worker.js';
import { AL, boot } from './core.js';

try {
  const blob = new Blob([workerCode], { type: 'text/javascript' });
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
} catch (e) { /* pdf worker optional */ }
window.pdfjs = pdfjs;

await import('./books.js');
await import('./exam.js');
await import('./ai.js');
await import('./tools.js');
await import('./live.js');
await import('./helpers.js');
await import('./crew.js');
await import('./teams.js');
const upd = await import('./update.js');
await import('./tts.js');
await import('./settings.js');
const cloud = await import('./cloud.js');

boot();
cloud.start();
try { upd.watchUpdates(); } catch (e) {}
