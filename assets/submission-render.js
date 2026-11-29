/* Shared article renderer for the preview, the clipboard and downloaded manuscripts. */
(() => {
  'use strict';
  const vendor = new URL('submission-vendor/', document.currentScript.src);
  const themes = {
    journal: {ink:'#202d42', accent:'#245990', pale:'#edf4fa', line:'#b4cbdf', heading:'sans-serif'},
    ink: {ink:'#292721', accent:'#735443', pale:'#f5f1ec', line:'#cfc2b5', heading:'"Songti SC","Noto Serif CJK SC",serif'},
    forest: {ink:'#243930', accent:'#246550', pale:'#edf5ef', line:'#a8c9b5', heading:'sans-serif'},
    iris: {ink:'#342f40', accent:'#6746a0', pale:'#f3eef9', line:'#c9bcdd', heading:'"Songti SC","Noto Serif CJK SC",serif', motif:'underline'},
    vermilion: {ink:'#3c2e2c', accent:'#923e35', pale:'#fcf1ed', line:'#dcb8ab', heading:'"Songti SC","Noto Serif CJK SC",serif', motif:'double'},
    ocean: {ink:'#253841', accent:'#146676', pale:'#edf6f7', line:'#a5cbd1', heading:'sans-serif', motif:'band'},
    amber: {ink:'#3b3329', accent:'#815311', pale:'#fbf4df', line:'#d8c48d', heading:'sans-serif', motif:'rule'}
  };
  const blockTags = new Set('address article aside blockquote dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section table ul'.split(' '));
  const contentTags = new Set('a abbr article b blockquote br caption code dd del div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img kbd li mark ol p pre s section small span strong sub sup table tbody td th thead tr u ul'.split(' '));
  const omit = new Set('applet audio base button canvas embed fieldset form frame frameset head iframe input link meta noscript object option picture-script script select source style template textarea track video'.split(' '));
  const rasterPrefix = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;
  const https = (value) => {
    try { const url=new URL(value); return url.protocol==='https:'&&!url.username&&!url.password ? url.href : ''; }
    catch { return ''; }
  };
  function wechatImageUrl(raw) {
    if(typeof raw!=='string')return '';
    try{
      const url=new URL(raw);
      if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.port||!/^mmbiz(?:\d*\.(?:qpic|qlogo)|-qpic\.qpic)\.cn$/i.test(url.hostname))return '';
      url.protocol='https:';return url.href;
    }catch{return '';}
  }
  const safeImage = (raw, trustedLocal=false) => {
    if (!raw) return '';
    const value=String(raw).trim();
    if (rasterPrefix.test(value)) return value;
    if (trustedLocal && value.startsWith('blob:') && new URL(value).origin===location.origin) return value;
    const normalized=value.replace(/^\/\//,'https://');
    const remote=wechatImageUrl(normalized)||https(normalized);
    if (remote) return remote;
    if(trustedLocal && !value.startsWith('#')) {
      try {
        const parsed=new URL(value,document.baseURI);
        if(/^https?:$/.test(parsed.protocol) && parsed.origin===location.origin) return parsed.href;
      } catch {}
    }
    return '';
  };

  const isEscaped=(s,i)=>{let n=0;while(i>n && s[i-n-1]==='\\')n++;return n%2===1;};
  function endAt(s,term,start) {
      for(let i=s.indexOf(term,start);i!==-1;i=s.indexOf(term,i+1)) {
        if (!isEscaped(s,i)) return i;
      }
      return -1;
    }
  function mathAt(src,pos) {
      const delimiter=src.startsWith('\\(',pos) ? ['\\(','\\)',false] : src.startsWith('\\[',pos) ? ['\\[','\\]',true]
        : src.startsWith('$$',pos) ? ['$$','$$',true] : src[pos]==='$' ? ['$','$',false] : null;
      if(!delimiter) return false;
      const [open,close,display]=delimiter,begin=pos+open.length;
      if(open==='$' && /\s/.test(src[begin]||' ')) return false;
      const end=endAt(src,close,begin);
      if(end<0)return false;
      const tex=src.slice(begin,end);
      if(!display && tex.includes('\n'))return false;
      // An unmatched currency sign must not jump across a price, a code span
      // or the opening delimiter of the next real formula.
      if(open==='$' && (!tex || /\s/.test(tex.at(-1)) || /\d/.test(src[end+1]||'') || tex.includes('`')))return false;
      return {tex, display, next:end+close.length};
    }
  // Parse math as a token so Markdown emphasis and escaping do not alter TeX.
  let markdown;
  function parser() {
    if (markdown) return markdown;
    if (!window.markdownit) throw Error('Markdown 排版组件未加载，请刷新后重试。');
    const md=new window.markdownit({html:true,linkify:true,breaks:true,typographer:false});
    // References to a locally imported image may be associated by the caller.
    const originalLink=md.validateLink.bind(md);
    md.validateLink=s=>/^(?:asset|attachment):\/\//i.test(s) || originalLink(s);
    function inline(state,silent) {
      const found=mathAt(state.src,state.pos);
      if(!found)return false;
      if(!silent){const token=state.push('submission_math','',0);token.content=found.tex;token.meta={display:found.display};}
      state.pos=found.next;return true;
    }
    function block(state,line,last,silent) {
      if (state.sCount[line]-state.blkIndent>=4) return false;
      const read=i=>state.src.slice(state.bMarks[i]+state.tShift[i],state.eMarks[i]);
      const first=read(line), env=first.match(/^\\begin\{((?:align|alignat|gather|equation|multline)\*?)\}/);
      const open=first.startsWith('$$')?'$$':first.startsWith('\\[')?'\\[':env?.[0];
      if(!open) return false;
      const close=open==='$$'?'$$':open==='\\['?'\\]':'\\end{'+env[1]+'}';
      let i=line,chunk=env?first:first.slice(open.length);
      const lines=[];
      while(i<last) {
        const k=endAt(chunk,close,env&&i===line ? open.length : 0);
        if(k!==-1) {
          if(chunk.slice(k+close.length).trim()) return false;
          lines.push(chunk.slice(0,k+(env?close.length:0)));
          if(silent) return true;
          const t=state.push('submission_math','',0);t.content=lines.join('\n').trim();t.meta={display:true};t.map=[line,i+1];
          state.line=i+1;return true;
        }
        lines.push(chunk);i++;if(i<last)chunk=read(i);
      }
      return false;
    }
    md.inline.ruler.before('escape','submission_math',inline);
    md.block.ruler.before('fence','submission_math',block,{alt:['paragraph','blockquote','list']});
    md.core.ruler.after('inline','submission_task_list',state=>{
      for(let i=2;i<state.tokens.length;i++){
        const t=state.tokens[i];
        if(t.type!=='inline'||state.tokens[i-1].type!=='paragraph_open'||state.tokens[i-2].type!=='list_item_open')continue;
        const first=t.children?.[0];
        if(first?.type==='text')first.content=first.content.replace(/^\[([ xX])\]\s+/,(_,mark)=>mark===' '?'☐ ':'☑ ');
      }
    });
    md.renderer.rules.submission_math=(tokens,i,_options,env)=>{
      const t=tokens[i],index=env.equations.push({tex:t.content,display:t.meta.display})-1;
      return '<span data-mmif-equation="'+index+'"></span>';
    };
    markdown=md;return md;
  }

  let mathStartup;
  function getMath() {
    if(mathStartup)return mathStartup;
    mathStartup=new Promise((res,rej)=>{
      window.MathJax={
        loader:{paths:{mathjax:vendor.href.replace(/\/$/,'')},load:['input/mml']},
        startup:{typeset:false},options:{enableMenu:false},
        tex:{packages:['base','ams','boldsymbol','braket','cancel','cases','color','extpfeil','genfrac','mathtools','mhchem','newcommand','noerrors','textmacros','upgreek','unicode'],
          maxBuffer:20*1024,maxMacros:1800,tags:'none',formatError:(_jax,err)=>{throw Error(err.message);}},
        svg:{fontCache:'none',internalSpeechTitles:false}
      };
      const script=document.createElement('script');script.src=new URL('tex-svg-full.js',vendor).href;
      let timer=setTimeout(()=>reject(new Error('公式组件加载超时')),20000);
      const reject=err=>{clearTimeout(timer);script.remove();mathStartup=null;rej(err);};
      script.onerror=()=>reject(new Error('公式组件未加载'));
      script.onload=()=>Promise.resolve(window.MathJax.startup.promise).then(()=>{
        clearTimeout(timer);res(window.MathJax);
      },reject);
      document.head.append(script);
    });
    return mathStartup;
  }
  const SVGNS='http://www.w3.org/2000/svg';
  const primitives=new Set('svg g path defs use rect circle ellipse line polyline polygon text tspan title desc clippath lineargradient radialgradient stop mask'.split(' '));
  const svgAttrs=new Set('viewBox preserveAspectRatio d transform x y x1 y1 x2 y2 cx cy r rx ry width height points fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray fill-rule clip-path clip-rule opacity fill-opacity stroke-opacity id href offset stop-color stop-opacity font-size font-family font-style font-weight text-anchor dominant-baseline gradientUnits gradientTransform mask'.split(' '));
  function safeSvg(node) {
    const name=node.localName.toLowerCase();
    if(!primitives.has(name))return null;
    const dest=document.createElementNS(SVGNS,node.localName);
    for(const attr of node.attributes){
      const key=attr.localName,val=attr.value.trim();
      if(!svgAttrs.has(key)) continue;
      if(key==='href' && !/^#[\w:.-]+$/.test(val))continue;
      if(/url\s*\(/i.test(val) && !/^url\(#[\w:.-]+\)$/.test(val))continue;
      if(/(?:[a-z]+:|[\u0000-\u001f<>])/i.test(val) && key!=='id')continue;
      dest.setAttribute(key,val);
    }
    for(const c of node.childNodes){
      if(c.nodeType===3 && ['text','tspan','title','desc'].includes(name))dest.append(c.cloneNode());
      else if(c.nodeType===1){const child=safeSvg(c);if(child)dest.append(child);}
    }
    return dest;
  }
  const mathmlTags=new Set('math mrow mi mn mo mtext mspace ms mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mlabeledtr mtd maligngroup malignmark semantics'.split(' '));
  function safeMathml(src) {
    if(!mathmlTags.has(src.localName))return '';
    const dst=document.createElementNS('http://www.w3.org/1998/Math/MathML',src.localName);
    for(const a of src.attributes){
      if(/^(?:display|displaystyle|mathvariant|stretchy|fence|separator|accent|accentunder|linethickness|columnalign|rowalign|columnspan|rowspan|notation|scriptlevel|lspace|rspace|largeop|movablelimits)$/.test(a.name))
        dst.setAttribute(a.name,a.value.slice(0,100));
    }
    for(const c of src.childNodes){
      if(c.nodeType===3)dst.append(c.cloneNode());
      else if(c.nodeType===1){const child=safeMathml(c);if(child)dst.append(child);}
    }
    return dst;
  }

  function vectorSize(svg) {
    const vb=(svg.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number);
    const intrinsic=(key,index)=>{
      const raw=svg.getAttribute(key)||'',v=parseFloat(raw);
      if(v>0&&/^[\d.]+(?:ex|em|px)?$/.test(raw))return v*(raw.endsWith('ex')?8.3:raw.endsWith('em')?17:1);
      if(key==='width'&&raw==='100%'&&svg.style.minWidth.endsWith('ex'))return Math.max(280,parseFloat(svg.style.minWidth)*8.3+20);
      return vb[index]>0?vb[index]/1000*17:0;
    };
    const w=intrinsic('width',2),h=intrinsic('height',3);
    if(!(w>0 && h>0 && Number.isFinite(w+h)))throw Error('公式或矢量图缺少有效尺寸');
    const width=Math.max(1,Math.ceil(w)),height=Math.max(1,Math.ceil(h));
    const align=svg.style.verticalAlign,offset=parseFloat(align)||0;
    const baseline=Math.max(-height,Math.min(0,offset*(align.endsWith('ex')?8.3:align.endsWith('em')?17:1)));
    return {width,height,baseline};
  }
  async function pixels(svg) {
    const copy=svg.cloneNode(true),{width,height,baseline}=vectorSize(svg);
    copy.setAttribute('width',String(width));copy.setAttribute('height',String(height));
    copy.setAttribute('color','#1e2634');copy.removeAttribute('style');
    const scale=Math.min(3,6144/width,6144/height,Math.sqrt(8e6/(width*height)));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(width*scale));c.height=Math.max(1,Math.ceil(height*scale));
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
    try{
      const image=new Image();image.src=url;await image.decode();
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0,c.width,c.height);
      return {src:c.toDataURL('image/png'),width,height,baseline,pixelWidth:c.width};
    } finally{URL.revokeObjectURL(url);c.width=c.height=1;}
  }
  const memo=new Map();
  const memoLimit=5_000_000;
  let memoSize=0,mathQueue=Promise.resolve();
  function formula(key,display,kind) {
    const id=kind+'\0'+display+'\0'+key;
    if(memo.has(id))return memo.get(id);
    const job=mathQueue.then(async()=>{
      if(key.length>20000)throw Error('单个公式过长');
      const mj=await getMath();
      const options={display,em:17,ex:8.3,containerWidth:560};
      if(kind==='tex')mj.texReset();
      const component=kind==='mml'?await mj.mathml2svgPromise(key,options):await mj.tex2svgPromise(key,options);
      const svg=component.querySelector('svg');
      if(!svg || svg.querySelector('[data-mml-node="merror"]'))throw Error('无法解析公式');
      const {width,height,baseline}=vectorSize(svg);
      const clean=safeSvg(svg);
      // The portal's icon stylesheet sizes all SVGs. MathJax's inner canvases
      // for numbered equations need their full viewport for both text and label.
      for(const inner of clean.querySelectorAll('svg')){
        inner.style.width=inner.getAttribute('width')||'100%';
        inner.style.height=inner.getAttribute('height')||'100%';
      }
      // Numbered equations use a responsive outer SVG without a viewBox. Give
      // that canvas its own coordinate system so the equation scales as a unit.
      if(!clean.hasAttribute('viewBox'))clean.setAttribute('viewBox','0 0 '+width+' '+height);
      clean.setAttribute('width',width);clean.setAttribute('height',height);
      clean.setAttribute('role','img');clean.setAttribute('stroke','currentColor');clean.setAttribute('fill','currentColor');
      clean.style.cssText='display:inline-block;width:'+(width/16)+'em;max-width:100%;height:auto;vertical-align:'+baseline+'px;overflow:visible;';
      return new XMLSerializer().serializeToString(clean);
    });
    mathQueue=job.catch(()=>{});
    const entry=job.then(value=>{
      entry.weight=value.length;memoSize+=entry.weight;
      while(memoSize>memoLimit && memo.size){
        const oldest=memo.keys().next().value,old=memo.get(oldest);
        if(!old.weight)break;
        memoSize-=old.weight;memo.delete(oldest);
      }
      return value;
    },err=>{memo.delete(id);throw err;});
    memo.set(id,entry);return entry;
  }

  const baseFont='-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  function decorate(n,tag,t) {
    const heading=/^h([1-6])$/.exec(tag);
    if(heading){
      const level=Number(heading[1]);
      n.style.cssText='font:700 '+[0,25,21,18,17,16,15][level]+'px/1.48 '+t.heading+';color:'+t.accent+
        ';margin:'+(level<=2?'28px':'20px')+' 0 12px;text-align:left;overflow-wrap:anywhere;'+
        (level===1?'padding-bottom:8px;border-bottom:2px solid '+t.accent:level===2?'padding-left:11px;border-left:4px solid '+t.accent:'');
      if(level===2 && t.motif){
        n.style.border='0';n.style.padding='0';
        if(t.motif==='underline'){n.style.borderBottom='1px solid '+t.line;n.style.paddingBottom='6px';}
        if(t.motif==='double'){n.style.borderTop='3px double '+t.line;n.style.paddingTop='9px';}
        if(t.motif==='band'){n.style.backgroundColor=t.pale;n.style.padding='6px 12px';n.style.borderLeft='3px solid '+t.accent;}
        if(t.motif==='rule'){n.style.borderBottom='2px solid '+t.line;n.style.paddingBottom='5px';n.style.letterSpacing='0.04em';}
      }
      return;
    }
    const styles={
      p:'margin:0 0 15px;line-height:1.85;text-align:justify;overflow-wrap:anywhere;',
      a:'color:'+t.accent+';text-decoration:underline;overflow-wrap:anywhere;',
      blockquote:'margin:17px 0;padding:12px 15px;border-left:3px solid '+t.accent+';background:'+t.pale+';color:'+t.ink+';line-height:1.8;',
      code:'font-size:0.92em;font-family:Menlo,Consolas,monospace;color:'+t.accent+';background:'+t.pale+';padding:1px 3px;',
      kbd:'font-family:Menlo,Consolas,monospace;background:'+t.pale+';padding:1px 4px;',
      pre:'margin:16px 0;padding:13px 15px;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left;background:'+t.pale+';border:1px solid '+t.line+';font:14px/1.65 Menlo,Consolas,monospace;',
      img:'max-width:100%;height:auto;vertical-align:middle;',
      table:'width:100%;border-collapse:collapse;table-layout:fixed;margin:17px 0;font-size:14px;line-height:1.6;',
      th:'padding:8px 9px;text-align:left;border:1px solid '+t.line+';background:'+t.pale+';color:'+t.accent+';font-weight:700;overflow-wrap:anywhere;',
      td:'padding:8px 9px;border:1px solid '+t.line+';overflow-wrap:anywhere;vertical-align:top;',
      caption:'font-size:14px;color:'+t.accent+';margin-bottom:6px;',
      ol:'margin:12px 0 18px;padding-left:1.65em;list-style-type:decimal;',
      ul:'margin:12px 0 18px;padding-left:1.5em;list-style-type:disc;',
      li:'margin:5px 0;line-height:1.8;text-align:justify;overflow-wrap:anywhere;',
      figure:'margin:18px 0;text-align:center;',
      figcaption:'margin:7px 0 14px;text-align:center;font-size:13px;line-height:1.65;color:#536375;',
      hr:'border:0;border-top:1px solid '+t.line+';margin:23px 0;',
      strong:'font-weight:700;',b:'font-weight:700;',u:'text-decoration:underline;',
      s:'text-decoration:line-through;',del:'text-decoration:line-through;',em:'font-style:italic;',i:'font-style:italic;',
      sub:'vertical-align:sub;font-size:0.76em;',sup:'vertical-align:super;font-size:0.76em;',
      mark:'color:'+t.ink+';background:#fff0ac;',small:'font-size:0.86em;',dt:'font-weight:700;',dd:'margin-left:1.5em;'
    };
    if(styles[tag])n.style.cssText=styles[tag];
  }
  const safeColor=v=>v.length<80 && !/[;\\()]/.test(v) && /^(?:#[a-f\d]{3,8}|[a-z]{3,22})$/i.test(v) ||
    /^(?:rgb|hsl)a?\([\d.,% +/\-a-z]+\)$/i.test(v) && v.length<90;
  function importStyle(from,to) {
    const css=from.style;
    if(!css)return;
    for(const prop of ['color','background-color','border-color']){
      const val=css.getPropertyValue(prop);
      if(safeColor(val))to.style.setProperty(prop,val);
    }
    if(/^(?:left|right|center|justify)$/.test(css.textAlign))to.style.textAlign=css.textAlign;
    if(/^(?:bold|normal|[1-9]00)$/.test(css.fontWeight))to.style.fontWeight=css.fontWeight;
    if(/^(?:italic|oblique|normal)$/.test(css.fontStyle))to.style.fontStyle=css.fontStyle;
    if(/^(?:none|underline|line-through|overline)(?: (?:underline|line-through|overline))*$/.test(css.textDecorationLine))to.style.textDecorationLine=css.textDecorationLine;
    if(/^\d+(?:\.\d+)?px$/.test(css.fontSize) && parseFloat(css.fontSize)>=10 && parseFloat(css.fontSize)<=52)to.style.fontSize=css.fontSize;
    for(const prop of ['letter-spacing','text-indent']){
      const val=css.getPropertyValue(prop);
      if(/^[+-]?\d+(?:\.\d+)?(?:px|em)$/.test(val) && Math.abs(parseFloat(val))<=32)to.style.setProperty(prop,val);
    }
    if(/^[\d.]+$/.test(css.lineHeight) && Number(css.lineHeight)>=1 && Number(css.lineHeight)<=3)to.style.lineHeight=css.lineHeight;
    for(const side of ['top','right','bottom','left']){
      const kind=css.getPropertyValue('border-'+side+'-style'),color=css.getPropertyValue('border-'+side+'-color'),w=css.getPropertyValue('border-'+side+'-width');
      if(/^(solid|dashed|dotted|double)$/.test(kind)&&/^\d+(?:\.\d+)?px$/.test(w)&&parseFloat(w)<=8&&safeColor(color))to.style.setProperty('border-'+side,w+' '+kind+' '+color);
    }
    if(!css.color && from.tagName==='FONT' && safeColor(from.getAttribute('color')||''))to.style.color=from.getAttribute('color');
  }
  function putBitmap(img,data,display) {
    img.src=data.src;img.dataset.w=String(data.pixelWidth);img.style.cssText='max-width:100%;height:auto;width:'+(data.width/16)+'em;'+
      (display?'display:inline-block;vertical-align:middle;':'display:inline-block;vertical-align:'+data.baseline.toFixed(2)+'px;');
  }
  async function render({mode='markdown',source='',theme='journal',resolveImage,title=''}={}) {
    const t=themes[theme]||themes.journal, warnings=new Set(), tasks=[],equations=[];
    const template=document.createElement('template');
    template.innerHTML=mode==='html'?String(source):parser().render(String(source),{equations});
    // A paste of a whole WeChat article often includes the surrounding site chrome.
    const fragment=template.content;
    let input=fragment.querySelector('#js_content')||fragment;
    if(mode==='html'&&input===fragment){
      // A standalone HTML export from this editor separates the article from
      // its title and (in old files) byline. A nested article is still prose.
      const top=[...fragment.children].filter(el=>!['META','TITLE','STYLE','LINK'].includes(el.tagName));
      const root=top.length===1&&top[0];
      const own=root?.tagName==='MAIN'&&root.childElementCount===1?root.firstElementChild:root;
      const meta=own?.firstElementChild,content=own?.lastElementChild;
      if(own?.tagName==='ARTICLE'&&own.childElementCount===2&&
          meta.matches('section[data-submission-meta]')&&content.matches('section[data-submission-body]')){
        input=content;
      }
    }
    const article=document.createElement('article');
    article.style.cssText='width:100%;max-width:100%;box-sizing:border-box;font:16px/1.85 '+baseFont+';color:'+t.ink+';text-align:justify;overflow-wrap:anywhere;word-break:normal;background:#fff;';
    article.lang='zh-CN';
    const body=document.createElement('section');body.dataset.submissionBody='';
    body.style.cssText='width:100%;max-width:100%;box-sizing:border-box;color:'+t.ink+';font-size:16px;line-height:1.85;text-align:justify;overflow-wrap:anywhere;';
    if(title){
      const meta=document.createElement('section');meta.dataset.submissionMeta='';
      const h=document.createElement('h1');decorate(h,'h1',t);
      h.style.cssText+=';margin-top:0;font-size:27px;';h.textContent=title;
      meta.append(h);article.append(meta);
    }
    article.append(body);
    function placeholder(label) {
      const n=document.createElement('span');n.style.cssText='font-size:14px;color:#825411;background:#fff4d3;overflow-wrap:anywhere;';
      n.textContent=label;return n;
    }
    function equation(tex,display,kind='tex') {
      const holder=document.createElement('span');
      holder.dataset.submissionEquation='';
      holder.style.cssText=display?'display:block;max-width:100%;text-align:center;margin:17px 0;':'display:inline;';
      tasks.push(formula(tex,display,kind).then(xml=>{
        const math=document.createElement('span');
        if(kind==='tex')math.dataset.formula=tex;else math.dataset.mathml=tex;
        if(display)math.setAttribute('display','true');
        const svg=document.importNode(new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,true);
        const label=kind==='tex'?tex:'数学公式 '+new DOMParser().parseFromString(tex,'application/xml').documentElement.textContent;
        svg.setAttribute('aria-label',label);
        const title=document.createElementNS(SVGNS,'title');title.textContent=label;svg.prepend(title);
        math.append(svg);holder.append(math);
      }).catch(()=>{
        warnings.add('有公式未能排版，原式已在预览中标出。请检查括号、命令和分隔符。');
        const raw=placeholder(kind==='tex'?'公式待修正：'+tex:'MathML 公式待修正');
        raw.dataset.invalidFormula=kind==='tex'?tex:'MathML 公式';
        if(kind==='tex'){raw.dataset.tex=tex;raw.dataset.display=display?'block':'inline';}
        holder.replaceChildren(raw);
      }));
      return holder;
    }
    function rasterVector(node) {
      const cleaned=safeSvg(node);
      // Some MathJax copies refer to font outlines stored in a sibling SVG.
      // Copy only referenced local shapes into this standalone rendering.
      const defs=document.createElementNS(SVGNS,'defs');
      const available=new Set([...cleaned.querySelectorAll('[id]')].map(el=>el.id));
      const pending=[...cleaned.querySelectorAll('use')];
      for(let i=0;i<pending.length&&i<1500;i++){
        const ref=pending[i].getAttribute('href')||'';
        if(!/^#[\w:.-]+$/.test(ref) || available.has(ref.slice(1)))continue;
        const original=input.querySelector('#'+CSS.escape(ref.slice(1)));
        if(!original || original.namespaceURI!==SVGNS)continue;
        const shape=safeSvg(original);if(!shape)continue;
        available.add(ref.slice(1));defs.append(shape);pending.push(...shape.querySelectorAll('use'));
      }
      if(defs.childNodes.length)cleaned.prepend(defs);
      const width=node.getAttribute('width')||'',height=node.getAttribute('height')||'';
      const vb=(cleaned.getAttribute('viewBox')||'').split(/[ ,]+/).map(Number);
      if((!width||width.endsWith('%'))&&vb[2]>0)cleaned.setAttribute('width',vb[2]);
      if((!height||height.endsWith('%'))&&vb[3]>0)cleaned.setAttribute('height',vb[3]);
      if(node.style?.minWidth && /^[\d.]+ex$/.test(node.style.minWidth))cleaned.style.minWidth=node.style.minWidth;
      if(node.style?.verticalAlign && /^-?[\d.]+ex$/.test(node.style.verticalAlign))cleaned.style.verticalAlign=node.style.verticalAlign;
      return pixels(cleaned);
    }
    function embeddedVector(uri){
      const comma=uri.indexOf(','),type=uri.slice(0,comma);
      if(comma<0||!/^data:image\/svg\+xml(?:;charset=[a-z0-9_-]+)?(?:;base64)?$/i.test(type) || uri.length>4*1024*1024)return null;
      let xml;
      try {
        const value=uri.slice(comma+1);
        xml=/;base64$/i.test(type)?new TextDecoder().decode(Uint8Array.from(atob(value),c=>c.charCodeAt(0))):decodeURIComponent(value);
        if(/<!DOCTYPE|<!ENTITY/i.test(xml))return null;
        const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
        return doc.documentElement.namespaceURI===SVGNS && doc.documentElement.localName==='svg' && !doc.querySelector('parsererror')? doc.documentElement : null;
      }catch{return null;}
    }
    function importedImage(from) {
      const img=document.createElement('img');decorate(img,'img',t);
      const alt=from.getAttribute('alt')||'';img.alt=alt;img.referrerPolicy='no-referrer';
      const caption=from.getAttribute('title');if(caption)img.title=caption;
      if(from.dataset?.assetId)img.dataset.assetId=from.dataset.assetId;
      const sources=Array.from(new Set(['data-src','data-original','src'].map(k=>from.getAttribute(k)).filter(Boolean)));
      const rawTex=from.getAttribute('data-tex')||from.getAttribute('data-latex');
      if(rawTex)return equation(rawTex,from.dataset.display==='block');
      const declared=from.getAttribute('data-w')||'';
      if(/^[1-9]\d{0,5}$/.test(declared))img.dataset.w=declared;
      const sw=from.style.width||from.getAttribute('width')||'';
      const value=parseFloat(sw);
      if(/^\d+(?:\.\d+)?%$/.test(sw)&&value>0)img.style.width=Math.min(value,100)+'%';
      else if(/^\d+(?:\.\d+)?(?:px)?$/.test(sw)&&value>0)img.style.width=value<=48?value/16+'em':Math.min(100,Math.round(value/677*1000)/10)+'%';
      else img.style.width='100%';
      // naturalWidth takes precedence over stale metadata in pasted HTML.
      img.addEventListener('load',()=>{if(img.naturalWidth)img.dataset.w=String(img.naturalWidth);},{once:true});
      tasks.push(Promise.resolve().then(async()=>{
        for(const src of sources){
          if(/^data:image\/svg\+xml[;,]/i.test(src)){
            const vector=embeddedVector(src);
            if(vector){try{putBitmap(img,await rasterVector(vector),false);return;}catch{}}
            continue;
          }
          let resolved;
          if(resolveImage){try{resolved=await resolveImage(src,img);}catch{}}
          const final=safeImage(typeof resolved==='string'?resolved:resolved?.src,true) || safeImage(src);
          if(!final)continue;
          if(resolved?.id)img.dataset.assetId=resolved.id;
          img.setAttribute('src',final);
          if(/^(blob:|data:)/i.test(final)){
            try{await img.decode();if(img.naturalWidth)img.dataset.w=String(img.naturalWidth);}catch{}
          }
          return;
        }
        warnings.add('有图片缺少可读取的地址，请在素材区添加原图并替换引用。');
        const missing=placeholder('图片待补充'+(alt?' · '+alt:''));missing.dataset.missingImage=alt||'未命名插图';img.replaceWith(missing);
      }));
      return img;
    }
    let nodeCount=0;
    function copy(from,depth=0) {
      if(++nodeCount>90000||depth>120)throw Error('正文结构过大，请分段导入。');
      if(from.nodeType===3){
        const txt=from.nodeValue;
        if(mode!=='html'||!/[\\$]/.test(txt)||from.parentElement?.closest('pre,code,kbd'))return document.createTextNode(txt);
        const part=document.createDocumentFragment(),open=/\$|\\[([]/g;
        let start=0,match;
        while((match=open.exec(txt))){
          const found=isEscaped(txt,match.index)?null:mathAt(txt,match.index);if(!found)continue;
          part.append(txt.slice(start,match.index),equation(found.tex,found.display));
          start=open.lastIndex=found.next;
        }
        part.append(txt.slice(start));return part;
      }
      if(from.nodeType!==1)return null;
      const tag=from.localName.toLowerCase();
      if(tag==='input'&&from.type==='checkbox')return document.createTextNode(from.checked?'☑ ':'☐ ');
      if(omit.has(tag)||from.hidden||from.style?.display==='none')return null;
      if(from.hasAttribute('data-submission-equation')){
        const core=from.querySelector('[data-formula],[data-mathml]');
        if(core)return copy(core,depth+1);
      }
      if(from.hasAttribute('data-formula') || from.hasAttribute('data-mathml')){
        const display=['true','block'].includes(from.getAttribute('display')) || from.dataset.display==='block';
        const tex=from.getAttribute('data-formula');
        if(tex)return equation(tex,display);
        const xml=from.getAttribute('data-mathml')||'';
        if(xml.length<=20000 && !/<!DOCTYPE|<!ENTITY/i.test(xml)){
          const cleaned=safeMathml(new DOMParser().parseFromString(xml,'application/xml').documentElement);
          if(cleaned)return equation(new XMLSerializer().serializeToString(cleaned),display,'mml');
        }
      }
      if(from.hasAttribute('data-mmif-equation') && /^\d+$/.test(from.getAttribute('data-mmif-equation'))){
        const f=equations[Number(from.dataset.mmifEquation)];if(f)return equation(f.tex,f.display);
      }
      if(tag==='img')return importedImage(from);
      if(tag==='math' || from.classList.contains('katex') || from.classList.contains('katex-display')){
        const annotation=from.querySelector('annotation[encoding="application/x-tex"]');
        const display=from.classList.contains('katex-display')||from.getAttribute('display')==='block';
        if(annotation)return equation(annotation.textContent,display);
        const m=tag==='math'?from:from.querySelector('math');
        if(m) return equation(new XMLSerializer().serializeToString(safeMathml(m)),display,'mml');
      }
      if(tag==='svg'){
        const img=document.createElement('img');img.alt=from.querySelector('title')?.textContent||'矢量图';img.style.maxWidth='100%';
        tasks.push(rasterVector(from).then(data=>putBitmap(img,data,false)).catch(()=>{
          warnings.add('有一张矢量图未能转成图片，请添加对应的 PNG 原图。');
          const missing=placeholder('矢量图待补充');missing.dataset.missingImage=img.alt;img.replaceWith(missing);
        }));return img;
      }
      const destTag=contentTags.has(tag)?tag:tag==='font'?'span':blockTags.has(tag)?'section':null;
      const n=destTag?document.createElement(destTag):document.createDocumentFragment();
      if(destTag){
        decorate(n,destTag,t);
        if(mode==='html')importStyle(from,n);
        if(tag==='a'){
          const h=from.getAttribute('href')||'',url=https(h)||(/^(?:http:\/\/|mailto:)/i.test(h)&&!/[\u0000-\u001f]/.test(h)?h:'');
          if(url){n.href=url;n.rel='noopener noreferrer';}else n.style.textDecoration='none';
        }
        for(const attr of tag==='td'||tag==='th'?['colspan','rowspan']:tag==='ol'?['start']:[]){
          const val=from.getAttribute(attr);if(val&&/^\d{1,4}$/.test(val)&&Number(val)>0)n.setAttribute(attr,val);
        }
        if(tag==='code'&&from.parentElement?.localName==='pre'){n.style.cssText='font:inherit;color:inherit;background:transparent;padding:0;white-space:inherit;';const lang=from.className.match(/\blanguage-([\w+#.-]+)/i);if(lang)n.dataset.codeLanguage=lang[1];}
      }
      for(const child of from.childNodes){const safe=copy(child,depth+1);if(safe)n.append(safe);}
      return n;
    }
    for(const child of input.childNodes){const safe=copy(child);if(safe)body.append(safe);}
    if(title){
      // Pasted WeChat and exported HTML often have transparent section wrappers.
      // Only remove a heading if it is the first meaningful node in the body.
      let first=body;
      while(first && /^(SECTION|ARTICLE|DIV)$/.test(first.tagName))
        first=[...first.childNodes].find(n=>n.nodeType===1 || n.textContent.trim());
      if(first?.nodeName==='H1' && first.textContent.trim()===title.trim()){
        body.dataset.sourceHasTitle='';first.remove();
      }
    }
    await Promise.all(tasks);
    return {element:article,warnings:[...warnings]};
  }

  const escapeMd=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\\[\]*_`~$])/g,'\\$1').replace(/^(\s*)([#>])/gm,'$1\\$2').replace(/^(\s*)([-+])(?=\s)/gm,'$1\\$2');
  const fenced=(s,ch='`')=>ch.repeat(Math.max(3,...[...s.matchAll(ch==='~'?/~+/g:/`+/g)].map(m=>m[0].length+1)));
  const target=url=>'<'+url.replace(/</g,'%3C').replace(/>/g,'%3E').replace(/[\r\n]/g,'')+'>';
  function toMarkdown(root) {
    const children=n=>[...n.childNodes].map(convert).join('');
    const block=s=>s.trim()?'\n\n'+s.trim()+'\n\n':'';
    function list(node,indent=''){
      const ordered=node.tagName==='OL',start=parseInt(node.getAttribute('start')||'1',10),lines=[];
      [...node.children].filter(c=>c.tagName==='LI').forEach((item,i)=>{
        const prefix=ordered?(start+i)+'. ':'- ',pad=indent+' '.repeat(prefix.length);
        let body='',nested=[];
        for(const child of item.childNodes){
          if(child.nodeType===1 && /^(OL|UL)$/.test(child.tagName))nested.push(list(child,pad));
          else body+=convert(child);
        }
        lines.push(indent+prefix+body.trim().replace(/^☐ /,'[ ] ').replace(/^☑ /,'[x] ').replace(/\n/g,'\n'+pad),...nested);
      });
      return lines.join('\n');
    }
    function convert(n){
      if(n.nodeType===3)return escapeMd(n.textContent.replace(/[\t\n\r ]+/g,' '));
      if(n.nodeType!==1)return '';
      const tag=n.tagName.toLowerCase(),text=n.textContent;
      if(n.hasAttribute('data-formula')||n.hasAttribute('data-tex')){
        const tex=n.getAttribute('data-formula')??n.getAttribute('data-tex');
        return n.getAttribute('display')==='true'||n.dataset.display==='block'?block('$$\n'+tex+'\n$$'):'$'+tex+'$';
      }
      if(n.hasAttribute('data-mathml'))return n.getAttribute('data-mathml');
      if(tag==='img'){
        const src=n.getAttribute('src');if(!src)return escapeMd(n.alt||'');
        return '!['+escapeMd(n.alt||'')+']('+target(src)+')';
      }
      if(/^h[1-6]$/.test(tag))return block('#'.repeat(+tag[1])+' '+children(n).trim());
      if(tag==='br')return '  \n';
      if(tag==='hr')return block('---');
      if(tag==='pre'){const raw=text.replace(/\n$/,''),mark=fenced(raw);return block(mark+(n.querySelector('code')?.dataset.codeLanguage||'')+'\n'+raw+'\n'+mark);}
      if(tag==='code'||tag==='kbd'){
        const mark='`'.repeat(Math.max(1,...[...text.matchAll(/`+/g)].map(m=>m[0].length+1)));
        const padded=/^`|`$|^ .* $/.test(text)?' '+text+' ':text;return mark+padded+mark;
      }
      if(tag==='table'){
        const rows=[...n.rows].map(r=>[...r.cells].map(c=>children(c).trim().replace(/\|/g,'\\|').replace(/\s*\n+\s*/g,'<br>')));
        if(!rows.length)return '';
        const columns=Math.max(...rows.map(r=>r.length));
        const line=r=>'| '+Array.from({length:columns},(_,i)=>r[i]||'').join(' | ')+' |';
        return block([line(rows[0]),line(Array(columns).fill('---')),...rows.slice(1).map(line)].join('\n'));
      }
      if(tag==='ol'||tag==='ul')return block(list(n));
      const inside=children(n);
      if(tag==='blockquote')return block(inside.trim().split('\n').map(line=>'> '+line).join('\n'));
      if(['strong','b'].includes(tag))return '**'+inside+'**';
      if(['em','i'].includes(tag))return '*'+inside+'*';
      if(['s','del'].includes(tag))return '~~'+inside+'~~';
      if(['sup','sub','u','mark'].includes(tag))return '<'+tag+'>'+inside+'</'+tag+'>';
      if(tag==='a'&&n.getAttribute('href'))return '['+inside+']('+target(n.getAttribute('href'))+')';
      return blockTags.has(tag)||tag==='caption'?block(inside):inside;
    }
    const text=children(root);
    // Keep whitespace inside fenced code and multiline equations.
    let fence='',math=false,empty=0;
    return text.split('\n').filter(line=>{
      if(!math && /^\s*(`{3,}|~{3,})/.test(line)){
        const mark=line.trim().match(/^(`{3,}|~{3,})/)[1];if(!fence)fence=mark;else if(mark[0]===fence[0] && mark.length>=fence.length)fence='';
        empty=0;return true;
      }
      if(!fence&&line.trim()==='$$')math=!math;
      if(math||fence||line.trim()){empty=0;return true;}
      return ++empty<=1;
    }).join('\n').trim()+'\n';
  }
  // Preview and rich clipboard retain scalable outlines. Rasterization is used
  // for offline image assets and the explicit image-copy fallback only.
  async function formulaBitmap(node) {
    const svg=node.querySelector('svg');
    if(!svg)throw Error('未找到可转换的公式，请重新预览。');
    try{return await pixels(svg);}
    catch{throw Error('当前浏览器未能生成公式图片，请刷新后再试。');}
  }
  async function prepareFormulas(article,{format='wechat',imageUrls={}}={}) {
    for(const node of article.querySelectorAll('[data-formula],[data-mathml]')){
      if(!node.querySelector('svg'))continue;
      const tex=node.getAttribute('data-formula'),display=node.getAttribute('display')==='true';
      const mapped=wechatImageUrl(tex && imageUrls[tex]);
      if(format==='wechat'&&!mapped)continue;
      const img=article.ownerDocument.createElement('img');
      if(format==='wechat'){
        const svg=node.querySelector('svg');
        img.setAttribute('src',mapped);img.style.cssText=svg.style.cssText;
      } else putBitmap(img,await formulaBitmap(node),display);
      img.alt=tex||node.querySelector('svg').getAttribute('aria-label')||'数学公式';
      if(tex!==null)img.dataset.tex=tex;else img.dataset.mathml=node.dataset.mathml;
      img.dataset.display=display?'block':'inline';
      node.replaceWith(img);
    }
  }
  window.SubmissionRender={render,toMarkdown,formulaBitmap,prepareFormulas,wechatImageUrl};
})();
