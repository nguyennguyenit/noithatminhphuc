#!/bin/bash
# codex-clean.sh <input.webp> <name> "<what to remove>" "<what to keep>"
S="${WORK:?đặt WORK=thư mục làm việc có codex/}"; cd "$S/codex"
in="$1"; name="$2"; rm_what="$3"; keep="$4"
magick "$in" "in-$name.png"
cat <<P | timeout 600 codex exec --skip-git-repo-check -s workspace-write -C $S/codex -i "in-$name.png" > "log-$name.txt" 2>&1
Use your image generation/editing tool to edit the attached product photo in-$name.png (furniture on a plain beige studio background).
Remove: $rm_what. Also remove any stray smudges, white haze or leftover background fragments around the furniture.
Keep exactly: $keep. Do not change the kept furniture's shape, proportions, color, material, count, angle or position. Where a removed object covered part of the kept furniture, restore that part to match its visible symmetric parts.
Background stays the same plain beige with the soft shadow under the furniture. No text, no logo, no new objects.
Save the result as out-$name.png in the current directory, 1200x1200. Reply only with the saved path.
P
[ -f "out-$name.png" ] && echo "OK $name" || echo "FAIL $name"
