# Checklist audit nội dung (người audit đọc kỹ từng bài)

Đầu vào mỗi slug: `articles/{slug}.md` (bài do Gemini 4 Hydrogen viết), `outlines/{slug}.md`, `research/{slug}.md`, `brief.md`.

## Tiêu chí
1. **Dữ kiện:** mọi số liệu (kích thước, giá, độ dày, tải trọng, %…) phải có trong outline/research. Số research ghi "1 nguồn" không được viết như sự thật chắc chắn → thêm "tham khảo", "một số nhà sản xuất công bố", hoặc bỏ. Số không có nguồn → bỏ hoặc sửa theo research.
2. **Thương hiệu:** chỉ dùng dữ kiện trong brief. Không bịa năm kinh nghiệm, số khách, thời hạn bảo hành, miễn phí vận chuyển, showroom, giá của Minh Phúc, đội ngũ thiết kế/thi công… Phải nói bán & giao hàng toàn quốc.
3. **Bao phủ outline:** đủ các H2/H3 và ý bắt buộc; sapo trả lời ngay search intent; FAQ đủ.
4. **Thống nhất toàn bộ 20 bài:**
   - Bàn cafe tiêu chuẩn cao 72–75 cm (bài kích thước có thể nêu khoảng 70–75 cm nhưng ghi 72–75 cm là phổ biến); mặt ghế 42–46 cm; chênh lệch mặt bàn – mặt ghế 27–30 cm.
   - Bộ thấp kiểu cóc/vỉa hè: bàn khoảng 50–55 cm, ghế 30–36 cm.
   - Khoảng cách giữa hai mép bàn 80–100 cm (tối thiểu 60 cm); lối đi chính 120–150 cm.
   - Không có mâu thuẫn số liệu bên trong cùng một bài (sapo – thân bài – bảng – FAQ).
5. **Pháp lý/quy định:** không nêu mức phạt, mức phí, số hiệu văn bản nếu research chưa kiểm chứng; dùng câu khuyên hỏi cơ quan địa phương.
6. **Tiếng Việt:** sửa lỗi chính tả, dấu, câu cụt/câu dịch máy, lặp ý/lặp từ, sáo rỗng, giọng tuyệt đối hóa không cần thiết ("tuyệt đối", "100%", "tốt nhất"), ngôi xưng không nhất quán (chọn "bạn"/"chủ quán").
7. **SEO on-page:** title ≤ 60 ký tự, meta 140–160 ký tự, từ khóa ở H1/sapo/≥1 H2, anchor internal link tự nhiên và không lặp một anchor quá 2 lần, không link ngoài, không tự link chính nó.
8. **Không nhắc tên đối thủ.**
9. **AEO/GEO** (theo writer-prompt-template.txt):
   - Có `## Tóm tắt nhanh` ngay sau sapo, 3–5 gạch đầu dòng chứa con số/kết luận cốt lõi, khớp thân bài.
   - Câu đầu mỗi H2 trả lời trực diện, đọc riêng vẫn hiểu (không "như đã nói ở trên").
   - FAQ: 4–6 câu H3 kết thúc bằng "?", mỗi câu trả lời 40–80 từ, câu đầu trả lời thẳng (Có/Không/con số).
   - Có bảng Markdown cho so sánh/kích thước/giá; đoạn văn ngắn, không quá 2 đoạn > 110 từ.
   - Frontmatter có `author` và `updatedAt`.

## Cách sửa
- Sửa trực tiếp `articles/{slug}.md` bằng chỉnh sửa tối thiểu, giữ cấu trúc và giọng văn; không viết lại toàn bài.
- Sau khi sửa chạy `python3 audit-seo-articles.py {slug...}` trong thư mục plan, phải không còn cảnh báo (hoặc giải thích vì sao chấp nhận).
- Ghi `audit/{slug}.md`: điểm chất lượng trước/sau (thang 10), danh sách lỗi đã sửa (trích ngắn trước → sau), vấn đề còn tồn đọng cần người quyết.
