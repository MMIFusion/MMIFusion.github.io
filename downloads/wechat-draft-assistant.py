#!/usr/bin/env python3
"""MMIFusion editor's local WeChat draft importer. Python 3.11+ and stable Pillow >=13.0.0.
Start with: python3 wechat-draft-assistant.py
Optional process environment: WECHAT_APP_ID and WECHAT_APP_SECRET.
Only 127.0.0.1 is bound. Credentials only go to api.weixin.qq.com. Existing
WeChat CDN illustrations may be read to re-upload them into the editor's account.
"""
import argparse
import hashlib
import hmac
import html
import http.client
import io
import json
import os
import re
import secrets
import sqlite3
import stat
import struct
import sys
import threading
import time
import warnings
import zipfile
from email import policy
from email.parser import BytesParser
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit

MIB = 1024 * 1024
PORT = 8765
MAX_ZIP = 64 * MIB
MAX_FILE = 16 * MIB
MAX_MEDIA_TOTAL = 128 * MIB
MAX_ENTRIES = 512
IMAGE_FORMATS = ('PNG','JPEG','GIF','WEBP','AVIF','BMP')
PILLOW_HINT = ('本机助手需要 Python 3.11 或更高版本，以及 Pillow 13.0.0 或更高正式版。'
               '请在助手的虚拟环境运行 python -m pip install --upgrade "Pillow>=13.0.0"，再重新启动。')
MAX_BODY = MAX_ZIP + MAX_FILE + MIB
WX = 'api.weixin.qq.com'
DRAFT = '/cgi-bin/draft/add'
UPLOAD = '/cgi-bin/media/uploadimg'
MATERIAL = '/cgi-bin/material/add_material'
TOKEN = '/cgi-bin/stable_token'


class Problem(Exception):
    """An actionable error safe to show in the local form."""


class Rejected(Problem):
    """WeChat explicitly rejected the request."""


class Uncertain(Problem):
    """The server may have applied the request, but no usable receipt arrived."""


def esc(value):
    return html.escape(str(value), quote=True)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def wx_url(value):
    if not isinstance(value, str) or len(value)>8192 or re.search(r'[\x00-\x20\x7f]',value):
        return ''
    try:
        u = urlsplit(value)
        if (u.scheme in ('http', 'https') and not u.username and not u.password and not u.port
                and re.fullmatch(r'mmbiz\d*\.(?:qpic|qlogo)\.cn', u.hostname or '', re.I)):
            return u._replace(scheme='https', fragment='').geturl()
    except ValueError:
        pass
    return ''


def safe_path(name):
    return (isinstance(name, str) and len(name) <= 320 and not re.search(r'[\\:\x00-\x1f\x7f]', name)
            and all(piece not in ('', '.', '..') for piece in name.split('/')))


def safe_style(value):
    properties = set('color background background-color font font-family font-size font-style font-weight line-height '
                     'text-align text-indent text-decoration letter-spacing white-space word-break overflow-wrap '
                     'border border-color border-width border-style border-radius border-left border-right border-top '
                     'border-bottom border-collapse border-spacing padding padding-top padding-right padding-bottom '
                     'padding-left margin margin-top margin-right margin-bottom margin-left width height min-width '
                     'max-width display vertical-align list-style-type'.split())
    result = []
    for declaration in value.split(';'):
        name, sep, val = declaration.partition(':')
        name, val = name.strip().lower(), val.strip()
        # No external CSS resources, escapes, custom properties or layout overlays.
        if (sep and name in properties and len(val) <= 350 and
                not re.search(r'[\\@{}<>:!/]|url\s*\(|expression\s*\(|var\s*\(|image\s*\(|image-set\s*\(', val, re.I)):
            result.append(name + ':' + val)
    return ';'.join(result)


