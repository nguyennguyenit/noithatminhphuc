#!/usr/bin/env python3
"""So bài đã rút gọn (articles/) với bản đã audit (articles-v2-audited/).

Báo: % giảm âm tiết (mục tiêu 20–30%), số liệu MỚI không có ở bản trước (dấu hiệu bịa),
số bảng / câu FAQ / internal link bị mất, thiếu mục Tóm tắt nhanh, frontmatter bị đổi.
Dùng: python3 verify-trimmed-articles.py [slug ...]
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
NEW, OLD = ROOT / "articles", ROOT / "articles-v2-audited"


def split(raw):
    m = re.match(r"---\n(.*?)\n---\n(.*)", raw, re.S)
    return (m.group(1), m.group(2)) if m else ("", raw)


def syllables(t):
    return len(re.findall(r"[\wÀ-ỹ]+", re.sub(r"\]\([^)]*\)", "]", t)))


def numbers(t):
    # Chuẩn hóa: bỏ dấu chấm nghìn để 1.000.000 và 1000000 so khớp được
    return {n.replace(".", "").replace(",", ".") for n in re.findall(r"\d[\d.,]*\d|\d", t)}


def check(slug):
    fm_o, old = split((OLD / f"{slug}.md").read_text("utf-8"))
    fm_n, new = split((NEW / f"{slug}.md").read_text("utf-8"))
    issues = []
    so, sn = syllables(old), syllables(new)
    cut = (so - sn) / so * 100
    if not 18 <= cut <= 33:
        issues.append(f"giảm {cut:.0f}% (mục tiêu 20–30%)")
    added = numbers(new) - numbers(old)
    if added:
        issues.append(f"số liệu mới không có ở bản trước: {sorted(added)[:12]}")
    tab = lambda t: len(re.findall(r"^\|[-:| ]+\|$", t, re.M))
    if tab(new) < tab(old):
        issues.append(f"bảng {tab(old)} → {tab(new)}")
    faq = lambda t: len(re.findall(r"^### .+\?\s*$", t.split("## Câu hỏi thường gặp")[-1], re.M)) if "## Câu hỏi thường gặp" in t else 0
    if faq(new) < min(faq(old), 4):
        issues.append(f"FAQ {faq(old)} → {faq(new)}")
    links = lambda t: set(re.findall(r"\]\((/[^)]+)\)", t))
    lost = links(old) - links(new)
    if lost:
        issues.append(f"mất internal link: {sorted(lost)}")
    if "## Tóm tắt nhanh" not in new:
        issues.append("mất mục Tóm tắt nhanh")
    if fm_o != fm_n:
        issues.append("frontmatter bị thay đổi")
    return so, sn, cut, issues


def main():
    slugs = sys.argv[1:] or sorted(p.stem for p in OLD.glob("*.md"))
    total_o = total_n = 0
    for s in slugs:
        so, sn, cut, issues = check(s)
        total_o, total_n = total_o + so, total_n + sn
        print(f"[{'OK ' if not issues else 'FIX'}] {s}: {so} → {sn} (-{cut:.0f}%)")
        for i in issues:
            print(f"      - {i}")
    print(f"Tổng: {total_o} → {total_n} (-{(total_o - total_n) / total_o * 100:.0f}%)")


if __name__ == "__main__":
    main()
