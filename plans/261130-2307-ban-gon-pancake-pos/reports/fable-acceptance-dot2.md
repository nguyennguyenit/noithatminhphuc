# Fable — đề nghiệm thu đợt 2 (B1–B22)

Agent `fable` (COUNSEL), id `FableAcceptanceDot2`, model `anthropic/claude-fable-5-2` (mức thinking tôi không tự đọc được, Main đối chiếu `cfg://modelRoles`), 2026-12-01. Tôi chỉ đọc repo, plan, brief, baseline prove và docs công khai; không sửa file repo, không gọi POS/Telegram.

Tôi đã chạy (chỉ đọc, ghi ra `/tmp`):
- `node --test tests/catalog-cli.test.mjs` trên cây làm việc hiện tại.
- Thử `node --test <thư mục>` và glob rỗng trên Node v24.20.0.
- Mô phỏng `projectVariation → groupCatalog → checkCatalog → serializeSnapshot` trên bản ghi POS thật.
- Thử cú pháp các lệnh cổng B7 trên baseline đợt 1.
- `npm view lighthouse@13.6.0`; đọc docs Vercel (`vercel.json`) và Google (CSP cho Google Analytics).

## Verdict

**GO-with-conditions cho cook đợt 2.** Điều kiện là B1–B22 dưới đây, và xử lý 6 phát hiện ngay sau.

## Sáu phát hiện phải xử lý trước (đã kiểm)

1. **`pnpm test` đang đỏ trên cây làm việc.** Test đợt 1 `C7/A6: snapshot --out…` fail (12/13) vì `src/data/catalog-snapshot.json` đã tồn tại và `--first-snapshot` bị từ chối (exit 2). Cách sửa được phép: xem B21.
2. **Script test của plan hỏng trên Node 24.** `node --test tests/dist/` (đối số thư mục) luôn fail. Glob không khớp file nào thì ra 0 test và exit 0, tức xanh rỗng. Xem B8.
3. **Nhãn kích cỡ trong dữ liệu thật khác fixture.** POS trả field `Kích cỡ` với value `Size 40x60`, `Size 50x70`, `size 50x90` (hoa thường lẫn lộn). Trang `ban-cnc-canh-vuong` sẽ hiện `size 50x90`, lệch golden A9. Xem B20.
4. **`"permanent": true` trong `vercel.json` trả 308, không phải 301** (docs Vercel). Muốn đúng chữ "301" của plan phải dùng `"statusCode": 301`. Xem B3.
5. **Ba chỗ plan chưa bao:**
   - `public/images/og-image.jpg` không tồn tại, trong khi `BaseLayout.astro:16` trỏ tới nó.
   - Title trang danh mục đang lặp tên thương hiệu hai lần (`[category].astro:67` cộng `BaseLayout.astro:23`).
   - Docs Google hiện yêu cầu `https://www.googletagmanager.com` trong `img-src`; CSP chốt ở phase 04 thiếu host này.
6. **`tests/fixtures/pos/replay-public-variations.mjs` (chưa commit) có hai lỗ:**
   - Chạy với `--out` trỏ đường dẫn tạm khi snapshot mặc định đã có sẽ bị CLI từ chối (cùng nguyên nhân phát hiện 1; tôi đọc code, chưa chạy).
   - Script chỉ in số request, không khẳng định mock đã nhận key giả.

---

## Nhóm 1 — Sổ check phase 06 và cổng verify

### B1 — Sổ check từng dòng

| Dòng sổ | Ý kiến | Điều kiện đo |
|---|---|---|
| `home-load` (Thay) | CHẤP NHẬN | Giữ id. Status 200, title bằng đúng `Nội Thất Minh Phúc`, h1 khớp `/Bàn ghế cafe/`. |
| `home-console`, `home-assets`, `logo-home`, `mobile-menu-*`, `link:*`, `crawl:*`, `prod-redirect:*` (Giữ) | CHẤP NHẬN | Biểu thức `pass` không đổi. Phần crawl theo B2. |
| `header-click:*` (Giữ) | CHẤP NHẬN | 4 id nguyên văn. |
| `header-dropdown-opens` (Thay) | CHẤP NHẬN | Link tên đúng `Ghế cafe` (exact) hiện sau hover. |
| `header-dropdown:Ghế` (Thay) | CHẤP NHẬN | Id mới `header-dropdown:Ghế cafe`. Pass khi status 200 và pathname bằng đúng `/san-pham/ghe-cafe/`. |
| `hero-cta:Xem sản phẩm` (Thay) | CHẤP NHẬN | h1 khớp `^Bàn ghế cafe$`, pathname `/san-pham`. |
| `hero-cta:Liên hệ tư vấn`, 2 observation (Giữ) | CHẤP NHẬN | Observation vẫn là observation. |
| 7 id `catalog-*` (Giữ) | SỬA | Chỉ sửa chuỗi `title` và chú thích. Sửa selector hay biểu thức `pass` là dòng "Thay" mới, phải quay lại Fable. Hai ràng buộc trang để check không gãy: pill "Tất cả" không được khớp `main div.flex.flex-wrap a[href^="/san-pham/"]` (giữ href `/san-pham`); chữ tab danh mục bằng đúng h1 trang danh mục. |
| `catalog-category-real-products` (Thay) | SỬA | Xem B5. |
| 18 id động (Bỏ) | SỬA | Xem B3. |
| `CRAWL_LIMIT`, `depth` (Thay) | SỬA | Xem B2. |
| Check có điều kiện (Thay) | SỬA | Sổ nêu 3 nhánh, code có **7**: `dropVisible`, `mOpen`, `tabHrefs.length`, `firstCard.count()`, `cards.length`, điều kiện trước `catalog-product-contact-cta`, `fCards.length`. Cả 7 nhánh khi thiếu phần tử phải ghi đúng id đó với `pass:false`, severity `precondition`. |
| Thêm `catalog-url-set`, `catalog-no-supplier-codes`, `static-build` | SỬA | Xem B5, B6. |
| Exit `prove` (Thay) | SỬA | Xem B6. |
| `contact-*`, `newsletter-*`, `no-real-lead-egress` (Giữ) | CHẤP NHẬN, khoá thêm | Xem B4. |
| Hạ tầng | SỬA | Xem B6. |

### B2 — SỬA (chặt hơn): crawl, lỗ 1

- **Đề theo kết quả, không theo con số.** Tập đường dẫn đã crawl (bỏ `/` cuối và query khi so) phải chứa đủ 37 đường dẫn: hub `/san-pham`, 4 danh mục, 29 sản phẩm, `/bo-suu-tap`, `/lien-he`, `/blog`. Mỗi trang có một id `crawl:*` pass.
- **Giới hạn** không nhỏ hơn 47 (số URL sitemap + 10), độ sâu 3.
- **THÊM check `crawl-complete` (bug).** Pass khi hàng đợi rỗng lúc dừng và tập crawl chứa đủ 37 đường dẫn trên. Chạm giới hạn khi hàng đợi còn phần tử là fail.
- **Bẫy xanh giả:** trang sản phẩm có link `/lien-he?san-pham=<slug>`. `pathOf` giữ query nên sinh 29 "trang" `/lien-he?…`, ăn hết ngân sách crawl mà không ai thấy. Được phép khử trùng crawl theo pathname đã chuẩn hoá (ghi một dòng "Thay" có lý do trong sổ). Id `link:*` vẫn giữ nguyên query.
- **Không đặt `trailingSlash: 'always'` hoặc `'never'`** trong `astro.config.mjs` hay `vercel.json` ở đợt 2. Dev phải phục vụ cả `/san-pham` lẫn `/san-pham/`.

