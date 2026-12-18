/* Sudoku engine: validation, constraint propagation, backtracking,
   step-by-step logical solving, hints, rating and puzzle generation.
   Works in the browser (window.Sudoku) and in Node (module.exports). */
(function (root) {
  'use strict';
  const ALL = 0x3fe; // bits 1..9
  const ROW = [], COL = [], BOX = [];
  for (let i = 0; i < 81; i++) {
    ROW[i] = (i / 9) | 0;
    COL[i] = i % 9;
    BOX[i] = ((ROW[i] / 3) | 0) * 3 + ((COL[i] / 3) | 0);
  }
  const UNITS = [];
  for (let r = 0; r < 9; r++) UNITS.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) UNITS.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const r0 = ((b / 3) | 0) * 3, c0 = (b % 3) * 3, u = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) u.push((r0 + r) * 9 + c0 + c);
    UNITS.push(u);
  }
  const CELL_UNITS = Array.from({ length: 81 }, (_, i) => [ROW[i], 9 + COL[i], 18 + BOX[i]]);
  const PEERS = Array.from({ length: 81 }, (_, i) => {
    const s = new Set();
    for (const u of CELL_UNITS[i]) for (const j of UNITS[u]) if (j !== i) s.add(j);
    return [...s];
  });

  const pop = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
  const digitsOf = m => { const a = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) a.push(d); return a; };
  const firstDigit = m => { for (let d = 1; d <= 9; d++) if (m & (1 << d)) return d; return 0; };
  const unitName = u => u < 9 ? `hàng ${u + 1}` : u < 18 ? `cột ${u - 8}` : `khối ${u - 17}`;
  const cellName = i => `H${ROW[i] + 1}C${COL[i] + 1}`;
  const cellList = cells => cells.map(cellName).join(', ');
  const joinDigits = ds => ds.length < 2 ? String(ds[0]) : ds.slice(0, -1).join(', ') + ' và ' + ds[ds.length - 1];

  function parse(s) {
    const t = String(s).replace(/[^0-9.]/g, '');
    if (t.length !== 81) return null;
    return Array.from(t, ch => (ch === '.' ? 0 : +ch));
  }
  const stringify = g => g.map(v => v || '.').join('');

  function conflicts(g) {
    const bad = new Set();
    for (const u of UNITS) {
      const seen = {};
      for (const i of u) {
        const v = g[i];
        if (!v) continue;
        if (seen[v] !== undefined) { bad.add(i); bad.add(seen[v]); } else seen[v] = i;
      }
    }
    return bad;
  }

  function candidates(g, elim) {
    const c = new Array(81).fill(0);
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      let m = ALL;
      for (const p of PEERS[i]) if (g[p]) m &= ~(1 << g[p]);
      if (elim) m &= ~elim[i];
      c[i] = m;
    }
    return c;
  }

  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* Depth-first search with bitmasks and "fewest candidates first".
     Counts solutions up to `limit`; nodes = cells tried. */
  function countSolutions(g, limit = 2, opts = {}) {
    const maxNodes = opts.maxNodes || 3e6, rand = opts.rand;
    if (conflicts(g).size) return { count: 0, solution: null, nodes: 0, aborted: false };
    const a = g.slice(), rows = new Int32Array(9), cols = new Int32Array(9), boxes = new Int32Array(9);
    const empties = [];
    for (let i = 0; i < 81; i++) {
      if (a[i]) { const b = 1 << a[i]; rows[ROW[i]] |= b; cols[COL[i]] |= b; boxes[BOX[i]] |= b; }
      else empties.push(i);
    }
    let count = 0, nodes = 0, solution = null, aborted = false;
    (function rec() {
      if (count >= limit || aborted) return;
      let best = -1, bm = 0, bc = 10;
      for (const i of empties) {
        if (a[i]) continue;
        const m = ALL & ~(rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]);
        const c = pop(m);
        if (c < bc) { bc = c; best = i; bm = m; if (c <= 1) break; }
      }
      if (best < 0) { count++; if (!solution) solution = a.slice(); return; }
      if (bc === 0) return;
      const ds = digitsOf(bm);
      if (rand) shuffle(ds, rand);
      const r = ROW[best], c = COL[best], x = BOX[best];
      for (const d of ds) {
        if (++nodes > maxNodes) { aborted = true; return; }
        const b = 1 << d;
        a[best] = d; rows[r] |= b; cols[c] |= b; boxes[x] |= b;
        rec();
        a[best] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[x] &= ~b;
        if (count >= limit || aborted) return;
      }
    })();
    return { count, solution, nodes, aborted };
  }

  /* Next logical step from a position. elim = candidates already ruled out
     by earlier elimination steps (bitmask per cell). */
  function findStep(g, elim) {
    const c = candidates(g, elim);
    for (let i = 0; i < 81; i++)
      if (!g[i] && !c[i]) return { type: 'contradiction', cells: [i], text: `Ô ${cellName(i)} không còn số nào có thể điền.` };

    // Naked single
    const basic = elim ? candidates(g) : c;
    for (let i = 0; i < 81; i++) {
      if (g[i] || pop(c[i]) !== 1) continue;
      const d = firstDigit(c[i]);
      const why = pop(basic[i]) === 1
        ? 'tám số còn lại đều đã có trong cùng hàng, cột hoặc khối'
        : 'các số khác hoặc đã có trong cùng hàng, cột, khối, hoặc đã bị loại ở các bước trước';
      return { type: 'naked', name: 'Số duy nhất của ô', level: 1, cell: i, digit: d, cells: [i], area: PEERS[i],
        text: `Ô ${cellName(i)} chỉ còn một khả năng là ${d}, vì ${why}.` };
    }

    // Hidden single
    for (let u = 0; u < 27; u++) {
      let placed = 0;
      for (const i of UNITS[u]) if (g[i]) placed |= 1 << g[i];
      for (let d = 1; d <= 9; d++) {
        const b = 1 << d;
        if (placed & b) continue;
        const pos = UNITS[u].filter(i => !g[i] && (c[i] & b));
        if (pos.length === 0) return { type: 'contradiction', cells: UNITS[u], text: `Trong ${unitName(u)} không còn chỗ nào cho số ${d}.` };
        if (pos.length === 1) return { type: 'hidden', name: 'Chỗ duy nhất trong vùng', level: 1, cell: pos[0], digit: d, unit: u, cells: [pos[0]], area: UNITS[u],
          text: `Trong ${unitName(u)}, số ${d} chỉ có thể nằm ở ${cellName(pos[0])}: các ô trống khác của ${unitName(u)} đều không nhận được ${d}.` };
      }
    }

    // Locked candidates: pointing (box -> line)
    for (let b = 18; b < 27; b++) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        const pos = UNITS[b].filter(i => !g[i] && (c[i] & bit));
        if (pos.length < 2) continue;
        for (const [lineOf, base] of [[ROW, 0], [COL, 9]]) {
          if (!pos.every(i => lineOf[i] === lineOf[pos[0]])) continue;
          const line = base + lineOf[pos[0]];
          const targets = UNITS[line].filter(i => BOX[i] !== b - 18 && !g[i] && (c[i] & bit));
          if (targets.length) return { type: 'pointing', name: 'Khóa ứng viên (khối → đường)', level: 2, digit: d, cells: pos, area: UNITS[b],
            elims: targets.map(i => [i, d]),
            text: `Trong ${unitName(b)}, số ${d} chỉ có thể nằm trên ${unitName(line)} (ở ${cellList(pos)}). Vậy số ${d} của ${unitName(line)} chắc chắn nằm trong khối này, nên loại ${d} khỏi ${cellList(targets)}.` };
        }
      }
    }
    // Locked candidates: claiming (line -> box)
    for (let u = 0; u < 18; u++) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        const pos = UNITS[u].filter(i => !g[i] && (c[i] & bit));
        if (pos.length < 2 || !pos.every(i => BOX[i] === BOX[pos[0]])) continue;
        const box = 18 + BOX[pos[0]];
        const targets = UNITS[box].filter(i => !UNITS[u].includes(i) && !g[i] && (c[i] & bit));
        if (targets.length) return { type: 'claiming', name: 'Khóa ứng viên (đường → khối)', level: 2, digit: d, cells: pos, area: UNITS[u],
          elims: targets.map(i => [i, d]),
          text: `Trong ${unitName(u)}, số ${d} chỉ có thể nằm trong ${unitName(box)} (ở ${cellList(pos)}). Vậy các ô khác của ${unitName(box)} không thể là ${d}: loại ${d} khỏi ${cellList(targets)}.` };
      }
    }
    // Naked pair
    for (let u = 0; u < 27; u++) {
      const two = UNITS[u].filter(i => !g[i] && pop(c[i]) === 2);
      for (let x = 0; x < two.length; x++) for (let y = x + 1; y < two.length; y++) {
        const p = two[x], q = two[y];
        if (c[p] !== c[q]) continue;
        const m = c[p], ds = digitsOf(m);
        const targets = UNITS[u].filter(i => i !== p && i !== q && !g[i] && (c[i] & m));
        if (!targets.length) continue;
        const elims = [];
        for (const t of targets) for (const d of ds) if (c[t] & (1 << d)) elims.push([t, d]);
        return { type: 'pair', name: 'Cặp đôi lộ', level: 2, digits: ds, cells: [p, q], area: UNITS[u], elims,
          text: `${cellName(p)} và ${cellName(q)} chỉ có thể là ${ds[0]} hoặc ${ds[1]}, nên hai số này thuộc về hai ô đó. Loại ${ds[0]} và ${ds[1]} khỏi các ô khác của ${unitName(u)}: ${cellList(targets)}.` };
      }
    }
    // Hidden pair
    for (let u = 0; u < 27; u++) {
      const where = {};
      for (let d = 1; d <= 9; d++) {
        const pos = UNITS[u].filter(i => !g[i] && (c[i] & (1 << d)));
        if (pos.length === 2) where[d] = pos;
      }
      const ds = Object.keys(where).map(Number);
      for (let x = 0; x < ds.length; x++) for (let y = x + 1; y < ds.length; y++) {
        const [p, q] = where[ds[x]];
        const [p2, q2] = where[ds[y]];
        if (p !== p2 || q !== q2) continue;
        const keep = (1 << ds[x]) | (1 << ds[y]);
        const elims = [];
        for (const t of [p, q]) for (const d of digitsOf(c[t] & ~keep)) elims.push([t, d]);
        if (!elims.length) continue;
        return { type: 'hiddenpair', name: 'Cặp đôi ẩn', level: 2, digits: [ds[x], ds[y]], cells: [p, q], area: UNITS[u], elims,
          text: `Trong ${unitName(u)}, số ${ds[x]} và ${ds[y]} chỉ có thể nằm ở ${cellName(p)} và ${cellName(q)}. Vậy hai ô này phải là ${ds[x]} và ${ds[y]}, loại các khả năng khác của chúng (${joinDigits([...new Set(elims.map(e => e[1]))].sort())}).` };
      }
    }
    return null;
  }

  function applyStep(g, elim, s) {
    if (s.digit && s.cell !== undefined && !s.elims) g[s.cell] = s.digit;
    if (s.elims) for (const [i, d] of s.elims) elim[i] |= 1 << d;
  }

  /* Solve by logic only. Returns highest technique level used, or 3 if stuck. */
  function logicLevel(g0) {
    const g = g0.slice(), elim = new Array(81).fill(0);
    let level = 0;
    while (g.includes(0)) {
      const s = findStep(g, elim);
      if (!s || s.type === 'contradiction') return 3;
      level = Math.max(level, s.level);
      applyStep(g, elim, s);
    }
    return level;
  }

  function mrvCell(g, c) {
    let best = -1, bc = 10;
    for (let i = 0; i < 81; i++) if (!g[i] && pop(c[i]) < bc) { bc = pop(c[i]); best = i; }
    return best;
  }

  /* Full step-by-step trace. Each step carries the board after it. */
  function solveSteps(g0) {
    const bad = conflicts(g0);
    if (bad.size) return { status: 'conflict', cells: [...bad] };
    const res = countSolutions(g0, 2);
    if (res.aborted) return { status: 'timeout' };
    if (res.count === 0) return { status: 'none' };
    if (res.count > 1) return { status: 'multiple', solution: res.solution };
    const g = g0.slice(), elim = new Array(81).fill(0), steps = [];
    let level = 0, trials = 0;
    const push = s => { s.grid = g.slice(); s.elim = elim.slice(); steps.push(s); };
    while (g.includes(0)) {
      const s = findStep(g, elim);
      if (s && s.type !== 'contradiction') {
        applyStep(g, elim, s);
        level = Math.max(level, s.level);
        push(s);
        continue;
      }
      if (s) return { status: 'error', text: s.text }; // cannot happen for a valid unique puzzle
      // No logical step: trial and error on the cell with fewest candidates.
      level = 3;
      const c = candidates(g, elim), i = mrvCell(g, c), opts = digitsOf(c[i]);
      for (let k = 0; k < opts.length; k++) {
        const d = opts[k], t = g.slice();
        t[i] = d;
        const remaining = digitsOf(candidates(g, elim)[i]);
        if (remaining.length === 1) {
          g[i] = d;
          push({ type: 'forced', name: 'Còn lại sau khi quay lui', level: 3, cell: i, digit: d, cells: [i], area: PEERS[i],
            text: `Các khả năng khác của ${cellName(i)} đều đã dẫn tới mâu thuẫn, nên ô này phải là ${d}.` });
          break;
        }
        const r = countSolutions(t, 1);
        trials++;
        if (!r.count) {
          elim[i] |= 1 << d;
          push({ type: 'backtrack', name: 'Thử và quay lui', level: 3, cell: i, digit: d, cells: [i], area: [], elims: [[i, d]], nodes: r.nodes,
            text: `Thử đặt ${d} vào ${cellName(i)}. Tìm kiếm tiếp từ đây gặp mâu thuẫn ở mọi nhánh (đã thử ${r.nodes} lần điền). Quay lui và loại ${d} khỏi ô này.` });
        } else {
          g[i] = d;
          push({ type: 'guess', name: 'Đoán (thử một nhánh)', level: 3, cell: i, digit: d, cells: [i], area: [],
            text: `Không còn suy luận nào áp dụng được. Chọn ${cellName(i)} vì ô này ít khả năng nhất (${joinDigits(remaining)}), thử đặt ${d}. Nếu về sau gặp mâu thuẫn sẽ phải quay lui.` });
          break;
        }
      }
    }
    return { status: 'unique', steps, level, trials, solution: res.solution };
  }

  const LEVELS = ['Dễ', 'Dễ', 'Trung bình', 'Khó', 'Rất khó'];
  function rate(g) {
    const r = solveSteps(g);
    if (r.status !== 'unique') return { status: r.status };
    const lv = r.level === 3 && r.trials >= 4 ? 4 : r.level;
    const used = {};
    for (const s of r.steps) used[s.name] = (used[s.name] || 0) + 1;
    return { status: 'unique', level: r.level, score: lv, label: LEVELS[lv], steps: r.steps.length, trials: r.trials,
      clues: g.filter(Boolean).length, used };
  }

  /* Hint for a player: their entries are checked against the solution,
     then logic runs until it places a digit (eliminations shown along the way). */
  function hint(g, solution) {
    const bad = conflicts(g);
    if (bad.size) return { type: 'conflict', cells: [...bad], text: `Có số trùng nhau ở ${cellList([...bad])}. Sửa các ô này trước đã.` };
    if (solution) {
      const wrong = [];
      for (let i = 0; i < 81; i++) if (g[i] && g[i] !== solution[i]) wrong.push(i);
      if (wrong.length) return { type: 'wrong', cells: wrong, text: `${wrong.length === 1 ? 'Ô' : 'Các ô'} ${cellList(wrong)} đang điền sai so với lời giải duy nhất của đề.` };
    }
    if (!g.includes(0)) return { type: 'done', cells: [], text: 'Lưới đã đầy và đúng. Xong rồi!' };
    const w = g.slice(), elim = new Array(81).fill(0), pre = [];
    for (let n = 0; n < 60; n++) {
      const s = findStep(w, elim);
      if (!s || s.type === 'contradiction') break;
      if (!s.elims) return Object.assign(s, { pre });
      pre.push(s);
      applyStep(w, elim, s);
    }
    const c = candidates(g), i = mrvCell(g, c);
    if (solution && i >= 0) return { type: 'reveal', name: 'Cần thử và quay lui', level: 3, cell: i, digit: solution[i], cells: [i], area: [], pre: [],
      text: `Từ đây không còn suy luận đơn giản nào. Ô ít khả năng nhất là ${cellName(i)} (${joinDigits(digitsOf(c[i]))}); đáp án đúng của ô này là ${solution[i]}.` };
    return null;
  }

  function generate(target, rand = Math.random, tries = 40) {
    const want = { easy: 1, medium: 2, hard: 3 }[target] || 2;
    let best = null;
    for (let t = 0; t < tries; t++) {
      const sol = countSolutions(new Array(81).fill(0), 1, { rand }).solution;
      const g = sol.slice();
      const order = shuffle(Array.from({ length: 41 }, (_, i) => i), rand);
      const floor = want === 1 ? 34 + Math.floor(rand() * 5) : 17;
      for (const i of order) {
        const pair = i === 40 ? [40] : [i, 80 - i];
        if (g.filter(Boolean).length - pair.length < floor) continue;
        const keep = pair.map(j => g[j]);
        pair.forEach(j => { g[j] = 0; });
        let ok = countSolutions(g, 2).count === 1;
        if (ok && want < 3 && logicLevel(g) > want) ok = false;
        if (!ok) pair.forEach((j, k) => { g[j] = keep[k]; });
      }
      const r = rate(g);
      if (r.level === want) return { puzzle: g, solution: sol, rating: r };
      if (!best || Math.abs(r.level - want) < Math.abs(best.rating.level - want)) best = { puzzle: g, solution: sol, rating: r };
    }
    return best;
  }

  const api = { parse, stringify, conflicts, candidates, countSolutions, findStep, applyStep, logicLevel, solveSteps, rate, hint, generate,
    digitsOf, cellName, ROW, COL, BOX, UNITS, PEERS, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sudoku = api;
})(typeof self !== 'undefined' ? self : this);
