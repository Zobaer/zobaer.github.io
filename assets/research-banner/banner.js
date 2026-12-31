/* Research page banner. Scan frames, AI outlines and measurements come from the
   public single-patient demo (psma-pet-dashboard); banner-data.json holds the outlines
   for 90 viewing angles, one example lesion and the matched lesion pairs. */
(function () {
  var root = document.querySelector('.rb'); if (!root) return;
  var base = root.getAttribute('data-src'), $ = function (s) { return root.querySelector(s); };
  var LOOP = 21, SPIN = 16, LINE = '#ff8a5c';
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var D, scans = {}, lut, t = 0, last = 0, playing = !still, visible = true, raf = 0;
  var steps = root.querySelectorAll('.rb-steps li');
  var clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var ease = function (x) { x = clamp(x); return x * x * (3 - 2 * x); };

  // uptake (stored as the square root of SUV, 0 to 50) -> navy, blue, white
  function makeLut() {
    lut = new Uint8ClampedArray(1024);
    var stops = [[0, 4, 32, 63], [.10, 13, 66, 118], [.32, 45, 127, 196], [.62, 150, 206, 246], [1, 255, 255, 255]];
    for (var v = 0; v < 256; v++) {
      var suv = 50 * Math.pow(v / 255, 2), x = Math.pow(Math.min(1, suv / 14), .62), i = 1;
      while (i < 4 && x > stops[i][0]) i++;
      var a = stops[i - 1], b = stops[i], f = (x - a[0]) / (b[0] - a[0]);
      for (var c = 0; c < 3; c++) lut[v * 4 + c] = a[c + 1] + f * (b[c + 1] - a[c + 1]);
      lut[v * 4 + 3] = 255;
    }
  }
  function colour(img) {
    var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    var im = x.getImageData(0, 0, c.width, c.height), p = im.data;
    for (var i = 0; i < p.length; i += 4) { var v = p[i] * 4; p[i] = lut[v]; p[i + 1] = lut[v + 1]; p[i + 2] = lut[v + 2]; }
    x.putImageData(im, 0, 0); return c;
  }
  function load(k) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { scans[k] = { sheet: colour(im), paths: [] }; ok(); }; im.onerror = no; im.src = base + k + '.webp'; });
  }
  function outline(k, f) {
    var s = scans[k]; if (s.paths[f]) return s.paths[f];
    var p = new Path2D(); D.c[k][f].forEach(function (a) {
      var x = a[0], y = a[1]; p.moveTo(x / 5, y / 5);
      for (var i = 2; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; p.lineTo(x / 5, y / 5); } p.closePath(); });
    return (s.paths[f] = p);
  }
  function fit(cv) {
    var r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return r;
  }
  function body(k, a, sweep, fade, ring) {
    var cv = $('[data-body=' + k + ']'), r = fit(cv), x = cv.getContext('2d'), W = D.w, H = D.h, s = cv.width / W;
    var f = ((a % D.n) + D.n) % D.n, f0 = Math.floor(f), f1 = (f0 + 1) % D.n, m = f - f0, sh = scans[k].sheet;
    x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    [[f0, 1], [f1, m]].forEach(function (q) { x.globalAlpha = q[1];
      x.drawImage(sh, (q[0] % D.cols) * W + .5, Math.floor(q[0] / D.cols) * H + .5, W - 1, H - 1, 0, 0, cv.width, cv.height); });
    x.setTransform(s, 0, 0, s, 0, 0);
    if (fade > 0) {
      x.save(); x.beginPath(); x.rect(0, 0, W, H * sweep); x.clip();
      var p = outline(k, m < .5 ? f0 : f1);
      x.globalAlpha = .28 * fade; x.fillStyle = LINE; x.fill(p);
      x.globalAlpha = fade; x.strokeStyle = LINE; x.lineWidth = 1.35 * r / s; x.lineJoin = 'round'; x.stroke(p); x.restore();
    }
    if (sweep > 0 && sweep < 1) {
      var y = H * sweep, g = x.createLinearGradient(0, y - 34, 0, y);
      g.addColorStop(0, 'rgba(140,200,255,0)'); g.addColorStop(1, 'rgba(140,200,255,.30)');
      x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, y - 34, W, 34); x.fillStyle = '#d6ecff'; x.fillRect(0, y, W, 1);
    }
    if (ring > 0) {
      var L = D.les[k], th = 2 * Math.PI * f / D.n, px = W / 2 + L.x * Math.cos(th) + L.y * Math.sin(th);
      x.globalAlpha = ring; x.strokeStyle = '#fff'; x.lineWidth = 1.6 * r / s; x.beginPath(); x.arc(px, L.z + .5, 11 + 10 * (1 - ring), 0, 7); x.stroke();
    }
    x.globalAlpha = 1;
  }
  // one axial slice through the example lesion, one square per voxel
  function patch(k, show) {
    var cv = $('[data-patch=' + k + ']'), r = fit(cv), x = cv.getContext('2d'), n = 15, L = D.les[k], s = cv.width / n, i;
    for (i = 0; i < n * n; i++) { var v = L.pet[i] * 4; x.fillStyle = 'rgb(' + lut[v] + ',' + lut[v + 1] + ',' + lut[v + 2] + ')';
      x.fillRect(Math.floor(i % n * s), Math.floor(Math.floor(i / n) * s), Math.ceil(s), Math.ceil(s)); }
    x.globalAlpha = show; x.strokeStyle = LINE; x.lineWidth = 2 * r; x.lineCap = 'square'; x.beginPath();
    var at = function (c, q) { return c >= 0 && q >= 0 && c < n && q < n && L.m[q * n + c]; };
    for (i = 0; i < n * n; i++) { var c = i % n, q = (i - c) / n; if (!L.m[i]) continue;
      if (!at(c, q - 1)) { x.moveTo(c * s, q * s); x.lineTo(c * s + s, q * s); } if (!at(c, q + 1)) { x.moveTo(c * s, q * s + s); x.lineTo(c * s + s, q * s + s); }
      if (!at(c - 1, q)) { x.moveTo(c * s, q * s); x.lineTo(c * s, q * s + s); } if (!at(c + 1, q)) { x.moveTo(c * s + s, q * s); x.lineTo(c * s + s, q * s + s); } }
    x.stroke(); x.globalAlpha = 1;
  }
  function plot(g) {
    var cv = $('.rb-plot'); if (!cv.clientWidth) return;
    var r = fit(cv), x = cv.getContext('2d'), w = cv.width / r, h = cv.height / r, l = 40, b = 38, M = 12;
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
    var X = function (v) { return l + v / M * (w - l - 8); }, Y = function (v) { return h - b - v / M * (h - b - 8); };
    x.font = '12.5px ' + getComputedStyle(root).fontFamily; x.fillStyle = '#c3d6ea'; x.strokeStyle = '#1d4a7a'; x.lineWidth = 1;
    [0, 5, 10].forEach(function (v) { x.beginPath(); x.moveTo(l, Y(v)); x.lineTo(w - 8, Y(v)); x.stroke();
      x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(v, l - 7, Y(v)); x.textAlign = 'center'; x.textBaseline = 'top'; x.fillText(v, X(v), h - b + 5); });
    x.fillText('Test', l + (w - l - 8) / 2, h - 15);
    x.save(); x.translate(9, 8 + (h - b - 8) / 2); x.rotate(-Math.PI / 2); x.textBaseline = 'middle'; x.fillText('Retest', 0, 0); x.restore();
    x.strokeStyle = '#8fb4d8'; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(M), Y(M)); x.stroke(); x.setLineDash([]);
    D.pairs.forEach(function (p, i) { var q = ease(g * (D.pairs.length + 8) / 8 - i / 8); if (!q) return;
      x.globalAlpha = q * .9; x.fillStyle = LINE; x.beginPath(); x.arc(X(p[0]), Y(p[1]), 3.4 + 4 * (1 - q), 0, 7); x.fill(); x.globalAlpha = 1; });
  }
  function draw() {
    var end = 1 - ease((t - (LOOP - .9)) / .9), a = t / SPIN * D.n + (draw.turn || 0);
    if (still) { end = 1; a = 0; }
    var u = still ? 20 : t, sweep = clamp((u - .6) / 4.6), meas = ease((u - 6) / 1.4) * end, rep = clamp((u - 12) / 4.5);
    body('test', a, sweep, end, meas); body('retest', a, sweep, end, meas);
    patch('test', meas); patch('retest', meas);
    root.querySelectorAll('.rb-pair i').forEach(function (n) { n.style.opacity = .25 + .75 * meas; });
    plot(end < 1 ? rep * end : rep);
    var on = u < 6 ? 0 : u < 12 ? 1 : 2; steps.forEach(function (li, i) { li.classList.toggle('on', !still && i === on); });
  }
  function tick(now) {
    raf = 0; if (!playing || !visible) return;
    var dt = Math.min(.1, (now - last) / 1000 || 0); last = now; t += dt;
    if (t >= LOOP) { draw.turn = ((draw.turn || 0) + LOOP / SPIN * D.n) % D.n; t -= LOOP; }
    draw(); raf = requestAnimationFrame(tick);
  }
  function go() { if (D && playing && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function ui() { root.classList.toggle('paused', !playing); btn.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation'); }
  var btn = $('.rb-toggle');
  btn.addEventListener('click', function () { playing = !playing; still = false; ui(); go(); });
  ui();
  makeLut();
  Promise.all([fetch(base + 'banner-data.json').then(function (r) { return r.json(); }).then(function (d) { D = d; }), load('test'), load('retest')]).then(function () {
    draw(); go(); root.rbSeek = function (s) { playing = false; ui(); t = s; draw(); };
    new ResizeObserver(function () { draw(); }).observe(root);
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; go(); }).observe(root);
  });
})();