class Article(HTMLParser):
    """Read the exported article only. Never execute HTML, fetch links or extract ZIP paths."""
    allowed = set('section article div span p b strong em i u s del small sup sub mark h1 h2 h3 h4 h5 h6 '
                  'blockquote ol ul li pre code table thead tbody tfoot th tr td a br hr img figure figcaption'.split())
    void = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
    forbidden = {'script', 'style', 'iframe', 'svg', 'math', 'form', 'object', 'embed', 'template', 'noscript', 'video', 'audio'}

    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.in_main = False
        self.closed_main = False
        self.stack = []
        self.parts = []
        self.images = []
        self.has_content = False
        self.feed(content)
        self.close()
        if not self.closed_main or not self.has_content:
            raise Problem('未能在 article.html 找到完整正文，请从投稿台重新导出。')

    def handle_starttag(self, tag, attrs):
        if not self.in_main:
            if tag == 'main' and not self.closed_main:
                self.in_main = True
            return
        data = dict(attrs)
        skip = (self.stack and self.stack[-1][1]) or tag in self.forbidden or 'data-submission-meta' in data
        emitted = tag in self.allowed and not skip
        if tag not in self.void:
            if len(self.stack) >= 256:
                raise Problem('正文嵌套过深，请简化排版后重新导出。')
            self.stack.append((tag, bool(skip), emitted))
        if not emitted:
            return
        out = {}
        style = safe_style(data.get('style') or '')
        if style:
            out['style'] = style
        for key in ('alt', 'title', 'width', 'height', 'colspan', 'rowspan', 'start', 'align'):
            if data.get(key):
                out[key] = data[key][:1200]
        if tag == 'a':
            link = data.get('href') or ''
            if re.match(r'^https?://', link, re.I):
                out['href'] = link
        extra = ''.join(' '+key+'="'+esc(value)+'"' for key,value in out.items())
        if tag == 'img':
            src = data.get('src') or ''
            if not (wx_url(src) or (safe_path(src) and src.startswith(('media/', 'images/', 'formulas/')))):
                raise Problem('正文仍有待补图片「'+(data.get('alt') or '插图')[:100]+'」。请在投稿台添加图片或关联微信素材，重新打包。')
            self.images.append(src)
            self.parts.extend(['<img'+extra+' src="', (src,), '">'])
            self.has_content = True
        else:
            self.parts.append('<'+tag+extra+'>')

    def handle_endtag(self, tag):
        if not self.in_main:
            return
        if tag == 'main':
            if self.stack:
                raise Problem('正文 HTML 未完整闭合，请用投稿台重新打包。')
            self.in_main = False
            self.closed_main = True
        elif tag not in self.void:
            if not self.stack or self.stack[-1][0] != tag:
                raise Problem('正文 HTML 结构不完整，请用投稿台重新打包。')
            _, _, emitted = self.stack.pop()
            if emitted:
                self.parts.append('</'+tag+'>')

    def handle_data(self, text):
        if self.in_main and not (self.stack and self.stack[-1][1]):
            self.parts.append(esc(text))
            self.has_content |= bool(text.strip())

    def render(self, urls):
        return ''.join(esc(urls[x[0]]) if isinstance(x, tuple) else x for x in self.parts)


def read_package(raw):
    if not raw or len(raw) > MAX_ZIP:
        raise Problem('请选择 64 MiB 以内的投稿 ZIP。')
    # JSZip emits ordinary, single-volume ZIP files. Bound the central directory
    # before the standard library allocates one Python object per entry.
    end = raw.rfind(b'PK\x05\x06', max(0,len(raw)-65557))
    if end < 0 or len(raw)-end < 22:
        raise Problem('请选择完整的投稿 ZIP。')
    disk, directory_disk, disk_count, count, cd_size, _, comment = struct.unpack_from('<4H2IH',raw,end+4)
    if disk or directory_disk or disk_count!=count or count>MAX_ENTRIES or cd_size>MIB or end+22+comment!=len(raw):
        raise Problem('投稿包目录过大或格式不受支持，请重新导出。')
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            entries = z.infolist()
            if len(entries) > MAX_ENTRIES or sum(e.file_size for e in entries) > MAX_MEDIA_TOTAL:
                raise Problem('投稿包展开后容量或文件数超限。')
            seen = set()
            for e in entries:
                name = e.filename.rstrip('/') if e.is_dir() else e.filename
                if (e.orig_filename != e.filename or not safe_path(name) or name in seen or e.file_size > MAX_FILE or e.flag_bits & 1 or
                        stat.S_ISLNK(e.external_attr >> 16) or e.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)):
                    raise Problem('投稿包中有不支持的文件或重复路径，请在投稿台重新导出。')
                seen.add(name)
            if z.getinfo('manifest.json').file_size > 4*MIB or z.getinfo('article.html').file_size > 4*MIB:
                raise Problem('正文或投稿清单过大。')
            manifest = json.loads(z.read('manifest.json').decode('utf-8'))
            if (not isinstance(manifest,dict) or manifest.get('format') != 'mmifusion-submission' or manifest.get('version') != 1):
                raise Problem('请选择由本站导出的投稿 ZIP。')
            missing = manifest.get('missing', [])
            if not isinstance(missing,list) or not all(isinstance(x,dict) for x in missing):
                raise Problem('投稿清单的图片记录无效。')
            incomplete = [str(row.get('label','图片'))[:100] for row in missing if not wx_url(row.get('source',''))]
            if incomplete:
                raise Problem('请先在投稿台补齐图片并重新导出：'+'、'.join(incomplete[:5]))
            article = Article(z.read('article.html').decode('utf-8'))
            local_images = {}
            images = dict.fromkeys(article.images)
            if len(images)>MAX_ENTRIES:
                raise Problem('正文的不同图片超过 512 张，请分稿后再处理。')
            for src in images:
                if not wx_url(src):
                    if src not in seen:
                        raise Problem('投稿包缺少正文图片 '+src+'。请重新导出。')
                    local_images[src] = z.read(src)
            return manifest, article, local_images
    except (zipfile.BadZipFile, KeyError, UnicodeError, ValueError, RuntimeError, OSError) as e:
        raise Problem('无法读取投稿 ZIP 或清单，请重新从投稿台导出。') from e