### B3 — SỬA: 18 id động và `ledger-dynamic-removed.json`, lỗ 2

File đặt tại `.cursor/skills/verify-noithatminhphuc/ledger-dynamic-removed.json`. Đó là mảng đúng 18 phần tử dạng `{id, url, reason, expect, destination?}`, với `expect` là `"404"` hoặc `"301"`.

| URL | Hai id | `expect` |
|---|---|---|
| `/san-pham/ghe` | `link:` và `crawl:` | 301 về `/san-pham/ghe-cafe/` |
| `/san-pham/ban-ghe-ngoai-troi` | như trên | 301 về `/san-pham/` |
| `/san-pham/ban-ghe-ngoai-troi/ban-ghe-cnc` | như trên | 301 về `/san-pham/` |
| `/blog/xu-huong-noi-that-bac-au-2024`, `/blog/cach-chon-go-tu-nhien`, `/blog/trang-tri-phong-khach-nho`, `/blog/bao-quan-noi-that-go`, `/blog/phoi-mau-phong-thuy`, `/blog/thiet-ke-phong-ngu-toi-gian` | như trên (12 id) | 404 |

- **Test trong `tests/dist`** đọc ledger, với từng URL:
  - Không có file HTML tại đường dẫn đó trong `.vercel/output/static`.
  - Nếu `expect` là 301: có đúng một redirect trong `vercel.json` khớp, mang `"statusCode": 301`, không có khoá `permanent`, và `destination` có `index.html` trong output.
  - Nếu `expect` là 404: không redirect nào khớp.
- **Đối chứng dương:** test khẳng định ledger có đúng 18 id và 9 URL.
- **Ba redirect** `/san-pham/ghe`, `/san-pham/ban-ghe-ngoai-troi/:path*`, `/studio/:path*` sinh đúng 3 id `prod-redirect:*`, đều pass.
- **Ledger không được ôi:** tập id động baseline vắng mặt phải **bằng đúng** tập id trong ledger, không chỉ là tập con (lệnh ở B7).

### B4 — CHẤP NHẬN và khoá: contact/newsletter để đợt 5, lỗ 3

- 11 id `contact-entry`, `contact-action-configured`, `contact-invalid-empty`, `contact-invalid-email`, `contact-whitespace-only`, `contact-valid-submit`, `contact-post-submit-page`, `contact-console`, `newsletter-invalid-empty`, `newsletter-valid-submit`, `no-real-lead-egress` phải có mặt, cùng severity và cùng `pass` như baseline.
- Bốn file không đổi một byte:
  ```bash
  git diff --quiet a260dd09...HEAD -- .cursor/skills/verify-noithatminhphuc/drives/contact-lead-form.mjs .cursor/skills/verify-noithatminhphuc/lib/mock-lead-server.mjs src/lib/lead-endpoint.ts tests/lead-endpoint.test.mjs; echo $?   # 0
  ```
- **Đợt 2 không được gỡ form newsletter ở footer**, dù Q7 mặc định là bỏ. Đó là 2 check `bug` nằm ngoài sổ đợt 2. `/lien-he` giữ `prerender = false`, giữ `form#contact-form`, giữ h1 chứa "sẵn sàng".
- **Ghi sang sổ đợt 5:** dòng cho `catalog-product-contact-cta`, và dòng "xoá có lý do" cho `newsletter-*`.

### B5 — SỬA và THÊM: check mới

- **`catalog-url-set` (bug).**
  - Tập href sản phẩm trong `#product-grid` của 4 trang danh mục bằng đúng output `node scripts/catalog.mjs urls`. So chuỗi nguyên văn, có `/` cuối.
  - Fail khi CLI exit khác 0 hoặc tập kỳ vọng rỗng.
  - Ghi `expectedCount` và `actualCount`; đợt 2 phải là 29 và 29.
- **`catalog-no-supplier-codes` (bug).**
  - Quét 35 trang: `/`, `/san-pham`, 4 danh mục, 29 sản phẩm. Lấy HTML qua `request.get`, đủ nhanh.
  - Áp `/\b(BQ|BTD|HL|PAK)\b|Sao chép|caming/i` trên chữ nhìn thấy, tức đã bỏ `<script>`, `<style>` và thẻ. Không áp trên HTML thô vì đường vẽ SVG dễ dính.
  - Ghi `pagesScanned`, phải từ 35 trở lên.
  - Đối chứng dương: `selfTest` cho thấy regex bắt được chuỗi `Sao chép BQ-GCF020`.
- **`catalog-category-real-products`**, nâng lên `bug`. Tập tên trong `#product-grid h3` của tab đầu bằng đúng tập `title` các mẫu thuộc danh mục đó trong bảng map (Ghế cafe: 21 tên), và `[data-product-count]` bằng 21. Check này cùng nguồn với trang nên chỉ bắt dữ liệu demo hoặc mất mẫu; hằng số độc lập nằm ở B9.
- **THÊM `no-pos-egress` (bug).** Mock ở `MOCK_PORT` ghi mọi request. Pass khi `/__requests` không có request nào có path bắt đầu `/pos`.

### B6 — SỬA: hạ tầng harness, `static-build`, exit, `VERIFY_SKIP_STATIC`

- **Env ghim khi launch.** `CATALOG_SOURCE=snapshot`, `PANCAKE_POS_BASE_URL=http://127.0.0.1:<MOCK_PORT>/pos`, `PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-HARNESS`; xoá `VERCEL_ENV` và `PUBLIC_SITE_URL` thừa hưởng từ shell.
  ```bash
  grep -rl KEY-CANARY "$E" | grep -v '/launch.json$'; echo $?   # 1
  ```
- **Bảng egress** (so trên hostname đã parse):

  | Request | Kết quả |
  |---|---|
  | `content.pancake.vn`, GET, resourceType `image` | cho qua |
  | `content.pancake.vn`, method khác hoặc resourceType khác | chặn và ghi log |
  | `pos.pages.fm`, `pages.fm`, `pos.pancake.vn`, `x.pancake.biz` | chuyển về mock |
  | `content.pancake.vn.evil.test`, `cdn.sanity.io` | chặn |

  - SỬA chặt hơn plan: mẫu là `(^|\.)pages\.fm$`, không chỉ `pos.pages.fm`.
  - `network.json` phải ghi `resourceType` cho dòng `external-read-allowed`, và không có dòng `lead-rerouted-to-mock` nào từ `content.pancake.vn`.
- **Bước `static-build`.**
  - Env ghim: không key, không `VERCEL_ENV`, không `PUBLIC_SITE_URL`, `CATALOG_SOURCE=snapshot`.
  - Ghi riêng exit của `pnpm build` và của `pnpm test:dist`, kèm số test.
  - `prove.json` có thêm `staticBuild: "pass" | "fail" | "not run"`.
  - Cleanup vẫn chạy khi bước này fail.
- **Exit `prove`.** 2 khi harness lỗi. 0 chỉ khi mọi feature đã chạy pass, `staticCheck == "pass"` và `staticBuild == "pass"`. Còn lại là 1.
- **`VERIFY_SKIP_STATIC=1`** không bao giờ cho exit 0: hoặc exit 1 kèm dòng log nói rõ, hoặc bỏ hẳn biến này.
- **Hai đối chứng âm bắt buộc**, lưu ở `…/ban-gon/dot-2-negative/`, không tính là bằng chứng prove:
  - `VERIFY_SKIP_STATIC=1 … prove product-catalog; echo $?` phải khác 0.
  - Tạm thêm một lỗi kiểu vào một file `.ts` chưa commit rồi chạy `prove product-catalog`: exit 1, `staticCheck == "fail"`, feature vẫn `pass`. Sau đó `git checkout -- <file>` và `git status --porcelain` rỗng.
