// The files under src/ that the src text scans read (tests/props/policy-phrases-fail-closed.test.mjs,
// tests/shop-facts-single-source.test.mjs). Two kinds of file are skipped, nothing else:
// - the exact paths of POLICY_WORDING_SOURCE_PATHS (tests/helpers/policy-phrases.mjs): the data and
//   the blog matcher, compared as whole paths, so a look-alike path is scanned;
// - a blog draft, the way the `blog` collection sees it (src/content.config.ts): a file
//   src/content/blog/<name>.md (one level, *.md) whose frontmatter parses (parsePost, the YAML parser
//   Astro uses) and passes blogPostSchema with draft true (the schema makes a missing flag true).
//   Drafts are never built (src/lib/blog/select-posts.ts) and may hold placeholders and unconfirmed
//   policy sentences until the owner confirms them.
// Fail-closed: a file that is not such a draft for any reason (published, other folder or extension,
// no frontmatter, bad YAML, a schema error) is scanned.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parsePost } from './blog-fixtures.mjs';
import { POLICY_WORDING_SOURCE_PATHS } from './policy-phrases.mjs';

const BLOG_POST = /^content\/blog\/[^/]+\.md$/;

/** Every file under `src` (an absolute path), as a '/'-separated path relative to it. */
export function srcFiles(src) {
  return readdirSync(src, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(src, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
}

/** Whether `rel` (relative to `src`) is a blog post the collection loads as a draft. */
export async function isDraftBlogPost(src, rel) {
  if (!BLOG_POST.test(rel)) return false;
  let frontmatter;
  try {
    ({ frontmatter } = parsePost(readFileSync(path.join(src, rel), 'utf8')));
  } catch {
    return false;
  }
  // Loaded only when a post exists: older trees have no blog schema.
  const { blogPostSchema } = await import(pathToFileURL(path.join(src, 'lib/blog/schema.ts')).href);
  const parsed = blogPostSchema.safeParse(frontmatter);
  return parsed.success && parsed.data.draft === true;
}

/** The files of srcFiles(src) whose path matches `ext` that the scans read. */
export async function scannedSrcFiles(src, ext) {
  const out = [];
  for (const rel of srcFiles(src)) {
    if (!ext.test(rel) || POLICY_WORDING_SOURCE_PATHS.has(rel) || (await isDraftBlogPost(src, rel))) continue;
    out.push(rel);
  }
  return out;
}
