# Đưa site lên Cloudflare Workers (cho anh Nguyên)

Site chạy trên một Worker tên `noithatminhphuc` (khai trong `wrangler.jsonc`): trang tĩnh phục vụ từ `dist/`, Worker render `/lien-he` và `/api/*`, cộng 2 cron. Tên mục dashboard theo tài liệu Cloudflare tra ngày 02–03/12/2026; chỗ nào ghi "chưa chắc" thì kiểm lại trên màn hình thật.

**Trước khi merge:** anh duyệt `wrangler.jsonc` (tên Worker, cron `0 20 * * *` và `0 0 * * *` giờ UTC), cách deploy dưới đây. PR này nằm trên #5/#7 (`DEPLOY_ENV`, `DEPLOY_HOOK_URL`, `public/_redirects`, `public/_headers` đã có ở đó): phải rebase mỗi khi #7 có head mới, và merge sau #7.

## 0. Tắt cron Vercel trước (trước khi merge PR này và trước §1)

Mỗi lúc chỉ một nền tảng chạy cron. Lệnh deploy của Workers Builds (`npx wrangler deploy`) đặt 2 Cron Trigger theo `triggers` trong `wrangler.jsonc` ngay lần deploy đầu ở §1, và đặt lại ở mọi lần deploy sau (xoá trên Dashboard không bền). Nên tắt cron Vercel trước khi Worker có cron, chứ không đợi tới §4. Tắt trước merge còn vì cron rebuild của deployment Vercel cũ gọi Deploy Hook Vercel, build `main`; sau merge bản đó không có SSR (`/lien-he`, `/api/*`).

1. Chọn giờ: cron chạy 03:00 (rebuild) và 07:00 (freshness) giờ VN. Bắt đầu sau 07:15 và làm xong §0 tới §4 trong cùng ngày, trước 03:00 hôm sau.
2. Vercel > project > Settings > Cron Jobs > Disable Cron Jobs (chưa chắc tên nút).
   - Đúng khi: trang báo cron đã tắt (Disabled), nút đổi thành Enable Cron Jobs; 2 job `/api/rebuild-cron`, `/api/freshness-cron` có thể vẫn hiện trong danh sách nhưng không chạy.
   - Kiểm thêm sau giờ cron kế tiếp: Vercel > project > Logs lọc `/api/rebuild-cron` (hoặc `/api/freshness-cron`) không có request mới.
3. Khoảng không có cron: từ lúc tắt ở đây tới khi cron Cloudflare có hiệu lực (tới 15 phút sau lần deploy ở §1). Làm đúng giờ ở bước 1 thì khoảng này không trùng 03:00 hay 07:00, không mất lượt cron nào.
4. Từ §1 tới khi gắn domain ở §4, cron chạy trên Cloudflare nhưng site live vẫn là Vercel: rebuild-cron chỉ build lại Worker (chưa có `DEPLOY_HOOK_URL` thì log 503, cron báo lỗi, không sao), site Vercel không được rebuild nữa; freshness-cron đọc `/build-info.json` của `www` (đang là Vercel), kéo dài qua ngày có thể nhận cảnh báo Telegram site cũ. Gặp cảnh báo đó thì làm tiếp §4.

Không giữ Worker production chưa có cron (`wrangler versions upload` rồi bật cron sau): đã kiểm mã wrangler 4.59.2, `versions upload` và `versions deploy` không đặt cron, nhưng Deploy command chỉ là một dòng lệnh mà `versions deploy --yes` không tự chọn version vừa upload (phải truyền version id), còn upload lần đầu cho Worker chưa tồn tại thì chưa kiểm được khi chưa có tài khoản. Thêm bước tay dễ sai hơn là tắt cron Vercel trước.

## 1. Tạo Worker từ repo

1. Workers & Pages > Create application > chọn GitHub (uỷ quyền GitHub nếu được hỏi) > chọn repo.
2. Cấu hình:
   - Tên Worker: `noithatminhphuc` (phải trùng `name` trong `wrangler.jsonc`, khác thì build fail).
   - Build command: `pnpm build`
   - Deploy command: `npx wrangler deploy` (mặc định)
   - Root directory: `/`
3. Save and Deploy. Lần deploy này đặt luôn 2 Cron Trigger; cron Vercel phải đã tắt ở §0.
   - Kiểm: Worker > Settings > Trigger Events (chưa chắc tên mục; bản cũ là Triggers > Cron Triggers) có đúng `0 20 * * *` và `0 0 * * *`. Cron mới có thể cần tới 15 phút mới chạy. Sau giờ cron, kết quả từng lượt xem ở Past Cron Events cùng chỗ, hoặc Worker > Observability (chưa chắc tên mục).
   - Nếu đã `npx wrangler login` ở máy: `npx wrangler deployments list` thấy bản vừa deploy.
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

