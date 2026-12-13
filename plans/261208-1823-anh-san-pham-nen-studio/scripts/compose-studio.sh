#!/bin/bash
# Ghép ảnh đã tách nền lên nền studio chung: 1200x1200, nền sand có quầng sáng giữa,
# sản phẩm vừa khung 940x940 căn giữa, bóng đổ mềm dưới chân. Xuất webp.
# compose-studio.sh <cutout.png> <out.webp>
set -e
in="$1"; out="$2"; tmp=$(mktemp -d "${TMPDIR:-/tmp}/compose.XXXX")
W=1200; BOX=940
# Bỏ viền alpha mờ còn sót, cắt sát chủ thể.
magick "$in" -channel A -fx 'a<0.06?0:a' +channel -trim +repage "$tmp/p.png"
magick "$tmp/p.png" -resize ${BOX}x${BOX} "$tmp/p.png"
read pw ph < <(magick identify -format '%w %h\n' "$tmp/p.png")
x=$(( (W-pw)/2 )); y=$(( (W-ph)/2 + 20 ))
# Nền: sand #EFE6DA, giữa sáng hơn.
magick -size ${W}x${W} radial-gradient:'#F7F1E8'-'#E9DFD1' "$tmp/bg.png"
# Bóng đổ: elip mờ ở đáy sản phẩm.
sw=$(( pw*85/100 )); sh=$(( pw*7/100 + 10 )); cx=$(( W/2 )); cy=$(( y+ph-sh/4 ))
magick -size ${W}x${W} xc:none -fill 'rgba(60,40,25,0.30)' -draw "ellipse $cx,$cy $((sw/2)),$((sh/2)) 0,360" -blur 0x18 "$tmp/sh.png"
magick "$tmp/bg.png" "$tmp/sh.png" -composite "$tmp/p.png" -geometry +$x+$y -composite -quality 84 "$out"
rm -rf "$tmp"