- **Chữ Sanity trong harness:**
  ```bash
  grep -rniE "sanity" .cursor/skills/verify-noithatminhphuc --include='*.mjs' --include='*.md'; echo $?   # 1
  ```
  Chữ "Sanity" chỉ được còn trong `reason` của ledger.

### B7 — SỬA: cổng verify

Không dùng tổng số check. Id động là id có tiền tố `link:`, `crawl:`, `prod-redirect:`. Mọi id khác là cố định, kể cả `header-click:*` và `hero-cta:*` dù có dấu `:` (sổ viết "không có `:` động" là chưa đủ rõ).

```bash
export LC_ALL=C
B=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-1-pushed/20261201-070759
E=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-2/<run-id>
L=.cursor/skills/verify-noithatminhphuc/ledger-dynamic-removed.json
DYN='^(link|crawl|prod-redirect):'
ids(){ for f in home-navigation contact-lead-form product-catalog; do jq -r '.checks[]|[.id,(.pass|tostring),.severity]|@tsv' "$1/$f/result.json"; done; }
norm(){ sed -E 's/\?.*$//; s#(.)/+$#\1#'; }

# G1 prove.json: đủ 3 feature, static-check và static-build đều chạy và pass
jq -e '.harnessCompleted and .staticCheck=="pass" and .staticBuild=="pass"
  and ((.features|keys|sort)==["contact-lead-form","home-navigation","product-catalog"])
  and ([.features[]]|all(.=="pass"))
  and ([.steps[]|select(.name=="static-check" or .name=="static-build")|.exitCode]==[0,0])' "$E/prove.json"; echo G1=$?   # 0
# G2 không bug/precondition nào fail
ids "$E" | awk -F'\t' '$2=="false" && $3!="observation"' | wc -l      # 0
# G3 34 id cố định pass ở baseline vẫn pass (1 id đổi tên theo sổ)
ids "$B" | awk -F'\t' '$2=="true"{print $1}' | grep -vE "$DYN" | sed 's/^header-dropdown:Ghế$/header-dropdown:Ghế cafe/' | sort > /tmp/fixB   # 34 dòng
ids "$E" | awk -F'\t' '$2=="true"{print $1}' | sort > /tmp/passE
comm -23 /tmp/fixB /tmp/passE | wc -l                                  # 0
# G4 không hạ severity
join -t$'\t' <(ids "$B"|cut -f1,3|sort) <(ids "$E"|cut -f1,3|sort) | awk -F'\t' '$2!="observation" && $3=="observation"' | wc -l   # 0
# G5 id động baseline vắng mặt bằng đúng ledger (18)
diff <(comm -23 <(ids "$B"|cut -f1|grep -E "$DYN"|sort) <(ids "$E"|cut -f1|sort)) <(jq -r '.[].id' "$L"|sort); echo G5=$?   # 0
# G6 phủ 37 đường dẫn ở cả link: và crawl:
{ node scripts/catalog.mjs urls; printf '%s\n' /san-pham /san-pham/ghe-cafe /san-pham/ban-cafe /san-pham/xe-quay-cafe /san-pham/phu-kien /bo-suu-tap /lien-he /blog; } | norm | sort -u > /tmp/expect   # 37 dòng
for k in link crawl; do comm -23 /tmp/expect <(ids "$E" | awk -F'\t' -v k="$k:" '$2=="true" && index($1,k)==1{print substr($1,length(k)+1)}' | norm | sort -u) | wc -l; done   # 0 và 0
# G7 prod-redirect bằng đúng vercel.json (3)
diff <(jq -r '.redirects[].source' vercel.json | sed 's/^/prod-redirect:/' | sort) <(ids "$E"|cut -f1|grep '^prod-redirect:'|sort); echo G7=$?   # 0
```

- **G5 kéo theo:** 9 id động còn lại phải có mặt nguyên văn và pass: `link:/`, `link:/san-pham`, `link:/bo-suu-tap`, `link:/blog`, `link:/lien-he`, `crawl:/san-pham`, `crawl:/bo-suu-tap`, `crawl:/blog`, `crawl:/lien-he`. Vì vậy 4 link header và 2 CTA hero giữ href không có `/` cuối.
- **Tập id cố định sau đợt 2 phải bằng đúng 39 id:**
  - `home-navigation` (17): `home-load`, `home-console`, `home-assets`, `home-third-party-requests`, `external-links-not-followed`, `header-click:Sản phẩm`, `header-click:Bộ sưu tập`, `header-click:Blog`, `header-click:Liên hệ`, `header-dropdown-opens`, `header-dropdown:Ghế cafe`, `logo-home`, `hero-cta:Xem sản phẩm`, `hero-cta:Liên hệ tư vấn`, `mobile-menu-opens`, `mobile-menu-navigates`, `crawl-complete`.
  - `contact-lead-form` (11): như B4.
  - `product-catalog` (11): 8 id cũ, cộng `catalog-url-set`, `catalog-no-supplier-codes`, `no-pos-egress`.
  - Thừa hoặc thiếu id nào thì dừng và báo, không tự sửa cổng.
- Các lệnh trên tôi đã thử cú pháp trên baseline (34 id cố định pass, 27 id động, 37 đường dẫn kỳ vọng). Chưa có run đợt 2 để thử thật.

---

## Nhóm 2 — Test dist, CSP, build, nội dung bịa

### B8 — SỬA: script test và chống xanh rỗng

- **Script dùng glob có nháy:** `test:build` là `node --test --test-concurrency=1 "tests/build/*.test.mjs"`, `test:dist` là `node --test "tests/dist/*.test.mjs"`. Không dùng đối số thư mục (phát hiện 2).
- **Ngưỡng cho `pnpm test`, `pnpm test:build`, `pnpm test:dist`:** `fail 0`, `skipped 0`, `todo 0`, `cancelled 0`, `pass == tests`. Báo cáo ghi số thật từng lệnh.
  - `pnpm test`: baseline đợt 1 là 69. Sau khi bỏ 3 test Sanity phải còn đủ 66 test đợt 1, cộng test mới.
  - `pnpm test:build`: ít nhất 6 lần build theo B12.
  - `tests/dist` có đủ 3 file `dist-catalog`, `dist-csp`, `dist-seo`.
- **Chặn dist cũ.** `test:dist` fail, không skip, khi thiếu `.vercel/output/static/index.html`, hoặc khi `.vercel/output/config.json` cũ hơn file mới nhất trong `src/**`, `public/**`, `astro.config.mjs`, `vercel.json`, `package.json`. Chạy một lần đối chứng âm và ghi exit:
  ```bash
  rm -rf dist .vercel/output && pnpm test:dist; echo $?   # khác 0, lỗi nói rõ thiếu build
  ```
- **Bảng B# → tên test** trong báo cáo. Mục nào không có test tương ứng thì ghi "chưa có test", không ghi "đạt".

### B9 — SỬA: `tests/dist/dist-catalog`

Mọi con số kỳ vọng là hằng số viết tay trong file test, không đọc từ `model-map.ts` hay snapshot.

