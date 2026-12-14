#!/bin/bash
# export-studio.sh <gen.png> <public-dir> <name>
# Đưa ảnh codex tạo về cùng một tông nền rồi xuất webp cho site:
#   <name>.webp (1200), <name>-800.webp, <name>-480.webp
# Tông nền: đo màu trung bình 4 góc, nhân từng kênh để góc về đúng #F3ECE2,
# nên các ảnh đứng cạnh nhau trên lưới sản phẩm không lệch màu nền.
set -e
in="$1"; dir="$2"; name="$3"
TARGET=(243 236 226)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/export.XXXX")
magick "$in" -resize 1200x1200 "$tmp/a.png"
corner() { magick "$tmp/a.png" -crop 48x48+$1+$2 +repage -scale 1x1! -format '%[fx:int(r*255)] %[fx:int(g*255)] %[fx:int(b*255)]\n' info:; }
read r1 g1 b1 < <(corner 8 8); read r2 g2 b2 < <(corner 1144 8)
read r3 g3 b3 < <(corner 8 1144); read r4 g4 b4 < <(corner 1144 1144)
r=$(( (r1+r2+r3+r4)/4 )); g=$(( (g1+g2+g3+g4)/4 )); b=$(( (b1+b2+b3+b4)/4 ))
kr=$(echo "scale=4; ${TARGET[0]}/$r" | bc); kg=$(echo "scale=4; ${TARGET[1]}/$g" | bc); kb=$(echo "scale=4; ${TARGET[2]}/$b" | bc)
magick "$tmp/a.png" -channel R -evaluate multiply $kr -channel G -evaluate multiply $kg -channel B -evaluate multiply $kb +channel "$tmp/n.png"
magick "$tmp/n.png" -quality 84 "$dir/$name.webp"
magick "$tmp/n.png" -resize 800x800 -quality 84 "$dir/$name-800.webp"
magick "$tmp/n.png" -resize 480x480 -quality 84 "$dir/$name-480.webp"
echo "$name nền góc $r,$g,$b → nhân $kr,$kg,$kb"
rm -rf "$tmp"