def require_pillow():
    if sys.version_info < (3,11):
        raise Problem(PILLOW_HINT)
    try:
        import PIL
    except ImportError as e:
        raise Problem(PILLOW_HINT) from e
    release = re.fullmatch(r'(\d+)\.(\d+)\.(\d+)(?:\.post\d+)?',PIL.__version__)
    if not release or tuple(map(int,release.groups())) < (13,0,0):
        raise Problem(PILLOW_HINT)


def prepare_image(data, label, limit):
    require_pillow()
    from PIL import Image, ImageOps
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data),formats=IMAGE_FORMATS) as src:
                if src.width * src.height > 28_000_000:
                    raise Problem('图片「'+label+'」超过 2800 万像素，请先缩小。')
                if getattr(src, 'is_animated', False):
                    raise Problem('图片「'+label+'」为动画。正文图片接口接收 JPG/PNG，请导出需要的静态帧。')
                is_photo = src.format == 'JPEG'
                picture = ImageOps.exif_transpose(src).convert('RGBA' if 'A' in src.getbands() or 'transparency' in src.info else 'RGB')
                # PNG text, JPEG comments, EXIF thumbnails and XMP may carry
                # private information absent from the visible image. Preserve
                # the original encoding of ordinary clean figures and photos.
                plain_jpeg = is_photo and all(
                    marker=='APP0' and part.startswith(b'JFIF\0') and len(part)==14 and part[-2:]==b'\0\0'
                    for marker,part in src.applist)
                plain_png = src.format=='PNG' and not getattr(src,'private_chunks',()) and not src.text and (
                    set(src.info) <= {'dpi','transparency','srgb','gamma','chromaticity','aspect'}
                    and data.endswith(b'\0\0\0\0IEND\xaeB`\x82'))
                if len(data)<limit and (plain_png or plain_jpeg and not src.getexif() and data.endswith(b'\xff\xd9')):
                    return data, 'jpeg' if is_photo else 'png'
                picture.info.clear()
        # Keep formulas and line drawings lossless; simplify photographic images if needed.
        while True:
            buf = io.BytesIO()
            if is_photo:
                picture.convert('RGB').save(buf, 'JPEG', quality=88, optimize=True)
                kind = 'jpeg'
            else:
                picture.save(buf, 'PNG', optimize=True)
                kind = 'png'
            if buf.tell() < limit:
                return buf.getvalue(), kind
            if max(picture.size) <= 160:
                raise Problem('图片「'+label+'」无法压缩至微信要求的大小，请手动调整。')
            factor = min(.83, max(.35, (limit / buf.tell()) ** .5 * .93))
            picture = picture.resize((max(1,int(picture.width*factor)),max(1,int(picture.height*factor))), Image.Resampling.LANCZOS)
    except Problem:
        raise
    except (OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning) as e:
        raise Problem('无法解码图片「'+label+'」，请使用 PNG、JPEG、GIF、WebP、AVIF 或 BMP 静态图。') from e