- **Tập trang.** Tập `san-pham/*/*/index.html` bằng đúng 29 cặp `danh-mục/slug`, chia 21/6/1/1. Có `san-pham/index.html` và 4 trang danh mục. Không có `san-pham/ghe/` hay `san-pham/ban-ghe-ngoai-troi/`.
- **Giá.** Trên mỗi trang sản phẩm, các phần tử `[data-price-from]` nằm ngoài thẻ `<a>` có đúng một giá trị. Giá trị đó khớp `^\d+$`, bằng hằng số của slug, và chữ hiển thị chứa số định dạng `vi-VN` (ví dụ `155.000`). 29 hằng số là bảng `EXPECTED` trong `tests/catalog-group.test.mjs`; tôi đã mô phỏng trên dữ liệu thật và cả 29 giá lẫn số variation đều khớp.
- **Giá trên card.** Mọi card sản phẩm ở hub, danh mục và trang chủ có `data-price-from` bằng hằng số của slug mà card trỏ tới.
- **Trang danh mục.** Tập link trong `#product-grid` bằng đúng các mẫu của danh mục; `[data-product-count]` bằng 21, 6, 1, 1.
- **Lựa chọn.** Đúng 5 trang có bảng lựa chọn, khớp golden ở B20. 24 trang còn lại không có dòng lựa chọn nào.
- **Tiêu đề.** h1 bằng `name` trong JSON-LD và bằng phần đầu `<title>`. Năm mẫu viết tay: `ghe-camping` là "Ghế Camping", `xe-quay-cafe` là "Xe quầy cafe", `ghe-inox-cao-luoi` là "Ghế inox cao - lưới", `ban-cnc-canh-vuong` là "Bàn CNC cạnh vuông", `luoi-ghe-lo-xo-cao` là "Lưới ghế lò xo cao".
- **`<title>` và mô tả.** 29 title khác nhau từng đôi. Không title nào chứa `| Nội Thất Minh Phúc | Nội Thất Minh Phúc`. Mỗi trang có `meta description` không rỗng.
- **Ảnh.** Mọi `<img>` có `alt`, `width`, `height`. Ảnh sản phẩm đầu tiên không `loading="lazy"`, các ảnh sau có.
- **Nút.** Có link `/lien-he?san-pham=<slug>` đúng slug của trang, và link `https://zalo.me/0799169486`. Toàn output không còn `href="https://zalo.me"`, `href="https://facebook.com"`, `href="https://instagram.com"` (link giả ở `Footer.astro:163-185`).
- **Token kỹ thuật**, grep byte thô trên mọi file trong static:
  - Không có `sanity` (không phân biệt hoa thường; lưu ý chú thích trong `robots.txt`), `noithatminhphuc\.vn`, `content\.pancake\.vn/fixture/`, `fx-\d{3}`.
  - Không có `\b(BQ|BTD|HL|PAK)\b` (phân biệt hoa thường).
  - Không có giá trị nào trong 101 `display_id` của bản ghi POS (so nguyên văn). Đối chứng dương: bản ghi có đủ 101 `display_id` không rỗng.
  - Không dùng regex chung kiểu `(GCF|BCF)\d` không phân biệt hoa thường: tên file ảnh là chuỗi hex, dễ dính `bcf0`.
- **File chưa tới đợt.** Không có `catalog-public.json`, `build-info.json` (đợt 3).
- **Link nội bộ.** Mọi href nội bộ trong HTML tĩnh trỏ tới file có trong output, hoặc `/lien-he` (SSR), hoặc một redirect trong `vercel.json`.
- **Tài nguyên cùng origin.** `og:image`, icon và `logo` trong JSON-LD phải có file trong output (phát hiện 5: sửa mặc định `og:image` hoặc thêm file).
- **`/blog/`.** Có `noindex`, không link `/blog/<slug>`, không bài mẫu.

### B10 — SỬA: nội dung bịa

- **Hai phạm vi, cả hai về 0:**
  - `tests/dist`: chữ nhìn thấy, `meta`, `alt`, `aria-label` và mọi chuỗi trong JSON-LD của toàn bộ static.
  - Nguồn: `grep -rniE "<regex>" src` không ra dòng nào. Lý do cần cả nguồn: `/lien-he` là SSR nên không nằm trong static, mà `lien-he.astro:57` có "tư vấn miễn phí" và dòng 14-36 có 3 địa chỉ cùng giờ mở cửa.
- **Regex** (cờ `iu`, chuẩn hoá NFC và gộp khoảng trắng trước khi so): `bảo hành\s*\d+\s*năm`, `trọn đời`, `miễn phí`, `gỗ (thật|tự nhiên)`, `\d+\s*năm kinh nghiệm`, `24\s*/\s*7`, `bắc âu|scandinav`, `hàng nghìn khách|khách hàng (đã )?(tin tưởng|hài lòng)|đánh giá từ khách hàng`, `toàn quốc`, `lắp đặt tận nơi`, `chuyên gia`, `Eames|Coffee Oak|Nordic|Walnut`, `Van Phuc City|Hiệp Bình Phước|Vĩnh Lộc B|Đông Anh|Bình Chánh`, `8:00|21:00|T2 - CN`, `hết hàng|còn hàng|tồn kho`, `Sao chép`, `caming`.
- **Ngoại lệ duy nhất:** `bảo hành 1 năm` chỉ được có trong `chinh-sach-bao-hanh/index.html`. Trang này không có ở nhánh đợt 2, nên ở đây kết quả là 0 tuyệt đối.
- **Đối chứng dương, phải bắt được,** chạy trước khi sửa trang. Đây là câu đang có ở `a260dd09`, viết cứng trong test:
  - "Gỗ thật 100%, bảo hành 5 năm, giao hàng miễn phí toàn quốc."
  - "Bảo hành 5 năm, hỗ trợ bảo trì trọn đời"
  - "Với hơn 10 năm kinh nghiệm, chúng tôi cam kết"
  - "Gỗ tự nhiên 100%, không ván công nghiệp"
  - "Miễn phí vận chuyển toàn quốc, lắp đặt tận nơi"
  - "Tư vấn 24/7"
  - "Hàng nghìn khách hàng đã tin tưởng và hài lòng với sản phẩm của chúng tôi"
  - "Liên hệ ngay để nhận tư vấn miễn phí!"
  - "Nội thất phong cách Bắc Âu - Chất lượng cao, giá tốt. Giao hàng miễn phí toàn quốc."
  - "Đánh giá từ khách hàng"
  - "Ghế Eames Classic"
  - "69 đường 39 Van Phuc City, Hiệp Bình Phước, Thủ Đức, TP.HCM"
  - "8:00 - 21:00 (T2 - CN)"
  - Hai biến thể hoa thường "GIAO HÀNG MIỄN PHÍ", "Bảo Hành 5 Năm", và một câu ở dạng NFD.
- **Đối chứng âm, không được bắt:** "Giá từ 155.000 đ", "Liên hệ đặt hàng", "Chúng tôi sẵn sàng hỗ trợ bạn", "Màu lạ (cam, xanh, trắng, hồng)", "Bàn ghế cafe Minh Phúc".
- **Bẫy:** grep trên HTML thô với `100%` hoặc `\bHL\b` không phân biệt hoa thường sẽ dính CSS và đường vẽ SVG, rồi người ta nới regex. Vì vậy câu chữ quét trên text, token kỹ thuật quét trên byte (B9).

### B11 — SỬA: `tests/dist/dist-csp`

- **Header phải tồn tại.** Test fail nếu thiếu header `Content-Security-Policy` ở nguồn `/(.*)`. Không có CSP thì "không có `unsafe-eval`" đúng một cách vô nghĩa.
- **So tập chính xác từng directive:**
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com`
  - `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`
  - `font-src 'self' https://fonts.gstatic.com`
  - `img-src 'self' data: https://content.pancake.vn https://*.google-analytics.com https://www.googletagmanager.com`
  - `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com`
  - `frame-ancestors 'none'`
  - Không có directive nào khác. Không `unsafe-eval`, `sanity`, `wss:`, `blob:`, `https:` trần.
