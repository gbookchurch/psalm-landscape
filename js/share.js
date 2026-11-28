/*
 * 分享圖：限時動態 9:16／貼文 4:5。web-0.52 起結果分享圖只剩簡單版：插畫、第幾篇、2–3 節經文，光景小小放右上。web-0.55 插畫放大、篇號壓在插畫下緣，篇號與經文左齊，經文改思源宋體中字重、左齊加節數。
 * （以下風景版／數據版的函式保留備查，目前沒有使用。）
 * web-0.7 折衷版：米色紙底、深綠襯線字、直排光景名稱、插畫以「印在紙上」的方式疊合。
 * 只畫出光景、詩篇與（數據版的）八個面向位置，不包含任何題目或選項內容。
 * 繪製前先等字體載入，避免分享圖用到備用字體。
 */
(function (root) {
  const T = () => window.COPY;
  const SIZES = { story: [1080, 1920], post: [1080, 1350] };
  const SERIF = '"Noto Serif TC","Noto Serif CJK TC","Songti TC","PMingLiU",serif';
  const SANS = '"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const INK = '#17402A', SOFT = '#45604C', ORANGE = '#EB5A0C', YELLOW = '#FFD24D', PAPER = '#FFF7E8', LINE = '#E3CFA6', TRACK = '#B9C7AE';
  const DOTS = ['#E5602A', '#F2C230', '#1E4632', '#8FA987']; // web-0.52 與頁首同色
  const DIMS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const M = 72, W = 1080, R = W - M; // 左右邊界
  let opts = { style: 'scene', ratio: 'story' }, lastBlob = null, lastFocus = null, data = null, drawing = 0;
  const $ = (id) => document.getElementById(id);

  async function fontsReady(text) {
    if (!document.fonts || !document.fonts.load) return;
    const t = text.replace(/\s/g, '');
    const jobs = [
      ...['500', '700', '900'].map((w) => document.fonts.load(`${w} 40px "Noto Serif TC"`, t)),
      ...['500', '700'].map((w) => document.fonts.load(`${w} 40px "Noto Sans TC"`, t)),
    ];
    await Promise.race([Promise.all(jobs).catch(() => {}), new Promise((r) => setTimeout(r, 3500))]);
  }
  const loadImage = (src) => new Promise((res) => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

  /* ---------- 基本繪圖工具 ---------- */
  const serif = (c, w, s) => (c.font = `${w} ${s}px ${SERIF}`);
  const sans = (c, w, s) => (c.font = `${w} ${s}px ${SANS}`);
  /* web-0.53 經文字體：思源宋體中字重，字距略開 */
  const vfont = (c, s) => serif(c, 500, s);
  const vspace = (s) => s * 0.05;
  /** 設定字距（瀏覽器不支援時自動略過，不影響排版正確性）。 */
  const spacing = (c, px) => { try { c.letterSpacing = `${px}px`; } catch (e) { /* 略過 */ } };

  /** 依寬度斷行；標點不放行首。 */
  function wrap(c, text, maxW) {
    const lines = []; let line = '';
    for (const ch of text) {
      if (c.measureText(line + ch).width > maxW && line) {
        if (/[，。、；：！？」』）…]/.test(ch)) { line += ch; continue; }
        lines.push(line); line = ch;
      } else line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }
  /** 斷行後讓各行長度接近，避免最後一行只剩一兩個字。 */
  function wrapEven(c, text, maxW) {
    const greedy = wrap(c, text, maxW);
    if (greedy.length < 2) return greedy;
    const chars = [...text], per = Math.ceil(chars.length / greedy.length);
    const lines = [];
    for (let i = 0; i < chars.length;) {
      let j = Math.min(chars.length, i + per);
      while (j < chars.length && /[，。、；：！？」』）…]/.test(chars[j])) j++; // 標點不放行首
      lines.push(chars.slice(i, j).join('')); i = j;
    }
    return lines.every((l) => c.measureText(l).width <= maxW) ? lines : greedy;
  }
  /** 經文：先依標點切短句，再確保每行不超過寬度。 */
  function verseWrap(c, text, maxW, maxLen) {
    const out = [];
    for (const l of PsalmText.verseLines(text, maxLen)) out.push(...wrapEven(c, l, maxW));
    return out;
  }

  function paper(c, H, stage) {
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    // 九種光景的天色：上方淡天色漸層回米色紙（web-0.41）
    const sk = stage && root.PSALM_SKY && root.PSALM_SKY[stage];
    if (sk) {
      const g = c.createLinearGradient(0, 0, 0, H * 0.68);
      g.addColorStop(0, sk.top); g.addColorStop(0.5, sk.mid); g.addColorStop(1, 'rgba(255,247,232,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H * 0.68);
    }
    const t = document.createElement('canvas'); t.width = t.height = 14;
    const tc = t.getContext('2d'); tc.fillStyle = 'rgba(23,64,42,.08)'; tc.beginPath(); tc.arc(7, 7, 2, 0, Math.PI * 2); tc.fill();
    c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(0, 0, W, H);
  }

  /** 天空圓章：x,y 是左上角，s 是直徑 */
  function skyChip(c, stage, x, y, s) {
    const sk = root.PSALM_SKY && root.PSALM_SKY[stage];
    if (!sk) return false;
    c.save();
    c.beginPath(); c.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); c.clip();
    const g = c.createLinearGradient(0, y, 0, y + s); g.addColorStop(0, sk.c1); g.addColorStop(1, sk.c2);
    c.fillStyle = g; c.fillRect(x, y, s, s);
    const cy = y + s * sk.y / 100;
    const dot = (cx, r, col, glow) => { c.save(); if (glow) { c.shadowColor = col; c.shadowBlur = s * 0.12; } c.fillStyle = col; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill(); c.restore(); };
    if (sk.kind === 'moon') dot(x + s * 0.58, s * 0.16, sk.sun, true);
    else if (sk.kind === 'half') { dot(x + s / 2, s * 0.24, sk.sun); c.fillStyle = 'rgba(255,247,232,.55)'; c.fillRect(x, cy - s * 0.04, s, s); }
    else if (sk.kind === 'cloud') { dot(x + s * 0.42, s * 0.2, sk.sun); c.fillStyle = 'rgba(255,255,255,.88)'; const cw = s * 0.56, ch = s * 0.2, cx0 = x + s * 0.22, cy0 = cy + s * 0.06; c.beginPath(); c.roundRect ? c.roundRect(cx0, cy0, cw, ch, ch / 2) : c.rect(cx0, cy0, cw, ch); c.fill(); }
    else dot(x + s / 2, s * 0.2, sk.sun);
    c.restore();
    c.beginPath(); c.arc(x + s / 2, y + s / 2, s / 2 - 0.5, 0, Math.PI * 2); c.lineWidth = 1.5; c.strokeStyle = 'rgba(23,64,42,.14)'; c.stroke();
    return true;
  }

  /** 頁首：四個品牌圈＋教會小本本（左），我的生命光景（右）。cy 是這一列的垂直中心。 */
  function header(c, cy, k) {
    const r = 9 * k; let x = M + r;
    for (const col of DOTS) { c.fillStyle = col; c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.fill(); x += r * 2 + 8 * k; }
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = INK;
    serif(c, 900, 30 * k); spacing(c, 30 * k * 0.08); c.fillText(T().brand, x + 10 * k - r, cy + 1);
    sans(c, 700, 24 * k); spacing(c, 24 * k * 0.22); c.fillStyle = SOFT; c.textAlign = 'right';
    c.fillText(T().shareTitle, R + 24 * k * 0.22, cy + 1); // 補回最後一個字後面的字距
    spacing(c, 0); c.textBaseline = 'alphabetic';
  }

  /** 頁尾：左邊一句話、右邊網址。 */
  function footer(c, y, s) {
    c.textBaseline = 'alphabetic'; c.fillStyle = SOFT;
    serif(c, 700, s); spacing(c, s * 0.08); c.textAlign = 'left'; c.fillText(T().shareFooterLeft || '', M, y);
    sans(c, 500, s); spacing(c, 0); c.textAlign = 'right'; c.fillText(T().shareUrl || '', R, y);
  }

  /** 直排文字。xc 是這一行的水平中心，y 是第一個字的頂端。逗號、頓號、句號移到格子右上。 */
  function vText(c, text, xc, y, size, gapEm = 0) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const step = size * (1 + gapEm);
    let i = 0;
    for (const ch of text) {
      const cy = y + size / 2 + i * step;
      if (/[，。、]/.test(ch)) c.fillText(ch, xc + size * 0.56, cy - size * 0.56);
      else c.fillText(ch, xc, cy);
      i++;
    }
    c.textBaseline = 'alphabetic';
    return i * step;
  }

  /** 直排光景名稱＋右側的黃色螢光筆底。right 是右邊界，回傳佔用的高度。 */
  function stageName(c, name, right, y, size, maxH) {
    const n = [...name].length;
    if (maxH) size = Math.min(size, maxH / (n * 1.04));
    const h = n * size * 1.04;
    c.fillStyle = YELLOW; c.fillRect(right - size * 0.36, y, size * 0.28, h);
    c.fillStyle = INK; serif(c, 900, size);
    vText(c, name, right - size / 2, y, size, 0.04);
    return h;
  }

  /** 把光景說明排成直排的幾行（由右到左），每行最多 maxChars 個字。 */
  function vColumns(text, maxChars) {
    const cols = [];
    for (const part of PsalmText.stageLines(text)) {
      let s = part;
      while ([...s].length > maxChars) { cols.push([...s].slice(0, maxChars).join('')); s = [...s].slice(maxChars).join(''); }
      if (s) cols.push(s);
    }
    return cols;
  }

  /** 插畫：等比例放進 s×s 的方塊，邊緣淡出，再以「色彩增值」疊到紙上，讓紙的顆粒透出來。 */
  async function art(c, d, x, y, s) {
    const real = d.img ? await loadImage(d.img.src) : null;
    const im = real || await loadImage(Art.landscapeURL(d.psalm.psalm, d.stage, 1200, 1200));
    if (!im) return;
    const o = document.createElement('canvas'); o.width = o.height = Math.round(s);
    const oc = o.getContext('2d');
    const k = Math.min(s / im.width, s / im.height);
    oc.drawImage(im, (s - im.width * k) / 2, (s - im.height * k) / 2, im.width * k, im.height * k);
    oc.globalCompositeOperation = 'destination-in';
    const g = oc.createRadialGradient(s / 2, s / 2, (s / 2) * 0.78, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    oc.fillStyle = g; oc.fillRect(0, 0, s, s);
    c.save(); c.globalCompositeOperation = 'multiply'; c.drawImage(o, x, y); c.restore();
  }

  /** 「詩篇 第 N 篇」：N 是橘色大字。超過 maxW 時整組等比例縮小。回傳寬度。yb 是基線。 */
  function numeral(c, n, x, yb, big, small, maxW, dry) {
    const measure = (b, s) => {
      serif(c, 900, s); const w1 = c.measureText('詩篇 第').width, w3 = c.measureText('篇').width;
      serif(c, 900, b); const w2 = c.measureText(String(n)).width;
      const gap = b * 0.08;
      return { w1, w2, w3, gap, total: w1 + gap + w2 + gap + w3 };
    };
    let m = measure(big, small);
    if (maxW && m.total > maxW) { const k = maxW / m.total; big *= k; small *= k; m = measure(big, small); }
    if (dry) return { w: m.total, big };
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = INK; serif(c, 900, small); c.fillText('詩篇 第', x, yb);
    c.fillStyle = ORANGE; serif(c, 900, big); c.fillText(String(n), x + m.w1 + m.gap, yb);
    c.fillStyle = INK; serif(c, 900, small); c.fillText('篇', x + m.w1 + m.gap + m.w2 + m.gap, yb);
    return { w: m.total, big };
  }

  /**
   * 經文（主）＋出處＋標題（次）排成一欄，保證不超過 maxH。
   * 依序嘗試：大字到小字 × 短行到長行（都保留標題）→ 拿掉標題 → 最小字級下截斷經文並加「……」。
   * align: 'left' | 'center'。回傳 { h, full }，full 表示經文和標題都完整放進去。dry 只量不畫。
   */
  function verseBlock(c, d, x, y, maxW, maxH, sizes, o = {}) {
    const refS = o.ref || 22, titleS = o.title || 26, align = o.align || 'left';
    const layout = (s, maxLen, withTitle) => {
      serif(c, 700, s);
      const lines = d.verse ? verseWrap(c, d.verse.text, maxW, maxLen) : [];
      serif(c, 500, titleS);
      const tl = withTitle ? wrapEven(c, d.psalm.title, maxW).slice(0, 2) : [];
      const lh = s * 1.6;
      const h = lines.length * lh + (lines.length ? refS * 1.9 : 0) + (lines.length && tl.length ? titleS * 0.6 : 0) + tl.length * titleS * 1.6;
      return { s, lines, tl, lh, h };
    };
    const lens = (s) => [...new Set([o.maxLen || 11, Math.max(6, Math.floor(maxW / s))])];
    let pick = null, full = false;
    for (const withTitle of [true, false]) {
      for (const sz of sizes) for (const ml of lens(sz)) { const t = layout(sz, ml, withTitle); if (t.h <= maxH) { pick = t; full = withTitle; break; } }
      if (pick) break;
      if (o.strict) return { h: Infinity, full: false };
    }
    if (!pick) {
      // 仍然放不下：用最小字級、最長的行，從後面截掉經文，最後一行加「……」
      const sz = sizes[sizes.length - 1];
      pick = layout(sz, Math.max(6, Math.floor(maxW / sz)), false);
      while (pick.lines.length > 1 && pick.h > maxH) { pick.lines.pop(); pick.h -= pick.lh; }
      if (pick.lines.length) pick.lines[pick.lines.length - 1] = pick.lines[pick.lines.length - 1].replace(/[，。；：！？、]?$/, '……');
    }
    if (o.dry) return { h: pick.h, full };
    const ax = align === 'center' ? x + maxW / 2 : x;
    c.textAlign = align; c.textBaseline = 'alphabetic';
    let yy = y;
    c.fillStyle = INK; serif(c, 700, pick.s);
    for (const l of pick.lines) { yy += pick.lh; c.fillText(l, ax, yy - pick.lh * 0.28); }
    if (pick.lines.length) {
      yy += refS * 1.9; c.fillStyle = SOFT; sans(c, 500, refS); spacing(c, refS * 0.12);
      c.fillText(d.verse.ref, ax, yy - refS * 0.5); spacing(c, 0);
      if (pick.tl.length) yy += titleS * 0.6;
    }
    c.fillStyle = SOFT; serif(c, 500, titleS);
    for (const l of pick.tl) { yy += titleS * 1.6; c.fillText(l, ax, yy - titleS * 0.45); }
    if (root.Share) root.Share._last = { h: pick.h, maxH, full };
    return { h: pick.h, full };
  }

  /** 粗線下方那一區：左邊「詩篇 第 N 篇」，右邊經文、出處、標題。strict 時只量「能不能完整放下」。 */
  const ROW_SIZES = [40, 36, 32, 28];
  function psalmRow(c, d, top, bottom, k, strict) {
    const num = numeral(c, d.psalm.psalm, M, 0, 170 * k, 36 * k, 430 * k, true);
    const x = M + num.w + 44;
    const sizes = (strict ? ROW_SIZES.slice(0, 3) : [...ROW_SIZES, 25, 23]).map((s) => s * k); // 量的時候要求字夠大，放不下就先縮插畫
    const o = { ref: 22 * k, title: 26 * k };
    if (strict) return verseBlock(c, d, x, top, R - x, bottom - top, sizes, { ...o, dry: true, strict: true }).full;
    numeral(c, d.psalm.psalm, M, top + num.big * 0.83, 170 * k, 36 * k, 430 * k);
    return verseBlock(c, d, x, top, R - x, bottom - top, sizes, o);
  }
  /** 經文比較長時，把插畫縮小（最多縮到 minS），讓下方的經文和標題完整放下。gap 是插畫底到經文區頂端的距離。 */
  function fitArt(c, d, iy, s0, minS, gap, bottom, k) {
    for (let s = s0; s >= minS; s -= 20) if (psalmRow(c, d, iy + s + gap, bottom, k, true)) return s;
    return minS;
  }

  /** 八個面向的位置條。實心點是使用者，圓圈是這篇詩。rowH 是每列高度。 */
  function dimRows(c, d, y, rowH, k) {
    const names = T().dimNames, ends = T().dimEnds;
    const nameW = 176 * k, endW = 90 * k, gap = 16, rr = 15 * k;
    const x0 = M + nameW + gap + endW + gap + rr, x1 = R - endW - gap - rr;
    DIMS.forEach((dim, i) => {
      const cy = y + rowH * i + rowH / 2;
      c.textBaseline = 'middle';
      c.fillStyle = INK; serif(c, 700, 26 * k); c.textAlign = 'left'; c.fillText(names[dim], M, cy);
      c.fillStyle = SOFT; sans(c, 500, 21 * k);
      c.textAlign = 'right'; c.fillText(ends[dim][0], x0 - rr - gap, cy);
      c.textAlign = 'left'; c.fillText(ends[dim][1], x1 + rr + gap, cy);
      c.fillStyle = TRACK; c.fillRect(x0 - rr, cy - 1, x1 - x0 + rr * 2, 2); c.fillRect((x0 + x1) / 2 - 1, cy - 7 * k, 2, 14 * k);
      const px = (v) => x0 + (x1 - x0) * Math.max(0, Math.min(1, (v + 2) / 4));
      c.beginPath(); c.arc(px(d.psalm[dim]), cy, rr - 2.5 * k, 0, Math.PI * 2); c.fillStyle = PAPER; c.fill(); c.lineWidth = 5 * k; c.strokeStyle = ORANGE; c.stroke();
      if (d.scores[dim] !== undefined) { c.beginPath(); c.arc(px(d.scores[dim]), cy, 10 * k, 0, Math.PI * 2); c.fillStyle = INK; c.fill(); }
      if (i < DIMS.length - 1) { c.fillStyle = LINE; c.fillRect(M, y + rowH * (i + 1) - 1, R - M, 1); }
    });
    c.textBaseline = 'alphabetic';
  }

  /** 數據區的標題列：左邊標題，右邊圖例。yb 是基線。 */
  function dataHead(c, d, yb, k) {
    c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = INK;
    serif(c, 900, 28 * k); spacing(c, 28 * k * 0.06); c.fillText('八個面向，我和這篇詩的位置', M, yb); spacing(c, 0);
    sans(c, 500, 22 * k); c.fillStyle = SOFT; c.textAlign = 'right';
    const t2 = `詩篇 ${d.psalm.psalm}`, w2 = c.measureText(t2).width, w1 = c.measureText('我').width;
    const cy = yb - 9 * k;
    let x = R; c.fillText(t2, x, yb); x -= w2 + 8 * k + 12 * k;
    c.beginPath(); c.arc(x, cy, 9.5 * k, 0, Math.PI * 2); c.lineWidth = 5 * k; c.strokeStyle = ORANGE; c.stroke();
    x -= 12 * k + 24 * k; c.fillStyle = SOFT; c.fillText('我', x, yb); x -= w1 + 8 * k + 10 * k;
    c.beginPath(); c.arc(x, cy, 10 * k, 0, Math.PI * 2); c.fillStyle = INK; c.fill();
  }

  /** 數據版上半部：插畫（左）、篇號與經文（中）、直排光景名稱（右）。 */
  async function dataTop(c, d, name, y, imgS, nameS, k) {
    await art(c, d, M, y, imgS);
    stageName(c, name, R, y, nameS, imgS);
    const x = M + imgS + 26, maxW = R - nameS - 26 - x;
    const num = numeral(c, d.psalm.psalm, x, 0, 112 * k, 28 * k, maxW, true);
    const o = { ref: 20 * k, title: 21 * k, maxLen: 9 };
    const sizes = [29, 26, 23, 21].map((s) => s * k);
    const vh = verseBlock(c, d, x, 0, maxW, imgS - num.big - 14, sizes, { ...o, dry: true }).h;
    const top = y + Math.max(0, (imgS - (num.big + 14 + vh)) / 2);
    numeral(c, d.psalm.psalm, x, top + num.big * 0.83, 112 * k, 28 * k, maxW);
    verseBlock(c, d, x, top + num.big + 14, maxW, imgS - num.big - 14, sizes, o);
  }

  /* ---------- 四種版面 ---------- */

  async function postScene(c, d, name) {
    header(c, 82, 1);
    const top = 140, s = fitArt(c, d, top, 736, 620, 30 + 33, 1244, 1);
    await art(c, d, M, top, s);
    const nh = stageName(c, name, R, top, 150, 330);
    // 直排的光景說明，接在光景名稱下面
    c.fillStyle = SOFT; serif(c, 500, 28);
    const chipS = root.PSALM_SKY && root.PSALM_SKY[d.stage] ? 64 : 0;
    if (chipS) skyChip(c, d.stage, R - chipS, top + s - chipS, chipS);
    const colW = 28 * 1.8, y0 = top + nh + 44, maxChars = Math.max(6, Math.floor((top + s - y0 - (chipS ? chipS + 20 : 0)) / (28 * 1.1)));
    vColumns(d.stageLine, maxChars).slice(0, 3).forEach((col, i) => vText(c, col, R - colW / 2 - i * colW, y0, 28, 0.1));
    const rule = top + s + 30;
    c.fillStyle = INK; c.fillRect(M, rule, R - M, 3);
    psalmRow(c, d, rule + 33, 1244, 1);
    footer(c, 1288, 22);
  }

  /* 9:16 限時動態：上方約 250px 會被頭像與名稱蓋住、下方約 240px 會被回覆列蓋住（web-0.35）。
     光景、插畫、篇號、經文都排在安全區內；不怕被蓋的放在上下兩條：
     品牌列放在上方那條的下緣（頭像那一列的下面），頁尾一句話與網址放在最下面。 */
  const SAFE_TOP = 206, SAFE_FOOT = 1806, MAIN_TOP = 262, MAIN_BOTTOM = 1666;
  async function storyScene(c, d, name) {
    header(c, SAFE_TOP, 34 / 30);
    const top = MAIN_TOP, rowH = 380;
    stageName(c, name, R, top, 188, 380);
    // 左欄由下往上排：心境標籤、光景說明、短線
    const maxW = R - 188 - 40 - M;
    let y = top + rowH;
    const tags = d.tags.slice(0, 3);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    sans(c, 500, 28); c.fillStyle = SOFT;
    for (let i = tags.length - 1; i >= 0; i--) { c.fillText(tags[i], M, y - 10); y -= 48; }
    if (tags.length) y -= 18;
    serif(c, 700, 44); c.fillStyle = INK;
    const lines = PsalmText.stageLines(d.stageLine).flatMap((l) => wrap(c, l, maxW)).slice(0, 3);
    for (let i = lines.length - 1; i >= 0; i--) { c.fillText(lines[i], M, y - 20); y -= 76; }
    c.fillRect(M, y - 26, 64, 5);
    const iy = top + rowH + 18, k = 190 / 170, bottom = MAIN_BOTTOM;
    const s = fitArt(c, d, iy, 780, 540, 22 + 32, bottom, k);
    await art(c, d, (W - s) / 2, iy, s);
    skyChip(c, d.stage, M, iy + 8, 80); // 天空圓章放在插畫左上角的空白處
    const rule = iy + s + 22;
    c.fillStyle = INK; c.fillRect(M, rule, R - M, 3);
    psalmRow(c, d, rule + 32, bottom, k);
    footer(c, SAFE_FOOT, 24);
  }

  async function postData(c, d, name) {
    header(c, 82, 1);
    await dataTop(c, d, name, 134, 420, 128, 1);
    const rule = 580;
    c.fillStyle = INK; c.fillRect(M, rule, R - M, 3);
    dataHead(c, d, rule + 55, 1);
    dimRows(c, d, rule + 81, 62, 1);
    footer(c, 1288, 22);
  }

  async function storyData(c, d, name) {
    header(c, SAFE_TOP, 34 / 30);
    await dataTop(c, d, name, MAIN_TOP, 420, 146, 1.1);
    const rule = MAIN_TOP + 420 + 24;
    c.fillStyle = INK; c.fillRect(M, rule, R - M, 3);
    dataHead(c, d, rule + 64, 1.14);
    dimRows(c, d, rule + 96, 80, 1.14);
    // 結尾：光景說明與心境標籤
    const y = rule + 96 + 80 * 8 + 34;
    c.fillStyle = INK; c.fillRect(M, y, R - M, 3);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    serif(c, 700, 36); c.fillStyle = INK;
    let yy = y + 64;
    for (const l of wrap(c, d.stageLine, R - M).slice(0, 2)) { c.fillText(l, W / 2, yy); yy += 54; }
    if (d.tags.length) { sans(c, 500, 26); c.fillStyle = SOFT; c.fillText(d.tags.slice(0, 3).join('・'), W / 2, yy - 4); }
    footer(c, SAFE_FOOT, 24);
  }

  /* ---------- 結果分享圖（web-0.52 簡化版）：插畫、第幾篇、2–3 節大字經文，光景小小放在右上 ---------- */
  function exLines(d) {
    const ex = d.verse && d.verse.ex;
    if (ex && ex.verses && ex.verses.length) return { paras: ex.verses.map((v) => v.lines.join('')), ref: ex.ref, vs: ex.verses.map((v) => v.v) };
    return d.verse ? { paras: [d.verse.text], ref: d.verse.ref } : { paras: [], ref: '' };
  }
  async function simpleCard(c, d, name, H) {
    const story = H > 1500, k = story ? 34 / 30 : 1;
    const cy = story ? SAFE_TOP : 82;
    // 頁首：品牌圈＋教會小本本（左）；小小的天空圓章＋光景名稱（右）
    { const r = 9 * k; let x = M + r;
      for (const col of DOTS) { c.fillStyle = col; c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.fill(); x += r * 2 + 8 * k; }
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = INK;
      serif(c, 900, 30 * k); spacing(c, 30 * k * 0.08); c.fillText(T().brand, x + 10 * k - r, cy + 1); spacing(c, 0);
      sans(c, 700, 24 * k); spacing(c, 24 * k * 0.12); c.fillStyle = SOFT; c.textAlign = 'right';
      const nw = c.measureText(name).width; c.fillText(name, R + 24 * k * 0.12, cy + 1); spacing(c, 0);
      const cs = 34 * k; skyChip(c, d.stage, R - nw - 12 * k - cs, cy - cs / 2, cs);
      c.textBaseline = 'alphabetic'; }
    const ex = exLines(d);
    let paras = ex.paras, ref = ex.ref, vnums = (ex.vs || []).map((v) => v.split('-')[0]);
    const hang = vnums.length === paras.length;
    const top = story ? MAIN_TOP - 10 : cy + 36, bottom = story ? MAIN_BOTTOM + 40 : 1226;
    const maxW = R - M - 40;
    const numBig = story ? 116 : 92, numSmall = story ? 36 : 29, titleS = story ? 28 : 23, refS = story ? 27 : 23;
    const numH = numBig * 0.86, titleH = titleS * 1.8, gapV = story ? 38 : 24;
    // 篇號壓在插畫下緣淡出的地方，插畫可以大一點
    const lap = numH * 0.8;
    const layout = (list, sz) => {
      vfont(c, sz); spacing(c, vspace(sz));
      const blocks = list.map((t) => verseWrap(c, t, maxW - (hang ? sz * 0.8 : 0), 16));
      spacing(c, 0);
      const lh = sz * 1.72, pg = sz * 0.6, n = blocks.reduce((x, y) => x + y.length, 0);
      return { sz, blocks, lh, pg, h: n * lh + pg * (blocks.length - 1) };
    };
    const textH = (L) => numH - lap + titleH + gapV + L.h + refS * 2.5;
    const artMax = story ? 760 : 510, artMin = story ? 560 : 370;
    const artFor = (L) => Math.min(artMax, bottom - top - textH(L));
    const sizes = story ? [60, 56, 52, 50, 48, 46, 44, 42] : [50, 48, 46, 44, 42, 40, 38, 36];
    const good = story ? 50 : 42;
    const tryList = (list) => { for (const sz of sizes) { const L = layout(list, sz); if (artFor(L) >= artMin) return L; } return null; };
    let pick = tryList(paras);
    if ((!pick || pick.sz < good) && paras.length > 2 && ex.vs) {
      const two = tryList(paras.slice(0, 2));
      if (two && (!pick || two.sz > pick.sz)) {
        pick = two; paras = paras.slice(0, 2); vnums = vnums.slice(0, 2);
        ref = `詩篇 ${d.psalm.psalm}:${ex.vs[0].split('-')[0]}-${ex.vs[1].split('-').pop()}`;
        const lb = pick.blocks[pick.blocks.length - 1]; lb[lb.length - 1] = lb[lb.length - 1].replace(/[，；：、]$/, '……');
      }
    }
    if (!pick) pick = layout(paras, sizes[sizes.length - 1]);
    const aS = Math.max(story ? 460 : 310, artFor(pick));
    // 篇號、標題、經文、出處共用同一條左邊線：經文欄整欄置中後的左緣
    vfont(c, pick.sz); spacing(c, vspace(pick.sz));
    const lw = Math.max(...pick.blocks.flat().map((l) => c.measureText(l).width));
    spacing(c, 0);
    const room = hang ? pick.sz * 0.8 : 0, x0 = Math.round((W - lw + room) / 2);
    let y = top + Math.max(0, (bottom - top - aS - textH(pick)) / 2);
    await art(c, d, (W - aS) / 2, y, aS);
    y += aS - lap;
    // 篇號後面一圈淡淡的紙色，讓字從插畫上浮出來
    const nm = numeral(c, d.psalm.psalm, 0, 0, numBig, numSmall, R - M, true);
    { const rx = nm.w * 0.66, ry = numH * 0.95, gx = x0 + nm.w / 2, gy = y + numH * 0.55;
      c.save(); c.translate(gx, gy); c.scale(1, ry / rx);
      const g = c.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx);
      g.addColorStop(0, 'rgba(255,247,232,.92)'); g.addColorStop(1, 'rgba(255,247,232,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore(); }
    numeral(c, d.psalm.psalm, x0, y + numH, numBig, numSmall, R - M);
    y += numH;
    c.textAlign = 'left'; c.fillStyle = SOFT; serif(c, 500, titleS);
    c.fillText(wrap(c, d.psalm.title, R - x0)[0], x0, y + titleH * 0.76);
    y += titleH + gapV;
    pick.blocks.forEach((b, i) => {
      if (hang) { c.textAlign = 'right'; c.fillStyle = ORANGE; spacing(c, 0); sans(c, 700, Math.round(pick.sz * 0.36)); c.fillText(vnums[i], x0 - pick.sz * 0.3, y + pick.lh * 0.74 - pick.sz * 0.42); }
      c.textAlign = 'left'; c.fillStyle = INK; vfont(c, pick.sz); spacing(c, vspace(pick.sz));
      for (const l of b) { c.fillText(l, x0, y + pick.lh * 0.74); y += pick.lh; }
      if (i < pick.blocks.length - 1) y += pick.pg;
    });
    spacing(c, 0);
    y += refS * 0.8;
    c.fillStyle = ORANGE; c.fillRect(x0, y, 52 * k, 4 * k);
    c.textAlign = 'left'; sans(c, 700, refS); spacing(c, refS * 0.1); c.fillStyle = INK;
    c.fillText(`${ref}（和合本）`, x0, y + refS * 1.6); spacing(c, 0);
    footer(c, story ? SAFE_FOOT : 1288, story ? 24 : 22);
  }

  /* ---------- 經文分享圖（讀全文頁「今天想記住的一節」） ---------- */
  async function verseCard(c, d, H) {
    const story = H > 1500, k = story ? 34 / 30 : 1;
    // 頁首：品牌圈＋教會小本本（左）、今天想記住的經文（右）
    const cy = story ? SAFE_TOP : 82;
    { const r = 9 * k; let x = M + r;
      for (const col of DOTS) { c.fillStyle = col; c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.fill(); x += r * 2 + 8 * k; }
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = INK;
      serif(c, 900, 30 * k); spacing(c, 30 * k * 0.08); c.fillText(T().brand, x + 10 * k - r, cy + 1);
      sans(c, 700, 24 * k); spacing(c, 24 * k * 0.22); c.fillStyle = SOFT; c.textAlign = 'right';
      c.fillText(T().verseShareTitle || '今天想記住的經文', R + 24 * k * 0.22, cy + 1);
      spacing(c, 0); c.textBaseline = 'alphabetic'; }
    const footY = story ? SAFE_FOOT : 1288;
    // 插畫（有正式插畫才放）
    let top = story ? MAIN_TOP + 10 : cy + 64;
    if (d.img) {
      const s = story ? 660 : 400;
      await art(c, { ...d, stage: '' }, (W - s) / 2, top, s);
      top += s + (story ? 30 : 16);
    } else top += story ? 40 : 10;
    // 經文：置中，從大字開始試，放得下為止
    const bottom = story ? MAIN_BOTTOM - 110 : footY - 170, maxW = R - M - 40;
    let lines = [], size = 64, lh = 0;
    for (const sz of (story ? [68, 62, 56, 50, 46, 42, 38] : [60, 54, 48, 44, 40, 36, 32])) {
      serif(c, 700, sz);
      const ls = verseWrap(c, d.verse.text.replace(/[，；：、]$/, '……'), maxW, 14);
      if (ls.length * sz * 1.62 <= bottom - top || sz <= 32) { lines = ls; size = sz; lh = sz * 1.62; break; }
    }
    const refH = (story ? 34 : 22) + size * 0.9 - lh + lh + 60 * k; // 經文下方的短線與出處
    const blockH = lines.length * lh + refH;
    let y = top + Math.max(0, (bottom + (story ? 120 : 80) - top - blockH) / 2) + size;
    c.textAlign = 'center'; c.fillStyle = INK; serif(c, 700, size); spacing(c, size * 0.04);
    for (const l of lines) { c.fillText(l, W / 2, y); y += lh; }
    spacing(c, 0);
    // 出處
    y += (story ? 34 : 22) - lh + size * 0.9;
    c.fillStyle = ORANGE; c.fillRect(W / 2 - 28 * k, y, 56 * k, 4 * k);
    sans(c, 700, 30 * k); spacing(c, 30 * k * 0.12); c.fillStyle = INK;
    c.fillText(d.verse.ref, W / 2 + 30 * k * 0.06, y + 56 * k); spacing(c, 0);
    // 頁尾：經文版本（左）、網址（右）
    const fs = story ? 24 : 22;
    c.textBaseline = 'alphabetic'; c.fillStyle = SOFT;
    sans(c, 500, fs); c.textAlign = 'left'; c.fillText('經文：《和合本》1919 年版', M, footY);
    c.textAlign = 'right'; c.fillText(T().shareUrl || '', R, footY);
  }

  async function draw(d) {
    const my = ++drawing;
    const [, H] = SIZES[opts.ratio];
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const c = off.getContext('2d');
    if (d.kind === 'verse') {
      await fontsReady(T().brand + (T().verseShareTitle || '今天想記住的經文') + d.verse.text + d.verse.ref + '「經文：《和合本》1919 年版' + (T().shareUrl || '') + '0123456789:-');
      paper(c, H);
      await verseCard(c, d, H);
      return finish(off, my, H);
    }
    const name = d.stage.replace(/^\d\s*/, '');
    const allText = T().brand + T().shareTitle + name + d.stageLine + d.psalm.title + '詩篇第篇八個面向，我和這篇詩的位置' + (d.verse ? d.verse.text + d.verse.ref : '') + d.tags.join('') + (T().shareFooterLeft || '') + (T().shareUrl || '') + Object.values(T().dimNames).join('') + Object.values(T().dimEnds).flat().join('') + '0123456789:-・…';
    await fontsReady(allText);
    const ex = exLines(d);
    await fontsReady(ex.paras.join('') + ex.ref + '（和合本）');
    paper(c, H);
    await simpleCard(c, d, name, H);
    return finish(off, my, H);
  }

  async function finish(off, my, H) {
    if (my !== drawing) return; // 使用者已切換樣式
    const cv = $('share-canvas'); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(off, 0, 0);
    lastBlob = await new Promise((r) => off.toBlob(r, 'image/png'));
    if (my !== drawing) return;
    // 預覽用真正的 <img>，手機上長按就能「儲存影像」或分享。
    // 用 data URL 而不是 blob URL：LINE、IG、FB 等 App 內建瀏覽器對 blob 圖片長按常常沒反應。
    const img = $('share-img');
    img.src = off.toDataURL('image/png');
    img.width = W; img.height = H;
    img.hidden = false; $('share-loading').hidden = true; $('share-preview').setAttribute('aria-busy', 'false');
    $('share-native').hidden = !(lastBlob && navigator.canShare && navigator.canShare({ files: [new File([lastBlob], 'a.png', { type: 'image/png' })] }));
  }

  function loading() { $('share-img').hidden = true; $('share-loading').hidden = false; $('share-preview').setAttribute('aria-busy', 'true'); lastBlob = null; }
  const touch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  function tip() {
    $('share-tip').querySelector('span').innerHTML = touch()
      ? '長按圖片，就能<b>儲存到相簿</b>或傳給朋友'
      : '圖片上按右鍵可以另存，或按下面的<b>下載圖片</b>';
  }
  function open(d) {
    data = d; lastFocus = document.activeElement;
    const verse = d.kind === 'verse';
    $('share-title').textContent = verse ? '經文分享圖' : '製作分享圖';
    const styleSeg = document.querySelector('#share-sheet [data-style]').parentElement;
    styleSeg.hidden = true; // web-0.52：結果分享圖只剩一種簡單版
    $('share-link').hidden = verse || !d.link;
    $('share-note').textContent = verse ? '圖上只會有這一節經文和出處。'
      : '分享圖只有插畫、詩篇和經文，不會出現你的作答內容。';
    $('share-sheet').hidden = false; tip(); loading(); $('share-close').focus(); draw(d);
    if (root.track) root.track('share_open', { kind: verse ? 'verse' : 'result' });
  }
  function close() { $('share-sheet').hidden = true; if (lastFocus) lastFocus.focus(); }
  function setRadio(group, key, val) { group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', b.dataset[key] === val)); }
  document.querySelectorAll('#share-sheet [data-style]').forEach((b) => (b.onclick = () => {
    opts.style = b.dataset.style; setRadio(b.parentElement, 'style', opts.style);
    $('share-note').textContent = opts.style === 'data' ? '數據版會顯示你和這篇詩在八個面向的大致位置，但不會出現題目或你的選項。' : '分享圖只包含詩篇與光景，不會出現你的作答內容。';
    loading(); draw(data);
  }));
  document.querySelectorAll('#share-sheet [data-ratio]').forEach((b) => (b.onclick = () => { opts.ratio = b.dataset.ratio; setRadio(b.parentElement, 'ratio', opts.ratio); loading(); draw(data); }));
  $('share-close').onclick = close;
  $('share-sheet').addEventListener('click', (e) => { if (e.target.id === 'share-sheet') close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('share-sheet').hidden) close(); });
  const fname = () => data.kind === 'verse'
    ? `今天想記住的經文-${data.verse.ref.replace(/[ :]/g, (m) => (m === ':' ? '-' : ''))}-${opts.ratio === 'story' ? '9x16' : '4x5'}.png`
    : `詩篇${data.psalm.psalm}-${opts.ratio === 'story' ? '9x16' : '4x5'}.png`;
  $('share-save').onclick = () => {
    if (!lastBlob) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(lastBlob); a.download = fname();
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    imgEvent('download');
  };
  const imgEvent = (method) => root.track && root.track('share_image', { method, kind: data.kind === 'verse' ? 'verse' : 'result', ratio: opts.ratio, style: data.kind === 'verse' ? 'verse' : 'simple' });
  $('share-native').onclick = async () => {
    const msg = data.kind === 'verse' ? {} : { text: `我現在的光景適合讀詩篇 ${data.psalm.psalm} 篇，你也來測測看：${data.link || ''}` };
    try { await navigator.share({ files: [new File([lastBlob], fname(), { type: 'image/png' })], title: T().shareTitle, ...msg }); imgEvent('native'); } catch (e) { /* 使用者取消 */ }
  };
  // 複製這一篇的分享連結（LINE、FB 會顯示這一篇的預覽）
  $('share-link').onclick = async () => {
    const url = data && data.link; if (!url) return;
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {
      try { const ta = document.createElement('textarea'); ta.value = url; ta.style.cssText = 'position:fixed;top:-1000px'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) { /* 無法複製 */ }
    }
    if (ok && root.track) root.track('share_link', { method: 'copy', page: 'share_sheet' });
    const b = $('share-link'); const old = b.textContent;
    b.textContent = ok ? '連結已複製' : '請長按網址列複製'; setTimeout(() => (b.textContent = old), 2000);
  };

  root.Share = { open };
})(window);
