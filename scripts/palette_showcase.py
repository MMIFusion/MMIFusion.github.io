"""Shared exhibition of the community's paper figure palette studies."""

# On a failed script request keep native images and scrolling, even when the
# preload scanner reports the error before the gallery markup has been parsed.
ASSETS = '''<link rel="stylesheet" href="assets/palette-gallery.css"><script defer src="assets/palette-gallery.js" onerror="const show=()=>document.querySelectorAll('.palette-gallery-stage template').forEach(t=>t.replaceWith(t.content));if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show()"></script>'''

# Order the opening quartet by visual contrast. Dimensions preserve the complete posters.
POSTERS = [
    ('01', 683, '豆绿与奶黄', '#9AB899', '#F9E9A3', '#D8D0F0'),
    ('08', 683, '六色光谱', '#86509D', '#5FBFE5', '#64CD7A'),
    ('11', 682, '橘红与冰蓝', '#F86400', '#C7E8EF', '#B09AC0'),
    ('10', 683, '靛蓝与灰绿', '#295788', '#698868', '#98B8B7'),
    ('02', 682, '朱红与湖蓝', '#F84840', '#70C8F0', '#F8B058'),
    ('07', 683, '藤紫与琥珀', '#795191', '#F4C09D', '#9ACBC2'),
    ('04', 633, '薄荷与烟粉', '#AACFC2', '#F4B3B7', '#A4CFE2'),
    ('09', 683, '冰青与奶油', '#BBE9E7', '#FFF7CC', '#EFE4FA'),
    ('03', 682, '湖青与珊瑚', '#0099B7', '#EF8071', '#F9D05C'),
    ('06', 683, '粉蜡六色', '#FBDADC', '#CBE9BB', '#B49ACC'),
    ('05', 714, '鹅黄与草绿', '#FCE289', '#BBDAA4', '#B0CEE9'),
]


def showcase(*, link_to_library=True):
    cards = []
    for number, height, name, a, b, c in POSTERS:
        shades = f'style="--shade-a:{a};--shade-b:{b};--shade-c:{c}"'
        image = f'<img src="assets/palette-gallery/{number}.webp" srcset="assets/palette-gallery/{number}-208.webp 208w, assets/palette-gallery/{number}-384.webp 384w, assets/palette-gallery/{number}.webp 512w" sizes="(max-width: 600px) 194px, (max-width: 920px) 140px, 190px" width="512" height="{height}" loading="lazy" alt="{name}的论文插图与配色拆解">'
        poster = f'<span class="palette-gallery-stage"><template>{image}</template><noscript>{image}</noscript></span>'
        if link_to_library:
            cards.append(f'''<a class="palette-gallery-card" href="palettes.html" aria-label="{name}，进入配色模板" {shades}>
{poster}
<span class="palette-gallery-caption"><strong>{name}</strong><span class="palette-gallery-chips" aria-hidden="true"><i></i><i></i><i></i></span></span></a>''')
        else:
            values = ''.join(f'<code style="--chip:{color}">{color}</code>' for color in (a, b, c))
            cards.append(f'''<figure class="palette-gallery-card" {shades}>{poster}
<figcaption class="palette-gallery-legend"><strong>{name}</strong><span class="palette-gallery-values">{values}</span></figcaption></figure>''')
    title = '配色模板' if link_to_library else '论文配色图廊'
    more = '<a href="palettes.html">进入配色模板 ↗</a>' if link_to_library else ''
    rail_access = '' if link_to_library else ' tabindex="0" role="group" aria-labelledby="palette-showcase-title"'
    return f'''<section class="wrap palette-showcase" id="palette-showcase" aria-labelledby="palette-showcase-title">
<div class="palette-gallery-head"><div><h2 id="palette-showcase-title">{title}</h2><p>从 {len(cards)} 张论文配色拆解里，找下一幅模型图的灵感。</p></div>
<div class="palette-gallery-controls" hidden><button type="button" data-gallery-prev aria-controls="palette-gallery-track" aria-label="向前浏览配色">←</button><button type="button" data-gallery-next aria-controls="palette-gallery-track" aria-label="向后浏览配色">→</button></div></div>
<div class="palette-gallery-track" id="palette-gallery-track"{rail_access}><div class="palette-gallery-runway"><div class="palette-gallery-strip">{''.join(cards)}</div></div></div>
<div class="palette-gallery-foot"><span><span class="palette-gallery-auto-hint">悬停连续滑动 · 移开暂停</span><span class="palette-gallery-touch-hint">左右滑动浏览</span><span class="palette-gallery-static-hint">横向浏览配色</span></span><button type="button" data-gallery-retry hidden>重试海报</button>{more}</div></section>'''
