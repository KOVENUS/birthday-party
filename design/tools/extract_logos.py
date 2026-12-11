# -*- coding: utf-8 -*-
"""从【Y21】LOGO脑力挑战.pptx 提取全部题目：
- 每题合成 A/B/C(可能D) 选项图 -> assets/logos/qNNN_x.png
- 对勾标记 (image34.png) 的世界坐标 -> 正确答案
- 题目编号/品类/品牌名 -> js/data-logos.js
"""
import re, os, json, glob
import xml.etree.ElementTree as ET
from PIL import Image

PPT_DIR = r'D:/Mine/birthday-party/design'
EXTRACT = r'C:/Users/yeshuyi/AppData/Local/Temp/ppt-inspect/extract'
OUT_LOGOS = r'D:/Mine/birthday-party/assets/logos'
OUT_JS = r'D:/Mine/birthday-party/js/data-logos.js'
OUT_REPORT = r'D:/Mine/birthday-party/design/tools/report.json'

NS = {
    'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}

def tag(el):
    return el.tag.split('}')[-1] if el.tag else ''

def find1(el, path):
    return el.find(path, NS)

CAT_MAP = {
    'COMMON BRANDS': '常见品牌',
    'DIET BRAND': '饮食品牌',
    'DIET BRANDS': '饮食品牌',
    'LUXURY BRAND': '奢侈品品牌',
    'LUXURY BRANDS': '奢侈品品牌',
    'CAR BRAND': '汽车品牌',
    'CAR BRANDS': '汽车品牌',
}

CHECK_IMG = 'image34.png'  # 绿色对勾

def rels_map(slide_no):
    p = os.path.join(EXTRACT, f'ppt/slides/_rels/slide{slide_no}.xml.rels')
    m = {}
    if os.path.exists(p):
        raw = open(p, encoding='utf-8').read()
        for mm in re.finditer(r'Id="(rId\d+)"[^>]*Target="([^"]+)"', raw):
            tgt = mm.group(2)
            if 'media/' in tgt:
                m[mm.group(1)] = os.path.basename(tgt)
    return m

def crop_window(l, t, r, b):
    """fillRect 内边距(100000=100%) -> 源图归一化窗口 (u0,v0,u1,v1)"""
    L, T, R, B = l / 100000.0, t / 100000.0, r / 100000.0, b / 100000.0
    span_x = 1 - R - L
    span_y = 1 - B - T
    if span_x <= 0: span_x = 1e-6
    if span_y <= 0: span_y = 1e-6
    u0 = max(0.0, -L / span_x); u1 = min(1.0, (1 - L) / span_x)
    v0 = max(0.0, -T / span_y); v1 = min(1.0, (1 - T) / span_y)
    return (u0, v0, u1, v1)

def src_rect_window(sr):
    """srcRect(裁剪图源) -> 归一化窗口"""
    l = int(sr.get('l', 0)) / 100000.0
    t = int(sr.get('t', 0)) / 100000.0
    r = int(sr.get('r', 0)) / 100000.0
    b = int(sr.get('b', 0)) / 100000.0
    return (l, t, 1 - r, 1 - b)

def collect_shapes(tree, transform=lambda x, y: (x, y)):
    """递归收集所有图片形状的世界坐标矩形、图片、裁剪窗口、z顺序"""
    out = []
    spTree = tree.find('.//p:spTree', NS)
    z = [0]

    def walk(node, tf):
        for child in list(node):
            tg = tag(child)
            if tg == 'grpSp':
                grpPr = find1(child, 'p:grpSpPr')
                xfrm = find1(grpPr, 'a:xfrm') if grpPr is not None else None
                ntf = tf
                if xfrm is not None:
                    off = find1(xfrm, 'a:off'); ext = find1(xfrm, 'a:ext')
                    chOff = find1(xfrm, 'a:chOff'); chExt = find1(xfrm, 'a:chExt')
                    if off is not None and ext is not None and chOff is not None and chExt is not None:
                        ox, oy = int(off.get('x')), int(off.get('y'))
                        cx, cy = int(ext.get('cx')), int(ext.get('cy'))
                        chx, chy = int(chOff.get('x')), int(chOff.get('y'))
                        chcx, chcy = int(chExt.get('cx')), int(chExt.get('cy'))
                        def ntf(x, y, tf=tf, ox=ox, oy=oy, cx=cx, cy=cy, chx=chx, chy=chy, chcx=chcx, chcy=chcy):
                            gx = ox + (x - chx) * cx / chcx if chcx else x
                            gy = oy + (y - chy) * cy / chcy if chcy else y
                            return tf(gx, gy)
                walk(child, ntf)
            elif tg in ('sp', 'pic'):
                z[0] += 1
                spPr = find1(child, 'p:spPr')
                if spPr is None:
                    walk(child, tf); continue
                xfrm = find1(spPr, 'a:xfrm')
                blipFill = find1(spPr, 'a:blipFill')
                if xfrm is None or blipFill is None:
                    walk(child, tf); continue
                off = find1(xfrm, 'a:off'); ext = find1(xfrm, 'a:ext')
                blip = find1(blipFill, 'a:blip')
                if off is None or ext is None or blip is None:
                    walk(child, tf); continue
                embed = blip.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed')
                ox, oy = int(off.get('x')), int(off.get('y'))
                cx, cy = int(ext.get('cx')), int(ext.get('cy'))
                X0, Y0 = tf(ox, oy)
                X1, Y1 = tf(ox + cx, oy + cy)
                # fillRect
                fr = find1(blipFill, 'a:stretch')
                l = t = r = b = 0
                if fr is not None:
                    fillRect = find1(fr, 'a:fillRect')
                    if fillRect is not None:
                        l = int(fillRect.get('l', 0)); t = int(fillRect.get('t', 0))
                        r = int(fillRect.get('r', 0)); b = int(fillRect.get('b', 0))
                u0, v0, u1, v1 = crop_window(l, t, r, b)
                srcRect = find1(blipFill, 'a:srcRect')
                if srcRect is not None:
                    su0, sv0, su1, sv1 = src_rect_window(srcRect)
                    u0, u1 = su0 + u0 * (su1 - su0), su0 + u1 * (su1 - su0)
                    v0, v1 = sv0 + v0 * (sv1 - sv0), sv0 + v1 * (sv1 - sv0)
                cNvPr = child.find('.//p:cNvPr', NS)
                out.append({
                    'id': cNvPr.get('id') if cNvPr is not None else '?',
                    'name': cNvPr.get('name') if cNvPr is not None else '',
                    'embed': embed,
                    'rect': (min(X0, X1), min(Y0, Y1), max(X0, X1), max(Y0, Y1)),
                    'win': (u0, v0, u1, v1),
                    'z': z[0],
                })
                walk(child, tf)
            else:
                walk(child, tf)

    walk(spTree, transform)
    return out

def main():
    os.makedirs(OUT_LOGOS, exist_ok=True)
    os.makedirs(os.path.dirname(OUT_REPORT), exist_ok=True)

    media_cache = {}
    def get_img(fname):
        if fname not in media_cache:
            p = os.path.join(EXTRACT, 'ppt/media', fname)
            media_cache[fname] = Image.open(p).convert('RGBA')
        return media_cache[fname]

    slides = sorted(glob.glob(os.path.join(EXTRACT, 'ppt/slides/slide*.xml')),
                    key=lambda x: int(re.search(r'slide(\d+)\.xml', x).group(1)))
    questions = []
    report = []
    seq = 0

    for f in slides:
        no = int(re.search(r'slide(\d+)\.xml', f).group(1))
        tree = ET.parse(f)
        root = tree.getroot()
        texts = [el.text or '' for el in root.iter('{http://schemas.openxmlformats.org/drawingml/2006/main}t')]
        joined = '|'.join(texts)
        m = re.search(r'NO\xb7(\d+)', joined)
        if not m:
            continue
        qno = int(m.group(1))

        # 动画形状 id（对勾是动画出现的）
        timing = ''
        t_el = root.find('.//p:timing', NS)
        spids = set()
        if t_el is not None:
            timing = ET.tostring(t_el, encoding='unicode')
            spids = set(re.findall(r'spid="(\d+)"', timing))

        rmap = rels_map(no)
        shapes = collect_shapes(tree)
        for s in shapes:
            s['media'] = rmap.get(s['embed'], '')

        # 对勾标记
        markers = [s for s in shapes if s['media'] == CHECK_IMG]
        # 选项面板：大图块，y 在题目区域（> 3,000,000），非对勾
        cands = [s for s in shapes
                 if s['media'] and s['media'] != CHECK_IMG
                 and s['rect'][1] > 3_000_000
                 and (s['rect'][2] - s['rect'][0]) > 1_500_000
                 and (s['rect'][3] - s['rect'][1]) > 1_000_000]
        cands.sort(key=lambda s: s['rect'][0])  # 按 x 排序 => A/B/C...

        # 去掉被其他更大面板包含的形状（保险）
        def contains(a, b):
            ax0, ay0, ax1, ay1 = a['rect']; bx0, by0, bx1, by1 = b['rect']
            return ax0 <= bx0 and ay0 <= by0 and ax1 >= bx1 and ay1 >= by1
        cands = [c for c in cands if not any(o is not c and contains(o, c) and
                 (o['rect'][2]-o['rect'][0])*(o['rect'][3]-o['rect'][1]) >
                 (c['rect'][2]-c['rect'][0])*(c['rect'][3]-c['rect'][1]) for o in cands)]
        # 同尺寸 && x 不同 => 一组；取最大的一组数量
        if len(cands) > 4:
            # 按尺寸聚类，保留数量最多且 >= 2 的尺寸组
            from collections import defaultdict
            g = defaultdict(list)
            for c in cands:
                w = c['rect'][2] - c['rect'][0]; h = c['rect'][3] - c['rect'][1]
                g[(round(w / 10000), round(h / 10000))].append(c)
            best = max(g.values(), key=len)
            if len(best) >= 2:
                cands = sorted(best, key=lambda s: s['rect'][0])

        if not markers or len(cands) < 2:
            report.append({'slide': no, 'qno': qno, 'error': f'marker={len(markers)} options={len(cands)}'})
            continue

        marker = markers[0]
        mcx = (marker['rect'][0] + marker['rect'][2]) / 2
        # 答案 = 包含 marker 中心 x 的面板，否则最近
        answer = -1
        dists = []
        for i, c in enumerate(cands):
            x0, x1 = c['rect'][0], c['rect'][2]
            center = (x0 + x1) / 2
            d = 0 if x0 <= mcx <= x1 else min(abs(mcx - x0), abs(mcx - x1))
            dists.append((d, i))
        dists.sort()
        answer = dists[0][1]
        margin = dists[1][0] - dists[0][0] if len(dists) > 1 else 0

        # 品牌/品类文本
        brand_parts = []
        for t in texts:
            t = t.strip()
            if not t: continue
            if t in ('哪个是', '的正确LOGO？', '的正确LOGO?', '（点击显示答案）', '点击显示答案'): continue
            if re.match(r'^NO\xb7', t): continue
            if re.match(r'^\d+:\d+$', t): continue
            if t in ('COMMON BRANDS', 'DIET BRAND', 'LUXURY BRAND', 'CAR BRAND',
                     'COMMON BRANDS', 'DIET BRAND', 'LUXURY BRANDS', 'CAR BRANDS'):
                continue
            if re.search(r'[\u4e00-\u9fff]', t):
                brand_parts.append(t)
        all_text = ''.join(texts)
        mb = re.search(r'哪个是(.*?)的正确LOGO', all_text)
        if mb:
            brand = re.sub(r'\s+', '', mb.group(1))
        else:
            brand = ''.join(brand_parts).replace('哪个是', '').replace('的正确LOGO？', '').replace('的正确LOGO', '').strip()

        cat_en = ''
        for t in texts:
            tt = t.strip().upper()
            if tt in CAT_MAP:
                cat_en = tt; break
        cat_cn = CAT_MAP.get(cat_en, cat_en)
        if not cat_cn:
            # 个别页品类文本框缺失时按页码区间推断
            if 5 <= no <= 34: cat_cn = '常见品牌'
            elif 36 <= no <= 65: cat_cn = '饮食品牌'
            elif 67 <= no <= 96: cat_cn = '奢侈品品牌'
            elif 98 <= no <= 127: cat_cn = '汽车品牌'

        # 渲染每个选项
        seq += 1
        opt_files = []
        for i, c in enumerate(cands):
            letter = 'abcdefgh'[i]
            fn = 'q%03d_%s.png' % (seq, letter)
            render_option(c, shapes, get_img, os.path.join(OUT_LOGOS, fn))
            opt_files.append('assets/logos/' + fn)

        questions.append({
            'no': qno,
            'category': cat_cn,
            'brand': brand,
            'options': opt_files,
            'answer': answer,
        })
        report.append({'slide': no, 'qno': qno, 'seq': seq, 'brand': brand,
                       'options': len(cands), 'answer': 'ABCD'[answer],
                       'margin': round(margin), 'marker_center': round(mcx)})

    # 输出 JS
    with open(OUT_JS, 'w', encoding='utf-8') as f:
        f.write('/* 自动生成：从 PPT 提取的 Logo 题库（%d 题） */\n' % len(questions))
        f.write('window.LOGO_QUESTIONS = ')
        json.dump(questions, f, ensure_ascii=False, indent=1)
        f.write(';\n')

    with open(OUT_REPORT, 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)

    errs = [r for r in report if 'error' in r]
    print('questions:', len(questions), 'errors:', len(errs))
    for r in errs[:20]:
        print('ERR', r)
    # 答案分布
    from collections import Counter
    print('answer dist:', Counter('ABCD'[q['answer']] for q in questions))
    print('option count dist:', Counter(len(q['options']) for q in questions))

def render_option(opt, shapes, get_img, out_path):
    x0, y0, x1, y1 = opt['rect']
    W = 420
    H = max(1, round(W * (y1 - y0) / (x1 - x0)))
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    # 与本面板相交的所有图片形状（按 z 顺序绘制）
    for s in sorted(shapes, key=lambda s: s['z']):
        # 关键：对勾是「点击显示答案」才出现的动画层，绝不能渲染进选项图，否则会泄露答案
        if s['media'] == CHECK_IMG:
            continue
        sx0, sy0, sx1, sy1 = s['rect']
        ix0, iy0 = max(x0, sx0), max(y0, sy0)
        ix1, iy1 = min(x1, sx1), min(y1, sy1)
        if ix1 <= ix0 or iy1 <= iy0:
            continue
        if not s['media']:
            continue
        try:
            img = get_img(s['media'])
        except Exception:
            continue
        iw, ih = img.size
        u0, v0, u1, v1 = s['win']
        # 交叉区域在该形状内部的相对位置
        fx0 = (ix0 - sx0) / (sx1 - sx0); fx1 = (ix1 - sx0) / (sx1 - sx0)
        fy0 = (iy0 - sy0) / (sy1 - sy0); fy1 = (iy1 - sy0) / (sy1 - sy0)
        uu0 = (u0 + fx0 * (u1 - u0)) * iw
        uu1 = (u0 + fx1 * (u1 - u0)) * iw
        vv0 = (v0 + fy0 * (v1 - v0)) * ih
        vv1 = (v0 + fy1 * (v1 - v0)) * ih
        box = (max(0, round(uu0)), max(0, round(vv0)), min(iw, round(uu1)), min(ih, round(vv1)))
        if box[2] <= box[0] or box[3] <= box[1]:
            continue
        try:
            piece = img.crop(box)
        except Exception:
            continue
        # 目标像素
        dx0 = round((ix0 - x0) / (x1 - x0) * W); dx1 = round((ix1 - x0) / (x1 - x0) * W)
        dy0 = round((iy0 - y0) / (y1 - y0) * H); dy1 = round((iy1 - y0) / (y1 - y0) * H)
        dw, dh = max(1, dx1 - dx0), max(1, dy1 - dy0)
        piece = piece.resize((dw, dh), Image.LANCZOS)
        canvas.alpha_composite(piece, (dx0, dy0))
    canvas.save(out_path)

if __name__ == '__main__':
    main()