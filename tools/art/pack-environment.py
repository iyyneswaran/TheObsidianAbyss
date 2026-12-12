"""Pack retained environment masters into fixed-size, nearest-sampled game assets."""
from pathlib import Path
from PIL import Image
import json

root = Path(__file__).resolve().parents[2]
source = root / "assets-source/environment"
out = root / "apps/web/public/assets/environment"
out.mkdir(parents=True, exist_ok=True)
Image.open(source / "basalt-source.png").convert("RGB").resize(
    (256, 256), Image.Resampling.NEAREST
).save(out / "basalt.png")
master = Image.open(source / "architecture-source.png").convert("RGBA")
names = ["pillar", "arch", "wall", "stairs", "crystal", "brazier", "rubble", "altar"]
atlas = Image.new("RGBA", (640, 320))
for index, name in enumerate(names):
    col, row = index % 4, index // 4
    crop = master.crop((round(col*master.width/4), round(row*master.height/2),
                        round((col+1)*master.width/4), round((row+1)*master.height/2)))
    crop.putalpha(crop.getchannel("A").point(lambda a: 255 if a >= 180 else 0))
    bbox = crop.getbbox()
    if not bbox:
        raise ValueError(f"Empty architecture cell: {name}")
    crop = crop.crop(bbox)
    ratio = min(152/crop.width, 152/crop.height)
    crop = crop.resize((round(crop.width*ratio), round(crop.height*ratio)), Image.Resampling.NEAREST)
    atlas.alpha_composite(crop, (col*160+(160-crop.width)//2, row*160+156-crop.height))
atlas.save(out / "architecture.png")
wall = atlas.crop((320,0,480,160))
wall = wall.crop(wall.getbbox())
wall.thumbnail((128,96),Image.Resampling.NEAREST)
wall_strip = Image.new("RGBA",(128,96))
wall_strip.alpha_composite(wall,((128-wall.width)//2,96-wall.height))
wall_strip.save(out / "wall.png")
for name, width, height, size, columns, count in [
    ("basalt",256,256,32,8,64), ("architecture",640,320,160,4,8)
]:
    tileset = {"type":"tileset", "version":"1.10", "name":name,
               "tilewidth":size,"tileheight":size,"tilecount":count,"columns":columns,
               "image":name+".png","imagewidth":width,"imageheight":height}
    if name == "architecture":
        tileset["objectalignment"] = "bottom"
        tileset["tiles"] = [{"id":i,"type":n} for i,n in enumerate(names)]
    (out / (name+".tsj")).write_text(json.dumps(tileset,indent=2)+"\n")
print("Packed 64 floor tiles and 8 architecture modules.")
