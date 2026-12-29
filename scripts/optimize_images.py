#!/usr/bin/env python3
"""Optional maintenance step: derive display assets without modifying originals.

Requires Pillow. Normal builds and CI use the checked-in derivatives/manifest.
Original images remain available. QR previews preserve every pixel at native resolution.
"""
import hashlib
import io
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT/'assets/previews'

def add_qr_previews(manifest):
    for original in sorted((ROOT/'assets/qr').glob('*.png')):
        with Image.open(original) as source:
            image = source.convert('RGBA')
        data = io.BytesIO()
        image.save(data, 'WEBP', lossless=True, method=6, exact=True)
        payload = data.getvalue()
        # In particular, keep every module and the quiet zone intact.
        with Image.open(io.BytesIO(payload)) as decoded:
            assert decoded.size == image.size and decoded.convert('RGBA').tobytes() == image.tobytes()
        target = DEST/(hashlib.sha256(payload).hexdigest()[:16]+'.webp')
        target.write_bytes(payload)
        manifest[str(original.relative_to(ROOT))] = {
            'src': str(target.relative_to(ROOT)), 'width': image.width, 'height': image.height,
            'sha256': hashlib.sha256(original.read_bytes()).hexdigest()
        }

def main():
    DEST.mkdir(exist_ok=True)
    sources = {image['src'] for item in json.loads((ROOT/'data/datasets.json').read_text()) for image in item['images'][:1]}
    sources.update(str(p.relative_to(ROOT)) for p in (ROOT/'assets/datasets').glob('*') if p.suffix.lower() in ('.png','.jpg','.jpeg'))
    sources.add('assets/avatar.png')
    # 只编译页面实际使用的头像，原文件保留。为高分屏预留约 3 倍显示尺寸。
    accounts = json.loads((ROOT/'data/community.json').read_text())['recommendedAccounts']
    portraits = {'assets/alliance/xbotics.png':360, 'assets/alliance/vln.jpg':360}
    portraits.update({'assets/recommended-accounts/'+row['avatar']:288 for row in accounts})
    sources.update(portraits)
    manifest = {}
    for source in sorted(sources):
        path = ROOT/source
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        avatar = source == 'assets/avatar.png'
        image = ImageOps.exif_transpose(Image.open(path)).convert('RGBA')
        limit = portraits.get(source)
        size = (limit,limit) if limit else (200,200) if avatar else (960,640)
        image.thumbnail(size,Image.Resampling.LANCZOS)
        encoded = io.BytesIO()
        lossless = avatar or (source in portraits and path.suffix.lower()=='.png')
        image.save(encoded,format='WEBP',lossless=lossless,quality=90 if limit else 86,method=6)
        if limit and encoded.tell()>=path.stat().st_size:
            continue
        target = DEST/(hashlib.sha256(encoded.getvalue()).hexdigest()[:16]+'.webp')
        target.write_bytes(encoded.getvalue())
        manifest[source] = {'src':str(target.relative_to(ROOT)),'width':image.width,'height':image.height,'sha256':digest}
        if avatar:
            icon = image.copy();icon.thumbnail((64,64),Image.Resampling.LANCZOS)
            icon.save(ROOT/'assets/favicon.png',optimize=True)
            apple = image.copy();apple.thumbnail((180,180),Image.Resampling.LANCZOS)
            apple.save(ROOT/'assets/apple-touch-icon.png',optimize=True)
    add_qr_previews(manifest)
    (ROOT/'data/image-previews.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    before = sum((ROOT/p).stat().st_size for p in manifest)
    after = sum((ROOT/p['src']).stat().st_size for p in manifest.values())
    print(f'{len(manifest)} previews: {before:,} -> {after:,} bytes; all original files unchanged.')

if __name__ == '__main__':
    main()
