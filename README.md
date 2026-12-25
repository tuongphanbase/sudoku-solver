# Giải Sudoku từng bước

Trang web: https://tuongphanbase.github.io/sudoku-solver/

Ứng dụng giải Sudoku 9x9 chạy hoàn toàn trong trình duyệt, không cần máy chủ.

- Nhập đề, hoặc tạo đề mới ở mức Dễ, Trung bình, Khó (đề nào cũng có đúng một lời giải).
- Tô đỏ số trùng ngay khi gõ; báo đề vô nghiệm hoặc có nhiều lời giải.
- Giải ngay, giải từng bước có giải thích tiếng Việt (số duy nhất, chỗ duy nhất, khóa ứng viên, cặp đôi, thử và quay lui).
- Gợi ý ô tiếp theo, kiểm tra ô sai, chấm độ khó.

## Chạy

Mở `index.html` trong trình duyệt. Toàn bộ logic nằm trong `sudoku.js`.

## Kiểm thử

```sh
node test/engine.test.js          # bộ giải
npm install && npm test           # toàn bộ, gồm giao diện (cần jsdom)
```
