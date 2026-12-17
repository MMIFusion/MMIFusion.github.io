"""Original editorial cover art. Decorative graphics, not paper figures or results."""
import html
import hashlib
import math
import re

# Keep one visual identity for an article when it appears in several reading tabs.
COVERS = {
    'd5ae588a29a7': ('prism', 'iris', 'AD-SRF', 'SEMANTIC FUSION'),
    'c17c3fc57043': ('light', 'rose', '热红外生成', 'CONTROLLABLE GENERATION'),
    '4d6cef7b3d0b': ('points', 'blue', '点云配准', 'GEOMETRY / COLOR'),
    '4b4cd2f2f694': ('layers', 'lilac', 'ResFusion', 'MEDICAL IMAGE FUSION'),
    '44644a222060': ('ribbons', 'ochre', 'MODULE', 'RESTORATION / FUSION'),
    '647318c408aa': ('frustum', 'blue', '热成像', '3D RECONSTRUCTION'),
    'e3cd5c6318a7': ('roads', 'sky', 'RGB-T', 'STEREO INERTIAL ODOMETRY'),
    '639f8a8138a4': ('connections', 'teal', 'MoveBench', 'WILDLIFE MOVEMENT'),
    'bb15984a3a4b': ('connections', 'teal', 'THCMC', 'CONTRASTIVE LEARNING'),
    '9047bd7761e6': ('layers', 'lilac', 'ME-PMA', 'MULTI-SCALE ALIGNMENT'),
    '49a25a11adfb': ('geometry', 'violet', 'Hy-CycleAlign', 'HYPERBOLIC GEOMETRY'),
    'f2da1bf49bab': ('points', 'blue', 'MGAF', 'MULTIMODAL PERCEPTION'),
    '3f0517385784': ('thermal', 'copper', 'Thermal3D-GS', 'THERMAL RECONSTRUCTION'),
    '8717e19cbb41': ('roads', 'sky', 'CausalDrive', 'CAUSAL WORLD MODEL'),
    '892ff5d355df': ('patches', 'sage', 'DA-IVIF', 'REAL-WORLD DEGRADATION'),
    'cd7dc0320b57': ('light', 'rose', 'UAVLight', 'MULTI-LIGHT RECONSTRUCTION'),
    '133edb45a35d': ('ribbons', 'ochre', 'GenRF', 'REGISTRATION / RESTORATION / FUSION'),
    'b8fff7da770b': ('frustum', 'blue', 'LIFT', 'FREE-VIEW FUSION'),
    'c0993b651443': ('prism', 'iris', 'ApexFuse', 'IMAGE FUSION'),
    '4b227afb9ef4': ('terrain', 'lilac', 'CVPR 2026', 'SPATIAL INTELLIGENCE'),
    'bed5c36209f5': ('frames', 'teal', '单目深度', 'DEPTH / TEMPORAL CONSISTENCY'),
}
E = lambda value: html.escape(str(value), quote=True)

def method_name(article):
    words = re.findall(r'[A-Za-z][A-Za-z0-9]*(?:[-–][A-Za-z0-9]+)*',article['title'])
    excluded={'INFFUS','TPAMI','TIP','TMM','IJCV','CVPR','ICCV','ECCV','NeurIPS','ICLR','ICML','AAAI','ACM','MM','Information','Fusion'}
    return next((w for w in words if w not in excluded and 3<=len(w)<=18),'MMIFUSION')

def featured_covers(articles):
    """Assign one distinct silhouette to every paper visible across the four tabs."""
    unique = {article['id']: article for article in articles}
    profiles = {key: COVERS[key] for key in unique if key in COVERS}
    used = {item[0] for item in profiles.values()}
    styles = {motif: palette for motif, palette, *_ in COVERS.values()}
    for key in sorted(unique.keys() - profiles.keys()):
        # Rank the available designs by article ID, independently of tab or card order.
        choices = styles.keys() - used
        if not choices:
            raise ValueError('Add more reading cover motifs for this many featured papers')
        motif = max(choices, key=lambda name: hashlib.sha256(f'{key}/{name}'.encode()).digest())
        article = unique[key]
        profiles[key] = (motif, styles[motif], method_name(article), 'RESEARCH / '+article['date'][:4])
        used.add(motif)
    return profiles

