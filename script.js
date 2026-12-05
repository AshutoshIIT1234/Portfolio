(function () {
  'use strict';

  var GITHUB_USER = 'AshutoshIIT1234';
  var EMAIL = 'ashutosh_2312res192@iitp.ac.in';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function $(selector, scope) { return (scope || document).querySelector(selector); }
  function $$(selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ───────────── Theme (circular reveal where supported) ───────────── */
  var themeToggle = $('#themeToggle');
  var themeMeta = $('meta[name="theme-color"]');
  var themeListeners = [];

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#0F0E0C' : '#F3F0E8');
    if (themeToggle) themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    themeListeners.forEach(function (fn) { fn(theme); });
  }

  function toggleTheme() {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', next); } catch (e) { /* storage unavailable */ }

    if (!document.startViewTransition || reduceMotion || !themeToggle) { applyTheme(next); return; }

    var rect = themeToggle.getBoundingClientRect();
    var x = rect.left + rect.width / 2;
    var y = rect.top + rect.height / 2;
    var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    var transition = document.startViewTransition(function () { applyTheme(next); });
    transition.ready.then(function () {
      root.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 700, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(function () { /* transition skipped */ });
  }

  applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  if (themeToggle) themeToggle.addEventListener('click', toggleTheme);

  /* ───────────── Toast ───────────── */
  var toastEl = $('#toast');
  var toastTimer = 0;
  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  function copyEmail() {
    var done = function () { toast('Email copied to clipboard'); };
    var fail = function () { toast(EMAIL); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(EMAIL).then(done, fail);
    } else { fail(); }
  }
  var copyBtn = $('#copyEmail');
  if (copyBtn) copyBtn.addEventListener('click', copyEmail);

  /* ───────────── Split text helpers ───────────── */
  function splitChars(el) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    var chars = [];
    nodes.forEach(function (node) {
      var frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        var word = document.createElement('span');
        word.className = 'word';
        Array.from(part).forEach(function (letter) {
          var ch = document.createElement('span');
          ch.className = 'ch';
          ch.textContent = letter;
          word.appendChild(ch);
          chars.push(ch);
        });
        frag.appendChild(word);
      });
      node.parentNode.replaceChild(frag, node);
    });
    return chars;
  }

  /* ───────────── Hero headline: letters react to the pointer ───────────── */
  var headline = (function () {
    var title = $('#heroTitle');
    if (!title) return { sweep: function () {} };

    var chars = [];
    $$('[data-split]', title).forEach(function (el) { chars = chars.concat(splitChars(el)); });
    chars.forEach(function (ch, i) { ch.style.setProperty('--i', i); });
    if (reduceMotion) return { sweep: function () {} };

    var variable = chars.map(function (ch) { return !!ch.closest('.line-1'); });
    var current = chars.map(function () { return 0; });
    var target = chars.map(function () { return 0; });
    var px = -9999, py = -9999, raf = 0, ghost = null;

    function frame(now) {
      raf = 0;
      var box = title.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) { px = py = -9999; ghost = null; }

      if (ghost) {
        var t = (now - ghost.start) / ghost.duration;
        if (t >= 1) { ghost = null; px = py = -9999; }
        else {
          var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          px = lerp(box.left - 80, box.right + 80, eased);
          py = box.top + box.height * (0.5 + Math.sin(t * Math.PI * 2) * 0.22);
        }
      }

      var radius = Math.max(150, window.innerWidth * 0.17);
      var active = !!ghost;
      var i, rect, distance;
      for (i = 0; i < chars.length; i++) {
        rect = chars[i].getBoundingClientRect();
        distance = Math.hypot(px - (rect.left + rect.width / 2), py - (rect.top + rect.height / 2));
        target[i] = distance < radius ? Math.pow(1 - distance / radius, 1.5) : 0;
      }
      for (i = 0; i < chars.length; i++) {
        current[i] = lerp(current[i], target[i], 0.16);
        if (Math.abs(current[i] - target[i]) > 0.003) active = true; else current[i] = target[i];
        chars[i].style.setProperty('--p', current[i].toFixed(3));
        if (variable[i]) {
          chars[i].style.fontVariationSettings = '"wght" ' + Math.round(800 - current[i] * 560) + ', "wdth" ' + (100 - current[i] * 14).toFixed(1);
        }
      }
      if (active) request();
    }
    function request() { if (!raf) raf = requestAnimationFrame(frame); }

    window.addEventListener('pointermove', function (event) {
      px = event.clientX; py = event.clientY; ghost = null; request();
    }, { passive: true });
    window.addEventListener('pointerup', function (event) {
      if (event.pointerType !== 'mouse') { px = py = -9999; request(); }
    }, { passive: true });
    document.addEventListener('mouseleave', function () { px = py = -9999; request(); });

    return {
      // A one-off pass across the headline so the effect shows without a mouse.
      sweep: function () { ghost = { start: performance.now(), duration: 1900 }; request(); }
    };
  })();

  /* ───────────── Hero canvas ─────────────
     A 3D relief map: a WebGL terrain mesh seen in perspective and drawn as
     contour lines, with the hills hiding whatever lies behind them. It drifts
     slowly toward the viewer, the camera leans with the pointer, a hill rises
     under it, and the highest ground is inked in the accent colour.
     Falls back to a 2D dot field where WebGL is unavailable. */
  (function () {
    var canvas = $('#heroCanvas');
    var hero = $('#hero');
    if (!canvas || !hero || !canvas.getContext) return;

    var pointer = { x: -9999, y: -9999, on: false };
    var visible = true;
    var wake = function () {};

    window.addEventListener('pointermove', function (event) {
      var rect = hero.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.on = pointer.y > -60 && pointer.y < rect.height + 60;
    }, { passive: true });
    window.addEventListener('pointerup', function (event) {
      if (event.pointerType !== 'mouse') pointer.on = false;
    }, { passive: true });
    document.addEventListener('mouseleave', function () { pointer.on = false; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) wake();
      }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) wake(); });

    function cssVar(name, fallback) {
      return getComputedStyle(root).getPropertyValue(name).trim() || fallback;
    }
    function toRgb(value) {
      var hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
      if (hex) {
        var h = hex[1];
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var n = parseInt(h, 16);
        return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
      }
      var parts = value.match(/[\d.]+/g);
      return parts && parts.length >= 3 ? [parts[0] / 255, parts[1] / 255, parts[2] / 255] : [0.5, 0.5, 0.5];
    }
    function watchSize(fn) {
      window.addEventListener('resize', fn);
      if ('ResizeObserver' in window) new ResizeObserver(fn).observe(hero);
    }

    /* The height field, shared by both shaders: the vertex shader lifts the
       mesh with it, the fragment shader re-evaluates it per pixel so the
       contour lines stay crisp however coarse the mesh is. */
    var TERRAIN = [
      'uniform float uTime;',
      'uniform vec3 uMouse;',   // x, z on the ground plane; third value = hover amount 0..1
      'float hash(vec2 p) {',
      '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
      '  p3 += dot(p3, p3.yzx + 33.33);',
      '  return fract((p3.x + p3.y) * p3.z);',
      '}',
      'float noise(vec2 p) {',
      '  vec2 i = floor(p);',
      '  vec2 f = fract(p);',
      '  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);',
      '  float a = hash(i);',
      '  float b = hash(i + vec2(1.0, 0.0));',
      '  float c = hash(i + vec2(0.0, 1.0));',
      '  float d = hash(i + vec2(1.0, 1.0));',
      '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
      '}',
      'float fbm(vec2 p) {',
      '  float v = 0.0;',
      '  float a = 0.5;',
      '  for (int i = 0; i < 4; i++) {',
      '    v += a * noise(p);',
      '    p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.02 + vec2(11.7, 5.3);',
      '    a *= 0.5;',
      '  }',
      '  return v;',
      '}',
      'float terrain(vec2 xz) {',
      // Sliding the noise along z makes the land drift toward the camera.
      '  vec2 c = xz * 0.42 + vec2(0.0, -uTime * 0.035);',
      '  vec2 q = vec2(fbm(c + vec2(1.7, 9.2)), fbm(c + vec2(8.3, 2.8)));',
      '  float f = fbm(c * 1.1 + 1.8 * q);',
      '  vec2 d = xz - uMouse.xy;',
      '  return f + uMouse.z * 0.16 * exp(-dot(d, d) * 2.2);',
      '}'
    ].join('\n');

    var VERT = [
      'precision highp float;',
      TERRAIN,
      'attribute vec2 aPos;',       // x: -1..1 across, y: 0..1 from near to far
      'uniform mat4 uViewProj;',
      'uniform vec4 uGround;',      // z near, z far, half-width near, half-width far
      'uniform float uRelief;',
      'varying vec2 vXZ;',
      'varying float vShade;',
      'varying float vFade;',
      'void main() {',
      '  float depth = pow(aPos.y, 1.25);',   // more rows close to the camera
      '  vec2 xz = vec2(aPos.x * mix(uGround.z, uGround.w, depth), mix(uGround.x, uGround.y, depth));',
      '  float h = terrain(xz);',
      '  float e = 0.06;',
      '  float hx = terrain(xz + vec2(e, 0.0)) - h;',
      '  float hz = terrain(xz + vec2(0.0, e)) - h;',
      '  vec3 n = normalize(vec3(-hx * uRelief, e, -hz * uRelief));',
      '  vShade = dot(n, normalize(vec3(-0.55, 0.62, 0.5)));',
      '  vXZ = xz;',
      // Fade into the paper toward the horizon and the side edges of the mesh.
      '  vFade = (1.0 - smoothstep(0.5, 1.0, depth)) * (1.0 - smoothstep(0.84, 1.0, abs(aPos.x)));',
      '  gl_Position = uViewProj * vec4(xz.x, (h - 0.47) * uRelief, xz.y, 1.0);',
      '}'
    ].join('\n');

    var FRAG = [
      '#extension GL_OES_standard_derivatives : enable',
      'precision highp float;',
      TERRAIN,
      'uniform vec2 uRes;',     // canvas size in device pixels
      'uniform float uPx;',     // device pixels per CSS pixel
      'uniform float uSolid;',  // 1 = fill the high ground, 0 = tint it
      'uniform vec3 uBg;',
      'uniform vec3 uInk;',
      'uniform vec3 uAccent;',
      'varying vec2 vXZ;',
      'varying float vShade;',
      'varying float vFade;',
      'void main() {',
      '  vec2 uv = gl_FragCoord.xy / uRes;',
      '  float v = terrain(vXZ) * 20.0;',
      '  float w = max(fwidth(v), 0.0001) * uPx;',
      '  float g = abs(fract(v - 0.5) - 0.5);',
      // Lines thin out instead of clotting where the slope is seen edge-on.
      '  float line = (1.0 - smoothstep(0.55, 1.5, g / w)) * (1.0 - smoothstep(0.16, 0.5, w));',
      '  float heavy = 1.0 - step(0.5, mod(floor(v + 0.5), 5.0));',
      // The high ground is only inked on the right, clear of the headline.
      '  float region = smoothstep(0.46, 0.84, uv.x) * smoothstep(0.0, 0.22, uv.y) * (1.0 - smoothstep(0.5, 0.72, uv.y));',
      '  float cut = mix(30.0, 10.4, region);',
      '  float peak = smoothstep(-w, w, v - cut);',
      '  float crest = smoothstep(-w, w, v - cut - 1.0);',
      '  vec2 d = vXZ - uMouse.xy;',
      '  float near = clamp(uMouse.z * exp(-dot(d, d) * 1.5) * 1.5, 0.0, 1.0);',
      '  float shadow = clamp(0.7 - vShade, 0.0, 1.0);',   // slopes turned away from the light
      '  vec3 col = mix(uBg, uInk, shadow * 0.13);',
      '  vec3 high = mix(uAccent, uInk, crest * 0.14 + shadow * 0.22);',
      '  col = mix(col, high, peak * mix(0.12, 1.0, uSolid));',
      '  vec3 lineCol = mix(mix(uInk, uAccent, near), mix(uAccent, uBg, uSolid), peak);',
      '  float lineA = mix(mix((0.15 + heavy * 0.17) * mix(0.72, 1.0, uSolid), 0.95, near), mix(0.85, 0.6, uSolid), peak);',
      '  col = mix(col, lineCol, line * lineA);',
      '  gl_FragColor = vec4(mix(uBg, col, vFade), 1.0);',
      '}'
    ].join('\n');

    function initTerrain() {
      var gl = null;
      try {
        gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true, stencil: false });
      } catch (e) { gl = null; }
      if (!gl || !gl.getExtension('OES_standard_derivatives')) return false;
      // Both shaders share uniforms, so the fragment shader must offer highp too.
      var precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!precision || !precision.precision) return false;

      var FOV = 38 * Math.PI / 180, TAN = Math.tan(FOV / 2);
      var TARGET = [0, 0, -0.4], EYE = [0, 2.6, 3.0];
      var RELIEF = 2.7;

      var uniforms = {};
      var indexCount = 0, meshKey = '';
      var width = 1, height = 1, aspect = 1, scale = 1, dolly = 1;
      var bg = [1, 1, 1];
      var raf = 0, last = 0, lost = false;
      var time = 37, hover = 0, sx = 0, sy = 0, hitX = 0, hitZ = 0;

      function compile(type, source) {
        var shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
        if (window.console) console.warn('Hero shader:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      function setup() {
        var vs = compile(gl.VERTEX_SHADER, VERT);
        var fs = compile(gl.FRAGMENT_SHADER, FRAG);
        if (!vs || !fs) return false;
        var program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          if (window.console) console.warn('Hero shader:', gl.getProgramInfoLog(program));
          return false;
        }
        gl.useProgram(program);

        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        var loc = gl.getAttribLocation(program, 'aPos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        meshKey = ''; // filled by buildMesh() on the first resize()

        ['uTime', 'uMouse', 'uViewProj', 'uGround', 'uRelief', 'uRes', 'uPx', 'uSolid', 'uBg', 'uInk', 'uAccent'].forEach(function (name) {
          uniforms[name] = gl.getUniformLocation(program, name);
        });
        gl.uniform1f(uniforms.uRelief, RELIEF);
        gl.enable(gl.DEPTH_TEST);
        return true;
      }
      // A flat grid; the vertex shader spreads it over the ground and lifts it.
      function buildMesh(cols, rows) {
        var key = cols + 'x' + rows;
        if (key === meshKey) return;
        meshKey = key;
        var verts = new Float32Array(cols * rows * 2);
        var indices = new Uint16Array((cols - 1) * (rows - 1) * 6);
        var c, r, v = 0, i = 0, a;
        for (r = 0; r < rows; r++) {
          for (c = 0; c < cols; c++) {
            verts[v++] = c / (cols - 1) * 2 - 1;
            verts[v++] = r / (rows - 1);
          }
        }
        for (r = 0; r < rows - 1; r++) {
          for (c = 0; c < cols - 1; c++) {
            a = r * cols + c;
            indices[i++] = a; indices[i++] = a + 1; indices[i++] = a + cols;
            indices[i++] = a + 1; indices[i++] = a + cols + 1; indices[i++] = a + cols;
          }
        }
        indexCount = indices.length;
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      }
      function readColors() {
        bg = toRgb(cssVar('--bg', '#f3f0e8'));
        gl.uniform3fv(uniforms.uBg, bg);
        gl.uniform3fv(uniforms.uInk, toRgb(cssVar('--ink', '#15140f')));
        gl.uniform3fv(uniforms.uAccent, toRgb(cssVar('--accent', '#e2401b')));
      }

      /* Camera: looks down the slope from above; offsets lean it with the pointer. */
      function camera(offsetX, offsetY) {
        var eye = [
          offsetX,
          TARGET[1] + (EYE[1] - TARGET[1]) * dolly + offsetY,
          TARGET[2] + (EYE[2] - TARGET[2]) * dolly
        ];
        var fx = TARGET[0] - eye[0], fy = TARGET[1] - eye[1], fz = TARGET[2] - eye[2];
        var fl = Math.sqrt(fx * fx + fy * fy + fz * fz);
        fx /= fl; fy /= fl; fz /= fl;
        // right = forward x up(0,1,0), up = right x forward
        var rx = -fz, rz = fx;
        var rl = Math.sqrt(rx * rx + rz * rz);
        rx /= rl; rz /= rl;
        var ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
        return { eye: eye, f: [fx, fy, fz], r: [rx, 0, rz], u: [ux, uy, uz] };
      }
      function viewProjection(cam) {
        var e = cam.eye, f = cam.f, r = cam.r, u = cam.u;
        var near = 0.1, far = 80;
        var py = 1 / TAN, px = py / aspect;
        var a = (far + near) / (near - far), b = 2 * far * near / (near - far);
        // projection * view, written out column by column
        var tx = -(r[0] * e[0] + r[1] * e[1] + r[2] * e[2]);
        var ty = -(u[0] * e[0] + u[1] * e[1] + u[2] * e[2]);
        var tz = f[0] * e[0] + f[1] * e[1] + f[2] * e[2];
        return new Float32Array([
          px * r[0], py * u[0], -a * f[0], f[0],
          px * r[1], py * u[1], -a * f[1], f[1],
          px * r[2], py * u[2], -a * f[2], f[2],
          px * tx, py * ty, a * tz + b, -tz
        ]);
      }
      // Where the view ray through a point on screen (-1..1) meets a horizontal plane.
      function groundHit(cam, nx, ny, planeY) {
        var kx = nx * TAN * aspect, ky = ny * TAN;
        var dx = cam.f[0] + cam.r[0] * kx + cam.u[0] * ky;
        var dy = cam.f[1] + cam.r[1] * kx + cam.u[1] * ky;
        var dz = cam.f[2] + cam.r[2] * kx + cam.u[2] * ky;
        if (dy > -0.03) return null;
        var t = (planeY - cam.eye[1]) / dy;
        return [cam.eye[0] + dx * t, cam.eye[2] + dz * t];
      }

      function resize() {
        var rect = hero.getBoundingClientRect();
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        aspect = width / height;
        dolly = clamp(1.5 / aspect, 1, 1.9); // pull back on tall, narrow screens
        scale = Math.min(window.devicePixelRatio || 1, 1.5);
        var budget = 2400000; // device pixels; keeps integrated GPUs comfortable
        if (width * height * scale * scale > budget) scale = Math.sqrt(budget / (width * height));
        var w = Math.round(width * scale), h = Math.round(height * scale);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uniforms.uRes, w, h);
        gl.uniform1f(uniforms.uPx, Math.max(1, scale));
        gl.uniform1f(uniforms.uSolid, width > 1080 ? 1 : 0);

        // Size the mesh to the patch of ground the camera can actually see.
        var cam = camera(0, 0);
        var reach = RELIEF * 0.3;
        var nearHit = groundHit(cam, 0, -1, reach);
        var farHit = groundHit(cam, 0, 1, 0);
        var zNear = (nearHit ? nearHit[1] : cam.eye[2]) + 0.6;
        // The far edge sits just past the top of the view, where the fog has closed in.
        var zFar = farHit ? zNear + (farHit[1] - zNear) * 1.22 : cam.eye[2] - 14 * dolly;
        // Tall screens see a long, narrow strip of land, so they get more rows than columns.
        if (aspect < 1) buildMesh(140, 300); else buildMesh(220, 190);
        var depthAt = function (z) { return -cam.eye[1] * cam.f[1] + (z - cam.eye[2]) * cam.f[2]; };
        gl.uniform4f(uniforms.uGround, zNear, zFar,
          depthAt(zNear) * TAN * aspect * 1.4 + 0.9 * dolly,
          depthAt(zFar) * TAN * aspect * 1.3 + 0.9 * dolly);
      }

      function render() {
        var sway = reduceMotion ? 0 : Math.sin(time * 0.13) * 0.2;
        var cam = camera((sx * 0.42 + sway) * dolly, sy * 0.28 * dolly);
        if (pointer.on && !reduceMotion) {
          var hit = groundHit(cam, clamp(pointer.x / width * 2 - 1, -1, 1), clamp(1 - pointer.y / height * 2, -1, 1), 0);
          if (hit) {
            if (hover < 0.02) { hitX = hit[0]; hitZ = hit[1]; }
            hitX = lerp(hitX, hit[0], 0.14);
            hitZ = lerp(hitZ, hit[1], 0.14);
          }
        }
        gl.uniform1f(uniforms.uTime, time);
        gl.uniform3f(uniforms.uMouse, hitX, hitZ, hover);
        gl.uniformMatrix4fv(uniforms.uViewProj, false, viewProjection(cam));
        gl.clearColor(bg[0], bg[1], bg[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
      }
      function frame(now) {
        raf = 0;
        if (lost) return;
        var dt = last ? Math.min(now - last, 80) : 16;
        last = now;
        if (!reduceMotion) time += dt / 1000;

        var active = pointer.on && !reduceMotion;
        sx = lerp(sx, active ? clamp(pointer.x / width * 2 - 1, -1, 1) : 0, 0.05);
        sy = lerp(sy, active ? clamp(1 - pointer.y / height * 2, -1, 1) : 0, 0.05);
        hover = lerp(hover, active ? 1 : 0, active ? 0.08 : 0.05);
        render();

        if (visible && !reduceMotion && !document.hidden) raf = requestAnimationFrame(frame);
        else last = 0;
      }
      function start() { if (!raf && !lost) raf = requestAnimationFrame(frame); }

      if (!setup()) return false;
      canvas.classList.add('is-gl');
      readColors();
      resize();
      themeListeners.push(function () { readColors(); start(); });
      watchSize(function () { resize(); start(); });
      canvas.addEventListener('webglcontextlost', function (event) {
        event.preventDefault();
        lost = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      });
      canvas.addEventListener('webglcontextrestored', function () {
        lost = false;
        if (setup()) { readColors(); resize(); start(); }
      });
      wake = start;
      start();

      return true;
    }

    /* 2D fallback: a dot field that parts around the pointer. */
    function initDots() {
      var ctx = canvas.getContext('2d');
      if (!ctx) return;
      var width = 0, height = 0, gap = 30, raf = 0;
      var sx = -9999, sy = -9999, ink = '#15140f', accent = '#e2401b';

      function readColors() {
        ink = cssVar('--ink', ink);
        accent = cssVar('--accent', accent);
      }
      function resize() {
        var rect = hero.getBoundingClientRect();
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = rect.width; height = rect.height;
        gap = width < 700 ? 24 : 30;
        var w = Math.round(width * dpr), h = Math.round(height * dpr);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function draw(now) {
        raf = 0;
        var t = now / 1000;
        var mx = pointer.on ? pointer.x : -9999, my = pointer.on ? pointer.y : -9999;
        if (sx < -999 && pointer.on) { sx = mx; sy = my; }
        sx = lerp(sx, mx, 0.14); sy = lerp(sy, my, 0.14);
        ctx.clearRect(0, 0, width, height);

        var reach = 170, hot = [];
        var cols = Math.ceil(width / gap) + 1, rows = Math.ceil(height / gap) + 1;
        var offsetX = (width - (cols - 1) * gap) / 2, offsetY = 14;
        var c, r, x, y, dx, dy, dist, force, wave, radius;

        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.2;
        ctx.beginPath();
        for (c = 0; c < cols; c++) {
          for (r = 0; r < rows; r++) {
            x = offsetX + c * gap; y = offsetY + r * gap;
            wave = Math.sin(x * 0.011 + y * 0.016 + t * 0.9) * 0.5 + 0.5;
            dx = x - sx; dy = y - sy;
            dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < reach) {
              force = Math.pow(1 - dist / reach, 2);
              hot.push(x + (dx / (dist || 1)) * force * 22, y + (dy / (dist || 1)) * force * 22, 1.1 + force * 3.2, force);
            } else {
              radius = 0.7 + wave * 0.9;
              ctx.moveTo(x + radius, y);
              ctx.arc(x, y, radius, 0, 6.2832);
            }
          }
        }
        ctx.fill();

        ctx.fillStyle = accent;
        for (c = 0; c < hot.length; c += 4) {
          ctx.globalAlpha = 0.25 + hot[c + 3] * 0.75;
          ctx.beginPath();
          ctx.arc(hot[c], hot[c + 1], hot[c + 2], 0, 6.2832);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (visible && !reduceMotion && !document.hidden) raf = requestAnimationFrame(draw);
      }
      function start() { if (!raf) raf = requestAnimationFrame(draw); }

      canvas.classList.remove('is-gl');
      readColors();
      resize();
      themeListeners.push(function () { readColors(); start(); });
      watchSize(function () { resize(); start(); });
      wake = start;
      start();
    }

    if (!initTerrain()) {
      // A failed WebGL attempt can leave the canvas unable to hand out a 2D context.
      if (!canvas.getContext('2d')) {
        var fresh = canvas.cloneNode(false);
        canvas.parentNode.replaceChild(fresh, canvas);
        canvas = fresh;
      }
      initDots();
    }
  })();

  /* ───────────── Intro ───────────── */
  function ready() {
    root.classList.remove('is-loading');
    root.classList.add('is-ready');
    setTimeout(headline.sweep, 1100);
  }

  (function () {
    var intro = $('#intro');
    if (!intro || !root.classList.contains('is-loading')) {
      if (intro) intro.remove();
      ready();
      return;
    }
    try { sessionStorage.setItem('intro', '1'); } catch (e) { /* storage unavailable */ }

    var num = $('#introNum');
    var started = performance.now();
    var duration = 1250;
    var finished = false;

    function finish() {
      if (finished) return;
      finished = true;
      if (num) num.textContent = '100';
      intro.classList.add('is-done');
      setTimeout(ready, 280);
      setTimeout(function () { intro.remove(); }, 1300);
    }
    function frame(now) {
      if (finished) return;
      var progress = clamp((now - started) / duration, 0, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      if (num) num.textContent = String(Math.round(eased * 100)).padStart(3, '0');
      if (progress < 1) requestAnimationFrame(frame); else setTimeout(finish, 160);
    }
    requestAnimationFrame(frame);
    setTimeout(finish, 3200); // never trap the page behind the intro
  })();

  window.__siteReady = true;

  /* ───────────── Cursor follower ───────────── */
  (function () {
    var cursor = $('#cursor');
    var label = $('#cursorLabel');
    if (!cursor || !finePointer || reduceMotion) return;
    var x = 0, y = 0, tx = 0, ty = 0, raf = 0, shown = false;

    function frame() {
      raf = 0;
      x = lerp(x, tx, 0.22); y = lerp(y, ty, 0.22);
      cursor.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      if (Math.abs(x - tx) > 0.2 || Math.abs(y - ty) > 0.2) raf = requestAnimationFrame(frame);
    }
    window.addEventListener('pointermove', function (event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      tx = event.clientX; ty = event.clientY;
      if (!shown) { shown = true; x = tx; y = ty; cursor.classList.add('is-on'); }
      var el = event.target && event.target.closest ? event.target : null;
      var labelled = el && el.closest('[data-cursor]');
      if (labelled) {
        label.textContent = labelled.getAttribute('data-cursor');
        cursor.classList.add('is-label');
        cursor.classList.remove('is-link');
      } else {
        cursor.classList.remove('is-label');
        cursor.classList.toggle('is-link', !!(el && el.closest('a, button, .gh-grid i')));
      }
      if (!raf) raf = requestAnimationFrame(frame);
    }, { passive: true });
    document.addEventListener('mouseleave', function () { cursor.classList.remove('is-on'); shown = false; });
  })();

  /* ───────────── Magnetic buttons + tilting illustrations ───────────── */
  if (finePointer && !reduceMotion) {
    $$('.magnetic').forEach(function (el) {
      el.addEventListener('pointermove', function (event) {
        var rect = el.getBoundingClientRect();
        var dx = event.clientX - (rect.left + rect.width / 2);
        var dy = event.clientY - (rect.top + rect.height / 2);
        el.style.transform = 'translate(' + (dx * 0.28).toFixed(1) + 'px,' + (dy * 0.38).toFixed(1) + 'px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });

    $$('.viz').forEach(function (viz) {
      var inner = $('.viz-tilt', viz);
      if (!inner) return;
      viz.addEventListener('pointermove', function (event) {
        var rect = viz.getBoundingClientRect();
        var nx = (event.clientX - rect.left) / rect.width - 0.5;
        var ny = (event.clientY - rect.top) / rect.height - 0.5;
        inner.style.setProperty('--ry', (nx * 16).toFixed(2) + 'deg');
        inner.style.setProperty('--rx', (-ny * 14).toFixed(2) + 'deg');
      });
      viz.addEventListener('pointerleave', function () {
        inner.style.setProperty('--ry', '0deg');
        inner.style.setProperty('--rx', '0deg');
      });
    });
  }

  /* ───────────── Illustration sequencer ─────────────
     Each .viz[data-steps] plays through its steps while on screen; elements
     with data-at="n" switch on at step n, then the loop holds and restarts. */
  $$('.viz[data-steps]').forEach(function (viz) {
    var steps = parseInt(viz.getAttribute('data-steps'), 10) || 0;
    var parts = $$('[data-at]', viz).map(function (el) {
      return { el: el, at: parseInt(el.getAttribute('data-at'), 10) };
    });
    var step = 0, timer = 0, running = false;

    function render() {
      parts.forEach(function (part) { part.el.classList.toggle('on', step >= part.at); });
    }
    function next() {
      if (!running) return;
      if (step >= steps) { step = 0; render(); timer = setTimeout(next, 900); return; }
      step += 1; render();
      timer = setTimeout(next, step >= steps ? 2800 : 1050);
    }
    if (reduceMotion || !('IntersectionObserver' in window)) { step = steps; render(); return; }

    new IntersectionObserver(function (entries) {
      var onScreen = entries[0].isIntersecting;
      if (onScreen && !running) { running = true; timer = setTimeout(next, 500); }
      else if (!onScreen && running) { running = false; clearTimeout(timer); }
    }, { threshold: 0.35 }).observe(viz);
  });

  /* ───────────── Scroll-linked motion ───────────── */
  var header = $('.site-header');
  var progressBar = $('#progress');
  var stamp = $('#stamp');
  var scardInners = $$('.scard-inner');
  var manifesto = $('#manifesto');
  var manifestoWords = [];

  if (manifesto && !reduceMotion) {
    var words = manifesto.textContent.trim().split(/\s+/);
    manifesto.textContent = '';
    words.forEach(function (word, i) {
      var span = document.createElement('span');
      span.className = 'w' + (i >= words.length - 6 ? ' hot' : '');
      span.textContent = word;
      manifesto.appendChild(span);
      if (i < words.length - 1) manifesto.appendChild(document.createTextNode(' '));
      manifestoWords.push(span);
    });
  }

  // Pin the project cards into a stack only when each one fits on screen.
  var scards = $('#scards');
  var stacked = false;
  function updateStack() {
    if (!scards) return;
    var fits = !reduceMotion && window.innerWidth > 900 && scardInners.every(function (inner) {
      return inner.offsetHeight <= window.innerHeight - 140;
    });
    stacked = fits;
    scards.classList.toggle('is-stacked', fits);
    if (!fits) {
      scardInners.forEach(function (inner) {
        inner.style.setProperty('--s', '1');
        inner.style.setProperty('--dim', '0');
      });
    }
  }
  updateStack();
  window.addEventListener('resize', updateStack);
  window.addEventListener('load', updateStack);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateStack);

  var lastY = window.scrollY, velocity = 0, direction = 1, scrollRaf = 0;

  function onScrollFrame() {
    scrollRaf = 0;
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var delta = y - lastY;
    lastY = y;
    if (delta !== 0) { direction = delta > 0 ? 1 : -1; velocity = clamp(Math.abs(delta), 0, 80); }

    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (progressBar) progressBar.style.setProperty('--sp', max > 0 ? (y / max).toFixed(4) : '0');
    if (stamp && !reduceMotion) stamp.style.setProperty('--sr', (y * 0.18).toFixed(1) + 'deg');

    // Stacked cards: each card settles back as the next one slides over it.
    if (stacked && scardInners.length > 1) {
      scardInners.forEach(function (inner, i) {
        var nextInner = scardInners[i + 1];
        if (!nextInner) return;
        var rect = inner.parentNode.getBoundingClientRect();
        var nextRect = nextInner.parentNode.getBoundingClientRect();
        var covered = clamp((rect.bottom - nextRect.top) / rect.height, 0, 1);
        inner.style.setProperty('--s', (1 - covered * 0.07).toFixed(4));
        inner.style.setProperty('--dim', (covered * 0.55).toFixed(3));
      });
    }

    // Manifesto: words light up as the paragraph crosses the viewport.
    if (manifestoWords.length) {
      var box = manifesto.getBoundingClientRect();
      var start = window.innerHeight * 0.82, end = window.innerHeight * 0.3;
      var progress = clamp((start - box.top) / (start - end + box.height * 0.6), 0, 1);
      var lit = Math.round(progress * manifestoWords.length);
      manifestoWords.forEach(function (span, i) { span.classList.toggle('lit', i < lit); });
    }
  }
  function onScroll() { if (!scrollRaf) scrollRaf = requestAnimationFrame(onScrollFrame); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScrollFrame();

  // Ribbons: each drifts its own way; scrolling speeds them up and flips them.
  (function () {
    var tracks = $$('[data-marquee]').map(function (el) {
      return { el: el, dir: parseFloat(el.getAttribute('data-marquee')) || 1, offset: 0, half: 0 };
    });
    if (!tracks.length || reduceMotion) return;

    var bands = tracks[0].el.closest('.bands') || tracks[0].el.parentNode;
    var on = true, last = 0, raf = 0;

    function measure() { tracks.forEach(function (track) { track.half = track.el.scrollWidth / 2; }); }
    function frame(now) {
      raf = 0;
      if (!on || document.hidden) { last = 0; return; }
      var dt = last ? Math.min(now - last, 50) : 16;
      last = now;
      velocity *= 0.92;
      tracks.forEach(function (track) {
        var heading = track.dir * direction;
        track.offset -= heading * (0.045 + velocity * 0.03) * dt;
        if (track.half > 0) {
          while (track.offset <= -track.half) track.offset += track.half;
          while (track.offset > 0) track.offset -= track.half;
        }
        track.el.style.transform = 'translate3d(' + track.offset.toFixed(1) + 'px,0,0) skewX(' + (-heading * velocity * 0.12).toFixed(2) + 'deg)';
      });
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf) raf = requestAnimationFrame(frame); }

    measure();
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        on = entries[0].isIntersecting;
        if (on) start();
      }).observe(bands);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && on) start(); });
    start();
  })();

  /* ───────────── Mobile menu ───────────── */
  var menuToggle = $('#menuToggle');
  var nav = $('#nav');
  function setMenu(open) {
    if (!menuToggle || !nav) return;
    nav.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  if (menuToggle && nav) {
    menuToggle.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
    nav.addEventListener('click', function (event) { if (event.target.closest('a')) setMenu(false); });
  }

  /* ───────────── Local time in India ───────────── */
  var clock = $('#clock');
  if (clock) {
    var formatter = null;
    try {
      formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
    } catch (e) { /* older browser */ }
    var tick = function () { if (formatter) clock.textContent = formatter.format(new Date()); };
    tick();
    setInterval(tick, 20000);
  }

  /* ───────────── Count-up numbers ───────────── */
  function countUp(el) {
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var started = null;
    if (reduceMotion) return;
    el.setAttribute('data-counting', '1');
    function frame(now) {
      var target = parseFloat(el.getAttribute('data-count'));
      if (started === null) started = now;
      var progress = Math.min((now - started) / 1400, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = (target * eased).toFixed(decimals);
      if (progress < 1) requestAnimationFrame(frame);
      else { el.textContent = target.toFixed(decimals); el.removeAttribute('data-counting'); }
    }
    el.textContent = (0).toFixed(decimals);
    requestAnimationFrame(frame);
  }

  /* ───────────── Scroll reveal ───────────── */
  var revealEls = $$('[data-reveal]');
  function reveal(el) {
    if (el.classList.contains('is-in')) return;
    el.classList.add('is-in');
    $$('[data-count]', el).forEach(countUp);
  }
  if ('IntersectionObserver' in window && !reduceMotion) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { reveal(entry.target); revealObserver.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    revealEls.forEach(function (el) { revealObserver.observe(el); });

    window.addEventListener('load', function () {
      setTimeout(function () {
        revealEls.forEach(function (el) {
          var rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight && rect.bottom > 0) reveal(el);
        });
      }, 900);
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ───────────── Active nav link ───────────── */
  var navLinks = nav ? $$('a[href^="#"]', nav) : [];
  var sections = navLinks.map(function (link) { return $(link.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (link) {
          link.classList.toggle('is-active', link.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (section) { navObserver.observe(section); });
  }

  /* ───────────── GitHub: contribution heatmap + live numbers ─────────────
     Renders a snapshot immediately, then swaps in live data if the public
     endpoints answer. Nothing breaks if they do not. */
  (function () {
    var grid = $('#ghGrid');
    if (!grid) return;
    var SNAPSHOT = {
      start: '2025-11-30',
      levels: '00120112100100101101111011111110000001111010112101111111232022134310111114111100112000110022021124111241211121142111111112112111111211111111111131101011112110121011111011211230111011101111111110011110111111100000111111111011000011111111111000000001101101000001100100001000000000000010000000000000000000000000000000000000000000000000000000000000000001100000000000000000000'
    };
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    function label(date, count) {
      var parts = date.split('-');
      var day = months[parseInt(parts[1], 10) - 1] + ' ' + parseInt(parts[2], 10) + ', ' + parts[0];
      if (count === null) return day;
      return (count === 0 ? 'No' : count) + ' contribution' + (count === 1 ? '' : 's') + ' on ' + day;
    }
    function render(days) {
      var frag = document.createDocumentFragment();
      var lead = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
      var i, cell;
      for (i = 0; i < lead; i++) {
        cell = document.createElement('i');
        cell.style.visibility = 'hidden';
        frag.appendChild(cell);
      }
      days.forEach(function (day, index) {
        cell = document.createElement('i');
        cell.setAttribute('data-l', day.level);
        cell.style.setProperty('--c', Math.floor((index + lead) / 7));
        cell.title = label(day.date, day.count);
        frag.appendChild(cell);
      });
      grid.textContent = '';
      grid.appendChild(frag);
      var scroller = $('#ghScroll');
      if (scroller) scroller.scrollLeft = scroller.scrollWidth;
    }
    function setLive(name, value) {
      $$('[data-live="' + name + '"]').forEach(function (el) {
        el.setAttribute('data-count', value);
        if (!el.hasAttribute('data-counting')) el.textContent = String(value);
      });
    }

    var first = new Date(SNAPSHOT.start + 'T00:00:00Z');
    render(SNAPSHOT.levels.split('').map(function (level, i) {
      var date = new Date(first.getTime() + i * 86400000).toISOString().slice(0, 10);
      return { date: date, level: level, count: null };
    }));

    if (!window.fetch) return;
    fetch('https://github-contributions-api.jogruber.de/v4/' + GITHUB_USER + '?y=last')
      .then(function (response) { return response.ok ? response.json() : Promise.reject(); })
      .then(function (data) {
        var days = data && data.contributions;
        if (!days || !days.length) return;
        var gh = $('#gh');
        if (gh) gh.classList.add('no-anim');
        render(days);
        var total = data.total && data.total.lastYear != null
          ? data.total.lastYear
          : days.reduce(function (sum, day) { return sum + day.count; }, 0);
        var active = days.filter(function (day) { return day.count > 0; }).length;
        $('#ghTotal').textContent = total;
        $('#ghDays').textContent = active;
        setLive('contrib', total);
        var badge = $('#ghLive');
        if (badge) { badge.classList.add('is-live'); badge.lastChild.textContent = 'live'; }
      })
      .catch(function () { /* keep the snapshot */ });

    fetch('https://api.github.com/users/' + GITHUB_USER)
      .then(function (response) { return response.ok ? response.json() : Promise.reject(); })
      .then(function (user) { if (user && typeof user.public_repos === 'number') setLive('repos', user.public_repos); })
      .catch(function () { /* keep the static number */ });
  })();

  /* ───────────── Command palette ───────────── */
  (function () {
    var palette = $('#palette');
    var input = $('#paletteInput');
    var list = $('#paletteList');
    var opener = $('#paletteOpen');
    var hint = $('#kbdHint');
    if (!palette || !input || !list) return;

    var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
    if (hint) hint.textContent = isMac ? '⌘ K' : 'Ctrl K';

    function go(hash) { return function () { var el = $(hash); if (el) el.scrollIntoView(); }; }
    function open(url) { return function () { window.open(url, '_blank', 'noopener'); }; }

    var commands = [
      { label: 'Work', hint: 'Section', run: go('#work') },
      { label: 'Experience', hint: 'Section', run: go('#experience') },
      { label: 'About and stack', hint: 'Section', run: go('#about') },
      { label: 'Recognition', hint: 'Section', run: go('#recognition') },
      { label: 'Writing', hint: 'Section', run: go('#writing') },
      { label: 'Contact', hint: 'Section', run: go('#contact') },
      { label: 'Take the voyage, the story version', hint: 'Page', run: function () { window.location.href = './'; } },
      { label: 'Copy email address', hint: 'Action', run: copyEmail },
      { label: 'Switch colour theme', hint: 'Action', run: toggleTheme },
      { label: 'Open résumé', hint: 'Link', run: open('Ashutosh_Resume.pdf') },
      { label: 'GitHub profile', hint: 'Link', run: open('https://github.com/' + GITHUB_USER) },
      { label: 'LinkedIn profile', hint: 'Link', run: open('https://www.linkedin.com/in/ashutosh-tripathi-dev/') },
      { label: 'Learnivo AI, live product', hint: 'Project', run: open('https://vasudev-sahayak-dev.vercel.app/') },
      { label: 'Tracketask, live product', hint: 'Project', run: open('https://tracketask.com/') },
      { label: 'Medication Proctor write-up', hint: 'Project', run: open('https://medium.com/@tripathiashu342/the-ai-proctor-how-i-built-a-real-time-surgical-guardian-for-the-vision-agents-hackathon-b7f8bee330a4') }
    ];
    var matches = commands, selected = 0, returnFocus = null;

    function render() {
      list.textContent = '';
      if (!matches.length) {
        var empty = document.createElement('li');
        empty.className = 'palette-empty';
        empty.textContent = 'Nothing matches that.';
        list.appendChild(empty);
        return;
      }
      matches.forEach(function (command, i) {
        var item = document.createElement('li');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(i === selected));
        var name = document.createElement('span');
        name.textContent = command.label;
        var kind = document.createElement('small');
        kind.textContent = command.hint;
        item.appendChild(name);
        item.appendChild(kind);
        item.addEventListener('click', function () { run(i); });
        item.addEventListener('pointermove', function () {
          if (selected !== i) { selected = i; render(); }
        });
        list.appendChild(item);
      });
      var current = list.children[selected];
      if (current && current.scrollIntoView) current.scrollIntoView({ block: 'nearest' });
    }
    function filter() {
      var query = input.value.trim().toLowerCase();
      matches = commands.filter(function (command) {
        return !query || (command.label + ' ' + command.hint).toLowerCase().indexOf(query) !== -1;
      });
      if (query) {
        // Commands that start with the query come before ones that merely contain it.
        var starts = function (command) { return command.label.toLowerCase().indexOf(query) === 0 ? 0 : 1; };
        matches = matches.slice().sort(function (a, b) { return starts(a) - starts(b); });
      }
      selected = 0;
      render();
    }
    function show() {
      if (!palette.hidden) return;
      returnFocus = document.activeElement;
      palette.hidden = false;
      input.value = '';
      filter();
      input.focus();
    }
    function hide() {
      if (palette.hidden) return;
      palette.hidden = true;
      if (returnFocus && returnFocus.focus) returnFocus.focus();
    }
    function run(index) {
      var command = matches[index];
      if (!command) return;
      hide();
      command.run();
    }

    if (opener) opener.addEventListener('click', show);
    input.addEventListener('input', filter);
    palette.addEventListener('click', function (event) {
      if (event.target.hasAttribute('data-close')) hide();
    });
    document.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        if (palette.hidden) show(); else hide();
        return;
      }
      if (event.key === 'Escape') { setMenu(false); hide(); return; }
      if (palette.hidden) return;
      if (event.key === 'ArrowDown') { event.preventDefault(); selected = (selected + 1) % Math.max(matches.length, 1); render(); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); selected = (selected - 1 + matches.length) % Math.max(matches.length, 1); render(); }
      else if (event.key === 'Enter') { event.preventDefault(); run(selected); }
      else if (event.key === 'Tab') { event.preventDefault(); input.focus(); }
    });
  })();

  /* ───────────── Scramble-in labels ─────────────
     The small mono labels decode themselves the first time they scroll in. */
  (function () {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>_';

    function scramble(node) {
      var original = node.nodeValue;
      var duration = 380 + Math.min(original.length, 32) * 16;
      var started = 0, lastSwap = 0, done = false;

      function finish() {
        if (done) return;
        done = true;
        node.nodeValue = original;
      }
      function frame(now) {
        if (done) return;
        if (!started) started = now;
        var progress = clamp((now - started) / duration, 0, 1);
        if (progress >= 1) { finish(); return; }
        if (now - lastSwap > 45) {
          lastSwap = now;
          var settled = Math.floor(progress * original.length);
          var out = '';
          for (var i = 0; i < original.length; i++) {
            var ch = original.charAt(i);
            out += i < settled || !/[A-Za-z0-9]/.test(ch) ? ch : GLYPHS.charAt(Math.floor(Math.random() * GLYPHS.length));
          }
          node.nodeValue = out;
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      setTimeout(finish, duration + 800); // never leave a label scrambled
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        // Direct text only, so nested badges and hints are left alone.
        Array.prototype.forEach.call(entry.target.childNodes, function (node) {
          if (node.nodeType === 3 && /\S/.test(node.nodeValue)) scramble(node);
        });
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.6 });
    $$('.section-label, .index-title, .list-title').forEach(function (el) { observer.observe(el); });
  })();

  /* ───────────── Skill pile ─────────────
     The stack list turns into a small physics box: the pills drop in, settle,
     and can be picked up and thrown. If Matter.js cannot load (offline or
     blocked) or motion is reduced, it stays an ordinary wrapped list. */
  (function () {
    var wrap = $('#skills');
    var pile = $('#pile');
    var resetBtn = $('#pileReset');
    if (!wrap || !pile || reduceMotion || !('IntersectionObserver' in window)) return;

    var MATTER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js';
    var MATTER_SRI = 'sha512-0z8URjGET6GWnS1xcgiLBZBzoaS8BNlKayfZyQNKz4IRp+s7CKXx0yz7Eco2+TcwoeMBa5KMwmTX7Kus7Fa5Uw==';
    var STEP = 1000 / 60;
    var items = $$('li', pile);
    var hint = $('.pile-hint', wrap);
    var state = null, visible = false, requested = false, stale = false;
    var raf = 0, lastTick = 0, acc = 0, builtWidth = 0, resizeTimer = 0;

    if (hint && !finePointer) hint.textContent = '· tap to shake it up';

    function loadMatter() {
      if (requested) return;
      requested = true;
      if (window.Matter) { onReady(); return; }
      var script = document.createElement('script');
      script.src = MATTER_SRC;
      script.integrity = MATTER_SRI;
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.onload = onReady;
      document.head.appendChild(script);
    }
    function onReady() {
      if (!window.Matter) return;
      // Pill sizes depend on the webfont, so wait for it before measuring.
      var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      fonts.then(function () {
        stale = true;
        if (visible) build();
      });
    }

    function teardown() {
      if (!state) return;
      var M = window.Matter;
      if (state.mouse) {
        pile.removeEventListener('mousemove', state.mouse.mousemove);
        pile.removeEventListener('mousedown', state.mouse.mousedown);
        pile.removeEventListener('mouseup', state.mouse.mouseup);
      }
      M.Composite.clear(state.engine.world, false);
      M.Engine.clear(state.engine);
      state = null;
    }

    function build() {
      var M = window.Matter;
      if (!M) return;
      teardown();
      stale = false;

      // Measure the pills while they are still laid out as a list.
      wrap.classList.remove('is-live');
      pile.classList.remove('is-live');
      pile.style.height = '';
      items.forEach(function (li) { li.style.transform = ''; });
      var sizes = items.map(function (li) { return { w: li.offsetWidth, h: li.offsetHeight }; });
      var area = sizes.reduce(function (sum, size) { return sum + size.w * size.h; }, 0);

      wrap.classList.add('is-live');
      pile.classList.add('is-live');
      var W = pile.clientWidth;
      // Tall enough that the settled pile fills roughly the bottom half.
      pile.style.height = Math.round(clamp(area / W * 2.3, 380, 620)) + 'px';
      var H = pile.clientHeight;
      builtWidth = W;

      var engine = M.Engine.create();
      engine.gravity.y = 1.15;

      var T = 240, top = -2200;
      var wall = { isStatic: true, friction: 0.6, restitution: 0.2 };
      M.Composite.add(engine.world, [
        M.Bodies.rectangle(W / 2, H + T / 2, W + T * 2, T, wall),
        M.Bodies.rectangle(-T / 2, (H + top) / 2, T, H - top + T * 2, wall),
        M.Bodies.rectangle(W + T / 2, (H + top) / 2, T, H - top + T * 2, wall),
        M.Bodies.rectangle(W / 2, top - T / 2, W + T * 2, T, wall)
      ]);

      // Drop the pills in a shuffled order, one after another.
      var order = items.map(function (item, i) { return i; }).sort(function () { return Math.random() - 0.5; });
      var bodies = [];
      order.forEach(function (index, n) {
        var size = sizes[index];
        var x = size.w / 2 + 10 + Math.random() * Math.max(1, W - size.w - 20);
        var y = -50 - n * 56 - Math.random() * 24;
        bodies[index] = M.Bodies.rectangle(x, y, size.w, size.h, {
          chamfer: { radius: Math.max(2, size.h / 2 - 1) },
          restitution: 0.34,
          friction: 0.45,
          frictionAir: 0.014,
          angle: (Math.random() - 0.5) * 1.1
        });
      });
      M.Composite.add(engine.world, bodies);

      var mouse = null;
      if (finePointer) {
        mouse = M.Mouse.create(pile);
        // Matter also binds wheel and touch handlers, which would block page scrolling.
        ['mousewheel', 'DOMMouseScroll', 'wheel'].forEach(function (type) {
          pile.removeEventListener(type, mouse.mousewheel);
        });
        pile.removeEventListener('touchmove', mouse.mousemove);
        pile.removeEventListener('touchstart', mouse.mousedown);
        pile.removeEventListener('touchend', mouse.mouseup);
        M.Composite.add(engine.world, M.MouseConstraint.create(engine, {
          mouse: mouse,
          constraint: { stiffness: 0.16, damping: 0.1, render: { visible: false } }
        }));
      }

      state = { engine: engine, bodies: bodies, sizes: sizes, mouse: mouse, width: W, height: H };
      if (resetBtn) resetBtn.hidden = false;
      paint();
      run();
    }

    function paint() {
      var M = window.Matter;
      var bodies = state.bodies, sizes = state.sizes;
      for (var i = 0; i < bodies.length; i++) {
        var body = bodies[i];
        var pos = body.position;
        // Anything that escapes the box is dropped back in from the top.
        if (!(pos.y < state.height + 200) || !(pos.x > -200 && pos.x < state.width + 200)) {
          M.Body.setPosition(body, { x: state.width / 2, y: -80 });
          M.Body.setVelocity(body, { x: 0, y: 0 });
        }
        items[i].style.transform = 'translate3d(' + (pos.x - sizes[i].w / 2).toFixed(1) + 'px,' +
          (pos.y - sizes[i].h / 2).toFixed(1) + 'px,0) rotate(' + body.angle.toFixed(3) + 'rad)';
      }
    }
    function tick(now) {
      raf = 0;
      if (!state || !visible || document.hidden) return;
      var dt = lastTick ? Math.min(now - lastTick, 100) : STEP;
      lastTick = now;
      acc += dt;
      // Fixed steps keep the simulation the same speed on any refresh rate.
      var steps = 0;
      while (acc >= STEP && steps < 4) {
        window.Matter.Engine.update(state.engine, STEP);
        acc -= STEP;
        steps += 1;
      }
      if (steps === 4) acc = 0;
      paint();
      raf = requestAnimationFrame(tick);
    }
    function run() {
      if (!state || raf) return;
      lastTick = 0;
      raf = requestAnimationFrame(tick);
    }

    function release(event) { if (state && state.mouse) state.mouse.mouseup(event); }
    window.addEventListener('mouseup', release);
    pile.addEventListener('mouseleave', release);

    // Touch screens: a tap knocks the nearby pills into the air.
    pile.addEventListener('click', function (event) {
      if (!state || finePointer) return;
      var M = window.Matter;
      var rect = pile.getBoundingClientRect();
      var x = event.clientX - rect.left, y = event.clientY - rect.top;
      state.bodies.forEach(function (body) {
        var dx = body.position.x - x, dy = body.position.y - y;
        var dist = Math.max(40, Math.sqrt(dx * dx + dy * dy));
        var power = clamp(200 / dist, 0, 1.6);
        M.Body.setVelocity(body, { x: body.velocity.x + (dx / dist) * power * 8, y: body.velocity.y - power * 11 });
        M.Body.setAngularVelocity(body, body.angularVelocity + (Math.random() - 0.5) * 0.3 * power);
      });
      run();
    });

    if (resetBtn) resetBtn.addEventListener('click', function () { if (window.Matter) build(); });

    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!state || pile.clientWidth === builtWidth) return;
        if (visible) build(); else stale = true;
      }, 250);
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) run(); });

    // Fetch the library a little before the pile scrolls in, drop when it is on screen.
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) loadMatter();
    }, { rootMargin: '800px 0px' }).observe(wrap);

    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (!visible) return;
      if (stale && window.Matter) build(); else run();
    }, { threshold: 0.2 }).observe(pile);
  })();

  /* ───────────── Footer year ───────────── */
  var year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