class WeChat:
    def image(self, address, limit=MAX_FILE):
        # Only fixed WeChat CDN host patterns are reachable. No redirects, cookies or credentials.
        url = wx_url(address)
        if not url:
            raise Problem('图片地址不属于微信 CDN，请在投稿台添加原图。')
        u = urlsplit(url)
        conn = http.client.HTTPSConnection(u.hostname, timeout=20)
        try:
            conn.request('GET',u.path+('?' + u.query if u.query else ''),
                         headers={'Referer':'https://mp.weixin.qq.com/','Accept':'image/*'})
            response = conn.getresponse()
            if response.status != 200:
                raise Problem('微信原图无法读取（HTTP '+str(response.status)+'），请在投稿包中附上原图。')
            data = response.read(limit+1)
            if not data or len(data)>limit:
                raise Problem('微信原图为空或超过单图、整稿容量上限，请在投稿台缩小并添加原图。')
            return data
        except (OSError,http.client.HTTPException) as e:
            raise Problem('无法读取原微信图片，请检查网络，或在投稿包中附上原图。') from e
        finally:
            conn.close()

    def request(self, endpoint, *, token='', query=None, document=None, media=None):
        params = dict(query or {})
        if token:
            params['access_token'] = token
        path = endpoint + (('?' + urlencode(params)) if params else '')
        if media:
            data, kind = media
            boundary = 'mmifusion-'+secrets.token_hex(16)
            head = ('--'+boundary+'\r\nContent-Disposition: form-data; name="media"; filename="image.'+kind+
                    '"\r\nContent-Type: image/'+kind+'\r\n\r\n').encode()
            payload = head+data+('\r\n--'+boundary+'--\r\n').encode()
            mime = 'multipart/form-data; boundary='+boundary
        else:
            payload = json.dumps(document, ensure_ascii=False).encode()
            mime = 'application/json; charset=utf-8'
        conn = http.client.HTTPSConnection(WX, timeout=30)
        try:
            conn.request('POST', path, body=payload, headers={'Content-Type':mime,'Accept':'application/json'})
            res = conn.getresponse()
            if res.status != 200:
                raise Uncertain('微信未返回可确认的结果（HTTP '+str(res.status)+'）。')
            raw = res.read(262145)
            if len(raw) > 262144:
                raise Uncertain('微信返回内容异常。')
            reply = json.loads(raw.decode('utf-8'))
        except (OSError, http.client.HTTPException, UnicodeError, ValueError) as e:
            raise Uncertain('与微信服务的连接中断或响应异常。') from e
        finally:
            conn.close()
        if not isinstance(reply,dict):
            raise Uncertain('微信返回内容异常。')
        if reply.get('errcode',0) != 0:
            code = str(reply['errcode'])
            hints = {'40164':'请将这台编辑机器的公网出口 IP 加入公众号的接口 IP 白名单。',
                     '40013':'请检查公众号 AppID。','40125':'请确认 AppSecret 有效且与 AppID 配对。',
                     '48001':'此账号未获得相应接口权限，请核对公众号接口权限。','40007':'请使用本公众号的永久封面素材 ID。',
                     '45009':'微信接口额度已用完，请稍后查看配额。','45003':'请缩短稿件标题。',
                     '45004':'请缩短稿件署名。','45002':'正文超出微信上限，请分篇或精简排版。'}
            raise Rejected('微信拒绝了请求（'+code+'）。'+hints.get(code,'请在微信开发文档中按错误码核对权限及稿件字段。'))
        return reply


def receipt_db(path):
    db = sqlite3.connect(path, timeout=10)
    db.execute('CREATE TABLE IF NOT EXISTS receipts (article TEXT PRIMARY KEY, state TEXT, media_id TEXT, updated REAL)')
    db.execute('CREATE TABLE IF NOT EXISTS materials (fingerprint TEXT PRIMARY KEY, value TEXT)')
    db.commit()
    return db