def artwork(motif, seed, custom=False):
    parts=[]
    if motif=='connections':
        points=[(74,65),(104,43),(132,75),(74,116),(116,139),(158,106),(202,56),(235,88),(205,133)]
        edges=[(0,1),(0,2),(0,3),(1,2),(2,3),(2,4),(2,5),(3,4),(4,5),(5,6),(5,7),(5,8),(6,7),(7,8),(6,8)]
        parts.append('<g class="art-links" stroke="var(--art-line)" stroke-width="1.2" fill="none">')
        for a,b in edges:
            x,y=points[a];u,v=points[b];parts.append(f'<path d="M{x} {y} Q{(x+u)/2} {min(y,v)-16} {u} {v}"/>')
        parts.append('</g><g class="art-float">')
        for i,(x,y) in enumerate(points):
            parts.append(f'<circle cx="{x}" cy="{y}" r="{10 if i==5 else 6}" fill="var(--art-accent)" opacity="{.55+(i%3)*.2}"/><circle cx="{x}" cy="{y}" r="{17 if i==5 else 11}" fill="none" stroke="var(--art-line)" opacity=".5"/>')
        parts.append('</g>')
    elif motif=='layers':
        for i,(x,y) in enumerate([(98,96),(112,76),(126,56)]):
            parts.append(f'<g class="art-layer" style="--layer:{i}"><path d="M{x} {y} l72 -28 64 31 -72 30Z" fill="var(--art-accent)" fill-opacity="{.10+i*.08}" stroke="var(--art-line)"/><path d="M{x} {y} v23 l64 31 72 -30V{y+3}" fill="none" stroke="var(--art-line)" opacity=".45"/>')
            for j in range(1,4):parts.append(f'<path d="M{x+16*j} {y-7*j} l64 31 M{x+18*j} {y+8.5*j} l72 -28" stroke="var(--art-line)" stroke-width=".65" opacity=".45"/>')
            parts.append('</g>')
        parts.append('<path class="art-trace" d="M85 144 L155 173 238 137" fill="none" stroke="var(--art-second)" stroke-width="2" stroke-dasharray="4 5"/>')
    elif motif=='geometry':
        parts.append('<g fill="none" stroke="var(--art-line)"><circle cx="166" cy="100" r="78" stroke-width="1.5"/>')
        for j in range(7):
            a=j*math.pi/3.5
            x,y=166+78*math.cos(a),100+78*math.sin(a)
            u,v=166+78*math.cos(a+1.55),100+78*math.sin(a+1.55)
            parts.append(f'<path d="M{x:.1f} {y:.1f} Q166 100 {u:.1f} {v:.1f}" opacity=".55"/>')
        parts.append('<path class="art-trace" d="M93 73 Q166 100 229 146 M107 150 Q166 100 197 28" stroke="var(--art-second)" stroke-width="2" stroke-dasharray="5 7"/></g><circle class="art-pulse" cx="166" cy="100" r="8" fill="var(--art-accent)"/>')
    elif motif=='points':
        parts.append('<g stroke="var(--art-line)" stroke-width=".8" fill="none" opacity=".4"><path d="M48 151 154 185 260 134M65 130 166 161 247 120M84 111 177 139 235 106M103 91 189 118 221 95M108 97 77 163M143 108 116 177M181 120 158 184M216 130 201 165"/></g>')
        for j in range(64):
            x=65+(j*37+seed%13)%175;y=55+(j*23+seed%19)%105
            parts.append(f'<circle cx="{x}" cy="{y}" r="{1.2+(j%3)*.5}" fill="var(--art-accent)" opacity="{.25+(j%4)*.18}"/>')
        parts.append('<g class="art-float" fill="var(--art-accent)" fill-opacity=".09" stroke="var(--art-line)" stroke-width="1.4"><path d="M110 81 161 64 202 85 153 104Z M110 81v55l43 23 49-19V85 M153 104v55"/></g><path class="art-trace" d="M77 160 237 111" fill="none" stroke="var(--art-second)" stroke-width="2" stroke-dasharray="5 8"/>')
    elif motif=='thermal':
        for j in range(8):
            inset=j*7
            parts.append(f'<ellipse cx="{164+j*2}" cy="100" rx="{85-inset}" ry="{66-inset*.68}" transform="rotate(-27 164 100)" fill="var(--art-accent)" fill-opacity=".025" stroke="var(--art-line)" stroke-opacity="{.25+j*.08}"/>')
        parts.append('<path d="M83 150 142 174 241 127 M142 174v-45" fill="none" stroke="var(--art-second)" opacity=".7"/><circle class="art-pulse" cx="178" cy="91" r="14" fill="var(--art-second)"/><circle cx="178" cy="91" r="29" fill="none" stroke="var(--art-second)" opacity=".6"/>')
    elif motif=='roads':
        parts.append('<g stroke="var(--art-line)" fill="none"><path d="M65 177 160 47 258 177 M104 177 160 47 219 177" stroke-width="1.3"/><path class="art-trace" d="M162 177V51" stroke-width="2" stroke-dasharray="9 8"/>')
        for y in [83,105,133,167]:parts.append(f'<path d="M{160-(y-47)*.73:.1f} {y} H{160+(y-47)*.75:.1f}" opacity=".4"/>')
        parts.append('</g><g class="art-float" fill="var(--art-accent)" fill-opacity=".16" stroke="var(--art-line)"><path d="M110 113v-23l24-13 23 10v24l-24 15Z M110 90l23 11 24-14 M133 101v25"/><path d="M190 141v-32l23-12 20 12v32l-21 14Z M190 109l22 12 21-12 M212 121v34"/></g><circle cx="161" cy="46" r="7" fill="var(--art-second)"/>')
    elif motif=='patches':
        for j in range(9):
            x=91+(j%3)*51;y=40+(j//3)*48
            parts.append(f'<g class="art-tile" style="--layer:{j%3}"><rect x="{x}" y="{y}" width="43" height="39" rx="6" fill="var(--art-accent)" fill-opacity="{.06+(j%4)*.07}" stroke="var(--art-line)"/>')
            if j%3==0:
                parts.append(f'<path d="M{x+7} {y+30} l9-12 7 8 9-17" fill="none" stroke="var(--art-second)" stroke-width="2"/>')
            elif j%3==1:
                for k in range(3):parts.append(f'<path d="M{x+9} {y+10+k*9}h25" stroke="var(--art-line)" stroke-dasharray="3 3"/>')
            else:parts.append(f'<circle cx="{x+22}" cy="{y+19}" r="10" fill="none" stroke="var(--art-second)"/><circle cx="{x+22}" cy="{y+19}" r="3" fill="var(--art-second)"/>')
            parts.append('</g>')
    elif motif=='light':
        parts.append('<g fill="none" stroke="var(--art-line)"><path d="M76 145 158 180 247 135 167 105Z M76 145V97l91-43 80 35v46 M167 54v51" opacity=".6"/><ellipse cx="169" cy="106" rx="87" ry="36" transform="rotate(-28 169 106)" stroke-dasharray="3 6"/></g>')
        for j,(x,y) in enumerate([(113,71),(223,77),(153,156)]):
            parts.append(f'<g class="art-light" style="--layer:{j}"><circle cx="{x}" cy="{y}" r="21" fill="var(--art-accent)" opacity=".10"/><circle cx="{x}" cy="{y}" r="9" fill="var(--art-second)"/><path d="M{x-29} {y}h9 M{x+20} {y}h9 M{x} {y-29}v9 M{x} {y+20}v9" stroke="var(--art-line)"/></g>')
    elif motif=='ribbons':
        # Three streams join into a single ribbon.
        for y, bend, color in [(44, 10, 'second'), (98, 142, 'accent'), (152, 198, 'line')]:
            parts.append(f'<path d="M69 {y} C120 {bend} 148 114 181 104 S224 63 252 78" stroke="var(--art-{color})" stroke-width="11" opacity=".24"/>')
            parts.append(f'<path d="M69 {y} C120 {bend} 148 114 181 104 S224 63 252 78" stroke="var(--art-{color})" stroke-width="2"/>')
            parts.append(f'<circle cx="69" cy="{y}" r="5" fill="var(--cover-bg)" stroke="var(--art-{color})" stroke-width="2"/>')
        parts.append('<circle cx="181" cy="104" r="13" fill="var(--cover-bg)" stroke="var(--art-line)"/><circle class="art-pulse" cx="181" cy="104" r="5" fill="var(--art-second)"/>')
    elif motif=='frustum':
        # A camera, a projected image plane and an arc of viewpoints.
        parts.append('<path d="M85 109 183 44 228 63 228 140 182 157Z M85 109 228 63 M85 109 182 157 M85 109 228 140" fill="var(--art-accent)" fill-opacity=".08" stroke="var(--art-line)" stroke-width="1.4"/><path d="m183 44 45 19v77l-46 17Z" fill="var(--art-accent)" fill-opacity=".16" stroke="var(--art-accent)" stroke-width="2"/><path d="m187 124 12-26 7 11 16-32v55l-35 13Z" fill="var(--art-second)" opacity=".7"/><path class="art-trace" d="M73 63 C30 121 110 190 199 176" stroke="var(--art-line)" stroke-dasharray="4 6"/><circle cx="85" cy="109" r="7" fill="var(--art-second)"/><circle cx="85" cy="109" r="15" stroke="var(--art-second)" opacity=".6"/>')
    elif motif=='prism':
        parts.append('<g stroke-linejoin="round" stroke="var(--art-line)"><path d="M70 161 126 77 170 134 203 92 253 158 176 179Z" fill="var(--art-accent)" fill-opacity=".18"/><path d="M97 149 165 35 198 119 237 148 175 171Z" fill="var(--art-accent)" fill-opacity=".64" stroke-width="1.6"/><path d="m165 35 10 136 23-52Z" fill="var(--art-second)" fill-opacity=".82"/><path d="M97 149 165 35l-23 103 33 33Z" fill="var(--cover-bg)" fill-opacity=".65"/><path d="m97 149 45-11 56-19 39 29" fill="none"/></g><circle cx="165" cy="35" r="4" fill="var(--art-second)"/>')
    elif motif=='terrain':
        def vertex(x, y):
            height = 54 * math.exp(-((x-3.2)**2+(y-2.5)**2)/3.8)
            return f'{69+x*20+y*14:.1f},{102-x*6+y*12-height:.1f}'
        for y in range(5):
            for x in range(6):
                points = ' '.join([vertex(x,y),vertex(x+1,y),vertex(x+1,y+1),vertex(x,y+1)])
                parts.append(f'<polygon points="{points}" fill="var(--art-accent)" fill-opacity="{.10+y*.07:.2f}" stroke="var(--art-line)" stroke-width="1"/>')
    elif motif=='frames':
        for j in range(3):
            x, y = 76 + j*33, 39 + j*18
            parts.append(f'<g transform="translate({x} {y})"><rect width="99" height="80" rx="5" fill="var(--cover-bg)" stroke="var(--art-line)" stroke-width="1.6"/><path d="M5 70 29 38 42 51 62 24 94 54v20H5Z" fill="var(--art-accent)" fill-opacity="{.18+j*.14}"/><path d="m5 70 24-32 13 13 20-27 32 30" stroke="var(--art-line)"/><circle cx="23" cy="20" r="7" fill="var(--art-second)"/></g>')
        parts.append('<path class="art-trace" d="M93 151 146 177h78" fill="none" stroke="var(--art-line)" stroke-dasharray="3 6"/>')
    else:
        raise ValueError(f'Unknown reading cover motif {motif!r}')
    if custom:
        # Older and future selections may reuse a motif. Give each uncurated
        # article its own visible contour and illustration angle as well.
        contour = ' '.join(f'{66+i*16},{181-2*int(digit,16)}' for i,digit in enumerate(f'{seed:012x}'))
        parts = [f'<polyline points="{contour}" fill="none" stroke="var(--art-line)" stroke-opacity=".55"/>',
                 f'<g transform="rotate({seed%25-12} 164 103)">', *parts, '</g>']
    return f'<svg class="cover-art art-{motif}" viewBox="0 0 280 210" fill="none" aria-hidden="true" focusable="false">{"".join(parts)}</svg>'

def cover(article, index, profile, record=None, context='reading'):
    motif,palette,method,caption=profile
    seed=int(article['id'],16)
    art=artwork(motif,seed,custom=article['id'] not in COVERS)
    metrics=''
    description=''
    if record:
        date=record['snapshotDate'].replace('-','.')
        cells=''.join(f'<span><strong>{record[key]:,}</strong><small>{label}</small></span>' if record.get(key) is not None else f'<span><strong>—</strong><small>{label}</small></span>' for key,label in [('reads','阅读'),('likes','点赞'),('shares','转发')])
        stat_id=f'cover-stats-{context}-{article["id"]}'
        description=f'aria-describedby="{stat_id}"'
        metrics=f'<div class="cover-engagement" id="{stat_id}"><div class="cover-counts">{cells}</div><span class="cover-stat-date">公众号统计 · {date}</span></div>'
    return f'''<a class="reading-cover editorial-cover palette-{palette}" data-cover-art="{motif}" data-cover-article="{article['id']}" href="{E(article['url'])}" target="_blank" rel="noopener noreferrer" aria-label="阅读：{E(article['title'])}" {description}><span class="cover-top">MMIFUSION / READING NOTES <span>0{index+1}</span></span><span class="cover-identity"><strong>{E(method)}</strong><small>{E(caption)}</small></span>{art}<span class="cover-topic">{E(article['topics'][0] if article['topics'] else '研究阅读')} <b>↗</b></span>{metrics}</a>'''
