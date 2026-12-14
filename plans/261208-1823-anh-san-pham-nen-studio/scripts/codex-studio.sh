#!/bin/bash
# codex-studio.sh <raw-image> <out-name> ["ghi chú riêng cho ảnh"]
# Cho codex (công cụ tạo ảnh) dựng lại ảnh sản phẩm thực tế thành ảnh studio hoàn chỉnh:
# nền be sáng liền mạch, bóng mềm, viền sắc, không răng cưa. Kết quả: $WORK/gen/<out-name>.png
S="${WORK:?đặt WORK=thư mục làm việc}"; mkdir -p "$S/gen"; cd "$S/gen"
in="$1"; name="$2"; note="${3:-}"
export TMPDIR="$S"
magick "$in" -auto-orient "ref-$name.png"
cat <<P | timeout 900 codex exec -m "${CODEX_MODEL:-gpt-6-luna}" -c model_reasoning_effort="${CODEX_EFFORT:-low}" --skip-git-repo-check -s workspace-write -C "$S/gen" -i "ref-$name.png" > "log-$name.txt" 2>&1
Use your image generation tool. The attached photo ref-$name.png is a real photo of a furniture product sold by a Vietnamese cafe-furniture workshop.
Create a professional e-commerce studio product photograph of exactly this product:
- Same product, faithful to the reference: identical shape, proportions, frame and leg design, number of pieces, colors, materials, weave/mesh/fabric pattern and details. Do not redesign, simplify or add parts.
- Show the complete product, nothing cropped, centered, filling about 80% of the frame, natural three-quarter front view similar to the reference.
- Background: seamless plain warm light beige studio backdrop (about #F3ECE2), evenly lit, no horizon line, no props, no floor texture, no other furniture, no people.
- Soft diffused studio lighting, a soft natural contact shadow under the product, crisp clean edges, high detail, photorealistic.
- Only the product itself: omit people, price labels and text overlays, plastic wrap, unrelated background objects, and any item cut off at the image edge.
- No added text, watermark, logo, phone number or price tag.
$note
Output a square 1024x1024 image saved as $name.png in the current directory. Reply only with the saved path.
P
# Model nhỏ đôi khi không tự lưu ảnh: lấy ảnh codex cất theo session id.
if [ ! -f "$name.png" ]; then
  sid=$(sed -n 's/^session id: //p' "log-$name.txt" | head -1)
  img=$(ls -t "${CODEX_HOME:-$HOME/.codex}/generated_images/$sid"/*.png "$HOME/.codex/generated_images/$sid"/*.png 2>/dev/null | head -1)
  [ -n "$sid" ] && [ -n "$img" ] && cp "$img" "$name.png"
fi
[ -f "$name.png" ] && echo "OK $name" || echo "FAIL $name"
