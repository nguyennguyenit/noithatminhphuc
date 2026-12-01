# Researcher 02: Vercel, SEO schema, Zalo, Lighthouse, Telegram, Astro

Ngày tra cứu: 2026-12-01. Chỉ đọc tài liệu công khai, không gọi API có key, không ghi lên dịch vụ nào. Mỗi ý có URL nguồn. Phần suy luận được gắn `[SUY LUẬN]`. Phần không tìm được nguồn chính thức được ghi "chưa xác minh".

## Kết luận chính (đọc trước)

1. **Gói Hobby không được dùng cho mục đích thương mại.** Điều khoản ghi "You shall only use the Services under a Hobby plan for your personal or non-commercial use" (https://vercel.com/legal/terms, mục 4). Site bán hàng của Nội Thất Minh Phúc nên chạy trên gói **Pro**: phí nền $20/tháng, trong đó có sẵn $20 credit dùng chung (https://vercel.com/docs/plans/pro-plan).
2. **Phiên bản đang lệch.** Astro mới nhất là 7.4.13; adapter `@astrojs/vercel` dòng 9.x (bản cuối 9.0.5, ra ngày 2026-03-10) là dòng cuối còn hỗ trợ Astro 5 (peer `astro ^5.0.0`). Dòng 10.x yêu cầu Astro 6, dòng 11.x yêu cầu Astro 7 (https://registry.npmjs.org/@astrojs/vercel). Vì vậy Astro 5 + adapter 9 sẽ không còn nhận bản vá mới. `[SUY LUẬN]`
3. **Rebuild:** dùng Deploy Hook làm cơ chế kích hoạt duy nhất. Hook được gọi từ (a) endpoint nhận webhook của POS, có xác thực, và (b) Vercel Cron trên Pro. Hook bị giới hạn 60 lần/giờ/project.
4. **Outbox lead:** xếp hạng lựa chọn là Upstash Redis (qua Marketplace) > QStash (dùng thêm khi cần retry kiểu đẩy) > Neon > Vercel Blob. Vercel KV đã ngừng cung cấp.
5. **Schema:** trang sản phẩm dùng Product với một `Offer` đơn, giá > 0, đơn vị VND. Sản phẩm có nhiều biến thể thì dùng ProductGroup/hasVariant, **không** dùng AggregateOffer. Chính sách giao hàng và đổi trả nên khai báo ở cấp Organization.
6. **Zalo:** không tìm thấy tài liệu chính thức nào cho tham số điền sẵn tin nhắn trong `zalo.me/<sđt>`. Cách an toàn là copy nội dung vào clipboard khi khách bấm nút, rồi mở `zalo.me`.
7. **Telegram:** `sendMessage` không có idempotency key, nên phải tự khử trùng lặp bằng Redis.

---

## 1. Deploy Hooks, Cron, Hobby vs Pro, GitHub Actions

### Deploy Hooks (https://vercel.com/docs/deploy-hooks)
- **Tạo:** Project → Settings → Git → mục "Deploy Hooks". Đặt tên và chọn branch. Project bắt buộc phải nối với Git repo.
- **Gọi:** gửi `GET` hoặc `POST` tới URL dạng `https://api.vercel.com/v1/integrations/deploy/prj_xxx/yyy`. Không cần header auth hay payload. Phản hồi có dạng `{"job":{"id","state":"PENDING","createdAt"}}`.
- **Bảo mật:** URL chính là bí mật, ai có URL cũng deploy được. Lưu URL như token (dùng env/secret). Nếu bị lộ thì revoke và tạo hook mới. Không có cơ chế bảo mật nào khác.
- **Giới hạn:** tối đa 5 hook/project trên Hobby và Pro. Tối đa 60 lần gọi mỗi giờ cho mỗi project, tính chung mọi hook (https://vercel.com/docs/limits, rate limit `api-deploy-hook-trigger`).
- **Tự gộp:** nếu gọi nhiều lần cho cùng một phiên bản code, các deployment cũ của cùng hook sẽ bị huỷ. Nhờ vậy có thể debounce nhẹ ở phía mình.
- **Cache:** build cache được dùng mặc định. Thêm `?buildCache=false` để tắt.
- **Lưu ý:** hook sẽ không chạy nếu `vercel.json` có `github.enabled = false`.

### Vercel Cron Jobs
- Bảng giới hạn (https://vercel.com/docs/cron-jobs/usage-and-pricing):

| Gói | Số cron/project | Chu kỳ ngắn nhất | Độ chính xác |
|---|---|---|---|
| Hobby | 100 | 1 lần/ngày (biểu thức chạy dày hơn sẽ làm deploy lỗi) | ±59 phút trong giờ đã hẹn |
| Pro | 100 | 1 phút | trong đúng phút đã hẹn |

- **CRON_SECRET** (https://vercel.com/docs/cron-jobs/manage-cron-jobs):
  - Tạo env `CRON_SECRET`, dài ≥16 ký tự, chỉ dùng chữ và số. Vercel tự gửi header `Authorization: Bearer <CRON_SECRET>`, handler so khớp và trả 401 nếu sai.
  - Mỗi deployment chụp lại giá trị secret lúc build. Muốn đổi secret thì phải redeploy.
- **Tính chất giao nhận** (cùng trang trên):
  - Không tự retry khi lỗi.
  - Giao nhận là best-effort: có thể **lỡ lượt** hoặc **chạy trùng**, nên handler phải idempotent và hoạt động theo kiểu đối soát (reconcile).
  - Cron chỉ chạy trên deployment production, không theo redirect, method là GET, múi giờ UTC.
- **Cron Jobs đang ở trạng thái "legacy"** và sẽ được chuyển sang **Schedules** (Beta). Trên Hobby, Schedules cho chạy tối đa mỗi 15 phút với jitter 15 phút, nhưng giới hạn 5.000 lượt chạy mỗi chu kỳ (https://vercel.com/docs/schedules, https://vercel.com/docs/schedules/limits). Vì là beta và giới hạn có thể đổi, chưa nên dựa vào. `[SUY LUẬN]`

### Hobby và mục đích thương mại
- Điều khoản ghi rõ Hobby chỉ dành cho "personal or non-commercial use" (https://vercel.com/legal/terms).
- Trang Fair Use chỉ mô tả hạn mức sử dụng. Hạn mức Hobby: 1M lượt gọi function, 100 GB Fast Data Transfer, 4 giờ Active CPU (https://vercel.com/docs/limits/fair-use-guidelines).
- Hobby **không nối được với repo của Git organization** (https://vercel.com/docs/limits).
- **Khuyến nghị:** dùng Pro.

### GitHub Actions `schedule` làm phương án thay thế
- Nguồn: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule
- Chu kỳ ngắn nhất là 5 phút, có hỗ trợ khoá `timezone:` (IANA). Workflow chỉ chạy trên default branch.
- Lịch có thể bị trễ khi tải cao, đặc biệt vào đầu giờ, và có thể bị **bỏ lượt**. Nên hẹn vào phút lẻ, ví dụ `17 * * * *`.
- Với repo **public**, schedule tự tắt sau 60 ngày repo không có hoạt động.
- Chi phí: runner chuẩn miễn phí cho repo public. Repo private trên GitHub Free có $12/tháng compute đi kèm (https://docs.github.com/en/billing/concepts/product-billing/github-actions).
- Cách dùng: một step `curl -X POST "$DEPLOY_HOOK_URL"`, với URL lưu trong Actions secret.

### Đề xuất rebuild (xếp hạng)
1. **Webhook từ POS → `/api/rebuild`** (xác thực bằng secret) → POST deploy hook. Kết hợp thêm **Vercel Cron trên Pro** (ví dụ mỗi giờ hoặc mỗi ngày) gọi cùng hook để bắt kịp nếu webhook bị lỡ. Như vậy chỉ có một nơi giữ URL hook và tận dụng được cơ chế tự huỷ build trùng.
2. GitHub Actions schedule gọi hook. Dùng khi không muốn phụ thuộc cron của Vercel. Nhược điểm: có độ trễ và có thể bỏ lượt.
3. Cron trên Hobby: không phù hợp, vì Hobby vừa không được dùng thương mại vừa chỉ chạy 1 lần/ngày.
- Việc Pancake POS có webhook khi sản phẩm hoặc tồn kho đổi hay không thuộc phạm vi researcher-01. Ở báo cáo này: chưa xác minh.

## 2. Vercel Functions với Astro 5 + `@astrojs/vercel` 9

- **Output static + endpoint động:**
  - Trong Astro 5, mặc định mọi trang đều prerender. Thêm adapter, rồi đặt `export const prerender = false` trong `src/pages/api/lead.ts` để endpoint đó chạy theo yêu cầu, phần còn lại vẫn là site tĩnh (https://v5.docs.astro.build/en/guides/on-demand-rendering/).
  - Endpoint dùng `export const POST: APIRoute = async ({ request }) => ...` và đọc `request.json()` (https://v5.docs.astro.build/en/guides/endpoints/).
  - Cấu hình: `import vercel from '@astrojs/vercel'; adapter: vercel({ maxDuration })` (https://docs.astro.build/en/guides/integrations-guide/vercel/).
- **`waitUntil`:**
  - Dùng `import { waitUntil } from '@vercel/functions'` (bản hiện tại 3.12.0). Hàm này kéo dài vòng đời request cho promise được truyền vào. Promise chịu **cùng timeout với function** và bị huỷ nếu function timeout (https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#waituntil).
  - Mã nguồn `@vercel/functions` đọc context qua `globalThis[Symbol.for('@vercel/request-context')]`. Khi chạy ngoài Vercel (ví dụ `astro dev`), lời gọi lặng lẽ không làm gì (no-op). Entrypoint serverless của adapter 9.0.5 không tự đưa `waitUntil` vào `locals`, nên phải import trực tiếp (đã đọc mã trong tarball npm `@astrojs/vercel@9.0.5` và `@vercel/functions@3.12.0`).
  - Hệ quả: `waitUntil` không đảm bảo giao nhận. Phải ghi outbox **trước** khi trả response. `[SUY LUẬN]`
- **maxDuration** (fluid compute, https://vercel.com/docs/functions/limitations#max-duration):
  - Hobby: mặc định 300s, cũng là mức tối đa.
  - Pro: mặc định 300s, tối đa 800s (lên 1800s ở beta).
  - Adapter 9.0.5 cảnh báo nếu đặt trên 900s.
- **Region:**
  - Mặc định là `iad1` (Washington D.C.). Đổi trong Project Settings hoặc bằng `vercel.json` `"regions": ["sin1"]`. Hobby chỉ được 1 region, Pro được nhiều region (https://vercel.com/docs/functions/configuring-functions/region, https://vercel.com/docs/regions).
  - `sin1` (Singapore) là region gần Việt Nam nhất. Vị trí máy chủ của Pancake POS: chưa xác minh.
- **Runtime:** adapter 9.0.3 trở lên mặc định Node 24 (`nodejs24.x`) (CHANGELOG adapter, mã `dist/index.js`).
- **Body:** request tối đa 4.5 MB (https://vercel.com/docs/functions/limitations).

## 3. Kho lưu bền cho outbox lead

- **Vercel KV đã ngừng.** Các store cũ được chuyển sang Upstash Redis từ tháng 12/2024. Project mới dùng Redis từ Marketplace (https://vercel.com/docs/redis). Vercel Postgres cũng đã chuyển sang Neon (https://vercel.com/docs/postgres).

| Tiêu chí | Upstash Redis | Upstash QStash | Neon Postgres | Vercel Blob |
|---|---|---|---|---|
| Vai trò hợp | Outbox + khoá dedup + lock | Retry kiểu đẩy, có delay | Lưu lead lâu dài, truy vấn SQL | File, không phải hàng đợi |
| Free tier | 250 MB, 500K lệnh/tháng, 1 DB | 1.000 message/ngày, retry tính phí, DLQ 3 ngày | 100 CU-giờ/project, 1 GB/project | Hobby: 1 GB, 2.000 thao tác "advanced" (list/put) |
| Độ bền | Luôn persistence (bộ nhớ + block storage) | Hàng đợi có DLQ | Postgres | Object storage |
| Độ phức tạp | Thấp (REST, `@upstash/redis`) | Thấp–vừa (cần verify chữ ký) | Vừa (schema, driver) | Không hợp để quét pending |

- **Upstash Redis:**
  - Persistence luôn bật; mọi lệnh ghi đều lưu xuống block storage (https://upstash.com/docs/redis/features/durability).
  - Free: 250 MB, 500K lệnh/tháng (https://upstash.com/pricing/redis). Pay-as-you-go $0.20/100K lệnh.
  - **Env:** tích hợp Marketplace của Vercel tạo `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `KV_URL` (https://vercel.com/marketplace/upstash). Hàm `Redis.fromEnv()` của `@upstash/redis@1.41.1` đọc `UPSTASH_REDIS_REST_URL/TOKEN` trước, nếu không có thì đọc `KV_REST_API_URL/TOKEN` (đã kiểm trong mã nguồn npm). Vì vậy dùng cặp env nào cũng được.
- **QStash** (https://upstash.com/pricing/qstash):
  - Mặc định retry 3 lần, chỉnh được bằng `Upstash-Retries`. Backoff là `min(86400, e^(2.5n))` giây (https://upstash.com/docs/qstash/features/retry).
  - Khử trùng lặp bằng `Upstash-Deduplication-Id`, cửa sổ dedup 10 phút. Message trùng được trả 202 (https://upstash.com/docs/qstash/features/deduplication).
  - Delay bằng `Upstash-Delay`, tối đa 7 ngày ở Free (https://upstash.com/docs/qstash/features/delay).
  - Free: 1.000 message/ngày, 10 schedule, thời gian chờ phản hồi HTTP 15 phút. Mỗi lần retry tính là 1 message.
- **Neon Free:** 100 project, 100 CU-giờ/project, 1 GB/project, tự scale-to-zero sau 5 phút (https://neon.com/docs/introduction/plans). Quá mức cần cho một outbox.
- **Blob:** thao tác list/put tính là "Advanced Operation", Hobby có 2.000/tháng (https://vercel.com/docs/vercel-blob/usage-and-pricing). Không hợp để làm hàng đợi.
- **Khuyến nghị (KISS):**
  1. `/api/lead` sinh `leadId`, ghi vào Redis (hash + đưa vào set `pending`), rồi trả 200.
  2. Gọi `waitUntil(deliver(leadId))` để gửi Telegram và POS. Mỗi kênh được đánh dấu đã xong bằng `SET lead:{id}:tg NX` và `lead:{id}:pos`.
  3. Một cron trên Pro (ví dụ mỗi 5–10 phút, có lock Redis) quét `pending` để gửi lại.
  4. Chỉ thêm QStash nếu muốn retry kiểu đẩy mà không phụ thuộc cron.
- **Rủi ro áp dụng:**
  - Free tier của Upstash không có SLA. SLA chỉ có khi mua Prod Pack +$200/tháng.
  - Chính sách free tier từng thay đổi: chuyển từ giới hạn theo ngày sang theo tháng (https://upstash.com/docs/redis/troubleshooting/max_daily_request_limit).

## 4. Google Search Central: Product, Breadcrumb, LocalBusiness

- **Snippet hay merchant listing** (https://developers.google.com/search/docs/appearance/structured-data/product):
  - Product snippet dành cho trang mà khách **không mua trực tiếp** được.
  - Merchant listing dành cho trang mà **khách mua được từ bạn**. Chỉ trang có thể mua mới đủ điều kiện cho merchant listing (https://developers.google.com/search/docs/appearance/structured-data/merchant-listing).
  - Site chốt đơn qua form hoặc Zalo, không có giỏ hàng, nên có đủ điều kiện merchant listing hay không thì chưa xác minh. Markup đủ trường bắt buộc của merchant listing thì cũng đủ cho snippet, nên cứ làm theo chuẩn merchant listing. `[SUY LUẬN]`
- **Product snippet** (https://developers.google.com/search/docs/appearance/structured-data/product-snippet):
  - Bắt buộc `name`, cộng thêm **một** trong ba trường `review`, `aggregateRating`, `offers`.
  - Nếu chỉ có `offers`, Rich Results Test có thể báo warning.
  - `offers` chấp nhận `Offer` hoặc `AggregateOffer`.
  - **AggregateOffer hợp lệ cho snippet:** bắt buộc `lowPrice` và `priceCurrency`; khuyến nghị `highPrice` và `offerCount`.
  - Google ghi rõ "Don't use AggregateOffer to describe a set of product variants". Muốn được hiển thị giảm giá (price drop) thì phải dùng `Offer`.
- **Merchant listing:**
  - Bắt buộc `name`, `image`, và `offers` là **Offer đơn**: "merchant listings require an Offer".
  - Trong Offer, bắt buộc `price > 0` và `priceCurrency` (ví dụ `VND`).
  - Khuyến nghị `availability`, `itemCondition`, `priceValidUntil` (nếu ngày đã qua, listing có thể không hiển thị), `shippingDetails`, `hasMerchantReturnPolicy`.
  - Google khuyến nghị đặt chính sách đổi trả và giao hàng ở **cấp Organization** (https://developers.google.com/search/docs/appearance/structured-data/return-policy, https://developers.google.com/search/docs/appearance/structured-data/shipping-policy). Offer có thể tham chiếu bằng `@id`.
- **Thiếu `shippingDetails` hoặc `hasMerchantReturnPolicy`:** hai trường này chỉ là *khuyến nghị*. Tài liệu chỉ nói "fix any critical errors. Consider also fixing any non-critical issues". Câu chữ chính xác của cảnh báo trong Search Console: chưa xác minh.
- **Biến thể từ POS:** dùng ProductGroup + `hasVariant`, mỗi biến thể có Offer riêng (https://developers.google.com/search/docs/appearance/structured-data/product-variants). Nên đặt markup trên trang **từng sản phẩm**, không đặt trên trang danh mục.
- **BreadcrumbList** (https://developers.google.com/search/docs/appearance/structured-data/breadcrumb):
  - Cần ít nhất 2 `ListItem`. Mỗi item bắt buộc có `position`, `name`, `item` (URL). Riêng item cuối có thể bỏ `item`.
  - Nguồn chưa trích nguyên văn cho `name`/`position`. Hai trường này có trong ví dụ JSON và là trường bắt buộc theo tài liệu.
- **LocalBusiness** (https://developers.google.com/search/docs/appearance/structured-data/local-business):
  - Bắt buộc `name` và `address` (`PostalAddress`).
  - Khuyến nghị `geo` (tối thiểu 5 chữ số thập phân), `openingHoursSpecification`, `priceRange` (dưới 100 ký tự), `telephone`, `url`.
  - Dùng subtype cụ thể nhất có thể; schema.org có `FurnitureStore` (https://schema.org/FurnitureStore).
- **Công cụ validate trong CI:**

| Công cụ | Trạng thái | Ghi chú |
|---|---|---|
| `@adobe/structured-data-validator` 1.7.1 | **Đang bảo trì** (phát hành 2026-11-12, push 2026-11-30) | Kiểm theo schema.org và luật Google Rich Results. Có handler cho Product, Offer, AggregateOffer, ProductMerchant, BreadcrumbList, MerchantReturnPolicy, OfferShippingDetails, Organization. **Không có handler riêng cho LocalBusiness**. Cần `@marbec/web-auto-extractor` và file JSON-LD schema.org; để chạy offline thì vendor file `schemaorg-all-https.jsonld` vào repo (https://github.com/adobe/structured-data-validator) |
| `schema-dts` 2.1.0 | Đang bảo trì (Google, 2026-10) | Chỉ là kiểu TypeScript, kiểm lúc biên dịch, không kiểm luật của Google (https://github.com/google/schema-dts) |
| `structured-data-testing-tool` 4.5.0 | **Bỏ ngỏ** (phát hành lần cuối 2020, repo đã chuyển sang iaincollins, push lần cuối 2023) | Không nên dùng |
| `schemarama` 0.0.4 | **Repo đã archived** (2024) | Không nên dùng |
| Rich Results Test / validator.schema.org | Chỉ có bản web | CLI hoặc API chính thức: chưa xác minh |

- **Đề xuất:** `schema-dts` để có kiểu khi sinh JSON-LD, cộng với `@adobe/structured-data-validator` quét HTML trong `dist/` khi chạy CI. Coi `ERROR` là fail, `WARNING` thì log.

## 5. Zalo: điền sẵn tin nhắn

- **Không tìm thấy tài liệu chính thức** nào về tham số điền sẵn nội dung cho `https://zalo.me/<sđt>`. Bản thân định dạng `zalo.me/<sđt>` cũng chưa xác minh bằng tài liệu chính thức; đây là hành vi phổ biến.
  - Đã thử: developers.zalo.me (render bằng Chrome headless), sitemap của developers.zalo.me, help.zalo.me.
- Tài liệu chính thức chỉ có **Widget Chat cho Official Account** (https://developers.zalo.me/docs/social/zalo-chat-widget):
  - Tham số `data-oaid` (bắt buộc), `data-welcome-message`, `data-autopopup`, `data-width`, `data-height`.
  - `data-welcome-message` là lời chào **do OA gửi** (mỗi khách một lần mỗi ngày), **không phải** điền sẵn tin nhắn của khách.
  - Widget yêu cầu có OA.
- **Cách an toàn:**
  1. Trong handler click (cần transient user activation), gọi `await navigator.clipboard.writeText(text)` rồi mở `https://zalo.me/<sđt>`.
  2. Nếu bị lỗi `NotAllowedError` hoặc không có `navigator.clipboard`, hiển thị ô text cho khách tự copy.
  - Clipboard API chỉ chạy trong secure context (HTTPS). Firefox và Safari bắt buộc transient activation khi ghi (https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText, https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API#security_considerations).
  - Gọi `writeText` **trước** khi điều hướng hoặc `window.open`, trong cùng handler. `[SUY LUẬN]`
  - Hành vi trong trình duyệt in-app (Zalo, Facebook): chưa xác minh.

## 6. Lighthouse CLI (chỉ đo SEO)

- **Phiên bản hiện hành:** `lighthouse` 13.6.0 (2026-10-27), yêu cầu Node ≥ 22.19 (https://registry.npmjs.org/lighthouse, https://github.com/GoogleChrome/lighthouse#using-the-node-cli).
- **Lệnh:**
  ```bash
  CHROME_PATH=/path/to/chromium npx lighthouse@13 https://site/ \
    --only-categories=seo --output=json --output-path=./lh-seo.json \
    --quiet --chrome-flags="--headless --no-sandbox"
  jq '.categories.seo.score' lh-seo.json   # 0..1, nhân 100 ra điểm
  ```
- Biến `CHROME_PATH` dùng để chọn binary Chromium (yêu cầu Chromium 66+). Nếu không đặt, Lighthouse tự dò Chrome hoặc Canary (README và https://github.com/GoogleChrome/chrome-launcher).
- `categories.<id>.score` là trung bình có trọng số của các audit, giá trị 0–1 (https://github.com/GoogleChrome/lighthouse/blob/main/docs/understanding-results.md).
- Máy local có `Google Chrome.app` và cache Playwright `chromium-1217`. Có thể trỏ `CHROME_PATH` vào một trong hai (quan sát bằng `ls`).

## 7. Telegram Bot API `sendMessage`

- **Văn bản:** `text` dài 1–4096 ký tự *sau khi parse entities* (https://core.telegram.org/bots/api#sendmessage). Phiên bản API hiện tại là 10.5 (2026-11-22).
- **Giới hạn gửi:** khoảng 1 tin/giây trong mỗi chat (có thể vượt ngắn rồi sẽ nhận 429). Trong group tối đa 20 tin/phút. Broadcast khoảng 30 tin/giây (https://core.telegram.org/bots/faq#my-bot-is-hitting-limits-how-do-i-avoid-this). Lỗi flood trả về `parameters.retry_after` (số giây phải chờ) (https://core.telegram.org/bots/api#responseparameters).
- **Không có idempotency:** danh sách tham số của `sendMessage` không có khoá idempotency, và trang API không nhắc đến "idempotent". Retry có thể gửi trùng, nên phải tự dedup (ví dụ `SET lead:{id}:tg NX` trước khi gửi, ghi `message_id` sau khi thành công) và chấp nhận cơ chế at-least-once. `[SUY LUẬN]`
- **parse_mode an toàn:**
  - Cách an toàn nhất là **không dùng parse_mode** (gửi văn bản thuần).
  - Nếu cần định dạng thì dùng `HTML`. Phải escape `&`, `<`, `>` trong mọi dữ liệu do khách nhập. API chỉ hỗ trợ các named entity `&lt; &gt; &amp; &quot;` và một danh sách thẻ cố định (https://core.telegram.org/bots/api#html-style).
  - Tránh MarkdownV2 vì rất nhiều ký tự phải escape. `[SUY LUẬN]`
- **Gửi request:** endpoint `https://api.telegram.org/bot<token>/sendMessage`, hỗ trợ GET hoặc POST, body JSON. Phản hồi có `ok`, `description`, `error_code`.

## 8. Astro 5: content collections (glob) và sitemap

- **Content collections** (https://v5.docs.astro.build/en/guides/content-collections/):
  - Cấu hình ở `src/content.config.ts`:
    ```ts
    import { defineCollection } from 'astro:content';
    import { glob } from 'astro/loaders';
    import { z } from 'astro/zod';
    const blog = defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/data/blog' }), schema: z.object({...}) });
    export const collections = { blog };
    ```
  - Trang chi tiết: trong `getStaticPaths()` gọi `getCollection('blog')`, ánh xạ thành `{ params: { id: post.id }, props: { post } }`, rồi `const { Content } = await render(post)`. `id` được tự sinh dạng thân thiện URL từ tên file.
  - Loader cũng hỗ trợ dữ liệu từ xa, nên có thể viết custom loader cho catalog POS.
- **@astrojs/sitemap** (https://v5.docs.astro.build/en/guides/integrations-guide/sitemap/):
  - Bắt buộc khai báo `site: 'https://noithatminhphuc.com'`. Kết quả build sinh `sitemap-index.xml` và `sitemap-0.xml`.
  - **Có bao gồm** các route động sinh từ `getStaticPaths()`. **Không** tạo được mục cho route render theo yêu cầu (SSR). Endpoint `/api/lead` có `prerender = false` nên tự động bị loại.
  - Dùng `filter` để loại trang (ví dụ trang cảm ơn). Thêm `<link rel="sitemap" href="/sitemap-index.xml">` và dòng `Sitemap:` trong robots.txt.
- **Phiên bản:**
  - `@astrojs/sitemap` 3.7.1 trở lên (từ 2026-03-10) có changelog "Update to Astro 6 beta" và chuyển sang zod 4 / sitemap 9.
  - **3.7.0** (2026-01-16) là bản cuối trước Astro 6. Với Astro 5 nên ghim `@astrojs/sitemap@3.7.0` (https://github.com/withastro/astro/blob/main/packages/integrations/sitemap/CHANGELOG.md). `[SUY LUẬN]` dựa trên ngày phát hành và dependencies; chưa chạy thử.

---

## Giới hạn của nghiên cứu
- Không có quyền truy cập dashboard Vercel, Upstash hay Pancake. Mọi giới hạn lấy từ tài liệu và có thể thay đổi; riêng Schedules và các gói Upstash ghi rõ là có thể đổi.
- Nguồn Zalo rất mỏng: không tìm được tài liệu chính thức về link chat cá nhân.
- Chưa build thử Astro 5 + adapter 9.0.5 + sitemap 3.7.0. Tương thích mới chỉ suy ra từ peerDependencies và changelog.
- Chưa kiểm chứng `@adobe/structured-data-validator` trên HTML thật của dự án.

## Câu hỏi còn mở
1. Chủ shop có đồng ý dùng gói Vercel Pro ($20/tháng) không? Hobby vi phạm điều khoản nếu dùng thương mại.
2. Pancake POS có webhook khi sản phẩm, giá hoặc tồn kho thay đổi không, và xác thực bằng cách nào? (Thuộc phạm vi researcher-01.)
3. Có nâng lên Astro 7 + `@astrojs/vercel` 11 ngay từ đầu không? Astro 5 không còn được vá.
4. Shop có Zalo OA không? Nếu có thì có thể dùng Widget Chat chính thức.
5. Sản phẩm trên POS có biến thể với giá khác nhau không? Câu trả lời quyết định dùng ProductGroup hay Offer đơn.

Status: DONE_WITH_CONCERNS
Summary: Đã trả lời cả 8 câu, có URL nguồn chính thức. Có ba điểm cần lưu ý: Hobby cấm dùng thương mại (phải dùng Pro), Astro 5 và adapter 9 đã hết dòng phát hành, và không có tài liệu chính thức nào cho tham số điền sẵn tin nhắn của zalo.me.
