"""Normalize candidate atlases using nearest-neighbor sampling and fixed foot anchors."""
from pathlib import Path
from PIL import Image
import json
root = Path(__file__).resolve().parents[2]
source = root / "assets-source/pixel-proof"
out = root / "apps/web/public/assets/pixel-proof"
sheets = [(name,12,4,128,160,154) for name in
          ["fire","ice","lightning","earth","wind","healer","defense"]]
sheets += [("mage",8,1,128,160,154), ("overlord",12,4,256,256,246),
           ("ghost-wisp",8,4,128,128,118), ("flying-skull",8,4,128,128,118)]
sheets += [(name,12,4,128,160,154) for name in ["shadow-mage","shadow-guard","soul-drainer"]]
manifest = []
for name, cols, rows, width, height, foot in sheets:
    image = Image.open(source / (name+".png")).convert("RGBA")
    result = Image.new("RGBA",(cols*width,rows*height))
    frames=[]
    crops=[]
    for row in range(rows):
        for col in range(cols):
            crop=image.crop((round(col*image.width/cols),round(row*image.height/rows),round((col+1)*image.width/cols),round((row+1)*image.height/rows)))
            alpha=crop.getchannel("A").point(lambda a:255 if a>=160 else 0)
            # Drop isolated matte fragments and neighboring-cell slivers.
            mask = alpha.load()
            visited = set()
            for py in range(crop.height):
                for px in range(crop.width):
                    if not mask[px, py] or (px, py) in visited:
                        continue
                    stack = [(px, py)]
                    component = []
                    visited.add((px, py))
                    while stack:
                        cx, cy = stack.pop()
                        component.append((cx, cy))
                        for nx, ny in [(cx-1,cy),(cx+1,cy),(cx,cy-1),(cx,cy+1)]:
                            if 0 <= nx < crop.width and 0 <= ny < crop.height and mask[nx,ny] and (nx,ny) not in visited:
                                visited.add((nx,ny))
                                stack.append((nx,ny))
                    if len(component) < 150:
                        for cx, cy in component:
                            mask[cx,cy] = 0
            crop.putalpha(alpha)
            box=alpha.getbbox()
            if not box: raise ValueError((name,row,col))
            crop=crop.crop(box)
            crops.append((row,col,crop))
            frames.append({"row":row,"column":col,"bounds":box})
    # A single sheet-wide scale preserves relative pose sizes. Never upscale a
    # generated source to pretend it contains more pixel detail.
    scale = min(1, (width-8)/max(c.width for _,_,c in crops),
                (foot-8)/max(c.height for _,_,c in crops))
    if name == "fire": scale = min(scale,0.68)
    if name == "mage": scale = min(scale,0.36)
    for row,col,crop in crops:
        crop=crop.resize((max(1,round(crop.width*scale)),max(1,round(crop.height*scale))),Image.Resampling.NEAREST)
        result.alpha_composite(crop,(col*width+(width-crop.width)//2,row*height+foot-crop.height))
    result.save(out/(name+".png"))
    (out/(name+"-alignment.json")).write_text(json.dumps(frames,indent=2)+"\n")
    manifest.append({"name":name,"columns":cols,"rows":rows,"frameWidth":width,
                     "frameHeight":height,"foot":foot,"scale":scale,
                     "frames":len(frames),"status":"candidate"})
(out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
terrain=Image.open(source/"terrain.png").convert("RGB").resize((256,256),Image.Resampling.NEAREST)
terrain.save(out/"terrain.png")
(out/"terrain.tsj").write_text(json.dumps({"type":"tileset","version":"1.10","name":"abyss-proof","tilewidth":64,"tileheight":64,"tilecount":16,"columns":4,"image":"terrain.png","imagewidth":256,"imageheight":256},indent=2)+"\n")
