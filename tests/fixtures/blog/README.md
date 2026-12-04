# Blog fixtures

Posts used only by tests; they never live in `src/content/blog/` and never reach a production build.

- `bai-mau-kiem-thu.md`: a published post (H2/H3, table, product links, frontmatter FAQ, two catalog models).
- `bai-nhap-kiem-thu.md`: a draft with a placeholder, a policy sentence and an unknown model; a build must skip it.

`tests/blog-*.test.mjs` parse them with the YAML parser Astro uses. `tests/build/blog-build.test.mjs`
copies them into `src/content/blog/` of a throwaway copy of the working tree and runs a real build there.
