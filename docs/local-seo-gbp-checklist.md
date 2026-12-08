# Local SEO: Google Business Profile, Zalo OA và đồng bộ NAP (checklist cho anh Nguyên)

Hiện trạng ngày 07/12/2026: shop **chưa có** Google Business Profile (GBP), **chưa có** Zalo OA. Kênh chính thức duy nhất là Facebook https://www.facebook.com/banghecafe.ee/ . Tài liệu này không tạo hồ sơ nào: mọi bước dưới đây do chủ shop làm ngoài website. Repo chỉ đổi khi đã có hồ sơ thật (mục 8).

Nguyên tắc: không tạo địa điểm, giờ mở cửa, biển hiệu hay thông tin nào chưa có thật.

## Quyết định hiện tại (07/12/2026)

Anh Nguyên trả lời ngày 07/12/2026:

- Hai địa điểm (xưởng HCM, xưởng Hà Nội) là kho chứa hàng, **không có biển tên shop**.
- Khách đến xem hàng **chỉ khi hẹn trước**.
- Giờ kho: 8h–20h, thứ Hai đến thứ Bảy, cho cả hai kho.
- Mọi đơn gửi qua đơn vị vận chuyển; shop không tự chở hàng hay đến tận nơi khách.
- Không cần Zalo OA.
- Chưa định tạo Google Business Profile.

**Kết luận: chưa tạo GBP (phương án C, mục 4).** Theo các hướng dẫn của Google ở mục 2, shop hiện chưa đủ điều kiện cho kiểu hồ sơ nào:

- *Hồ sơ địa điểm (hoặc lai):* địa chỉ hiện trên Google phải có biển tên cố định, và địa điểm phải có người tiếp khách trực tiếp trong giờ công bố. Hai kho không có biển, và chỉ tiếp khách theo hẹn; doanh nghiệp chỉ làm theo hẹn thì Google bảo không khai giờ.
- *Hồ sơ khu vực dịch vụ:* dành cho doanh nghiệp đến tận nơi hoặc tự giao tới khách ("visits or delivers to customers directly"). Shop gửi mọi đơn qua đơn vị vận chuyển, không gặp khách tại nơi khách.

Xem lại checklist này khi shop có một điểm tiếp khách thật: có biển tên cố định và có người tiếp khách trong giờ công bố, hoặc khi shop tự giao hàng tới khách trong một khu vực cụ thể. Đến lúc đó mới dùng mục 3 tới mục 6. Việc cần làm ngay chỉ là đồng bộ Facebook (mục 7).

## 1. NAP chuẩn (tên, địa chỉ, điện thoại)

Mọi hồ sơ ngoài site phải chép **y nguyên** từ site. Nguồn trong code là `src/config/site.ts` (`contact`, `workshops`) và `src/lib/seo/json-ld.ts` (`BRAND_NAME`, `PHONE_E164`).

