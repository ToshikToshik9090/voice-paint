/* Voice Paint: guided lessons. Loaded after index.html's own script; uses window.voicePaint hooks. */
(function () {
'use strict';
var VP = window.voicePaint;
if (!VP || !VP.hooks) return;

/* ---------- constants ---------- */
var COVER_TARGET = 0.94;   // coverage that completes a step (paint is clipped to the region, so a near-full cover is cheap)
var GRID_CELL = 7.5;       // coverage cell size in template units (about 7 px on a 900 px template: finer than the thinnest pen's inked core)
var FLASH_MS = 700;        // "Done" feedback time
var HINT_MS = 250;         // min time between hint changes
var BANDS = {
  soft:   { min: 0.06, max: 0.42 },
  medium: { min: 0.30, max: 0.78 },
  loud:   { min: 0.62, max: 1.00 }
};
var INK = 'rgba(31,28,24,0.85)';

/* ---------- strings ---------- */
var S = {
  en: {
    lessons: 'Lessons', pickerTitle: 'Choose a lesson', pickerSub: 'The color switches by itself. Match the loudness and fill the shape.',
    free: 'Free paint', freeSub: 'No template, just paint',
    step: 'Step {i} of {n}', say: '{c}: {v}', hintSay: 'Say «{c}»', louder: 'Louder', quieter: 'Quieter', breath: 'Take a breath, then the next color',
    done: 'Done', skip: 'Skip', exit: 'Exit', results: 'Results',
    complete: 'Lesson complete', score: 'Score', time: 'Time', again: 'Again', other: 'Other lesson',
    note: 'Save PNG saves the picture together with the outline.', clearWarn: 'Starting a lesson clears the canvas.',
    stepsOne: 'step', stepsMany: 'steps'
  },
  ru: {
    lessons: 'Уроки', pickerTitle: 'Выбери урок', pickerSub: 'Цвет переключается сам. Попади в громкость и закрась фигуру.',
    free: 'Свободное рисование', freeSub: 'Без шаблона, просто рисуй',
    step: 'Шаг {i} из {n}', say: '{c}: {v}', hintSay: 'Скажи «{c}»', louder: 'Громче', quieter: 'Тише', breath: 'Вдохни, потом следующий цвет',
    done: 'Готово', skip: 'Пропустить', exit: 'Выйти', results: 'Итоги',
    complete: 'Урок пройден', score: 'Точность', time: 'Время', again: 'Ещё раз', other: 'Другой урок',
    note: 'Кнопка «Сохранить PNG» сохранит картинку вместе с контуром.', clearWarn: 'Урок начинается с чистого листа: текущий рисунок сотрётся.'
  }
};
var COLOR_WORD = {
  en: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', cyan: 'cyan', blue: 'blue', purple: 'purple', pink: 'pink', brown: 'brown', white: 'white', black: 'black' },
  ru: { red: 'красный', orange: 'оранжевый', yellow: 'жёлтый', green: 'зелёный', cyan: 'голубой', blue: 'синий', purple: 'фиолетовый', pink: 'розовый', brown: 'коричневый', white: 'белый', black: 'чёрный' }
};
var VERB = {
  en: { soft: 'hum quietly', medium: 'sing', loud: 'scream' },
  ru: { soft: 'пой тихо', medium: 'пой в голос', loud: 'кричи' }
};

/* ---------- lesson data (1000x1000 template space) ---------- */
var LESSONS = [
  {
    id: 'sunset',
    title: { en: 'Warm-up: Sunset', ru: 'Разминка: закат' },
    regions: [
      { id: 'sky', d: 'M0 0H1000V1000H0Z', color: 'orange', band: 'loud',
        label: { en: 'Sky', ru: 'Небо' } },
      { id: 'sun', d: 'M330 470A170 170 0 1 0 670 470A170 170 0 1 0 330 470Z', color: 'yellow', band: 'medium',
        label: { en: 'Sun', ru: 'Солнце' } },
      { id: 'sea', d: 'M0 650C100 625 200 675 300 650S500 625 600 650S800 675 1000 650V1000H0Z', color: 'blue', band: 'soft',
        label: { en: 'Sea', ru: 'Море' } }
    ],
    details: [
      ['M120 780 q40 -30 80 0 t80 0', 2],
      ['M560 840 q40 -30 80 0 t80 0', 2],
      ['M300 920 q40 -30 80 0 t80 0', 2],
      ['M730 260 Q755 225 780 260 Q805 225 830 260', 0]
    ]
  },
  {
    id: 'apple',
    title: { en: 'Apple', ru: 'Яблоко' },
    regions: [
      { id: 'apple', d: 'M500 300C440 240 300 230 240 360C190 480 250 700 340 790C400 850 460 850 500 835C540 850 600 850 660 790C750 700 810 480 760 360C700 230 560 240 500 300Z',
        color: 'red', band: 'loud', label: { en: 'Apple', ru: 'Яблоко' } },
      { id: 'leaf', d: 'M520 250C560 120 700 90 780 110C770 220 660 300 520 250Z',
        color: 'green', band: 'soft', label: { en: 'Leaf', ru: 'Листок' } },
      { id: 'shadow', d: 'M200 910A300 60 0 1 0 800 910A300 60 0 1 0 200 910Z',
        color: 'brown', band: 'medium', label: { en: 'Shadow', ru: 'Тень' } }
    ],
    details: [
      ['M500 300C498 260 490 220 505 185', null],
      ['M300 400C285 450 295 520 320 570', 0],
      ['M540 245C620 190 700 150 760 125', 1]
    ]
  },
  {
    id: 'devil',
    title: { en: 'Devil with a baby', ru: 'Чёрт с младенцем' },
    regions: [
      { id: 'glow', d: 'M0 0H1000V1000H0Z', color: 'orange', band: 'loud',
        label: { en: 'Hellfire glow', ru: 'Адское зарево' } },
      { id: 'horns',
        d: 'M395 290C250 270 215 100 405 45C320 110 340 170 470 200Z M605 290C750 270 785 100 595 45C680 110 660 170 530 200Z',
        color: 'black', band: 'medium', label: { en: 'Horns', ru: 'Рожки' } },
      { id: 'devil',
        d: 'M500 150C583 150 650 217 650 300C650 365 615 420 572 442C680 470 790 580 790 700C790 780 785 830 770 880' +
           'Q765 925 710 925L560 925Q525 925 525 885L500 850L475 885Q475 925 440 925L290 925Q235 925 230 880' +
           'C215 830 210 780 210 700C210 580 320 470 428 442C385 420 350 365 350 300C350 217 417 150 500 150Z',
        color: 'red', band: 'loud', label: { en: 'Devil', ru: 'Чёрт' } },
      { id: 'blanket', d: 'M310 571A210 130 25 1 0 690 749A210 130 25 1 0 310 571Z',
        color: 'cyan', band: 'soft', label: { en: 'Blanket', ru: 'Одеяло' } },
      { id: 'baby', d: 'M289 597A75 75 0 1 0 439 597A75 75 0 1 0 289 597Z',
        color: 'pink', band: 'soft', label: { en: 'Baby face', ru: 'Лицо младенца' } }
    ],
    // [path, layer index of the region it sits on (null = on top, unclipped), occludes outlines below it]
    details: [
      // devil face (layer 2 = devil)
      ['M417 295A28 36 0 1 0 473 295A28 36 0 1 0 417 295Z', 2],
      ['M527 295A28 36 0 1 0 583 295A28 36 0 1 0 527 295Z', 2],
      ['M441 302A11 11 0 1 0 463 302A11 11 0 1 0 441 302Z', 2],
      ['M537 302A11 11 0 1 0 559 302A11 11 0 1 0 537 302Z', 2],
      ['M405 240Q445 238 486 262', 2],
      ['M595 240Q555 238 514 262', 2],
      ['M415 362Q500 445 585 362', 2],
      ['M415 362Q500 380 585 362', 2],
      ['M455 369L465 391L477 373', 2],
      ['M545 369L535 391L523 373', 2],
      // blanket folds along the bundle's long axis (layer 3 = blanket, hidden by the baby face)
      ['M458 585Q558 619 648 674', 3],
      ['M428 626Q526 688 636 724', 3],
      ['M443 688Q510 733 588 756', 3],
      // arms with mitten hands: closed shapes that also hide the outlines beneath them
      ['M330 490C290 560 285 700 372 782C395 806 455 806 478 783C495 760 470 735 440 742C415 748 405 745 395 735C360 690 345 600 368 497Z', 3, true],
      ['M670 490C735 545 775 700 718 772C690 800 635 795 610 765C590 740 612 712 645 715C700 700 705 600 632 497Z', 3, true],
      // baby (layer 4)
      ['M330 592Q342 603 354 592', 4],
      ['M374 592Q386 603 398 592', 4],
      ['M352 615Q364 626 376 615', 4],
      ['M364 524C356 505 382 497 378 514C375 522 365 520 368 512', 4],
      // tail from the hip, S-curve, spade tip (on top)
      ['M786 801C850 830 925 810 905 745C890 695 940 680 950 632', null],
      ['M950 632L925 602L962 570L983 606Z', null]
    ]
  }
];
function mkClip(path) {
  var p = new Path2D();
  p.rect(-50, -50, 1100, 1100);
  p.addPath(path);
  return p;
}
LESSONS.forEach(function (ls) {
  ls.regions.forEach(function (r) { r.path = new Path2D(r.d); r.clipPath = mkClip(r.path); r.grid = null; });
  ls.detailPaths = ls.details.map(function (e) {
    var p = new Path2D(e[0]);
    return { path: p, layer: (e[1] === null || e[1] === undefined) ? null : e[1], occ: !!e[2], clipPath: e[2] ? mkClip(p) : null };
  });
});

/* ---------- state ---------- */
var lang = VP.getLang && VP.getLang() === 'ru' ? 'ru' : 'en';
var size = (VP.getSize && VP.getSize()) || { w: window.innerWidth, h: window.innerHeight, dpr: 1 };
var fit = { s: 0.5, ox: 0, oy: 0 };
var run = null;            // active lesson run, null when free painting
var ignoreClear = false;   // set while WE call voicePaint.clear()
var autoOpened = false;
var pickerEl = null, resultEl = null;
var phase = 0, frameN = 0, lastSig = '';
var shownHint = '', pendHint = '', hintT = 0, lastStampT = 0;
var tokenSeq = 0;
var dirty = false;        // canvas may hold work (a stamp was seen since the last clear)
var started = !!(VP.isStarted && VP.isStarted());
var savedFocus = null, lastBarW = '';

function $(id) { return document.getElementById(id); }
function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function tr(k) { return S[lang][k]; }
function fmt(str, o) { return str.replace(/\{(\w+)\}/g, function (m, k) { return o[k]; }); }
function pick(o) { return o[lang]; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function stepsWord(n) {
  if (lang === 'en') return n + ' ' + (n === 1 ? S.en.stepsOne : S.en.stepsMany);
  var a = n % 10, b = n % 100;
  return n + ' ' + ((a === 1 && b !== 11) ? 'шаг' : ((a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 'шага' : 'шагов'));
}
function bandMid(name) { var b = BANDS[name]; return (b.min + b.max) / 2; }
function findLesson(id) { for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return LESSONS[i]; return null; }
function modalOpen() { return !!(pickerEl || resultEl); }

/* ---------- CSS ---------- */
var css = [
  '#lpCard{left:50%;transform:translateX(-50%);width:min(420px,calc(100vw - 24px));bottom:12px;display:none;padding:9px 12px}',
  '#lpCard.on{display:block}',
  '.lp-l1{color:var(--ink-soft);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.lp-l1 b{color:var(--ink)}',
  '.lp-l2{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px;margin-top:3px;min-height:20px}',
  '.lp-sw{flex:none;width:14px;height:14px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(31,28,24,0.25)}',
  '.lp-bar{height:5px;border-radius:3px;background:rgba(31,28,24,0.10);margin-top:7px;overflow:hidden}',
  '.lp-bar i{display:block;height:100%;width:0;border-radius:3px;background:var(--ink);transition:width .12s}',
  '.lp-row{display:flex;align-items:center;gap:6px;margin-top:5px;min-height:26px}',
  '.lp-hint{flex:1;min-width:0;font-weight:600;color:#a1362b;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.lp-link{padding:3px 8px;font-size:12px;background:transparent;border-color:transparent;color:var(--ink-soft)}',
  '.lp-link:hover{background:rgba(255,255,255,0.95);color:var(--ink)}',
  '#lpBand{position:absolute;top:0;bottom:0;box-sizing:border-box;pointer-events:none;background:rgba(59,111,224,0.25);border-left:2px solid #3b6fe0;border-right:2px solid #3b6fe0}',
  '.lp-modal{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(250,247,242,0.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
  '.lp-dlg{width:100%;max-width:600px;max-height:100%;overflow:auto;background:rgba(255,255,255,0.94);border:1px solid var(--panel-border);border-radius:18px;box-shadow:0 10px 40px rgba(31,28,24,0.16);padding:16px;color:var(--ink)}',
  '.lp-dlg h2{margin:0 0 4px;font-size:20px;letter-spacing:-0.01em}',
  '.lp-sub{color:var(--ink-soft);margin:0 0 12px;font-size:13px}',
  '.lp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}',
  '.lp-card{display:flex;flex-direction:column;align-items:flex-start;gap:5px;text-align:left;padding:9px;border-radius:14px;background:#fff;min-width:0}',
  '.lp-card canvas,.lp-card .lp-ph{display:block;width:100%;aspect-ratio:1/1;height:auto;border-radius:10px;background:#faf7f2;border:1px solid var(--panel-border)}',
  '.lp-card .lp-ph{display:flex;align-items:center;justify-content:center;border-style:dashed;color:var(--ink-soft);font-size:12px;text-align:center;padding:8px}',
  '.lp-card b{font-size:14px}',
  '.lp-card span{color:var(--ink-soft);font-size:12px}',
  '.lp-score{font-size:56px;font-weight:700;letter-spacing:-0.02em;line-height:1.05;margin:6px 0 8px}',
  '.lp-list{margin:0 0 10px;padding:0;list-style:none}',
  '.lp-list li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid var(--panel-border)}',
  '.lp-list li span:last-child{font-weight:600;white-space:nowrap}',
  '.lp-note{color:var(--ink-soft);font-size:12px;margin:8px 0 12px}',
  '.lp-btns{display:flex;flex-wrap:wrap;gap:8px}',
  '.lp-primary{background:var(--ink);color:#fff;border-color:var(--ink)}',
  '.lp-primary:hover{background:#000}'
].join('\n');
var styleEl = document.createElement('style');
styleEl.textContent = css;
document.head.appendChild(styleEl);

/* ---------- guide canvases ---------- */
var paintCv = $('paint');
var guide = document.createElement('canvas');
guide.id = 'guide';
guide.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;display:block';
if (paintCv && paintCv.parentNode) paintCv.parentNode.insertBefore(guide, paintCv.nextSibling);
else document.body.appendChild(guide);
var gctx = guide.getContext('2d');
var base = document.createElement('canvas');   // clean outline-only version (also the save overlay)
var bctx = base.getContext('2d');
var pctx = document.createElement('canvas').getContext('2d');   // isPointInPath host

function sizeCanvases() {
  var w = Math.max(1, Math.round(size.w * size.dpr)), h = Math.max(1, Math.round(size.h * size.dpr));
  guide.width = w; guide.height = h; base.width = w; base.height = h;
}

function lineW() { return Math.max(3, 1.5 / fit.s); }   // template units

function strokeLine(g, path, lw) {
  g.setLineDash([]);
  g.lineWidth = lw * 2.2; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(path);   // light halo
  g.lineWidth = lw; g.strokeStyle = INK; g.stroke(path);
}
// Hidden-line removal: clip away later regions and occluding details that sit at or above `layer`.
function clipFor(g, lesson, layer, self) {
  var j, d;
  for (j = layer + 1; j < lesson.regions.length; j++) g.clip(lesson.regions[j].clipPath, 'evenodd');
  for (j = 0; j < lesson.detailPaths.length; j++) {
    d = lesson.detailPaths[j];
    if (d.occ && d !== self && d.layer !== null && d.layer >= layer) g.clip(d.clipPath, 'evenodd');
  }
}
function strokeLesson(g, lesson, lw) {
  g.lineJoin = 'round'; g.lineCap = 'round';
  lesson.regions.forEach(function (reg, i) {
    g.save(); clipFor(g, lesson, i, null); strokeLine(g, reg.path, lw); g.restore();
    lesson.detailPaths.forEach(function (d) {
      if (d.layer !== i) return;
      g.save(); clipFor(g, lesson, i, d); strokeLine(g, d.path, lw); g.restore();
    });
  });
  lesson.detailPaths.forEach(function (d) { if (d.layer === null) strokeLine(g, d.path, lw); });
}

function drawBase() {
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.clearRect(0, 0, base.width, base.height);
  if (!run) return;
  var k = size.dpr * fit.s;
  bctx.setTransform(k, 0, 0, k, size.dpr * fit.ox, size.dpr * fit.oy);
  strokeLesson(bctx, run.lesson, lineW());
}

function drawGuide() {
  gctx.setTransform(1, 0, 0, 1, 0, 0);
  gctx.clearRect(0, 0, guide.width, guide.height);
  if (!run) return;
  gctx.drawImage(base, 0, 0);
  if (run.done || run.flash) return;
  var reg = run.lesson.regions[run.idx], s = fit.s, k = size.dpr * s;
  gctx.setTransform(k, 0, 0, k, size.dpr * fit.ox, size.dpr * fit.oy);
  gctx.lineJoin = 'round'; gctx.lineCap = 'round';
  gctx.globalAlpha = 0.16;
  gctx.fillStyle = VP.colorCss(reg.color, bandMid(reg.band)) || '#888';
  gctx.fill(reg.path);
  gctx.globalAlpha = 1;
  gctx.setLineDash([]);
  gctx.strokeStyle = 'rgba(255,255,255,0.8)';
  gctx.lineWidth = 5.5 / s;
  gctx.stroke(reg.path);
  gctx.strokeStyle = 'rgba(31,28,24,0.95)';
  gctx.lineWidth = 3 / s;
  gctx.setLineDash([9 / s, 7 / s]);
  gctx.lineDashOffset = -phase / s;
  gctx.stroke(reg.path);
  gctx.setLineDash([]);
}

/* ---------- layout ---------- */
var card; // step card, assigned below

function positionCard() {
  var pal = $('palette'), pr = pal ? pal.getBoundingClientRect() : null;
  card.style.bottom = (pr && pr.height > 0) ? Math.round(size.h - pr.top + 8) + 'px' : '12px';
}

function computeFit() {
  var w = size.w, h = size.h, topEl = $('top'), pal = $('palette');
  var tr_ = topEl ? topEl.getBoundingClientRect() : { height: 0, bottom: 0 };
  var pr = pal ? pal.getBoundingClientRect() : { height: 0, top: 0 };
  var x0 = 8, x1 = w - 8, y0 = 8, y1 = h - 8;
  if (tr_.height > 0 && pr.height > 0) {
    var a = tr_.bottom + 12, b = pr.top - 12;
    var cardH = card.className.indexOf('on') >= 0 ? card.offsetHeight : 0;
    var b2 = cardH ? pr.top - 8 - cardH - 8 : b;
    if (b2 - a >= 200) { y0 = a; y1 = b2; x0 = 12; x1 = w - 12; }
    else if (b - a >= 200) { y0 = a; y1 = b; x0 = 12; x1 = w - 12; }
  }
  // Capped at 900 px: beyond that a coverage cell would outgrow the thinnest pen's inked core.
  var side = Math.max(50, Math.min(x1 - x0, y1 - y0, 900));
  fit.s = side / 1000;
  fit.ox = x0 + ((x1 - x0) - side) / 2;
  fit.oy = y0 + ((y1 - y0) - side) / 2;
}

function layoutSig() {
  var topEl = $('top'), pal = $('palette');
  var a = topEl ? topEl.getBoundingClientRect() : { bottom: 0, height: 0 };
  var b = pal ? pal.getBoundingClientRect() : { top: 0, height: 0 };
  return [Math.round(a.bottom), Math.round(a.height), Math.round(b.top), Math.round(b.height),
    card.offsetHeight, size.w, size.h, size.dpr].join('|');
}

function relayout() {
  positionCard();
  if (!run || !run.stamped) computeFit();   // once the run has paint, the template stays locked to it
  lastSig = layoutSig();
  drawBase();
  drawGuide();
}

/* ---------- coverage grid / accuracy ---------- */
function getGrid(reg) {
  if (reg.grid) return reg.grid;
  var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, x, y, STEP = 8;
  for (y = STEP / 2; y < 1000; y += STEP) {
    for (x = STEP / 2; x < 1000; x += STEP) {
      if (pctx.isPointInPath(reg.path, x, y)) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) { minX = 0; minY = 0; maxX = 1000; maxY = 1000; }
  var x0 = Math.max(0, minX - STEP), y0 = Math.max(0, minY - STEP);
  var x1 = Math.min(1000, maxX + STEP), y1 = Math.min(1000, maxY + STEP);
  var cell = GRID_CELL;
  var nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  var inside = new Uint8Array(nx * ny), total = 0, i, j;
  for (j = 0; j < ny; j++) {
    for (i = 0; i < nx; i++) {
      if (pctx.isPointInPath(reg.path, x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)) { inside[j * nx + i] = 1; total++; }
    }
  }
  reg.grid = { x0: x0, y0: y0, cell: cell, nx: nx, ny: ny, inside: inside, total: total };
  return reg.grid;
}

// Radius (template units) within which a stamp counts cells as covered: the well-inked
// core of the stamp. The grid is fine enough that this core spans a cell for every pen
// size on normal screens; the half-diagonal floor only matters on templates wider than
// about 900 px with the thinnest pen, and even there it stays inside the inked radius.
function coverRadius(g, r) { return Math.max(0.65 * r / fit.s, 0.75 * g.cell); }

function markCover(g, cov, x, y, r) {
  var tx = (x - fit.ox) / fit.s, ty = (y - fit.oy) / fit.s, rr = coverRadius(g, r);
  var i0 = Math.max(0, Math.ceil((tx - rr - g.x0) / g.cell - 0.5));
  var i1 = Math.min(g.nx - 1, Math.floor((tx + rr - g.x0) / g.cell - 0.5));
  var j0 = Math.max(0, Math.ceil((ty - rr - g.y0) / g.cell - 0.5));
  var j1 = Math.min(g.ny - 1, Math.floor((ty + rr - g.y0) / g.cell - 0.5));
  var rr2 = rr * rr, added = 0, i, j, idx, dx, dy;
  for (j = j0; j <= j1; j++) {
    dy = g.y0 + (j + 0.5) * g.cell - ty;
    for (i = i0; i <= i1; i++) {
      idx = j * g.nx + i;
      if (!g.inside[idx] || cov[idx]) continue;
      dx = g.x0 + (i + 0.5) * g.cell - tx;
      if (dx * dx + dy * dy <= rr2) { cov[idx] = 1; added++; }
    }
  }
  return added;
}

// true when the stamp's coverage disc holds at least one cell of the region. Same disc
// and same grid as markCover, so a stamp that can add coverage always counts for the score.
function reaches(g, x, y, r) {
  var tx = (x - fit.ox) / fit.s, ty = (y - fit.oy) / fit.s, rr = coverRadius(g, r);
  var i0 = Math.max(0, Math.ceil((tx - rr - g.x0) / g.cell - 0.5));
  var i1 = Math.min(g.nx - 1, Math.floor((tx + rr - g.x0) / g.cell - 0.5));
  var j0 = Math.max(0, Math.ceil((ty - rr - g.y0) / g.cell - 0.5));
  var j1 = Math.min(g.ny - 1, Math.floor((ty + rr - g.y0) / g.cell - 0.5));
  var rr2 = rr * rr, i, j, dx, dy;
  for (j = j0; j <= j1; j++) {
    dy = g.y0 + (j + 0.5) * g.cell - ty;
    for (i = i0; i <= i1; i++) {
      if (!g.inside[j * g.nx + i]) continue;
      dx = g.x0 + (i + 0.5) * g.cell - tx;
      if (dx * dx + dy * dy <= rr2) return true;
    }
  }
  return false;
}

function stepAccuracy(i) {
  var a = run.acc[i];
  return a && a.tot > 0 ? a.ok / a.tot : 0;
}

/* ---------- card UI ---------- */
card = el('div', 'panel');
card.id = 'lpCard';
var cL1 = el('div', 'lp-l1');
var cL2 = el('div', 'lp-l2');
var cSw = el('span', 'lp-sw');
var cTxt = el('span');
cL2.appendChild(cSw); cL2.appendChild(cTxt);
var cBar = el('div', 'lp-bar'), cFill = document.createElement('i');
cBar.appendChild(cFill);
var cRow = el('div', 'lp-row');
var cHint = el('div', 'lp-hint');
var bSkip = el('button', 'lp-link'); bSkip.type = 'button';
var bExit = el('button', 'lp-link'); bExit.type = 'button';
cRow.appendChild(cHint); cRow.appendChild(bSkip); cRow.appendChild(bExit);
card.appendChild(cL1); card.appendChild(cL2); card.appendChild(cBar); card.appendChild(cRow);
document.body.appendChild(card);

bSkip.addEventListener('click', function () {
  bSkip.blur();
  if (!run) return;
  if (run.done) { showResult(); return; }
  if (!run.flash) { run.waitBreath = false; goNext(); }
});
bExit.addEventListener('click', function () { bExit.blur(); exitLesson(); });

var band = el('div'); band.id = 'lpBand'; band.style.display = 'none';
if ($('meter')) $('meter').appendChild(band);

function hintText(type) {
  if (!run || run.done) return '';
  var reg = run.lesson.regions[run.idx];
  if (type === 'say') return fmt(tr('hintSay'), { c: COLOR_WORD[lang][reg.color] });
  if (type === 'louder') return tr('louder');
  if (type === 'quieter') return tr('quieter');
  if (type === 'breath') return tr('breath');
  return '';
}

function coverageNow() {
  if (!run || run.done) return run && run.done ? 1 : 0;
  var g = getGrid(run.lesson.regions[run.idx]);
  return g.total ? run.covN[run.idx] / g.total : 1;
}

function renderBar() {
  var w = (run ? Math.min(1, coverageNow() / COVER_TARGET) * 100 : 0).toFixed(1) + '%';
  if (w === lastBarW) return;
  lastBarW = w;
  cFill.style.width = w;
}

function renderCard() {
  bSkip.textContent = run && run.done ? tr('results') : tr('skip');
  bExit.textContent = tr('exit');
  $('btnLessons').textContent = tr('lessons');
  if (!run) { card.className = 'panel'; band.style.display = 'none'; return; }
  card.className = 'panel on';
  var lesson = run.lesson;
  if (run.done) {
    cL1.innerHTML = '';
    var tb = document.createElement('b'); tb.textContent = pick(lesson.title);
    cL1.appendChild(tb);
    cSw.style.display = 'none';
    cTxt.textContent = tr('score') + ': ' + run.score + '%';
    cFill.style.width = '100%'; lastBarW = '100.0%';
    cHint.textContent = '';
    band.style.display = 'none';
    return;
  }
  var reg = lesson.regions[run.idx];
  cL1.innerHTML = '';
  cL1.appendChild(document.createTextNode(fmt(tr('step'), { i: run.idx + 1, n: lesson.regions.length }) + ' · '));
  var lb = document.createElement('b'); lb.textContent = pick(reg.label);
  cL1.appendChild(lb);
  cSw.style.display = '';
  cSw.style.background = VP.colorCss(reg.color, 0.8) || '#888';
  if (run.flash) cTxt.textContent = tr('done');
  else cTxt.textContent = fmt(tr('say'), { c: cap(COLOR_WORD[lang][reg.color]), v: VERB[lang][reg.band] });
  cHint.textContent = run.flash ? '' : hintText(shownHint);
  var b = BANDS[reg.band];
  band.style.display = 'block';
  band.style.left = (b.min * 100) + '%';
  band.style.width = ((b.max - b.min) * 100) + '%';
  renderBar();
}

/* ---------- run control ---------- */
function progClear() {
  ignoreClear = true;
  try { VP.clear(); } finally { ignoreClear = false; }
}

function setupStep() {
  var reg = run.lesson.regions[run.idx], g = getGrid(reg);
  run.cov[run.idx] = new Uint8Array(g.nx * g.ny);
  run.covN[run.idx] = 0;
  run.acc[run.idx] = { ok: 0, tot: 0 };
  run.flash = false;
  shownHint = ''; pendHint = ''; hintT = 0; lastStampT = 0; lastBarW = '';
  // Every path that starts a step (run start, Clear/Again restart, next, Skip) goes through here:
  // the brush takes the step's color and pitch mode goes off, as if the user had picked it.
  VP.setColor(reg.color, true);
  renderCard();
  if (!g.total) completeStep();   // nothing to cover: treat as done
}

function beginRun(lesson, doClear) {
  closePicker(); closeResult();
  run = { lesson: lesson, idx: 0, cov: [], covN: [], acc: [], flash: false, done: false,
          token: ++tokenSeq, t0: performance.now(), t1: 0, score: 0, stamped: false };
  if (doClear) progClear();
  setupStep();
  relayout();      // card is now visible, so the template fits above it
  renderCard();
}

function startLesson(id) {
  var lesson = findLesson(id);
  if (!lesson) return false;
  beginRun(lesson, true);
  return true;
}

function exitLesson() {
  closePicker(); closeResult();
  run = null; tokenSeq++;
  shownHint = ''; pendHint = '';
  renderCard();
  relayout();
}

function goNext() {
  run.idx++;
  if (run.idx >= run.lesson.regions.length) finishRun();
  else { setupStep(); drawGuide(); }
}

function finishRun() {
  var sum = 0, n = run.lesson.regions.length, i;
  run.done = true; run.flash = false; run.waitBreath = false; run.t1 = performance.now();
  for (i = 0; i < run.lesson.regions.length; i++) {
    sum += stepAccuracy(i);
  }
  run.score = Math.round(100 * sum / n);
  renderCard();
  relayout();
  showResult();
}

// A step ends with the voice still sounding (a flood ends mid-scream). The next
// step stays gated until the voice has dropped once, so the leftover sound of the
// previous step cannot paint into the new one. Capped, in case of a noisy room.
var BREATH_MAX_MS = 2500, BREATH_LEVEL = 0.08;
function completeStep() {
  run.flash = true;
  run.waitBreath = true; run.breathDeadline = performance.now() + FLASH_MS + BREATH_MAX_MS;
  renderCard();
  drawGuide();
  var tk = run.token;
  setTimeout(function () { if (run && run.token === tk && run.flash) goNext(); }, FLASH_MS);
}

/* ---------- hooks ---------- */
var clipCache = { run: null, idx: -1, s: 0, ox: 0, oy: 0, path: null };
function currentClip() {
  if (!run || run.done) return null;
  var c = clipCache;
  if (c.path && c.run === run && c.idx === run.idx && c.s === fit.s && c.ox === fit.ox && c.oy === fit.oy) return c.path;
  var reg = run.lesson.regions[run.idx];
  if (!reg) return null;
  var p = null;
  try {
    p = new Path2D();
    p.addPath(reg.path, new DOMMatrix([fit.s, 0, 0, fit.s, fit.ox, fit.oy]));
  } catch (err) { p = null; }
  clipCache = { run: run, idx: run.idx, s: fit.s, ox: fit.ox, oy: fit.oy, path: p };
  return p;
}

function onStamp(x, y, r, colorKey, L) {
  dirty = true;
  if (run) run.stamped = true;
  if (!run || run.done || run.flash || modalOpen()) return;
  var reg = run.lesson.regions[run.idx], b = BANDS[reg.band], now = performance.now();
  lastStampT = now;
  // score = voice control: share of stamps near the shape with the right color AND loudness
  var g = getGrid(reg);
  if (reaches(g, x, y, r)) {
    var a = run.acc[run.idx];
    a.tot++;
    if (colorKey === reg.color && L >= b.min && L <= b.max) a.ok++;
  }
  if (colorKey !== reg.color) { pendHint = 'say'; return; }
  if (L < b.min) { pendHint = 'louder'; return; }
  if (L > b.max) { pendHint = 'quieter'; return; }
  pendHint = '';
  var added = markCover(g, run.cov[run.idx], x, y, r);
  if (added) { run.covN[run.idx] += added; renderBar(); }
  if (g.total && run.covN[run.idx] / g.total >= COVER_TARGET) completeStep();
}

function checkLayout() {
  positionCard();
  var sig = layoutSig();
  if (sig !== lastSig) relayout();
}

VP.hooks.start = function () { onStarted(); };
VP.hooks.stamp = onStamp;
VP.hooks.frame = function (dt, L) {
  frameN++;
  if (frameN % 10 === 0) checkLayout();
  if (!run) return;
  var now = performance.now();
  if (run.waitBreath && (!(L >= BREATH_LEVEL) || now > run.breathDeadline)) run.waitBreath = false;
  if (!run.done && !run.flash) {
    if (run.waitBreath) pendHint = 'breath';
    else if (pendHint === 'breath' || now - lastStampT > 1200) pendHint = '';
    if (pendHint !== shownHint && now - hintT >= HINT_MS) {
      shownHint = pendHint; hintT = now;
      cHint.textContent = hintText(shownHint);
    }
    phase += dt * 40;
    if (frameN % 3 === 0 && !modalOpen()) drawGuide();   // marching ants at ~20 fps
  }
};
VP.hooks.resize = function (w, h, d) {
  size = { w: w, h: h, dpr: d };
  sizeCanvases();
  relayout();
};
VP.hooks.gate = function () {
  if (modalOpen()) return false;
  if (run && (run.done || run.flash || run.waitBreath)) return false;
  if (run && !currentClip()) return false;   // never paint unclipped during a lesson
  return true;
};
// Clip painting to the current step's region (screen CSS px). Same fill rule as outline/hit-testing (nonzero).
VP.hooks.clip = function (ctx) {
  var p = currentClip();
  if (p) ctx.clip(p);
};
VP.hooks.clear = function () {
  dirty = false;
  if (ignoreClear || !run) return;
  beginRun(run.lesson, false);   // user pressed Clear mid-lesson: restart from step 0
};
VP.hooks.lang = function (l) {
  lang = l === 'ru' ? 'ru' : 'en';
  renderCard();
  if (pickerEl) renderPicker();
  if (resultEl) renderResult();
  relayout();
};
VP.hooks.overlay = function () { return run ? base : null; };

/* ---------- modals ---------- */
function drawThumb(cv, lesson) {
  var px = 200, d = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(px * d); cv.height = Math.round(px * d);
  var g = cv.getContext('2d'), k = cv.width / 1000 * 0.88;
  g.setTransform(k, 0, 0, k, cv.width * 0.06, cv.height * 0.06);
  strokeLesson(g, lesson, 7);
}

function renderPicker() {
  if (!pickerEl) return;
  var micPicker = $('micPicker');
  pickerEl.innerHTML = '';
  var dlg = el('div', 'lp-dlg');
  dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
  dlg.appendChild(el('h2', '', tr('pickerTitle')));
  dlg.appendChild(el('p', 'lp-sub', tr('pickerSub')));
  // The meter panel is inert while this dialog is open, including on first launch.
  if (micPicker) dlg.appendChild(micPicker);
  if (started && (run || dirty)) dlg.appendChild(el('p', 'lp-note', tr('clearWarn')));
  var grid = el('div', 'lp-grid');
  LESSONS.forEach(function (ls) {
    var b = el('button', 'lp-card'); b.type = 'button';
    var cv = document.createElement('canvas');
    drawThumb(cv, ls);
    b.appendChild(cv);
    b.appendChild(el('b', '', pick(ls.title)));
    b.appendChild(el('span', '', stepsWord(ls.regions.length)));
    b.addEventListener('click', function () { b.blur(); startLesson(ls.id); });
    grid.appendChild(b);
  });
  var fb = el('button', 'lp-card'); fb.type = 'button';
  fb.appendChild(el('div', 'lp-ph', tr('freeSub')));
  fb.appendChild(el('b', '', tr('free')));
  fb.appendChild(el('span', '', ' '));
  fb.addEventListener('click', function () { fb.blur(); exitLesson(); });
  grid.appendChild(fb);
  dlg.appendChild(grid);
  pickerEl.appendChild(dlg);
}

function beforeOpen() {
  if (!modalOpen()) savedFocus = document.activeElement;
}
// inert on everything behind the dialog; focus moves into it on open and back on close
function afterModalChange(opened) {
  var open = modalOpen();
  [$('top'), $('palette'), card].forEach(function (e) {
    if (!e) return;
    if (open) e.setAttribute('inert', ''); else e.removeAttribute('inert');
  });
  if (open) {
    if (opened) {
      var m = pickerEl || resultEl, b = m && m.querySelector('button');
      if (b) b.focus();
    }
  } else if (savedFocus) {
    var f = savedFocus; savedFocus = null;
    if (f.focus && document.body.contains(f)) { try { f.focus(); } catch (err) {} }
  }
}

function openPicker() {
  closeResult();
  if (pickerEl) return;
  pickerEl = el('div', 'lp-modal');
  pickerEl.addEventListener('click', function (e) { if (e.target === pickerEl) closePicker(); });
  beforeOpen();
  document.body.appendChild(pickerEl);
  renderPicker();
  afterModalChange(true);
}
function closePicker() {
  if (!pickerEl) return;
  var micPicker = $('micPicker');
  if (micPicker) $('info').appendChild(micPicker);
  if (pickerEl.parentNode) pickerEl.parentNode.removeChild(pickerEl);
  pickerEl = null;
  afterModalChange(false);
}

function fmtTime(ms) {
  var s = Math.round(ms / 1000), m = Math.floor(s / 60);
  s = s % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function renderResult() {
  if (!resultEl || !run) return;
  resultEl.innerHTML = '';
  var dlg = el('div', 'lp-dlg');
  dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
  dlg.appendChild(el('h2', '', pick(run.lesson.title)));
  dlg.appendChild(el('p', 'lp-sub', tr('complete')));
  dlg.appendChild(el('div', 'lp-score', run.score + '%'));
  var ul = el('ul', 'lp-list');
  run.lesson.regions.forEach(function (reg, i) {
    var li = el('li');
    li.appendChild(el('span', '', (i + 1) + '. ' + pick(reg.label)));
    li.appendChild(el('span', '', Math.round(100 * stepAccuracy(i)) + '%'));
    ul.appendChild(li);
  });
  var tli = el('li');
  tli.appendChild(el('span', '', tr('time')));
  tli.appendChild(el('span', '', fmtTime(run.t1 - run.t0)));
  ul.appendChild(tli);
  dlg.appendChild(ul);
  dlg.appendChild(el('p', 'lp-note', tr('note')));
  var btns = el('div', 'lp-btns');
  var again = el('button', 'lp-primary', tr('again')); again.type = 'button';
  var other = el('button', '', tr('other')); other.type = 'button';
  var free = el('button', '', tr('free')); free.type = 'button';
  again.addEventListener('click', function () { again.blur(); beginRun(run.lesson, true); });
  other.addEventListener('click', function () { other.blur(); openPicker(); });
  free.addEventListener('click', function () { free.blur(); exitLesson(); });
  btns.appendChild(again); btns.appendChild(other); btns.appendChild(free);
  dlg.appendChild(btns);
  resultEl.appendChild(dlg);
}

function showResult() {
  if (!run || !run.done) return;
  closePicker();
  if (!resultEl) {
    resultEl = el('div', 'lp-modal');
    resultEl.addEventListener('click', function (e) { if (e.target === resultEl) closeResult(); });
    beforeOpen();
    document.body.appendChild(resultEl);
    renderResult();
    afterModalChange(true);
    return;
  }
  renderResult();
}
function closeResult() {
  if (!resultEl) return;
  if (resultEl.parentNode) resultEl.parentNode.removeChild(resultEl);
  resultEl = null;
  afterModalChange(false);
}

window.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (resultEl) closeResult();
  else if (pickerEl) closePicker();
});

/* ---------- Lessons button ---------- */
var btnLessons = document.createElement('button');
btnLessons.id = 'btnLessons'; btnLessons.type = 'button'; btnLessons.textContent = tr('lessons');
btnLessons.addEventListener('click', function () { btnLessons.blur(); openPicker(); });
var controls = $('controls');
if (controls) controls.insertBefore(btnLessons, controls.firstChild);
else document.body.appendChild(btnLessons);

/* ---------- first start ---------- */
function onStarted() {
  started = true;
  relayout();
  if (!autoOpened) { autoOpened = true; openPicker(); }
}

/* ---------- test hooks ---------- */
window.voicePaintLessons = {
  list: function () {
    return LESSONS.map(function (ls) { return { id: ls.id, title: pick(ls.title), steps: ls.regions.length }; });
  },
  start: function (id) { return startLesson(id); },
  exit: function () { exitLesson(); },
  getState: function () {
    if (!run) return { active: null, step: 0, coverage: 0, accuracy: 0, done: false };
    if (run.done) return { active: run.lesson.id, step: run.lesson.regions.length, coverage: 1, accuracy: run.score / 100, done: true, score: run.score };
    return { active: run.lesson.id, step: run.idx, coverage: coverageNow(),
             accuracy: stepAccuracy(run.idx), done: false, flash: run.flash };
  },
  regionPointsScreen: function (stepIndex, n) {
    if (!run) return [];
    var reg = run.lesson.regions[stepIndex];
    if (!reg) return [];
    var g = getGrid(reg), list = [], i, j, out = [], k, idx;
    for (j = 0; j < g.ny; j++) for (i = 0; i < g.nx; i++) if (g.inside[j * g.nx + i]) list.push(j * g.nx + i);
    if (!list.length) return [];
    for (k = 0; k < n; k++) {
      idx = list[Math.min(list.length - 1, Math.floor((k + 0.5) * list.length / n))];
      i = idx % g.nx; j = Math.floor(idx / g.nx);
      out.push({ x: fit.ox + fit.s * (g.x0 + (i + 0.5) * g.cell), y: fit.oy + fit.s * (g.y0 + (j + 0.5) * g.cell) });
    }
    return out;
  },
  openPicker: function () { openPicker(); },
  closePicker: function () { closePicker(); closeResult(); }
};

/* ---------- init (first hook calls were missed, read state directly) ---------- */
sizeCanvases();
relayout();
renderCard();
if (VP.isStarted && VP.isStarted()) onStarted();
})();
