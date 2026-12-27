/* 解锁、最高星与存档。存储以接口传入，纯逻辑。 */
(function () {
  'use strict';

  const KEY = 'tbt.save.v1';
  const VERSION = 1;
  const MAX_LEVEL = 10;

  function fresh() {
    return { version: VERSION, unlocked: 0, stars: {}, sound: true };
  }

  // storage: { get(key) -> string|null, set(key, string) }
  function load(storage) {
    let raw = null;
    try {
      raw = storage && storage.get(KEY);
    } catch (e) {
      raw = null;
    }
    if (!raw) return fresh();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return fresh();
    }
    if (!data || typeof data !== 'object' || data.version !== VERSION) return fresh();
    const p = fresh();
    p.unlocked = clamp(Math.floor(data.unlocked || 0), 0, MAX_LEVEL - 1);
    p.sound = data.sound !== false;
    Object.keys(data.stars || {}).forEach(function (id) {
      const s = Math.floor(data.stars[id]);
      if (s >= 1 && s <= 3) p.stars[id] = s;
    });
    return p;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function save(storage, progress) {
    try {
      storage.set(KEY, JSON.stringify(progress));
    } catch (e) {
      // 存储不可用时静默，游戏仍可继续
    }
  }

  function isUnlocked(progress, index) {
    return index <= progress.unlocked;
  }

  // 完成第 index 单（从 0 起）：解锁下一单，保留历史最高星
  function recordResult(progress, level, index, stars) {
    progress.stars[level.id] = Math.max(progress.stars[level.id] || 0, stars);
    progress.unlocked = Math.max(progress.unlocked, Math.min(index + 1, MAX_LEVEL - 1));
    return progress.stars[level.id];
  }

  function starsOf(progress, level) {
    return progress.stars[level.id] || 0;
  }

  function setSound(progress, enabled) {
    progress.sound = !!enabled;
  }

  const api = { KEY: KEY, VERSION: VERSION, MAX_LEVEL: MAX_LEVEL, fresh: fresh, load: load, save: save, isUnlocked: isUnlocked, recordResult: recordResult, starsOf: starsOf, setSound: setSound };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Progress: api });
})();
