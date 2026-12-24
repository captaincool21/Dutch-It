#!/usr/bin/env bash
# Rebuild the letter table: draw letters, measure their shapes, boil them down.
# Usage: scripts/reader/build.sh WORK_DIR   (needs Python with numpy and Pillow, on Windows for its fonts)
set -euo pipefail
cd "$(dirname "$0")/../.."
work="$1"
compile() { npx tsc src/lib/receipt-parser.ts src/lib/vision/*.ts --outDir "$work/build" --rootDir src/lib --module commonjs --target es2022 --skipLibCheck --ignoreConfig --lib es2022,dom; }
[ -f src/lib/vision/model.ts ] || echo "export const MODEL = { chars: '', dims: 0, scales: [0], data: '' };" > src/lib/vision/model.ts
compile
[ -f "$work/train/glyphs.bin" ] || python scripts/reader/render_glyphs.py "$work/train"
node scripts/reader/shapes.cjs "$work/build/vision" "$work/train"
python scripts/reader/build_model.py "$work/train" src/lib/vision/model.ts
compile