- **Khác plan một host:** `img-src` thêm `https://www.googletagmanager.com` theo docs Google đọc hôm nay.
- **Đối chiếu chéo với output.** Mọi origin ngoài trong `<img src>`, `<script src>`, `<link rel="stylesheet">` của static phải nằm trong directive tương ứng.
- **THÊM, có ngã rẽ cho anh.** Test dist không chạy trên Vercel, nên build production đọc POS thật cần tự chặn ảnh lạ. Mặc định tôi đề nghị: ảnh không phải `https://content.pancake.vn/…` thì build FAIL (`bad-field`), kèm unit test. Đây là mở rộng danh sách Q4. Phương án khác là bỏ ảnh đó và cảnh báo. Cái giá của mặc định: POS đổi host ảnh thì mọi build fail cho tới khi sửa code, bản cũ vẫn live. Trên bản ghi hôm nay cả 102 ảnh đều ở `https://content.pancake.vn`.

### B12 — SỬA: `tests/build/catalog-build-fail`

Chạy tuần tự, mỗi lần build trên bản sao tạm ngoài repo. Sáu lần build bắt buộc:

| # | Env | Mock | Kỳ vọng |
|---|---|---|---|
| a | `CATALOG_SOURCE=live`, key canary | `ok`, rows là bản ghi thật | Exit 0. Mock nhận `api_key=KEY-CANARY-123`. Output có 29 trang sản phẩm. Đây là đối chứng dương của b, c, d, f. |
| b | `VERCEL_ENV=production`, key canary, **không** đặt `CATALOG_SOURCE`, snapshot hợp lệ vẫn có mặt | `error500` | Exit khác 0. Log có lý do lỗi POS. Chứng minh production không rơi về snapshot. |
| c | `CATALOG_SOURCE=live` | `empty` | Exit khác 0, log có mã `empty`. |
| d | `CATALOG_SOURCE=live` | `stranger` | Exit khác 0, log có `unmapped` và tên đã chuẩn hoá. |
| e | `VERCEL_ENV=preview`, `PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-123`, `TELEGRAM_BOT_TOKEN=TG-CANARY`, base URL trỏ mock | `ok` | Exit 0. Mock nhận **0** request (preview không dùng key). `grep -r CANARY` trên toàn `.vercel/output` (cả `functions/`), `dist/` và log build ra 0. |
| f | `CATALOG_SOURCE=live` | Rows thật, đổi mọi giá `ghe-bar-90cm` từ 240000 thành 400000 | Exit khác 0, log có `price-jump`. Chứng minh lớp mềm so với snapshot đã commit thật sự nằm trong build. |

- **Bẫy lớn nhất:** build fail vì lý do khác (thiếu `node_modules` trong bản sao, thiếu snapshot, `astro check` đỏ) cũng cho exit khác 0. Vì vậy mỗi ca fail phải so mã lỗi trong log, và ca a phải xanh trong cùng một bộ khung.
- **Số request ở ca a:** kỳ vọng đúng 3 (1 lần `/shops/407195186`, 2 trang variations), chứng minh build không gọi POS lặp theo từng trang. Đây là suy luận; nếu số thật khác, báo số thật kèm lý do, không tự nới.
- **Key trong log:** stdout và stderr của cả 6 lần không chứa `KEY-CANARY`. `TG-CANARY` ở đợt 2 chỉ là đặt chỗ; báo cáo không được tính nó là bằng chứng.
- **Function `/lien-he` không kéo theo POS client:**
  ```bash
  grep -rl "products/variations" .vercel/output/functions; echo $?   # 1
  grep -c "products/variations" src/lib/catalog/pos-client.ts        # từ 1 trở lên (đối chứng dương)
  grep -rnE "import\.meta\.env\.(PANCAKE|TELEGRAM)" src; echo $?     # 1
  ```
- **Thẻ `</script>`:** ở ca e, sửa trong bản sao tạm một `fields.value` của `ban-cnc-canh-vuong` thành `</script><script>window.__x=1</script>`. Trang đó phải có số thẻ `<script` bằng trang sản phẩm bình thường và mọi khối JSON-LD parse được.
- **Cô lập:** `pnpm test:build` không đổi mtime `.vercel/output/config.json` của repo. Chạy xong `git status --porcelain` rỗng, không còn thư mục tạm và không còn tiến trình mock.
- **Được phép:** các ca fail gọi `astro build` trực tiếp. Ca a phải chạy đúng `pnpm build`.

---

## Nhóm 3 — Schema JSON-LD, escape, canonical

### B13 — SỬA: Product và Offer

Kiểm ở unit `seo-json-ld` và ở `dist-seo` trên cả 29 trang.

- **Đếm.** Mỗi trang sản phẩm có đúng 1 `Product`, tính cả phần tử trong `@graph`. Trang khác có 0 `Product`.
- **Tập khoá của Product** đúng bằng `@context`, `@type`, `name`, `image`, `description`, `url`, `offers`.
- **Tập khoá của `offers`** đúng bằng `@type`, `price`, `priceCurrency`, `url`, `itemCondition`.
- **Giá.** `offers["@type"] === "Offer"`. `price` có `typeof` là `number`, là số nguyên, và bằng hằng số của slug lẫn `data-price-from`. Bẫy: chuỗi `"155.000"` trông bằng giá hiển thị nhưng máy đọc thành 155.
- **Các trường còn lại.** `priceCurrency === "VND"`. `itemCondition === "https://schema.org/NewCondition"`. `offers.url`, `url` và canonical cùng bằng `https://www.noithatminhphuc.com/san-pham/<dm>/<slug>/`.
- **Ảnh.** `image` là mảng có ít nhất 1 phần tử, mọi phần tử bắt đầu bằng `https://content.pancake.vn/`.
- **Mô tả.** `description` không khớp regex B10. Nếu có số tiền thì bằng giá "từ".
- **Cấm trong mọi khối JSON-LD của toàn site:** `AggregateOffer`, `availability`, `brand`, `aggregateRating`, `review`, `sku`, `mpn`, `gtin`, `FurnitureStore`, `LocalBusiness`, `PostalAddress`, `openingHours`.

### B14 — SỬA: BreadcrumbList và Organization

- **BreadcrumbList trên trang sản phẩm:** đúng 1, gồm 4 mục có `position` 1 tới 4 liên tục: "Trang chủ", "Bàn ghế cafe", tên danh mục, tên mẫu. Mọi `item` là URL tuyệt đối host www và có file trong output. Tên trùng thứ tự với breadcrumb nhìn thấy.
- **BreadcrumbList ở trang khác** (nếu có) theo cùng luật: position liên tục, host www, URL tồn tại.
- **Organization:** đúng 1 khối trên trang chủ, không trang nào có hơn 1. Tập khoá đúng bằng `@context`, `@type`, `name`, `url`, `logo`, `telephone`. Giá trị: `Nội Thất Minh Phúc`, `https://www.noithatminhphuc.com/`, `https://www.noithatminhphuc.com/images/logo.png`, `+84799169486`. Không `email`, `address`, `sameAs`.
- Mọi khối `application/ld+json` trong static parse được bằng `JSON.parse` và có `@context` là `https://schema.org`.

### B15 — CHẤP NHẬN, thêm đối chứng: escape `</script>`

- **Unit `jsonLd()`.** Với đầu vào chứa `</script><script>alert(1)</script>` và `<!--`: output không còn ký tự `<`, và `JSON.parse(output)` deep-equal đầu vào.
- **Không lối tắt:**
  ```bash
  grep -rn "set:html" src                               # mọi dòng đều đi qua jsonLd(
  grep -rn "set:html={JSON.stringify" src; echo $?      # 1
  ```
