# BDF pixel font -> WOFF2: each run of pixels in a row is a rectangle
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
src, dst, family = sys.argv[1:4]
U = 64
glyphs, asc, desc, cur, bm = {}, 0, 0, None, None
for line in open(src, encoding='latin-1'):
    p = line.split()
    if not p: continue
    if p[0] == 'FONT_ASCENT': asc = int(p[1])
    elif p[0] == 'FONT_DESCENT': desc = int(p[1])
    elif p[0] == 'ENCODING': cur = {'code': int(p[1]), 'rows': []}
    elif p[0] == 'DWIDTH': cur['adv'] = int(p[1])
    elif p[0] == 'BBX': cur['bbx'] = list(map(int, p[1:5]))
    elif p[0] == 'BITMAP': bm = True
    elif p[0] == 'ENDCHAR': glyphs[cur['code']] = cur; bm = None
    elif bm: cur['rows'].append(p[0])
order, cmap, tt, met = ['.notdef'], {}, {}, {}
pen = TTGlyphPen(None); tt['.notdef'] = pen.glyph(); met['.notdef'] = (4 * U, 0)
for code, g in sorted(glyphs.items()):
    name = f'u{code:04X}'; order.append(name); cmap[code] = name
    w, h, xo, yo = g['bbx']; pen = TTGlyphPen(None)
    for r, row in enumerate(g['rows']):
        bits = bin(int(row, 16))[2:].zfill(len(row) * 4)[:w]; y = (yo + h - 1 - r) * U; x = 0
        while x < w:
            if bits[x] == '1':
                e = x
                while e < w and bits[e] == '1': e += 1
                a, b = (xo + x) * U, (xo + e) * U
                pen.moveTo((a, y)); pen.lineTo((a, y + U)); pen.lineTo((b, y + U)); pen.lineTo((b, y)); pen.closePath(); x = e
            else: x += 1
    tt[name] = pen.glyph(); met[name] = (g['adv'] * U, 0)
fb = FontBuilder((asc + desc) * U, isTTF=True)
fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(tt)
met = {n: (a, getattr(tt[n], 'xMin', 0) or 0) for n, (a, _) in met.items()}
fb.setupHorizontalMetrics(met); fb.setupHorizontalHeader(ascent=asc * U, descent=-desc * U)
fb.setupNameTable({'familyName': family, 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=asc * U, sTypoDescender=-desc * U, usWinAscent=asc * U, usWinDescent=desc * U); fb.setupPost()
fb.font.flavor = 'woff2'; fb.save(dst); print(dst, len(glyphs), 'em', asc + desc)