| Trường | Giá trị | Nguồn |
|---|---|---|
| Tên | Nội Thất Minh Phúc | `BRAND_NAME`, `src/lib/seo/json-ld.ts` |
| Hotline (gọi và Zalo) | 0799 169 486 (quốc tế: +84 799 169 486) | `contact.hotline`, `PHONE_E164` |
| Email | noithatminhphuc.nc@gmail.com | `contact.email` |
| Website | https://www.noithatminhphuc.com | `PRODUCTION_SITE`, `src/lib/seo/site-url.ts` |
| Xưởng Hồ Chí Minh | Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh | `workshops[0]` |
| Xưởng Hà Nội | Đường liên thôn, xã Phượng Dực, Hà Nội | anh Nguyên chốt 07/12/2026 (#66, #68) |

**Lưu ý địa chỉ Hà Nội.** Trên `main` (07/12/2026), `workshops[1]` trong `src/config/site.ts` còn ghi `Đường liên thôn, Phượng Dực` / `Phú Xuyên` / `Hà Nội`, tức "Đường liên thôn, Phượng Dực, Phú Xuyên, Hà Nội". "Phú Xuyên" (và "Đông Anh") là sai; việc sửa `site.ts` và các test ghim chuỗi này thuộc #68. Trước khi điền địa chỉ lên bất kỳ hồ sơ nào: mở `src/config/site.ts` sau khi #68 merge, xem `workshopAddress()` cho ra đúng dòng nào, và chép đúng dòng đó. Nếu chữ trên site và dòng ở bảng trên khác nhau, sửa site trước rồi mới điền hồ sơ, để NAP chỉ có một bản.

**Link bản đồ.** `mapUrl` của hai xưởng (`maps.app.goo.gl/YMZACVKR5y1SdcBb8`, `maps.app.goo.gl/B9JwCa4grUPTy7Wz5`) mở ra một điểm tọa độ thả ghim (kiểm ngày 07/12/2026), không phải hồ sơ doanh nghiệp trên Google Maps. Tức là hiện chưa có hồ sơ nào để nhận quyền; vẫn nên tìm lại trước khi tạo (mục 6, bước 1).

**Giờ.** Site có hai câu giờ đã xác nhận ngày 03/12/2026 trong `src/data/shop-policy.json`: "Tư vấn 8h–21h." (`consultationHours`) và "Kho mở cửa 8h–20h." (`warehouseHours`). Anh Nguyên bổ sung ngày 07/12/2026: giờ kho áp cho cả hai kho, thứ Hai đến thứ Bảy, và khách đến xem hàng phải hẹn trước. Site chưa ghi "thứ Hai đến thứ Bảy"; không điền giờ nào khác ngoài các giờ này lên bất kỳ hồ sơ nào.

## 2. Điều kiện của Google (tra ngày 07/12/2026)

Nguồn chính: [Guidelines for representing your business on Google](https://support.google.com/business/answer/3038177) và [Business eligibility and ownership guidelines](https://support.google.com/business/answer/13763036). Việt Nam có trong [danh sách quốc gia được hỗ trợ](https://support.google.com/business/answer/6270107).

- **Tiếp khách trực tiếp.** "To qualify for a Business Profile, a business must make in-person contact with customers during its stated hours." Doanh nghiệp chỉ bán online không đủ điều kiện ("online-only businesses") ([nguồn](https://support.google.com/business/answer/13763036)).
- **Hai kiểu hồ sơ.** Doanh nghiệp có địa điểm khách đến được (storefront), hoặc doanh nghiệp khu vực dịch vụ (service-area business): "A business that visits or delivers to customers directly but doesn't serve customers at their business address." Kiểu lai (hybrid) hiện địa chỉ và thêm khu vực dịch vụ khi địa điểm "staffed by your team and able to receive customers during its stated hours" ([nguồn](https://support.google.com/business/answer/3038163), [nguồn](https://support.google.com/business/answer/3038177)).
- **Ẩn địa chỉ.** "If you're a service-area business, you should hide your business address from customers." Không tiếp khách tại địa chỉ thì "remove your address from your Business Profile" và chỉ để khu vực dịch vụ ([nguồn](https://support.google.com/business/answer/3038177), [nguồn](https://support.google.com/business/answer/9157481)).
- **Khu vực dịch vụ.** Tối đa 20 khu vực, khai theo tỉnh/thành, quận/huyện hoặc mã bưu chính, không dùng bán kính; tổng phạm vi không nên quá khoảng 2 giờ lái xe từ địa điểm ([nguồn](https://support.google.com/business/answer/3038163)). "Giao toàn quốc" không khai được thành khu vực dịch vụ.
- **Biển hiệu.** "Businesses showing their address on Google should maintain permanent fixed signage of their business name at the address." ([nguồn](https://support.google.com/business/answer/3038177))
- **Cấm địa chỉ ảo.** Văn phòng ảo, hộp thư, P.O. box không đủ điều kiện; địa chỉ thuê chỉ để nhận thư mà không hoạt động ở đó "isn't eligible for a Business Profile" ([nguồn](https://support.google.com/business/answer/3038177)).
- **Giờ.** Khai giờ tiếp khách thường lệ; doanh nghiệp "that operate only by appointment" thì không nên khai giờ ([nguồn](https://support.google.com/business/answer/3038177)).
- **Tên.** Đúng tên dùng ngoài đời (biển, website, hóa đơn); không thêm khẩu hiệu, mô tả sản phẩm, địa danh, số điện thoại hay URL vào tên ([nguồn](https://support.google.com/business/answer/3038177)). Ví dụ không được đặt "Nội Thất Minh Phúc - Bàn ghế cafe giá xưởng Bình Chánh".
- **Một hồ sơ mỗi địa điểm.** "There should only be one profile per business"; mỗi địa điểm không quá một hồ sơ ([nguồn](https://support.google.com/business/answer/3038177)). Hai xưởng tối đa hai hồ sơ, và mỗi xưởng phải tự đạt các điều kiện trên.
- **Điện thoại, website.** Số điện thoại nối tới đúng địa điểm, do doanh nghiệp trực tiếp quản lý; không dùng URL hay số điện thoại chuyển hướng sang trang khác, "including pages created on social media sites" ([nguồn](https://support.google.com/business/answer/3038177)). Ô website điền https://www.noithatminhphuc.com, không điền link Facebook.
- **Xác minh.** Google tự chọn cách xác minh (điện thoại, tin nhắn, email, quay video, gọi video trực tiếp, bưu thiếp), không đổi được. Gọi video chỉ trong giờ làm việc của địa điểm và phải cho thấy biển bên ngoài hoặc biển tên đường, hàng hóa/dụng cụ, và bằng chứng quản lý (khu vực nhân viên, chìa khóa, giấy tờ) ([nguồn](https://support.google.com/business/answer/7107242)).

## 3. Áp vào thực tế shop

| Điều kiện | Thực tế đã xác nhận | Đánh giá |
|---|---|---|
| Tiếp khách trực tiếp trong giờ công bố | Không có showroom; hai địa điểm là kho; khách đến xem hàng chỉ khi hẹn trước | **Không đạt** kiểu địa điểm: không có giờ tiếp khách công bố; chỉ làm theo hẹn thì không khai giờ |
| Biển hiệu cố định tên shop | Hai kho không có biển tên shop | **Không đạt** để hiện địa chỉ trên Google |
| Không phải địa chỉ ảo | Hai kho là nơi shop hoạt động thật | Đạt |
| Khu vực dịch vụ | Giao toàn quốc, khách chịu phí ship; mọi đơn gửi đơn vị vận chuyển, shop không tự chở hay đến tận nơi | **Không đạt:** không đến hay tự giao tới khách; "toàn quốc" cũng không khai được |
| Giờ | "Tư vấn 8h–21h."; kho 8h–20h, thứ Hai đến thứ Bảy, cả hai kho, khách phải hẹn trước | Đã rõ; dùng cho Facebook (mục 7) |
| Tên đúng ngoài đời | Site dùng "Nội Thất Minh Phúc"; hai kho không có biển | Không áp dụng khi chưa tạo GBP |
| Điện thoại theo địa điểm | Hai xưởng dùng chung hotline 0799 169 486 | Dùng được (số do shop quản lý), nhưng Google ưu tiên số riêng từng địa điểm |

## 4. Phương án (hiện tại: C)

- **A. Hồ sơ địa điểm (hoặc lai) cho từng xưởng đạt điều kiện.** Hiện địa chỉ đúng như mục 1, có thể thêm khu vực dịch vụ quanh xưởng. Chỉ làm được khi xưởng đó có biển tên cố định và có người tiếp khách trong giờ khai trên hồ sơ. Xưởng nào không đạt thì không tạo hồ sơ cho xưởng đó.
- **B. Hồ sơ khu vực dịch vụ, ẩn địa chỉ.** Chỉ hợp khi shop tự chở hàng tới khách (không chỉ gửi đơn vị vận chuyển) và khai được khu vực cụ thể quanh xưởng (tối đa 20, khoảng 2 giờ lái xe), không khai "toàn quốc". Vẫn phải xác minh, có thể bằng video ở xưởng.
- **C. Chưa tạo GBP.** Giữ website và Facebook làm nguồn chính, như hiện nay. Hợp khi chưa xưởng nào đạt A hay B; làm lại checklist này khi điều kiện thay đổi. **Đây là phương án hiện tại** (mục "Quyết định hiện tại").

## 5. Câu hỏi còn mở

1. Có ghi "thứ Hai đến thứ Bảy" và "hẹn trước khi đến xem hàng" lên site không, để site và Facebook nói cùng một giờ? Nếu có, sửa câu trong `src/data/shop-policy.json` (thuộc #68), không sửa ở đây.

Chỉ khi xem lại việc tạo GBP (mục "Quyết định hiện tại") mới cần hỏi thêm: tên ghi trên biển và hóa đơn, và tài khoản Google nào làm chủ hồ sơ.

## 6. Các bước tạo và xác minh GBP (chưa làm; chỉ dùng khi xem lại và đạt A hoặc B)

- [ ] 1. Tìm trên Google Maps "Nội Thất Minh Phúc" kèm "Bình Chánh" / "Phượng Dực". Nếu đã có hồ sơ chưa xác minh, chọn "Claim this business" thay vì tạo mới; nếu hồ sơ đã có chủ, xin quyền sở hữu ([nguồn](https://support.google.com/business/answer/2911778)).
- [ ] 2. Tạo tại https://business.google.com/add , đăng nhập bằng tài khoản Google của shop sẽ làm chủ hồ sơ.
- [ ] 3. Tên: đúng tên trên biển, không thêm từ khóa, địa danh hay số điện thoại.
- [ ] 4. Danh mục: chọn danh mục mô tả đúng việc shop làm tại xưởng đó; không chọn "showroom" vì shop không có showroom.
- [ ] 5. Địa chỉ: chép đúng dòng của xưởng ở mục 1 (bản trên site sau #68). Phương án B: không để địa chỉ hiện trên hồ sơ, chỉ khai khu vực dịch vụ ([nguồn](https://support.google.com/business/answer/9157481)); nếu màn hình tạo hồ sơ vẫn đòi địa chỉ để xác minh thì nhập đúng địa chỉ xưởng, không nhập địa chỉ khác.
- [ ] 6. Khu vực dịch vụ (nếu có): tỉnh/thành, quận/huyện cụ thể quanh xưởng, tối đa 20, không quá khoảng 2 giờ lái xe.
- [ ] 7. Điện thoại 0799 169 486; website https://www.noithatminhphuc.com .
- [ ] 8. Giờ: chỉ khai giờ tiếp khách thật đã xác nhận. Nếu chỉ tiếp theo hẹn thì không khai giờ.
- [ ] 9. Xác minh theo cách Google đưa ra. Nếu là video: quay tại xưởng, trong giờ đã khai, cho thấy biển, hàng hóa và bằng chứng quản lý. Trong lúc chờ mã bưu thiếp (thường tới trong 14 ngày, hết hạn sau 30 ngày) không sửa tên, địa chỉ, danh mục.
- [ ] 10. Không đăng ảnh, đánh giá hay bài viết giả. Ảnh chỉ dùng ảnh thật của xưởng và hàng.
- [ ] 11. Gửi lại cho người làm site: link chia sẻ của từng hồ sơ (nút "Chia sẻ" trên Google Maps) để làm mục 8.

## 7. Đồng bộ Facebook

Facebook https://www.facebook.com/banghecafe.ee/ (làm ngay, không phụ thuộc GBP):

- [ ] Tên trang, số điện thoại, email khớp mục 1.
- [ ] Địa chỉ hai xưởng khớp mục 1; xóa "Phú Xuyên", "Đông Anh" nếu có.
- [ ] Ô website là https://www.noithatminhphuc.com .
- [ ] Giờ: chỉ giờ đã xác nhận (tư vấn 8h–21h; kho 8h–20h, thứ Hai đến thứ Bảy, xem hàng phải hẹn trước); không ghi "showroom".
- [ ] Mô tả không nói trái `src/data/shop-policy.json` (giá cố định, không giá sỉ, khách chịu phí ship, giao toàn quốc).

Zalo OA: không có kế hoạch tạo (anh Nguyên, 07/12/2026). Link `https://zalo.me/0799169486` trên site (`contact.zaloHref`) là Zalo của số hotline, không phải OA, và không đưa vào `sameAs`.

## 8. Cập nhật website khi đã có hồ sơ thật

- **`Organization.sameAs`.** Organization JSON-LD dựng trong `organizationNode()` ở `src/lib/seo/json-ld.ts`; nó xuất ở trang chủ (`organizationJsonLd()` trong `src/pages/index.astro`) và làm `author`/`publisher` của mọi bài blog (`blogPostingJsonLd()`). Hiện chưa có `sameAs`. Nếu sau này có GBP đã xác minh, thêm URL hồ sơ vào `sameAs` tại đây. Chỉ thêm URL hồ sơ thật, đã xác minh; không thêm link tìm kiếm hay link ghim tọa độ.
- **Test cần sửa cùng lúc.** `tests/seo-json-ld.test.mjs` ghim đúng các khóa của Organization (`name`, `url`, `logo`, `telephone`, `areaServed`), và `tests/dist/dist-seo.test.mjs` ghim Organization trên bản build; thêm `sameAs` phải sửa hai test này cho đúng thiết kế mới. `sameAs` chứa một URL tuyệt đối là khóa kỹ thuật, không vào sổ chữ hiển thị (README, mục "Visible copy ledger"), nhưng vẫn chạy `pnpm build` và `pnpm test:dist` để chắc.
- **Facebook trong `sameAs`.** Facebook đã là kênh chính thức nhưng hiện cũng chưa nằm trong `sameAs`; việc này thuộc entity graph JSON-LD (#74), không làm ở đây.
- **Link bản đồ.** Nếu hồ sơ GBP ra đời, có thể thay `mapUrl` (ghim tọa độ) của xưởng đó trong `workshops` bằng link hồ sơ; đó là đổi `hasMap` của FurnitureStore và link "bản đồ" trên site, làm trong một PR riêng có anh duyệt.
- **NAP.** Sau mọi thay đổi địa chỉ hay số điện thoại trên site, làm lại mục 7 và sửa hồ sơ GBP cho khớp.
