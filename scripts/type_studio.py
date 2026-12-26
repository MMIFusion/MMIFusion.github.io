"""The paper-figure type specimens belong to the palette library only."""
from hashlib import sha256
from pathlib import Path

SAMPLES = [('zh', '中文', '多模态信息融合'), ('en', '英文', 'MMIFusion'), ('num', '数字', '5201314')]

ICONS = {
    'pin': '<path d="m14 3 7 7-3 1-4 4-.5 5-9.5-9.5L9 10l4-4ZM9 15l-6 6"/>',
    'copy': '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',
    'reset': '<path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1.7 8"/>',
    'expand': '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
    'prev': '<path d="M21 12H3m7-7-7 7 7 7"/>',
    'next': '<path d="M3 12h18m-7-7 7 7-7 7"/>',
}


def icon(name):
    return f'<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>'


def specimen(letter):
    fields = ''.join(f'<label><span>{label[0]}</span><b aria-hidden="true"></b><select data-type-face="{key}" aria-label="{letter} 卡{label}字体"><option>选择字体</option></select></label>' for key, label, _ in SAMPLES)
    texts = ''.join(f'<div data-type-line="{key}"><span>{value}</span></div>' for key, _, value in SAMPLES)
    return f'''<article class="type-card" aria-label="字卡 {letter}">
<div class="type-art"><div class="type-top"><span>{letter}</span><i aria-hidden="true"></i>
<button type="button" data-type-pin title="固定这张字卡" aria-label="固定字卡 {letter}" aria-pressed="false">{icon('pin')}</button>
<button type="button" data-type-copy aria-label="复制字卡 {letter} 的字体搭配" title="复制字体搭配">{icon('copy')}</button></div>
<div class="type-lines">{texts}</div>
<button type="button" class="type-retry" hidden>加载失败，点击重试</button></div>
<div class="type-faces">{fields}</div></article>'''


def studio():
    controls = ''.join(f'<label><span>{label}</span><input data-type-input="{key}" type="text" value="{value}" placeholder="{label}" aria-label="{label}示例" autocomplete="off" spellcheck="false" maxlength="32"></label>' for key, label, value in SAMPLES)
    modes = ''.join(
        f'<button type="button" data-type-mode="{key}" aria-label="{label}" aria-pressed="{str(key=="pair").lower()}">'
        f'{label.removesuffix("对比")}{"<span>对比</span>" if label.endswith("对比") else ""}</button>'
        for key, label in [('pair', '论文常用'), ('comic', '动漫体'), ('zh', '中文对比'), ('en', '英文对比'), ('num', '数字对比')]
    )
    sizes = ''.join(f'<option value="{size}"{" selected" if size==20 else ""}>{size} pt</option>' for size in [7, 8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36])
    catalog = 'assets/typefaces/catalog.json'
    version = sha256((Path(__file__).resolve().parents[1]/catalog).read_bytes()).hexdigest()[:12]
    return f'''<section id="font-studio" class="wrap type-studio" inert aria-labelledby="font-studio-title" data-type-catalog="{catalog}?v={version}">
<h2 id="font-studio-title">论文字体试排</h2>
<div class="type-modes" role="group" aria-label="字体对比方式">{modes}</div>
<div class="type-inputs">{controls}</div>
<div class="type-format"><div class="type-adjust">
<label><select data-type-size aria-label="试排字号">{sizes}</select></label>
<button type="button" data-type-bold aria-pressed="false" aria-label="模拟粗体" title="模拟粗体">B</button>
<button type="button" data-type-italic aria-pressed="false" aria-label="模拟斜体" title="模拟斜体">I</button></div>
<button type="button" data-type-reset title="恢复默认示例和字体" aria-label="重置字体试排">{icon('reset')}<span>重置</span></button></div>
<div class="type-deck">{''.join(specimen(letter) for letter in 'ABCD')}</div>
<div class="type-foot"><button type="button" data-type-view aria-haspopup="dialog" title="按所选字号对比，不缩放">{icon('expand')}白底对比</button>
<div class="type-status" role="status" aria-live="polite">正在准备字体…</div>
<div class="type-arrows"><span data-type-page></span>
<button type="button" data-type-step="-1" aria-label="上一组字体">{icon('prev')}</button>
<button type="button" data-type-step="1" aria-label="下一组字体">{icon('next')}</button></div></div>
<dialog class="type-proof" aria-labelledby="type-proof-title">
<header><h3 id="type-proof-title">白底对比</h3><select aria-label="对比字号">{sizes}</select>
<button type="button" aria-label="关闭白底对比" autofocus>×</button></header>
<div class="type-proof-list"></div></dialog>
</section>'''
