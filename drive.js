/* Анимированная мнемосхема: пружинный привод ВВ + привод трёхпозиционного разъединителя.
   render(state) -> строка SVG (viewBox 0 0 450 850).
   Верхний отсек  (y 0..520)  – привод выключателя.
   Нижний отсек   (y 520..850) – привод трёхпозиционного разъединителя.
   Работает и в браузере (window.Drive), и в Node (module.exports). */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180;
  const f = n => (Math.round(n * 100) / 100);
  const pt = (c, r, a) => [c[0] + r * Math.cos(a * D2R), c[1] + r * Math.sin(a * D2R)];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const easeIn = x => x * x * x;

  // ---------- геометрия привода выключателя ----------
  const C = [255, 215];            // вал храпового колеса (вал взвода)
  const A = [330, 488];            // неподвижная опора пружины включения
  const TEETH = 40, PITCH = 360 / TEETH, STEPS = 21;
  const TH0 = Math.atan2(A[1] - C[1], A[0] - C[0]) / D2R; // пружина разряжена (≈74.6°)
  const TH1 = TH0 + STEPS * PITCH;                          // пружина взведена (за мёртвой точкой)
  const PAWL_BASE = 310 - PITCH;   // угол рычага взводящей собачки в покое
  const E = [312, 112];            // эксцентрик на выходном валу редуктора
  const M = [350, 335];            // главный (выходной) вал выключателя
  const G_OFF = 220, G_ON = 194;   // угол рычага с роликом на главном валу
  const LAT_C = [198, 236];        // ось защёлки включения
  const LAT_O = [400, 300];        // ось защёлки отключения

  // ---------- примитивы ----------
  function bolt(x, y, r = 4.2, kind = 'hex') {
    let s = `<circle cx="${f(x + .5)}" cy="${f(y + .8)}" r="${f(r + 1.3)}" fill="#000" opacity=".35"/>` +
      `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 1.2)}" fill="url(#gWasher)" stroke="#55595e" stroke-width=".4"/>`;
    if (kind === 'hex') {
      let p = [];
      for (let i = 0; i < 6; i++) p.push(pt([x, y], r, i * 60 + 30));
      s += `<polygon points="${p.map(q => q.map(f).join(',')).join(' ')}" fill="url(#gChromeD)" stroke="#3d4145" stroke-width=".5"/>`;
      // грани
      s += `<polygon points="${f(x)},${f(y)} ${p[3].map(f).join(',')} ${p[4].map(f).join(',')}" fill="#fff" opacity=".55"/>`;
      s += `<polygon points="${f(x)},${f(y)} ${p[0].map(f).join(',')} ${p[1].map(f).join(',')}" fill="#000" opacity=".35"/>`;
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .52)}" fill="url(#gChromeR)" stroke="#5a5f64" stroke-width=".4"/>`;
    } else {
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#gChromeR)" stroke="#55595d" stroke-width=".5"/>`;
      s += `<path d="M${f(x - r * .55)} ${f(y)}h${f(r * 1.1)}M${f(x)} ${f(y - r * .55)}v${f(r * 1.1)}" stroke="#3a3e42" stroke-width="1.1"/>`;
    }
    return s;
  }

  // металлический рычаг / тяга (полилиния): тень, тёмная кромка, тело, блик
  function rod(pts, w, o = {}) {
    const d = 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
    const body = o.body || '#7b838a', edge = o.edge || '#1c1f22', hi = o.hi || '#f2f5f7';
    return `<path d="${d}" stroke="#000" stroke-opacity=".35" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(1.6 2.2)"/>` +
      `<path d="${d}" stroke="${edge}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
      `<path d="${d}" stroke="${body}" stroke-width="${f(w * .74)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
      `<path d="${d}" stroke="#b9c0c6" stroke-width="${f(w * .42)}" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(-.4 -.6)"/>` +
      `<path d="${d}" stroke="${hi}" stroke-width="${f(Math.max(.8, w * .13))}" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(-.9 -1.3)" opacity=".95"/>`;
  }
  // ось / палец: хромированный торец
  function pin(x, y, r) {
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#gChromeR)" stroke="#2a2d30" stroke-width=".7"/>` +
      `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .45)}" fill="url(#gChromeD)"/>` +
      `<path d="M${f(x - r * .7)} ${f(y - r * .35)}A${f(r * .8)} ${f(r * .8)} 0 0 1 ${f(x + r * .1)} ${f(y - r * .78)}" stroke="#fff" stroke-width="${f(Math.max(.6, r * .22))}" fill="none" stroke-linecap="round" opacity=".9"/>`;
  }
  // шлифовка + блик поверх пластины
  function brushed(d, op = .55) {
    return `<path d="${d}" fill="#000" filter="url(#brush)" opacity="${op}"/>` +
      `<path d="${d}" fill="url(#gSheen)" opacity="${CUR_THEME === 'dark' ? .2 : .55}"/>`;
  }

  function coil(p1, p2, o = {}) {
    const turns = o.turns || 14, w = o.w || 20, hook = o.hook || 12;
    const col = o.color || '#1d1f21', back = o.back || '#08090a', sw = o.sw || 4.2;
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx) / D2R;
    const cL = L - 2 * hook, n = turns * 2, pitch = cL / n;
    let front = '', backs = '';
    for (let i = 0; i < n; i++) {
      const x1 = hook + pitch * i, x2 = x1 + pitch;
      const y1 = (i % 2 ? -1 : 1) * w / 2, y2 = -y1;
      if (i % 2 === 0) front += `M${f(x1)} ${f(y1)}Q${f((x1 + x2) / 2 + pitch * .22)} 0 ${f(x2)} ${f(y2)}`;
      else backs += `M${f(x1)} ${f(y1)}Q${f((x1 + x2) / 2 - pitch * .08)} 0 ${f(x2)} ${f(y2)}`;
    }
    const ends = `M0 0H${f(hook + 2)}M${f(L - hook - 2)} 0H${f(L)}`;
    return `<g transform="translate(${f(p1[0])} ${f(p1[1])}) rotate(${f(ang)})">` +
      `<path d="${backs}" stroke="${back}" stroke-width="${f(sw * .9)}" stroke-linecap="round" fill="none"/>` +
      `<path d="${backs}" stroke="#3b4045" stroke-width="${f(sw * .25)}" stroke-linecap="round" fill="none" opacity=".8"/>` +
      `<path d="${ends}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>` +
      `<path d="${ends}" stroke="#9aa1a7" stroke-width="${f(sw * .25)}" stroke-linecap="round" transform="translate(0 -${f(sw * .25)})"/>` +
      `<circle cx="0" cy="0" r="${f(sw * 1.3)}" fill="none" stroke="${col}" stroke-width="${f(sw * .7)}"/>` +
      `<circle cx="${f(L)}" cy="0" r="${f(sw * 1.3)}" fill="none" stroke="${col}" stroke-width="${f(sw * .7)}"/>` +
      `<path d="${front}" stroke="${col}" stroke-width="${f(sw * 1.08)}" stroke-linecap="round" fill="none"/>` +
      `<path d="${front}" stroke="#4d545a" stroke-width="${f(sw * .62)}" stroke-linecap="round" fill="none" transform="translate(-.3 -.4)"/>` +
      `<path d="${front}" stroke="#d9dfe3" stroke-width="${f(sw * .3)}" stroke-linecap="round" fill="none" pathLength="${n / 2}" stroke-dasharray=".42 .58" stroke-dashoffset="-.22" transform="translate(-.5 -.7)"/>` +
      `<path d="${front}" stroke="#ffffff" stroke-width="${f(sw * .14)}" stroke-linecap="round" fill="none" pathLength="${n / 2}" stroke-dasharray=".16 .84" stroke-dashoffset="-.34" transform="translate(-.6 -.9)"/>` +
      `</g>`;
  }

  // массивная пружина: толстая проволока, плотная навивка, зацепы-петли на концах
  function heavySpring(p1, p2, o) {
    const Rr = o.R, d = o.d, N = o.turns;
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx) / D2R;
    const h = o.noEyes ? d * .6 : Rr, cL = L - 2 * h, pitch = cL / N, sl = Math.min(pitch, d) * .28;
    let front = '', back = '';
    for (let i = 0; i < N; i++) {
      const x = h + pitch * (i + .5);
      front += `M${f(x - sl)} ${f(-Rr)}Q${f(x + pitch * .12)} 0 ${f(x + sl)} ${f(Rr)}`;
      back += `M${f(x + sl)} ${f(Rr)}L${f(x + pitch - sl)} ${f(-Rr)}`;
    }
    const eyes = `M${f(h + pitch * .5 - sl)} ${f(-Rr)}A${f(Rr)} ${f(Rr)} 0 1 0 ${f(h + pitch * .5 - sl)} ${f(Rr) - .01}` +
      `M${f(L - h - pitch * .5 + sl)} ${f(Rr)}A${f(Rr)} ${f(Rr)} 0 1 0 ${f(L - h - pitch * .5 + sl)} ${f(-Rr) + .01}`;
    const lay = (dd, extra = '') => [
      `<path d="${dd}" stroke="#020303" stroke-width="${f(d * 1.08)}" stroke-linecap="round" fill="none" ${extra}/>`,
      `<path d="${dd}" stroke="#16191b" stroke-width="${f(d * .86)}" stroke-linecap="round" fill="none" ${extra}/>`,
      `<path d="${dd}" stroke="#30353a" stroke-width="${f(d * .56)}" stroke-linecap="round" fill="none" ${extra} transform="translate(-${f(d * .08)} -${f(d * .08)})"/>`
    ].join('');
    return `<g transform="translate(${f(p1[0])} ${f(p1[1])}) rotate(${f(ang)})">` +
      `<rect x="${f(h)}" y="${f(-Rr * .82)}" width="${f(cL)}" height="${f(Rr * 1.64)}" fill="#000" opacity=".55"/>` +
      `<path d="${back}" stroke="#050607" stroke-width="${f(d * .95)}" stroke-linecap="round" fill="none"/>` +
      `<path d="${back}" stroke="#1d2124" stroke-width="${f(d * .4)}" stroke-linecap="round" fill="none"/>` +
      (o.noEyes ? '' : lay(eyes) +
      `<path d="${eyes}" stroke="#8d969d" stroke-width="${f(d * .16)}" fill="none" pathLength="2" stroke-dasharray=".35 .65" stroke-dashoffset="-.3" stroke-linecap="round"/>`) +
      lay(front) +
      `<path d="${front}" stroke="#5b646b" stroke-width="${f(d * .36)}" stroke-linecap="round" fill="none" pathLength="${N}" stroke-dasharray=".5 .5" stroke-dashoffset="-.22"/>` +
      `<path d="${front}" stroke="#aeb7bd" stroke-width="${f(d * .2)}" stroke-linecap="round" fill="none" pathLength="${N}" stroke-dasharray=".24 .76" stroke-dashoffset="-.36"/>` +
      `<path d="${front}" stroke="#ffffff" stroke-width="${f(d * .09)}" stroke-linecap="round" fill="none" pathLength="${N}" stroke-dasharray=".08 .92" stroke-dashoffset="-.43" opacity=".9"/>` +
      `</g>`;
  }

  function gear(cx, cy, r, n, depth, rot, fill, stroke) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = i * 360 / n, h = 360 / n;
      const pts = [[r - depth, a], [r - depth, a + h * .15], [r, a + h * .3], [r, a + h * .55], [r - depth, a + h * .7]];
      pts.forEach((q, j) => { const p = pt([0, 0], q[0], q[1]); d += (i === 0 && j === 0 ? 'M' : 'L') + f(p[0]) + ' ' + f(p[1]); });
    }
    d += 'Z';
    return `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(rot)})"><path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width=".8"/></g>`;
  }

  // храповое колесо: зубья пилообразные, сектор без зубьев (холостой ход после взвода)
  function ratchetPath(rOut, rIn) {
    const gapFrom = 310 - TH1 - PITCH * 1.6, gapTo = 310 - TH1 + PITCH * .6; // локальные углы
    const norm = a => ((a % 360) + 360) % 360;
    let d = '';
    for (let i = 0; i < TEETH; i++) {
      const a = i * PITCH, mid = norm(a + PITCH / 2);
      const inGap = (() => { const g0 = norm(gapFrom), g1 = norm(gapTo); return g0 < g1 ? (mid > g0 && mid < g1) : (mid > g0 || mid < g1); })();
      let pts;
      if (inGap) pts = [[rIn, a], [rIn, a + PITCH * .5], [rIn, a + PITCH]];
      else pts = [[rIn, a], [rIn + 1.5, a + PITCH * .55], [rOut, a + PITCH * .92], [rIn, a + PITCH]];
      pts.forEach((q, j) => { const p = pt([0, 0], q[0], q[1]); d += (i === 0 && j === 0 ? 'M' : 'L') + f(p[0]) + ' ' + f(p[1]); });
    }
    return d + 'Z';
  }
  const RATCHET_D = ratchetPath(56, 51.5);
  const SPR_TURNS = Math.floor((Math.hypot(A[0] - C[0], A[1] - C[1]) - 36 - 42) / 9.6);

  function label(x, y, text, ax, ay, show) {
    if (!show) return '';
    const w = text.length * 4.25 + 8;
    let s = '';
    if (ax !== undefined) s += `<path d="M${f(x)} ${f(y)}L${f(ax)} ${f(ay)}" stroke="#ffd54a" stroke-width=".8"/><circle cx="${f(ax)}" cy="${f(ay)}" r="1.6" fill="#ffd54a"/>`;
    s += `<rect x="${f(x - w / 2)}" y="${f(y - 6)}" width="${f(w)}" height="11" rx="2" fill="#111" fill-opacity=".78" stroke="#ffd54a" stroke-width=".6"/>` +
      `<text x="${f(x)}" y="${f(y + 2.3)}" font-size="7" fill="#ffe27a" text-anchor="middle">${text}</text>`;
    return s;
  }

  const DEFS = T => `<defs>
  <linearGradient id="gFrame" x1="0" y1="0" x2="1" y2=".15"><stop offset="0" stop-color="#8e959b"/><stop offset=".12" stop-color="#e9edf0"/><stop offset=".3" stop-color="#a8afb5"/><stop offset=".55" stop-color="#d9dde1"/><stop offset=".78" stop-color="#90979d"/><stop offset=".9" stop-color="#d0d5d9"/><stop offset="1" stop-color="#7d848a"/></linearGradient>
  <linearGradient id="gCab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1e21"/><stop offset=".5" stop-color="#2f3337"/><stop offset="1" stop-color="#25282b"/></linearGradient>
${T === 'dark' ? `  <linearGradient id="gPlate" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#3b4044"/><stop offset=".12" stop-color="#7f878d"/><stop offset=".3" stop-color="#4a5055"/><stop offset=".5" stop-color="#6f777d"/><stop offset=".68" stop-color="#3f4549"/><stop offset=".85" stop-color="#666e74"/><stop offset="1" stop-color="#2f3337"/></linearGradient>
  <linearGradient id="gPlate2" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="#5d656b"/><stop offset=".35" stop-color="#a3abb1"/><stop offset=".7" stop-color="#596167"/><stop offset="1" stop-color="#8b9399"/></linearGradient>
  <linearGradient id="gCyl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f3337"/><stop offset=".08" stop-color="#7c848a"/><stop offset=".2" stop-color="#f6f8f9"/><stop offset=".28" stop-color="#ffffff"/><stop offset=".38" stop-color="#b3bac0"/><stop offset=".58" stop-color="#626a70"/><stop offset=".76" stop-color="#a4abb1"/><stop offset=".86" stop-color="#dce0e3"/><stop offset="1" stop-color="#3a3f43"/></linearGradient>
