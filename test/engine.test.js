const S = require(process.argv[2] || require('path').join(__dirname, '..', 'sudoku.js'));
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fail++; };
const valid = g => g.every(v => v >= 1 && v <= 9) && S.conflicts(g).size === 0;

const cases = [
  ['Wikipedia (dễ)', '530070000600195000098000060800060003400803001700020006060000280000419005000080079', '534678912672195348198342567859761423426853791713924856961537284287419635345286179'],
  ['Arto Inkala (rất khó)', '800000000003600000070090200050007000000045700000100030001000068008500010090000400', '812753649943682175675491283154237896369845721287169534521974368438526917796318452'],
  ['Norvig hard1', '4.....8.5.3..........7......2.....6.....8.4......1.......6.3.7.5..2.....1.4......', null],
  ['17 gợi ý', '000000010400000000020000000000050407008000300001090000300400200050100000000806000', null],
  ['Easter Monster', '1.......2.9.4...5...6...7...5.9.3.......7.......85..4.7.....6...3...9.8...2.....1', null],
  ['Chống quay lui (Norvig)', '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9', null],
];
for (const [name, p, sol] of cases) {
  const g = S.parse(p);
  const t0 = Date.now();
  const r = S.solveSteps(g);
  const ms = Date.now() - t0;
  const last = r.steps && r.steps[r.steps.length - 1].grid;
  ok(r.status === 'unique', `${name}: một lời giải duy nhất`);
  ok(last && valid(last) && last.every((v, i) => !g[i] || g[i] === v), `${name}: lời giải từng bước hợp lệ, giữ nguyên đề (${r.steps && r.steps.length} bước, ${ms} ms)`);
  ok(last && S.stringify(last) === S.stringify(r.solution), `${name}: từng bước khớp lời giải tìm kiếm`);
  if (sol) ok(S.stringify(last) === sol, `${name}: khớp lời giải đã biết`);
  const rt = S.rate(g);
  console.log(`   độ khó: ${rt.label}, gợi ý ban đầu ${rt.clues}, thử/quay lui ${rt.trials}, kỹ thuật:`, JSON.stringify(rt.used));
  // every step after the first is consistent with the solution
  ok(r.steps.every(s => s.grid.every((v, i) => !v || v === r.solution[i]) && s.elim.every((m, i) => !(m & (1 << r.solution[i])))), `${name}: không bước nào đặt sai hoặc loại nhầm đáp án`);
  ok(r.steps.every(s => typeof s.text === 'string' && s.text.length > 10), `${name}: bước nào cũng có lời giải thích`);
}
// Invalid inputs
const dup = S.parse('550070000600195000098000060800060003400803001700020006060000280000419005000080079');
ok(S.solveSteps(dup).status === 'conflict' && S.conflicts(dup).has(0) && S.conflicts(dup).has(1), 'Đề trùng số: báo xung đột đúng ô');
const none = S.parse('123456780000000009' + '0'.repeat(63));
ok(S.conflicts(none).size === 0 && S.solveSteps(none).status === 'none', 'Đề không trùng số nhưng vô nghiệm: báo vô nghiệm');
const multi = S.parse('530070000600195000098000060800060003400803001700020006060000280000419005000080000');
ok(S.solveSteps(multi).status === 'multiple', 'Đề thiếu gợi ý: báo nhiều lời giải');
ok(S.solveSteps(new Array(81).fill(0)).status === 'multiple', 'Lưới trống: báo nhiều lời giải');
ok(S.parse('123') === null, 'Chuỗi sai độ dài bị từ chối');

// Hints
const wiki = S.parse(cases[0][1]), wsol = S.parse(cases[0][2]);
const h = S.hint(wiki, wsol);
ok(h && h.digit === wsol[h.cell] && wiki[h.cell] === 0, `Gợi ý đề dễ: ${h.text}`);
const wrongG = wiki.slice(); wrongG[2] = wsol[2] === 1 ? 2 : 1;
const hw = S.hint(wrongG, wsol);
ok(hw.type === 'wrong' || hw.type === 'conflict', `Gợi ý khi điền sai: ${hw.text}`);
const ink = S.parse(cases[1][1]), isol = S.parse(cases[1][2]);
let gg = ink.slice(), n = 0;
while (gg.includes(0) && n < 100) { const x = S.hint(gg, isol); if (!x || x.cell === undefined) break; ok(x.digit === isol[x.cell], `Gợi ý đề khó #${++n} đúng (${x.type})`); gg[x.cell] = x.digit; if (n > 3) break; }

// Generator
for (const lv of ['easy', 'medium', 'hard']) {
  for (let k = 0; k < 4; k++) {
    const t0 = Date.now();
    const r = S.generate(lv);
    const ms = Date.now() - t0;
    const cnt = S.countSolutions(r.puzzle, 3).count;
    const solvedOk = S.stringify(S.countSolutions(r.puzzle, 1).solution) === S.stringify(r.solution);
    ok(cnt === 1 && solvedOk, `Tạo đề ${lv} #${k + 1}: đúng một lời giải (${r.puzzle.filter(Boolean).length} gợi ý, ${r.rating.label}, ${ms} ms)`);
    ok(({ easy: 1, medium: 2, hard: 3 })[lv] === r.rating.level, `   mức độ khớp yêu cầu`);
  }
}
console.log(fail ? `\n${fail} lỗi` : '\nTất cả đều qua');
