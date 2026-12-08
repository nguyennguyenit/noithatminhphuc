// Pinned public models. Slugs and titles are fixed here, never derived from POS names, so a
// rename in POS cannot change a URL: an unknown normalized name fails the build instead.
// `aliases` maps a normalized POS name (see normalize.ts) to its option label on the page;
// null means the label comes from the variation's POS `fields` (e.g. table size), else
// "Tiêu chuẩn". Grouping rules (plan Q2): supplier/spelling variants merge silently; colour and
// size variants become options on one page; different build or material gets its own page.
import type { CategorySlug } from './types.ts';

export interface ModelDefinition {
  slug: string;
  title: string;
  category: CategorySlug;
  subgroup: string;
  aliases: Record<string, string | null>;
}

export const DEFAULT_OPTION_LABEL = 'Tiêu chuẩn';

export const MODEL_MAP: ModelDefinition[] = [
  // Ghế cafe / nhựa đúc
  { slug: 'ghe-cnc', title: 'Ghế CNC', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế cnc': null } },
  { slug: 'ghe-cnc-lo-oval', title: 'Ghế CNC lỗ oval', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế cnc lỗ oval': null } },
  { slug: 'ghe-la', title: 'Ghế lá', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế lá': null } },
  { slug: 'ghe-kim-cuong', title: 'Ghế kim cương', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế kim cương': null } },
  { slug: 'ghe-1-manh', title: 'Ghế 1 mảnh', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế 1 mảnh': null } },
  { slug: 'ghe-3-manh', title: 'Ghế 3 mảnh', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế 3 mảnh xám': 'Xám', 'ghế 3 mảnh đen': 'Đen' } },
  { slug: 'ghe-3-manh-ong-vuong', title: 'Ghế 3 mảnh ống vuông', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế 3 mảnh ống vuông': null } },
  { slug: 'ghe-sport', title: 'Ghế Sport', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế sport': null } },
  // Ghế cafe / inox
  { slug: 'ghe-inox-cao-luoi', title: 'Ghế inox cao - lưới', category: 'ghe-cafe', subgroup: 'inox', aliases: { 'ghế inox cao lưới': null } },
  { slug: 'ghe-inox-cao-vai', title: 'Ghế inox cao - vải', category: 'ghe-cafe', subgroup: 'inox', aliases: { 'ghế inox cao vải': null } },
  { slug: 'ghe-inox-thap-luoi', title: 'Ghế inox thấp - lưới', category: 'ghe-cafe', subgroup: 'inox', aliases: { 'ghế inox thấp lưới': null } },
  { slug: 'ghe-inox-lung-thap-vai', title: 'Ghế inox lưng thấp - vải', category: 'ghe-cafe', subgroup: 'inox', aliases: { 'ghế inox lưng thấp vải': null } },
  // Ghế cafe / lò xo
  { slug: 'ghe-lo-xo-cao', title: 'Ghế lò xo cao', category: 'ghe-cafe', subgroup: 'lo-xo', aliases: { 'ghế lò xo cao': null } },
  { slug: 'ghe-lo-xo-cao-co-tay-tua', title: 'Ghế lò xo cao có tay tựa', category: 'ghe-cafe', subgroup: 'lo-xo', aliases: { 'ghế lò xo cao có tay tựa': null } },
  { slug: 'ghe-lo-xo-thap', title: 'Ghế lò xo thấp', category: 'ghe-cafe', subgroup: 'lo-xo', aliases: { 'ghế lò xo thấp': null } },
  // Ghế cafe / bắn lưới, bắn nệm
  { slug: 'ghe-ban-luoi', title: 'Ghế bắn lưới', category: 'ghe-cafe', subgroup: 'ban-luoi-ban-nem', aliases: { 'ghế bắn lưới': DEFAULT_OPTION_LABEL, 'ghế bắn lưới màu trắng': 'Màu trắng' } },
  { slug: 'ghe-ban-luoi-vuong-chu-thap', title: 'Ghế bắn lưới vuông chữ thập', category: 'ghe-cafe', subgroup: 'ban-luoi-ban-nem', aliases: { 'ghế bắn lưới vuông chữ thập': null } },
  { slug: 'ghe-ban-nem', title: 'Ghế bắn nệm', category: 'ghe-cafe', subgroup: 'ban-luoi-ban-nem', aliases: { 'ghế bắn nệm': null } },
  // Ghế cafe / camping, sắt vải bố, bar
  { slug: 'ghe-camping', title: 'Ghế Camping', category: 'ghe-cafe', subgroup: 'camping', aliases: { 'ghế camping': DEFAULT_OPTION_LABEL, 'ghế camping màu sáng': 'Màu sáng', 'ghế camping size l': 'Size L' } },
  { slug: 'ghe-sat-vai-bo', title: 'Ghế sắt vải bố', category: 'ghe-cafe', subgroup: 'sat-vai-bo', aliases: { 'ghế sắt vải bố': null } },
  { slug: 'ghe-bar-90cm', title: 'Ghế bar 90cm', category: 'ghe-cafe', subgroup: 'bar', aliases: { 'ghế bar 90cm': null } },
  // Bàn cafe
  { slug: 'ban-tra-chanh', title: 'Bàn trà chanh', category: 'ban-cafe', subgroup: 'tra-chanh', aliases: { 'bàn trà chanh': null } },
  { slug: 'ban-cnc', title: 'Bàn CNC', category: 'ban-cafe', subgroup: 'nhua', aliases: { 'bàn cnc': null } },
  { slug: 'ban-cnc-canh-vuong', title: 'Bàn CNC cạnh vuông', category: 'ban-cafe', subgroup: 'nhua', aliases: { 'bàn cnc cạnh vuông': null } },
  { slug: 'ban-la', title: 'Bàn lá', category: 'ban-cafe', subgroup: 'nhua', aliases: { 'bàn lá': null } },
  { slug: 'ban-gia-day', title: 'Bàn giả dày', category: 'ban-cafe', subgroup: 'nhua', aliases: { 'bàn giả dày': DEFAULT_OPTION_LABEL, 'bàn giả dày màu lạ( cam, xanh, trắng, hồng)': 'Màu lạ (cam, xanh, trắng, hồng)' } },
  { slug: 'ban-da-giac', title: 'Bàn đa giác', category: 'ban-cafe', subgroup: 'nhua', aliases: { 'bàn đa giác': null } },
  // Xe quầy, phụ kiện
  { slug: 'xe-quay-cafe', title: 'Xe quầy cafe', category: 'xe-quay-cafe', subgroup: 'xe-quay', aliases: { 'xe quầy cafe': null } },
  { slug: 'luoi-ghe-lo-xo-cao', title: 'Lưới ghế lò xo cao', category: 'phu-kien', subgroup: 'luoi-ghe', aliases: { 'lưới ghế lò xo cao': null } },
];
