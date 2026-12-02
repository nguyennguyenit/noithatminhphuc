# Đưa site lên Cloudflare Workers (cho anh Nguyên)

Site chạy trên một Worker tên `noithatminhphuc` (khai trong `wrangler.jsonc`): trang tĩnh phục vụ từ `dist/`, Worker render `/lien-he` và `/api/*`, cộng 2 cron. Tên mục dashboard theo tài liệu Cloudflare tra ngày 02–03/12/2026; chỗ nào ghi "chưa chắc" thì kiểm lại trên màn hình thật.

**Trước khi merge:** anh duyệt `wrangler.jsonc` (tên Worker, cron `0 20 * * *` và `0 0 * * *` giờ UTC), cách deploy dưới đây. PR này nằm trên #5/#7 (`DEPLOY_ENV`, `DEPLOY_HOOK_URL`, `public/_redirects`, `public/_headers` đã có ở đó): phải rebase mỗi khi #7 có head mới, và merge sau #7.

## 1. Tạo Worker từ repo

1. Workers & Pages > Create application > chọn GitHub (uỷ quyền GitHub nếu được hỏi) > chọn repo.
2. Cấu hình:
   - Tên Worker: `noithatminhphuc` (phải trùng `name` trong `wrangler.jsonc`, khác thì build fail).
   - Build command: `pnpm build`
   - Deploy command: `npx wrangler deploy` (mặc định)
   - Root directory: `/`
3. Save and Deploy.
4. Nhánh production: Settings > Build > Branch control, chọn `main`. Nhánh khác thành Preview (Preview không chạy cron).

## 2. Biến môi trường

Build và runtime là hai chỗ khác nhau; biến cần ở cả hai thì khai cả hai. Một tên không được vừa là biến thường vừa là secret.

- Build: Settings > Build > Build variables and secrets.
- Runtime: Settings > Variables and Secrets.

Biến thường (plain) khai trên Dashboard được giữ qua mỗi lần deploy nhờ `"keep_vars": true` trong `wrangler.jsonc`; không có dòng này thì mỗi lần Workers Builds chạy `npx wrangler deploy` sẽ xoá chúng. Secret vốn luôn được giữ. `wrangler.jsonc` không khai `vars`, nên Dashboard là nguồn duy nhất của biến runtime.

Chỉ ghi tên, giá trị lấy từ chỗ anh đang giữ (Vercel, POS, Telegram). Bảng đầy đủ: README, mục "Cloudflare".

| Tên | Build | Runtime | Ghi chú |
| :-- | :-- | :-- | :-- |
| `PANCAKE_POS_SHOP_API_KEY` | secret, production | secret (cho `/api/lead` sau này) | |
| `PANCAKE_POS_SHOP_ID` | có | | |
| `DEPLOY_ENV` | `production`, chỉ production | | công tắc build production (`src/lib/deploy-env.ts`) |
| `CATALOG_SOURCE` | tuỳ chọn | | chỉ khi cần ép snapshot |
| `PUBLIC_GA4_ID` | tuỳ chọn | | |
| `FORMSPREE_ENDPOINT` | có | có (biến thường) | khai CẢ HAI, cùng giá trị: biến build cho footer newsletter trên các trang tĩnh; biến runtime cho `/lien-he` (Worker đọc lúc chạy, thiếu thì dùng giá trị lúc build) |
| `POS_WEBHOOK_SECRET` | | secret | ≥ 32 ký tự |
| `DEPLOY_HOOK_URL` | | secret | lấy ở bước 3 |
| `CRON_SECRET` | | secret, tuỳ chọn | cron của Worker không dùng; chỉ cần khi muốn gọi tay `GET /api/rebuild-cron`, `/api/freshness-cron` (không khai thì 2 route đó trả 503) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | | secret | |

Biến `LEAD_*` thuộc PR form lead, không khai ở đây.

## 3. Deploy Hook (`DEPLOY_HOOK_URL`)

Worker > Settings > Builds > Deploy Hooks: nhập tên, chọn nhánh `main`, Create, copy URL (dạng `https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<ID>`). URL là credential: dán vào secret runtime `DEPLOY_HOOK_URL`, không gửi qua chat. Cần Worker đã nối Git.

Code đọc `DEPLOY_HOOK_URL` (URL https bất kỳ, không user/password, không `#`); trống thì đọc `VERCEL_DEPLOY_HOOK_URL`. Thiếu cả hai: webhook POS và cron rebuild trả/ghi 503 `deploy hook not configured`.

## 4. Tên miền

1. Worker > Settings > Domains & Routes > Add > Custom Domain: `www.noithatminhphuc.com`. Phải xoá bản ghi CNAME `www` đang trỏ Vercel trước, nếu không không tạo được. Cloudflare tự tạo DNS và chứng chỉ.
2. Apex `noithatminhphuc.com`: cần bản ghi DNS proxied, ví dụ gắn apex làm Custom Domain của cùng Worker (chưa chắc là cách tối ưu).
3. Rules > Redirect Rules, tạo rule apex -> www: Wildcard pattern, Request URL `https://noithatminhphuc.com/*`, Target URL `https://www.noithatminhphuc.com/${1}`, 301, bật Preserve query string. Bật Always Use HTTPS để cả `http://` cũng chuyển.

## 5. Kiểm tra sau khi lên

```bash
S=https://www.noithatminhphuc.com
curl -sI $S/ | head -20                        # 200; header CSP, X-Frame-Options (từ public/_headers)
curl -sI $S/lien-he | grep -i -E 'content-security|x-frame'   # header do Worker gắn
curl -s $S/build-info.json | head -c 300        # catalogSource "live", builtAt mới
curl -sI $S/san-pham/ghe | grep -i -E '^HTTP|location'        # 301 -> /san-pham/ghe-cafe/ (public/_redirects)
curl -sI $S/san-pham/ban-ghe-ngoai-troi/abc | grep -i -E '^HTTP|location'  # 301 -> /san-pham/ban-ghe-ngoai-troi/
curl -sI https://noithatminhphuc.com/ | grep -i -E '^HTTP|location'  # 301 -> www
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'content-type: application/json' -d '{}' $S/api/pos-webhook   # 401 (không secret)
```

- POST không có `content-type` trả 403 (Astro chặn form khác origin), không phải lỗi.
- Log cron: Worker > Observability/Logs (chưa chắc tên mục) sau 03:00 và 07:00 giờ VN, tìm dòng `[scheduled] 0 20 * * * rebuild-cron: 200 rebuild requested` và `[scheduled] 0 0 * * * freshness-cron: 200 fresh`. Cron chạy thẳng trong Worker, không cần `CRON_SECRET`. Thêm/sửa cron mất tới 15 phút mới có hiệu lực.

Thử cron ở máy (không cần đăng nhập, không deploy):

```bash
pnpm build && npx wrangler dev --test-scheduled --port 8797
curl "http://127.0.0.1:8797/__scheduled?cron=0+20+*+*+*"
```

wrangler 4.59.2 dùng đường `/__scheduled`; tài liệu mới ghi `/cdn-cgi/local/scheduled`, bản này trả 404.

## 6. Đường lui

- Bản deploy lỗi: Workers & Pages > Worker > Deployments, chọn version cũ (hoặc `wrangler rollback`).
- Về lại Vercel: project Vercel và `vercel.json` vẫn giữ. Gỡ Custom Domain trên Worker, tạo lại CNAME `www` trỏ Vercel (giá trị anh có ở Vercel), tắt Redirect Rule apex nếu Vercel lo apex. Chưa kiểm cụ thể.
