#!/usr/bin/env bash
# Viết 1 bài SEO bằng agy (Gemini 4 Hydrogen) từ outline + research của slug.
# Dùng: ./write-article-with-agy.sh <slug> [model]
# Kết quả: articles/<slug>.md, log ở logs/<slug>.log
set -euo pipefail

slug="$1"
model="${2:-gemini-4-hydrogen-high}"
dir="$(cd "$(dirname "$0")" && pwd)"
outline="$dir/outlines/$slug.md"
research="$dir/research/$slug.md"
out="$dir/articles/$slug.md"
log="$dir/logs/$slug.log"

[[ -f "$outline" && -f "$research" ]] || { echo "Thiếu outline/research cho $slug" >&2; exit 1; }

# Ghép prompt: thay placeholder bằng nội dung file (python để an toàn với ký tự đặc biệt)
prompt="$(python3 - "$dir/writer-prompt-template.txt" "$outline" "$research" <<'PY'
import sys
tpl, o, r = (open(p, encoding="utf-8").read() for p in sys.argv[1:4])
print(tpl.replace("{{OUTLINE}}", o).replace("{{RESEARCH}}", r))
PY
)"

# Chạy trong thư mục tạm riêng để agent không đụng vào repo
work="$(mktemp -d)"
cd "$work"
echo "== $(date '+%F %T') slug=$slug model=$model" >"$log"
status=0
agy -p "$prompt" --model "$model" --print-timeout 900s >"$out.tmp" 2>>"$log" || status=$?
cd - >/dev/null; rm -rf "$work"
if [[ $status -ne 0 || ! -s "$out.tmp" ]]; then
  echo "$slug: LỖI agy status=$status" | tee -a "$log" >&2
  rm -f "$out.tmp"; exit 1
fi

# Bỏ rào ``` nếu model lỡ bọc bài
python3 - "$out.tmp" "$out" <<'PY'
import sys, re
t = open(sys.argv[1], encoding="utf-8").read().strip()
t = re.sub(r"^```(?:markdown|md)?\s*\n", "", t)
t = re.sub(r"\n```\s*$", "", t)
start = t.find("---")
if start > 0:
    t = t[start:]
open(sys.argv[2], "w", encoding="utf-8").write(t + "\n")
PY
rm -f "$out.tmp"
echo "$slug: xong ($(wc -w < "$out") từ) status=$status" | tee -a "$log"