def sync_draft(raw, appid, secret, cover, cover_id, title_override, author_override, retry_unknown, db, api, copy_only=False):
    if not re.fullmatch(r'wx[A-Za-z0-9]{16}', appid or '') or not secret or len(secret)>192:
        raise Problem('请配置本公众号的 AppID 和 AppSecret。')
    if not copy_only and bool(cover) == bool(cover_id):
        raise Problem('请选择一张封面，或填写本公众号已有的永久封面素材 ID，两种方式任选其一。')
    if cover_id and not re.fullmatch(r'[\w-]{1,256}', cover_id, re.ASCII):
        raise Problem('封面永久素材 ID 格式无效。')
    manifest, article, originals = read_package(raw)
    title = str(title_override or manifest.get('title','')).strip()
    author = str(author_override or manifest.get('author','')).strip()
    if not copy_only and (not 1 <= len(title) <= 32 or len(author)>16):
        raise Problem('微信要求标题为 1–32 个字、署名最多 16 个字，请在本页填写替代标题或署名。')
    local = {}
    prepared_size = 0
    def keep_image(src, data, label):
        nonlocal prepared_size
        media = prepare_image(data,label,1_000_000)
        prepared_size += len(media[0])
        if prepared_size>MAX_MEDIA_TOTAL:
            raise Problem('转换后的正文图片超过 128 MiB，请缩小图片或分稿后再提交。')
        local[src] = media
    for src,data in originals.items():
        keep_image(src,data,src)
    reference = {src:wx_url(src) or 'file:'+digest(originals[src]) for src in article.images}
    key = digest(json.dumps([appid,title,author,cover_id or digest(cover or b''),article.render(reference)], ensure_ascii=False).encode())
    previous = db.execute('SELECT state,media_id,updated FROM receipts WHERE article=?',(key,)).fetchone()
    if not copy_only and previous and previous[0]=='done':
        return previous[1], True
    if not copy_only and previous and (not retry_unknown or previous[0]=='pending' and time.time()-previous[2] < 120):
        raise Problem('这篇稿件已有一次提交尚未确认。请先检查微信草稿箱。确认缺失后勾选重试；正在提交中的稿件请在两分钟后核对。')
    if cover and not copy_only:
        cover = prepare_image(cover,'封面',9_500_000)
    # Bound raw markup before requesting credentials or creating media on WeChat.
    if not copy_only:
        check_size(article.render({src:wx_url(src) or 'https://mmbiz.qpic.cn/img' for src in article.images}))
    token = api.request(TOKEN,document={'grant_type':'client_credential','appid':appid,'secret':secret,'force_refresh':False}).get('access_token')
    if not isinstance(token,str) or not token:
        raise Uncertain('微信未返回接口凭据，请检查账号和出口 IP。')

    def upload(media, cover_image=False):
        cache = digest((appid+('/cover/' if cover_image else '/body/')).encode()+media[0])
        saved = db.execute('SELECT value FROM materials WHERE fingerprint=?',(cache,)).fetchone()
        if saved:
            return saved[0]
        if cover_image:
            val = api.request(MATERIAL,token=token,query={'type':'image'},media=media).get('media_id')
        else:
            val = wx_url(api.request(UPLOAD,token=token,media=media).get('url',''))
        if not isinstance(val,str) or not val:
            raise Uncertain('微信未返回可用的图片素材信息，请检查接口权限并重试。')
        with db:
            db.execute('INSERT OR REPLACE INTO materials VALUES (?,?)',(cache,val))
        return val

    image_sources = list(dict.fromkeys(article.images))
    remaining = MAX_MEDIA_TOTAL - sum(map(len, originals.values()))
    for pos,src in enumerate(image_sources,start=1):
        if src in local:
            continue
        if remaining<=0:
            raise Problem('正文内嵌及远程图片合计超过 128 MiB，请缩小图片或分稿后再提交。')
        limit = min(MAX_FILE, remaining)
        data = api.image(src,limit=limit)
        if not data or len(data)>limit:
            raise Problem('正文内嵌及远程图片超出容量上限，请缩小图片或分稿后再提交。')
        remaining -= len(data)
        keep_image(src,data,'微信正文图片 '+str(pos))
    # Validate the whole set before adding any media to the editor's account.
    urls = {}
    for pos,src in enumerate(image_sources,start=1):
        label = str(pos)+'（'+(src if src in originals else '微信原图')+'）'
        try:
            urls[src] = upload(local[src])
        except Problem as e:
            raise Problem('处理正文图片 '+label+' 时失败。'+str(e)) from e
    content = article.render(urls)
    if copy_only:
        return content, title
    check_size(content)
    thumb = cover_id or upload(cover,True)
    payload = {'articles':[{'article_type':'news','title':title,'author':author,'content':content,'thumb_media_id':thumb}]}
    # Claim the final write transaction. An interrupted final POST must never be replayed silently.
    with db:
        if previous:
            cursor = db.execute("UPDATE receipts SET state='pending',updated=? WHERE article=? AND state=? AND updated=?",
                                (time.time(),key,previous[0],previous[2]))
        else:
            cursor = db.execute("INSERT OR IGNORE INTO receipts VALUES (?,'pending','',?)",(key,time.time()))
        if cursor.rowcount != 1:
            raise Problem('另一份此稿正在提交，请先检查微信草稿箱。')
    try:
        media_id = api.request(DRAFT,token=token,document=payload).get('media_id')
        if not isinstance(media_id,str) or not media_id:
            raise Uncertain('微信未返回草稿编号。')
    except Rejected:
        with db:
            db.execute('DELETE FROM receipts WHERE article=?',(key,))
        raise
    except Uncertain as e:
        with db:
            db.execute("UPDATE receipts SET state='unknown',updated=? WHERE article=?",(time.time(),key))
        raise Problem(str(e)+' 草稿可能已经创建，请先登录微信草稿箱核对，再决定是否重试。') from e
    with db:
        db.execute("UPDATE receipts SET state='done',media_id=?,updated=? WHERE article=?",(media_id,time.time(),key))
    return media_id, False