- Kiểm đầu-cuối trên build: xem B12.

### B16 — SỬA: canonical và `site`

- **Canonical tự trỏ.** Mọi `index.html` trong static có đúng 1 `<link rel="canonical">`, bằng `https://www.noithatminhphuc.com` cộng đường dẫn thư mục của file, có `/` cuối. Kiểm tự trỏ chính xác, không chỉ kiểm host. `og:url` bằng canonical.
- **Hàm canonical là hàm thuần có unit test.** `/lien-he`, `/lien-he?san-pham=x`, `/lien-he/#a` cùng cho `https://www.noithatminhphuc.com/lien-he/`. Lý do: `/lien-he` là SSR nên dist không kiểm được, và nút "Liên hệ đặt hàng" mang query.
- **`site` là hàm thuần có unit test** (chặt hơn plan):
  - Không đặt gì: www.
  - `PUBLIC_SITE_URL=http://127.0.0.1:4380`: nhận.
  - `VERCEL_ENV=production` kèm `PUBLIC_SITE_URL` bất kỳ: vẫn www.
  - `PUBLIC_SITE_URL` không phải http loopback: bị từ chối, vì biến này chỉ phục vụ đo Lighthouse cục bộ.
- **Không còn chuỗi `noithatminhphuc.vn`:**
  ```bash
  grep -rn "noithatminhphuc\.vn" src astro.config.mjs vercel.json public; echo $?   # 1
  ```

---

## Nhóm 4 — Sitemap và robots

### B17 — SỬA

- **Tập sản phẩm.** Tập `<loc>` khớp `/san-pham/<dm>/<slug>/` bằng đúng 29 hằng số viết tay, đồng thời bằng output `node scripts/catalog.mjs urls` sau khi thêm host.
- **Toàn bộ tập `<loc>` ở nhánh này bằng đúng 37 URL:** `/`, `/san-pham/`, 4 danh mục, 29 sản phẩm, `/bo-suu-tap/`, `/lien-he/`.
  - Không có `/blog/`, `/blog/*`, `/studio*`, `/404`.
  - `@astrojs/sitemap` 3.6.0 tự thêm route SSR có đường dẫn tĩnh (tôi đã đọc `dist/index.js:56-74`). Vì vậy `/lien-he/` tự vào, còn `/blog/` phải lọc.
- **Để không gãy khi gộp đợt chính sách,** viết bất biến thay vì danh sách đóng: tập `<loc>` bằng tập canonical của mọi trang tĩnh không `noindex`, hợp với `/lien-he/`. Hai URL `/chinh-sach-giao-hang/` và `/chinh-sach-bao-hanh/` chỉ xuất hiện khi trang tồn tại. Con số 37 là số của nhánh này, ghi trong báo cáo.
- **Host.** Mọi URL trong `sitemap-index.xml` và `sitemap-0.xml`, kể cả `xhtml:link`, bắt đầu bằng `https://www.noithatminhphuc.com/`. File mà index trỏ tới có trong output.
- **`robots.txt` trong output:**
  - Đúng một dòng `Sitemap: https://www.noithatminhphuc.com/sitemap-index.xml`.
  - Có `User-agent: *` và `Allow: /`, giữ `Disallow: /api/`.
  - Không có `Disallow: /` trần, không `.vn`, không chữ `sanity` hay `studio`.

---

## Nhóm 5 — Lighthouse SEO

### B18 — CHẤP NHẬN lệnh phase 05, SỬA ngưỡng và cách ghi

- **Lệnh:** đúng lệnh phase 05, `lighthouse@13.6.0` (có trên npm, cần Node từ 22.19; máy đang v24.20.0), 5 trang `/`, `/san-pham/`, `/san-pham/ghe-cafe/`, `/san-pham/ghe-cafe/ghe-camping/`, `/bo-suu-tap/`. Không dùng `--skip-audits`, `--only-audits` hay file cấu hình riêng.
- **Ngưỡng từng trang:**
  ```bash
  jq -e '.categories.seo.score == 1 and (.runtimeError|not) and (.finalDisplayedUrl|startswith("http://127.0.0.1:4380"))' "$f"
  ```
  - Thư mục kết quả rỗng trước khi đo, và `fetchTime` sau giờ build (chặn đọc JSON cũ).
  - Trang dưới 1 thì liệt kê audit hỏng rồi sửa nguyên nhân thật:
    ```bash
    jq -r '.categories.seo.auditRefs[].id as $i | .audits[$i] | select(.score != null and .score < 1) | .id' "$f"
    ```
- **`scripts/serve-static.mjs`:** chỉ bind `127.0.0.1`. Đường dẫn không tồn tại trả 404, không trả 200. `/san-pham` và `/san-pham/` cùng trả trang hub. Đo xong kill theo PID đã ghi, và `lsof -i :4380` rỗng.
- **Sau khi đo** phải build lại mặc định trước `pnpm test:dist` và prove. B16 sẽ đỏ nếu quên, vì canonical còn `127.0.0.1`.
- **Cách ghi trong báo cáo, hai dòng tách bạch:**
  - "Lighthouse SEO cục bộ (127.0.0.1, bản build `PUBLIC_SITE_URL`): `<trang>` = `<điểm>`" cho từng trang, kèm `lighthouseVersion`.
  - "Lighthouse SEO live: chưa đo."
- **Khi không chạy được** (không tải được gói, thiếu Chrome, cổng bận): ghi "chưa đo", kèm lệnh đã thử và exit code. Đo được 3 trên 5 trang thì ghi 3 số và 2 dòng "chưa đo". Không ghi "đạt" hay "100" cho trang chưa đo.
- `/lien-he`, `/blog` (noindex) và trang chính sách không thuộc đợt này.

---

## Nhóm 6 — Snapshot thật

### B19 — SỬA

**Nguồn.** Bản ghi `pos-public-variations-2026-12-01.json`, sha256 `54bc23d69698ec6aa25edfef01d9360e8a042f343b974a44369b7e9defee494a`, `readAt` 2026-12-01T06:01+07:00, 101 variation, `shop.currency` là `VND`. Bản sao trong `tests/fixtures/pos/` trùng sha256 (tôi đã so).

- **Vị trí.** Bản ghi có `display_id` và tên chứa mã nhà cung cấp, nên chỉ được nằm trong `tests/fixtures/pos/`, không vào `src/` hay `public/`. `README.md` của thư mục fixture ghi nguồn. Commit và plan ghi: đường dẫn nguồn, sha256, `readAt`, "phát lại qua mock loopback, key giả, không gọi POS thật", và số ẩn/khoá/xoá bằng 0/0/0 (A8).
- **Kết quả phải bằng đúng byte.** `shasum -a 256 src/data/catalog-snapshot.json` ra `454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851`, 28361 byte.
  - Tôi tính số này độc lập qua thư viện, không qua CLI, và nó trùng file Main đã sinh.
  - Sha khác chỉ được chấp nhận khi `snapshot.ts` hoặc `projection.ts` đổi có chủ đích, kèm giải thích.
