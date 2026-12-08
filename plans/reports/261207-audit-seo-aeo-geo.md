# Báo cáo Audit SEO, AEO & GEO — Nội Thất Minh Phúc (`noithatminhphuc.com`)

- **Ngày audit:** 2026-12-07
- **Issue thảo luận:** https://github.com/nguyennguyenit/noithatminhphuc/issues/66
- **Issue liên quan:** `#29`, `#38`, `#39`, `#40`, `#41`, `#56`, `#58`, `#59`

> **Kết luận tổng thể: CHƯA ĐẠT ĐẦY ĐỦ tiêu chí SEO, AEO và GEO.**
> Website có nền tảng kỹ thuật (Technical SEO, chống bịa dữ liệu, cho phép AI crawler, `/llms.txt`) được xây dựng rất kỷ luật, nhưng hiện đang vướng các điểm nghẽn lớn ở tầng **On-Page, Content, Schema/Entity Graph, AEO và GEO** — đặc biệt là **0/15 bài blog trên website đang được xuất bản** (trang `/blog/` đang `noindex`), 29 trang sản phẩm thiếu mô tả (thin content), và bộ 20 bài kế hoạch trong `plans/` đang sai địa chỉ xưởng Hà Nội & xung đột chính sách với website.

---

## 1. Bảng điểm tổng hợp (Scorecard)

| Hạng mục | Điểm | Trạng thái | Tóm tắt thực trạng |
|---|---:|---|---|
| **Website — Technical SEO** | **7.5 / 10** | Khá tốt | SSG nhanh, canonical chuẩn, sitemap tự loại `noindex`, 301 trailing-slash tốt; nhưng trùng `<title>`/`<h1>` giữa `/` và `/san-pham/`, thiếu `404.astro`, `/lien-he` thiếu 301 trailing-slash, ảnh POS chưa tối ưu LCP/WebP. |
| **Website — On-Page & Content SEO** | **4.5 / 10** | Chưa đạt | 29 trang sản phẩm thin content (~30–50 từ), nhiều trang meta description quá ngắn/dài, 9 khối `.img-placeholder` trống ảnh, Header/Footer trỏ tới 2 trang rỗng `noindex` (`/blog/`, `/cong-trinh/`). |
| **Website — AEO & GEO** | **5.5 / 10** | Trung bình | Đã mở `robots.txt` cho 18 AI bots và có `/llms.txt`; nhưng thiếu `FAQPage`, `WebSite`, `AboutPage`, thiếu `@id` Entity Graph & `sameAs`, `/llms.txt` bỏ qua blog/tư vấn, thiếu trang Giới thiệu `/gioi-thieu/`. |
| **Bài viết trên web (`src/content/blog/` — 15 bài)** | **4.5 / 10** | Chưa đạt | **15/15 bài là `draft: true`** (chưa live), 15/15 `<title>` vượt 60 ký tự (66–84), 0 ảnh, 0 `relatedProducts`, 0 link nội bộ chéo blog, 0 frontmatter `faq`, nhiều câu trả lời AEO thiếu ý/dịch nguyên văn hãng nước ngoài (Aeron, MityLite, đơn vị lbs/in/sq ft). |
| **Bài viết kế hoạch (`plans/.../articles/` — 20 bài)** | **5.0 / 10** | Blocker khi đăng | Cấu trúc AEO/cluster tốt hơn hẳn bộ 15 bài, **nhưng không thể đăng nguyên bản**: 20/20 sai địa chỉ xưởng Hà Nội (`Đông Anh` thay vì `Phú Xuyên`), xung đột `shop-policy.json` (fail `content-gate`), viết nhiều nhóm hàng shop không bán, double H1, 219/219 link thiếu `/`, 0 nguồn trích dẫn ngoài, 0 ảnh. |

---

## 2. Audit Website (`src/` & `public/`)

### 2.1. Những điểm đã làm tốt (cần giữ vững)