def check_size(content):
    if len(content) >= 20_000 or len(content.encode()) >= 1_000_000:
        raise Problem('排版后的正文超过微信接口的 2 万字符或 1 MB 限制，请精简样式或拆分稿件。')

STYLE = """*{box-sizing:border-box}body{margin:0;background:#f5f4fa;color:#29283d;font:16px/1.65 system-ui,sans-serif}
main{max-width:740px;margin:4vh auto;padding:clamp(18px,4vw,40px);background:white;border:1px solid #ddd9e9;border-radius:16px}
h1{font-size:clamp(24px,5vw,34px);line-height:1.3;margin:0}h2{font-size:20px}p{margin:8px 0 14px}label{display:block;margin:.85em 0}
input:not([type=checkbox]){display:block;width:100%;padding:8px 10px;font:inherit;border:1px solid #ccc8d8;border-radius:6px}
button,a.btn{font:600 16px system-ui;padding:12px 16px;border:1px solid #d5ccdf;border-radius:8px;background:#f4f1f9;color:#453570;cursor:pointer}
button.primary{background:#554194;color:white}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}
small{color:#636075}.status{background:#f5f0fa;padding:13px;border-radius:6px;overflow-wrap:anywhere}
iframe{display:block;width:100%;height:420px;border:1px solid #d6d1df;border-radius:6px}summary{cursor:pointer;margin-top:16px}a{color:#543c91}"""
BRIDGE = """
(() => {
  const parent=window.opener, origin='https://mmifusion.github.io';
  if(!parent || !document.getElementById('package'))return;
  let accepted=false, count=0;
  const ready=()=>{if(!accepted && count++<4)parent.postMessage({type:'mmifusion-assistant-ready'},origin);};
  const tick=setInterval(()=>{ready();if(accepted||count>=4)clearInterval(tick);},900);
  addEventListener('message',event=>{
    if(event.origin!==origin||event.source!==parent||accepted||event.data?.type!=='mmifusion-manuscript')return;
    const file=event.data.file;
    if(!(file instanceof File) || !file.size || file.size>67108864 || !file.name.toLowerCase().endsWith('.zip'))return;
    try{const transfer=new DataTransfer();transfer.items.add(file);document.getElementById('package').files=transfer.files;}
    catch{return;}
    accepted=true;clearInterval(tick);
    document.getElementById('bridge-state').textContent='已接收当前稿件 '+file.name+'，请选择处理方式。';
    parent.postMessage({type:'mmifusion-manuscript-received'},origin);
    window.opener=null;
  });
  ready();
})();
"""
COPY = """
document.getElementById('copy').addEventListener('click',async()=>{
  const markup=document.getElementById('markup').value, plain=document.getElementById('plain').value;
  let ok=false;
  try {
    await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([markup],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]);
    ok=true;
  } catch {
    const onCopy=e=>{if(e.clipboardData){e.preventDefault();e.clipboardData.setData('text/html',markup);e.clipboardData.setData('text/plain',plain);}};
    document.addEventListener('copy',onCopy);
    try{ok=document.execCommand('copy');}catch{}finally{document.removeEventListener('copy',onCopy);}
  }
  document.getElementById('copy-state').textContent=ok?'已复制。请粘贴到微信公众号图文正文区。':'复制权限未开启。请在下方正文预览内全选并复制。';
});
"""