Code đọc `DEPLOY_HOOK_URL`; trống thì đọc `VERCEL_DEPLOY_HOOK_URL`. Chỉ nhận Deploy Hook của Cloudflare (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`, hoặc `…/pages/webhooks/deploy_hooks/<id>`) hay của Vercel (`https://api.vercel.com/v1/integrations/deploy/…`): https, cổng mặc định, không user/password, không `#`; URL khác bị từ chối (`hook-url-invalid`, 503). http chỉ nhận trên loopback, cho test. Thiếu cả hai biến: webhook POS và cron rebuild trả/ghi 503 `deploy hook not configured`.

## 4. Tên miền

1. Worker > Settings > Domains & Routes > Add > Custom Domain: `www.noithatminhphuc.com`. Phải xoá bản ghi CNAME `www` đang trỏ Vercel trước, nếu không không tạo được. Cloudflare tự tạo DNS và chứng chỉ.
2. Apex `noithatminhphuc.com`: cần bản ghi DNS proxied, ví dụ gắn apex làm Custom Domain của cùng Worker (chưa chắc là cách tối ưu).
3. Rules > Redirect Rules, tạo rule apex -> www: Wildcard pattern, Request URL `https://noithatminhphuc.com/*`, Target URL `https://www.noithatminhphuc.com/${1}`, 301, bật Preserve query string. Bật Always Use HTTPS để cả `http://` cũng chuyển.
4. Tắt Vercel ngay khi Cloudflare chạy (để không build đôi):
   - Cron: đã tắt ở §0. Kiểm lại Vercel > project > Settings > Cron Jobs vẫn Disabled. Từ bản merge này `vercel.json` không còn `crons`, nên deployment Vercel build từ main mới cũng không có cron.
   - Build: ngắt Git (Settings > Git > Disconnect) hoặc tạm dừng project (chưa chắc tên mục) để `main` không còn build lên Vercel. Bản build từ main sau merge trên Vercel không có SSR (`/lien-he`, `/api/*`), không dùng được.
   - Giữ nguyên project Vercel và các deployment cũ: đó là đường lui ở §6.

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

wrangler 4.59.2 dùng đường `/__scheduled`; `/cdn-cgi/local/scheduled` (tài liệu mới) trả 404 và `/cdn-cgi/handler/scheduled` trả 500 (`DataCloneError`) ở bản này. Cron thất bại thì `/__scheduled` trả 500.

`compatibility_date` trong `wrangler.jsonc` (2026-12-01) mới hơn workerd đi kèm wrangler 4.59.2, nên `wrangler dev` cảnh báo và chạy với 2026-01-14; `wrangler deploy --dry-run` vẫn qua, còn bản deploy thật có nhận ngày này không thì chưa kiểm trên tài khoản thật.

## 6. Đường lui

- Bản deploy Cloudflare lỗi, vẫn ở Cloudflare: Workers & Pages > Worker > Deployments, chọn version cũ (hoặc `wrangler rollback`).
- Về lại Vercel (chỉ dùng deployment CŨ, build trước khi merge PR này bằng `@astrojs/vercel`; build mới từ main không còn SSR trên Vercel):
  1. Tắt cron Cloudflare TRƯỚC (mỗi lúc chỉ một nền tảng chạy cron), và chặn mọi deploy Cloudflare đặt lại cron (mỗi `npx wrangler deploy` đặt lại `triggers` theo `wrangler.jsonc`):
     - Worker > Settings > Build: ngắt Git (Git repository > Disconnect), hoặc ở Branch control tắt build tự động của `main` (chưa chắc tên mục).
     - Worker > Settings > Builds > Deploy Hooks: xoá Deploy Hook, để webhook POS và cron không gọi build lại được (từ đây webhook POS trên Cloudflare báo lỗi hook; chấp nhận vì sắp chuyển về Vercel).
     - Worker > Settings > Trigger Events (chưa chắc tên mục): xoá hai Cron Trigger.
     - Kiểm: Trigger Events không còn cron nào; Worker > Deployments không có bản deploy mới sau lúc xoá (nếu đã `wrangler login`: `npx wrangler deployments list`). Làm ngoài giờ cron (03:00, 07:00 giờ VN) và chờ 15 phút sau khi xoá, vì đổi cron có thể cần tới 15 phút mới có hiệu lực.
     - Muốn build lại lên Cloudflare sau này mà chưa bật cron thì phải có PR bỏ `triggers` khỏi `wrangler.jsonc` trước.
  2. Vercel > project > Deployments: chọn deployment production cuối cùng trước merge, Promote to Production (chưa chắc tên nút). Deployment cũ mang cron trong `vercel.json` cũ, nhưng cron đã tắt cả project ở §0: vào Settings > Cron Jobs bấm Enable Cron Jobs (chưa chắc tên nút).
     - Đúng khi: Cron Jobs ở trạng thái bật, có 2 job `/api/rebuild-cron` (`0 20 * * *`) và `/api/freshness-cron` (`0 0 * * *`).
  3. Trỏ domain về Vercel: gỡ Custom Domain `www` (và apex nếu đã gắn) trên Worker, tạo lại bản ghi DNS `www` theo giá trị Vercel hiển thị ở project > Settings > Domains; tắt Redirect Rule apex nếu Vercel lo apex.
  4. Kiểm (sau khi DNS đổi):
     - `curl -sI https://www.noithatminhphuc.com/ | grep -i '^server'`: `Vercel`.
     - `curl -s https://www.noithatminhphuc.com/lien-he | grep -o '<form[^>]*id="contact-form"[^>]*>'`: in ra thẻ form có `action="https://formspree.io/…"`. Cùng trang, `grep -c 'Form tạm thời chưa nhận tin'` phải ra 0 (ra 1 là form đang khoá vì thiếu `FORMSPREE_ENDPOINT`).
     - `curl -s -o /dev/null -w '%{http_code}\n' https://www.noithatminhphuc.com/api/rebuild-cron`: 401 hoặc 503, không phải 404 (route SSR còn sống).
     - Sau 03:00 và 07:00 giờ VN kế tiếp: Vercel > project > Logs có request `/api/rebuild-cron`, `/api/freshness-cron`; Cloudflare không có lượt cron nào.
  5. Nếu đã ngắt Git ở §4: nối lại chỉ khi `main` đã quay về `@astrojs/vercel`; nếu không, mọi build mới trên Vercel lại mất SSR.
