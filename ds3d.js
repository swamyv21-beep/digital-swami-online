/* DS3D — Shared offline Three.js r169 3D scene & PBR material engine for Digital Swami Online */
(function (global) {
  'use strict';

  function loadThree() {
    if (global.THREE) return Promise.resolve(global.THREE);
    if (global.__threeLoadP) return global.__threeLoadP;
    global.__threeLoadP = new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = './three.r169.min.js';
      s.async = true;
      s.onload = function () {
        if (global.THREE) resolve(global.THREE);
        else { global.__threeLoadP = null; reject(new Error('THREE missing after loading local bundle')); }
      };
      s.onerror = function () {
        global.__threeLoadP = null;
        reject(new Error('Failed to load local three.r169.min.js'));
      };
      document.head.appendChild(s);
    });
    return global.__threeLoadP;
  }

  function mkRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeCanvasTex(THREE, w, h, draw, repX, repY, isColor) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (repX > 1 || repY > 1) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repX, repY);
    }
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function buildEnv(THREE, pmrem, day) {
    const ec = document.createElement('canvas');
    ec.width = 256;
    ec.height = 128;
    const x = ec.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    if (day) {
      g.addColorStop(0, '#4e91cb');
      g.addColorStop(0.45, '#d8eef7');
      g.addColorStop(0.55, '#c9a675');
      g.addColorStop(1, '#3b2b1a');
    } else {
      g.addColorStop(0, '#081720');
      g.addColorStop(0.42, '#16383a');
      g.addColorStop(0.52, '#d88c48');
      g.addColorStop(1, '#120d08');
    }
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 128);
    const sg = x.createRadialGradient(184, 34, 2, 184, 34, 28);
    sg.addColorStop(0, '#fffce8');
    sg.addColorStop(0.4, 'rgba(255,232,164,0.58)');
    sg.addColorStop(1, 'rgba(255,200,110,0)');
    x.fillStyle = sg;
    x.fillRect(0, 0, 256, 128);
    const equ = new THREE.CanvasTexture(ec);
    equ.mapping = THREE.EquirectangularReflectionMapping;
    equ.colorSpace = THREE.SRGBColorSpace;
    const rt = pmrem.fromEquirectangular(equ);
    equ.dispose();
    return rt;
  }

  function makeWoodTex(THREE, baseHex, seed) {
    const r = mkRng(seed || 123);
    const c = new THREE.Color(baseHex || 0x6e4124);
    const br = Math.round(c.r * 255), bg = Math.round(c.g * 255), bb = Math.round(c.b * 255);
    return makeCanvasTex(THREE, 256, 256, function (x, w, h) {
      x.fillStyle = 'rgb(' + br + ',' + bg + ',' + bb + ')';
      x.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        const v = Math.sin(y * 0.16) * 14 + Math.sin(y * 0.04) * 18 + (r() - 0.5) * 10;
        const rr = Math.max(0, Math.min(255, Math.round(br + v)));
        const gg = Math.max(0, Math.min(255, Math.round(bg + v * 0.65)));
        const b2 = Math.max(0, Math.min(255, Math.round(bb + v * 0.42)));
        x.fillStyle = 'rgb(' + rr + ',' + gg + ',' + b2 + ')';
        x.fillRect(0, y, w, 1);
      }
    }, 1, 1, true);
  }

  function makeFeltTex(THREE) {
    const r = mkRng(444);
    return makeCanvasTex(THREE, 256, 256, function (x, w, h) {
      x.fillStyle = '#185c38';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) {
        x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
        x.fillRect(r() * w, r() * h, 2, 2);
      }
    }, 2, 2, true);
  }

  function makeStoneTex(THREE, baseHex) {
    const r = mkRng(666);
    const c = new THREE.Color(baseHex || 0x8e7960);
    const br = Math.round(c.r * 255), bg = Math.round(c.g * 255), bb = Math.round(c.b * 255);
    return makeCanvasTex(THREE, 256, 256, function (x, w, h) {
      x.fillStyle = 'rgb(' + br + ',' + bg + ',' + bb + ')';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const v = (r() - 0.5) * 38;
        x.fillStyle = 'rgba(' + Math.max(0, Math.min(255, Math.round(br + v))) + ',' +
          Math.max(0, Math.min(255, Math.round(bg + v))) + ',' +
          Math.max(0, Math.min(255, Math.round(bb + v))) + ',0.35)';
        x.fillRect(r() * w, r() * h, 2 + r() * 4, 2 + r() * 4);
      }
    }, 2, 2, true);
  }

  function makeWaterTex(THREE) {
    const r = mkRng(999);
    return makeCanvasTex(THREE, 256, 256, function (x, w, h) {
      x.fillStyle = '#808080';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const px = r() * w, py = r() * h, rw = 14 + r() * 28, rh = 3 + r() * 5;
        const v = r() > 0.5 ? 200 : 60;
        x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.35)';
        x.beginPath();
        x.ellipse(px, py, rw, rh, 0, 0, Math.PI * 2);
        x.fill();
      }
    }, 4, 4, false);
  }

  function makeCarromFaceTex(THREE) {
    return makeCanvasTex(THREE, 512, 512, function (x, w, h) {
      x.fillStyle = '#e7c994';
      x.fillRect(0, 0, w, h);
      // subtle wood grain
      const r = mkRng(321);
      for (let y = 0; y < h; y += 2) {
        x.fillStyle = r() > 0.5 ? 'rgba(130,86,36,0.045)' : 'rgba(255,245,214,0.05)';
        x.fillRect(0, y, w, 2);
      }
      // Corner pockets
      [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(function (pt) {
        x.fillStyle = '#18100a';
        x.beginPath();
        x.arc(pt[0], pt[1], 24, 0, Math.PI * 2);
        x.fill();
      });
      // Baselines
      x.strokeStyle = '#2d1c12';
      x.lineWidth = 3;
      const b = 82, l = 104;
      [[l, b, w - l, b], [l, h - b, w - l, h - b], [b, l, b, h - l], [w - b, l, w - b, h - l]].forEach(function (ln) {
        x.beginPath();
        x.moveTo(ln[0], ln[1]);
        x.lineTo(ln[2], ln[3]);
        x.stroke();
      });
      [[l, b], [w - l, b], [l, h - b], [w - l, h - b], [b, l], [b, h - l], [w - b, l], [w - b, h - l]].forEach(function (pt) {
        x.fillStyle = '#b91c1c';
        x.beginPath();
        x.arc(pt[0], pt[1], 11, 0, Math.PI * 2);
        x.fill();
      });
      // Diagonal arrows
      x.strokeStyle = '#3b2416';
      x.lineWidth = 2.5;
      [[185, 185, 62, 62], [w - 185, 185, w - 62, 62], [185, h - 185, 62, h - 62], [w - 185, h - 185, w - 62, h - 62]].forEach(function (a) {
        x.beginPath();
        x.moveTo(a[0], a[1]);
        x.lineTo(a[2], a[3]);
        x.stroke();
      });
      // Center mandala
      const cx = w / 2, cy = h / 2;
      x.strokeStyle = '#8b1d1d';
      x.lineWidth = 4;
      x.beginPath();
      x.arc(cx, cy, 62, 0, Math.PI * 2);
      x.stroke();
      x.strokeStyle = '#1f2937';
      x.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        x.beginPath();
        x.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
        x.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58);
        x.stroke();
      }
      x.fillStyle = '#b91c1c';
      x.beginPath();
      x.arc(cx, cy, 18, 0, Math.PI * 2);
      x.fill();
    }, 1, 1, true);
  }

  function createCore(THREE, canvas, opts) {
    opts = opts || {};
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    const maxDpr = Math.min(global.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(maxDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = opts.exposure || 1.08;
    renderer.shadowMap.enabled = opts.shadows !== false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    let envRT = null;

    const scene = new THREE.Scene();
    const camPos = opts.camPos || [0, 6.2, 5.2];
    const lookAt = opts.lookAt || [0, 0, 0];
    const baseFov = opts.fov || 38;
    const camera = new THREE.PerspectiveCamera(baseFov, 1.5, 0.1, 80);
    camera.position.set(camPos[0], camPos[1], camPos[2]);
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);

    const hemi = new THREE.HemisphereLight(0xfff1d6, 0x2c1f15, 0.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2cc, 1.7);
    sun.position.set(5, 8, 4.5);
    if (opts.shadows !== false) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      const sd = opts.shadowSpan || 5.2;
      sun.shadow.camera.left = -sd;
      sun.shadow.camera.right = sd;
      sun.shadow.camera.top = sd;
      sun.shadow.camera.bottom = -sd;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 26;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x88c9b8, 0.55);
    rim.position.set(-4.5, 4.5, -4);
    scene.add(rim);

    const isDay = function () { return document.documentElement.getAttribute('data-theme') === 'day'; };
    function syncTheme() {
      const day = isDay();
      if (envRT) envRT.dispose();
      envRT = buildEnv(THREE, pmrem, day);
      scene.environment = envRT.texture;
      hemi.intensity = day ? 1.12 : 0.78;
      sun.intensity = day ? 2.05 : 1.55;
      renderer.toneMappingExposure = (opts.exposure || 1.08) + (day ? 0.02 : 0);
      if (opts.onTheme) opts.onTheme(day);
    }
    syncTheme();

    const prmMQ = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reduced = !!(prmMQ && prmMQ.matches);
    function onPrmChange(e) {
      reduced = !!e.matches;
      if (reduced && rafId) { cancelAnimationFrame(rafId); rafId = 0; renderOnce(0); }
      else if (!reduced && !disposed && !document.hidden && !rafId && frameFn) rafId = requestAnimationFrame(tick);
    }
    if (prmMQ && prmMQ.addEventListener) prmMQ.addEventListener('change', onPrmChange);

    function resize() {
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 220;
      renderer.setSize(w, h, false);
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      camera.fov = aspect < 1.05 ? Math.min(62, baseFov + (1.05 - aspect) * 28) : baseFov;
      camera.updateProjectionMatrix();
    }
    resize();
    global.addEventListener('resize', resize);

    let rafId = 0, disposed = false, px = 0, py = 0, pulseT = 0, frameFn = null;
    const disposeHooks = [];
    const t0 = performance.now();

    function onPtrMove(e) {
      const r = canvas.getBoundingClientRect();
      px = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5);
      py = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5);
    }
    canvas.addEventListener('pointermove', onPtrMove, { passive: true });

    function onCtxLost(e) {
      e.preventDefault();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }
    function onCtxRestored() {
      if (!disposed && !document.hidden && !rafId && frameFn) {
        renderOnce((performance.now() - t0) * 0.001);
        if (!reduced) rafId = requestAnimationFrame(tick);
      }
    }
    canvas.addEventListener('webglcontextlost', onCtxLost);
    canvas.addEventListener('webglcontextrestored', onCtxRestored);

    const themeObs = new MutationObserver(function () {
      syncTheme();
      if (reduced && !disposed) renderOnce(0);
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    function onVis() {
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      } else if (!disposed && !reduced && !rafId && frameFn) {
        rafId = requestAnimationFrame(tick);
      }
    }
    document.addEventListener('visibilitychange', onVis);

    function renderOnce(t) {
      if (frameFn) frameFn(t, { px: px, py: py, reduced: reduced, pulseT: pulseT });
      renderer.render(scene, camera);
    }

    function tick(now) {
      if (disposed || document.hidden) { rafId = 0; return; }
      renderOnce((now - t0) * 0.001);
      if (!reduced) rafId = requestAnimationFrame(tick);
      else rafId = 0;
    }

    function start(fn) {
      frameFn = fn;
      renderOnce(0);
      if (!reduced && !document.hidden && !rafId) rafId = requestAnimationFrame(tick);
    }

    function pulse() {
      pulseT = performance.now();
      if (reduced && !disposed) renderOnce((performance.now() - t0) * 0.001);
    }

    function onDispose(fn) { if (typeof fn === 'function') disposeHooks.push(fn); }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      disposeHooks.forEach(function (fn) { try { fn(); } catch (e) {} });
      disposeHooks.length = 0;
      themeObs.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      global.removeEventListener('resize', resize);
      if (prmMQ && prmMQ.removeEventListener) prmMQ.removeEventListener('change', onPrmChange);
      canvas.removeEventListener('pointermove', onPtrMove);
      canvas.removeEventListener('webglcontextlost', onCtxLost);
      canvas.removeEventListener('webglcontextrestored', onCtxRestored);
      const seen = new Set();
      scene.traverse(function (o) {
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        ms.forEach(function (m) {
          if (!m || seen.has(m)) return;
          seen.add(m);
          ['map', 'bumpMap', 'normalMap', 'roughnessMap'].forEach(function (k) {
            if (m[k] && !seen.has(m[k])) { seen.add(m[k]); m[k].dispose(); }
          });
          m.dispose();
        });
      });
      if (envRT) envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    }

    return {
      THREE: THREE, scene: scene, camera: camera, renderer: renderer,
      hemi: hemi, sun: sun, rim: rim, isDay: isDay,
      start: start, renderOnce: renderOnce, pulse: pulse, onDispose: onDispose, dispose: dispose,
      getStats: function () {
        return {
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          dpr: renderer.getPixelRatio()
        };
      }
    };
  }

  /* ============================================================
     SPECIALIZED 3D SCENE BUILDERS FOR EVERY DIGITAL SWAMI GAME
     ============================================================ */

  // 1. CHESS — 3D Staunton walnut/ivory board + cached shared geometries (zero GPU leak)
  function createChessGeoCache(THREE) {
    const mkLathe = function (pts) {
      return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 16);
    };
    return {
      p: mkLathe([[0.01, 0], [0.22, 0], [0.20, 0.06], [0.12, 0.14], [0.09, 0.34], [0.14, 0.38], [0.08, 0.42], [0.12, 0.50], [0.01, 0.57]]),
      r: mkLathe([[0.01, 0], [0.25, 0], [0.22, 0.08], [0.16, 0.16], [0.15, 0.48], [0.22, 0.55], [0.22, 0.66], [0.15, 0.66], [0.01, 0.60]]),
      b: mkLathe([[0.01, 0], [0.24, 0], [0.21, 0.07], [0.13, 0.16], [0.10, 0.44], [0.16, 0.58], [0.11, 0.72], [0.05, 0.80], [0.01, 0.82]]),
      nBase: mkLathe([[0.01, 0], [0.24, 0], [0.21, 0.07], [0.14, 0.16], [0.12, 0.24], [0.01, 0.24]]),
      nNeck: new THREE.BoxGeometry(0.16, 0.38, 0.24),
      nHead: new THREE.BoxGeometry(0.15, 0.18, 0.34),
      q: mkLathe([[0.01, 0], [0.27, 0], [0.24, 0.08], [0.15, 0.18], [0.11, 0.54], [0.19, 0.66], [0.14, 0.78], [0.17, 0.86], [0.06, 0.90], [0.01, 0.96]]),
      k: mkLathe([[0.01, 0], [0.28, 0], [0.25, 0.08], [0.16, 0.18], [0.12, 0.58], [0.20, 0.70], [0.15, 0.82], [0.18, 0.90], [0.06, 0.94], [0.01, 0.94]]),
      kV: new THREE.BoxGeometry(0.055, 0.22, 0.055),
      kH: new THREE.BoxGeometry(0.17, 0.05, 0.055)
    };
  }

  function buildChessPiece(THREE, type, mat, cache) {
    const g = new THREE.Group();
    const addM = function (geo) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    if (type === 'p') addM(cache.p);
    else if (type === 'r') addM(cache.r);
    else if (type === 'b') addM(cache.b);
    else if (type === 'n') {
      addM(cache.nBase);
      const neck = addM(cache.nNeck); neck.position.set(0, 0.40, 0); neck.rotation.x = -0.18;
      const head = addM(cache.nHead); head.position.set(0, 0.58, 0.08); head.rotation.x = 0.26;
    } else if (type === 'q') addM(cache.q);
    else {
      addM(cache.k);
      const cv = addM(cache.kV); cv.position.y = 1.03;
      const ch = addM(cache.kH); ch.position.y = 1.05;
    }
    return g;
  }

  function mountChess(THREE, canvas, getState, onSq) {
    const core = createCore(THREE, canvas, { camPos: [0, 8.8, 7.6], lookAt: [0, 0.1, 0], fov: 38, shadowSpan: 6.4 });
    if (!core) return null;
    const { scene, camera } = core;
    const geoCache = createChessGeoCache(THREE);
    core.onDispose(function () { Object.keys(geoCache).forEach(function (k) { geoCache[k].dispose(); }); });
    const grp = new THREE.Group();
    const walnut = new THREE.MeshPhysicalMaterial({ map: makeWoodTex(THREE, 0x4b2a17, 11), roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.24 });
    const maple = new THREE.MeshPhysicalMaterial({ map: makeWoodTex(THREE, 0xe8d5b0, 22), roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.26 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xecc157, metalness: 0.94, roughness: 0.22, envMapIntensity: 1.5 });
    const ivory = new THREE.MeshPhysicalMaterial({ color: 0xf6ebd4, roughness: 0.16, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 1.25 });
    const ebony = new THREE.MeshPhysicalMaterial({ color: 0x261d18, roughness: 0.18, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 1.35 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.36, 6.2), walnut);
    frame.position.y = -0.20; frame.receiveShadow = true; frame.castShadow = true; grp.add(frame);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(6.32, 0.08, 6.32), brass);
    rim.position.y = -0.02; grp.add(rim);

    const sqGeo = new THREE.BoxGeometry(0.7, 0.06, 0.7);
    const ringGeo = new THREE.TorusGeometry(0.28, 0.026, 8, 24);
    const tgtMat = new THREE.MeshBasicMaterial({ color: 0x42e88c });
    const selMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
    const hits = [], rings = [];
    for (let r = 0; r < 8; r++) {
      rings[r] = [];
      for (let c = 0; c < 8; c++) {
        const m = new THREE.Mesh(sqGeo, (r + c) % 2 === 0 ? maple : walnut);
        m.position.set((c - 3.5) * 0.7, 0.01, (r - 3.5) * 0.7);
        m.receiveShadow = true;
        m.userData = { r: r, c: c };
        grp.add(m);
        hits.push(m);
        const rg = new THREE.Mesh(ringGeo, tgtMat);
        rg.rotation.x = Math.PI / 2;
        rg.position.set((c - 3.5) * 0.7, 0.055, (r - 3.5) * 0.7);
        rg.visible = false;
        grp.add(rg);
        rings[r][c] = rg;
      }
    }
    const pieceLayer = new THREE.Group();
    grp.add(pieceLayer);
    scene.add(grp);

    let lastSig = '';
    function syncPieces() {
      const st = getState();
      if (!st || !st.b) return;
      const sig = JSON.stringify([st.b, st.sel, st.tgts, st.flip]);
      if (sig === lastSig) return;
      lastSig = sig;
      while (pieceLayer.children.length) pieceLayer.remove(pieceLayer.children[0]);
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dr = st.flip ? 7 - r : r, dc = st.flip ? 7 - c : c;
          const p = st.b[dr * 8 + dc];
          const rg = rings[r][c];
          const isSel = st.sel === (dr * 8 + dc);
          const isTgt = st.tgts && st.tgts.indexOf(dr * 8 + dc) >= 0;
          rg.visible = isSel || isTgt;
          if (rg.visible) rg.material = isSel ? selMat : tgtMat;
          if (p) {
            const isW = p === p.toUpperCase();
            const type = p.toLowerCase();
            const mesh = buildChessPiece(THREE, type, isW ? ivory : ebony, geoCache);
            mesh.position.set((c - 3.5) * 0.7, isSel ? 0.24 : 0.04, (r - 3.5) * 0.7);
            if (!isW) mesh.rotation.y = Math.PI;
            pieceLayer.add(mesh);
          }
        }
      }
    }

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    function onDown(e) {
      if (!onSq) return;
      const rect = canvas.getBoundingClientRect();
      ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const h = ray.intersectObjects(hits, false);
      if (h.length) {
        const st = getState();
        const dr = st && st.flip ? 7 - h[0].object.userData.r : h[0].object.userData.r;
        const dc = st && st.flip ? 7 - h[0].object.userData.c : h[0].object.userData.c;
        onSq(dr * 8 + dc);
      }
    }
    canvas.addEventListener('pointerdown', onDown);
    core.onDispose(function () { canvas.removeEventListener('pointerdown', onDown); });

    core.start(function (t, info) {
      syncPieces();
      if (!info.reduced) {
        grp.rotation.y += (info.px * 0.16 - grp.rotation.y) * 0.06;
        grp.rotation.x += (info.py * 0.08 - grp.rotation.x) * 0.06;
      }
    });

    return core;
  }

  // 2. CARROM — 3D lacquered birch board synced live with 2D CR physics
  function mountCarrom(THREE, canvas, getState) {
    const core = createCore(THREE, canvas, { camPos: [0, 7.2, 4.2], lookAt: [0, 0, 0], fov: 38, shadowSpan: 5 });
    if (!core) return null;
    const { scene } = core;
    const grp = new THREE.Group();
    const frameMat = new THREE.MeshPhysicalMaterial({ map: makeWoodTex(THREE, 0x3b1f10, 55), roughness: 0.34, clearcoat: 0.5 });
    const faceMat = new THREE.MeshPhysicalMaterial({ map: makeCarromFaceTex(THREE), roughness: 0.18, clearcoat: 0.72, clearcoatRoughness: 0.14 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xecc157, metalness: 0.94, roughness: 0.22, envMapIntensity: 1.5 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 5.2), frameMat);
    base.position.y = -0.14; base.receiveShadow = true; base.castShadow = true; grp.add(base);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), faceMat);
    face.rotation.x = -Math.PI / 2; face.position.y = 0.0; face.receiveShadow = true; grp.add(face);
    // 4 raised rails
    [[0, 2.38, 5.2, 0.44], [0, -2.38, 5.2, 0.44], [2.38, 0, 0.44, 4.4], [-2.38, 0, 0.44, 4.4]].forEach(function (r) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r[2], 0.22, r[3]), frameMat);
      m.position.set(r[0], 0.08, r[1]); m.castShadow = true; m.receiveShadow = true; grp.add(m);
    });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(5.28, 0.04, 5.28), brass);
    rim.position.y = -0.02; grp.add(rim);

    const coinGeo = new THREE.CylinderGeometry(0.102, 0.102, 0.09, 22);
    const stGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.1, 24);
    const mats = [
      new THREE.MeshPhysicalMaterial({ color: 0xf4ead2, roughness: 0.2, clearcoat: 0.8 }),
      new THREE.MeshPhysicalMaterial({ color: 0x221b17, roughness: 0.22, clearcoat: 0.8 }),
      new THREE.MeshPhysicalMaterial({ color: 0xc81e1e, roughness: 0.16, clearcoat: 0.9 }),
      new THREE.MeshPhysicalMaterial({ color: 0xecc157, metalness: 0.85, roughness: 0.18, clearcoat: 0.9, envMapIntensity: 1.6 })
    ];
    const pool = [];
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(coinGeo, mats[0]);
      m.castShadow = true; m.visible = false; grp.add(m); pool.push(m);
    }
    const striker = new THREE.Mesh(stGeo, mats[3]);
    striker.castShadow = true; striker.visible = false; grp.add(striker);
    scene.add(grp);

    const to3d = function (v) { return ((v / 400) - 0.5) * 4.2; };
    core.start(function (t, info) {
      const st = getState();
      if (st && st.coins) {
        for (let i = 0; i < pool.length; i++) {
          const c = st.coins[i];
          if (!c || c.in) { pool[i].visible = false; continue; }
          pool[i].visible = true;
          pool[i].material = mats[c.c === 2 ? 2 : (c.c === 1 ? 1 : 0)];
          pool[i].position.set(to3d(c.x), 0.06, to3d(c.y));
        }
        if (st.striker) {
          striker.visible = true;
          striker.position.set(to3d(st.striker.x), 0.066, to3d(st.striker.y));
        } else {
          striker.visible = false;
        }
      }
      if (!info.reduced) {
        grp.rotation.y += (info.px * 0.14 - grp.rotation.y) * 0.06;
        grp.rotation.x += (info.py * 0.08 - grp.rotation.x) * 0.06;
      }
    });
    return core;
  }

  // 3. COCONUT BOWLING — 3D mud lane + 10 pins + rolling textured coconut
  function mountCocoBowl(THREE, canvas, getState) {
    const core = createCore(THREE, canvas, { camPos: [0, 3.2, 6.2], lookAt: [0, 0.4, -1.8], fov: 44, shadowSpan: 7 });
    if (!core) return null;
    const { scene } = core;
    const grp = new THREE.Group();
    const soilMat = new THREE.MeshStandardMaterial({ map: makeStoneTex(THREE, 0x9b643c), roughness: 0.9 });
    const lane = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 9.6), soilMat);
    lane.position.set(0, -0.09, -1.4); lane.receiveShadow = true; grp.add(lane);
    const borderMat = new THREE.MeshStandardMaterial({ map: makeWoodTex(THREE, 0x5c3a20, 77), roughness: 0.85 });
    [-1.72, 1.72].forEach(function (bx) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 9.6, 12), borderMat);
      b.rotation.x = Math.PI / 2; b.position.set(bx, 0.12, -1.4); b.castShadow = true; grp.add(b);
    });
    const pinMat = new THREE.MeshPhysicalMaterial({ color: 0xf5ecd5, roughness: 0.25, clearcoat: 0.55 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd1362e, roughness: 0.35 });
    const pinPts = [[0.01, 0], [0.14, 0], [0.16, 0.18], [0.09, 0.44], [0.075, 0.56], [0.11, 0.68], [0.09, 0.78], [0.01, 0.82]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    const pinGeo = new THREE.LatheGeometry(pinPts, 16);
    const bandGeo = new THREE.CylinderGeometry(0.088, 0.092, 0.08, 16);
    const pins = [];
    let idx = 0;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col <= row; col++) {
        const pg = new THREE.Group();
        const pm = new THREE.Mesh(pinGeo, pinMat); pm.castShadow = true; pg.add(pm);
        const bm = new THREE.Mesh(bandGeo, stripeMat); bm.position.y = 0.48; pg.add(bm);
        pg.position.set((col - row / 2) * 0.52, 0, -4.1 - row * 0.46);
        grp.add(pg); pins.push(pg); idx++;
      }
    }
    const cocoMat = new THREE.MeshStandardMaterial({ map: makeWoodTex(THREE, 0x623b1e, 99), roughness: 0.72 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 16), cocoMat);
    ball.position.set(0, 0.28, 2.5); ball.castShadow = true; grp.add(ball);
    scene.add(grp);

    core.start(function (t, info) {
      const st = getState ? getState() : null;
      if (st) {
        if (st.ball) {
          ball.position.set(st.ball.x || 0, 0.28, st.ball.z != null ? st.ball.z : 2.5);
          ball.rotation.x -= Math.abs(st.speed || 0) * 0.1;
        }
        if (st.pins) {
          for (let i = 0; i < pins.length; i++) {
            const dn = !!st.pins[i];
            pins[i].rotation.x += ((dn ? 1.45 : 0) - pins[i].rotation.x) * 0.16;
          }
        }
      } else if (!info.reduced) {
        ball.position.z = 2.4 - ((t * 1.4) % 5.5);
        ball.rotation.x = -t * 5;
      }
      if (!info.reduced) grp.rotation.y += (info.px * 0.12 - grp.rotation.y) * 0.05;
    });
    return core;
  }

  // 4. BOAT RACE — 3D Godavari River + palm banks + racing country boats
  function mountBoatRace(THREE, canvas, getState) {
    const core = createCore(THREE, canvas, { camPos: [0, 3.8, 6.2], lookAt: [0, 0.1, -0.4], fov: 42, shadowSpan: 8 });
    if (!core) return null;
    const { scene } = core;
    const wBump = makeWaterTex(THREE);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      new THREE.MeshPhysicalMaterial({ color: 0x1a6e82, bumpMap: wBump, bumpScale: 0.04, roughness: 0.12, metalness: 0.12, clearcoat: 0.9, envMapIntensity: 1.7 })
    );
    water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x3b7236, roughness: 0.9 });
    [-3.6, 3.6].forEach(function (bz) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 2.2), bankMat);
      b.position.set(0, 0.08, bz); scene.add(b);
    });
    const hullColors = [0xd9483b, 0x2a7de1, 0xe8a329, 0x2d9f62];
    const boats = [];
    for (let i = 0; i < 4; i++) {
      const bg = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.18, 0.38),
        new THREE.MeshPhysicalMaterial({ color: hullColors[i], roughness: 0.28, clearcoat: 0.6 })
      );
      hull.castShadow = true; bg.add(hull);
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.45, 10, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xc99c58, roughness: 0.85 })
      );
      canopy.rotation.z = Math.PI / 2; canopy.position.set(0, 0.14, 0); bg.add(canopy);
      bg.position.set(-4, 0.09, -1.6 + i * 1.08);
      scene.add(bg); boats.push(bg);
    }
    core.start(function (t, info) {
      if (!info.reduced) { wBump.offset.x = (t * 0.16) % 1; wBump.offset.y = (t * 0.04) % 1; }
      const st = getState ? getState() : null;
      const n = st && st.pos ? st.pos.length : 2;
      for (let i = 0; i < boats.length; i++) {
        boats[i].visible = i < n;
        if (!boats[i].visible) continue;
        const pct = st && st.pos ? Math.max(0, Math.min(1, st.pos[i] / (st.goal || 100))) : ((t * 0.18 + i * 0.22) % 1);
        const tx = -4.2 + pct * 8.4;
        boats[i].position.x += (tx - boats[i].position.x) * 0.14;
        boats[i].position.y = 0.09 + (info.reduced ? 0 : Math.sin(t * 3.5 + i) * 0.04);
        boats[i].rotation.x = info.reduced ? 0 : Math.sin(t * 2.8 + i) * 0.05;
      }
    });
    return core;
  }

  // 5. VAMANA GUNTALU — true 14-pit (0..6 bottom, 7..13 top) + 2 end stores with pooled seeds
  function mountVamana(THREE, canvas, getState, onPit) {
    const narrow = (canvas.clientWidth || 360) < 460;
    const core = createCore(THREE, canvas, { camPos: narrow ? [0, 6.6, 5.8] : [0, 5.8, 5.0], lookAt: [0, 0, 0], fov: narrow ? 44 : 40, shadowSpan: 5.5 });
    if (!core) return null;
    const { scene, camera } = core;
    const grp = new THREE.Group();
    const wood = new THREE.MeshPhysicalMaterial({ map: makeWoodTex(THREE, 0x8f562b, 88), roughness: 0.38, clearcoat: 0.35 });
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x261207, roughness: 0.65 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xecc157, metalness: 0.94, roughness: 0.22, envMapIntensity: 1.5 });
    const seedMat = new THREE.MeshPhysicalMaterial({ color: 0x6b2f10, roughness: 0.15, clearcoat: 0.95, envMapIntensity: 1.4 });
    const cowrieMat = new THREE.MeshPhysicalMaterial({ color: 0xf6ebd2, roughness: 0.14, clearcoat: 0.95 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.44, 2.35), wood);
    body.position.y = -0.22; body.castShadow = true; body.receiveShadow = true; grp.add(body);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.38, 12), brass);
    hinge.rotation.x = Math.PI / 2; hinge.position.set(0, 0.01, 0); grp.add(hinge);

    const pitMeshes = [], hitPits = [];
    const pitGeo = new THREE.CylinderGeometry(0.31, 0.24, 0.08, 20);
    for (let i = 0; i < 14; i++) {
      const isBottom = i < 7;
      const col = isBottom ? i : (13 - i);
      const pm = new THREE.Mesh(pitGeo, pitMat);
      pm.position.set((col - 3) * 0.74, -0.01, isBottom ? 0.56 : -0.56);
      pm.userData = { pit: i };
      grp.add(pm); pitMeshes.push(pm); hitPits.push(pm);
    }
    const storeGeo = new THREE.CylinderGeometry(0.42, 0.32, 0.09, 22);
    const storeMeshes = [2.98, -2.98].map(function (sx) {
      const sm = new THREE.Mesh(storeGeo, pitMat);
      sm.position.set(sx, -0.01, 0);
      sm.scale.set(1, 1, 1.9);
      grp.add(sm);
      return sm;
    });
    scene.add(grp);

    // Pre-allocated pooled seed meshes (zero GC/GPU churn!)
    const seedGeo = new THREE.SphereGeometry(0.078, 10, 8);
    const MAX_SEEDS = 160;
    const seedPool = [];
    for (let i = 0; i < MAX_SEEDS; i++) {
      const sm = new THREE.Mesh(seedGeo, i % 3 === 0 ? cowrieMat : seedMat);
      sm.castShadow = true;
      sm.visible = false;
      grp.add(sm);
      seedPool.push(sm);
    }

    let lastSig = '';
    function syncSeeds() {
      const st = getState();
      if (!st || !st.pits) return;
      const stores = st.stores || [0, 0];
      const sig = st.pits.join(',') + '|' + stores.join(',');
      if (sig === lastSig) return;
      lastSig = sig;
      let cursor = 0;
      const placeCluster = function (cx, cz, cnt, maxShow, radMax) {
        const show = Math.min(cnt, maxShow);
        for (let k = 0; k < show && cursor < MAX_SEEDS; k++, cursor++) {
          const ang = k * 2.39996;
          const rad = Math.min(radMax, Math.sqrt(k) * 0.078);
          const sm = seedPool[cursor];
          sm.visible = true;
          sm.position.set(cx + Math.cos(ang) * rad, 0.055 + Math.floor(k / 7) * 0.085, cz + Math.sin(ang) * rad);
        }
      };
      for (let pi = 0; pi < 14 && pi < st.pits.length; pi++) {
        const pm = pitMeshes[pi];
        placeCluster(pm.position.x, pm.position.z, st.pits[pi] || 0, 8, 0.21);
      }
      placeCluster(storeMeshes[0].position.x, 0, stores[0] || 0, 22, 0.28);
      placeCluster(storeMeshes[1].position.x, 0, stores[1] || 0, 22, 0.28);
      for (let i = cursor; i < MAX_SEEDS; i++) seedPool[i].visible = false;
    }

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    function onDown(e) {
      if (!onPit) return;
      const rect = canvas.getBoundingClientRect();
      ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const h = ray.intersectObjects(hitPits, false);
      if (h.length) onPit(h[0].object.userData.pit);
    }
    canvas.addEventListener('pointerdown', onDown);
    core.onDispose(function () { canvas.removeEventListener('pointerdown', onDown); });
    core.start(function (t, info) {
      syncSeeds();
      if (!info.reduced) grp.rotation.y += (info.px * 0.14 - grp.rotation.y) * 0.06;
    });
    return core;
  }

  // 6. THEMED 3D INTERACTIVE STAGE — tailored real 3D WebGL scene for all remaining games
  function mountThemedStage(THREE, canvas, kind, getMeta) {
    const cfgs = {
      ashta: { cam: [0, 5.8, 4.6], fov: 38 },
      panchabhuta: { cam: [0, 6.2, 4.9], fov: 38 },
      pulimeka: { cam: [0, 5.5, 4.4], fov: 38 },
      shologuti: { cam: [0, 5.8, 4.6], fov: 38 },
      vaikuntapali: { cam: [0, 6.2, 4.8], fov: 38 },
      sos: { cam: [0, 5.8, 4.4], fov: 38 },
      tictactoe: { cam: [0, 5.2, 4.0], fov: 38 },
      rummy: { cam: [0, 4.2, 5.2], fov: 40 },
      memory: { cam: [0, 5.4, 4.6], fov: 38 },
      ramasita: { cam: [0, 3.8, 4.4], fov: 40 },
      trivia: { cam: [0, 2.8, 5.2], fov: 38 },
      dahan: { cam: [0, 2.4, 5.6], fov: 40 },
      deer: { cam: [0, 2.6, 5.6], fov: 40 }
    };
    const c = cfgs[kind] || { cam: [0, 4.2, 5.0], fov: 38 };
    const core = createCore(THREE, canvas, { camPos: c.cam, lookAt: [0, 0.2, 0], fov: c.fov, shadowSpan: 5.5 });
    if (!core) return null;
    const { scene } = core;
    const grp = new THREE.Group();
    scene.add(grp);

    const brass = new THREE.MeshStandardMaterial({ color: 0xecc157, metalness: 0.94, roughness: 0.22, envMapIntensity: 1.55 });
    const wood = new THREE.MeshPhysicalMaterial({ map: makeWoodTex(THREE, 0x5c3419, 33), roughness: 0.36, clearcoat: 0.38 });
    const stone = new THREE.MeshStandardMaterial({ map: makeStoneTex(THREE, 0x9b7a58), roughness: 0.78 });
    const felt = new THREE.MeshStandardMaterial({ map: makeFeltTex(THREE), roughness: 0.92 });
    const animObjs = [];

    if (kind === 'ashta' || kind === 'panchabhuta' || kind === 'vaikuntapali' || kind === 'sos' || kind === 'shologuti' || kind === 'tictactoe') {
      const N = kind === 'panchabhuta' ? 7 : (kind === 'tictactoe' ? 3 : 5);
      const bSize = 4.6;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(bSize, 0.26, bSize), kind === 'ashta' || kind === 'vaikuntapali' ? stone : wood);
      slab.position.y = -0.14; slab.receiveShadow = true; slab.castShadow = true; grp.add(slab);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(bSize + 0.14, 0.08, bSize + 0.14), brass);
      rim.position.y = -0.02; grp.add(rim);

      const tileGeo = new THREE.BoxGeometry(bSize / N - 0.08, 0.03, bSize / N - 0.08);
      const safeMat = new THREE.MeshPhysicalMaterial({ color: 0x3b6e52, roughness: 0.4, clearcoat: 0.35 });
      const tileMat = new THREE.MeshStandardMaterial({ color: kind === 'sos' ? 0x32404a : 0xd8c39b, roughness: 0.65 });
      for (let r = 0; r < N; r++) {
        for (let col = 0; col < N; col++) {
          const isSafe = (r === Math.floor(N / 2) && col === Math.floor(N / 2)) || ((r === 0 || r === N - 1) && col === Math.floor(N / 2)) || ((col === 0 || col === N - 1) && r === Math.floor(N / 2));
          const t = new THREE.Mesh(tileGeo, isSafe && kind !== 'sos' ? safeMat : tileMat);
          t.position.set((col - (N - 1) / 2) * (bSize / N), 0.01, (r - (N - 1) / 2) * (bSize / N));
          t.receiveShadow = true; grp.add(t);
        }
      }
      // Decorative 3D pawns / beads / cowrie shells or die
      const pColors = [0xd9483b, 0x2a7de1, 0x2d9f62, 0xe8a329];
      const pGeo = new THREE.LatheGeometry([[0.01, 0], [0.16, 0], [0.14, 0.06], [0.08, 0.24], [0.12, 0.32], [0.01, 0.38]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 16);
      for (let i = 0; i < 4; i++) {
        const pm = new THREE.Mesh(pGeo, new THREE.MeshPhysicalMaterial({ color: pColors[i], roughness: 0.2, clearcoat: 0.85 }));
        const a = (i / 4) * Math.PI * 2 + 0.4;
        pm.position.set(Math.cos(a) * 1.15, 0.03, Math.sin(a) * 1.15);
        pm.castShadow = true; grp.add(pm); animObjs.push({ m: pm, base: pm.position.clone(), ph: i * 1.5 });
      }
      // Tumbling golden die / cowrie centerpiece
      const die = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), new THREE.MeshPhysicalMaterial({ color: 0xf6ebd2, roughness: 0.16, clearcoat: 0.9 }));
      die.position.set(0, 0.65, 0); die.castShadow = true; grp.add(die); animObjs.push({ m: die, spin: true });
    } else if (kind === 'pulimeka') {
      const slab = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.75, 0.28, 3), stone);
      slab.position.y = -0.15; slab.rotation.y = Math.PI / 6; slab.receiveShadow = true; slab.castShadow = true; grp.add(slab);
      const tGeo = new THREE.ConeGeometry(0.24, 0.56, 12);
      const gGeo = new THREE.SphereGeometry(0.16, 16, 12);
      for (let i = 0; i < 3; i++) {
        const tm = new THREE.Mesh(tGeo, brass);
        tm.position.set((i - 1) * 0.72, 0.28, -0.45); tm.castShadow = true; grp.add(tm);
        animObjs.push({ m: tm, base: tm.position.clone(), ph: i });
      }
      const gMat = new THREE.MeshPhysicalMaterial({ color: 0xc25b38, roughness: 0.4, clearcoat: 0.4 });
      for (let i = 0; i < 8; i++) {
        const gm = new THREE.Mesh(gGeo, gMat);
        const a = (i / 8) * Math.PI * 2;
        gm.position.set(Math.cos(a) * 1.35, 0.16, Math.sin(a) * 1.05 + 0.35);
        gm.castShadow = true; grp.add(gm);
      }
    } else if (kind === 'rummy') {
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.95, 0.32, 48), wood);
      tbl.position.y = -0.18; tbl.receiveShadow = true; tbl.castShadow = true; grp.add(tbl);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.05, 48), felt);
      top.position.y = -0.01; top.receiveShadow = true; grp.add(top);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.56, 0.06, 12, 64), brass);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; grp.add(rim);
      const cardGeo = new THREE.BoxGeometry(0.68, 0.02, 0.96);
      const cardMat = new THREE.MeshPhysicalMaterial({ color: 0xfefaf0, roughness: 0.18, clearcoat: 0.7 });
      const backMat = new THREE.MeshPhysicalMaterial({ color: 0x8b2f1f, roughness: 0.25, clearcoat: 0.6 });
      for (let i = 0; i < 7; i++) {
        const cm = new THREE.Mesh(cardGeo, i % 3 === 0 ? backMat : cardMat);
        const a = (i - 3) * 0.18;
        cm.position.set(Math.sin(a) * 1.65, 0.12 + i * 0.025, 0.65 - Math.cos(a) * 0.35);
        cm.rotation.set(-0.42, -a * 0.7, 0);
        cm.castShadow = true; grp.add(cm); animObjs.push({ m: cm, base: cm.position.clone(), ph: i * 0.5 });
      }
    } else if (kind === 'memory') {
      const tileGeo = new THREE.BoxGeometry(0.72, 0.08, 0.72);
      const matA = new THREE.MeshPhysicalMaterial({ color: 0x7c4a21, roughness: 0.32, clearcoat: 0.5 });
      const matB = new THREE.MeshPhysicalMaterial({ color: 0x266f53, roughness: 0.28, clearcoat: 0.6 });
      for (let r = 0; r < 3; r++) {
        for (let col = 0; col < 4; col++) {
          const tm = new THREE.Mesh(tileGeo, (r + col) % 2 === 0 ? matA : matB);
          tm.position.set((col - 1.5) * 0.92, 0.05, (r - 1) * 0.92);
          tm.castShadow = true; tm.receiveShadow = true; grp.add(tm);
          animObjs.push({ m: tm, base: tm.position.clone(), flip: true, ph: (r * 4 + col) * 0.45 });
        }
      }
    } else if (kind === 'ramasita') {
      const urliPts = [[0.01, 0], [0.9, 0], [1.45, 0.35], [1.62, 0.65], [1.48, 0.72], [1.28, 0.42], [0.8, 0.12], [0.01, 0.1]]
        .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(urliPts, 36), brass);
      bowl.castShadow = true; bowl.receiveShadow = true; grp.add(bowl);
      const chitGeo = new THREE.BoxGeometry(0.55, 0.06, 0.32);
      const chitMat = new THREE.MeshStandardMaterial({ color: 0xf6ebd2, roughness: 0.7 });
      for (let i = 0; i < 6; i++) {
        const ch = new THREE.Mesh(chitGeo, chitMat);
        const a = (i / 6) * Math.PI * 2;
        ch.position.set(Math.cos(a) * 0.62, 0.42 + (i % 2) * 0.12, Math.sin(a) * 0.62);
        ch.rotation.set(0.25, a, 0.18); ch.castShadow = true; grp.add(ch);
        animObjs.push({ m: ch, base: ch.position.clone(), ph: i * 1.1 });
      }
    } else if (kind === 'trivia') {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.32, 24), stone);
      ped.position.y = -0.3; ped.receiveShadow = true; grp.add(ped);
      const lotus = new THREE.Mesh(new THREE.TorusKnotGeometry(0.68, 0.18, 64, 12, 2, 3), brass);
      lotus.position.y = 0.65; lotus.castShadow = true; grp.add(lotus);
      animObjs.push({ m: lotus, spin: true });
    } else if (kind === 'dahan') {
      const targetGeo = new THREE.CylinderGeometry(1.25, 1.25, 0.18, 32);
      const tg = new THREE.Mesh(targetGeo, new THREE.MeshStandardMaterial({ color: 0xc93b2e, roughness: 0.65 }));
      tg.rotation.x = Math.PI / 2; tg.position.set(0, 0.5, -0.8); tg.castShadow = true; grp.add(tg);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.21, 32), brass);
      inner.rotation.x = Math.PI / 2; inner.position.set(0, 0.5, -0.8); grp.add(inner);
      const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8), brass);
      arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.5, 1.4); arrow.castShadow = true; grp.add(arrow);
      animObjs.push({ m: arrow, arrow: true });
    } else if (kind === 'deer') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 12), wood);
      trunk.position.set(0, -0.2, -1.2); trunk.castShadow = true; grp.add(trunk);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.55, 18, 14), new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.82 }));
      canopy.position.set(0, 1.35, -1.2); canopy.castShadow = true; grp.add(canopy);
      const mangoMat = new THREE.MeshPhysicalMaterial({ color: 0xffb300, roughness: 0.18, clearcoat: 0.9, envMapIntensity: 1.4 });
      const mangoGeo = new THREE.SphereGeometry(0.22, 18, 14);
      for (let i = 0; i < 6; i++) {
        const mn = new THREE.Mesh(mangoGeo, mangoMat);
        mn.scale.set(0.88, 1.18, 0.88);
        mn.position.set((i - 2.5) * 0.55, 0.7 + (i % 2) * 0.4, -0.35 + (i % 3) * 0.25);
        mn.castShadow = true; grp.add(mn);
        animObjs.push({ m: mn, base: mn.position.clone(), drop: true, ph: i * 1.15 });
      }
    }

    core.start(function (t, info) {
      const sincePulse = info.pulseT ? (performance.now() - info.pulseT) * 0.001 : 9;
      const boost = sincePulse < 0.7 ? (1 - sincePulse / 0.7) : 0;
      for (let i = 0; i < animObjs.length; i++) {
        const a = animObjs[i];
        if (a.spin) {
          a.m.rotation.y = info.reduced ? 0.5 : t * 0.95 + boost * 3.5;
          a.m.rotation.x = info.reduced ? 0.3 : t * 0.55 + boost * 2.5;
        } else if (a.flip && !info.reduced) {
          a.m.rotation.x = Math.sin(t * 0.85 + a.ph) * 0.35 + boost * Math.PI;
        } else if (a.arrow) {
          a.m.position.z = boost > 0 ? (1.4 - (1 - boost) * 2.1) : 1.4 - (info.reduced ? 0 : Math.sin(t * 2) * 0.12);
        } else if (a.drop && !info.reduced) {
          a.m.position.y = a.base.y - ((t * 0.7 + a.ph) % 1.4) * 0.65;
        } else if (a.base && !info.reduced) {
          a.m.position.y = a.base.y + Math.sin(t * 2.2 + a.ph) * 0.08 + boost * 0.18;
        }
      }
      if (!info.reduced) {
        grp.rotation.y += (info.px * 0.22 - grp.rotation.y) * 0.06;
        grp.rotation.x += (info.py * 0.1 - grp.rotation.x) * 0.06;
      }
    });
    return core;
  }

  global.DS3D = {
    loadThree: loadThree,
    createCore: createCore,
    mountChess: mountChess,
    mountCarrom: mountCarrom,
    mountCocoBowl: mountCocoBowl,
    mountBoatRace: mountBoatRace,
    mountVamana: mountVamana,
    mountThemedStage: mountThemedStage
  };
})(window);