def form(token, message=''):
    app = bool(os.environ.get('WECHAT_APP_ID'))
    secret = bool(os.environ.get('WECHAT_APP_SECRET'))
    return '<h1>微信草稿助手</h1><p>在编辑电脑上处理稿件，上传正文图片或保存到公众号草稿箱。</p>'+(
        '<p class="status" role="alert">'+esc(message)+'</p>' if message else '')+'''
<form action="/sync" method="post" enctype="multipart/form-data" autocomplete="off">
<input type="hidden" name="csrf" value="'''+esc(token)+'''">
<label>投稿包 ZIP<input type="file" id="package" name="package" accept=".zip" required></label>
<small id="bridge-state">可从主站转交当前稿件，或手动选择已下载的 ZIP。</small>
<label>公众号 AppID<input name="appid" autocomplete="off" maxlength="64" placeholder="'''+('已从进程环境读取' if app else 'wx 开头的公众号 AppID')+'''"></label>
<label>公众号 AppSecret<input name="secret" type="password" autocomplete="off" maxlength="192" placeholder="'''+('已从进程环境读取' if secret else '只在本机使用')+'''"></label>
<p><small>凭据只用于本次与微信的 HTTPS 请求。也可以在启动进程的环境中配置 WECHAT_APP_ID 与 WECHAT_APP_SECRET。</small></p>
<fieldset><legend>创建微信草稿所用封面，任选一项</legend>
<label>上传新封面<input type="file" name="cover" accept="image/jpeg,image/png,image/webp"></label>
<label>已有永久封面 media_id<input name="cover_id" autocomplete="off" maxlength="256"></label></fieldset>
<details><summary>投稿信息与重试选项</summary>
<label>替代标题（选填，最多 32 个字）<input name="title" maxlength="32"></label>
<label>替代署名（选填，最多 16 个字）<input name="author" maxlength="16"></label>
<label><input type="checkbox" name="retry_unknown" value="yes"> 我已检查微信草稿箱，确认上次结果未写入，允许再次创建。</label></details>
<div class="actions"><button name="action" value="copy">仅上传图片并复制正文</button><button class="primary" name="action" value="draft">存入微信草稿箱</button></div>
<p><small>复制正文时无需封面。创建草稿后，到公众号后台预览、修改与审核。</small></p></form>'''


def preview(content,title):
    # Imported markup stays inside a sandbox with no scripts or same-origin access.
    frame = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><body>'+content+'</body></html>'
    plain = html.unescape(re.sub(r'<[^>]+>',' ',content))
    return ('<h1>正文已准备好</h1><p>'+esc(title)+'</p><p>本地插图与公式已使用微信图片地址。复制到公众号正文，标题和作者在微信编辑器中填写。</p>'
            '<button class="primary" id="copy" type="button">复制图文正文</button><p id="copy-state" role="status"></p>'
            '<textarea hidden id="markup">'+esc(content)+'</textarea><textarea hidden id="plain">'+esc(plain)+'</textarea>'
            '<iframe sandbox="" title="已上传图片的正文预览" referrerpolicy="no-referrer" srcdoc="'+esc(frame)+'"></iframe>'
            '<p><a href="/">继续处理其他稿件</a></p>')


def read_form(headers, stream):
    try:
        length=int(headers.get('Content-Length',0))
    except ValueError:
        raise Problem('请求长度不正确。')
    if not 0 < length <= MAX_BODY or headers.get('Transfer-Encoding'):
        raise Problem('投稿包与封面过大，或请求格式不受支持。')
    mime=headers.get('Content-Type','')
    if len(mime)>250 or not re.fullmatch(r'multipart/form-data;\s*boundary=(?:"[A-Za-z0-9\-_.]{1,100}"|[A-Za-z0-9\-_.]{1,100})',mime,re.I):
        raise Problem('请使用本机助手表单选择投稿包。')
    data=stream.read(length)
    if len(data)!=length:
        raise Problem('未能读完整个投稿包，请重试。')
    msg=BytesParser(policy=policy.default).parsebytes(('Content-Type: '+mime+'\r\nMIME-Version: 1.0\r\n\r\n').encode()+data)
    if not msg.is_multipart() or not 1<=len(msg.get_payload())<=12:
        raise Problem('表单内容无效。')
    values={}
    for field in msg.iter_parts():
        name=field.get_param('name',header='content-disposition')
        if name not in {'csrf','appid','secret','package','cover','cover_id','retry_unknown','title','author','action'} or name in values or field.is_multipart():
            raise Problem('表单包含无效字段。')
        value=field.get_payload(decode=True) or b''
        if name in ('package','cover'):
            if len(value)>(MAX_ZIP if name=='package' else MAX_FILE):
                raise Problem('文件超过容量上限。')
        else:
            if len(value)>1024:
                raise Problem('表单文字过长。')
            try:
                value=value.decode('utf-8').strip()
            except UnicodeError:
                raise Problem('表单编码无效。')
        values[name]=value
    return values


