/* 浏览器平台适配层：输入、画面尺寸与安全区、音效合成、存储、震动、生命周期、位图加载。
 * 所有浏览器专属能力只出现在这里；移植到小游戏平台时替换本文件。 */
(function () {
  'use strict';
  const root = globalThis;
  const doc = root.document;

  function readSafeArea() {
    try {
      const d = doc.createElement('div');
      d.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;' +
        'padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);' +
        'padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';
      doc.body.appendChild(d);
      const cs = root.getComputedStyle(d);
      const num = function (k) { return parseFloat(cs.getPropertyValue(k)) || 0; };
      const s = { t: num('padding-top'), b: num('padding-bottom'), l: num('padding-left'), r: num('padding-right') };
      doc.body.removeChild(d);
      return s;
    } catch (e) {
      return { t: 0, b: 0, l: 0, r: 0 };
    }
  }

  function createViewport(canvas) {
    const vp = { vw: 1, vh: 1, dpr: 1, safe: { t: 0, b: 0, l: 0, r: 0 } };
    const listeners = [];
    function measure() {
      vp.vw = Math.max(1, root.innerWidth);
      vp.vh = Math.max(1, root.innerHeight);
      vp.dpr = Math.min(root.devicePixelRatio || 1, 3);
      vp.safe = readSafeArea();
    }
    measure();
    let timer = null;
    root.addEventListener('resize', function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        measure();
        listeners.forEach(function (fn) { fn(); });
      }, 60);
    });
    root.addEventListener('orientationchange', function () {
      setTimeout(function () { measure(); listeners.forEach(function (fn) { fn(); }); }, 250);
    });
    return {
      vw: function () { return vp.vw; },
      vh: function () { return vp.vh; },
      dpr: function () { return vp.dpr; },
      safe: function () { return vp.safe; },
      onChange: function (fn) { listeners.push(fn); },
    };
  }

  function createInput(canvas) {
    const tf = { scale: 1, ox: 0, oy: 0 };
    const handlers = { down: [], move: [], up: [], cancel: [] };
    function emit(kind, e) {
      const r = canvas.getBoundingClientRect();
      const pt = {
        x: (e.clientX - r.left - tf.ox) / tf.scale,
        y: (e.clientY - r.top - tf.oy) / tf.scale,
        id: e.pointerId,
      };
      handlers[kind].forEach(function (fn) { fn(pt); });
    }
    const down = function (e) {
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 旧浏览器忽略 */ }
      emit('down', e);
    };
    const move = function (e) { emit('move', e); };
    const up = function (e) { emit('up', e); };
    const cancel = function (e) { emit('cancel', e); };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancel);
    // 阻止页面滚动与双击缩放
    const block = function (e) { e.preventDefault(); };
    canvas.addEventListener('touchstart', block, { passive: false });
    canvas.addEventListener('touchmove', block, { passive: false });
    canvas.addEventListener('contextmenu', block);
    return {
      on: function (kind, fn) { handlers[kind].push(fn); },
      setTransform: function (t) { tf.scale = t.scale; tf.ox = t.ox; tf.oy = t.oy; },
    };
  }

  // 全部音效由 WebAudio 实时合成，没有任何音频文件
  function createAudio() {
    let ctx = null;
    let enabled = true;
    function ensure() {
      if (!ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) { /* 忽略 */ }
      }
      return ctx;
    }
    function tone(freq, dur, type, gain, slide, delay) {
      const c = ctx;
      const t0 = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain == null ? 0.2 : gain, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
    function noise(dur, gain, cutoff, delay) {
      const c = ctx;
      const t0 = c.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff || 2000;
      const g = c.createGain();
      g.gain.value = gain == null ? 0.15 : gain;
      src.connect(f);
      f.connect(g);
      g.connect(c.destination);
      src.start(t0);
    }
    const SFX = {
      pick: function () { tone(520, 0.06, 'sine', 0.10, 140); },
      rotate: function () { tone(880, 0.035, 'square', 0.04); },
      place: function () { tone(230, 0.13, 'sine', 0.30, -90); noise(0.05, 0.08, 1800); },
      invalid: function () { tone(196, 0.09, 'triangle', 0.14); tone(165, 0.13, 'triangle', 0.14, 0, 0.09); },
      stuck: function () { noise(0.25, 0.20, 2600); tone(140, 0.12, 'sine', 0.2, -40); },
      done: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.14, 'sine', 0.14, 0, i * 0.08); }); },
      step: function () { tone(95, 0.11, 'sine', 0.42, -35); noise(0.04, 0.10, 500); },
      stamp: function () { tone(150, 0.16, 'sine', 0.42, -70); noise(0.09, 0.22, 900); },
      star: function (c, i) { tone(880 + i * 220, 0.12, 'sine', 0.15); },
      hint: function () { [660, 990].forEach(function (f, i) { tone(f, 0.11, 'sine', 0.10, 0, i * 0.07); }); },
      click: function () { tone(600, 0.04, 'sine', 0.07); },
    };
    return {
      play: function (name, arg) {
        if (!enabled) return;
        const c = ensure();
        if (!c) return;
        try { if (SFX[name]) SFX[name](c, arg); } catch (e) { /* 出声失败不影响游戏 */ }
      },
      setEnabled: function (v) { enabled = !!v; },
      isEnabled: function () { return enabled; },
      unlock: function () { ensure(); },
    };
  }

  function createStorage() {
    let ls = null;
    try { ls = root.localStorage; } catch (e) { ls = null; }
    return {
      get: function (key) { try { return ls ? ls.getItem(key) : null; } catch (e) { return null; } },
      set: function (key, val) { try { if (ls) ls.setItem(key, val); } catch (e) { /* 隐私模式下可能不可写 */ } },
    };
  }

  function createHaptics() {
    return {
      tap: function () {
        try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate(12); } catch (e) { /* 忽略 */ }
      },
    };
  }

  function createLifecycle() {
    const hidden = [];
    const shown = [];
    function fire(list) { list.forEach(function (fn) { fn(); }); }
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) fire(hidden); else fire(shown);
    });
    root.addEventListener('pagehide', function () { fire(hidden); });
    root.addEventListener('pageshow', function () { fire(shown); });
    return {
      onHide: function (fn) { hidden.push(fn); },
      onShow: function (fn) { shown.push(fn); },
      isHidden: function () { return !!doc.hidden; },
    };
  }

  // 位图点心：每张加载完就回调 done(type, image)。加载失败的跳过，Art 层会回退到矢量占位
  function createImages() {
    return {
      load: function (sources, done) {
        Object.keys(sources).forEach(function (type) {
          const img = new root.Image();
          img.onload = function () { done(type, img); };
          img.src = sources[type];
        });
      },
    };
  }

  function createPlatform(canvas) {
    return {
      viewport: createViewport(canvas),
      input: createInput(canvas),
      audio: createAudio(),
      storage: createStorage(),
      haptics: createHaptics(),
      lifecycle: createLifecycle(),
      images: createImages(),
      requestFrame: function (fn) { root.requestAnimationFrame(fn); },
      now: function () { return (root.performance && root.performance.now) || Date.now(); },
      queryFlag: function (name) { return String(root.location && root.location.search || '').indexOf(name) >= 0; },
    };
  }

  const api = { createPlatform: createPlatform };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { WebPlatform: api });
})();
