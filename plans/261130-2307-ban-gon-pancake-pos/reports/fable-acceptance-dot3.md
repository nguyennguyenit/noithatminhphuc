# Fable — đề nghiệm thu đợt 3 (D1–D21)

Agent `fable` (COUNSEL), id `FableAcceptanceDot3`, model `anthropic/claude-fable-5-2` (mức thinking tôi không tự đọc được, Main đối chiếu `cfg://modelRoles`), 2026-12-01. Worktree `bg-03-rebuild`, HEAD `77befbd78001c1e797fbacfc63b966a95afb8d5c`, cây sạch. Tôi chỉ đọc repo, plan, brief, bằng chứng prove đợt 2 và docs công khai; không sửa file repo, không gọi POS, Telegram hay Deploy Hook.

Mã tiêu chí là **D#**, vì `C1–C7` đã dùng trong `plan.md` cho điểm chặn đợt 1.

Tôi đã chạy (chỉ đọc, script thử ghi ra `/tmp/fable-dot3`):

- `node --test tests/*.test.mjs` trên HEAD: 84 test, 84 pass, exit 0.
- `node --test "tests/dist/*.test.mjs"` ở worktree này: 0 test, exit 0.
- `git check-ignore -v tests/dist/x.test.mjs` ra `.gitignore:5:dist/`; `git ls-tree -r HEAD` không có `tests/dist/*`.
- sha256 và đếm test của 4 file `tests/dist` đang bị ignore trong worktree đợt 2: 14 + 3 + 7 = 24 test.
- Mô phỏng qua thư viện:
  - `serializeSnapshot(buildSnapshot(parseSnapshot(snapshot)))` trùng byte file đã commit (sha `454428bd…8851`).
  - Khoá lạ chứa canary bị loại khi đi qua chuỗi đó.
  - Mốc rỗng `{variationCount: 0, priceFrom: {}}` làm `checkCatalog` không báo lỗi nào.
  - Mốc `ghe-bar-90cm = 180000` sinh `price-jump`; biên 184615 FAIL, 184616 qua.
- Node v24.20.0 import được module route `.ts` có `import type { APIRoute } from 'astro'`. `util.inspect` của lỗi `new URL(<chuỗi hỏng>)` chứa nguyên chuỗi đầu vào.
- GET công khai trên live:
  - `/build-info.json` và `/catalog-public.json` trả 404 `text/plain`.
  - Apex trả 307 về `www`.
  - Trang chủ còn `cdn.sanity.io`.
