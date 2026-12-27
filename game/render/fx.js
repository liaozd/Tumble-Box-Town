/* 动效工具：缓动、补间、粒子、屏幕微震。不依赖任何平台能力。 */
(function () {
  'use strict';

  const ease = {
    linear: function (p) { return p; },
    outCubic: function (p) { return 1 - Math.pow(1 - p, 3); },
    inCubic: function (p) { return p * p * p; },
    outBack: function (p) { const c = 1.70158; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); },
    outElastic: function (p) {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      return Math.pow(2, -9 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    },
  };

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // 补间集合：add(时长ms, 每帧回调 fn(p), 结束回调, 缓动)
  function createTweens() {
    const list = [];
    return {
      list: list,
      add: function (dur, fn, done, easing) {
        const tw = { t: 0, dur: Math.max(1, dur), fn: fn, done: done, ease: easing || ease.outCubic };
        list.push(tw);
        return tw;
      },
      update: function (dt) {
        for (let i = list.length - 1; i >= 0; i--) {
          const tw = list[i];
          tw.t += dt;
          const p = clamp(tw.t / tw.dur, 0, 1);
          tw.fn(tw.ease(p));
          if (p >= 1) {
            list.splice(i, 1);
            if (tw.done) tw.done();
          }
        }
      },
      clear: function () { list.length = 0; },
    };
  }

  // 碎屑粒子
  function createParticles() {
    const ps = [];
    const MAX = 80;
    return {
      ps: ps,
      burst: function (x, y, color, n, spread) {
        for (let i = 0; i < n && ps.length < MAX; i++) {
          // 速度单位：逻辑像素 / 毫秒
          const a = Math.random() * Math.PI * 2;
          const v = (0.05 + Math.random() * 0.2) * (spread / 60);
          ps.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.2 * (spread / 60), life: 0, max: 380 + Math.random() * 260, r: 2 + Math.random() * 3.5, color: color });
        }
      },
      update: function (dt) {
        for (let i = ps.length - 1; i >= 0; i--) {
          const p = ps[i];
          p.life += dt;
          if (p.life >= p.max) { ps.splice(i, 1); continue; }
          p.vy += 0.0009 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      },
      draw: function (ctx) {
        for (let i = 0; i < ps.length; i++) {
          const p = ps[i];
          ctx.globalAlpha = 1 - p.life / p.max;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
      clear: function () { ps.length = 0; },
    };
  }

  // 屏幕微震
  function createShake() {
    const s = { t: 0, dur: 0, mag: 0 };
    return {
      hit: function (mag, dur) { s.mag = Math.max(s.mag, mag); s.dur = Math.max(s.dur, dur); s.t = 0; },
      update: function (dt) { s.t += dt; if (s.t >= s.dur) { s.mag = 0; s.dur = 0; } },
      offset: function () {
        if (!s.dur) return { x: 0, y: 0 };
        const k = 1 - s.t / s.dur;
        return { x: (Math.random() * 2 - 1) * s.mag * k, y: (Math.random() * 2 - 1) * s.mag * k };
      },
    };
  }

  const api = { ease: ease, lerp: lerp, clamp: clamp, createTweens: createTweens, createParticles: createParticles, createShake: createShake };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Fx: api });
})();
