// The one list of policy routes the guard checks (tests/helpers/policy-checker.mjs,
// tests/policy-guard.test.mjs, tests/dist/dist-policy.test.mjs). Slugs, paths and static files of
// the policy pages are written here and nowhere else in the guard: a content change cannot move a
// page out of the check by renaming its path in one place.
//
// Each route carries two lists of allowlist sentences (tests/fixtures/policy-allowed-sentences.txt):
// - `sentences`: the sentences its page must hold (required);
// - `allowed`: the sentences its page may hold, its required sentences plus the sentences shared by
//   every policy route (SHARED_POLICY_SENTENCES). A route's required sentence may appear on that
//   route only. Besides them a page may only show its structural strings (structuralStrings()): its
//   name (H1), "<name> | <site name>" and the one Zalo line.

export const SITE_NAME_SUFFIX = ' | Nội Thất Minh Phúc';
export const ZALO = '0799169486';
export const ZALO_LINE = `Cần hỏi thêm, mời liên hệ Zalo ${ZALO}.`;

/** Owner-confirmed sentences allowed on every policy route, required on none. */
export const SHARED_POLICY_SENTENCES = Object.freeze([
  'Thanh toán khi nhận hàng (COD).',
  'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.',
  'Được kiểm hàng rồi mới nhận.',
  'Đổi mới trong 7 ngày.',
  'Một giá cho mọi đơn, không có giá sỉ.',
]);

const route = (key, slug, name, sentences) =>
  Object.freeze({
    key, slug, path: `/${slug}/`, file: `${slug}/index.html`, name,
    sentences: Object.freeze(sentences),
    allowed: Object.freeze([...sentences, ...SHARED_POLICY_SENTENCES]),
  });

/** Policy routes, by key. */
export const POLICY_ROUTES = Object.freeze({
  gh: route('gh', 'chinh-sach-giao-hang', 'Chính sách giao hàng', ['Hàng lắp sẵn.', 'Không có showroom.', 'Kho mở cửa 8h–20h.', 'Tư vấn 8h–21h.']),
  bh: route('bh', 'chinh-sach-bao-hanh', 'Chính sách bảo hành', ['Bảo hành 1 năm.']),
});

/** Strings a policy page may show besides its allowed sentences (not business facts). */
export const structuralStrings = (r) => [r.name, r.name + SITE_NAME_SUFFIX, ZALO_LINE];
