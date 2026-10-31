"""User-authorized source restoration and bounded, reviewed background masks.

Never overwrites sources or an output directory. Does not repaint RGB, fit each
silhouette, or apply the retired global lower-body color deletion rule.
"""
import argparse
from collections import deque
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]


def digest(file):
    return hashlib.sha256(Path(file).read_bytes()).hexdigest()


def background_mask(image, recipe):
    """Flood only from explicit background seeds inside the reviewed region."""
    rgba = np.asarray(image)
    rgb = rgba[:, :, :3].astype(np.int16)
    high, low = rgb.max(axis=2), rgb.min(axis=2)
    allowed = Image.new('1', image.size)
    ImageDraw.Draw(allowed).polygon(recipe['region'], fill=1)
    allowed = np.asarray(allowed).copy()
    protected = Image.new('1', image.size)
    for polygon in recipe.get('protect', []):
        ImageDraw.Draw(protected).polygon(polygon, fill=1)
    candidate = allowed & ~np.asarray(protected) & (rgba[:, :, 3] > 0)
    candidate &= (low >= recipe.get('min_channel', 60)) & (high - low <= recipe.get('max_chroma', 24))
    mask = np.zeros(candidate.shape, dtype=bool)
    width, height = image.size
    queue = deque()
    for x, y in recipe['seeds']:
        if not (0 <= x < width and 0 <= y < height and candidate[y, x]):
            raise ValueError(f"Background seed {(x, y)} is not a candidate")
        queue.append((x, y))
    while queue:
        x, y = queue.popleft()
        if x < 0 or y < 0 or x >= width or y >= height or mask[y, x] or not candidate[y, x]:
            continue
        mask[y, x] = True
        queue.extend(((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)))
    return mask


def prepare(image, recipe):
    if image.mode != 'RGBA':
        raise ValueError('Source must be RGBA; source-sheet extraction requires its own reviewed recipe')
    rgba = np.asarray(image).copy()
    mask = background_mask(image, recipe)
    # Only an explicitly enabled, at-most-2px exterior band. Never flood into hair/clothes.
    radius = recipe.get('exterior_white_band', 0)
    if radius not in [0, 1, 2]:
        raise ValueError('Exterior band must be 0, 1 or 2 source pixels')
    if radius:
        exterior = Image.fromarray(np.uint8(rgba[:, :, 3] == 0) * 255)
        near = np.asarray(exterior.filter(ImageFilter.MaxFilter(radius * 2 + 1))) > 0
        rgb = rgba[:, :, :3].astype(np.int16)
        mask |= near & (rgb.min(axis=2) >= 225) & (rgb.max(axis=2) - rgb.min(axis=2) <= 24)
    for x, y in recipe.get('preserve_points', []):
        if mask[y, x]:
            raise ValueError(f'Protected character checkpoint would be erased: {(x,y)}')
    rgba[mask, 3] = 0
    # RGB is retained even under removed alpha, so the mask remains reversible.
    restored = Image.fromarray(rgba)
    scale = recipe.get('scale', 1)
    if not 0.5 <= scale <= 2:
        raise ValueError('Unexpected fixed source-sheet scale')
    if scale != 1:
        restored = restored.resize((round(image.width*scale),round(image.height*scale)), Image.Resampling.LANCZOS)
    offset = recipe.get('offset', [0, 0])
    if len(offset) != 2 or not all(type(value) is int for value in offset):
        raise ValueError('Translation must use integer pixels')
    output = Image.new('RGBA', tuple(recipe.get('canvas', image.size)))
    bounds = restored.getbbox()
    if bounds and (bounds[0]+offset[0]<0 or bounds[1]+offset[1]<0 or
                   bounds[2]+offset[0]>output.width or bounds[3]+offset[1]>output.height):
        raise ValueError('Translation would clip nontransparent source pixels')
    output.paste(restored, tuple(offset))  # integer translation only, no resampling
    return output, Image.fromarray(np.uint8(mask) * 255)


def contact(rows, out, group):
    width = 4 * 360
    sheet = Image.new('RGB', (width, len(rows) * 350), '#182337')
    draw = ImageDraw.Draw(sheet)
    for row, (name, source, old, restored, mask) in enumerate(rows):
        for col, (label, img) in enumerate([('SOURCE',source),('BEFORE',old),('RESTORED',restored),('REMOVAL MASK',mask.convert('RGBA'))]):
            x, y = col * 360, row * 350
            draw.text((x + 8, y + 8), f'{name} / {label}', fill='#a9e6e4')
            preview = img.copy()
            preview.thumbnail((320, 320), Image.Resampling.LANCZOS)
            if label != 'REMOVAL MASK':
                bg=Image.new('RGBA',preview.size,'#51224b')
                bg.alpha_composite(preview)
                preview=bg
            sheet.paste(preview.convert('RGB'), (x + 20, y + 28))
    sheet.save(out / f'{group}_review.png')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--recipes',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    recipes=json.loads(args.recipes.read_text(encoding='utf-8'))
    names=[r['name'] for r in recipes]
    if len(names)!=len(set(names)):
        raise ValueError('Duplicate output filenames')
    args.out.mkdir(parents=True,exist_ok=False)
    (args.out/'frames').mkdir()
    (args.out/'masks').mkdir()
    (args.out/'sources').mkdir()
    report={'recipeHash':digest(args.recipes),'scriptHash':digest(__file__),'scope':'RGB-preserving source restoration and reviewed background masks','items':[]}
    groups={}
    for recipe in recipes:
        source=ROOT/recipe['source']
        if digest(source)!=recipe['sha256']:
            raise ValueError(f'Source hash mismatch: {source}')
        image=Image.open(source).convert('RGBA')
        if recipe.get('crop'):
            x0,y0,x1,y1=recipe['crop']
            if not (0<=x0<x1<=image.width and 0<=y0<y1<=image.height):
                raise ValueError('Source crop is out of bounds')
            image=image.crop(tuple(recipe['crop']))
        restored,mask=prepare(image,recipe)
        name=recipe['name']
        if Path(name).name!=name or not name.endswith('.png'):
            raise ValueError('Unsafe output filename')
        # Source and mask remain available alongside every output.
        (args.out/'sources'/name).write_bytes(source.read_bytes())
        restored.save(args.out/'frames'/name)
        mask.save(args.out/'masks'/name)
        old=Image.open(ROOT/recipe['before']).convert('RGBA') if recipe.get('before') else image
        report['items'].append({**recipe,'outputHash':digest(args.out/'frames'/name),'maskHash':digest(args.out/'masks'/name),
            'removedPixels':int(np.count_nonzero(np.asarray(mask))), 'preserveCheckpoints':len(recipe.get('preserve_points',[]))})
        groups.setdefault(recipe.get('group','sprites'),[]).append((name,image,old,restored,mask))
    for group,rows in groups.items():
        contact(rows,args.out,group)
    (args.out/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'out':str(args.out),'frames':len(report['items'])}))


if __name__=='__main__':
    main()
