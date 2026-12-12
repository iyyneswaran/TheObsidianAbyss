"""Pack the approved illustrated masters into foot-anchored Phaser frames (Pillow)."""
from pathlib import Path
from math import sin, pi
from PIL import Image, ImageOps, ImageEnhance

ROOT = Path(__file__).resolve().parents[2]
MASTERS = ROOT / "assets-source/raid"
PUBLIC = ROOT / "apps/web/public/assets"
RAID = PUBLIC / "raid"
RAID.mkdir(exist_ok=True)
NEAREST = Image.Resampling.NEAREST


def master(name):
    return Image.open(MASTERS / (name + ".webp")).convert("RGBA")


def cell(image, col, row, cols, rows):
    return image.crop(tuple(round(n) for n in
                      (col*image.width/cols, row*image.height/rows,
                       (col+1)*image.width/cols, (row+1)*image.height/rows)))


def cut(image):
    # Remove diffuse matte speckles before measuring the visible silhouette.
    a = image.getchannel("A").point(lambda v: 0 if v < 22 else v)
    image.putalpha(a)
    return image.crop(a.getbbox())


def anchored(image, size, extent):
    image = ImageOps.contain(image, extent, Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", size)
    frame.alpha_composite(image, ((size[0]-image.width)//2, size[1]-image.height-3))
    return frame


def articulate(frame, state):
    # Per-scanline rig: shift shoulders/staff for casting; split the hem and boots
    # about the centerline during stride. Keep the floor pivot stable.
    w, h = frame.size
    pose = Image.new("RGBA", frame.size)
    for y in range(h):
        t = y/h
        lean = round((1-t)*({1:1, 2:-2, 4:2, 5:5, 6:-5}.get(state,0)))
        if state in (2,4):
            stride = round(sin(max(0, t-.55)/.45*pi/2)*3)*(1 if state==2 else -1)
        else:
            stride = 0
        for left,right,d in [(0,w//2,stride),(w//2,w,-stride)]:
            pose.paste(frame.crop((left,y,right,y+1)), (left+lean+d,y))
    if state==7:
        pose = pose.rotate(62, resample=Image.Resampling.BICUBIC)
    return pose


heroes = master("heroes")
for row, name in enumerate(["fire","ice","lightning","earth","wind","healer","defense"]):
    sheet = Image.new("RGBA",(96*8,96*4))
    for direction in range(4):
        figure = cut(cell(heroes,direction,row,4,7))
        if direction==0:
            # Face, hat brim and casting shoulder for the party badge.
            portrait = ImageOps.fit(figure.crop((0,0,figure.width,round(figure.height*.65))),(86,86))
            portrait.save(RAID / (name+"-portrait.webp"),quality=93)
        frame=anchored(figure,(96,96),(89,89))
        for state in range(8):
            sheet.paste(articulate(frame,state),(state*96,direction*96))
    sheet.save(PUBLIC / "characters" / (name+".png"),optimize=True)

boss=master("overlord")
sheet=Image.new("RGBA",(256*3,256*2))
for i in range(6):
    frame=anchored(cut(cell(boss,i%3,i//3,3,2)),(256,256),(250,248))
    sheet.paste(frame,(i%3*256,i//3*256))
sheet.save(RAID/"overlord.webp",lossless=True)
army=master("servants")
names=["shadow-guard","mage","soul-drainer","lava","flying-skull","ghost-wisp","eye-beast","shadow-bat","shadow"]
for i,name in enumerate(names):
    frame=anchored(cut(cell(army,i%3,i//3,3,3)),(96,96),(88,88))
    frame.save(RAID/(name+".webp"),lossless=True)

master("court").convert("RGB").save(RAID/"court.webp",quality=90)
master("icons").resize((480,480),Image.Resampling.LANCZOS).convert("RGB").save(RAID/"abilities.webp",quality=94)

# Extract painted spell motifs from the editable icon master. Rotate directional
# motifs into a common right-facing axis for the live caster-to-target vector.
icons=master("icons")
magic=Image.new("RGBA",(128*5,128))
for i,(col,row,angle) in enumerate([(1,0,135),(1,1,135),(2,2,0),(2,4,0),(3,1,0)]):
    motif=cell(icons,col,row,5,5).resize((110,110),Image.Resampling.LANCZOS)
    pixels=[]
    for red,green,blue,_ in motif.getdata():
        alpha=min(255,max(0,(max(red,green,blue)-55)*2))
        pixels.append((red,green,blue,alpha))
    motif.putdata(pixels)
    if angle: motif=motif.rotate(angle,expand=True,resample=Image.Resampling.BICUBIC)
    motif=ImageOps.contain(motif,(124,124),Image.Resampling.LANCZOS)
    magic.alpha_composite(motif,(i*128+(128-motif.width)//2,(128-motif.height)//2))
magic.save(RAID/"magic.webp",lossless=True)

# Replace only walkable stone variants in the registered tileset.
tiles=Image.open(PUBLIC/"dungeon/obsidian-stone.png").convert("RGBA")
paving=master("masonry").resize((128,128),Image.Resampling.LANCZOS)
for i in range(18):
    tile=cell(paving,i%4,(i//4)%4,4,4)
    tile=ImageEnhance.Brightness(tile).enhance(.70 if i<14 else .42)
    tiles.paste(tile,(i%(tiles.width//32)*32,i//(tiles.width//32)*32))
# Sample the same painted battlements and molten rock as the throne, using
# the logical tile IDs from tools/dungeon/tiles.mjs. Keep each collision slot.
court = master("court").resize((675,450), Image.Resampling.LANCZOS)
for i in range(22,54):
    if i < 38:
        x=111+((i-22)%4)*10
        tile=court.crop((x,26,x+44,70)).resize((32,32),Image.Resampling.LANCZOS)
    else:
        x=6+(i-38)%4
        y=248+(i-38)//4*6
        tile=court.crop((x,y,x+23,y+31)).resize((32,32),Image.Resampling.LANCZOS)
        tile=ImageEnhance.Brightness(tile).enhance(1.18)
    tiles.paste(tile,(i%16*32,i//16*32))
tiles.save(PUBLIC/"dungeon/obsidian-stone.png",optimize=True)
