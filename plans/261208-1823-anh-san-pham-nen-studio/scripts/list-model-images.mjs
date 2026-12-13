// In ra JSON: mỗi mẫu public -> slug, title, category, danh sách URL ảnh POS (thứ tự như trang dùng).
import { readFileSync } from 'node:fs';
import path from 'node:path';
const repo = process.argv[2];
const { parseSnapshot } = await import(path.join(repo, 'src/lib/catalog/snapshot.ts'));
const { groupCatalog } = await import(path.join(repo, 'src/lib/catalog/group.ts'));
const cat = parseSnapshot(readFileSync(path.join(repo, 'src/data/catalog-snapshot.json'), 'utf8'));
const g = groupCatalog(cat.variations);
const models = (g.models ?? Object.values(g).flat()).filter((m) => m && m.slug);
console.log(JSON.stringify(models.map((m) => ({ slug: m.slug, title: m.title, category: m.category, images: m.images })), null, 1));