- **`catalog-snapshot.meta.json`** chỉ có `fetchedAt` là `2026-11-30T23:01:00.000Z`: giờ đọc POS thật, không phải giờ phát lại.
- **Unit test trong `pnpm test`:**
  - Tập khoá: gốc đúng bằng `schemaVersion`, `currency`, `totalEntries`, `variations`; mỗi variation đúng bằng `id`, `name`, `retailPrice`, `fields`, `images`. Đây mới là kiểm "không giá nhập, giá sỉ, tồn, nhà cung cấp". Bản ghi vốn không có các trường đó, nên grep "không thấy giá nhập" là xanh rỗng. Đối chứng dương cho whitelist vẫn là fixture canary của đợt 1.
  - Số lượng và giá: `currency` là `VND`, `totalEntries` 101, 101 id duy nhất dài 36 ký tự. `retailPrice` nguyên, từ 10.000 trở lên. Mỗi variation có ít nhất 1 ảnh và mọi ảnh bắt đầu bằng `https://content.pancake.vn/`.
  - Không phải fixture: không id `fx-`, không `/fixture/`. Đối chứng dương: `snapshot-fixture.json` có 101 id `fx-`. Và:
    ```bash
    grep -rn "snapshot-fixture" src; echo $?   # 1
    ```
  - Không mã nhà cung cấp: `normalizeName(name) === name`; không `\b(BQ|BTD|HL|PAK)\b`, `Sao chép`, `caming` (cờ `i`); không giá trị `display_id` nào của bản ghi.
  - Gom lại ra 29 mẫu, chia 21/6/1/1, và 29 cặp slug với `[giá từ, số variation]` bằng hằng số viết tay.
  - Không trôi: `serializeSnapshot(buildSnapshot(project(bản ghi)))` bằng đúng byte file đã commit.
- **Qua CLI thật:** phát lại vào đường dẫn tạm ra đúng byte file đã commit. Lần hai phát lại với thứ tự bị xáo vẫn đúng byte. Việc này buộc sửa script phát lại (phát hiện 6).
- **Key giả.** Mock nhận đúng 3 request, cả 3 có `api_key=KEY-REPLAY-NOT-A-REAL-KEY`. Script phải khẳng định điều này, không chỉ in số đếm. Chuỗi key không có trong snapshot, meta, stdout, stderr.
- **Lớp mềm, một lần, ghi stdout vào báo cáo:**
  ```bash
  node scripts/catalog.mjs check --snapshot src/data/catalog-snapshot.json --baseline tests/fixtures/pos/snapshot-fixture.json; echo $?   # 0
  ```
  Stdout phải có `variations=101 on-sale=101 models=29 (ghe-cafe 21, ban-cafe 6, xe-quay-cafe 1, phu-kien 1)`, `soft-layer: checked against tests/fixtures/pos/snapshot-fixture.json` và `catalog: OK`. Tôi mô phỏng qua thư viện thấy đạt, chưa chạy lệnh này.
  ```bash
  node scripts/catalog.mjs urls | sort -u | wc -l   # 29
  ```

### B20 — THÊM: nhãn lựa chọn trên dữ liệu thật

Golden viết tay trong `tests/dist`, đúng 5 mẫu có lựa chọn:

```
ghe-3-manh:          Đen 155.000 · Xám 160.000
ghe-ban-luoi:        Tiêu chuẩn 140.000 · Màu trắng 140.000
ghe-camping:         Tiêu chuẩn 155.000 · Màu sáng 155.000 · Size L 175.000
ban-gia-day:         Tiêu chuẩn 135.000 · Màu lạ (cam, xanh, trắng, hồng) 145.000
ban-cnc-canh-vuong:  40x60 145.000 · 50x70 190.000 · 50x90 270.000
```

- **Mặc định cho `ban-cnc-canh-vuong`:** giữ golden A9, tức bỏ tiền tố `size` (không phân biệt hoa thường) ở đầu value của field. Kèm unit test với ba value thật `Size 40x60`, `Size 50x70`, `size 50x90`. Nhãn alias `Size L` của ghế Camping không đổi.
- **Phương án khác:** hiện `Size 40x60` viết hoa thống nhất.
- **Không chấp nhận:** hiện lẫn `Size` và `size`.
- Đây là chữ khách nhìn thấy, anh soát ở PR (Q2).
- Golden A9 trong test đợt 1 (fixture có value `40x60`) phải vẫn xanh, không sửa.

---

## Nhóm 7 — Cổng diff và prove cuối

### B21 — SỬA: cổng diff đợt 2

```bash
BASE=a260dd099914a546573ce2dd747c835592e44c4d
git cat-file -e $BASE^{commit}; echo base=$?                                  # 0
# file của đợt khác: cấm
test ! -e src/pages/chinh-sach-giao-hang.astro && test ! -e src/pages/chinh-sach-bao-hanh.astro && test ! -e tests/dist/dist-policy.test.mjs; echo absent=$?   # 0
git diff --name-only $BASE...HEAD | grep -E '^(src/pages/(chinh-sach|api/|cam-on)|src/content|\.github/|tests/dist/dist-policy)'; echo forbidden=$?   # 1
# danh sách cho phép
git diff --name-only $BASE...HEAD | grep -vE '^(src/|public/robots\.txt$|public/images/|astro\.config\.mjs$|package\.json$|pnpm-lock\.yaml$|vercel\.json$|tsconfig\.json$|sanity\.config\.ts$|\.env\.example$|README\.md$|docs/|scripts/|tests/|plans/|\.cursor/skills/verify-noithatminhphuc/)'; echo extra=$?   # 1
# trong .cursor chỉ đúng các file theo sổ
git diff --name-only $BASE...HEAD -- .cursor | grep -vE '^\.cursor/skills/verify-noithatminhphuc/(bin/verify\.mjs|lib/(config|browser|links)\.mjs|drives/(home-navigation|product-catalog)\.mjs|SKILL\.md|features/(README|home-navigation|product-catalog)\.md|ledger-dynamic-removed\.json)$'; echo cursor_extra=$?   # 1
# Sanity sạch (tính cả lockfile)
grep -rEil "sanity" src astro.config.mjs package.json pnpm-lock.yaml vercel.json tsconfig.json public; echo sanity=$?   # 1
test ! -e sanity.config.ts && test ! -d src/sanity; echo gone=$?              # 0
# dependency
jq -r '.dependencies|keys|join(" ")' package.json      # @astrojs/sitemap @astrojs/vercel astro lucide-astro
jq -r '.devDependencies|keys|join(" ")' package.json   # @astrojs/check @tailwindcss/vite schema-dts tailwindcss typescript
pnpm install --frozen-lockfile; echo install=$?        # 0
```

- **`lib/checks.mjs`, `lib/procs.mjs`, `package.json` và `package-lock.json` của skill không đổi.** Sửa `checks.mjs` là đổi nghĩa pass/fail của mọi check.
- **Dependency:** được thêm tối đa một devDependency parser HTML cho test (ví dụ `node-html-parser`) nếu báo rõ tên và lý do. Không thêm gì khác. Bỏ `@astrojs/react`, `react*`, `@types/react*`; tôi grep `\.(tsx|jsx)|client:` trong `src` ra 0.
- **Test đợt 1.**
  - `tests/featured-products.test.mjs` được xoá, vì nó kiểm truy vấn Sanity đã gỡ.
  - `tests/lead-endpoint.test.mjs` không đổi.
  - `tests/catalog-*.test.mjs` chỉ được thêm, với một ngoại lệ: trong test `C7/A6` (`tests/catalog-cli.test.mjs:147,180`), hai lời gọi `--first-snapshot` được thêm `--baseline <đường dẫn không tồn tại>` để không phụ thuộc snapshot mặc định. Không xoá và không đổi khẳng định nào. Kiểm:
    ```bash
    git diff --numstat $BASE...HEAD -- 'tests/catalog-*.test.mjs'   # cột xoá chỉ khác 0 ở catalog-cli.test.mjs, đúng 2 dòng đó
    ```