- Docs đọc hôm nay:
  - Vercel: [cron usage](https://vercel.com/docs/cron-jobs/usage-and-pricing), [manage cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs), [deploy hooks](https://vercel.com/docs/deploy-hooks), [instant rollback](https://vercel.com/docs/instant-rollback).
  - Pancake POS: [webhooks](https://pos.pancake.vn/developers/api/en/webhooks.md), [webhook config](https://pos.pancake.vn/developers/api/en/webhook.md), [schemas](https://pos.pancake.vn/developers/api/en/schemas.md).
- `git ls-remote --tags` cho `actions/checkout` và `actions/setup-node`.
- Thử cú pháp cổng H1–H5 (D21) trên baseline đợt 2: 147 id. H5 trên JSON có `tests: null` ra exit 1.
- Đọc mã `@astrojs/sitemap` 3.6.0, `astro` 5.16.6 (`generate.js`), `@astrojs/vercel` 9.0.2.

## Verdict

**GO-with-conditions cho cook đợt 3.** Điều kiện là D1–D21 dưới đây và xử lý 10 phát hiện ngay sau. D1 và D2 phải xong trước mọi code phase 10.

## Tóm tắt

- Bộ test dist của đợt 2 chưa từng vào git, nên `pnpm test:dist` và bước `static-build` của prove đang xanh rỗng trên commit sạch. Đợt 3 sửa lỗ này trong commit đầu tiên.
- Phase 10 thiếu bốn chỗ:
  - `build-info.json` không đủ trường để làm mốc.
  - Quét độ tươi không có lịch chạy trên Hobby.
  - Docs POS không cho cách phân loại webhook `products`.
  - PR snapshot tuần sẽ làm đỏ test hằng số đợt 2.
- Phạm vi #42 không đổi. Tám ngã rẽ đều có mặc định an toàn ở cuối tài liệu.

## Mười phát hiện phải xử lý trước (đã kiểm)

1. **`tests/dist/` bị `.gitignore` nuốt.**
   - Dòng 5 `dist/` khớp mọi thư mục tên `dist`. Commit `77befbd` (PR #5) không có `tests/dist/*`.
   - Con số "24/24 pass" của đợt 2 chạy trên file bị ignore ở máy, không tái lập được từ commit.
   - Xử lý: D1.
2. **Harness nhận 0 test là pass.**
   - `bin/verify.mjs` `staticBuild()` chỉ xét exit code của `pnpm test:dist`. Trên checkout sạch của `77befbd`, `staticBuild` sẽ là `"pass"` với `tests: 0`.
   - Xử lý: D2, D19.
3. **Webhook `products` và `variations_warehouses` không có trường phân loại.**
   - Schema docs cho cả hai chỉ là `{ data: { record, success } }`; `type` chỉ có ở `auto_call` và `einvoices`.
   - Test "`variations_warehouses` → 204" của phase 10 không thể dựa trên trường loại.
   - Xử lý: D4, nhận dạng theo hình dạng docs. Fixture là dựng theo docs, chưa phải payload thật.
4. **`build-info.json` theo phase 10 không đủ làm mốc.**
   - `CatalogBaseline` cần `variationCount` (`guard.ts:36-39`), còn shape trong plan chỉ có `models[{slug, priceFrom}]`.
   - Mốc rỗng tắt lặng lẽ cả lớp mềm (tôi đã mô phỏng).
   - Xử lý: D10, D11.
5. **Quét độ tươi không có lịch trên Hobby.**
   - Phase 10 chỉ đặt cron `*/15` "trên Pro". Docs Vercel: biểu thức dày hơn 1 lần/ngày làm deploy Hobby lỗi.
   - Theo đúng chữ plan thì `freshness-cron.ts` là code chết, và mục tiêu "có người biết trong ngày" không đạt.
   - Xử lý: D6.
6. **Mốc live đóng lối "người cập nhật mốc qua PR".**
   - `phase-03` mục Risk dựa vào lối này cho giá đổi thật trên 30%. Khi production so với `build-info` live, sửa snapshot bằng PR không còn tác dụng.
   - Lối còn lại là đường thoát `CATALOG_SOURCE=snapshot`.
   - Xử lý: runbook ở D18.
7. **PR snapshot tuần sẽ làm đỏ `pnpm test`.**
   - `tests/catalog-snapshot-real.test.mjs` ghim sha `454428bd…` và byte của bản ghi 01/12. `tests/dist` ghim 29 giá viết tay.
   - Mọi PR đổi `src/data/catalog-snapshot.json` đều đỏ tới khi người duyệt sửa hằng số.
   - Xử lý: D12, D13 và ngã rẽ 8.
8. **Danh sách file của phase 10 thiếu.**
   - `src/lib/catalog/build-catalog.ts`: `BuiltCatalog` hiện chỉ trả `models`, không có catalog đã đọc và giờ đọc.
   - Một script có test cho Action, vì YAML không TDD được.
   - `.gitignore` và `tests/dist/**`.
   - Dòng 181 của `dist-catalog.test.mjs` đang khẳng định hai file JSON **không** tồn tại.
9. **Instant Rollback trên Hobby chỉ lùi được một deployment** (docs Vercel).
   - Sau vài build do webhook, không còn đường về bản trước cutover như Q15 viết. Việc này cần A1 (Pro) trước khi đo.
   - Sau rollback, Vercel tắt tự gán domain production: build từ hook không lên live, và cảnh báo độ tươi sẽ kêu sau 26 giờ. Điều này đúng ý, cần ghi trong runbook.
10. **Trạng thái live hôm nay.**
    - `/build-info.json` trả 404, nên lần build production đầu tiên sau merge sẽ dùng mốc snapshot.
    - Apex trả 307, nên mọi hằng số và URL webhook phải dùng host `www`.

---

## Nhóm 0 — Lỗ đợt 2 và chống xanh rỗng

### D1 — Khôi phục `tests/dist` trong commit riêng, đứng đầu nhánh

- **Commit đầu tiên (gọi là `C1`) chỉ có 5 file:** `.gitignore` và 4 file chép nguyên byte từ `/Users/plateau/orca/workspaces/noithatminhphuc/bg-02-catalog-cutover/tests/dist/`.

  | File | sha256 |
  |---|---|
  | `dist-catalog.test.mjs` | `014c6c0df62453354ab74906ef520161ea742c85552653617bbb700569cb4615` |
  | `dist-csp.test.mjs` | `0d643970942a79fa6564dcfc617129e1c24fbecd8346fc8ff6db6bd7dec9c058` |
  | `dist-helpers.mjs` | `cb1a322199201a6e5b4d0a9d3d3163edf43623da6f1a4c6ccd1f08a470ccbb22` |
  | `dist-seo.test.mjs` | `5bf5b40f1231981cf74830760605cc8b9569aed8f88df399f3188cba0f6400fc` |

- **`.gitignore`:** dòng `dist/` đổi thành `/dist/` (neo gốc repo). Không đổi dòng nào khác.
- **Kiểm:**
  ```bash
  BASE=77befbd78001c1e797fbacfc63b966a95afb8d5c
  git diff --name-only $BASE $C1 | sort      # đúng 5 dòng
  for f in dist-catalog.test.mjs dist-csp.test.mjs dist-helpers.mjs dist-seo.test.mjs; do git show $C1:tests/dist/$f | shasum -a 256; done   # trùng bảng
  git check-ignore -q tests/dist/dist-catalog.test.mjs; echo $?   # 1
  git check-ignore -q dist/x; echo $?                             # 0
  git check-ignore -q .vercel/output/x; echo $?                   # 0
  ```
- **Chứng minh bộ test xanh trên code đợt 2:** tại `C1`, trước mọi code phase 10, chạy `env -u PANCAKE_POS_SHOP_API_KEY pnpm build && pnpm test:dist`. Kỳ vọng `tests 24`, `pass 24`. Lưu log vào `…/ban-gon/dot-3-c1/`.
- Nếu ở `C1` có test đỏ: dừng và báo, không sửa test cho xanh.
- Tôi không chứng minh được 4 file này đúng là bản đã chạy lúc 08:28. Dấu hiệu khớp: mtime 07:40–07:48 và tổng 24 test.

### D2 — Chống xanh rỗng ở ba tầng

- **Tầng repo.** Thêm test trong `pnpm test`, ví dụ `tests/test-inventory.test.mjs`:
  - `git ls-files 'tests/dist/*.test.mjs'` chứa đủ `dist-catalog`, `dist-csp`, `dist-seo`, `dist-rebuild`.
  - `git ls-files 'tests/build/*.test.mjs'` có ít nhất 1 file.
  - Mọi file trên đĩa khớp ba glob trong `package.json` đều được git theo dõi (`git ls-files --error-unmatch`) và không bị ignore.
  - Thiếu git thì fail, không skip.
- **Tầng harness.** Xem D19.
- **Tầng cổng.** Báo cáo ghi số thật của từng lệnh:

  | Lệnh | Ngưỡng |
  |---|---|
  | `pnpm test` | từ 84 trở lên, đủ 84 test cũ |
  | `pnpm test:build` | từ 9 trở lên (6 cũ + 3 mới ở D16) |
  | `pnpm test:dist` | từ 24 + số test mới ở D17 |

  Mỗi lệnh: `fail 0`, `skipped 0`, `todo 0`, `cancelled 0`, `pass == tests`.
- **Đối chứng âm, ghi exit:**
  ```bash
  rm -rf dist .vercel/output && pnpm test:dist; echo $?   # khác 0, lỗi nói rõ thiếu build
  ```
- **Log đỏ trước (brief §3).** Mỗi file test unit mới có một log đỏ chạy trước khi viết code, lưu ở `…/ban-gon/dot-3-red/<tên file>.log`. Báo cáo ghi lý do đỏ; "không tìm thấy module" được tính, nhưng phải ghi đúng như vậy.
- **Bảng D# → tên test** trong báo cáo. Mục không có test thì ghi "chưa có test".

---

## Nhóm 1 — Xác thực và webhook POS

### D3 — `src/lib/http/secret-auth.ts`

Hằng số `MIN_SECRET_LENGTH = 32`. So sánh bằng `timingSafeEqual` trên digest sha256 của hai chuỗi, không so chuỗi trực tiếp.

| Secret trong env | Giá trị trình lên | Kết quả |
|---|---|---|
| vắng, rỗng, 31 ký tự | bất kỳ, kể cả giống hệt | chưa cấu hình → 503 |
| có khoảng trắng hoặc xuống dòng ở đầu/cuối | bất kỳ | 503 |
| hợp lệ (từ 32 ký tự) | vắng hoặc rỗng | 401 |
| hợp lệ | sai 1 ký tự, cùng độ dài | 401 |
| hợp lệ | ngắn hơn hoặc dài hơn 1 ký tự | 401, không ném lỗi |
| hợp lệ | khác hoa thường | 401 |
| hợp lệ | giống hệt | qua |

- Dòng 2 của bảng là đối chứng quan trọng nhất: secret ngắn không bao giờ mở cửa, dù người gọi biết đúng giá trị.
- Thân 401 và 503 là chuỗi cố định. Log không in giá trị trình lên, không in secret.
- Bearer cho cron: header `authorization` phải bằng đúng `Bearer <secret>`.

### D4 — `POST /api/pos-webhook`

- Tên header cố định: **`x-pos-webhook-secret`**. Không dùng tên có gạch dưới.
- Test gọi qua module route thật: `import('../src/pages/api/pos-webhook.ts')`, rồi `POST({ request })`. Module phải có `prerender === false`, không import `astro:*`, không dùng `import.meta.env`.
- Deploy Hook trong test là server giả loopback, URL có canary: `http://127.0.0.1:<port>/v1/integrations/deploy/prj_HOOKCANARY/HOOK-CANARY-TOKEN`.

| # | Env | Request | HTTP | Hook giả nhận |
|---|---|---|---|---|
| 1 | `POS_WEBHOOK_SECRET` vắng | bất kỳ | 503 | 0 |
| 2 | secret 31 ký tự | header giống hệt | 503 | 0 |
| 3 | secret hợp lệ | không header | 401 | 0 |
| 4 | hợp lệ | sai, cùng độ dài | 401 | 0 |
| 5 | hợp lệ | sai độ dài | 401 | 0 |
| 6 | hợp lệ | secret đặt ở `?secret=` hoặc `Authorization` | 401 | 0 |
| 7 | hợp lệ | đúng, payload hình `products` | 2xx | 1 |
| 8 | hợp lệ | hai lần ca 7 liên tiếp | 2xx, 2xx | 2 |
| 9 | hợp lệ | đúng, payload hình tồn kho | 204 | 0 |
| 10 | hợp lệ | đúng, thân rỗng / không phải JSON / mảng / `variations` không phải mảng | 204 | 0 |
| 11 | hợp lệ | `GET` kèm header đúng | 404 hoặc 405 | 0 |
| 12 | hợp lệ, `VERCEL_DEPLOY_HOOK_URL` vắng | ca 7 | 503 | 0 |
| 13 | hợp lệ | ca 7, hook trả 500 | 502 | tối đa 2 |
| 14 | hợp lệ | ca 7, hook treo | 502 trong hạn timeout tiêm vào | từ 1 |
| 15 | hợp lệ | ca 7, hook trả 429 | 502 | đúng 1 |

- **Nhận dạng `products`:** thân là object JSON, `data.record` là object và `data.record.variations` là mảng (schema `Product` trong docs). Mọi hình dạng khác bị bỏ qua với 204.
- **Khi bỏ qua:** log đúng một dòng, chỉ gồm tên khoá cấp trên và tên khoá của `data.record` (tối đa 30 tên), không có giá trị. Dòng này để sửa bộ nhận dạng sau mẫu đo thật đầu tiên.
- **Fixture:** `tests/fixtures/pos/webhook-products-example.json` và `webhook-inventory-example.json`, dựng theo schema docs. Fixture `products` có `last_imported_price` và `wholesale_price2` mang `CANARY-SENSITIVE`. `README.md` của thư mục ghi "dựng theo docs ngày 01/12, chưa có payload thật".
- **Xác thực trước, đọc thân sau.** Ca 3–6 không được parse thân.
- **Không lộ payload:**
  - Request tới hook không có thân và không có header lấy từ payload.
  - Mọi `console.*` trong cả 15 ca không chứa `CANARY-SENSITIVE`, canary của secret, `HOOKCANARY` hay `HOOK-CANARY-TOKEN`.
- Mọi response có `Cache-Control: no-store`.
- **Bẫy:** không chống dội ở đầu khoảng (Red Team #12). Ca 8 chứng minh lần đổi giá thứ hai vẫn kích build.

### D5 — `src/lib/rebuild/trigger.ts` (gọi Deploy Hook)

- **Host cho phép**, so trên `URL` đã parse (host production: `https:`, cổng mặc định, không user/password, không fragment kể cả `#` rỗng):

  | Nhận | Từ chối |
  |---|---|
  | `https://api.vercel.com/v1/integrations/deploy/prj_x/y` | `http://api.vercel.com/v1/integrations/deploy/a/b` |
  | như trên kèm `?buildCache=false` | `https://api.vercel.com.evil.test/v1/integrations/deploy/a/b` |
  | `https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>` (Workers Builds) | `https://api.vercel.com/v2/other` |
  | `https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/<id>` (Pages) | `https://u:p@api.vercel.com/v1/integrations/deploy/a/b` |
  | `http://127.0.0.1:9/x` | `https://api.vercel.com:8443/v1/integrations/deploy/a/b` |
  | `http://localhost:9/x` | `https://evil.test/x`, `http://0.0.0.0:9/x`, `https://127.0.0.1:9/x` |
  | `http://[::1]:9/x` | `not a url HOOK-CANARY`, chuỗi rỗng |
  | | `http://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc`, `https://api.cloudflare.com:8443/…/deploy_hooks/abc` |
  | | `https://api.cloudflare.com.evil.test/client/v4/workers/builds/deploy_hooks/abc`, `https://u:p@api.cloudflare.com/…/deploy_hooks/abc` |
  | | `https://api.cloudflare.com/client/v4/accounts/…` (path API khác), `…/deploy_hooks/` (thiếu id), `…/deploy_hooks/abc/extra` |

- Bị từ chối thì trả mã `hook-url-invalid` (rỗng là `hook-not-configured`), 0 request.
- **Cách gọi:**
  - `POST`, không thân, `redirect: 'manual'` (3xx là lỗi), timeout mặc định 5000 ms.
  - Thành công là mọi mã 2xx.
  - Tối đa 2 lần gọi cho một kích hoạt. Chỉ gọi lại khi lỗi mạng, timeout hoặc 5xx, và `sleep` được tiêm vào. Không gọi lại 4xx.
- **Không lộ URL.** Với mọi đường lỗi (URL hỏng, 500, 429, 3xx, timeout, lỗi mạng), chuỗi canary không xuất hiện ở các bề mặt sau:
  - `message`, `stack`, `String(err)`, `util.inspect(err, {depth: null})`, `JSON.stringify(err)`, mọi own property; `err.cause === undefined`.
  - Mọi dòng log và thân response.
- Fetch giả cho ca lỗi mạng ném `TypeError('fetch failed ' + url, { cause: new Error(url) })` như A5 đợt 1.
- **Bẫy đã kiểm:** lỗi của `new URL()` mang nguyên chuỗi đầu vào. Log lỗi đó là lộ URL hook.
- **Đối chứng dương:** ở ca thành công, hook giả nhận đúng request tại đường dẫn chứa canary. Thiếu đối chứng này thì tiêu chí "không lộ" coi như chưa đạt.

---

## Nhóm 2 — Cron và độ tươi

### D6 — `vercel.json` và `GET /api/rebuild-cron`

- **`crons` có đúng 2 mục:**
  ```json
  "crons": [
    { "path": "/api/rebuild-cron", "schedule": "0 20 * * *" },
    { "path": "/api/freshness-cron", "schedule": "0 0 * * *" }
  ]
  ```
  Tức 03:00 và 07:00 giờ VN. Mục thứ hai là bổ sung của tôi so với chữ plan (phát hiện 5, ngã rẽ 1).
- **Hợp lệ trên Hobby.** Test khẳng định mọi `schedule` khớp `^\d{1,2} \d{1,2} \* \* \*$` với phút 0–59, giờ 0–23. Đối chứng trong cùng test: hàm kiểm trả `false` cho `*/15 * * * *` và `0 * * * *`, trả `true` cho `0 20 * * *`.
- **Không đổi gì khác trong `vercel.json`:**
  ```bash
  diff <(git show $BASE:vercel.json | jq -S .) <(jq -S 'del(.crons)' vercel.json); echo $?   # 0
  ```
- **Ghi chú Pro** nằm ở README, vì JSON không có chú thích: "Sau A1 có thể đổi lịch độ tươi thành `*/15 * * * *`; trước khi đổi phải thêm khử lặp cảnh báo, nếu không sẽ có 96 tin mỗi ngày khi catalog cũ."
- **Handler `rebuild-cron`:**

  | Env / request | HTTP | Hook giả |
  |---|---|---|
  | `CRON_SECRET` vắng hoặc ngắn | 503 | 0 |
  | thiếu `Authorization` | 401 | 0 |
  | `Bearer` sai | 401 | 0 |
  | `Bearer` đúng | 200 | 1 |
  | đúng, hook lỗi | 502 | theo D5 |
  | đúng, gọi 2 lần | 200, 200 | 2 |
  | `POST` | 404 hoặc 405 | 0 |

- Không xác thực bằng `user-agent` hay `x-vercel-cron-schedule`.
- `Cache-Control: no-store` (docs: response bị cache không hiện trong log cron).
- Handler này chỉ gọi hook, không quét độ tươi.

### D7 — Quét độ tươi và `GET /api/freshness-cron`

- **Hằng số:** `MAX_CATALOG_AGE_MS = 26 * 3600 * 1000`, `FUTURE_SKEW_MS = 5 * 60 * 1000`.
- **Hàm thuần nhận `now` tiêm vào:**

  | Tuổi `catalogFetchedAt` | Kết quả | Tin Telegram |
  |---|---|---|
  | 2 giờ | tươi | 0 |
  | đúng 26 giờ | tươi | 0 |
  | 26 giờ + 1 ms | cũ | 1 |
  | 27 giờ | cũ | 1 |
  | tương lai 4 phút | tươi | 0 |
  | tương lai 6 phút | không đọc được | 1 |

- **Không đọc được `build-info`** (404, 500, timeout, 200 nhưng là HTML, thiếu trường, `schemaVersion` khác 1): gửi 1 tin, lời khác với ca "cũ" và có mã lý do. Không biết độ tươi thì phải kêu.
- **URL `build-info`:**
  - Hằng số `https://www.noithatminhphuc.com/build-info.json`.
  - Chỗ nối cho test là `BUILD_INFO_URL`, chỉ nhận đúng URL trên hoặc `http` loopback. Bảng nhận/từ chối theo mẫu D5.
  - Không suy từ `Host` hay `x-forwarded-host`. Test: request mang `Host: evil.test` vẫn đọc đúng URL đã cấu hình.
- **Handler:**

  | Tình huống | HTTP | Tin |
  |---|---|---|
  | `CRON_SECRET` vắng hoặc ngắn | 503 | 0 |
  | Bearer thiếu hoặc sai | 401 | 0 |
  | thiếu `TELEGRAM_BOT_TOKEN` hoặc `TELEGRAM_CHAT_ID` | 503 `alert-not-configured`, kể cả khi catalog tươi | 0 |
  | tươi | 200 | 0 |
  | cũ hoặc không đọc được, gửi được | 200 | 1 |
  | cũ, Telegram lỗi | 502 `alert-failed` | đã thử 1 |

- Mỗi lần gọi gửi tối đa 1 tin. Handler này không bao giờ gọi Deploy Hook (hook giả nhận 0).
- **Vì sao 26 giờ khớp hai lịch.** Hobby chạy lệch tới 59 phút trong giờ đã hẹn. Build đêm thành công thì lúc quét tuổi là 3–5 giờ. Build đêm hỏng hoặc cron lỡ thì tuổi là 27–29 giờ, luôn trên ngưỡng. Đây là suy luận từ docs, chưa đo.
- Production đang chạy đường thoát `CATALOG_SOURCE=snapshot` sẽ bị báo mỗi ngày, vì `catalogFetchedAt` lấy từ meta. Đúng ý, không làm ngoại lệ.

### D8 — `src/lib/notify/telegram-alert.ts`

- **Host:** `https://api.telegram.org`. Chỗ nối cho test là `TELEGRAM_API_BASE_URL`, chỉ nhận `http` loopback. Giá trị khác trả lỗi cấu hình, 0 request, token không rời máy.
- **Request:** `POST /bot<token>/sendMessage`, thân JSON có `chat_id`, `text` và tuỳ chọn tắt xem trước link. Không `parse_mode`.
- **Thành công** chỉ khi HTTP 200 và thân có `ok === true`. Timeout 5000 ms, không gọi lại.
- **Lời tin:**
  - Chứa nguyên cụm `build catalog không lên live` và `kiểm log Vercel`.
  - Kèm `catalogFetchedAt` (ISO), số giờ đã cũ và `catalogSource`.
  - Dài không quá 4096 ký tự.
  - Không có link log: không có nguồn URL dashboard đáng tin nếu không thêm env mới. Đây là chỗ khác dòng "kèm link log Vercel" của phase 10.
- **Token nằm trong đường dẫn.** Với token `TG-CANARY` và các đường lỗi (500, 401, timeout, lỗi mạng), canary không xuất hiện ở các bề mặt như D5. Không log thân response của Telegram.
- **Đối chứng dương:** ở ca thành công, server giả nhận request tại `/botTG-CANARY/sendMessage`.

---

## Nhóm 3 — File công khai và mốc ngưỡng mềm

### D9 — `/catalog-public.json`

- **Một bộ tuần tự hoá duy nhất.** Thân là `serializeSnapshot(buildSnapshot(<catalog đã qua chốt chặn>))`, lấy từ cùng `getBuiltCatalog()` với các trang:
  ```bash
  grep -n "JSON.stringify" src/pages/catalog-public.json.ts; echo $?   # 1
  ```
- **Trong `tests/dist` (nguồn snapshot):**
  - Byte của `.vercel/output/static/catalog-public.json` bằng đúng byte `src/data/catalog-snapshot.json`.
  - sha256 bằng hằng số viết tay `454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851`, 28361 byte.
  - Tập khoá: gốc đúng bằng `schemaVersion`, `currency`, `totalEntries`, `variations`; mỗi variation đúng bằng `id`, `name`, `retailPrice`, `fields`, `images`.
  - CLI chạy trên file trong output:
    ```bash
    node scripts/catalog.mjs check --snapshot .vercel/output/static/catalog-public.json; echo $?   # 0
    ```
    Stdout có `variations=101 on-sale=101 models=29`.
- **Whitelist ở mức build:** xem D16 ca g. POS giả trả thêm trường nhạy cảm mang canary, output vẫn trùng byte snapshot.
- Test token byte thô sẵn có trong `dist-catalog` (`sanity`, `\b(BQ|BTD|HL|PAK)\b`, 101 `display_id`) đã quét file `.json`, nên tự phủ hai file mới. Không nới test đó.

### D10 — `/build-info.json`

- **Tập khoá đúng bằng 7:** `schemaVersion`, `builtAt`, `catalogSource`, `catalogFetchedAt`, `catalogHash`, `variationCount`, `models`.
  - Ba khoá ngoài chữ Q21 là `schemaVersion`, `catalogSource`, `variationCount` (phát hiện 4, ngã rẽ 5).
  - Không khoá nào khác: không env, không git sha, không id variation.
- **Giá trị, kiểm trong `tests/dist`:**

  | Khoá | Kỳ vọng ở nguồn snapshot |
  |---|---|
  | `schemaVersion` | `1` |
  | `catalogSource` | `"snapshot"` |
  | `catalogFetchedAt` | `"2026-11-30T23:01:00.000Z"` (từ `catalog-snapshot.meta.json`) |
  | `catalogHash` | sha256 hex của đúng byte `/catalog-public.json` trong cùng output, đồng thời bằng `454428bd…8851` |
  | `variationCount` | `101` |
  | `models` | 29 phần tử `{slug, priceFrom}`, sắp theo `slug`, giá bằng 29 hằng số viết tay |
  | `builtAt` | ISO UTC có mili giây, nằm giữa mtime `config.json` trừ 10 phút và hiện tại |

- **Đối chiếu chéo:** `priceFrom` của từng slug bằng `data-price-from` (phần tử ngoài thẻ `<a>`) trên trang của mẫu đó.
- **Nguồn live:** `catalogSource` là `"live"`, và `catalogFetchedAt` nằm trong khoảng thời gian của lần build (D16 ca g).
- **Meta bắt buộc khi nguồn là snapshot.** Thiếu `catalog-snapshot.meta.json` hoặc `fetchedAt` không phải ISO thì build FAIL với `snapshot-invalid`. Có unit test.
- **Không cache dài.** `vercel.json` không có luật `Cache-Control` nào khớp hai đường dẫn này.
- **Không vào sitemap.** Khẳng định "37 URL" sẵn có trong `dist-seo` giữ nguyên và phải xanh. Tôi đã đọc mã: sitemap bỏ route không phải `page`.

### D11 — Mốc ngưỡng mềm từ `build-info` live

- **Khi nào đọc:** chỉ khi nguồn là live **và** `VERCEL_ENV === 'production'`.
  - Nguồn snapshot: 0 request. Phủ cả dev, preview, harness.
  - `CATALOG_SOURCE=live` ngoài production giữ mốc snapshot như hiện nay; các ca a, c, d, f không đổi nghĩa.
  - CLI `scripts/catalog.mjs` không đổi hành vi.
- **Host:** như D7 (hằng số `www`, chỗ nối `BUILD_INFO_URL`). Giá trị không hợp lệ là lỗi cấu hình: build FAIL, 0 request.
- **Cách gọi:** `GET`, một lần, timeout 5000 ms, `redirect: 'manual'`. Không query, không cookie, không key. Thân quá 256 KB bị từ chối.
- **Mốc live hợp lệ khi đủ:**
  - HTTP 200, thân là object JSON, `schemaVersion === 1`.
  - `variationCount` là số nguyên, từ 1 trở lên và không nhỏ hơn `models.length`.
  - `models` có ít nhất 1 phần tử; mỗi phần tử có `slug` là chuỗi không rỗng, không trùng nhau, và `priceFrom` là số nguyên từ 10.000.
- **Không hợp lệ hoặc không đọc được:** dùng mốc snapshot đã commit và in một dòng có mã lý do, ví dụ `[catalog] baseline=snapshot (live build-info: http-404)`. Build không FAIL vì live hỏng. Mã lý do tối thiểu: `http-<mã>`, `timeout`, `network`, `not-json`, `invalid-shape`, `too-large`.
- **Không được yếu hơn snapshot.** Mốc dùng là `priceFrom = { ...snapshot, ...live }` và `variationCount` của live. Slug vắng trong live vẫn được so với snapshot.
- **Unit test, fetch tiêm vào:**

  | Live trả | Mốc dùng | Kỳ vọng |
  |---|---|---|
  | hợp lệ, `ghe-bar-90cm = 180000`, POS 240000 | live | `price-jump` (snapshot 240000 thì không báo) |
  | hợp lệ, biên 184615 và 184616 | live | FAIL và qua |
  | hợp lệ nhưng thiếu `ghe-bar-90cm`, POS 400000 | live trộn snapshot | `price-jump` so với 240000 |
  | `{variationCount: 0, models: []}` | snapshot | lý do `invalid-shape`; POS 400000 vẫn `price-jump` |
  | `priceFrom` là chuỗi, slug trùng, `schemaVersion: 2` | snapshot | `invalid-shape` |
  | 404, 500, 307, HTML 200, treo, thân 300 KB | snapshot | đúng mã lý do |
  | nguồn snapshot, hoặc live ngoài production | không gọi | fetch 0 lần |

- **Không gửi key:** request tới server mốc không có `api_key`, URL và header không chứa `KEY-CANARY`.
- **Giá đổi thật trên 30%:** build FAIL đúng thiết kế. Lối thoát nằm trong runbook D18, không thêm env mới.

---

## Nhóm 4 — GitHub Action và đo đổi giá

### D12 — Script cập nhật snapshot từ live (TDD với server giả)

File `scripts/catalog-snapshot-from-live.mjs --origin <gốc> --out <file snapshot> [--summary <file>]`. Chỉ import `node:*` và `src/lib/catalog/*.ts` (tôi đã kiểm: thư viện catalog không có dependency npm), nên Action không cần cài gói.

- **Luồng:**
  1. Tải `/catalog-public.json` và `/build-info.json` từ `--origin`.
  2. Đòi `sha256(thân) === catalogHash`.
  3. `parseSnapshot`, rồi lớp cứng `checkCatalog` với `baseline: null`.
  4. Đòi `normalizeName(name) === name` cho mọi variation.
  5. Ghi `serializeSnapshot(buildSnapshot(...))`, không bao giờ ghi nguyên byte tải về.
  6. Meta ghi `fetchedAt` bằng `catalogFetchedAt` của live.
- **So sánh:** "khác" khi `variations` hoặc `currency` khác snapshot hiện có. Chỉ `totalEntries` khác thì coi là không đổi.
- **`--origin`:** chỉ nhận `https://www.noithatminhphuc.com` hoặc `http` loopback.
- **Exit:** 0 (in `changed=true` hoặc `changed=false`), 1 (dữ liệu live không qua kiểm), 2 (cách dùng, mạng, HTTP).

| Server giả trả | Exit | File `--out` | Ghi chú |
|---|---|---|---|
| giống snapshot hiện có | 0, `changed=false` | không đụng (mtime giữ) | |
| chỉ `totalEntries` khác | 0, `changed=false` | không đụng | |
| một giá khác | 0, `changed=true` | byte chuẩn, meta đúng giờ live | tóm tắt có slug, giá cũ → mới |
| thêm khoá lạ mang `CANARY-SENSITIVE` | 0 | không chứa canary | whitelist |
| tên có ` - BQ` | 1 | không ghi | |
| tên không có trong bảng map | 1, stdout nêu tên | không ghi | |
| hash không khớp | 1 | không ghi | |
| 404, HTML 200, treo | 2 | không ghi | |
| 307 | 2 | không ghi | server đích nhận 0 request |
| `--origin https://evil.test` | 2 | không ghi | 0 request |

- **Không key:** spawn với `PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-123` trong env. Server giả không thấy canary ở URL hay header; stdout, stderr và file ghi ra cũng không có.
- **Tóm tắt cho PR:** số variation thêm/bớt, bảng slug có `priceFrom` đổi, và câu cố định: "PR này làm đỏ `tests/catalog-snapshot-real.test.mjs` và có thể `tests/dist` (hằng số viết tay 01/12). Người duyệt cập nhật hằng số hoặc đóng PR."

### D13 — `.github/workflows/catalog-snapshot.yml`

Kiểm tĩnh, vì workflow chỉ chạy được sau khi vào `main`.

- **Kích hoạt:** chỉ `schedule` (tuần một lần, phút lẻ, ví dụ `23 1 * * 1`) và `workflow_dispatch`. Không `push`, `pull_request`, `pull_request_target`.
- **Quyền tối thiểu:** cấp workflow là `permissions: {}`. Job duy nhất có đúng `contents: write` và `pull-requests: write`.
- **Không secret:**
  ```bash
  W=.github/workflows/catalog-snapshot.yml
  grep -nE "secrets\." $W | grep -v "secrets.GITHUB_TOKEN"; echo $?                                    # 1
  grep -niE "PANCAKE|api_key|TELEGRAM|CRON_SECRET|DEPLOY_HOOK|POS_WEBHOOK" $W; echo $?                 # 1
  ```
- **Action bên ngoài:** chỉ `actions/checkout` và `actions/setup-node`, ghim bằng SHA 40 ký tự kèm chú thích phiên bản. Hôm nay `git ls-remote` cho:
  - `actions/checkout` v7.0.1 = `3d3c42e5aac5ba805825da76410c181273ba90b1`
  - `actions/setup-node` v7.1.0 = `949feb2413d6458794dcd2491c4babbbce0c15c1`

  Cook kiểm lại trước khi ghim.
  ```bash
  grep -nE "uses:" $W | grep -vE "uses: actions/(checkout|setup-node)@[0-9a-f]{40}( |$)"; echo $?      # 1
  grep -nE "pnpm|npm (ci|install)|npx" $W; echo $?                                                     # 1
  ```
- **Node:** `node-version: 24` (script import `.ts`). `runs-on: ubuntu-24.04`, `timeout-minutes: 10`, có `concurrency`.
- **Đọc live không key:** chạy script D12 với `--origin https://www.noithatminhphuc.com`.
- **Mở PR, không merge:**
  - Chỉ khi `changed=true`.
  - Nhánh cố định `chore/catalog-snapshot`, mỗi lúc một PR.
  - `git add` đúng 2 file `src/data/catalog-snapshot.json` và `.meta.json`.
  - PR mở bằng `gh pr create`, hoặc `gh pr edit` nếu đã có.
  ```bash
  grep -nE "gh pr merge|--auto|automerge|auto-merge|git push [^|]*\bmain\b" $W; echo $?                # 1
  ```
- **Không nội suy dữ liệu ngoài vào lệnh:**
  ```bash
  grep -n 'github\.event\.' $W; echo $?                                                                # 1
  ```
- **Cú pháp:**
  ```bash
  actionlint $W; echo $?                       # 0 (máy này có /opt/homebrew/bin/actionlint)
  ruby -ryaml -e 'YAML.load_file(ARGV[0])' $W; echo $?   # 0
  ```
- Báo cáo ghi nguyên: "Workflow chưa chạy lần nào trên GitHub."

### D14 — `scripts/measure-price-to-live.mjs` (TDD với server giả)

Cách gọi: `--url <trang> --expect-price <số nguyên> --t0 <ISO | now> [--interval <giây, mặc định 15>] [--timeout <giây, mặc định 1800>]`.

- **Giá của trang** là tập giá trị `data-price-from` của các phần tử nằm ngoài thẻ `<a>`. Khớp khi tập đó đúng bằng `{expect}`. Card "sản phẩm liên quan" nằm trong `<a>` không được tính.
- **`--url`:** chỉ `https://www.noithatminhphuc.com/…` hoặc `http` loopback. Với host production, `--interval` không dưới 5 giây.
- **Mỗi lần poll** gửi `cache-control: no-cache`.
- **Kết quả:** một dòng cho người đọc và một dòng JSON gồm `url`, `expectPrice`, `t0`, `detectedAt`, `elapsedSeconds`, `elapsedMinutes` (1 chữ số thập phân), `polls`, `errors`, `firstPoll`, `lastSeenPrice`. Nếu đọc được `/build-info.json` cùng gốc thì thêm `builtAt`, `catalogFetchedAt`, `catalogHash`; đọc lỗi không đổi exit.
- **Exit:** 0 đã thấy giá mới, 1 hết giờ, 2 sai cách dùng.

| Ca (server giả loopback) | Kỳ vọng |
|---|---|
| đổi giá sau 3 giây, `--interval 0.5 --timeout 20 --t0 now` | exit 0, `elapsedSeconds` trong 2,5–6, `polls` từ 5 |
| không bao giờ đổi, `--timeout 2` | exit 1, `lastSeenPrice` là giá cũ |
| đã là giá mới từ lần poll đầu | exit 0, `firstPoll: true`, lời in nói rõ "chỉ là cận trên" |
| trả 500 hoặc từ chối kết nối vài lần rồi đổi giá | exit 0, `errors` từ 1 |
| giá riêng của trang còn cũ, một card trong `<a>` mang đúng `--expect-price` | không khớp, exit 1 |
| `--t0` lùi 60 giây | `elapsedSeconds` từ 60 |
| `--t0` tương lai quá 60 giây, thiếu `--expect-price`, giá không nguyên | exit 2, 0 request |
| `--url https://example.com/`, `http://www.noithatminhphuc.com/` | exit 2, 0 request |

Ca thứ 5 dùng HTML chép cấu trúc trang thật: `<p data-price-from>` ngoài `<a>`, card trong `<a>`.

### D15 — Đo thật: "chưa đo" tới khi đủ điều kiện

- **Trong đợt 3, báo cáo ghi nguyên:** "Đổi giá → live: chưa đo (chờ A1, A2, A7, A8, A9, A11)." Không ghi số nào lấy từ server giả như số thật.
- **Trước khi đo**, ghi mã thật:
  ```bash
  S=https://www.noithatminhphuc.com
  curl -s $S/build-info.json | jq '{builtAt,catalogSource,catalogFetchedAt,catalogHash,variationCount}'
  curl -s $S/catalog-public.json | shasum -a 256            # bằng catalogHash
  curl -s -o /dev/null -w '%{http_code}\n' -X POST $S/api/pos-webhook   # 401 (503 nếu chưa đặt secret)
  curl -s -o /dev/null -w '%{http_code}\n' $S/api/rebuild-cron          # 401
  ```
  Mã 403 hoặc trang thách thức nghĩa là tường lửa Vercel chặn; phải xử lý trước khi bật A8.
- **Mỗi mẫu, ít nhất 3 mẫu:**
  1. Chạy `node scripts/measure-price-to-live.mjs --url <trang> --expect-price <giá mới> --t0 now --timeout 1800`.
  2. Bấm lưu giá trên POS ngay sau đó.
  3. Lưu dòng JSON vào `…/ban-gon/dot-3-measure/measure.jsonl`.
- **Chọn mẫu:**
  - Mẫu chỉ có 1 variation, để `priceFrom` chắc chắn đổi: `ghe-bar-90cm` (240.000) hoặc `ghe-ban-luoi-vuong-chu-thap` (155.000).
  - Mức đổi dưới 30% và giá không dưới 10.000 đ.
  - Đổi rồi trả lại giá cũ là 2 mẫu.
- **Trong lúc đo:** không tự gọi hook và không bấm Redeploy.
- **Một lần build FAIL mà bản cũ còn live.** Bằng chứng:
  - Deployment mới ở trạng thái Error.
  - `builtAt` và `catalogHash` của `/build-info.json` trước và sau bằng nhau.
  - Trang mẫu trả 200 với giá cũ.

  Cách gây FAIL do anh chọn (mục việc cần anh gật).
- **Đọc kết quả:**

  | Quan sát | Kết luận |
  |---|---|
  | 3 mẫu đều có giá mới trong 5 phút, log có request `/api/pos-webhook` | đạt mục tiêu webhook |
  | 10 phút không có request webhook trong log | ghi "webhook không bắn khi đổi giá"; chuyển quét định kỳ (Pro) là việc mới; không rollback |
  | có request nhưng log `ignored` | sửa bộ nhận dạng theo tên khoá thật (PR nhỏ), đo lại |
  | build FAIL | bản cũ còn live; ghi lý do |
  | giá sai trên live hoặc site hỏng | Instant Rollback (phát hiện 9) |

- Mục tiêu cron 24 giờ: ghi giờ deployment đêm trong danh sách Vercel; chưa có thì "chưa đo".

---

## Nhóm 5 — Test build, test dist, tài liệu, harness, cổng

### D16 — `tests/build` cần thêm

- **Cách ly mạng.** Trong hàm `build()` của `catalog-build-fail.test.mjs`, env mặc định thêm `BUILD_INFO_URL: 'http://127.0.0.1:9/build-info.json'` (cổng đóng), để không lần build nào chạm `www` thật. Đây là dòng **duy nhất** được sửa trong file cũ; 6 ca cũ giữ nguyên khẳng định và vẫn xanh. Ca a vẫn đòi POS giả nhận đúng 3 request.
- **Ba ca mới** (chạy tuần tự, bản sao tạm):

  | # | Env | POS giả | Server mốc giả | Kỳ vọng |
  |---|---|---|---|---|
  | g | `VERCEL_ENV=production`, key canary, 5 canary runtime | bản ghi thật, mỗi dòng thêm `wholesale_price`, `last_imported_price`, `remain_quantity` mang `CANARY-SENSITIVE` | `build-info` hợp lệ, giá bằng hiện tại | exit 0 |
  | h | như g | bản ghi thật | hợp lệ, `ghe-bar-90cm = 180000` | exit khác 0, log có `price-jump: ghe-bar-90cm from 180000 đ to 240000 đ` |
  | i | như g | bản ghi thật | 404 | exit 0, log có `baseline=snapshot` và `http-404` |

- **Năm canary runtime ở ca g:**
  - `POS_WEBHOOK_SECRET=WH-CANARY-…` (từ 32 ký tự)
  - `CRON_SECRET=CRON-CANARY-…` (từ 32 ký tự)
  - `VERCEL_DEPLOY_HOOK_URL=https://api.vercel.com/v1/integrations/deploy/prj_CANARY/HOOK-CANARY`
  - `TELEGRAM_BOT_TOKEN=TG-CANARY`
  - `TELEGRAM_CHAT_ID=CHAT-CANARY`
- **Khẳng định ở ca g:**
  - Log có dòng cho biết mốc là `build-info` live.
  - Server mốc nhận đúng 1 `GET /build-info.json`, không query, không `KEY-CANARY`.
  - `catalog-public.json` trùng byte snapshot đã commit (sha `454428bd…`).
  - `build-info.json`: `catalogSource` là `"live"`, `catalogFetchedAt` nằm trong khoảng chạy build, `catalogHash` khớp.
  - `grep -r CANARY` trên toàn `.vercel/output`, `dist` và log ra 0.
  - Đối chứng dương: dữ liệu POS giả đã phục vụ có `CANARY-SENSITIVE`.
- **Function không kéo POS client, nhưng có code cảnh báo:**
  ```bash
  grep -rl "products/variations" .vercel/output/functions; echo $?   # 1
  grep -rl "api.telegram.org" .vercel/output/functions | wc -l       # từ 1 (đối chứng dương)
  grep -rnE "import\.meta\.env\.(PANCAKE|TELEGRAM|POS_|CRON_|VERCEL_DEPLOY)" src; echo $?   # 1
  ```
  Secret runtime chỉ đọc qua `process.env` lúc có request.
- Ca h là bằng chứng mốc live thật sự nằm trong build: với mốc snapshot (240000), cùng dữ liệu đó build qua.

### D17 — `tests/dist` cần thêm

- **File mới `tests/dist/dist-rebuild.test.mjs`**, gọi `assertFreshBuild()` đầu file, gồm:
  - Các khẳng định của D9 và D10.
  - `.vercel/output/config.json` có route tới `_render` cho `^/api/pos-webhook/?$`, `^/api/rebuild-cron/?$`, `^/api/freshness-cron/?$`.
  - Mọi `path` trong `crons` của `vercel.json` khớp một route trong số đó.
  - Kiểm `crons` của D6.
  - Không có file tĩnh nào dưới `api/` trong output.
- **Sửa đúng một dòng test cũ:** dòng 181 của `dist-catalog.test.mjs` đổi từ "không có hai file" thành "có cả hai file". Lý do: B9 đợt 2 ghi mục đó là "đợt 3".
- `dist-csp`, `dist-seo`, `dist-helpers` không đổi một byte so với `C1`.
- Test "37 URL sitemap", "link nội bộ" và "token byte thô" phải xanh nguyên trạng.

### D18 — Tài liệu và env

- **`.env.example`:** thêm tên biến, không giá trị: `POS_WEBHOOK_SECRET`, `CRON_SECRET`, `VERCEL_DEPLOY_HOOK_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Chú thích: chỉ đặt ở Production, hai secret từ 32 ký tự chữ và số. Không liệt kê `BUILD_INFO_URL` và `TELEGRAM_API_BASE_URL` như biến vận hành.
- **README có mục "Rebuild và độ tươi"** với runbook:
  - Nhận tin cảnh báo thì làm gì.
  - Giá đổi thật trên 30%:
    1. PR sửa giá trong snapshot.
    2. Đặt `CATALOG_SOURCE=snapshot` ở Production, redeploy.
    3. Gỡ biến, redeploy.
  - Hệ quả của Instant Rollback (phát hiện 9) và cách bật lại bằng Promote.
  - Đổi secret phải redeploy (docs: deployment giữ bản `CRON_SECRET` lúc build).
  - Ghi chú Pro của D6.
  - Cách đo ở D15.
  - Giới hạn 60 lần gọi hook mỗi giờ.
- **`docs/deployment-guide.md`:** cập nhật, hoặc liệt kê trong báo cáo là "chưa cập nhật".
- **Không có secret thật trong repo:**
  ```bash
  git grep -nE "integrations/deploy/prj_" -- . ':!tests' ':!plans' ':!README.md' ':!docs'; echo $?   # 1
  git grep -nE "bot[0-9]{8,}:[A-Za-z0-9_-]{30,}"; echo $?                                             # 1
  ```

### D19 — Bộ verify: có sửa, đúng một dòng "Thay", không thêm check id

**Không thêm check id mới và không thêm feature.** Đợt 3 không đổi trang nào; ba API và hai file JSON được phủ bởi unit, `test:build`, `test:dist`.

| Mục | Xử lý | Severity | Lý do |
|---|---|---|---|
| Bước `static-build` (`bin/verify.mjs`, hàm `staticBuild`) | Thay (chặt hơn) | mức bước: quyết định `staticBuild` và exit của `prove` | Fail khi `pnpm test:dist` báo `tests` là null hoặc 0, hoặc `pass != tests`, hoặc `fail`/`skipped` khác 0. Trên `77befbd` sạch, bước này pass với 0 test (phát hiện 2). |
| `SKILL.md` | Thay (chữ) | — | Mô tả luật mới ở dòng lệnh `static-build` và dòng bảng `static-build.json`. |
| `features/README.md`, mục "Not yet mapped" | Thêm 1 gạch đầu dòng | — | Ghi rõ `/api/pos-webhook`, `/api/rebuild-cron`, `/api/freshness-cron`, `/build-info.json`, `/catalog-public.json` không có hành trình trình duyệt, và được phủ ở đâu. |

- Mọi file khác trong `.cursor/**` không đổi một byte: `lib/*`, `drives/*`, ba file feature còn lại, `ledger-dynamic-removed.json`, `package.json`, `package-lock.json`.
- **Đối chứng âm bắt buộc**, lưu ở `…/ban-gon/dot-3-negative/`, không tính là bằng chứng prove:
  1. Tạm chuyển `tests/dist/*.test.mjs` ra ngoài repo.
  2. Chạy `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs static-build; echo $?`. Kỳ vọng 1, và `static-build.json` có `tests: 0`.
  3. Trả file lại; `git status --porcelain` rỗng.
- Tập id sau đợt 3 phải bằng đúng tập đợt 2: 147 id, gồm 39 cố định và 108 động (D21, H3). Thừa hoặc thiếu id nào thì dừng và báo.

### D20 — Cổng diff đợt 3

```bash
BASE=77befbd78001c1e797fbacfc63b966a95afb8d5c
git cat-file -e $BASE^{commit}; echo base=$?   # 0

# danh sách cho phép
git diff --name-only $BASE...HEAD | grep -vE '^(\.gitignore$|vercel\.json$|\.env\.example$|README\.md$|docs/|plans/|\.github/workflows/catalog-snapshot\.yml$|scripts/(measure-price-to-live|catalog-snapshot-from-live)\.mjs$|src/pages/api/(pos-webhook|rebuild-cron|freshness-cron)\.ts$|src/pages/(build-info|catalog-public)\.json\.ts$|src/lib/(rebuild|notify|http)/|src/lib/catalog/|tests/|\.cursor/skills/verify-noithatminhphuc/(bin/verify\.mjs|SKILL\.md|features/README\.md)$)'; echo extra=$?   # 1

# file của đợt khác: cấm
git diff --name-only $BASE...HEAD | grep -E '^(src/pages/(chinh-sach|cam-on|api/lead)|src/content|tests/dist/dist-policy)'; echo forbidden=$?   # 1

# đóng băng: trang, dữ liệu, cấu hình, dependency, CLI catalog
git diff --quiet $BASE...HEAD -- package.json pnpm-lock.yaml astro.config.mjs tsconfig.json public src/data src/components src/layouts src/styles src/pages/index.astro src/pages/lien-he.astro src/pages/bo-suu-tap.astro src/pages/san-pham src/pages/blog src/lib/seo src/lib/lead-endpoint.ts src/lib/navigation.ts src/lib/utils.ts scripts/catalog.mjs scripts/serve-static.mjs scripts/lighthouse-seo.sh; echo frozen=$?   # 0

# đóng băng: lõi catalog (chốt chặn, whitelist, bảng map, client POS)
git diff --quiet $BASE...HEAD -- src/lib/catalog/{guard,snapshot,group,model-map,normalize,projection,pos-client,pos-base-url,taxonomy,public-urls}.ts; echo core=$?   # 0

# test cũ chỉ được thêm
git diff --numstat $BASE...HEAD -- 'tests/*.test.mjs' tests/helpers tests/fixtures | awk '$2!=0'                     # rỗng
git diff --numstat $BASE...HEAD -- tests/build/catalog-build-fail.test.mjs                                           # cột xoá = 1 (dòng env của build())
git diff --numstat $C1...HEAD -- tests/dist/dist-csp.test.mjs tests/dist/dist-seo.test.mjs tests/dist/dist-helpers.mjs   # rỗng
git diff --numstat $C1...HEAD -- tests/dist/dist-catalog.test.mjs                                                    # 1 thêm, 1 xoá (dòng 181)
```

- **Dependency:** không thêm, không bỏ. `package.json` và `pnpm-lock.yaml` không đổi.
- **File được sửa trong `src/lib/catalog/`:** `source.ts`, `build-catalog.ts`, `errors.ts`, `types.ts`, và file mới. Ngưỡng 80% / 30% / 10.000 không đổi.
- **Không đặt `trailingSlash`**, không thêm `regions`, không thêm `functions`/`maxDuration` vào `vercel.json`.
- **Bốn file của đợt 5 vẫn đóng băng** (B4): `drives/contact-lead-form.mjs`, `lib/mock-lead-server.mjs`, `src/lib/lead-endpoint.ts`, `tests/lead-endpoint.test.mjs`.
- **Không tạo gì thật** (brief §4): không Deploy Hook, không env Vercel, không bật webhook POS, không gửi Telegram, không gọi POS. Mọi test dùng loopback.

### D21 — Cổng prove cuối

Chạy đúng thứ tự brief §7, trên HEAD đã commit:

1. `git status --porcelain` rỗng; ghi `git rev-parse HEAD` (40 ký tự).
2. `pnpm test`, `pnpm run check`, `env -u PANCAKE_POS_SHOP_API_KEY pnpm build`, `pnpm test:build`, `pnpm test:dist`. Mỗi lệnh `echo` exit riêng, đều 0, số test theo D2. Shell không đặt `VERCEL_ENV`, `CATALOG_SOURCE`, `PUBLIC_SITE_URL`, `VERIFY_SKIP_STATIC`, `BUILD_INFO_URL`, `TELEGRAM_*`, `CRON_SECRET`, `POS_WEBHOOK_SECRET`, `VERCEL_DEPLOY_HOOK_URL`.
3. `VERIFY_EVIDENCE_DIR=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-3 node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove; echo prove=$?` ra 0.
4. Cổng so với baseline đợt 2:
   ```bash
   export LC_ALL=C
   B=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-2-pushed/20261201-082821
   E=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-3/<run-id>
   ids(){ for f in home-navigation contact-lead-form product-catalog; do jq -r '.checks[]|[.id,(.pass|tostring),.severity]|@tsv' "$1/$f/result.json"; done; }

   # H1 prove.json: đủ 3 feature, static-check và static-build chạy và pass
   jq -e '.harnessCompleted and .staticCheck=="pass" and .staticBuild=="pass"
     and ((.features|keys|sort)==["contact-lead-form","home-navigation","product-catalog"])
     and ([.features[]]|all(.=="pass"))
     and ([.steps[]|select(.name=="static-check" or .name=="static-build")|.exitCode]==[0,0])' "$E/prove.json"; echo H1=$?   # 0
   # H2 không bug/precondition nào fail
   ids "$E" | awk -F'\t' '$2=="false" && $3!="observation"' | wc -l                                     # 0
   # H3 tập (id, severity) bằng đúng baseline đợt 2
   diff <(ids "$B"|cut -f1,3|sort) <(ids "$E"|cut -f1,3|sort); echo H3=$?                               # 0
   ids "$E" | wc -l                                                                                     # 147
   # H4 mọi id bug/precondition pass ở baseline vẫn pass
   comm -23 <(ids "$B"|awk -F'\t' '$2=="true" && $3!="observation"{print $1}'|sort) <(ids "$E"|awk -F'\t' '$2=="true"{print $1}'|sort) | wc -l   # 0
   # H5 test:dist trong prove không rỗng (N = số test dist thật đã báo ở bước 2)
   jq -e --argjson n <N> '.build.exitCode==0 and .testDist.exitCode==0 and .testDist.tests>=$n
     and .testDist.pass==.testDist.tests and .testDist.fail==0 and .testDist.skipped==0' "$E/static-build.json"; echo H5=$?   # 0
   # H6 đúng commit
   test "$(jq -r .gitSha "$E/launch.json")" = "$(git rev-parse HEAD)"; echo H6=$?                       # 0
   ```
5. Sau prove: `git status --porcelain` rỗng; `lsof -i :4377 -i :4378 -i :4380` không còn listener.

- **Một lần chạy.** Prove đỏ thì sửa nguyên nhân, commit, chạy lại từ bước 1.
- Bốn observation của baseline (`home-third-party-requests` đang `false`, ba cái còn lại `true`): nếu đổi giá trị thì ghi vào báo cáo, không tự coi là đạt hay hỏng.
- **Báo cáo ghi nguyên các câu giới hạn:**
  - "Webhook POS, Deploy Hook, cron Vercel và Telegram chưa từng chạy thật; mới chứng minh với server giả loopback."
  - "Payload webhook `products` trong test dựng theo schema docs, chưa thấy payload thật; chưa biết POS có bắn webhook khi chỉ đổi giá."
  - "Đổi giá → live: chưa đo."
  - "Mốc `build-info` live chưa từng được đọc thật; live hiện trả 404."
  - "GitHub Action chưa chạy trên GitHub. Cron trong `vercel.json` chưa được Vercel xác nhận; sau deploy xem tab Cron Jobs."
  - "Prove chạy trên `astro dev`; ba API mới không có hành trình trình duyệt."

---

## Bẫy cần tránh

- Chép `tests/dist` rồi sửa cho xanh trong cùng commit: mất bằng chứng bộ test đúng với code đợt 2.
- Thêm `*/15` vào `vercel.json` "để sẵn cho Pro": deploy Hobby sẽ lỗi.
- Commit nguyên byte tải từ live vào snapshot: bỏ qua whitelist.
- Log lỗi `new URL()` hoặc lỗi fetch thô: lộ URL hook hoặc token Telegram.
- Coi mốc live không đọc được là lý do FAIL build: site sẽ tự khoá deploy.
- Coi mốc live rỗng là hợp lệ: tắt lớp mềm mà không ai biết.
- Dùng `import.meta.env` cho secret runtime.
- Gộp quét độ tươi vào handler rebuild "cho gọn": lỗi Telegram có thể chặn việc gọi hook.

## Suy luận chưa chạy

- **Vercel đọc `crons` từ `vercel.json` khi deploy qua Git.** Adapter 9.0.2 không ghi `crons` vào `config.json` (tôi đã đọc mã), nên test cục bộ chỉ kiểm file cấu hình.
- **Deploy Hook huỷ build trùng** khi gọi nhiều lần cho cùng commit (theo docs). Chưa quan sát.
- **Sửa hàng loạt trên POS** quá 60 lần mỗi giờ sẽ chạm trần hook. Khi đó ta trả 502, POS gửi lại sau 10 và 40 phút, và cron đêm là lưới cuối. Chưa đo.
- **Phép tính 3–5 giờ và 27–29 giờ** ở D7 dựa trên độ lệch 59 phút của Hobby trong docs.
- **Mã HTTP thành công của Deploy Hook:** docs chỉ nêu thân JSON, nên D5 nhận mọi 2xx.
- **Tường lửa Vercel** không chặn POST từ POS, `curl` từ runner GitHub và fetch từ máy build. Kiểm sau deploy bằng các lệnh ở D15.

## Giả định

- **Repo có bật GitHub Actions và cho token mở PR** (trung bình). Sai thì workflow đỏ ở bước `gh pr create`; cần anh bật trong Settings.
- **POS cho đặt header tuỳ ý cho webhook** (cao; ví dụ trong docs dùng `X-API-KEY`).
- **Shop chỉ bật loại `products` cho webhook** (trung bình). Nếu bật thêm loại khác, D4 bỏ qua chúng bằng 204.
- **"Automatically expose System Environment Variables" đang bật trên project** (cao; mặc định). Tắt thì `VERCEL_ENV` vắng và build production sẽ đọc snapshot.
- **Bốn file `tests/dist` trong worktree đợt 2 là bản đã chạy lúc 08:28** (trung bình tới cao; xem D1).

## Ngã rẽ cần chọn (đã có mặc định an toàn, không chặn cook)

1. **Lịch cron trên Hobby.**
   - **Mặc định (khuyên): hai mục chạy mỗi ngày**, rebuild 20:00 UTC và độ tươi 00:00 UTC. Build đêm hỏng thì có tin lúc khoảng 07:00 giờ VN.
   - Một mục, handler rebuild quét độ tươi trước khi gọi hook: build hỏng được biết sau 24–37 giờ, và hai việc dính nhau.
   - Đúng chữ plan (độ tươi chỉ trên Pro): không ai biết build hỏng cho tới khi có Pro. Tôi không khuyên.
2. **Sửa harness.**
   - **Mặc định (khuyên): một dòng "Thay" ở `static-build`** (D19).
   - Không sửa `.cursor/**`, chỉ dựa cổng H5: đủ cho đợt này, nhưng lỗ còn nguyên cho các đợt sau.
3. **Độ sâu kiểm route API.**
   - **Gọn (khuyên):** unit test gọi module route thật, cộng kiểm route trong `config.json`. Nhanh, không đụng harness. Có thể sót lỗi chỉ lộ khi đi qua HTTP thật của adapter.
   - Đầy đủ: thêm feature prove `rebuild-endpoints` gọi ba API trên `astro dev` với hook giả. Bắt được lỗi nối dây ở tầng HTTP. Đổi lại thêm khoảng một trăm dòng harness, đổi cổng H1, và phải có sổ check mới.
4. **Phân loại webhook.**
   - **Mặc định (khuyên): chỉ kích khi thân có hình `products` theo docs.** Nếu docs sai thì webhook không kích; mẫu đo đầu tiên sẽ lộ ra qua dòng log `ignored`, cron đêm vẫn chạy.
   - Kích với mọi POST đã xác thực: không phụ thuộc docs, nhưng bật thêm loại `orders` hay tồn kho là mỗi đơn hàng một lần build và chạm trần 60 lần mỗi giờ.
5. **Nguồn mốc.**
   - **Mặc định (khuyên): `build-info.json` thêm `variationCount`, `catalogSource`, `schemaVersion`.** Mở rộng nhỏ so với Q21, cần anh gật.
   - Giữ đúng shape plan và lấy mốc từ `/catalog-public.json` live: dùng lại `parseSnapshot` sẵn có, nhưng lệch chữ "build-info live" của plan và tải file lớn hơn.
6. **Nơi sửa lỗ `tests/dist`.**
   - **Mặc định (khuyên): commit riêng đầu nhánh đợt 3** (D1). Tôi đề nghị thêm việc cherry-pick commit đó lên nhánh PR #5; việc này cần push nên anh quyết.
   - Chỉ sửa ở PR #5: đúng chỗ hơn, nhưng ngoài phạm vi phiên này.
7. **Khi Deploy Hook lỗi, trả gì cho POS.**
   - **Mặc định (khuyên): 502**, để POS gửi lại sau 10 và 40 phút.
   - Luôn 2xx: POS không bao giờ tạm ngưng webhook, nhưng lần đổi giá đó chỉ lên live ở cron đêm.
8. **PR snapshot tuần và hằng số test viết tay.**
   - **Mặc định (khuyên): giữ hằng số đợt 2**; PR ghi rõ test nào sẽ đỏ, người duyệt sửa hằng số.
   - Tách hằng số 01/12 khỏi snapshot đã commit: PR tuần hết đỏ, nhưng phải sửa test đợt 2. Nên là việc riêng có đề riêng.

## Env và việc cần anh gật cho đợt 3

Chưa làm, không tự làm:

| # | Việc | Ghi chú |
|---|---|---|
| A1 | Gói Vercel Pro | Hobby chỉ rollback được một bước (phát hiện 9), cron lệch tới 59 phút, điều khoản cấm dùng thương mại. Nên xong trước khi đo. |
| A2 | `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID` ở Production | Không có thì build production FAIL, không đo được. |
| A7 (phần đợt 3) | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `CRON_SECRET` ở Production | `CRON_SECRET` từ 32 ký tự, chỉ chữ và số (docs Vercel: giá trị đi trong header). Thiếu Telegram thì `/api/freshness-cron` trả 503 mỗi ngày. |
| A8 | Bật webhook POS | URL `https://www.noithatminhphuc.com/api/pos-webhook` (host `www`). Header tên `x-pos-webhook-secret`, giá trị bằng env `POS_WEBHOOK_SECRET` (từ 32 ký tự chữ và số). Chỉ chọn loại `products`. Đặt email báo lỗi. Kiểm webhook đang dùng trước, vì shop chỉ có một URL. |
| A9 | Tạo Deploy Hook nhánh `main`, đặt `VERCEL_DEPLOY_HOOK_URL` ở Production | Đánh dấu Sensitive. Chỉ một hook. Cron tự có hiệu lực khi deploy. |
| A11 | Merge đợt 2 và đợt 3 liền nhau | Đổi env xong phải redeploy mới có hiệu lực. |
| Mới | Bật "Allow GitHub Actions to create and approve pull requests" | Cần cho D13. |
| Mới | Chọn mẫu đổi giá thử và cách gây một lần build FAIL | Gợi ý mẫu ở D15. Gây FAIL: đặt tạm key sai cho một lần deploy (đúng 1 request bị từ chối, không chạm ngưỡng khoá IP), hoặc tạo tạm một sản phẩm có tên chưa map. |
| Mới | Gật mở rộng Q21 (ba trường `build-info`) và mục cron thứ hai | Ngã rẽ 5 và 1. |
| Mới | Quyết việc cherry-pick commit D1 lên PR #5 | Ngã rẽ 6. |
| Mới | Biết trước: mỗi PR snapshot tuần cần người sửa hằng số test | Ngã rẽ 8. |

Mọi secret runtime chỉ đặt ở Production. Trên Preview, ba API trả 503.

## Bảng "Nguồn tiêu chí nghiệm thu đợt 3" (để chép vào plan.md)

| Tiêu chí | Nguồn |
|---|---|
| Webhook POS xác thực bằng header bí mật, luôn gọi hook, không chống dội | brief đợt 3 §2; phase 10; Red Team #12, #14; phép đo: Fable D3, D4 |
| Phân loại `products` theo hình dạng docs, fixture dựng theo docs | Fable D4 (phát hiện 3) |
| Deploy Hook: host cho phép, timeout, gọi lại, không lộ URL, lỗi hook | brief đợt 3 §2; phase 10; Fable D5 |
| Cron 24 giờ trong `vercel.json`, hợp lệ trên Hobby, ghi chú Pro | brief đợt 3 §4; phase 10; Fable D6 |
| Lịch quét độ tươi riêng mỗi ngày (mục cron thứ hai) | Fable D6 (phát hiện 5, ngã rẽ 1) |
| Quét độ tươi: ngưỡng 26 giờ, không đọc được thì báo | phase 10; Red Team #8; biên và bảng: Fable D7 |
| Cảnh báo Telegram, không lộ token | phase 10; A7; Fable D8 |
| `/catalog-public.json`: whitelist, trùng byte format snapshot | Q21; Q14; phase 03; Fable C7 (đợt 1); phép đo: Fable D9, D16 |
| `/build-info.json`: 7 khoá, hash, giá "từ" 29 mẫu | Q21; phase 10; ba khoá thêm: Fable D10 (phát hiện 4, ngã rẽ 5) |
| Mốc ngưỡng mềm từ `build-info` live; 404 hoặc lỗi thì về snapshot; không yếu hơn snapshot | phase 10; phase 03; Red Team #8; an toàn và bảng: Fable D11 |
| GitHub Action snapshot tuần không key, quyền tối thiểu, mở PR không merge | Q14; brief đợt 3 §2, §4; Red Team #13; Astra 3; phép đo: Fable D12, D13 |
| Script đo đổi giá → live, TDD với server giả | brief đợt 3 §2; phase 10; Fable D14 |
| Đo thật ≥ 3 mẫu và 1 lần build FAIL; trước đó ghi "chưa đo" | plan Success Criteria; Q15; Fable sau-plan §đợt 3; quy trình: Fable D15 |
| Khôi phục `tests/dist`, sửa `.gitignore`, chống xanh rỗng | Fable D1, D2 (phát hiện 1, 2); Red Team #10; Fable B8 (đợt 2) |
| `test:build` thêm 3 ca; secret runtime không vào output | brief §1 (#42); Fable B12 (đợt 2); Fable D16 |
| `test:dist` thêm file mới; sửa dòng 181 | Fable B9 (đợt 2, mục "đợt 3"); Fable D17 |
| Tài liệu, `.env.example`, runbook giá đổi trên 30% và rollback | phase 03 Risk; Q15; Fable D18 (phát hiện 6, 9) |
| Bộ verify: một dòng "Thay" ở `static-build`, không check id mới | brief đợt 3 §5; Fable D19 |
| Cổng diff đợt 3 | brief đợt 3 §4–§6; Fable D20 |
| Cổng prove cuối, so baseline đợt 2 (147 id) | brief đợt 3 §7; Fable D21 |