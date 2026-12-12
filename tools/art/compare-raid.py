"""Place the supplied target beside a real Playwright frame, preserving aspect ratio."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
root = Path(__file__).resolve().parents[2]
out = root / "artifacts/visual-overhaul"
result = Image.new("RGB", (1672, 503), "#130d1e")
draw = ImageDraw.Draw(result)
for col, (label, file) in enumerate([
    ("Supplied visual target", root / "design/reference/shadow-overlord-target.png"),
    ("Running Phaser game / four browser seats", out / "after.png"),
]):
    im = Image.open(file).convert("RGB")
    assert im.size == (1672,941), im.size
    result.paste(ImageOps.contain(im, (836,471)), (col*836,32))
    draw.text((col*836+12,10), label, fill="#ffdf9e")
result.save(out / "side-by-side.png")

result.save(out / "reference-comparison.png")