` : `  <linearGradient id="gPlate" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#a9b0b6"/><stop offset=".14" stop-color="#e6eaed"/><stop offset=".33" stop-color="#9da4aa"/><stop offset=".52" stop-color="#d4d9dd"/><stop offset=".7" stop-color="#8f969c"/><stop offset=".86" stop-color="#c7cdd2"/><stop offset="1" stop-color="#7f868c"/></linearGradient>
  <linearGradient id="gPlate2" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="#b8bec3"/><stop offset=".35" stop-color="#f1f3f5"/><stop offset=".7" stop-color="#aab1b6"/><stop offset="1" stop-color="#dfe3e6"/></linearGradient>
  <linearGradient id="gCyl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f3337"/><stop offset=".08" stop-color="#7c848a"/><stop offset=".2" stop-color="#f6f8f9"/><stop offset=".28" stop-color="#ffffff"/><stop offset=".38" stop-color="#b3bac0"/><stop offset=".58" stop-color="#626a70"/><stop offset=".76" stop-color="#a4abb1"/><stop offset=".86" stop-color="#dce0e3"/><stop offset="1" stop-color="#3a3f43"/></linearGradient>
`}  <linearGradient id="gCylH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f3337"/><stop offset=".08" stop-color="#7c848a"/><stop offset=".2" stop-color="#f6f8f9"/><stop offset=".28" stop-color="#ffffff"/><stop offset=".38" stop-color="#b3bac0"/><stop offset=".58" stop-color="#626a70"/><stop offset=".76" stop-color="#a4abb1"/><stop offset=".86" stop-color="#dce0e3"/><stop offset="1" stop-color="#3a3f43"/></linearGradient>
${T === 'dark' ? `  <linearGradient id="gBox" x1="0" y1="0" x2="1" y2=".8"><stop offset="0" stop-color="#c9ced2"/><stop offset=".22" stop-color="#7c848a"/><stop offset=".45" stop-color="#b4bbc0"/><stop offset=".7" stop-color="#5c6369"/><stop offset="1" stop-color="#92999f"/></linearGradient>
` : `  <linearGradient id="gBox" x1="0" y1="0" x2="1" y2=".8"><stop offset="0" stop-color="#e9ecee"/><stop offset=".25" stop-color="#a7aeb4"/><stop offset=".5" stop-color="#d6dadd"/><stop offset=".75" stop-color="#868d93"/><stop offset="1" stop-color="#b9bfc4"/></linearGradient>
`}  <linearGradient id="gSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".2" stop-color="#fff" stop-opacity=".45"/><stop offset=".27" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset=".66" stop-color="#fff" stop-opacity=".3"/><stop offset=".72" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="gChromeD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#9aa2a8"/><stop offset=".5" stop-color="#eef1f3"/><stop offset=".75" stop-color="#5d656b"/><stop offset="1" stop-color="#c3c9ce"/></linearGradient>
  <radialGradient id="gChromeR" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="#e3e7ea"/><stop offset=".55" stop-color="#7d858c"/><stop offset=".8" stop-color="#c8cdd1"/><stop offset="1" stop-color="#4a5056"/></radialGradient>
  <radialGradient id="gWasher" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#e6e9eb"/><stop offset=".7" stop-color="#9aa1a7"/><stop offset="1" stop-color="#5f666c"/></radialGradient>
  <radialGradient id="gBolt" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#dfe3e6"/><stop offset=".65" stop-color="#7f878d"/><stop offset="1" stop-color="#c2c8cc"/></radialGradient>
  <radialGradient id="gSteel" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".18" stop-color="#e2e6e9"/><stop offset=".45" stop-color="#8a9298"/><stop offset=".68" stop-color="#c9ced2"/><stop offset=".88" stop-color="#6b7379"/><stop offset="1" stop-color="#3f454a"/></radialGradient>
  <radialGradient id="gDark" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="#9aa2a8"/><stop offset=".3" stop-color="#4b5258"/><stop offset=".7" stop-color="#22262a"/><stop offset="1" stop-color="#111315"/></radialGradient>
  <radialGradient id="gGun" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="#8b939a"/><stop offset=".35" stop-color="#3c4247"/><stop offset=".7" stop-color="#5a6268"/><stop offset="1" stop-color="#1a1d20"/></radialGradient>
  <filter id="brush" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.0025 0.9" numOctaves="3" seed="11" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.2 0 0 0 -1.15" result="w"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 -2.2 0 0 1.0" result="k"/><feMerge result="m"><feMergeNode in="w"/><feMergeNode in="k"/></feMerge><feComposite in="m" in2="SourceAlpha" operator="in"/></filter>
  <filter id="metal" x="-4%" y="-4%" width="108%" height="108%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.5" result="b"/><feSpecularLighting in="b" surfaceScale="3" specularConstant="1.3" specularExponent="45" lighting-color="#ffffff" result="sp"><feDistantLight azimuth="225" elevation="38"/></feSpecularLighting><feComposite in="sp" in2="SourceAlpha" operator="in" result="sp2"/><feComposite in="SourceGraphic" in2="sp2" operator="arithmetic" k1="0" k2="1" k3=".75" k4="0" result="lit"/><feDropShadow in="lit" dx="1.8" dy="2.4" stdDeviation="1.8" flood-color="#000" flood-opacity=".5"/></filter>
  <radialGradient id="gNylon" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#eeeedd"/><stop offset="1" stop-color="#c9c9b4"/></radialGradient>
  <radialGradient id="gGauge" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4e6e8"/></radialGradient>
  <radialGradient id="gCopper" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#ffcf9a"/><stop offset="1" stop-color="#9b5a22"/></radialGradient>
  <pattern id="pTex" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#cfd2d4"/><circle cx="1" cy="1" r=".7" fill="#b7babd"/><circle cx="3" cy="3" r=".6" fill="#e4e6e7"/></pattern>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.5" dy="2" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/></filter>
  <filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width="450" height="900"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>`;

  // ---------- верхний отсек ----------
  function breakerDrive(s) {
    const L = s.labels;
    let o = '';
    // шкаф
    o += `<rect x="0" y="0" width="450" height="520" fill="url(#gFrame)"/>`;
    o += `<rect x="9" y="10" width="432" height="502" rx="3" fill="url(#gCab)" stroke="#8e9296" stroke-width="2"/>`;
    o += `<rect x="9" y="10" width="432" height="8" fill="#1d1f21" opacity=".6"/>`;
    [[18, 46], [438, 52], [18, 470], [438, 470]].forEach(p => o += bolt(p[0] - 5, p[1], 5, 'cross'));
    // кабельный жгут слева
    o += `<path d="M30 20 C 40 80, 30 130, 50 200" stroke="#151617" stroke-width="7" fill="none"/>`;
    o += `<path d="M38 20 C 50 90, 44 140, 64 210" stroke="#0f1011" stroke-width="5" fill="none"/>`;

    // ===== плата механизма =====
    o += `<g filter="url(#metal)"><path d="M150 76H410V82H422V505H360V492H150Z" fill="url(#gPlate)" stroke="#5f666c" stroke-width="1.2"/></g>`;
    o += brushed('M150 76H410V82H422V505H360V492H150Z', .32);
    o += `<path d="M150 76H410" stroke="#fff" stroke-width="1" opacity=".7"/>`;
    [[158, 86], [402, 86], [158, 484], [414, 496], [158, 300], [414, 300]].forEach(p => o += bolt(p[0], p[1], 3.6));
    // технологические отверстия
    [[175, 290], [236, 470]].forEach(p => o += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#4a4e52" stroke="#9ca1a5"/>`);

    // табличка
    o += `<g><rect x="160" y="432" width="88" height="48" rx="2" fill="#f3f3ee" stroke="#9a9a90"/>` +
      `<text x="204" y="443" font-size="6.2" text-anchor="middle" fill="#333" font-weight="bold">ПРИВОД ПРУЖИННЫЙ</text>` +
      `<text x="166" y="453" font-size="4.6" fill="#555">Uпит. ~/= 220 В   Pдв 70 Вт</text>` +
      `<text x="166" y="461" font-size="4.6" fill="#555">tвзвода ≤ 10 с</text>` +
      `<text x="166" y="469" font-size="4.6" fill="#555">Зав. № 0001</text>` +
      `<rect x="228" y="458" width="15" height="15" fill="#222"/><rect x="230" y="460" width="5" height="5" fill="#f3f3ee"/><rect x="236" y="466" width="5" height="5" fill="#f3f3ee"/></g>`;

    // ===== указатели (окна) =====
    const chg = s.chargedFlag;
    o += `<g filter="url(#metal)"><rect x="160" y="92" width="122" height="58" rx="3" fill="url(#gPlate2)" stroke="#6a7177"/></g>`;
    o += brushed('M163 92H279Q282 92 282 95V147Q282 150 279 150H163Q160 150 160 147V95Q160 92 163 92Z', .35);
    o += bolt(167, 99, 2.5) + bolt(275, 99, 2.5) + bolt(167, 143, 2.5) + bolt(275, 143, 2.5);
    o += `<text x="190" y="104" font-size="5.6" fill="#333" text-anchor="middle">ПРУЖИНА</text><text x="250" y="104" font-size="5.6" fill="#333" text-anchor="middle">ВЫКЛЮЧАТЕЛЬ</text>`;
    // окно пружины
    o += `<rect x="172" y="108" width="36" height="34" rx="3" fill="#222"/>`;
    o += chg ? `<rect x="174" y="110" width="32" height="30" rx="2" fill="#ffd400"/><text x="190" y="128" font-size="6" text-anchor="middle" font-weight="bold" fill="#222">ВЗВЕД.</text>`
             : `<rect x="174" y="110" width="32" height="30" rx="2" fill="#f4f4f4"/><text x="190" y="125" font-size="5.2" text-anchor="middle" font-weight="bold" fill="#333">НЕ</text><text x="190" y="132" font-size="5.2" text-anchor="middle" font-weight="bold" fill="#333">ВЗВЕД.</text>`;
    // окно выключателя (флажок движется вместе с главным валом)
    const fy = 108 + 0 * s.b;
    o += `<rect x="232" y="${fy}" width="36" height="34" rx="3" fill="#222"/><clipPath id="cpF"><rect x="234" y="110" width="32" height="30" rx="2"/></clipPath>`;
    const off = (1 - s.b) * 30;
    o += `<g clip-path="url(#cpF)"><g transform="translate(0 ${f(-off)})">` +
      `<rect x="234" y="110" width="32" height="30" fill="#e3001b"/><text x="250" y="131" font-size="16" text-anchor="middle" font-weight="bold" fill="#fff">I</text>` +
      `<rect x="234" y="140" width="32" height="30" fill="#00923f"/><text x="250" y="161" font-size="16" text-anchor="middle" font-weight="bold" fill="#fff">O</text>` +
      `</g></g>`;

    // ===== мотор-редуктор =====
    o += `<g filter="url(#metal)">`;
    o += `<rect x="288" y="84" width="82" height="58" rx="4" fill="url(#gBox)" stroke="#7b8085"/>`; // корпус редуктора
    o += `<rect x="366" y="90" width="64" height="184" rx="9" fill="url(#gCyl)" stroke="#6f7479"/>`; // двигатель
    o += `</g>`;
    for (let y = 120; y < 266; y += 7) o += `<path d="M370 ${y}H426" stroke="#8a8f93" stroke-width="1.3" opacity=".7"/>`;
    o += `<rect x="366" y="92" width="64" height="20" rx="6" fill="url(#gCyl)" stroke="#6f7479"/>`;
    o += `<rect x="372" y="196" width="20" height="54" rx="2" fill="#f2f2f2" stroke="#999"/><text x="382" y="226" font-size="5" fill="#333" text-anchor="middle" transform="rotate(-90 382 226)">М 220В</text>`;
    [[294, 90], [364, 90], [294, 136], [364, 136]].forEach(p => o += bolt(p[0], p[1], 2.8));
    // крыльчатка/метка вращения двигателя (торец)
    o += `<circle cx="412" cy="258" r="9" fill="url(#gDark)" stroke="#555"/>`;
    o += `<g transform="translate(412 258) rotate(${f(s.motor)})">` +
      [0, 90, 180, 270].map(a => `<path d="M0 0L${f(8 * Math.cos(a * D2R))} ${f(8 * Math.sin(a * D2R))}" stroke="#c9cdd0" stroke-width="2.4" stroke-linecap="round"/>`).join('') +
      `<circle r="2.5" fill="#ddd"/><circle cx="6" cy="0" r="1.8" fill="#ff4b3a"/></g>`;
    // индикатор работы двигателя
    o += `<circle cx="420" cy="100" r="3.2" fill="${s.motorOn ? '#44ff66' : '#1f4f28'}" ${s.motorOn ? 'filter="url(#glow)"' : ''}/>`;
    // выходная шестерня редуктора + эксцентрик
    o += gear(E[0], E[1], 17, 18, 3.5, s.ecc, 'url(#gChromeD)', '#3f454a');
    o += `<circle cx="${E[0]}" cy="${E[1]}" r="11" fill="url(#gSteel)" stroke="#666"/>`;
    const Ep = pt(E, 6.5, s.ecc);
    o += `<circle cx="${f(Ep[0])}" cy="${f(Ep[1])}" r="9" fill="#9fa4a8" stroke="#555" stroke-width=".8"/>`;

    // пружина включения — за храповым колесом (на заднем кривошипе)
    { const P = pt(C, 36, s.theta);
      o += `<g filter="url(#sh)">` + heavySpring(P, A, { R: 21, d: 9.5, turns: SPR_TURNS }) + `</g>`;
    }
    // ===== кулачок включения (за храповиком) =====
    const camD = (() => {
      let d = '';
      for (let i = 0; i <= 72; i++) {
        const a = i * 5; let r = 31;
        const da = ((a - 12) % 360 + 360) % 360, dd = Math.min(da, 360 - da);
        if (dd < 40) r = 31 + 35 * Math.cos(dd / 40 * Math.PI / 2);
        const p = pt([0, 0], r, a); d += (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1]);
      }
      return d + 'Z';
    })();
    o += `<g filter="url(#metal)"><g transform="translate(${C[0]} ${C[1]}) rotate(${f(s.theta)})"><path d="${camD}" fill="url(#gGun)" stroke="#0e1012" stroke-width="1"/></g></g>`;

    // ===== храповое колесо =====
    o += `<g filter="url(#metal)"><g transform="translate(${C[0]} ${C[1]}) rotate(${f(s.theta - TH1)})">` +
      `<path d="${RATCHET_D}" fill="#2a2e32" transform="translate(2.6 3.4)"/>` +
      `<path d="${RATCHET_D}" fill="#4d545a" transform="translate(1.3 1.7)"/>` +
      `<path d="${RATCHET_D}" fill="url(#gSteel)" stroke="#3c4247" stroke-width=".9"/>` +
      `<circle r="50" fill="none" stroke="#5c646a" stroke-width="1.4"/><circle r="48.6" fill="none" stroke="#ffffff" stroke-width=".7" opacity=".6"/>` +
      `<circle r="44" fill="url(#gGun)" opacity=".55"/>` +
      `<circle r="44" fill="none" stroke="#1f2326" stroke-width="1.6"/><circle r="42.8" fill="none" stroke="#c7cdd2" stroke-width=".7" opacity=".7"/>` +
      `<circle r="23" fill="url(#gChromeR)" stroke="#2c3135" stroke-width="1.2"/><circle r="17" fill="none" stroke="#6c747a" stroke-width="1"/>` +
      [0, 60, 120, 180, 240, 300].map(a => { const p = pt([0, 0], 33, a); return bolt(p[0], p[1], 3.4); }).join('') +
      `<path d="M0 -45.5V-51" stroke="#e3001b" stroke-width="2.8"/>` +
      `</g></g>`;

    // ===== рычаг и взводящая собачка =====
    const psi = PAWL_BASE + s.pawl;
    const lev = pt(C, 74, psi);
    o += rod([C, lev], 9, { body: '#8a9298' });
    // собачка на конце рычага, носик входит во впадину зуба
    const pv = pt(C, 64, psi + 2), tip = pt(C, 53.2, psi - 1.6), heel = pt(C, 60, psi - 5.5);
    o += `<polygon points="${f(pv[0])},${f(pv[1])} ${f(tip[0])},${f(tip[1])} ${f(heel[0])},${f(heel[1])}" fill="url(#gGun)" stroke="#0c0d0e" stroke-width=".8" stroke-linejoin="round" filter="url(#metal)"/>`;
    o += `<circle cx="${f(pv[0])}" cy="${f(pv[1])}" r="2.4" fill="#ccc" stroke="#333" stroke-width=".6"/>`;
    // тяга эксцентрик -> рычаг
    o += rod([Ep, lev], 6.5, { body: '#9aa2a8' });
    o += pin(lev[0], lev[1], 3.6) + pin(Ep[0], Ep[1], 3.6);
    // стопорная (удерживающая) собачка
    const hp = pt(C, 69, 194), click = (s.pawl > 0 && s.pawl < PITCH) ? 0 : 0;
    const htip = pt(C, 53.2, 200.5 + click), hheel = pt(C, 58, 194);
    o += `<polygon points="${f(hp[0])},${f(hp[1])} ${f(htip[0])},${f(htip[1])} ${f(hheel[0] + 1)},${f(hheel[1] + 6)}" fill="url(#gGun)" stroke="#0c0d0e" stroke-width=".8" filter="url(#metal)"/>`;
    o += `${pin(hp[0], hp[1], 3)}`;
    o += `<path d="M${f(hp[0] - 2)} ${f(hp[1] + 3)} q -6 10 -2 18" stroke="#333" stroke-width="1.2" fill="none"/>`;

    // ===== кривошип вала взвода с роликом защёлки =====
    const P = pt(C, 36, s.theta);
    const Rc = pt(C, 40, s.theta + 210); // ролик, на который садится защёлка включения
    o += rod([Rc, C, P], 13, { body: '#4a5157', edge: '#101214', hi: '#d5dbe0' });
    o += pin(Rc[0], Rc[1], 6);
    o += `<circle cx="${C[0]}" cy="${C[1]}" r="10" fill="url(#gChromeR)" stroke="#222"/>` + bolt(C[0], C[1], 4.6);

    // ===== защёлка включения + электромагнит YC =====
    const latC = s.closeLatch * 22;
    o += `<g transform="rotate(${f(latC)} ${LAT_C[0]} ${LAT_C[1]})">` +
      `<path d="M176 236L184 228L198 229L226 240L233 238L236 244L235 259L227 259L224 248L204 246L188 252L180 251Z" fill="url(#gGun)" stroke="#0c0d0e" stroke-width="1.2" stroke-linejoin="round" filter="url(#metal)"/>` +
      `<path d="M190 236L226 244" stroke="#60666b" stroke-width="1.6"/></g>`;
    o += `${pin(LAT_C[0], LAT_C[1], 4.4)}`;
    o += `<path d="M206 242 q 6 10 0 18" stroke="#333" stroke-width="1.3" fill="none"/>`;
    // YC (толкатель снизу поднимает хвост защёлки)
    const ycPl = s.yc ? 7 : 0;
    o += `<g filter="url(#sh)"><rect x="160" y="266" width="40" height="30" rx="2" fill="#2f3337" stroke="#111"/></g>`;
    o += `<rect x="164" y="270" width="32" height="22" rx="2" fill="url(#gCopper)" opacity="${s.yc ? 1 : .75}"/>`;
    for (let x = 166; x < 196; x += 2.5) o += `<path d="M${x} 270v22" stroke="#7a4214" stroke-width=".6" opacity=".7"/>`;
    o += `<rect x="176" y="${f(253 - ycPl)}" width="7" height="14" fill="#c8cccf" stroke="#666" stroke-width=".6"/>`;
    o += `<text x="180" y="284" font-size="8" fill="#fff" text-anchor="middle" font-weight="bold">YC</text>`;
    if (s.yc) o += `<circle cx="194" cy="300" r="3" fill="#ff3b30" filter="url(#glow)"/>`;

    // ===== главный вал выключателя =====
    const g = G_OFF + (G_ON - G_OFF) * s.b;
    const rol = pt(M, 100, g);
    const a3 = pt(M, 34, g + 112);
    const a2 = pt(M, 38, g + 160);
    // выходная тяга к полюсам
    o += rod([a2, [a2[0] - 4, 516]], 8, { body: '#a3abb1' });
    // пружина отключения (на тяге)
    o += heavySpring([a2[0] + 16, a2[1] + 6], [a2[0] + 17, 486], { R: 7.5, d: 4.2, turns: 18 });
    o += `<rect x="${f(a2[0] + 4)}" y="484" width="26" height="6" fill="#8e9398" stroke="#555"/>`;
    // рычаг с роликом (от кулачка)
    o += rod([M, rol], 11, { body: '#59616788'.slice(0, 7), edge: '#121416' });
    o += pin(rol[0], rol[1], 5.8);
    // рычаг защёлки отключения
    o += rod([M, a3], 10, { body: '#596167', edge: '#121416' }) + pin(a3[0], a3[1], 5.2);
    o += rod([M, a2], 10, { body: '#596167', edge: '#121416' }) + pin(a2[0], a2[1], 4.4);
    // белый диск главного вала (как на фото)
    o += `<g filter="url(#sh)"><circle cx="${M[0]}" cy="${M[1]}" r="27" fill="url(#gNylon)" stroke="#a7a796"/></g>`;
    o += `<g transform="translate(${M[0]} ${M[1]}) rotate(${f(g - G_OFF)})"><circle r="7" fill="#d8d8c8" stroke="#999"/><path d="M0 -24V-12" stroke="#777" stroke-width="2"/><circle r="3" fill="#888"/></g>`;

    // ===== защёлка отключения + YT =====
    const latO = s.tripLatch * 20;
    o += `<g transform="rotate(${f(latO)} ${LAT_O[0]} ${LAT_O[1]})">` +
      `<path d="M408 296L404 308L394 322L388 320L392 312L382 314L376 318L372 310L380 303L396 293Z" fill="url(#gGun)" stroke="#0c0d0e" stroke-width="1.2" stroke-linejoin="round" filter="url(#metal)"/></g>`;
    o += `${pin(LAT_O[0], LAT_O[1], 4.4)}`;
    o += `<path d="M406 304 q 10 4 12 14" stroke="#333" stroke-width="1.3" fill="none"/>`;
    // YT (толкатель снизу поднимает хвост защёлки)
    const ytPl = s.yt ? 7 : 0;
    o += `<g filter="url(#sh)"><rect x="378" y="338" width="36" height="40" rx="2" fill="#2f3337" stroke="#111"/></g>`;
    o += `<rect x="382" y="342" width="28" height="32" rx="2" fill="url(#gCopper)" opacity="${s.yt ? 1 : .75}"/>`;
    for (let y = 344; y < 374; y += 2.5) o += `<path d="M382 ${y}h28" stroke="#7a4214" stroke-width=".6" opacity=".7"/>`;
    o += `<rect x="388" y="${f(321 - ytPl)}" width="7" height="18" fill="#c8cccf" stroke="#666" stroke-width=".6"/>`;
    o += `<text x="396" y="362" font-size="8" fill="#fff" text-anchor="middle" font-weight="bold">YT</text>`;
    if (s.yt) o += `<circle cx="408" cy="384" r="3" fill="#ff3b30" filter="url(#glow)"/>`;

    // ===== пружина включения =====
    const ext = Math.hypot(P[0] - A[0], P[1] - A[1]);
    o += `${pin(P[0], P[1], 5.5)}`;
    o += `<rect x="${A[0] - 14}" y="${A[1] - 4}" width="28" height="12" rx="2" fill="#9aa0a4" stroke="#555"/>` + bolt(A[0], A[1], 4);

    // ===== концевик двигателя =====
    o += `<rect x="296" y="160" width="26" height="16" rx="1.5" fill="#1f6f3f" stroke="#0e3d22"/><rect x="300" y="164" width="18" height="4" fill="#eee"/>`;
    o += `<path d="M300 176 l-6 ${s.chargedFlag ? 4 : 8}" stroke="#ccc" stroke-width="1.4"/>`;
    o += `<text x="309" y="174" font-size="3.6" fill="#fff" text-anchor="middle">SQ</text>`;

    // ===== левая часть: манометр, плата, УПН, дисплей =====
    // плата
    o += `<rect x="96" y="112" width="70" height="180" fill="#1f6b3a" stroke="#0d3a1f"/>`;
    for (let i = 0; i < 8; i++) o += `<path d="M100 ${125 + i * 20}H${150 - (i % 3) * 10}" stroke="#d4b25a" stroke-width=".7" opacity=".7"/>`;
    o += `<rect x="112" y="210" width="20" height="14" fill="#1a1a1a"/><rect x="138" y="240" width="16" height="12" fill="#1a1a1a"/><rect x="108" y="256" width="24" height="10" fill="#ddd"/>`;
    o += `<rect x="146" y="214" width="10" height="16" fill="#e6c200"/>`;
    o += `<circle cx="104" cy="198" r="3" fill="${(s.motorOn && Math.floor(s.t * 4) % 2) ? '#ff2a2a' : '#5a1010'}" ${(s.motorOn && Math.floor(s.t * 4) % 2) ? 'filter="url(#glow)"' : ''}/>`;
    // манометр SF6
    // шкала: -0.1 … 0.2 МПа (избыточное); красная < 0.02 (блокировка), жёлтая 0.02…0.03 (сигнал), зелёная 0.03…0.2 (норма); Pном 0.04
    const GC0 = [70, 176], vA = v => 135 + (v + 0.1) / 0.3 * 270;
    o += `<g filter="url(#sh)"><circle cx="70" cy="176" r="42" fill="url(#gChromeR)" stroke="#4a5056" stroke-width="1.5"/></g>`;
    o += `<circle cx="70" cy="176" r="38.5" fill="url(#gChromeD)" stroke="#3b4045"/>`;
    o += `<circle cx="70" cy="176" r="36" fill="url(#gGauge)" stroke="#777"/>`;
    const arc = (r, v0, v1, col, w) => { const a0 = vA(v0), a1 = vA(v1), p0 = pt(GC0, r, a0), p1 = pt(GC0, r, a1);
      return `<path d="M${f(p0[0])} ${f(p0[1])}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f(p1[0])} ${f(p1[1])}" stroke="${col}" stroke-width="${w}" fill="none"/>`; };
    o += arc(30.5, -0.1, 0.02, '#e3001b', 6) + arc(30.5, 0.02, 0.03, '#f2c200', 6) + arc(30.5, 0.03, 0.2, '#1aa14a', 6);
    for (let i = 0; i <= 30; i++) { const v = -0.1 + i * 0.01, a = vA(v), big = i % 10 === 0, p0 = pt(GC0, 27, a), p1 = pt(GC0, big ? 21.5 : (i % 5 ? 24.5 : 23), a);
      o += `<path d="M${f(p0[0])} ${f(p0[1])}L${f(p1[0])} ${f(p1[1])}" stroke="#222" stroke-width="${big ? 1.1 : .5}"/>`; }
    [[-0.1, '-0.1'], [0, '0'], [0.1, '0.1'], [0.2, '0.2']].forEach(([v, t]) => { const p = pt(GC0, 16.5, vA(v)); o += `<text x="${f(p[0])}" y="${f(p[1] + 1.8)}" font-size="5" text-anchor="middle" fill="#222" font-weight="bold">${t}</text>`; });
    o += `<text x="70" y="195" font-size="4.6" text-anchor="middle" fill="#222">МПа</text><text x="70" y="201" font-size="4.2" text-anchor="middle" fill="#444">SF6  20°C</text>`;
    const np = pt(GC0, 29, vA(0.04)), nb = pt(GC0, 6, vA(0.04) + 180);
    o += `<path d="M${f(nb[0])} ${f(nb[1])}L${f(np[0])} ${f(np[1])}" stroke="#000" stroke-opacity=".3" stroke-width="2" stroke-linecap="round" transform="translate(.8 1.2)"/>`;
    o += `<path d="M${f(nb[0])} ${f(nb[1])}L${f(np[0])} ${f(np[1])}" stroke="#111" stroke-width="1.8" stroke-linecap="round"/>`;
    o += `<circle cx="70" cy="176" r="3.2" fill="url(#gChromeR)" stroke="#222" stroke-width=".6"/>`;
    o += `<path d="M44 160A30 30 0 0 1 80 148" stroke="#fff" stroke-width="3" fill="none" opacity=".35" stroke-linecap="round"/>`;
    o += `<rect x="62" y="220" width="16" height="16" fill="#9aa0a4" stroke="#666"/>`;
    // ===== мнемосхема ячейки (вместо УПН и дисплея): СШ → QF → QS → КЛ =====
    {
      const W = '#d9dde2', t = s.t || 0, blink = Math.floor(t * 4) % 2;
      const qsMoving = s.dsMotorOn, qfMoving = s.yc || s.yt || (s.b > 0.02 && s.b < 0.98);
      const onCol = '#ff2d2d', offCol = '#22d36b', movCol = blink ? '#ffd400' : '#b38f00';
      const qsOn = s.ds > 0.99, qfOn = s.b > 0.5, cableLive = qsOn && qfOn;
      o += `<g filter="url(#sh)"><rect x="26" y="296" width="160" height="210" rx="3" fill="#2a2e33" stroke="#555"/></g>`;
      o += `<rect x="30" y="300" width="152" height="202" rx="3" fill="#1b1e22" stroke="#555"/>`;
      o += `<text x="106" y="311" font-size="6.2" fill="#c9d3dd" text-anchor="middle">МНЕМОСХЕМА ЯЧЕЙКИ</text>`;
      const X = 96;
      // сборные шины
      o += `<path d="M38 324H174" stroke="${W}" stroke-width="4"/><text x="38" y="319" font-size="5" fill="#aab">Сборные шины</text>`;
      // QF — выключатель, сразу от шин
      o += `<path d="M${X} 324V338" stroke="${W}" stroke-width="3"/>`;
      const qfCol = qfMoving ? movCol : (qfOn ? onCol : offCol);
      o += `<rect x="${X - 11}" y="338" width="22" height="24" rx="1.5" fill="${qfOn && !qfMoving ? qfCol : '#1b1e22'}" stroke="${qfCol}" stroke-width="2.6" ${qfMoving ? '' : 'filter="url(#glow)"'}/>`;
      o += `<text x="${X - 32}" y="354" font-size="7" fill="#aab" font-weight="bold">QF</text>`;
      // значок пружины привода QF
      const sprCol = s.chargedFlag ? '#ffd400' : (s.motorOn ? movCol : '#5a6068');
      o += `<path d="M${X + 18} 346 l4 -3 l4 6 l4 -6 l4 6 l4 -6 l4 6 l3 -3" stroke="${sprCol}" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`;
      o += `<text x="${X + 32}" y="357" font-size="4.4" fill="${sprCol}" text-anchor="middle">${s.chargedFlag ? 'ВЗВЕДЕНА' : s.motorOn ? 'ВЗВОД' : 'НЕ ВЗВ.'}</text>`;
      // QS — трёхпозиционный разъединитель под выключателем
      o += `<path d="M${X} 362V384" stroke="${W}" stroke-width="3"/><rect x="${X - 6}" y="382" width="12" height="4" fill="${W}"/>`;   // контакт «Вкл»
      const PV = [X, 430], bl = -45 - 45 * s.ds, bt = pt(PV, 44, bl);
      o += `<path d="M${X + 44} 424V436" stroke="${W}" stroke-width="3"/><path d="M${X + 44} 430H${X + 52}V442M${X + 45} 442H${X + 59}M${X + 48} 447H${X + 56}M${X + 50.5} 452H${X + 53.5}" stroke="${W}" stroke-width="2" fill="none"/>`;
      o += `<text x="${X + 30}" y="420" font-size="5.5" fill="#aab">⏚</text><text x="${X + 8}" y="388" font-size="5.5" fill="#aab">I</text>`;
      const qsCol = qsMoving ? movCol : (Math.abs(s.ds) > 0.99 ? onCol : offCol);
      o += `<path d="M${PV[0]} ${PV[1]}L${f(bt[0])} ${f(bt[1])}" stroke="${qsCol}" stroke-width="4.5" stroke-linecap="round" ${qsMoving ? '' : 'filter="url(#glow)"'}/>`;
      o += `<circle cx="${PV[0]}" cy="${PV[1]}" r="4.5" fill="#222" stroke="${W}" stroke-width="2"/>`;
      o += `<text x="${X - 32}" y="414" font-size="7" fill="#aab" font-weight="bold">QS</text>`;
      // кабель
      o += `<path d="M${X} 435V470" stroke="${W}" stroke-width="3"/><text x="${X + 6}" y="468" font-size="5" fill="#aab">КЛ</text>`;
      // указатель напряжения кабеля
      [['#f2d600', 'L1'], ['#00b050', 'L2'], ['#e3001b', 'L3']].forEach((c, i) => {
        const x = 140 + i * 13;
        o += `<circle cx="${x}" cy="462" r="4" fill="${cableLive ? c[0] : '#3c3c3c'}" stroke="#555" ${cableLive ? 'filter="url(#glow)"' : ''}/><text x="${x}" y="471" font-size="3.6" fill="#aab" text-anchor="middle">${c[1]}</text>`;
      });
      // состояние
      const qfTxt = qfMoving ? (s.yc ? 'ВКЛЮЧЕНИЕ' : 'ОТКЛЮЧЕНИЕ') : qfOn ? 'ВКЛЮЧЕН' : 'ОТКЛЮЧЕН';
      const qsTxt = qsMoving ? ((s.dsCharge || 0) > 0.01 ? 'ВЗВОД ПРУЖ.' : 'ПЕРЕКЛЮЧ.') : qsOn ? 'ВКЛЮЧЕН' : s.ds < -0.99 ? 'ЗАЗЕМЛЁН' : 'ОТКЛЮЧЕН';
      o += `<rect x="36" y="476" width="68" height="20" rx="2" fill="#0e1013" stroke="${qfCol}"/><text x="70" y="488.5" font-size="5.8" fill="${qfCol}" text-anchor="middle" font-weight="bold">QF ${qfTxt}</text>`;
      o += `<rect x="108" y="476" width="68" height="20" rx="2" fill="#0e1013" stroke="${qsCol}"/><text x="142" y="488.5" font-size="5.8" fill="${qsCol}" text-anchor="middle" font-weight="bold">QS ${qsTxt}</text>`;
    }

    // ===== подписи =====
    o += label(330, 62, 'Мотор-редуктор', 368, 92, L);
    o += label(110, 98, 'Указатели', 160, 110, L);
    o += label(232, 60, 'Эксцентрик / тяга', E[0] - 10, E[1] - 12, L);
    o += label(332, 196, 'Собачка взвода', tip[0] + 8, tip[1] + 2, L);
    o += label(196, 168, 'Храповое колесо', C[0] - 40, C[1] - 18, L);
    o += label(110, 238, 'Защёлка вкл.', 186, 244, L);
    o += label(112, 284, 'ЭМ вкл. YC', 160, 280, L);
    o += label(281, 400, 'Пружина вкл.', 296, 380, L);
    o += label(340, 296, 'Гл. вал', M[0] - 6, M[1] - 20, L);
    o += label(330, 262, 'Защёлка откл.', 380, 308, L);
    o += label(408, 398, 'ЭМ откл. YT', 404, 378, L);
    o += label(398, 466, 'Пруж. откл.', a2[0] + 18, 456, L);
    return o;
  }

  // ---------- нижний отсек: пружинный привод трёхпозиционного разъединителя (как на фото ячейки) ----------
  // s.ds: положение выходного вала (+1 вкл, 0 откл, -1 заземл.), s.dsCharge: 0..1 сжатие пружины привода
  const DS_H = 330;
  const QS_RC = [226, 54], QS_A = [104, 60], QS_TEETH = 36, QS_PITCH = 10, QS_STEPS = 19;
  const QS_TH0 = Math.atan2(QS_A[1] - QS_RC[1], QS_A[0] - QS_RC[0]) / D2R, QS_TH1 = QS_TH0 + QS_STEPS * QS_PITCH;
  const QS_RATCHET_D = (() => { let d = ''; for (let i = 0; i < QS_TEETH; i++) { const a = i * QS_PITCH;
    [[31, a], [31.8, a + QS_PITCH * .55], [34.5, a + QS_PITCH * .92], [31, a + QS_PITCH]].forEach((q, j) => { const p = pt([0, 0], q[0], q[1]); d += (i === 0 && j === 0 ? 'M' : 'L') + f(p[0]) + ' ' + f(p[1]); }); }
    return d + 'Z'; })();
  function disconnectorDrive(s) {
    const L = s.labels, c = s.dsCharge || 0, moving = s.dsMotorOn;
    let o = `<g transform="translate(0 520)">`;
    o += `<rect x="0" y="0" width="450" height="${DS_H}" fill="url(#gFrame)"/>`;
    o += `<rect x="9" y="4" width="432" height="${DS_H - 12}" rx="3" fill="url(#gCab)" stroke="#8e9296" stroke-width="2"/>`;
    [[14, 30], [436, 30], [14, DS_H - 30], [436, DS_H - 30]].forEach(p => o += bolt(p[0], p[1], 4.5, 'cross'));

    // --- клеммники и жгуты слева ---
    o += `<rect x="22" y="12" width="44" height="182" fill="#141618"/>`;
    for (let i = 0; i < 26; i++) {
      const y = 16 + i * 6.8;
      o += `<rect x="26" y="${f(y)}" width="14" height="5.4" fill="${i % 4 === 3 ? '#c9ccce' : '#d23a2e'}" stroke="#4a1410" stroke-width=".3"/>` +
        `<rect x="41" y="${f(y)}" width="12" height="5.4" fill="#d8dadb" stroke="#777" stroke-width=".3"/>` +
        `<path d="M53 ${f(y + 2.7)}C 62 ${f(y + 2.7)}, 60 ${f(y + 10)}, 70 ${f(y + 14)}" stroke="${['#f2f2f2', '#e8d200', '#2a9d3a', '#d23a2e'][i % 4]}" stroke-width="1.4" fill="none"/>`;
    }
    o += `<path d="M30 194 C 40 210, 70 205, 90 214" stroke="#e8d200" stroke-width="2" fill="none"/><path d="M34 196 C 50 220, 80 214, 100 222" stroke="#2a9d3a" stroke-width="2" fill="none"/>`;

    // --- основная плата механизма (оцинковка) ---
    const PL = 'M78 12H330V40H342V250H300V300H190V286H78Z';
    o += `<g filter="url(#metal)"><path d="${PL}" fill="url(#gPlate)" stroke="#5f666c" stroke-width="1.2"/></g>` + brushed(PL, .32);
    // вторая (передняя) пластина
    const PL2 = 'M84 70H210V60H250V150H220V200H140V180H84Z';
    o += `<g filter="url(#metal)"><path d="${PL2}" fill="url(#gPlate2)" stroke="#5f666c"/></g>` + brushed(PL2, .25);
    [[90, 76], [204, 66], [244, 66], [90, 174], [146, 194], [214, 194], [244, 144], [84, 20], [324, 20], [196, 292], [294, 292]].forEach(p => o += bolt(p[0], p[1], 3.2));
    [[120, 160], [230, 120]].forEach(p => o += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#1b1d20" stroke="#8a9096"/>`);
    // табличка
    o += `<rect x="94" y="86" width="62" height="64" rx="1.5" fill="#f4f4f0" stroke="#999"/>` +
      `<text x="125" y="95" font-size="4.6" text-anchor="middle" fill="#333">СВИДЕТЕЛЬСТВО О ПРОВЕРКЕ</text>` +
      `<text x="98" y="106" font-size="4" fill="#444">ТИП ПРИВОДА</text><rect x="134" y="100" width="14" height="9" fill="none" stroke="#444" stroke-width=".5"/><text x="141" y="107.5" font-size="6" text-anchor="middle" fill="#222">G</text>` +
      `<text x="98" y="121" font-size="4" fill="#444">НАПРЯЖЕНИЕ</text><rect x="128" y="115" width="24" height="9" fill="none" stroke="#444" stroke-width=".5"/><text x="140" y="122" font-size="4.6" text-anchor="middle" fill="#222">DC 220V</text>` +
      `<text x="98" y="137" font-size="4" fill="#444">СЕРИЙНЫЙ №</text><rect x="126" y="131" width="27" height="9" fill="none" stroke="#444" stroke-width=".5"/><text x="139.5" y="138" font-size="4.4" text-anchor="middle" fill="#222">0001</text>`;

    // --- выходной вал: фигурная пластина (кулиса) — под кривошипом
    const O = [262, 210], al = -24 * s.ds;
    const SP = 'M18 -150L58 -142L92 -112L86 -96L60 -100L42 -76L38 -40L54 -14L82 18L98 62L92 86L70 104L36 112L2 104L-8 88L10 82L30 92L60 84L70 62L58 34L30 12L10 -6L0 -40L4 -84L-6 -100L-2 -128Z';
    o += `<g filter="url(#metal)"><g transform="translate(${O[0]} ${O[1]}) rotate(${f(al)}) scale(.8)"><path d="${SP}" fill="url(#gPlate2)" stroke="#4f565c" stroke-width="1.2"/>` +
      `<circle cx="40" cy="-128" r="3" fill="#1b1d20"/><circle cx="80" cy="70" r="3" fill="#1b1d20"/></g></g>`;
    o += `<g transform="translate(${O[0]} ${O[1]}) rotate(${f(al)}) scale(.8)">${bolt(52, -118, 2.8)}${bolt(74, 50, 2.8)}${bolt(20, 96, 2.8)}</g>`;
    // --- механизм взвода QS: эксцентрик → собачка → храповое колесо → кривошип → пружина → защёлка ---
    const RC = QS_RC, th = s.dsTheta === undefined ? QS_TH0 : s.dsTheta;
    // пружина (за колесом)
    { const P = pt(RC, 42, th);
      o += `<rect x="${QS_A[0] - 16}" y="${QS_A[1] - 16}" width="12" height="32" rx="2" fill="url(#gBox)" stroke="#4a5056"/>` + bolt(QS_A[0] - 10, QS_A[1] - 9, 2.4) + bolt(QS_A[0] - 10, QS_A[1] + 9, 2.4);
      o += `<g filter="url(#sh)">` + heavySpring(P, QS_A, { R: 12, d: 5.6, turns: 9 }) + `</g>`; }
    // храповое колесо
    o += `<g filter="url(#metal)"><g transform="translate(${RC[0]} ${RC[1]}) rotate(${f(th)})">` +
      `<path d="${QS_RATCHET_D}" fill="#2a2e32" transform="translate(1.8 2.4)"/>` +
      `<path d="${QS_RATCHET_D}" fill="url(#gSteel)" stroke="#3c4247" stroke-width=".8"/>` +
      `<circle r="27" fill="none" stroke="#5c646a" stroke-width="1.2"/><circle r="24" fill="url(#gGun)" opacity=".5"/>` +
      `<circle r="13" fill="url(#gChromeR)" stroke="#2c3135"/>` +
      [0, 90, 180, 270].map(a => { const p = pt([0, 0], 19, a + 45); return bolt(p[0], p[1], 2.4); }).join('') +
      `<path d="M0 -26V-32" stroke="#e3001b" stroke-width="2.2"/></g></g>`;
    // эксцентрик на выходном валу редуктора и рычаг взводящей собачки
    const EQ = [318, 36], Ep = pt(EQ, 5, s.dsEcc || 180);
    o += gear(EQ[0], EQ[1], 13, 16, 3, s.dsEcc || 0, 'url(#gChromeD)', '#3f454a') + `<circle cx="${EQ[0]}" cy="${EQ[1]}" r="8" fill="url(#gSteel)" stroke="#555"/>`;
    const psi = -48 + (s.dsPawl || 0), lev = pt(RC, 46, psi);
    o += rod([RC, lev], 7, { body: '#8a9298' });
    const pv = pt(RC, 39, psi + 2), tip = pt(RC, 32.2, psi - 1.5), heel = pt(RC, 37, psi - 6);
    o += `<polygon points="${[pv, tip, heel].map(p => p.map(f).join(',')).join(' ')}" fill="url(#gGun)" stroke="#0c0d0e" stroke-width=".7" filter="url(#metal)"/>`;
    o += rod([Ep, lev], 5, { body: '#9aa2a8' }) + pin(lev[0], lev[1], 3) + pin(Ep[0], Ep[1], 3);
    // стопорная собачка
    const hp = pt(RC, 44, 128), htip = pt(RC, 32.2, 134), hheel = pt(RC, 37, 126);
    o += `<polygon points="${[hp, htip, [hheel[0] - 3, hheel[1] + 3]].map(p => p.map(f).join(',')).join(' ')}" fill="url(#gGun)" stroke="#0c0d0e" stroke-width=".7" filter="url(#metal)"/>` + pin(hp[0], hp[1], 2.6);
    // кривошип с роликом защёлки
    const P = pt(RC, 42, th), Rr = pt(RC, 24, th + 200);
    o += rod([Rr, RC, P], 9, { body: '#4a5157', edge: '#101214', hi: '#d5dbe0' }) + pin(Rr[0], Rr[1], 4) + pin(P[0], P[1], 4);
    o += `<circle cx="${RC[0]}" cy="${RC[1]}" r="7" fill="url(#gChromeR)" stroke="#222"/>` + bolt(RC[0], RC[1], 3.4);
    // защёлка взвода (держит ролик, освобождается в конце взвода)
    const LQ = [180, 20];
    o += `<g transform="rotate(${f(-(s.dsLatch || 0) * 28)} ${LQ[0]} ${LQ[1]})"><path d="M176 16L190 14L206 24L210 26L210 36L203 35L201 29L186 27L176 24Z" fill="url(#gGun)" stroke="#0c0d0e" stroke-width="1" stroke-linejoin="round" filter="url(#metal)"/></g>`;
    o += pin(LQ[0], LQ[1], 3.2) + `<path d="M172 24 q -6 6 -2 12" stroke="#333" stroke-width="1.1" fill="none"/>`;

    // --- мотор-редуктор (вертикальный, справа) ---
    o += `<g filter="url(#metal)"><rect x="318" y="14" width="96" height="44" rx="6" fill="url(#gBox)" stroke="#5a6066"/>` +
      `<rect x="346" y="54" width="64" height="168" rx="8" fill="url(#gCyl)" stroke="#5f666c"/>` +
      `<rect x="352" y="2" width="44" height="58" rx="10" fill="url(#gCyl)" stroke="#5f666c"/></g>`;
    for (let y = 70; y < 214; y += 6) o += `<path d="M350 ${y}H406" stroke="#7f878d" stroke-width="1" opacity=".55"/>`;
    o += `<rect x="392" y="96" width="12" height="78" rx="1" fill="#f2f2ee" stroke="#aaa"/><text x="398" y="135" font-size="4.4" fill="#333" text-anchor="middle" transform="rotate(-90 398 135)">DC 220V</text>`;
    [[324, 20], [408, 20], [324, 52], [408, 52]].forEach(p => o += bolt(p[0], p[1], 2.8));
    o += `<circle cx="378" cy="232" r="10" fill="url(#gDark)" stroke="#333"/><g transform="translate(378 232) rotate(${f(s.dsMotor)})">` +
      [0, 120, 240].map(a => `<path d="M0 0L${f(8 * Math.cos(a * D2R))} ${f(8 * Math.sin(a * D2R))}" stroke="#d0d5d9" stroke-width="2.2" stroke-linecap="round"/>`).join('') + `<circle cx="6" r="1.6" fill="#ff4b3a"/></g>`;
    o += `<circle cx="404" cy="62" r="3" fill="${moving ? '#44ff66' : '#1f4f28'}" ${moving ? 'filter="url(#glow)"' : ''}/>`;

    // --- выходной вал: фигурная пластина (кулиса) + белый диск-указатель ---
    // метки положений на плате
    [['I', 1, '#e3001b'], ['O', 0, '#0a8a3a'], ['⏚', -1, '#111']].forEach(([t, v, col]) => {
      const p = pt(O, 44, -90 - 24 * v); o += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="6.5" fill="#f4f4f0" stroke="#777" stroke-width=".6"/><text x="${f(p[0])}" y="${f(p[1] + 2.6)}" font-size="7.5" text-anchor="middle" fill="${col}" font-weight="bold">${t}</text>`;
    });
    o += `<g filter="url(#sh)"><circle cx="${O[0]}" cy="${O[1]}" r="31" fill="url(#gNylon)" stroke="#b9b9aa"/></g>`;
    o += `<g transform="translate(${O[0]} ${O[1]}) rotate(${f(al)})">` +
      `<rect x="9" y="-21" width="5.5" height="38" fill="#111"/>` +                                   // неподвижный контакт (как на фото)
      `<g transform="rotate(${f(-32 * 0)})"><rect x="-20" y="-3" width="26" height="5.5" fill="#111" transform="rotate(-18)"/></g>` +   // нож
      `<path d="M0 -31V-24" stroke="#e3001b" stroke-width="2.4"/><circle cx="-14" cy="-20" r="1.6" fill="#777"/><circle cx="14" cy="22" r="1.6" fill="#777"/></g>`;

    // --- микропереключатели (зелёные) ---
    o += `<rect x="166" y="154" width="34" height="40" rx="2" fill="#17a564" stroke="#0b5e37"/><rect x="170" y="160" width="26" height="8" fill="#a8efc8" opacity=".8"/><rect x="170" y="174" width="26" height="8" fill="#a8efc8" opacity=".6"/>`;
    o += `<text x="183" y="190" font-size="4.6" fill="#fff" text-anchor="middle">SQ1 SQ2</text>`;
    // кулачковый толкатель с пружинкой и шток ручного оперирования
    o += rod([[226, 238], [226, 300]], 7, { body: '#a7aeb3' }) + heavySpring([226, 252], [226, 284], { R: 5, d: 2.2, turns: 9, noEyes: true });
    o += `<circle cx="210" cy="262" r="12" fill="url(#gChromeR)" stroke="#333"/><polygon points="${[0, 60, 120, 180, 240, 300].map(a => pt([210, 262], 6, a + 30).map(f).join(',')).join(' ')}" fill="#1a1c1e"/>`;
    // концевик внизу справа
    o += `<rect x="348" y="270" width="44" height="18" rx="2" fill="#ffb21e" stroke="#9a5d00"/><rect x="350" y="288" width="40" height="22" rx="2" fill="url(#gBox)" stroke="#555"/><text x="370" y="301" font-size="4" text-anchor="middle" fill="#333">SQ3</text>`;

    // --- панель: УПН кабеля + электромагнитный замок ---
    const lockOk = s.b < 0.5;
    o += `<g filter="url(#sh)"><path d="M18 204H150V236H176V316H18Z" fill="#f2f3f3" stroke="#a5a9ad"/></g>`;
    o += `<rect x="28" y="210" width="96" height="30" rx="3" fill="#1d1f22" stroke="#000"/>`;
    [0, 1, 2].forEach(i => o += `<path d="M${46 + i * 30} 216v18" stroke="#3b3f43" stroke-width="6" stroke-linecap="round"/><circle cx="${46 + i * 30}" cy="225" r="2" fill="${s.ds > 0.99 && s.b > 0.5 ? '#ff3b30' : '#401010'}"/>`);
    o += bolt(162, 250, 4);
    o += `<rect x="24" y="262" width="146" height="44" rx="2" fill="#e9ebee" stroke="#333" stroke-width=".8"/>`;
    o += `<circle cx="42" cy="276" r="4.5" fill="#e3001b" stroke="#600"/><text x="30" y="270" font-size="3.6" fill="#333">Деблок.</text>`;
    o += `<circle cx="42" cy="292" r="2.4" fill="${lockOk ? '#2cff6a' : '#203a28'}" ${lockOk ? 'filter="url(#glow)"' : ''}/><text x="48" y="294" font-size="3.4" fill="#333">${lockOk ? 'разрешено' : 'заблок.'}</text>`;
    o += `<text x="96" y="270" font-size="4.6" fill="#222" text-anchor="middle">Электромагнитный замок</text>`;
    o += `<rect x="64" y="279" width="60" height="4" fill="#222"/><rect x="${lockOk ? 98 : 66}" y="273" width="10" height="16" rx="1.5" fill="#111"/>`;
    o += `<circle cx="150" cy="284" r="7" fill="none" stroke="#222" stroke-width="1.2"/><path d="M150 277v7" stroke="#222" stroke-width="1.6"/>`;
    o += `<text x="138" y="300" font-size="3" fill="#444">для механической</text>`;

    // --- статус ---
    const txt = moving ? (c > 0.01 ? 'ВЗВОД ПРУЖИНЫ' : 'ПЕРЕКЛЮЧЕНИЕ') : s.ds > .99 ? 'QS ВКЛЮЧЕН' : s.ds < -.99 ? 'QS ЗАЗЕМЛЁН' : 'QS ОТКЛЮЧЕН';
    const tc = moving ? '#ffd400' : (Math.abs(s.ds) > .99 ? '#ff4040' : '#2cff6a');
    o += `<rect x="300" y="300" width="0" height="0"/>`;
    o += `<rect x="236" y="306" width="104" height="14" rx="2" fill="#0e1013" stroke="${tc}"/><text x="288" y="316" font-size="6.6" fill="${tc}" text-anchor="middle" font-weight="bold">${txt}</text>`;

    o += label(140, 80, 'Пружина взвода QS', 150, 58, L);
    o += label(186, 8, 'Защёлка', 196, 24, L);
    o += label(292, 64, 'Собачка взвода', 254, 28, L);
    o += label(408, 252, 'Мотор-редуктор', 400, 214, L);
    o += label(330, 168, 'Кулиса', 312, 186, L);
    o += label(296, 262, 'Указатель I / O / ⏚', 280, 236, L);
    o += label(180, 140, 'Микропереключатели', 183, 156, L);
    o += label(286, 100, 'Храповое колесо', RC[0] + 22, RC[1] + 24, L);
    o += `</g>`;
    return o;
  }
  // переключение QS: 0..0.7 мотор сжимает пружину, 0.7..0.82 пружина срабатывает и перебрасывает вал, далее возврат
  // переключение QS: 0..0.72 мотор взводит пружину храповиком, 0.72..0.76 защёлка, 0.76..0.84 пружина перебрасывает вал
  function dsMove(from, to, q, motor0 = 0) {
    const dir = Math.sign(to - from || 1);
    let th, pawl = 0, ecc = 180, latch = 0, c;
    if (q < 0.72) {
      const x = q / 0.72 * QS_STEPS, k = Math.floor(x), u = x - k;
      pawl = QS_PITCH * (1 - Math.cos(2 * Math.PI * u)) / 2;
      th = QS_TH0 + QS_PITCH * k + (u < 0.5 ? pawl : QS_PITCH); ecc = 180 + 360 * u; c = (th - QS_TH0) / (QS_TH1 - QS_TH0);
    } else if (q < 0.76) { th = QS_TH1; latch = ease((q - 0.72) / 0.04); c = 1; }
    else { const d = clamp((q - 0.76) / 0.08); th = QS_TH1 + (QS_TH0 + 360 - QS_TH1) * easeIn(d); latch = d < 1 ? 1 : 0; c = 1 - d; }
    const sn = clamp((q - 0.79) / 0.05);
    return { ds: from + (to - from) * easeIn(sn), dsTheta: th % 360, dsPawl: pawl, dsEcc: ecc, dsLatch: latch, dsCharge: c,
      dsMotor: motor0 + Math.min(q, 0.72) / 0.72 * 2400 * dir, dsMotorOn: q < 1 };
  }

  let CUR_THEME = 'dark';
  function render(s) {
    s = Object.assign({ t: 0, theta: TH1, pawl: 0, ecc: 180, motor: 0, motorOn: false, yc: false, yt: false, closeLatch: 0, tripLatch: 0,
      b: 0, chargedFlag: true, ds: 0, dsMotor: 0, dsMotorOn: false, labels: true, part: 'all', theme: 'dark' }, s);
    CUR_THEME = s.theme;
    s.voltage = s.b > 0.5 && s.ds > 0.99;
    s.dsText = s.dsMotorOn ? 'QS: ПЕРЕКЛ...' : s.ds > .99 ? 'QS: ВКЛЮЧЕН' : s.ds < -.99 ? 'QS: ЗАЗЕМЛЁН' : 'QS: ОТКЛЮЧЕН';
    let vb = '0 0 450 ' + (520 + DS_H), body;
    if (s.part === 'breaker') { vb = '0 0 450 520'; body = breakerDrive(s); }
    else if (s.part === 'closeup') { vb = '150 70 285 445'; body = breakerDrive(s); }
    else if (s.part === 'ds') { vb = '0 520 450 ' + DS_H; body = disconnectorDrive(s); }
    else body = breakerDrive(s) + disconnectorDrive(s);
    const [, , w, h] = vb.split(' ');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}" font-family="Arial, Helvetica, sans-serif">${DEFS(s.theme)}${body}</svg>`;
  }

  // ---------- кинематика ----------
  // p: 0..1 ход взвода
  function charging(p) {
    if (p >= 1) return { theta: TH1, pawl: 0, ecc: 180, chargedFlag: true };
    const x = p * STEPS, k = Math.floor(x), u = x - k;
    const pw = PITCH * (1 - Math.cos(2 * Math.PI * u)) / 2;
    const th = TH0 + PITCH * k + (u < 0.5 ? pw : PITCH);
    return { theta: th, pawl: pw, ecc: 180 + 360 * u, motor: p * STEPS * 360 * 3, motorOn: true, chargedFlag: false };
  }
  // включение: q 0..1 (0..0.35 срабатывание YC и защёлки, 0.35..1 разряд пружины)
  function closing(q) {
    const r = clamp(q / 0.35), d = clamp((q - 0.35) / 0.65);
    const th = TH1 + (TH0 + 360 - TH1) * easeIn(d) ;
    return { yc: q < 0.9, closeLatch: d < 1 ? ease(r) : 0, theta: th, b: ease(clamp((d - 0.72) / 0.28)), chargedFlag: false };
  }
  function tripping(q) {
    const r = clamp(q / 0.45), d = clamp((q - 0.45) / 0.55);
    return { yt: q < 0.9, tripLatch: d < 1 ? ease(r) : 0, b: 1 - easeIn(d) };
  }

  // Демо-сценарий (25 с, цикл)
  const SCENARIO = [
    { d: 1.0, k: 'idle' },
    { d: 3.0, k: 'ds', from: 0, to: 1 },
    { d: 1.0, k: 'idle' },
    { d: 0.9, k: 'close' },
    { d: 1.0, k: 'idle' },
    { d: 6.0, k: 'charge' },
    { d: 1.5, k: 'idle' },
    { d: 0.7, k: 'trip' },
    { d: 1.4, k: 'idle' },
    { d: 3.0, k: 'ds', from: 1, to: 0 },
    { d: 1.0, k: 'idle' },
    { d: 3.0, k: 'ds', from: 0, to: -1 },
    { d: 2.0, k: 'idle' },
    { d: 3.0, k: 'ds', from: -1, to: 0 },
    { d: 0.5, k: 'idle' }
  ];
  const SCEN_LEN = SCENARIO.reduce((a, b) => a + b.d, 0);

  function stateAt(t, labels = true) {
    t = ((t % SCEN_LEN) + SCEN_LEN) % SCEN_LEN;
    // накапливаем состояние по шагам
    let st = { theta: TH1, chargedFlag: true, b: 0, ds: 0, dsMotor: 0 }, acc = 0;
    let motorAcc = 0;
    for (const ph of SCENARIO) {
      const local = Math.min(t - acc, ph.d), q = local / ph.d;
      if (local < 0) break;
      const done = t - acc >= ph.d;
      let cur = {};
      if (ph.k === 'ds') {
        cur = dsMove(ph.from, ph.to, done ? 1 : q, st.dsMotor);
      } else if (ph.k === 'close') {
        cur = closing(done ? 1 : q); if (done) { cur.theta = TH0; cur.yc = false; }
      } else if (ph.k === 'charge') {
        cur = charging(done ? 1 : q); cur.motor = motorAcc + (done ? 1 : q) * STEPS * 1080;
        if (done) { motorAcc = cur.motor; cur.motorOn = false; }
      } else if (ph.k === 'trip') {
        cur = tripping(done ? 1 : q); if (done) cur.yt = false;
      }
      st = Object.assign({}, st, cur);
      if (done) { st.dsMotorOn = false; st.motorOn = false; st.yc = false; st.yt = false; st.closeLatch = 0; st.tripLatch = 0; st.pawl = 0; }
      acc += ph.d;
      if (!done) break;
    }
    st.t = t; st.labels = labels;
    return st;
  }

  const api = { dsMove, DS_H, render, stateAt, charging, closing, tripping, SCEN_LEN, TH0, TH1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Drive = api;
})(typeof window !== 'undefined' ? window : globalThis);
