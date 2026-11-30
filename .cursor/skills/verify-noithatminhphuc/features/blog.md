# Blog

A visitor can read the blog index at `/blog` and open a post at `/blog/{slug}`. The index uses Sanity posts when any exist, otherwise six in-file fallback teasers.

## Sub-features

- `blog-index` renders `/blog` with heading `Tin tức & Mẹo hay`.
- `blog-fallback-teasers` still shows cards when Sanity returns no posts.
- `blog-post` opens `/blog/{slug}` for a teaser the user clicked.

## How to get to it (user POV)

- Header `Blog`, home `Tin tức & Mẹo hay` / `Xem tất cả`, home post cards, footer is not a blog index.

## Driving it with verify-helpers

Preconditions:

- Doctor reported `USABLE`.

- **Open index.** Click `Blog`. `{VERIFY_BASE_URL}/blog` is 200 and the hero `h1` is `Tin tức & Mẹo hay`.
- **Click a teaser.** Follow the first card `href` `/blog/{slug}`. The post page always renders (`displayPost = post || fallbackPost` in `src/pages/blog/[slug].astro`), even when Sanity has no matching document. That fallback title `Bài viết mẫu` is a product behavior to record, not a skip.
- **Proof.** Screenshot index and one post. Confirm the post URL is the one the card used. No `drive.mjs` id yet; cover via home-and-nav link crawl plus a manual session until the map grows a driver.

## Gotchas

- Fallback index slugs such as `xu-huong-noi-that-bac-au-2024` are not real Sanity documents. The detail page still 200s with the sample post. Do not call CMS content verified from that 200.
- Home blog cards use the same fallback slugs when Sanity is empty.
