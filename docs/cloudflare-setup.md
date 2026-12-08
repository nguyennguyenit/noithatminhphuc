# Đưa site lên Cloudflare Workers (cho anh Nguyên)

Site chạy trên một Worker tên `noithatminhphuc` (khai trong `wrangler.jsonc`): trang tĩnh phục vụ từ `dist/`, Worker render `/lien-he` và `/api/*`, cộng 2 cron. Tên mục dashboard theo tài liệu Cloudflare/Vercel tra ngày 02–03/12/2026; chỗ nào ghi "chưa chắc" thì kiểm lại trên màn hình thật.

**Trước khi merge:** anh duyệt `wrangler.jsonc` (tên Worker, cron `0 20 * * *` và `0 0 * * *` giờ UTC) và runbook này. PR này nằm trên #5/#7 (`DEPLOY_ENV`, `DEPLOY_HOOK_URL`, `public/_redirects`, `public/_headers`, `/api/rebuild-cron`, `/build-info.json` có từ đó): phải rebase mỗi khi #7 có head mới, và merge sau #7.

## Cách đọc

- Làm tuần tự từng bước. Mỗi bước có **Đạt khi**: chưa thấy đúng như vậy thì dừng, không sang bước sau.
- Mỗi lúc chỉ một nền tảng có cron (bảng ở cuối file). Lệnh deploy của Workers Builds (`npx wrangler deploy`) đặt 2 Cron Trigger theo `triggers.crons` trong `wrangler.jsonc` ở mọi lần deploy: đã kiểm mã wrangler 4.59.2, `deploy` luôn `PUT .../schedules` ghi đè toàn bộ lịch. Xoá cron trên Dashboard nên chỉ bền khi không còn build Cloudflare nào chạy.
- Không giữ Worker production chưa có cron (`wrangler versions upload` rồi bật cron sau): `versions upload` và `versions deploy` không đặt cron, nhưng Deploy command chỉ là một dòng lệnh mà `versions deploy --yes` không tự chọn version vừa upload (phải truyền version id), còn upload lần đầu cho Worker chưa tồn tại thì chưa kiểm được khi chưa có tài khoản. Thêm bước tay dễ sai hơn là tắt cron Vercel trước.
- Giờ cron: 03:00 (rebuild) và 07:00 (freshness) giờ VN. Chiều đi bắt đầu sau 07:15 và làm A1 tới A10 trong cùng ngày, xong trước 03:00 hôm sau: khoảng không có cron (A3 tới lúc cron Cloudflare có hiệu lực, tới 15 phút sau A6) không trùng giờ cron nào. Mỗi giờ cron trôi qua trong khoảng đó là một lượt mất.
- Lệnh kiểm dùng chung (đổi `S` theo bước):

```bash
S=https://www.noithatminhphuc.com
curl -sI $S/ | grep -i '^server'                                                    # Vercel hoặc cloudflare
curl -s $S/lien-he | tr '\n' ' ' | grep -o '<form[^>]*id="contact-form"[^>]*>'      # thẻ form có action="https://formspree.io/…"
curl -s $S/lien-he | grep -c 'Form tạm thời chưa nhận tin'                          # 0 (1 = form khoá vì thiếu FORMSPREE_ENDPOINT)
curl -s -o /dev/null -w '%{http_code}\n' $S/api/rebuild-cron                        # 401 hoặc 503, không phải 404 (route SSR sống)
curl -s $S/build-info.json | head -c 300                                            # "catalogSource": "live", builtAt
```

Gọi tắt là "bộ kiểm form/API" (3 dòng `/lien-he`, `/api/rebuild-cron`).

## Chiều đi: Vercel → Cloudflare

### A1. Ghim deployment Vercel đang chạy

Vercel > project > Deployments: deployment có nhãn Production/Current. Ghi lại ID (`dpl_…`) và URL riêng của nó (`https://<project>-<hash>.vercel.app`). Đây là đường lui khẩn cấp.

