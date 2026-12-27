/* 精确覆盖求解器：显式栈、可分段执行，外加三档死局判定。纯逻辑。 */
(function () {
  'use strict';
  const Shapes = (typeof module !== 'undefined' && module.exports) ? require('./shapes.js') : globalThis.TBT.Shapes;
  const Board = (typeof module !== 'undefined' && module.exports) ? require('./board.js') : globalThis.TBT.Board;

  const DEFAULT_NODE_CAP = 400000;

  // 创建一次可暂停的搜索。counts: { 拼块类型: 剩余数量 }
  function createSearch(b, counts, opts) {
    opts = opts || {};
    const nodeCap = opts.nodeCap == null ? DEFAULT_NODE_CAP : opts.nodeCap;
    const maxSol = opts.maxSolutions == null ? 1 : opts.maxSolutions;
    const w = b.w;
    const h = b.h;
    const N = w * h;
    // 1 表示已占用或卡槽
    const occ = new Uint8Array(N);
    for (let i = 0; i < N; i++) occ[i] = b.occ[i] === Board.EMPTY ? 0 : 1;

    const types = Object.keys(counts).filter(function (t) { return counts[t] > 0; });
    const cnt = new Int16Array(types.length);
    const sizes = new Int16Array(types.length);
    types.forEach(function (t, i) { cnt[i] = counts[t]; sizes[i] = Shapes.size(t); });

    const stamp = new Int32Array(N);
    let gen = 0;

    function firstEmpty() {
      for (let i = 0; i < N; i++) if (!occ[i]) return i;
      return -1;
    }

    // 剪枝：每个空白连通区域的面积都必须能由剩余拼块的格数凑出
    function areaFeasible() {
      const reach = [true]; // reach[n]：n 个格子能否被凑出
      for (let i = 0; i < types.length; i++) {
        for (let k = 0; k < cnt[i]; k++) {
          for (let s = reach.length - 1; s >= 0; s--) {
            if (reach[s] && !reach[s + sizes[i]]) reach[s + sizes[i]] = true;
          }
        }
      }
      gen++;
      for (let i = 0; i < N; i++) {
        if (occ[i] || stamp[i] === gen) continue;
        let area = 0;
        const st = [i];
        stamp[i] = gen;
        while (st.length) {
          const j = st.pop();
          area++;
          const r = (j / w) | 0;
          const c = j % w;
          if (r > 0 && !occ[j - w] && stamp[j - w] !== gen) { stamp[j - w] = gen; st.push(j - w); }
          if (r < h - 1 && !occ[j + w] && stamp[j + w] !== gen) { stamp[j + w] = gen; st.push(j + w); }
          if (c > 0 && !occ[j - 1] && stamp[j - 1] !== gen) { stamp[j - 1] = gen; st.push(j - 1); }
          if (c < w - 1 && !occ[j + 1] && stamp[j + 1] !== gen) { stamp[j + 1] = gen; st.push(j + 1); }
        }
        if (area >= reach.length || !reach[area]) return false;
      }
      return true;
    }

    // 枚举所有能覆盖空格 i 的放置方案
    function candidates(i) {
      const r = (i / w) | 0;
      const c = i % w;
      const out = [];
      for (let t = 0; t < types.length; t++) {
        if (!cnt[t]) continue;
        const oris = Shapes.ORI[types[t]];
        for (let o = 0; o < oris.length; o++) {
          const cs = oris[o];
          for (let k = 0; k < cs.length; k++) {
            // 让拼块的第 k 格落在 i 上
            const r0 = r - cs[k][0];
            const c0 = c - cs[k][1];
            const cells = [];
            let ok = true;
            for (let m = 0; m < cs.length; m++) {
              const rr = r0 + cs[m][0];
              const cc = c0 + cs[m][1];
              if (rr < 0 || cc < 0 || rr >= h || cc >= w || occ[rr * w + cc]) { ok = false; break; }
              cells.push(rr * w + cc);
            }
            if (ok) out.push({ t: t, o: o, cells: cells });
          }
        }
      }
      return out;
    }

    const stack = [];
    const search = {
      nodes: 0,
      count: 0,
      status: 'running', // running | solvable | counted | unsolvable | unknown
      solution: null,
    };

    function apply(cand) {
      cnt[cand.t]--;
      for (let i = 0; i < cand.cells.length; i++) occ[cand.cells[i]] = 1;
    }

    function undo(cand) {
      cnt[cand.t]++;
      for (let i = 0; i < cand.cells.length; i++) occ[cand.cells[i]] = 0;
    }

    function pushFrame(i) {
      stack.push({ k: 0, cands: candidates(i), placed: null });
    }

    function collect() {
      const sol = [];
      for (let i = 0; i < stack.length; i++) {
        const p = stack[i].placed;
        sol.push({ type: types[p.t], rot: p.o, cells: p.cells.slice() });
      }
      return sol;
    }

    const root = firstEmpty();
    // 精确覆盖：点心总格数必须等于空格数，多一块或少一块都不可能拼满
    let total = 0;
    for (let i = 0; i < types.length; i++) total += sizes[i] * cnt[i];
    let empty = 0;
    for (let i = 0; i < N; i++) if (!occ[i]) empty++;
    if (total !== empty) {
      search.status = 'unsolvable';
    } else if (root < 0) {
      search.status = 'solvable';
      search.solution = [];
    } else if (!areaFeasible()) {
      search.status = 'unsolvable';
    } else {
      pushFrame(root);
    }

    // 最多推进 maxNodes 个节点后返回，可反复调用直到 status 不再是 running
    search.step = function (maxNodes) {
      const limit = search.nodes + (maxNodes == null ? 4000 : maxNodes);
      while (search.status === 'running') {
        if (search.nodes >= nodeCap) { search.status = 'unknown'; break; }
        if (search.nodes >= limit) break;
        const f = stack[stack.length - 1];
        if (f.placed) { undo(f.placed); f.placed = null; }
        if (f.k >= f.cands.length) {
          stack.pop();
          if (!stack.length) {
            search.status = search.count > 0 ? 'counted' : 'unsolvable';
          }
          continue;
        }
        const cand = f.cands[f.k++];
        apply(cand);
        f.placed = cand;
        search.nodes++;
        const i = firstEmpty();
        if (i < 0) {
          search.count++;
          if (search.count >= maxSol) {
            search.status = 'solvable';
            search.solution = collect();
            break;
          }
          continue; // 继续数解：下一轮循环会撤销并尝试下一个候选
        }
        if (areaFeasible()) pushFrame(i);
        // 面积不可凑时直接剪枝，下一轮循环会撤销
      }
      return search.status;
    };

    return search;
  }

  // 同步求解到底。返回 { status, count, solution }
  function solveSync(b, counts, opts) {
    const s = createSearch(b, counts, opts);
    while (s.status === 'running') s.step(50000);
    return { status: s.status, count: s.count, solution: s.solution, nodes: s.nodes };
  }

  // 前两档即时判定：硬卡住、面积不可凑。都不命中返回 null
  function quickCheck(b, counts) {
    const types = Object.keys(counts).filter(function (t) { return counts[t] > 0; });
    if (!types.length) return null;
    let any = false;
    for (let i = 0; i < types.length && !any; i++) {
      if (Board.hasAnyPlacement(b, types[i])) any = true;
    }
    if (!any) return { status: 'unsolvable', tier: 'hard' };

    const sb = { w: b.w, h: b.h, occ: b.occ };
    const probe = createSearch(sb, counts, { nodeCap: 0 });
    if (probe.status === 'unsolvable') return { status: 'unsolvable', tier: 'area' };
    return null;
  }

  // 统一入口：即时能定的直接返回，否则返回一个待推进的 solver 档结果
  function analyze(b, counts, opts) {
    const quick = quickCheck(b, counts);
    if (quick) return quick;
    return { status: 'running', tier: 'solver', search: createSearch(b, counts, opts) };
  }

  const api = { createSearch: createSearch, solveSync: solveSync, quickCheck: quickCheck, analyze: analyze, DEFAULT_NODE_CAP: DEFAULT_NODE_CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Solver: api });
})();