- **Kiến trúc tĩnh (Astro SSG) + Cloudflare Workers**: HTML dựng sẵn đầy đủ cho cả Googlebot lẫn AI bot không chạy JS ([astro.config.mjs](../../astro.config.mjs#L35-L52)).
- **Kiểm soát Index & Sitemap thông minh**: Tự động phát hiện trang `noindex` để loại khỏi `sitemap-index.xml` ([astro.config.mjs](../../astro.config.mjs#L15-L51)).
- **Chính sách AI Crawler rõ ràng**: [public/robots.txt](../../public/robots.txt#L14-L85) mở tường minh cho **18 AI crawlers/assistants** (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, `Meta-ExternalAgent`, `DuckAssistBot`, `MistralAI-User`...) và chặn `/api/` thống nhất, được kiểm tra bởi [tests/robots-ai-bots.test.mjs](../../tests/robots-ai-bots.test.mjs).
- **Có `/llms.txt` theo chuẩn llmstxt.org**: Sinh trực tiếp từ dữ liệu catalog, chính sách và địa chỉ xưởng thật tại [src/pages/llms.txt.ts](../../src/pages/llms.txt.ts).
- **Kỷ luật dữ liệu thật (Anti-Hallucination / Single Source of Truth)**: Chính sách bán hàng tập trung ở [src/data/shop-policy.json](../../src/data/shop-policy.json) và [src/config/site.ts](../../src/config/site.ts); cổng kiểm duyệt [src/lib/blog/content-gate.ts](../../src/lib/blog/content-gate.ts) ngăn bài viết bịa đặt chính sách hoặc giá. Đây là nền tảng cực mạnh cho **GEO Trustworthiness** nếu khai thác đúng.
- **Canonical & Redirects 301 chuẩn hóa**: Có `canonicalUrl()` ép đuôi `/` và domain `https://www.noithatminhphuc.com` ([src/lib/seo/site-url.ts](../../src/lib/seo/site-url.ts)); 301 các URL cũ (`/sitemap.xml`, `/san-pham/ghe`, `/san-pham/tat-ca`, `/san-pham/ban-ghe-ngoai-troi`, `/studio`) trong [public/_redirects](../../public/_redirects).

---

### 2.2. Các lỗ hổng SEO (Technical & On-Page)

| Mức độ | Vấn đề | Vị trí / Dẫn chứng | Tác động & Hướng xử lý |
|---|---|---|---|
| **P0** | **Trùng hoàn toàn `<title>` và `<h1>` giữa Trang chủ `/` và Hub `/san-pham/`** | [src/pages/index.astro](../../src/pages/index.astro#L24), [src/pages/san-pham/index.astro](../../src/pages/san-pham/index.astro#L16), [tests/dist/dist-titles.test.mjs](../../tests/dist/dist-titles.test.mjs#L46) | Cả 2 trang đều có `<title>` = `Bàn ghế cafe giá rẻ, đẹp cho quán \| Nội Thất Minh Phúc` và `<h1>` = `Bàn ghế cafe giá rẻ, đẹp cho quán` → **Keyword Cannibalization** & lỗi duplicate title trên GSC/Ahrefs. Cần tách rõ intent: `/` đánh thương hiệu + tổng quan bàn ghế cafe cho quán, `/san-pham/` đánh danh mục/bảng giá đầy đủ các mẫu (và cập nhật test `dist-titles.test.mjs`). |
| **P0** | **Thin Content trên toàn bộ 29 trang sản phẩm** | [src/pages/san-pham/[category]/[slug].astro](../../src/pages/san-pham/%5Bcategory%5D/%5Bslug%5D.astro#L49-L83) | Mỗi trang chỉ có nhãn danh mục, H1, giá `"Từ X đ"`, nút CTA và bảng `options` (nhưng **24/29 mẫu có `options.length === 0`**). Không có mô tả sản phẩm, không có thông số (chất liệu, kích thước, khả năng xếp chồng, kiểu quán phù hợp), không có FAQ sản phẩm → Google khó xếp hạng và AI không có thông tin để khuyến nghị sản phẩm. |
| **P0** | **Header/Footer dẫn tới 2 trang rỗng `noindex` (`/blog/`, `/cong-trinh/`) & 9 khung ảnh placeholder trống** | [src/config/site.ts](../../src/config/site.ts#L99-L104), [src/config/projects.ts](../../src/config/projects.ts#L19), [src/pages/theo-kieu-quan.astro](../../src/pages/theo-kieu-quan.astro#L34), [src/components/home/WhyChooseUsSection.astro](../../src/components/home/WhyChooseUsSection.astro#L16), [src/components/home/ShopTypesSection.astro](../../src/components/home/ShopTypesSection.astro#L18) | Hai link trên thanh menu chính dẫn vào trang báo *"Chưa có bài viết"* / *"đang cập nhật"* (`noindex`), gây trải nghiệm kém và lãng phí crawl equity. Trang chủ và `/theo-kieu-quan/` hiển thị ô màu trơn `.img-placeholder` không có ảnh thật. |
| **P1** | **Meta Title / Description lệch chuẩn độ dài & thiếu từ khóa trên nhiều trang** | [src/lib/shop-policy/shop-policy.ts](../../src/lib/shop-policy/shop-policy.ts#L80), [src/pages/blog/index.astro](../../src/pages/blog/index.astro#L16), [src/pages/theo-kieu-quan.astro](../../src/pages/theo-kieu-quan.astro#L15-L16), [src/pages/san-pham/[category].astro](../../src/pages/san-pham/%5Bcategory%5D.astro#L31-L32) | Cụ thể: `/chinh-sach-giao-hang/` meta description dài **279 ký tự** (bị cắt mạnh); `/san-pham/` dài **167 ký tự**; `/blog/` title chỉ **25 ký tự** (`Blog \| Nội Thất Minh Phúc`) và description **48 ký tự**; `/theo-kieu-quan/` title thiếu từ khóa `"bàn ghế cafe"`; `/san-pham/phu-kien/` title `"Phụ kiện giá rẻ, đẹp cho quán"` không nêu rõ `"phụ kiện bàn ghế cafe"` / `"lưới ghế cafe"`; `/lien-he/`, `/bo-suu-tap/`, `/chinh-sach-bao-hanh/` desc chỉ 79–81 ký tự. |
| **P1** | **Thiếu trang `404.astro` tùy biến** | `src/pages/` (chưa có `404.astro`) | Người dùng hoặc bot vào URL gãy (như bài demo cũ) nhận phản hồi mặc định thiếu điều hướng về `/san-pham/` và `/lien-he/`. |
| **P1** | **`/lien-he` (không trailing slash) không 301 sang `/lien-he/`** | [public/_redirects](../../public/_redirects#L18-L19), [src/middleware.ts](../../src/middleware.ts#L4-L5), [astro.config.mjs](../../astro.config.mjs#L35) | `_redirects` không áp dụng cho Worker SSR `/lien-he`, và `middleware.ts` không redirect, nên cả `/lien-he` và `/lien-he/` cùng trả HTTP 200 (dù canonical trỏ `/lien-he/`). Nên 301 `/lien-he` → `/lien-he/` trong Worker/middleware. |
| **P1** | **Tối ưu ảnh & Core Web Vitals (LCP)** | [src/layouts/BaseLayout.astro](../../src/layouts/BaseLayout.astro#L86-L91), [src/pages/index.astro](../../src/pages/index.astro#L65-L71), [src/components/product/ProductImageGallery.astro](../../src/components/product/ProductImageGallery.astro#L18-L25) | Toàn bộ 37 ảnh sản phẩm độc nhất (66 ref `.jpg`, 36 ref `.png`) tải nguyên bản từ `content.pancake.vn`: (1) thiếu `<link rel="preconnect" href="https://content.pancake.vn" />`; (2) ảnh Hero LCP trên `/` và ảnh chính trên trang sản phẩm thiếu `fetchpriority="high"`; (3) không có `srcset`/`sizes` hay định dạng WebP/AVIF. |
| **P2** | **Open Graph & Twitter Card chưa chuẩn** | [src/layouts/BaseLayout.astro](../../src/layouts/BaseLayout.astro#L69-L83) | Thiếu `og:site_name`, `og:image:alt`, `og:image:width`/`height`. Thẻ Twitter đang dùng `property="twitter:..."` thay vì chuẩn `name="twitter:..."`. Ảnh mặc định `/images/logo.png` là hình vuông `1024×1024` (229 KB) trong khi `twitter:card` là `summary_large_image` (tỷ lệ 1.91:1 → bị cắt ảnh khi share Zalo/Facebook/X). |
| **P2** | **Thiếu `BreadcrumbList` trên 2 trang chính sách** | [src/pages/chinh-sach-[topic].astro](../../src/pages/chinh-sach-%5Btopic%5D.astro#L16-L24) | Là 2 trang indexable duy nhất (ngoài trang chủ) không có `<Breadcrumb />` lẫn `BreadcrumbList` JSON-LD. |
| **P2** | **Thiếu một số Security/Crawler headers hiện đại** | [public/_headers](../../public/_headers#L4-L8), [src/lib/http/security-headers.ts](../../src/lib/http/security-headers.ts#L6-L14) | Chưa có `Referrer-Policy: strict-origin-when-cross-origin` và `Permissions-Policy`; vẫn giữ `X-XSS-Protection: 1; mode=block` (đã deprecated). |

---

### 2.3. Các lỗ hổng AEO & GEO ở cấp Website

| Mức độ | Tiêu chí AEO / GEO | Hiện trạng trên website | Khuyến nghị cụ thể |
|---|---|---|---|
| **P0** | **Entity Graph (`@id` liên kết) & `WebSite` Schema** | [src/lib/seo/json-ld.ts](../../src/lib/seo/json-ld.ts#L111-L167) phát ra 3 script JSON-LD rời rạc trên `/` (`Organization` + 2 `FurnitureStore`), không có `@id`, không có `WebSite`, không nối `parentOrganization`/`branchOf`. `Organization` thiếu `email`, `description`, `contactPoint`, `sameAs` (dù `email` và `siteSummary` đã có trong [src/config/site.ts](../../src/config/site.ts#L41-L49)). | Dựng `@graph` hoặc gắn `@id` cố định (`#organization`, `#website`, `#workshop-hcm`, `#workshop-hn`); bổ sung `WebSite`, `email`, `description`, `contactPoint`, và `sameAs` (Zalo/Facebook/Google Business Profiles nếu có) để AI nhận diện nhất quán 1 thực thể duy nhất. |
| **P0** | **`FAQPage` JSON-LD cho khối Câu hỏi thường gặp** | [src/components/common/FaqList.astro](../../src/components/common/FaqList.astro) render `<details>/<summary>` rất sạch trên `/lien-he/` và `/blog/[slug]/`, nhưng **không xuất `FAQPage` JSON-LD**. | Cho `FaqList.astro` (hoặc trang gọi nó) xuất `FAQPage` JSON-LD khớp 100% nội dung hiển thị. Dù Google hạn chế rich snippet FAQ với site thương mại, `FAQPage` vẫn là tín hiệu cấu trúc cực mạnh cho **AEO/GEO** (Perplexity, ChatGPT Search, Google AI Overviews). |
| **P0** | **Trang Giới thiệu (`/gioi-thieu/` — `AboutPage`)** | **Chưa tồn tại.** Không có trang tập trung giới thiệu thực thể Nội Thất Minh Phúc (mô hình xưởng, địa chỉ 2 xưởng HCM/HN, phạm vi sản phẩm, chính sách minh bạch, thông tin liên hệ). | Tạo `/gioi-thieu/` với schema `AboutPage` + `Organization` + 2 xưởng `FurnitureStore`. Đây là trang neo cực quan trọng để AI tổng hợp câu trả lời cho câu hỏi *"Nội Thất Minh Phúc là ai / có uy tín không / xưởng ở đâu?"*. |
| **P1** | **Khai thác chính sách ĐÃ XÁC NHẬN vào `Product` Schema** | [src/lib/seo/json-ld.ts](../../src/lib/seo/json-ld.ts#L48-L65) chỉ có `name`, `image`, `description`, `url`, `offers(price, priceCurrency, url, itemCondition)`. | Tôn trọng quy tắc chống bịa (`availability`, `brand`, `aggregateRating` giữ nguyên không thêm nếu chưa xác nhận), nhưng **có thể bổ sung hợp pháp từ dữ liệu đã xác nhận**: `category` (`categoryName`), `offers.seller` (`#organization`), `offers.hasMerchantReturnPolicy` (*Đổi mới trong 7 ngày*), `offers.shippingDetails` (*Giao hàng toàn quốc — VN*). |
| **P1** | **Tín hiệu E-E-A-T & Citation trên template Blog** | [src/pages/blog/[slug].astro](../../src/pages/blog/%5Bslug%5D.astro) không hiển thị dòng tác giả/biên tập, không hiển thị danh sách `post.sources`, và `blogPostingJsonLd` không có `citation`, `wordCount`, `articleSection`, `about`. | Render khối **Tác giả / Kiểm duyệt** (ví dụ: *Biên tập: Nội Thất Minh Phúc* + ngày cập nhật) và mục **Nguồn tham khảo** từ `post.sources`; thêm `citation: post.sources` và `wordCount` vào `BlogPosting` JSON-LD. |
| **P1** | **Độ phủ của `/llms.txt`, `/llms-full.txt` và `/rss.xml`** | [src/pages/llms.txt.ts](../../src/pages/llms.txt.ts#L7) cố ý bỏ qua blog, trang `/theo-kieu-quan/`, và danh sách sản phẩm chính; website chưa có `/rss.xml` và `/llms-full.txt`. | Sau khi publish blog: thêm mục `## Tư vấn theo kiểu quán` (`/theo-kieu-quan/`) và `## Hướng dẫn & Kiến thức` (link các bài trụ cột `/blog/.../`) vào `/llms.txt` (cập nhật [tests/dist/dist-llms.test.mjs](../../tests/dist/dist-llms.test.mjs) tương ứng); bổ sung `/rss.xml` (Astro `@astrojs/rss`) để bot cập nhật bài mới nhanh. |

---

## 3. Audit Bộ Bài Viết trên Website (`src/content/blog/` — 15 bài)

### 3.1. Bức tranh toàn cảnh 15 bài hiện có

| Slug | Trạng thái | `<title>` thực (ký tự) | Meta Desc | Số từ | FAQ (FM / Body) | Ảnh | Link nội bộ (Web / Blog) | Nhắc Minh Phúc | Nguồn ngoài (FM / Inline) |
|---|---|---:|---:|---:|---:|---:|---|---|---:|
| [bao-quan-ve-sinh-ghe-xep-quan-cafe.md](../../src/content/blog/bao-quan-ve-sinh-ghe-xep-quan-cafe.md) | `draft: true` | **82** | 141 | 832 | 0 / 3 | 0 | 2 / **0** | 1 | 3 / 3 |
| [cach-phan-biet-inox-201-va-304.md](../../src/content/blog/cach-phan-biet-inox-201-va-304.md) | `draft: true` | **77** | 152 | 1.446 | 0 / 3 | 0 | 2 / **0** | **0** | 1 / 1 |
| [chat-lieu-ghe-cafe-nhua-inox-sat.md](../../src/content/blog/chat-lieu-ghe-cafe-nhua-inox-sat.md) | `draft: true` | **84** | 140 | 1.850 | 0 / 3 | 0 | 3 / **0** | **0** | 8 / 8 |
| [ghe-lo-xo-cafe-la-gi.md](../../src/content/blog/ghe-lo-xo-cafe-la-gi.md) | `draft: true` | **77** | 136 | 1.089 | 0 / 3 | 0 | 2 / **0** | **0** | 3 / 3 |
| [ghe-xep-chong-hay-ghe-gap-quan-cafe.md](../../src/content/blog/ghe-xep-chong-hay-ghe-gap-quan-cafe.md) | `draft: true` | **79** | 139 | 961 | 0 / 3 | 0 | 2 / **0** | **0** | 1 / 1 |
| [ma-ve-sinh-vai-boc-ghe-cafe.md](../../src/content/blog/ma-ve-sinh-vai-boc-ghe-cafe.md) | `draft: true` | **80** | 121 | 845 | 0 / 3 | 0 | 2 / **0** | **0** | 3 / 3 |
| [mieng-ni-lot-chan-ghe-bao-ve-san.md](../../src/content/blog/mieng-ni-lot-chan-ghe-bao-ve-san.md) | `draft: true` | **77** | 131 | 1.025 | 0 / 2 | 0 | 2 / **0** | **0** | 4 / 4 |
| [so-cho-ngoi-quan-cafe-theo-dien-tich.md](../../src/content/blog/so-cho-ngoi-quan-cafe-theo-dien-tich.md) | `draft: true` | **79** | 147 | 1.235 | 0 / 3 | 0 | 3 / **0** | **0** | 3 / **0** |
| [son-tinh-dien-la-gi-quy-trinh.md](../../src/content/blog/son-tinh-dien-la-gi-quy-trinh.md) | `draft: true` | **75** | 120 | 1.044 | 0 / 3 | 0 | 2 / **0** | **0** | 3 / 3 |
| [tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.md](../../src/content/blog/tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.md) | `draft: true` | **68** | 135 | 789 | 0 / 2 | 0 | 2 / **0** | **0** | 2 / 2 |
| [ve-sinh-ghe-inox-cafe.md](../../src/content/blog/ve-sinh-ghe-inox-cafe.md) | `draft: true` | **79** | 145 | 821 | 0 / 3 | 0 | 2 / **0** | 1 | 3 / 3 |
| [ve-sinh-ghe-luoi-cafe.md](../../src/content/blog/ve-sinh-ghe-luoi-cafe.md) | `draft: true` | **81** | 139 | 1.197 | 0 / 3 | 0 | 2 / **0** | **0** | 3 / 3 |
| [ve-sinh-ghe-nhua-pp-quan-cafe.md](../../src/content/blog/ve-sinh-ghe-nhua-pp-quan-cafe.md) | `draft: true` | **80** | 141 | 1.060 | 0 / 3 | 0 | 2 / **0** | **0** | 3 / 3 |
| [ve-sinh-khu-khuan-ban-ghe-quan-cafe.md](../../src/content/blog/ve-sinh-khu-khuan-ban-ghe-quan-cafe.md) | `draft: true` | **66** | 143 | 1.109 | 0 / 3 | 0 | 2 / **0** | **0** | 2 / 2 |
| [xu-ly-ghe-sat-cafe-tray-son-gi-set.md](../../src/content/blog/xu-ly-ghe-sat-cafe-tray-son-gi-set.md) | `draft: true` | **82** | 139 | 1.170 | 0 / 3 | 0 | 2 / **0** | 1 | 5 / 5 |

---

### 3.2. Các lỗi SEO / AEO / GEO trọng yếu trên bộ 15 bài

#### A. Nhóm lỗi SEO (P0–P1)
1. **Chưa xuất bản bài nào (P0)**: 15/15 bài đều đặt `draft: true` và `publishedAt:` bỏ trống → build hiện tại **không tạo trang blog nào**, `/blog/` bị gắn `noindex,follow` ([src/pages/blog/index.astro](../../src/pages/blog/index.astro#L16)) và vắng bóng hoàn toàn trong sitemap. Khi mở `draft: false`, nhớ đồng thời thêm rule `/blog/<slug> /blog/<slug>/ 301` vào [public/_redirects](../../public/_redirects#L20-L21).
2. **15/15 bài có thẻ `<title>` vượt 60 ký tự (P0)**: [src/layouts/BaseLayout.astro](../../src/layouts/BaseLayout.astro#L38) tự nối ` | Nội Thất Minh Phúc` (+21 ký tự) sau `seoTitle` (45–63 ký tự), đẩy `<title>` thực tế lên **66–84 ký tự** → 100% bị Google cắt tiêu đề trên SERP. Cần giữ `seoTitle` ≤ 39 ký tự (hoặc rút gọn suffix thương hiệu cho bài blog thành ` | Minh Phúc` +12 ký tự).
3. **0/15 bài có ảnh & 0/15 bài gắn `relatedProducts` (P1)**:
   - Không có `image` frontmatter (rơi về logo vuông `1024×1024` cho OG/Twitter) và 0 ảnh minh họa trong bài (thiếu Google Discover/Image Search eligibility và tín hiệu trực quan).
   - `relatedProducts: []` ở cả 15 bài dù catalog đang có sẵn sản phẩm khớp trực tiếp (vd: bài ghế lưới → `ghe-inox-cao-luoi`, `ghe-ban-luoi`, `luoi-ghe-lo-xo-cao`; bài ghế lò xo → `ghe-lo-xo-cao`, `ghe-lo-xo-thap`; bài ghế xếp → `ghe-camping`; bài ghế nhựa PP → `ghe-cnc`, `ghe-la`, `ghe-kim-cuong`).
4. **0/15 bài liên kết nội bộ chéo giữa các bài blog (P1)**: Mọi bài đều đứng cô lập (chỉ trỏ 2–3 link ra `/san-pham/...` và `/theo-kieu-quan/`), không xây được cấu trúc **Topic Cluster** (vd: bài so sánh chất liệu không link sang bài inox 201 vs 304, bài sơn tĩnh điện, bài vệ sinh ghế nhựa PP, bài xử lý gỉ sét ghế sắt).
5. **Lệch hoàn toàn về Search Intent (P1)**: 15/15 bài đều là `informational` thuần kỹ thuật/vệ sinh — thiếu toàn bộ các bài **commercial / buying-guide** bám đúng 29 sản phẩm thực tế của shop (chọn ghế nhựa đúc cafe, chọn ghế inox cafe, chọn ghế lò xo cafe, chọn bàn trà chanh, hướng dẫn chọn ghế xếp camping cho quán).

#### B. Nhóm lỗi AEO — Answer Engine Optimization (P0–P1)
1. **FAQ không nằm trong frontmatter `faq` (P0)**: Template [src/pages/blog/[slug].astro](../../src/pages/blog/%5Bslug%5D.astro#L88-L94) đã thiết kế sẵn khối `<FaqList items={post.faq} />`, nhưng 15/15 bài lại viết FAQ trong thân Markdown → component không hoạt động và không thể sinh `FAQPage` JSON-LD tự động.
2. **Nhiều câu trả lời FAQ bị lỗi trích xuất AEO (thiếu ý, mơ hồ, không tự đứng độc lập, quá ngắn)**:
   - [ghe-xep-chong-hay-ghe-gap-quan-cafe.md](../../src/content/blog/ghe-xep-chong-hay-ghe-gap-quan-cafe.md#L70-L72): H3 hỏi *"Độ lệch xếp chồng 3 inch và 5 inch xếp được bao nhiêu ghế?"* → câu trả lời chỉ nêu 3 inch, **bỏ quên hoàn toàn phần 5 inch**.
   - [cach-phan-biet-inox-201-va-304.md](../../src/content/blog/cach-phan-biet-inox-201-va-304.md#L94-L96): H3 hỏi *"Phương pháp nào xác định mác inox mà không để lại vết?"* → câu trả lời viết *"Phép đo này không để lại vết..."*, **không nêu tên "máy XRF"**.
   - [ve-sinh-ghe-inox-cafe.md](../../src/content/blog/ve-sinh-ghe-inox-cafe.md): FAQ dùng đại từ *"chúng"* thay vì lặp lại danh từ *"chất tẩy chứa clorua"* (khi AI tách riêng Q&A sẽ mất ngữ cảnh).
   - 7 bài có câu trả lời FAQ quá ngắn (8–21 từ), thiếu ngữ cảnh hữu ích cho Featured Snippet / AI Overview (như [ma-ve-sinh-vai-boc-ghe-cafe.md](../../src/content/blog/ma-ve-sinh-vai-boc-ghe-cafe.md): 8 từ *"Không tháo áo đệm ra để giặt khô."*; [tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.md](../../src/content/blog/tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.md#L67-L69): 10 từ).
3. **Khối `Tóm tắt nhanh` chưa tối ưu định dạng trích xuất**: Đang viết thành 1 đoạn blockquote dài 60–134 từ liền mạch thay vì 3–5 gạch đầu dòng cô đọng có in đậm thực thể + con số.

#### C. Nhóm lỗi GEO — Generative Engine Optimization & E-E-A-T (P1)
1. **Dịch sát tài liệu nước ngoài, lệch bối cảnh quán cafe Việt Nam**:
   - [ve-sinh-ghe-luoi-cafe.md](../../src/content/blog/ve-sinh-ghe-luoi-cafe.md#L15-L59) lặp lại **6 lần** về *"ghế Aeron / lưới treo Pellicle của Herman Miller"* — đây là ghế công thái học văn phòng Mỹ (~1.500 USD), không liên quan ghế lưới cafe ~100k–155k VND của Minh Phúc.
   - [bao-quan-ve-sinh-ghe-xep-quan-cafe.md](../../src/content/blog/bao-quan-ve-sinh-ghe-xep-quan-cafe.md#L27-L35) hướng dẫn riêng cho dòng *"Ghế xếp nhựa MityLite DuraMax PRO"* (hãng ghế hội nghị Mỹ).
   - [tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.md](../../src/content/blog/tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.md#L27-L53): H2 hỏi *"bao nhiêu **kg**"* nhưng toàn bài giữ nguyên **`275 lbs` / `253 lbs`** không quy đổi (~125 kg / ~115 kg), và bảng phân loại 4 kiểu ghế nhưng bỏ sót Kiểu B.
   - [so-cho-ngoi-quan-cafe-theo-dien-tich.md](../../src/content/blog/so-cho-ngoi-quan-cafe-theo-dien-tich.md#L40-L74) giữ nguyên đơn vị `12 sq ft`, `14 sq ft`, `42 in`, `6 in`, `60 in`, `26 in` chưa quy đổi sang `m²`/`cm`.
2. **Thiếu liên kết nguồn clickable ở bài diện tích & phụ thuộc Wikipedia**:
   - [so-cho-ngoi-quan-cafe-theo-dien-tich.md](../../src/content/blog/so-cho-ngoi-quan-cafe-theo-dien-tich.md) khai báo 3 URL trong `sources` nhưng thân bài có **0 link ngoài clickable** (và template không render `post.sources` → độc giả & AI không kiểm chứng được nguồn).
   - [chat-lieu-ghe-cafe-nhua-inox-sat.md](../../src/content/blog/chat-lieu-ghe-cafe-nhua-inox-sat.md) và [xu-ly-ghe-sat-cafe-tray-son-gi-set.md](../../src/content/blog/xu-ly-ghe-sat-cafe-tray-son-gi-set.md) trích dẫn Wikipedia 10 lần — nên thay bằng nguồn tiêu chuẩn/hiệp hội kỹ thuật (ISSF, ASSDA, PCI — Powder Coating Institute, ASTM).
3. **Thiếu gắn kết Thương hiệu & Trải nghiệm thực tế (E-E-A-T "Experience")**: **12/15 bài không hề nhắc đến "Nội Thất Minh Phúc"** trong thân bài; giọng văn thuần tổng hợp tài liệu bên thứ ba, thiếu góc nhìn thực tế từ xưởng/kho.

---

## 4. Audit Bộ 20 Bài Kế Hoạch (`plans/261206-1747-seo-20-bai-viet-ban-ghe-cafe/articles/`)

> **Cảnh báo:** **Không thể copy nguyên bộ 20 bài này vào `src/content/blog/` để đăng.** Dù điểm mạnh về cấu trúc AEO/SEO on-page tốt hơn hẳn bộ 15 bài, bộ 20 bài này đang mang **7 lỗi chặn (Blocker)** về dữ liệu thực thể, chính sách và kỹ thuật Astro.

### 4.1. Điểm mạnh đáng kế thừa
- Cấu trúc **Topic Cluster** hoàn chỉnh: 1 bài Pillar ([ban-ghe-cafe.md](../261206-1747-seo-20-bai-viet-ban-ghe-cafe/articles/ban-ghe-cafe.md), 25 internal links) + 19 bài vệ tinh (8–14 internal links/bài).
- Cấu trúc **AEO rất chuẩn**: mỗi bài có `## Tóm tắt nhanh` dạng 4–5 bullet súc tích chứa số liệu, câu mở đầu mỗi H2 trả lời trực diện (answer-first), 2–5 bảng so sánh Markdown, và 5–6 FAQ đúng chuẩn 40–80 từ/câu.
- Ngôn ngữ tiếng Việt tự nhiên, sát nhu cầu chủ quán Việt Nam, có mốc năm 2026 rõ ràng.

### 4.2. 7 Lỗi chặn (Blocker) trước khi đưa lên website

| # | Lỗi | Tỷ lệ ảnh hưởng | Chi tiết dẫn chứng |
|---|---|---:|---|
| 1 | **Sai địa chỉ xưởng Hà Nội (phá vỡ NAP Local SEO & GEO Entity)** | **20 / 20 bài** | Tất cả 20 bài ghi xưởng miền Bắc ở **"Xã Liên Hà, Đông Anh, Hà Nội"** (vd: [ban-ghe-cafe.md](../261206-1747-seo-20-bai-viet-ban-ghe-cafe/articles/ban-ghe-cafe.md#L202)), trong khi địa chỉ xác nhận trên toàn website & JSON-LD là **"Đường liên thôn, Phượng Dực, Phú Xuyên, Hà Nội"** ([src/config/site.ts](../../src/config/site.ts#L85-L90)). |
| 2 | **Xung đột chính sách với `shop-policy.json` → Fail `content-gate.ts`** | **20 / 20 bài** | 20/20 bài viết *"đổi trả trong vòng 7 ngày nếu hàng lỗi do sản xuất, sửa chữa trong vòng 1 năm"*, *"giá xưởng, cố định"*, *"phí vận chuyển do khách hàng thanh toán"*; 15/20 bài ghi *"đến xưởng/kho xem hàng trực tiếp"*; 3/20 bài nhắc *"chiết khấu"* (vd: [ban-ghe-cafe.md](../261206-1747-seo-20-bai-viet-ban-ghe-cafe/articles/ban-ghe-cafe.md#L145) — mâu thuẫn với *"Một giá cho mọi đơn, không có giá sỉ."* trong [src/data/shop-policy.json](../../src/data/shop-policy.json#L9)). Toàn bộ sẽ bị chặn khi build. |
| 3 | **Lệch danh mục sản phẩm thực tế của shop** | **20 / 20 bài** | 20/20 bài tuyên bố Minh Phúc bán *"bàn ghế ngoài trời"* và nhiều bài viết sâu về gỗ tự nhiên, nhựa giả mây, nhôm đúc, sofa cafe — trong khi POS catalog hiện chỉ có 29 mẫu thuộc 4 nhóm (ghế nhựa đúc/inox/lò xo/lưới/camping/sắt vải bố/bar 90cm, bàn trà chanh/bàn nhựa, xe quầy cafe, lưới ghế) và danh mục `/san-pham/ban-ghe-ngoai-troi/` đã bị gỡ bỏ 301 ([src/lib/catalog/taxonomy.ts](../../src/lib/catalog/taxonomy.ts#L4-L5)). |
| 4 | **Không tương thích cấu trúc Astro & gây Double H1 + chuỗi 301** | **20 / 20 bài** | (a) Thiếu trường bắt buộc `intent`, `sources`, `draft` của [src/lib/blog/schema.ts](../../src/lib/blog/schema.ts#L15-L32); (b) 20/20 có `# H1` trong Markdown trong khi [src/pages/blog/[slug].astro](../../src/pages/blog/%5Bslug%5D.astro#L55) đã render `<h1>` → sinh **2 thẻ H1**; (c) **219/219 internal link thiếu trailing slash** (`/san-pham`, `/lien-he`, `/blog/...`) gây 301 redirect nội bộ; (d) `<title>` sau khi nối brand thành **69–79 ký tự**. |
| 5 | **0 nguồn trích dẫn ngoài (điểm yếu chí mạng về GEO)** | **20 / 20 bài** | Cả 20 bài có **0 external links** và thường viết mơ hồ *"theo một số nhà cung cấp"*, *"theo một kho thanh lý"*. Các mô hình AI tạo sinh ưu tiên trích dẫn nội dung có nguồn kiểm chứng rõ ràng. |
| 6 | **0 ảnh minh họa & ảnh đại diện** | **20 / 20 bài** | Chưa có ảnh `image` frontmatter và 0 ảnh trong thân bài. |
| 7 | **Nguy cơ Keyword Cannibalization & Trùng chủ đề với bộ 15 bài** | Nhiều bài | `ban-ghe-cafe` trùng từ khóa trực diện với `/` và `/san-pham/`; `ban-ghe-cafe-xep-gon` chồng lấn `/san-pham/ghe-xep/` & `ghe-xep-chong-hay-ghe-gap-quan-cafe.md`; `cach-bo-tri-ban-ghe-quan-cafe` chồng lấn `so-cho-ngoi-quan-cafe-theo-dien-tich.md`; độ dài 3.000–4.100 từ dễ loãng ý nếu không cắt lọc theo sản phẩm shop bán. |

---

## 5. Lộ trình khắc phục theo thứ tự ưu tiên

### Giai đoạn P0 — Làm ngay (tác động lớn nhất, có thể làm trực tiếp trong code)

- [ ] **Tách `<title>` & `<h1>` của `/` và `/san-pham/`** để chấm dứt duplicate title/cannibalization; tối ưu lại `<title>` & `<meta name="description">` chuẩn độ dài (Title ≤ 60 ký tự, Desc 120–155 ký tự) cho `/blog/`, `/theo-kieu-quan/`, `/chinh-sach-giao-hang/`, `/san-pham/phu-kien/`, `/lien-he/`.
- [ ] **Nâng cấp Schema & Entity Graph (`src/lib/seo/json-ld.ts`)**:
  - Gắn `@id` thống nhất nối `WebSite` ↔ `Organization` (bổ sung `email`, `description`, `contactPoint`) ↔ 2x `FurnitureStore` (`parentOrganization`).
  - Thêm `FAQPage` JSON-LD vào `src/components/common/FaqList.astro` (cho `/lien-he/` và toàn bộ bài blog).
  - Bổ sung vào `Product` từ chính sách đã xác nhận: `category`, `offers.seller`, `offers.hasMerchantReturnPolicy` (đổi mới 7 ngày), `offers.shippingDetails` (giao toàn quốc VN).
  - Bổ sung `citation`, `wordCount` vào `BlogPosting` và render khối **Tác giả/Biên tập + Nguồn tham khảo** trong `src/pages/blog/[slug].astro`.
  - Thêm `<Breadcrumb />` cho `src/pages/chinh-sach-[topic].astro`.
- [ ] **Sửa lỗi Technical SEO nền tảng**:
  - Tạo trang `src/pages/404.astro`.
  - Chuyển hướng 301 `/lien-he` → `/lien-he/` trong Worker/middleware.
  - Sửa `twitter:*` từ `property=` sang `name=`, thêm `og:site_name` và `og:image:alt`; thêm `<link rel="preconnect" href="https://content.pancake.vn" />` và `fetchpriority="high"` cho ảnh LCP.
  - Tạm ẩn link `/cong-trinh/` khỏi thanh menu chính cho tới khi có ảnh công trình thật (hoặc cập nhật sớm công trình thật để bỏ `noindex`).
- [ ] **Chuẩn hóa & Xuất bản lứa bài viết đầu tiên (kích hoạt `/blog/` thoát `noindex`)**:
  - Sửa 15 bài trong `src/content/blog/`: rút `seoTitle` để `<title>` ≤ 60 ký tự, chuyển FAQ vào frontmatter `faq` & sửa các câu trả lời lỗi (5 inch, máy XRF, đại từ "chúng", bổ sung câu quá ngắn), quy đổi toàn bộ đơn vị lbs/in/sq ft sang kg/cm/m², loại bỏ/bản địa hóa các đoạn gắn cứng tên ghế Herman Miller Aeron / MityLite DuraMax PRO, gắn `relatedProducts` đúng slug catalog, thêm internal link chéo tạo Topic Cluster, chuyển `Tóm tắt nhanh` sang dạng bullet, bổ sung nguồn clickable cho bài diện tích, gán `publishedAt`, đổi `draft: false`, và thêm rule 301 từng slug trong `public/_redirects`.

### Giai đoạn P1 — Tăng trưởng Organic Traffic & AI Citation (1–2 tuần)

- [ ] **Tạo trang Giới thiệu (`/gioi-thieu/`)** với schema `AboutPage` + dữ liệu thật từ `site.ts` & `shop-policy.json` để củng cố E-E-A-T & GEO Entity.
- [ ] **Làm giàu nội dung 29 trang sản phẩm**: bổ sung mô tả ngắn có cấu trúc (chất liệu, ứng dụng theo kiểu quán, ưu điểm sử dụng, chính sách bảo hành/đổi mới/giao hàng từ `shop-policy.json` và 2–3 FAQ theo nhóm sản phẩm) để thoát thin content.
- [ ] **Sàng lọc & tái cấu trúc bộ 20 bài `plans/` cho khớp sản phẩm thực tế**:
  - Ưu tiên giữ và sửa các bài **khớp sản phẩm đang bán** (`ban-ghe-cafe-sat`, `ban-ghe-cafe-gia-re`, `ban-ghe-cafe-coc`, `ban-ghe-cafe-via-he`, `ban-ghe-cafe-xep-gon`, `ghe-quay-bar`, `kich-thuoc-ban-ghe-cafe`, `cach-bo-tri-ban-ghe-quan-cafe`, `kinh-nghiem-chon-ban-ghe-quan-cafe`, `chi-phi-mo-quan-cafe`).
  - Sửa địa chỉ Hà Nội thành **Phượng Dực, Phú Xuyên**, chuẩn hóa nguyên văn câu chính sách theo `shop-policy.json`, xóa `# H1` trong body, sửa 100% link có trailing slash `/`, gộp trùng lặp với bộ 15 bài, bổ sung `sources` kiểm chứng được và gắn `relatedProducts`.
  - Cân nhắc **không đăng hoặc viết thuần thông tin (không nhận bán)** cho các bài shop chưa kinh doanh (`nhựa giả mây`, `nhôm đúc`, `sofa cafe`, `bàn ghế gỗ`, `bàn ghế ngoài trời`).
- [ ] **Nâng cấp `/llms.txt` & thêm `/rss.xml`**: cập nhật `/llms.txt` sau khi blog có bài xuất bản (thêm nhóm bài hướng dẫn chính + `/theo-kieu-quan/` + `/gioi-thieu/`) và tạo `/rss.xml`.

### Giai đoạn P2 — Hoàn thiện Media & Off-Page GEO

- [ ] **Bổ sung hình ảnh thật (đúng chuẩn 1200×630 cho OG + ảnh trong bài + thay 9 `.img-placeholder` + ảnh công trình thật)** để mở lại `/cong-trinh/`, nâng tỷ lệ CTR chia sẻ mạng xã hội và tăng tín hiệu Experience thật cho Google & AI.
- [ ] **Củng cố Off-Page Entity (GEO)**: đồng bộ NAP chính xác 100% giữa website, Google Business Profile (2 xưởng Bình Chánh & Phú Xuyên), Facebook, Zalo OA rồi khai báo vào `Organization.sameAs`.

---

## 6. Câu hỏi mở để brainstorm & chốt hướng

1. **Chiến lược gộp 2 bộ bài viết (15 bài `src/content/blog/` vs 20 bài `plans/`):**
   - Nên chuẩn hóa & publish bộ 15 bài trước để `/blog/` có index ngay, rồi sàng lọc ~10 bài khớp catalog từ bộ 20 bài (sửa địa chỉ Phú Xuyên + chính sách theo `shop-policy.json` + bổ sung nguồn)?
   - Với các chủ đề shop **chưa bán** trong bộ 20 bài (gỗ, nhựa giả mây, nhôm đúc, sofa, ngoài trời): bỏ hẳn hay chỉ giữ dạng bài kiến thức thuần túy (không nhận Minh Phúc có bán)?
2. **Quy ước brand suffix trên `<title>` bài blog:**
   - Rút `seoTitle` mỗi bài xuống ≤ 39 ký tự (giữ ` | Nội Thất Minh Phúc`), hay rút suffix cho bài blog thành ` | Minh Phúc` (tăng thêm 9 ký tự không gian từ khóa cho tiêu đề)?
3. **Cập nhật bộ test đang ghim thiết kế cũ:**
   - Có đồng ý điều chỉnh `tests/dist/dist-titles.test.mjs`, `tests/dist/dist-seo.test.mjs`, `tests/dist/dist-llms.test.mjs` tương ứng khi nâng cấp Title/Schema/`llms.txt` (vẫn giữ nguyên tắc 100% dữ liệu đã xác nhận, không bịa)?
4. **Hàng đợi dữ liệu thật cần bổ sung (anh Nguyên / team):**
   - Link Facebook / Zalo OA / kênh chính thức cho `Organization.sameAs`?
   - Ảnh OG `1200×630`, ảnh cho `.img-placeholder` ở trang chủ & `/theo-kieu-quan/`, ảnh công trình thật cho `/cong-trinh/`?
   - Thông số thật cho 29 mẫu sản phẩm (chất liệu, kích thước, xếp chồng/gấp gọn) để giải quyết thin content trang sản phẩm?
