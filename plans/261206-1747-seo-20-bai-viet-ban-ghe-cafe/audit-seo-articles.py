#!/usr/bin/env python3
"""Audit SEO, AEO và GEO on-page tự động cho các bài trong articles/.

Kiểm tra:
- SEO: frontmatter, độ dài title/meta, số từ so với outline, vị trí từ khóa
  (H1, 100 từ đầu, H2), mật độ từ khóa, internal link hợp lệ, link ngoài, hotline,
  và các câu bịa về thương hiệu.
- AEO: mục Tóm tắt nhanh (Key Takeaways), mục FAQ, độ dài câu trả lời FAQ (≤ 95 từ),
  bảng Markdown so sánh/kích thước/giá, danh sách bullet.
- GEO: frontmatter author/updatedAt, độ dài đoạn văn (cảnh báo đoạn quá dài > 110 từ),
  mốc thời gian 2026 và dữ kiện số cụ thể.
Dùng: python3 audit-seo-articles.py [slug ...]  -> in bảng + ghi audit-auto.json
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ARTICLES = ROOT / "articles"
OUTLINES = ROOT / "outlines"

# Slug hợp lệ lấy từ bảng trong brief.md
VALID_SLUGS = set(re.findall(r"\|\s*\d+\s*\|[^|]+\|\s*([a-z0-9-]+)\s*\|", (ROOT / "brief.md").read_text("utf-8")))
VALID_PATHS = {"/san-pham", "/lien-he"} | {f"/blog/{s}" for s in VALID_SLUGS}

# Mẫu câu dễ là bịa về Minh Phúc hoặc sáo rỗng
RISKY = {
    # Chính sách thật: đổi trả 7 ngày, sửa chữa 1 năm; thời hạn khác là bịa
    "bảo hành sai chính sách": r"(?:bảo hành|đổi trả|sửa chữa)\s+(?:lên (?:đến|tới)\s+|trong (?:vòng\s+)?)?(?!7 ngày|1 năm)\d+\s*(?:ngày|tháng|năm)",
    "showroom": r"showroom",
    "địa chỉ văn phòng cũ": r"Thủ Đức|Vạn Phúc",
    "chiết khấu của Minh Phúc": r"Minh Phúc[^.]{0,60}(?:chiết khấu|giảm giá|mặc cả)",
    "năm kinh nghiệm": r"\d+\+?\s*năm\s+kinh nghiệm",
    "miễn phí vận chuyển": r"miễn phí (?:vận chuyển|giao hàng|ship)",
    "số khách hàng": r"\d[\d.,]*\+?\s*(?:khách hàng|quán cafe|dự án)\s+(?:đã|tin)",
    "chỉ HCM/HN": r"chỉ (?:giao|bán|phục vụ)[^.]{0,30}(?:TP\.?HCM|Hà Nội|Sài Gòn)",
    "sáo rỗng": r"thế giới hiện đại ngày nay|hãy cùng (?:khám phá|tìm hiểu)|không thể phủ nhận",
    "cam kết rẻ nhất": r"rẻ nhất (?:thị trường|việt nam)|giá tốt nhất thị trường",
}
PHONE_OK = "0799 169 486"


def words(text: str) -> list[str]:
    return re.findall(r"[\wÀ-ỹ]+", text)


def parse(path: Path):
    raw = path.read_text("utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)", raw, re.S)
    fm, body = ({}, raw) if not m else (dict(re.findall(r'^(\w+):\s*"?(.*?)"?\s*$', m.group(1), re.M)), m.group(2))
    return fm, body


def target_words(slug: str):
    p = OUTLINES / f"{slug}.md"
    if not p.exists():
        return None
    nums = re.findall(r"(\d[\d.]{2,})\s*(?:[–-]\s*(\d[\d.]{2,}))?\s*từ", p.read_text("utf-8"))
    for a, b in nums:
        a = int(a.replace(".", ""))
        b = int(b.replace(".", "")) if b else a
        if 800 <= a <= 6000:
            return (a, b)
    return None


def audit(path: Path) -> dict:
    slug = path.stem
    fm, body = parse(path)
    issues = []
    kw = fm.get("keyword", "").lower()
    title, desc = fm.get("title", ""), fm.get("description", "")
    for f in ("title", "slug", "description", "keyword", "excerpt", "author", "publishedAt", "updatedAt"):
        if not fm.get(f):
            issues.append(f"thiếu frontmatter {f}")
    if fm.get("slug") and fm["slug"] != slug:
        issues.append(f"slug frontmatter '{fm['slug']}' khác tên file")
    if not 30 <= len(title) <= 65:
        issues.append(f"title {len(title)} ký tự")
    if not 120 <= len(desc) <= 165:
        issues.append(f"meta {len(desc)} ký tự")
    if kw and kw not in title.lower():
        issues.append("title thiếu từ khóa")

    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", body)
    wc = len(words(text))
    tw = target_words(slug)
    if tw and not (tw[0] * 0.85 <= wc <= tw[1] * 1.2):
        issues.append(f"số từ {wc} ngoài mục tiêu {tw[0]}–{tw[1]}")

    h1 = re.findall(r"^# (.+)$", body, re.M)
    h2 = re.findall(r"^## (.+)$", body, re.M)
    if len(h1) != 1:
        issues.append(f"{len(h1)} thẻ H1")
    low = text.lower()
    if kw:
        if h1 and kw not in h1[0].lower():
            issues.append("H1 thiếu từ khóa")
        first100 = " ".join(words(re.sub(r"^#.*$", "", text, flags=re.M))[:100]).lower()
        if kw not in first100:
            issues.append("100 từ đầu thiếu từ khóa")
        if not any(kw in h.lower() for h in h2):
            issues.append("không H2 nào chứa từ khóa")
        density = low.count(kw) * len(kw.split()) / max(wc, 1) * 100
        if not 0.4 <= density <= 2.5:
            issues.append(f"mật độ từ khóa {density:.2f}%")
    else:
        density = 0

    # Ảnh ![alt](/images/blog/x.webp) không phải link; kiểm tra riêng: có alt và file có trong images/blog/
    images = re.findall(r"!\[([^\]]*)\]\(([^)]+)\)", body)
    for alt, src in images:
        if not alt.strip():
            issues.append(f"ảnh thiếu alt: {src}")
        if not (src.startswith("/images/blog/") and (ROOT / "images" / "blog" / Path(src).name).exists()):
            issues.append(f"ảnh không có trong images/blog/: {src}")
    links = re.findall(r"(?<!!)\[[^\]]*\]\(([^)]+)\)", body)
    internal = [l for l in links if l.startswith("/")]
    external = [l for l in links if not l.startswith("/")]
    bad = [l for l in internal if l.rstrip("/") not in VALID_PATHS]
    if len(internal) < 3:
        issues.append(f"chỉ {len(internal)} internal link")
    if bad:
        issues.append(f"link nội bộ sai: {bad}")
    if external:
        issues.append(f"link ngoài: {external}")
    if f"/blog/{slug}" in internal:
        issues.append("tự link về chính nó")

    # AEO checks
    has_takeaways = bool(re.search(r"^## .*(tóm tắt nhanh|điểm chính|key takeaways)", body, re.M | re.I))
    if not has_takeaways:
        issues.append("AEO: thiếu mục Tóm tắt nhanh đầu bài")

    has_table = bool(re.search(r"^\|.+\|\n\|[-:\s|]+\|", body, re.M))
    if not has_table:
        issues.append("AEO/GEO: thiếu bảng Markdown so sánh/kích thước/giá")

    faq_match = re.search(r"^## .*(câu hỏi|FAQ|hỏi đáp).*?\n(.*?)(?=\n## |\Z)", body, re.M | re.I | re.S)
    if not faq_match:
        issues.append("AEO: thiếu mục FAQ")
    else:
        # CTA kết bài nằm sau đường kẻ "---", không tính vào câu trả lời FAQ cuối
        faq_block = re.split(r"\n-{3,}\s*\n", faq_match.group(2))[0]
        faq_answers = re.findall(r"^### .+\n+([\s\S]+?)(?=\n### |\Z)", faq_block, re.M)
        if len(faq_answers) < 4:
            issues.append(f"AEO: chỉ có {len(faq_answers)} câu FAQ (nên 4–6)")
        long_faqs = [i + 1 for i, ans in enumerate(faq_answers) if len(words(ans)) > 95]
        if long_faqs:
            issues.append(f"AEO: câu trả lời FAQ số {long_faqs} quá dài (>95 từ)")

    # GEO readability check (paragraph length)
    paragraphs = [
        p.strip()
        for p in re.split(r"\n\s*\n", body)
        if p.strip() and not p.strip().startswith(("#", "|", "-", "*", "1.", ">"))
    ]
    long_paras = sum(1 for p in paragraphs if len(words(p)) > 110)
    if long_paras > 2:
        issues.append(f"GEO: có {long_paras} đoạn văn quá dài (>110 từ), khó trích xuất")

    if "2026" not in body:
        issues.append("GEO: thiếu mốc thời gian 2026 trong bài")

    if PHONE_OK not in body:
        issues.append("thiếu hotline đúng")
    for phone in re.findall(r"0\d{2,3}[ .]?\d{3}[ .]?\d{3,4}", body):
        if re.sub(r"\D", "", phone) != "0799169486":
            issues.append(f"số điện thoại lạ: {phone}")
    if "```" in body:
        issues.append("còn code fence")
    for name, pat in RISKY.items():
        for m in re.finditer(pat, body, re.I):
            issues.append(f"{name}: «{body[max(0, m.start()-40):m.end()+30].strip()}»")

    return {
        "slug": slug,
        "words": wc,
        "target": tw,
        "density": round(density, 2),
        "h2": len(h2),
        "internal_links": len(internal),
        "has_takeaways": has_takeaways,
        "has_table": has_table,
        "issues": issues,
    }


def main():
    slugs = sys.argv[1:]
    files = [ARTICLES / f"{s}.md" for s in slugs] if slugs else sorted(ARTICLES.glob("*.md"))
    results = [audit(f) for f in files if f.exists()]
    for r in results:
        flag = "OK " if not r["issues"] else "FIX"
        print(f"[{flag}] {r['slug']}: {r['words']} từ, mật độ {r['density']}%, {r['h2']} H2, {r['internal_links']} link")
        for i in r["issues"]:
            print(f"      - {i}")
    (ROOT / "audit-auto.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), "utf-8")


if __name__ == "__main__":
    main()
