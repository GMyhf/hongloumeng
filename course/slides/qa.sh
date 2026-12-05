#!/bin/bash
# 课件检查：校验 + 渲染成缩略总览图。用法：./qa.sh L03 [输出目录，默认 $QA_DIR/L03]
# 输出：<目录>/grid-N.jpg（每张 6 页，2 列）与 <目录>/s-NN.jpg（单页，100 dpi）
set -e
ID=$1; OUT=${2:-${QA_DIR:-${TMPDIR:-/tmp}/hlm-qa}/$ID}
S=${PPTX_SKILL:-/home/ubuntu/.claude/skills/synced/cce254f7-6fcf-4cc6-b0f3-eb1a6d8cefbf_70cc0a42-c791-445d-9e4d-f3da71291897/pptx}
F=$(ls "$(dirname "$0")"/$ID-*.pptx | head -1)
mkdir -p "$OUT"; rm -f "$OUT"/s-*.jpg "$OUT"/grid-*.jpg
python3 "$S/scripts/office/validate.py" "$F" | tail -1
cp "$F" "$OUT/deck.pptx"
( cd "$OUT" && python3 "$S/scripts/office/soffice.py" --headless --convert-to pdf deck.pptx >/dev/null 2>&1 && pdftoppm -jpeg -r 100 deck.pdf s )
python3 - "$OUT" <<'PY'
import sys, glob
from PIL import Image
d = sys.argv[1]; fs = sorted(glob.glob(d + '/s-*.jpg'))
for g in range(0, len(fs), 6):
    ims = [Image.open(f).resize((800, 450)) for f in fs[g:g + 6]]
    G = Image.new('RGB', (1610, 460 * ((len(ims) + 1) // 2)), 'gray')
    for i, im in enumerate(ims): G.paste(im, ((i % 2) * 810, (i // 2) * 460))
    G.save(f'{d}/grid-{g // 6 + 1}.jpg', quality=85)
print('\n'.join(sorted(glob.glob(d + '/grid-*.jpg'))))
PY