- **Link footer tới 2 trang chính sách.**
  - Tiêu chí cứng: nhánh này không được có href nào trỏ tới trang trả 404 trên chính nó. `link:*` trong prove và kiểm link nội bộ ở B9 sẽ bắt.
  - Mặc định tôi đề nghị: chưa thêm link ở đợt 2. Ghi trong plan: "2 link footer và dòng tóm tắt trên trang sản phẩm được thêm ở commit gộp sau khi `ph/bg-chinh-sach` vào, do đợt 4 làm".
  - Phương án khác: link chỉ hiện khi file trang tồn tại lúc build, kèm test dist chứng minh ở nhánh này không có `href="/chinh-sach-`. Tốn công hơn, và nhánh "trang có mặt" không kiểm được ở đây.
  - Kiểm theo mặc định:
    ```bash
    grep -rn "chinh-sach" src; echo $?   # 1
    ```
- **Docs.** `.env.example` bỏ `PUBLIC_SANITY_*`, thêm tên biến `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID`, `CATALOG_SOURCE` (không giá trị). README cập nhật phần cài đặt và lệnh `test:build`, `test:dist`, `catalog:check`. Các file `docs/*.md` còn nhắc Sanity mà chưa sửa thì liệt kê trong báo cáo là "chưa cập nhật":
  ```bash
  grep -rliE "sanity" README.md docs
  ```

### B22 — SỬA: cổng prove cuối

Chạy đúng thứ tự brief §8, trên HEAD đã commit:

1. `git status --porcelain` rỗng; ghi `git rev-parse HEAD` (40 ký tự).
2. `pnpm test`, `pnpm run check`, `env -u PANCAKE_POS_SHOP_API_KEY pnpm build`, `pnpm test:build`, `pnpm test:dist`: mỗi lệnh `echo` exit riêng, đều 0, số test theo B8. Không đặt `VERCEL_ENV`, `CATALOG_SOURCE`, `PUBLIC_SITE_URL`, `VERIFY_SKIP_STATIC` trong shell.
3. `VERIFY_EVIDENCE_DIR=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-2 node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove; echo prove=$?` ra 0.
4. `jq -r .gitSha "$E/launch.json"` bằng HEAD ở bước 1.
5. G1 tới G7 của B7 đều đạt.
6. Sau prove: `git status --porcelain` rỗng; `lsof -i :4377 -i :4378 -i :4380` không còn listener.

- **Một lần chạy.** Prove đỏ thì sửa nguyên nhân, commit, chạy lại từ bước 1. Không sửa harness ngoài sổ và không chạy lại cho tới khi xanh.
- **Báo cáo ghi nguyên các câu giới hạn sau:**
  - "Prove chạy trên `astro dev`; redirect, CSP và header chỉ được kiểm ở mức `vercel.json` và output tĩnh, chưa kiểm trên Vercel."
  - "Build production đọc POS thật chưa từng chạy (chưa có key, A2); chốt chặn trong build mới được chứng minh với mock loopback."
  - "Lighthouse live: chưa đo. GA4: chưa đo (chưa có `PUBLIC_GA4_ID`)."

---

## Suy luận chưa chạy

- **Hành vi trên Vercel:**
  - `/san-pham` và `/san-pham/` cùng trả 200 không redirect khi không đặt `trailingSlash` (theo docs).
  - Route SSR `/lien-he/` nhận `/` cuối.
  - Cú pháp `:path*` khớp cả đường dẫn gốc.
  - Sau deploy cần `curl -sI` 9 URL trong ledger và ghi mã thật.
- **GA4 dưới CSP mới:** chưa thể kiểm khi chưa có ID. Docs Google hiện liệt kê thêm `*.google.com` và `*.g.doubleclick.net` cho các tính năng quảng cáo; tôi chủ ý không thêm.
- **Newsletter ở footer** giờ lấy `FORMSPREE_ENDPOINT` lúc build (trang tĩnh), không còn lúc request. Biến này phải có ở môi trường build Production, nếu không form biến mất khỏi mọi trang tĩnh. Đây là "env cần anh".
- **Tương thích với đợt chính sách** (bất biến sitemap ở B17, ngoại lệ ở B10): không chạy được ở nhánh này, kiểm khi gộp.
- **Con số chưa đo:** "đúng 3 request" ở B12 ca a; thời gian `test:build` và prove sau khi crawl 37 trang (baseline đợt 1 là 175 giây).
- **Lighthouse:** audit canonical có thể đòi cùng origin, là lý do plan build riêng với `PUBLIC_SITE_URL`. Tôi không kiểm lại mã nguồn Lighthouse.

## Giả định

- **Email `noithatminhphuc.nc@gmail.com` là thật** (thấp tới trung bình). Mặc định: giữ ở footer và `/lien-he`, không đưa vào JSON-LD. Anh bác thì thêm vào regex B10.
- **Tiêu đề "Sản phẩm yêu thích" được giữ** vì là hook của `home-featured-product` (trung bình). Cụm này ngụ ý "được ưa chuộng" mà không có số liệu; đổi chữ cần một dòng "Thay" trong sổ. Cách chọn mẫu hiển thị phải tất định, ví dụ theo thứ tự bảng map.
- **Mọi ảnh POS ở `content.pancake.vn`** (cao với bản ghi hôm nay, trung bình về sau). Xem ngã rẽ ở B11.
- **Anh giữ Q6** (ẩn địa chỉ và giờ) và **Q11** (`Offer` đơn) (cao).

## Ngã rẽ cần anh chọn (đã có mặc định, không chặn cook)

1. Nhãn kích cỡ: `40x60` (mặc định) hay `Size 40x60` (B20).
2. Ảnh ngoài `content.pancake.vn` khi build live: FAIL (mặc định) hay bỏ ảnh kèm cảnh báo (B11).
3. Link footer tới trang chính sách: chưa thêm ở đợt 2 (mặc định) hay hiện có điều kiện (B21).
4. Redirect: `statusCode: 301` (mặc định, đúng chữ plan) hay 308 mặc định của Vercel (B3).

## Bảng "Nguồn tiêu chí nghiệm thu đợt 2" (để chép vào plan.md)

| Tiêu chí | Nguồn |
|---|---|
| Trang tĩnh từ catalog, bỏ Sanity, domain www, gỡ nội dung bịa | brief §1–§3 (#42), Fable trước-plan §8; phép đo: Fable B9, B10, B21 |
| POS lỗi, rỗng, tên lạ, tụt ngưỡng thì build FAIL; production không rơi về snapshot | brief §4 (#42); phép đo ở mức build: Fable B12 |
| Key không lọt bundle, log, snapshot | brief §1 (#42); bề mặt và đối chứng: Fable B12, B19 |
| Snapshot thật thay A3 (phát lại bản ghi 01/12) | brief đợt 2 §3; phép đo: Fable B19 |
| Nhãn lựa chọn trên dữ liệu thật | Fable A9 (đợt 1), Fable B20 |
| `Product` và `Offer` đơn, `BreadcrumbList`, `Organization` | Q11, Q6, Fable trước-plan §5; phép đo: Fable B13, B14 |
| Escape `</script>`, canonical www, `site` | Red Team #16, #20; Fable B15, B16 |
| Sitemap bằng đúng tập slug map, robots | Astra 2, plan Success Criteria; Fable B17 |
| CSP chốt | Red Team #16; Fable B11 (thêm 1 host theo docs Google) |
| Lighthouse SEO cục bộ, "chưa đo" cho live | phase 05; Fable B18 |
| Sổ check verify, 3 lỗ, cổng cố định và động | phase 06, Fable sau-plan §3; Fable B1–B7 |
| Test build và dist tách glob, chống xanh rỗng | Red Team #10; Fable B8 |
| Cổng diff, file đợt song song, prove cuối | brief đợt 2 §5–§8; Fable B21, B22 |