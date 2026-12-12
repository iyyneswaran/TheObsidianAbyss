"""Copy approved-for-integration candidate sheets; extract matching UI portraits."""
from pathlib import Path
from PIL import Image
from shutil import copyfile
root=Path(__file__).resolve().parents[2]
public=root/'apps/web/public/assets'
out=public/'wizards-v2'
out.mkdir(exist_ok=True)
for name in ['fire','ice','lightning','earth','wind','healer','defense']:
    source=public/'pixel-proof'/f'{name}.png'
    sheet=Image.open(source)
    assert sheet.size==(1536,640), (name,sheet.size)
    copyfile(source,out/f'{name}.png')
    sheet.crop((24,8,104,88)).save(out/f'{name}-portrait.png')
print('Published 7 sheets and 7 matching portraits.')