- Đạt khi: đã ghi ID và URL; mở URL riêng thấy site; với `S=https://www.noithatminhphuc.com`, bộ kiểm form/API đạt (form có `action` Formspree, khoá = 0, `/api/rebuild-cron` 401/503) và `/build-info.json` trả JSON. `/api/rebuild-cron` ra 404 nghĩa là production chưa phải bản sau #7: dừng, chưa làm runbook này.

### A2. Xác nhận lượt freshness 07:00 hôm nay đã chạy

Vercel gói Hobby chạy cron lệch tới 59 phút, nên 07:15 chưa chắc đã chạy.

- Đạt khi: Vercel > project > Logs lọc `/api/freshness-cron` có request hôm nay sau 07:00 giờ VN. Chưa có thì chờ (muộn nhất 08:00).

### A3. Tắt cron Vercel

Vercel > project > Settings > Cron Jobs > Disable Cron Jobs (chưa chắc tên nút).

- Đạt khi: trang báo cron đã tắt (Disabled), nút đổi thành Enable Cron Jobs. 2 job `/api/rebuild-cron`, `/api/freshness-cron` có thể vẫn hiện trong danh sách nhưng không chạy. Kiểm thêm sau giờ cron kế tiếp: Logs lọc 2 route đó không có request mới.

### A4. Tắt build `main` và Deploy Hook của Vercel (trước merge)

Sau merge, `main` là bản Cloudflare: Vercel build nó ra `dist/` tĩnh, không có `/lien-he`, `/api/*`. Nếu Vercel tự build `main` thì bản live mất form và API ngay lúc merge.

1. Vercel > project > Settings > Git > Ignored Build Step: Behavior chọn "Don't build anything" (chưa chắc tên). Cách khác: Settings > Git > Disconnect. Nên dùng Ignored Build Step vì giữ Git nối để lui hoàn chỉnh (C2) dễ hơn.
2. Settings > Git > Deploy Hooks: xoá mọi hook (nếu có). Webhook POS và cron rebuild của deployment cũ gọi hook này để build `main`; hook đã xoá thì POS đổi sản phẩm không còn rebuild site Vercel (webhook POS trên Vercel báo lỗi hook) cho tới khi domain sang Cloudflare. Chấp nhận.

- Đạt khi: Settings > Git hiện Ignored Build Step = Don't build anything (hoặc không còn repo nối); danh sách Deploy Hooks trống; Deployments: production vẫn là ID ghim ở A1.

### A5. Merge PR #12

