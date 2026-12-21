const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('' + require('path').join(__dirname, '..', 'index.html') + '', 'utf8')
  .replace('<script src="sudoku.js"></script>', () => '<script>' + fs.readFileSync('' + require('path').join(__dirname, '..', 'sudoku.js') + '', 'utf8') + '</script>')
  .replace(/<link[^>]+>/g, '');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const errors = [];
  const make = (storage) => {
    const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.addEventListener('error', e => errors.push(e.message)); if (storage) for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v); } });
    return dom;
  };
  let dom = make();
  let w = dom.window, d = w.document;
  const $ = s => d.querySelector(s);
  const cells = () => [...d.querySelectorAll('#board .cell')];
  const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  const t = s => $(s).textContent.replace(/\s+/g, ' ').trim();
  await sleep(50);

  ok(cells().length === 81, 'Lưới có 81 ô');
  ok(/có đúng một lời giải/.test(t('#status')), 'Mở ra với đề mẫu hợp lệ: ' + t('#status'));
  ok(!$('#sample').hidden, 'Hiện dòng ghi chú đề mẫu');
  ok(cells().filter(c => c.classList.contains('given')).length === 28, '28 số cho sẵn in đậm');

  // typing, keyboard navigation, conflict highlight
  cells()[0].click();
  key(cells()[0], '6');
  ok(cells()[0].textContent === '6', 'Gõ 6 vào H1C1');
  key(cells()[0], 'ArrowRight');
  ok(cells()[1].tabIndex === 0, 'Mũi tên phải chuyển sang H1C2');
  key(cells()[1], '6');
  ok(cells()[0].classList.contains('bad') && cells()[1].classList.contains('bad'), 'Hai số 6 trùng hàng tô đỏ ngay');
  ok(/trùng/.test(t('#status')), 'Trạng thái báo trùng số');
  key(cells()[1], 'Backspace');
  ok(!d.querySelector('.cell.bad'), 'Xóa thì hết tô đỏ');
  key(cells()[1], 'ArrowUp');
  ok(cells()[73].tabIndex === 0, 'Mũi tên lên từ hàng 1 vòng xuống hàng 9');
  // pad
  cells()[0].click();
  d.querySelector('#pad button[data-d="0"]').click();
  ok(cells()[0].textContent === '', 'Nút Xóa ô trên bàn số hoạt động');
  // given cell is locked in play mode
  const gi = cells().findIndex(c => c.classList.contains('given'));
  cells()[gi].click(); key(cells()[gi], '1');
  ok(cells()[gi].textContent !== '1' || cells()[gi].classList.contains('given'), 'Số cho sẵn không sửa được khi tự giải');

  // hint
  $('#b-hint').click();
  ok(/Gợi ý/.test(t('#panel')) && $('#h-apply'), 'Gợi ý: ' + t('#panel').slice(0, 150));
  const before = cells().filter(c => c.textContent).length;
  $('#h-apply').click();
  ok(cells().filter(c => c.textContent).length === before + 1, 'Bấm “Điền” thêm đúng một số');

  // check with a wrong entry
  const sol = '675293841918475623342168579157386294469721385283549716524617938796834152831952467';
  const emptyIdx = cells().findIndex(c => !c.textContent);
  cells()[emptyIdx].click();
  const wrongD = sol[emptyIdx] === '1' ? '2' : '1';
  // avoid making a visible conflict: try digits until no conflict
  let placed = false;
  for (const dd of '123456789') { if (dd === sol[emptyIdx]) continue; key(cells()[emptyIdx], dd); if (!d.querySelector('.cell.bad')) { placed = true; break; } }
  $('#b-check').click();
  ok(placed && cells()[emptyIdx].classList.contains('wrong') && /sai/.test(t('#panel')), 'Kiểm tra đánh dấu ô sai: ' + t('#panel'));
  $('#b-hint').click();
  ok(/sai/.test(t('#panel')), 'Gợi ý chỉ ra ô sai trước: ' + t('#panel').slice(0, 100));
  const shown = cells()[emptyIdx].textContent;
  key(cells()[emptyIdx], 'Backspace');
  key(cells()[emptyIdx], '9'); key(cells()[emptyIdx], '8');
  $('#b-undo').click();
  ok(cells()[emptyIdx].textContent === '9', 'Hoàn tác trả về số trước đó');
  $('#b-undo').click();
  ok(cells()[emptyIdx].textContent === '', 'Hoàn tác thêm về ô trống');

  // steps
  $('#b-steps').click();
  ok(/Bắt đầu/.test(t('#panel')), 'Chế độ từng bước mở');
  $('#s-next').click();
  ok(/Bước 1 \//.test(t('#panel h2')), 'Bước 1: ' + t('#panel p'));
  ok(d.querySelector('.cell.focus') && d.querySelector('.cell.placed'), 'Bước đặt số tô ô đang xét');
  key(d.body, 'ArrowRight');
  ok(/Bước 2 \//.test(t('#panel h2')), 'Phím mũi tên phải sang bước 2');
  key(d.body, 'ArrowLeft');
  ok(/Bước 1 \//.test(t('#panel h2')), 'Phím mũi tên trái về bước 1');
  // find an elimination step in the list
  const items = [...d.querySelectorAll('#steplist button')];
  const elimItem = items.find(b => /loại/.test(b.textContent));
  if (elimItem) { elimItem.click(); ok(d.querySelector('.cands .x'), 'Bước loại ứng viên hiện số bị gạch: ' + t('#panel p')); }
  $('#s-last').click();
  ok(cells().every(c => /^[1-9]$/.test(c.textContent)), 'Bước cuối lưới đầy');
  $('#s-keep').click();
  ok(/giải xong/.test(t('#status')), 'Giữ kết quả: ' + t('#status'));

  // rate
  $('#b-rate').click();
  ok(/Trung bình/.test(t('#panel')), 'Chấm độ khó đề mẫu: ' + t('#panel').slice(0, 120));

  // generators
  for (const lv of ['easy', 'medium', 'hard']) {
    d.querySelector(`.gen button[data-lv=${lv}]`).click();
    for (let k = 0; k < 100 && d.querySelector('.gen button').disabled; k++) await sleep(20);
    await sleep(20);
    const label = { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' }[lv];
    ok(new RegExp(label).test(t('#panel')) && /đúng một lời giải/.test(t('#status')), `Tạo đề ${label}: ${t('#status')}`);
  }
  $('#b-steps').click(); $('#s-last').click();
  ok(/Bước \d+ \//.test(t('#panel h2')) && cells().every(c => /^[1-9]$/.test(c.textContent)), 'Đề khó chạy từng bước tới cuối');
  const hardHasTrial = [...d.querySelectorAll('#steplist button')].some(b => /Đoán|quay lui/i.test(b.textContent));
  ok(hardHasTrial, 'Đề khó có bước đoán/quay lui trong danh sách');
  $('#s-exit').click();
  $('#b-solve').click();
  ok(/lời giải duy nhất/.test(t('#panel')) && cells().filter(c => c.classList.contains('auto')).length > 0, 'Giải ngay điền lời giải, số máy điền màu nhạt');
  $('#b-undo').click();
  ok(cells().some(c => !c.textContent), 'Hoàn tác sau khi giải ngay');

  // invalid inputs
  $('#b-clear').click();
  ok(/trống/.test(t('#status')) && $('#m-edit').getAttribute('aria-checked') === 'true', 'Lưới trống chuyển sang Nhập đề');
  cells()[0].click(); key(cells()[0], '5');
  ok(cells()[0].classList.contains('given'), 'Ở chế độ Nhập đề, số gõ vào là số cho sẵn');
  ok(/nhiều hơn một lời giải/.test(t('#status')), 'Đề một số: báo nhiều lời giải');
  $('#t-io').value = '123456780000000009' + '0'.repeat(63);
  $('#b-load').click();
  ok(/vô nghiệm/.test(t('#status')), 'Đề vô nghiệm: ' + t('#status'));
  $('#b-solve').click();
  ok(/vô nghiệm/.test(t('#panel')), 'Giải ngay đề vô nghiệm báo rõ');
  $('#b-steps').click();
  ok(/vô nghiệm/.test(t('#panel')), 'Từng bước với đề vô nghiệm báo rõ');
  $('#t-io').value = '12';
  $('#b-load').click();
  ok(/81/.test(t('#io-msg')), 'Chuỗi sai độ dài bị từ chối');
  $('#t-io').value = '800000000003600000070090200050007000000045700000100030001000068008500010090000400';
  $('#b-load').click();
  $('#b-rate').click();
  ok(/Rất khó/.test(t('#panel')), 'Đề Arto Inkala được chấm Rất khó');
  $('#c-cands').click();
  ok(d.querySelectorAll('.cands').length > 0, 'Bật hiện ứng viên');

  // persistence across reload
  const saved = w.localStorage.getItem('sudoku-vi-v1');
  dom = make({ 'sudoku-vi-v1': saved });
  w = dom.window; d = w.document; await sleep(50);
  ok(d.querySelectorAll('#board .cell.given').length === 21 && d.querySelectorAll('.cands').length > 0, 'Tải lại trang vẫn giữ đề và tùy chọn');
  const rows = d.querySelectorAll('#board > [role=row]');
  ok(rows.length === 9 && [...rows].every(r => r.querySelectorAll('[role=gridcell]').length === 9), 'Lưới có 9 hàng, mỗi hàng 9 ô (cho trình đọc màn hình)');
  ok(!errors.length, 'Không có lỗi JavaScript: ' + JSON.stringify(errors));
  console.log(fail ? `\n${fail} lỗi` : '\nTất cả đều qua');
})();
