// The menu lists every catalog category; the café priority list only orders them. The secondary
// links never lead to an empty noindex page. The built header and footer are checked in
// tests/dist/dist-url-hygiene.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAFE_MENU_PRIORITY, MENU_CATEGORIES, MENU_LINKS, NAV_CATEGORIES, footerSupportLinks, headerSecondaryLinks, orderByMenuPriority } from '../src/lib/navigation.ts';
import { blogPostSchema, publishesPost } from '../src/lib/blog/schema.ts';
import { CATEGORY_ORDER } from '../src/lib/catalog/taxonomy.ts';

test('every catalog category is in the menu, with a trailing-slash link to its page', () => {
  assert.deepEqual(MENU_CATEGORIES.map((c) => c.slug).sort(), [...CATEGORY_ORDER].sort());
  for (const c of MENU_CATEGORIES) assert.equal(c.href, `/san-pham/${c.slug}/`);
  assert.deepEqual(MENU_LINKS[0], { label: 'Bàn ghế cafe', href: '/san-pham/' });
  assert.equal(MENU_LINKS.length, NAV_CATEGORIES.length + 1);
});

test('the café priority orders the menu; a category it does not name is kept, after the named ones', () => {
  const categories = [
    { slug: 'phu-kien' },
    { slug: 'ban-ghe-xep-moi' },
    { slug: 'ghe-cafe' },
    { slug: 'ban-cafe' },
  ];
  assert.deepEqual(orderByMenuPriority(categories, CAFE_MENU_PRIORITY).map((c) => c.slug), ['ghe-cafe', 'ban-cafe', 'phu-kien', 'ban-ghe-xep-moi']);
  assert.deepEqual(orderByMenuPriority(categories, []).map((c) => c.slug), categories.map((c) => c.slug));
});

test('no menu links /cong-trinh/ (no real project photos yet); the blog only once a post is published', () => {
  for (const blog of [false, true]) {
    for (const links of [headerSecondaryLinks({ blog }), footerSupportLinks({ blog })]) {
      const hrefs = links.map((l) => l.href);
      assert.ok(!hrefs.includes('/cong-trinh/'), `blog ${blog}: ${hrefs}`);
      assert.equal(hrefs.includes('/blog/'), blog, `blog ${blog}: ${hrefs}`);
      assert.ok(hrefs.includes('/theo-kieu-quan/') && hrefs.includes('/lien-he/'), `blog ${blog}: ${hrefs}`);
      for (const href of hrefs) assert.match(href, /^\/[a-z-]+\/$/, 'trailing-slash page links');
    }
  }
});

test('a post is published only by `draft: false` as written (missing flag: draft, the schema default)', () => {
  assert.equal(publishesPost({ draft: false }), true);
  for (const draft of [true, undefined, 'false', 0, null]) assert.equal(publishesPost({ draft }), false, String(draft));
  assert.equal(blogPostSchema.shape.draft.parse(undefined), true, 'the schema defaults to draft, as publishesPost does');
});