Anh merge (sau #7).

- Đạt khi: Vercel > Deployments không có deployment production mới từ commit merge (nếu có dòng mới thì phải là Canceled/Ignored); production vẫn là ID ghim ở A1; bộ kiểm form/API trên `www` vẫn đạt.

### A6. Tạo Worker từ repo

1. Workers & Pages > Create application > chọn GitHub (uỷ quyền GitHub nếu được hỏi) > chọn repo.
2. Cấu hình:
   - Tên Worker: `noithatminhphuc` (phải trùng `name` trong `wrangler.jsonc`, khác thì build fail).
   - Build command: `pnpm build`
   - Deploy command: `npx wrangler deploy` (mặc định)
   - Root directory: `/`
   - Nếu form có mục build variables (Advanced settings, chưa chắc có): khai luôn biến build ở A7. Biến runtime chỉ khai được sau khi Worker tồn tại.
3. Save and Deploy. Lần deploy này đặt luôn 2 Cron Trigger (cron Vercel đã tắt ở A3). Bản này dựng thiếu biến: không phải bản để gắn domain.
4. Nhánh production: Settings > Build > Branch control, chọn `main`. Nhánh khác thành Preview (Preview không chạy cron).

- Đạt khi: build đầu Success; Worker > Settings > Trigger Events (chưa chắc tên mục; bản cũ là Triggers > Cron Triggers) có đúng `0 20 * * *` và `0 0 * * *`; Branch control là `main`.

Từ đây tới A10, cron chạy trên Cloudflare nhưng site live vẫn là Vercel: rebuild-cron chỉ build lại Worker (chưa có `DEPLOY_HOOK_URL` thì log 503, không sao), site Vercel không được rebuild; freshness-cron đọc `/build-info.json` của `www` (đang là Vercel), kéo dài qua ngày có thể nhận cảnh báo Telegram site cũ. Gặp cảnh báo đó thì làm tiếp A10.

### A7. Khai biến build và runtime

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
| `PUBLIC_GA4_ID` | tuỳ chọn | | Measurement ID `G-…`; để trống thì không có thẻ GA4. Sự kiện và cách kiểm DebugView: `deployment-guide.md` |
| `FORMSPREE_ENDPOINT` | có | có (biến thường) | khai CẢ HAI, cùng giá trị: biến build cho footer newsletter trên các trang tĩnh; biến runtime cho `/lien-he` (Worker đọc lúc chạy, thiếu thì dùng giá trị lúc build) |
| `POS_WEBHOOK_SECRET` | | secret | ≥ 32 ký tự |
| `DEPLOY_HOOK_URL` | | secret | lấy ở A8 |
| `CRON_SECRET` | | secret, tuỳ chọn | cron của Worker không dùng; chỉ cần khi muốn gọi tay `GET /api/rebuild-cron`, `/api/freshness-cron` (không khai thì 2 route đó trả 503) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | | secret | |

Biến `LEAD_*` thuộc PR form lead, không khai ở đây.

- Đạt khi: Build variables and secrets có đủ tên ở cột Build (đúng loại secret/thường); Variables and Secrets có đủ tên ở cột Runtime trừ `DEPLOY_HOOK_URL` (khai ở A8). Lưu biến không tự build lại: bản đang chạy vẫn là bản thiếu biến của A6.

### A8. Deploy Hook (`DEPLOY_HOOK_URL`)

Worker > Settings > Builds > Deploy Hooks: nhập tên, chọn nhánh `main`, Create, copy URL (dạng `https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<ID>`). URL là credential: dán vào secret runtime `DEPLOY_HOOK_URL`, không gửi qua chat. Cần Worker đã nối Git.

Code đọc `DEPLOY_HOOK_URL`; trống thì đọc `VERCEL_DEPLOY_HOOK_URL`. Chỉ nhận Deploy Hook của Cloudflare (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`, hoặc `…/pages/webhooks/deploy_hooks/<id>`) hay của Vercel (`https://api.vercel.com/v1/integrations/deploy/<project>/<id>`): https, cổng mặc định, không user/password, không `#`, mỗi đoạn id khác rỗng và sau khi decode không chứa `/`, `\`, không là `.`/`..`; URL khác bị từ chối (`hook-url-invalid`, 503). http chỉ nhận trên loopback, cho test. Thiếu cả hai biến: webhook POS và cron rebuild trả/ghi 503 `deploy hook not configured`.

- Đạt khi: Deploy Hooks có 1 hook nhánh `main`; Variables and Secrets có secret `DEPLOY_HOOK_URL`.

### A9. Build lại và kiểm trên `*.workers.dev` (trước khi đổi domain)

1. Worker > Deployments (hoặc Builds, chưa chắc tên tab): bản build của commit mới nhất trên `main` > Retry deploy (chưa chắc tên nút). Không thấy nút thì gọi Deploy Hook vừa tạo (POST tới URL hook, chạy từ máy anh, không dán URL vào chat).
2. Lấy URL `https://noithatminhphuc.<subdomain>.workers.dev` ở Settings > Domains & Routes (mục workers.dev phải đang bật).

- Đạt khi: build mới Success, đúng commit đầu `main`, bắt đầu sau lúc khai biến ở A7–A8; với `S=https://noithatminhphuc.<subdomain>.workers.dev`: thẻ form có `action` Formspree, `grep -c 'Form tạm thời chưa nhận tin'` ra 0, `/api/rebuild-cron` 401 hoặc 503, `/build-info.json` có `"catalogSource": "live"` và `builtAt` là giờ build này (build production có `DEPLOY_ENV=production` + khoá POS thì đọc POS live, đọc không được thì build fail). Trigger Events vẫn đúng 2 cron.

### A10. Đổi tên miền sang Worker

1. Worker > Settings > Domains & Routes > Add > Custom Domain: `www.noithatminhphuc.com`. Phải xoá bản ghi CNAME `www` đang trỏ Vercel trước, nếu không không tạo được (từ lúc xoá tới lúc Custom Domain Active, `www` có thể lỗi vài phút). Cloudflare tự tạo DNS và chứng chỉ.
2. Apex `noithatminhphuc.com`: cần bản ghi DNS proxied, ví dụ gắn apex làm Custom Domain của cùng Worker (chưa chắc là cách tối ưu).
3. Rules > Redirect Rules, tạo rule apex -> www: Wildcard pattern, Request URL `https://noithatminhphuc.com/*`, Target URL `https://www.noithatminhphuc.com/${1}`, 301, bật Preserve query string. Bật Always Use HTTPS để cả `http://` cũng chuyển.

- Đạt khi: Custom Domain `www` ở trạng thái Active; `curl -sI https://www.noithatminhphuc.com/ | grep -i '^server'` ra `cloudflare`.

### A11. Kiểm site trên domain

```bash
S=https://www.noithatminhphuc.com
curl -sI $S/ | head -20                        # 200; header CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy (từ public/_headers)
curl -s -D - -o /dev/null $S/lien-he | grep -i -E 'content-security|x-frame|referrer-policy|permissions-policy'   # header do Worker gắn (GET)
curl -s $S/lien-he | tr '\n' ' ' | grep -o '<form[^>]*id="contact-form"[^>]*>'  # action="https://formspree.io/…"
curl -s $S/lien-he | grep -c 'Form tạm thời chưa nhận tin'                      # 0
curl -s $S/build-info.json | head -c 300        # catalogSource "live", builtAt mới
curl -sI $S/san-pham/ghe | grep -i -E '^HTTP|location'        # 301 -> /san-pham/ghe-cafe/ (public/_redirects)
curl -sI $S/san-pham/ban-ghe-ngoai-troi/ | grep -i -E '^HTTP|location'  # 301 -> /san-pham/ (danh mục ngoài trời đã gỡ)
curl -sI https://noithatminhphuc.com/ | grep -i -E '^HTTP|location'  # 301 -> www
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'content-type: application/json' -d '{}' $S/api/pos-webhook   # 401 (không secret)
```

POST không có `content-type` trả 403 (Astro chặn form khác origin), không phải lỗi.

- Đạt khi: mọi dòng ra đúng như chú thích.

### A12. Kiểm cron sau lượt kế tiếp

- Đạt khi: sau 03:00 và 07:00 giờ VN kế tiếp, Worker > Observability/Logs (chưa chắc tên mục) hoặc Trigger Events > Past Cron Events có `[scheduled] 0 20 * * * rebuild-cron: 200 rebuild requested` và `[scheduled] 0 0 * * * freshness-cron: 200 fresh`; Vercel > Logs không có request `/api/rebuild-cron`, `/api/freshness-cron`. Cron chạy thẳng trong Worker, không cần `CRON_SECRET`.

Giữ nguyên project Vercel, deployment ghim ở A1 và Ignored Build Step: đó là đường lui. Không bật lại build/hook/cron Vercel khi `main` còn là bản Cloudflare.

## Thử cron ở máy (không cần đăng nhập, không deploy)

```bash
pnpm build && npx wrangler dev --test-scheduled --port 8797
curl "http://127.0.0.1:8797/__scheduled?cron=0+20+*+*+*"
```

wrangler 4.59.2 dùng đường `/__scheduled`; `/cdn-cgi/local/scheduled` (tài liệu mới) trả 404 và `/cdn-cgi/handler/scheduled` trả 500 (`DataCloneError`) ở bản này. Cron thất bại thì `/__scheduled` trả 500.

`compatibility_date` trong `wrangler.jsonc` (2026-12-01) mới hơn workerd đi kèm wrangler 4.59.2, nên `wrangler dev` cảnh báo và chạy với 2026-01-14; `wrangler deploy --dry-run` vẫn qua, còn bản deploy thật có nhận ngày này không thì chưa kiểm trên tài khoản thật.

## Đường lui

Bản deploy Cloudflare lỗi nhưng vẫn muốn ở Cloudflare: Workers & Pages > Worker > Deployments, chọn version cũ (hoặc `wrangler rollback`). Cron gắn với Worker, không đổi.

### Lui khẩn cấp (không đụng `main`)

Khôi phục site trên deployment Vercel đã ghim ở A1. Không bật cron Vercel ở mục này.

**B1. Trỏ domain về deployment Vercel ghim.**
1. Vercel > Deployments: production phải là ID ghim ở A1 (A4 đã chặn build mới). Khác thì chọn deployment ghim > Promote to Production / Instant Rollback (chưa chắc tên nút).
2. Gỡ Custom Domain `www` (và apex nếu đã gắn) trên Worker, tạo lại bản ghi DNS `www` theo giá trị Vercel hiển thị ở project > Settings > Domains; tắt Redirect Rule apex nếu Vercel lo apex.

- Đạt khi (sau khi DNS đổi): `S=https://www.noithatminhphuc.com`, `server` ra `Vercel`, bộ kiểm form/API đạt (form có `action`, khoá = 0, `/api/rebuild-cron` 401/503).

**B2. Ngắt Workers Builds** (để không build nào đặt lại cron).
1. Worker > Settings > Build: ngắt Git (Git repository > Disconnect), hoặc ở Branch control tắt build tự động của `main` (chưa chắc tên mục).
2. Worker > Settings > Builds > Deploy Hooks: xoá Deploy Hook, để webhook POS và cron không gọi build được (từ đây webhook POS báo lỗi hook).

- Đạt khi: Settings > Build không còn repo nối (hoặc build tự động `main` tắt); Deploy Hooks trống.

**B3. Huỷ build Cloudflare đang chờ/chạy.** Worker > Deployments/Builds (chưa chắc tên tab): mỗi build Queued hoặc Building/Running > Cancel build (chưa chắc tên nút). Không huỷ được thì chờ nó xong (nó sẽ đặt lại cron; B4 xoá sau nó).

- Đạt khi: danh sách build không còn dòng Queued/Building/Running. Ghi lại giờ lúc này.

**B4. Xoá Cron Trigger.** Worker > Settings > Trigger Events (chưa chắc tên mục): xoá hai Cron Trigger. Làm ngoài 03:00 và 07:00 giờ VN nếu kịp.

- Đạt khi: Trigger Events không còn cron nào.

**B5. Chờ 15 phút rồi kiểm lại** (đổi cron có thể cần tới 15 phút mới có hiệu lực).

- Đạt khi: Trigger Events vẫn không còn cron; Worker > Deployments không có bản deploy mới sau giờ ghi ở B3 (nếu đã `wrangler login`: `npx wrangler deployments list`); Past Cron Events không có lượt mới sau lúc xoá. Có deployment mới thì quay lại B2 (còn đường build nào đó), rồi B3–B5.

**Hệ quả, chấp nhận tới khi lui hoàn chỉnh:** không bên nào có cron: không rebuild 03:00, không kiểm freshness 07:00 (không có cảnh báo Telegram site cũ); POS đổi sản phẩm không rebuild site (hook Vercel đã xoá ở A4, hook Cloudflare xoá ở B2). Không bật cron Vercel ở đây: `main` vẫn là bản Cloudflare, cron rebuild Vercel không có hook để gọi, và bật build Vercel lúc này sẽ thay deployment ghim bằng bản không SSR.

### Lui hoàn chỉnh (sau B5)

**C1. Revert trên `main`.** Mở PR revert commit merge của #12 (`git revert -m 1 <merge sha>`), CI xanh, anh merge. Workers Builds đã ngắt ở B2 nên Cloudflare không build bản revert.

- Đạt khi: `main` sau revert dùng `@astrojs/vercel` trong `astro.config.mjs`, `vercel.json` có lại `crons`, không còn `wrangler.jsonc`; Worker > Deployments không có bản mới.

**C2. Vercel build bản revert, chưa bật lại tự động.** Tạo deployment production từ commit đầu `main`: Vercel > Deployments > Create Deployment (chưa chắc tên nút; cần Git còn nối, xem A4), hoặc `vercel deploy --prod` từ checkout `main` sau revert. Bị Ignored Build Step huỷ thì đặt Behavior về Automatic ngay lúc này (`main` đã là bản Vercel nên an toàn) và tạo lại. Build lỗi thì Vercel không gán domain, deployment ghim vẫn phục vụ.

- Đạt khi: deployment mới Ready, là Production, đúng commit revert; với `S=https://www.noithatminhphuc.com`: `server` là `Vercel`, bộ kiểm form/API đạt, `/build-info.json` có `"catalogSource": "live"` và `builtAt` mới.

**C3. Bật lại build tự động.** Settings > Git > Ignored Build Step về Automatic (hoặc Connect lại repo nếu A4 đã Disconnect).

- Đạt khi: Settings > Git hiện repo đã nối và Ignored Build Step = Automatic; production vẫn là deployment của C2.

**C4. Deploy Hook Vercel mới.** Settings > Git > Deploy Hooks: tạo hook nhánh `main`, dán URL vào biến hook Production của project (`DEPLOY_HOOK_URL`, hoặc `VERCEL_DEPLOY_HOOK_URL` nếu project đang dùng tên đó; Sensitive), rồi Redeploy production (deployment giữ giá trị biến lúc build).

- Đạt khi: Deploy Hooks có 1 hook `main`; Environment Variables có biến hook mới; redeploy Ready và bộ kiểm form/API vẫn đạt.

**C5. Bật cron Vercel.** Settings > Cron Jobs > Enable Cron Jobs (chưa chắc tên nút).

- Đạt khi: Cron Jobs bật, có 2 job `/api/rebuild-cron` (`0 20 * * *`) và `/api/freshness-cron` (`0 0 * * *`); sau 03:00 và 07:00 giờ VN kế tiếp (Hobby lệch tới 59 phút) Vercel > Logs có request 2 route đó; Cloudflare Past Cron Events không có lượt nào.

## Bảng domain và cron theo bước

"Cron" là bên có Cron Trigger/Cron Jobs đang bật khi bước xong. Không dòng nào có cron ở hai bên.

| Bước | Giữ domain `www` | Có cron |
| :-- | :-- | :-- |
| A1 Ghim deployment Vercel | Vercel | Vercel |
| A2 Xác nhận freshness 07:00 | Vercel | Vercel |
| A3 Tắt cron Vercel | Vercel | không bên nào |
| A4 Tắt build + Deploy Hook Vercel | Vercel | không bên nào |
| A5 Merge #12 | Vercel | không bên nào |
| A6 Tạo Worker (deploy đầu) | Vercel | Cloudflare (hiệu lực trong 15 phút) |
| A7 Khai biến | Vercel | Cloudflare |
| A8 Deploy Hook Cloudflare | Vercel | Cloudflare |
| A9 Build lại, kiểm `workers.dev` | Vercel | Cloudflare |
| A10 Đổi domain | Cloudflare | Cloudflare |
| A11 Kiểm site | Cloudflare | Cloudflare |
| A12 Kiểm cron | Cloudflare | Cloudflare |
| Rollback version trên Cloudflare | Cloudflare | Cloudflare |
| B1 Domain về Vercel ghim | Vercel | Cloudflare |
| B2 Ngắt Workers Builds | Vercel | Cloudflare |
| B3 Huỷ build đang chạy | Vercel | Cloudflare |
| B4 Xoá Cron Trigger | Vercel | không bên nào (Cloudflare có thể còn một lượt trong 15 phút; Vercel vẫn tắt) |
| B5 Chờ 15 phút, kiểm | Vercel | không bên nào |
| C1 Revert trên `main` | Vercel | không bên nào |
| C2 Vercel build bản revert | Vercel | không bên nào |
| C3 Bật build tự động Vercel | Vercel | không bên nào |
| C4 Deploy Hook Vercel mới | Vercel | không bên nào |
| C5 Bật cron Vercel | Vercel | Vercel |
