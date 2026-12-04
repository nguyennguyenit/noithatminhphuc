// The menu lists every catalog category; the café priority list only orders them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAFE_MENU_PRIORITY, MENU_CATEGORIES, MENU_LINKS, NAV_CATEGORIES, orderByMenuPriority } from '../src/lib/navigation.ts';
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