class Handler(BaseHTTPRequestHandler):
    server_version='MMIFusionDraft/1'

    def log_message(self,*_):
        pass  # Never log user manuscript data, access tokens or secrets.

    def local_host(self):
        return self.headers.get_all('Host') == [self.server.host]

    def page(self, status, body, script=''):
        nonce=secrets.token_urlsafe(20)
        markup=('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
                '<title>微信草稿助手 · 多模态信息融合</title><style>'+STYLE+'</style></head><body><main>'+body+'</main>'
                +('<script nonce="'+nonce+'">'+script+'</script>' if script else '')+'</body></html>').encode()
        self.send_response(status)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.send_header('Content-Length',str(len(markup)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','same-origin')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; "
                         "style-src 'unsafe-inline'; frame-src 'self' about:; img-src https://*.qpic.cn https://*.qlogo.cn; script-src 'nonce-"+nonce+"'")
        self.end_headers()
        self.wfile.write(markup)

    def do_GET(self):
        if not self.local_host():
            return self.page(403,'<p>请从本机回环地址打开助手。</p>')
        if self.path!='/':
            return self.page(404,'<p>页面不存在。</p>')
        self.page(200,form(self.server.csrf),BRIDGE)

    def do_POST(self):
        if not self.local_host() or self.headers.get('Origin')!='http://'+self.server.host:
            return self.page(403,'<p>请在本机助手中操作。</p>')
        if self.path!='/sync':
            return self.page(404,'<p>页面不存在。</p>')
        if not self.server.job.acquire(blocking=False):
            return self.page(409,form(self.server.csrf,'另一份稿件正在处理中，请稍后重试。'),BRIDGE)
        db=None
        try:
            values=read_form(self.headers,self.rfile)
            if not hmac.compare_digest(values.get('csrf','').encode(),self.server.csrf.encode()):
                return self.page(403,'<p>页面已过期，请重新打开本机助手。</p>')
            if values.get('action') not in ('copy','draft'):
                raise Problem('请选择上传图片或创建草稿。')
            db=receipt_db(self.server.store)
            copying=values['action']=='copy'
            result,extra=sync_draft(values.get('package'),values.get('appid') or os.environ.get('WECHAT_APP_ID',''),
                values.get('secret') or os.environ.get('WECHAT_APP_SECRET',''),values.get('cover') or b'',
                values.get('cover_id',''),values.get('title',''),values.get('author',''),
                values.get('retry_unknown')=='yes',db,self.server.api,copying)
            if copying:
                self.page(200,preview(result,extra),COPY)
            else:
                heading='此稿之前已存入微信草稿箱' if extra else '微信已确认收稿'
                self.page(200,'<h1>'+heading+'</h1><p>草稿 media_id</p><p class="status">'+esc(result)+
                          '</p><p><a href="https://mp.weixin.qq.com/" target="_blank" rel="noopener noreferrer">打开微信公众平台草稿箱</a></p>'
                          '<a href="/">继续处理其他稿件</a>')
        except Problem as e:
            self.page(422,form(self.server.csrf,str(e)),BRIDGE)
        except (sqlite3.Error, OSError, ValueError) as e:
            self.page(500,form(self.server.csrf,'本机处理未完成。如果已点击存入草稿，请先在公众号后台核对。'),BRIDGE)
        finally:
            if db is not None:
                db.close()
            self.server.job.release()


def server(port,store):
    site=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    site.host='127.0.0.1:'+str(site.server_port)
    site.csrf=secrets.token_urlsafe(32)
    site.store=str(store)
    site.api=WeChat()
    site.job=threading.Lock()
    return site


def main():
    parser=argparse.ArgumentParser(description='多模态信息融合 · 微信草稿助手')
    parser.add_argument('--port',type=int,default=PORT,help='本机监听端口（默认 8765）')
    args=parser.parse_args()
    try:
        require_pillow()  # check before opening a local listener or reading manuscripts
    except Problem as e:
        sys.exit(str(e))
    os.umask(0o077)
    state=Path.home()/'.mmifusion'
    state.mkdir(mode=0o700,exist_ok=True)
    try:
        site=server(args.port,state/'wechat-draft-receipts.sqlite3')
    except OSError:
        sys.exit('无法使用本机端口。请检查已运行的助手，或指定 --port 8766。')
    print('在浏览器打开 http://'+site.host+'/ 。按 Ctrl+C 退出。',flush=True)
    try:
        site.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        site.server_close()


if __name__=='__main__':
    main()
