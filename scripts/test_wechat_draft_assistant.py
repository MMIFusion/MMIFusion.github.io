"""Exercise official API payloads and failure paths without live account credentials."""
import hashlib
import http.client
import importlib.util
import io
import json
import re
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch
import zipfile
from pathlib import Path

from PIL import Image, PngImagePlugin

SPEC = importlib.util.spec_from_file_location('wechat_helper', Path(__file__).resolve().parents[1]/'downloads/wechat-draft-assistant.py')
helper = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(helper)


def pixel(color, fmt='PNG'):
    out=io.BytesIO()
    Image.new('RGB',(25,10),color).save(out,fmt)
    return out.getvalue()


def package(extra_img='', missing=None, filename=None, title='红外与可见光'):
    manifest={'format':'mmifusion-submission','version':1,'title':title,'author':'研究组','missing':missing or []}
    html=('<!doctype html><html><head><style>unwanted</style></head><body><main><section style="color:#334455">'
          '<section data-submission-meta=""><h1>重复标题</h1><p>重复作者</p></section><section data-submission-body="">'
          '<p style="text-align:justify;background-image:url(https://example.com)">灰度对照</p><img src="media/source.png">'
          '<img src="formulas/formula-001.png"><img src="media/source.png">'+extra_img+'</section></section></main></body></html>')
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as z:
        z.writestr('manifest.json',json.dumps(manifest,ensure_ascii=False))
        z.writestr('article.html',html)
        z.writestr('media/source.png',pixel('green'))
        z.writestr('formulas/formula-001.png',pixel('white'))
        if filename:
            z.writestr(filename,'unused')
    return out.getvalue()


class FakeAPI:
    def __init__(self):
        self.requests=[]
        self.images=[]
        self.fail=None

    def image(self,url,limit=helper.MAX_FILE):
        self.images.append(url)
        data = pixel('red')
        if len(data)>limit:
            raise helper.Problem('图片超过本次可用容量')
        return data

    def request(self,endpoint,**kwargs):
        self.requests.append((endpoint,kwargs))
        if endpoint==helper.TOKEN:
            assert kwargs['document']['force_refresh'] is False
            return {'access_token':'test-access'}
        assert kwargs['token']=='test-access'
        if endpoint==helper.UPLOAD:
            data,kind=kwargs['media']
            assert kind in ('png','jpeg') and 0<len(data)<1_000_000
            return {'url':'http://mmbiz.qpic.cn/test/'+hashlib.sha256(data).hexdigest()}
        if endpoint==helper.MATERIAL:
            assert kwargs['query']=={'type':'image'}
            return {'media_id':'permanent-thumb'}
        assert endpoint==helper.DRAFT
        if self.fail:raise self.fail
        return {'media_id':'draft-in-wechat'}


class AssistantTests(unittest.TestCase):
    def setUp(self):
        self.api=FakeAPI()
        self.db=helper.receipt_db(':memory:')
        self.raw=package()
        self.defaults=dict(raw=self.raw,appid='wx'+'1'*16,secret='fixture',cover=pixel('blue'),cover_id='',title_override='',
                           author_override='',retry_unknown=False,db=self.db,api=self.api)

    def tearDown(self):
        self.db.close()

    def sync(self,**changes):
        return helper.sync_draft(**dict(self.defaults,**changes))

    def test_decoder_version_and_supported_formats(self):
        for version in ('11.3.0','13.0.0rc1','13.1.0.dev1'):
            with self.subTest(version=version),patch('PIL.__version__',version),patch.object(Image,'open') as opener:
                with self.assertRaisesRegex(helper.Problem,'Pillow 13.0.0'):
                    helper.prepare_image(b'', '示例图', 1_000_000)
                opener.assert_not_called()
        with self.assertRaisesRegex(helper.Problem,'无法解码图片'):
            helper.prepare_image(pixel('green','TIFF'),'普通 TIFF 图',1_000_000)
        gif=io.BytesIO()
        Image.new('RGB',(4,4),'red').save(gif,'GIF',save_all=True,append_images=[Image.new('RGB',(4,4),'blue')])
        with self.assertRaisesRegex(helper.Problem,'为动画'):
            helper.prepare_image(gif.getvalue(),'动画',1_000_000)

    def test_upload_draft_and_duplicate_receipt(self):
        self.assertEqual(self.sync(),('draft-in-wechat',False))
        self.assertEqual([e for e,_ in self.api.requests],[helper.TOKEN,helper.UPLOAD,helper.UPLOAD,helper.MATERIAL,helper.DRAFT])
        d=self.api.requests[-1][1]['document']['articles'][0]
        self.assertEqual((d['title'],d['author'],d['thumb_media_id']),('红外与可见光','研究组','permanent-thumb'))
        self.assertEqual(d['content'].count('src="https://mmbiz.qpic.cn/'),3)
        self.assertIn('text-align:justify',d['content'])
        for s in ('重复作者','重复标题','<main','background-image','data-submission-meta'):
            self.assertNotIn(s,d['content'])
        self.assertEqual(self.sync(),('draft-in-wechat',True))
        self.assertEqual(len(self.api.requests),5)

    def test_copy_images_then_draft_reuses_uploads(self):
        self.raw=package('<img src="https://mmbiz.qpic.cn/some/image">')
        html,title=self.sync(raw=self.raw,copy_only=True,cover=b'')
        self.assertEqual(title,'红外与可见光')
        self.assertEqual(html.count('src="https://mmbiz.qpic.cn/'),4)
        self.assertEqual([e for e,_ in self.api.requests],[helper.TOKEN,helper.UPLOAD,helper.UPLOAD,helper.UPLOAD])
        self.assertEqual(self.api.images,['https://mmbiz.qpic.cn/some/image'])
        self.sync(raw=self.raw,cover=b'',cover_id='existing_cover')
        self.assertEqual(self.api.requests[-1][1]['document']['articles'][0]['thumb_media_id'],'existing_cover')
        self.assertEqual(sum(e==helper.UPLOAD for e,_ in self.api.requests),3)

    def test_remote_images_share_package_budget_before_upload(self):
        remote = '<img src="https://mmbiz.qpic.cn/test/first"><img src="https://mmbiz.qpic.cn/test/second">'
        raw = package(remote)
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            archive_bytes = sum(item.file_size for item in z.infolist())
        # Give the fake server two small, entirely ordinary image files. Use
        # a test-specific budget, without allocating production-sized data.
        image = Image.effect_noise((96,96),65).convert('RGB')
        stream=io.BytesIO();image.save(stream,'PNG');data=stream.getvalue()
        budget=len(pixel('green')) + len(pixel('white')) + len(data) + 2
        self.assertLess(archive_bytes,budget)
        requests=[]
        def read(url,limit):
            requests.append(limit)
            if len(data)>limit:
                raise helper.Problem('图片超过本次可用容量')
            return data
        with patch.object(helper,'MAX_MEDIA_TOTAL',budget), patch.object(self.api,'image',side_effect=read):
            with self.assertRaisesRegex(helper.Problem,'容量'):
                self.sync(raw=raw)
        self.assertEqual(requests,[len(data)+2,2])
        self.assertEqual([e for e,_ in self.api.requests],[helper.TOKEN])

    def test_uploaded_png_has_no_text_note_and_preserves_pixels(self):
        info=PngImagePlugin.PngInfo();info.add_text('Description','internal draft note')
        image=Image.new('RGBA',(25,10),(21,91,170,128))
        source=io.BytesIO();image.save(source,'PNG',pnginfo=info)
        result,kind=helper.prepare_image(source.getvalue(),'图.png',1_000_000)
        self.assertEqual(kind,'png')
        with Image.open(io.BytesIO(result)) as clean:
            self.assertEqual(clean.tobytes(),image.tobytes());self.assertEqual(clean.text,{})

    def test_clean_jpeg_keeps_encoding_and_exif_orientation_survives_cleaning(self):
        ordinary=pixel('green','JPEG')
        self.assertEqual(helper.prepare_image(ordinary,'照片.jpg',1_000_000),(ordinary,'jpeg'))
        image=Image.new('RGB',(32,16),'green');meta=image.getexif()
        meta[274]=6;meta[270]='internal draft note'
        source=io.BytesIO();image.save(source,'JPEG',exif=meta)
        media,kind=helper.prepare_image(source.getvalue(),'带方向信息.jpg',1_000_000)
        self.assertEqual(kind,'jpeg')
        with Image.open(io.BytesIO(media)) as actual:
            self.assertEqual(actual.size,(16,32));self.assertFalse(actual.getexif())

    def test_uncertain_draft_never_replayed_silently(self):
        self.api.fail=helper.Uncertain('连接中断。')
        with self.assertRaisesRegex(helper.Problem,'可能已经创建'):
            self.sync()
        self.api.fail=None
        with self.assertRaisesRegex(helper.Problem,'尚未确认'):
            self.sync()
        self.assertEqual(sum(e==helper.DRAFT for e,_ in self.api.requests),1)
        self.assertEqual(self.sync(retry_unknown=True),('draft-in-wechat',False))

    def test_definitive_failure_is_retryable(self):
        self.api.fail=helper.Rejected('微信拒绝了请求（40164）。')
        with self.assertRaisesRegex(helper.Problem,'40164'):
            self.sync()
        self.api.fail=None
        self.assertEqual(self.sync(),('draft-in-wechat',False))

    def test_bad_input_has_no_remote_side_effects(self):
        cases=[{'cover':b''},{'cover_id':'also-set'},{'appid':''},{'secret':''},{'raw':b'nonsense'},
               {'raw':package(filename='../escape')},{'raw':package(missing=[{'source':'https://foreign.example/a','label':'图2'}])},
               {'raw':package('<img src="https://foreign.example/i.png">')},{'raw':package(title='测'*33)},
               {'raw':package('<img src="media/missing">')},{'cover':b'invalid png'}]
        for case in cases:
            with self.subTest(case=list(case)),self.assertRaises(helper.Problem):
                self.sync(**case)
        self.assertFalse(self.api.requests)

    def test_revalidation_and_frame_isolation(self):
        x=helper.Article('<main><section><script>ignored()</script><p onload="ignored()" style="color:red;position:fixed">安全正文</p><a href="javascript:void(0)">文本</a></section></main>').render({})
        self.assertEqual(x,'<section><p style="color:red">安全正文</p><a>文本</a></section>')
        page=helper.preview(x,'测试')
        self.assertIn('<iframe sandbox=""',page)
        self.assertNotIn('allow-same-origin',page)
        for candidate in ['https://mmbiz.qpic.cn.example/a','https://wrong@mmbiz.qpic.cn/a','https://mmbiz.qpic.cn:123/a']:
            self.assertFalse(helper.wx_url(candidate))
        self.assertIn('event.origin!==origin||event.source!==parent',helper.BRIDGE)

    def test_supported_format_converts_to_png(self):
        data,typ=helper.prepare_image(pixel('red','WEBP'),'figure.webp',1_000_000)
        self.assertEqual(typ,'png')
        self.assertTrue(data.startswith(b'\x89PNG'))
        varied=Image.effect_noise((460,300),110).convert('RGB')
        s=io.BytesIO();varied.save(s,'PNG')
        smaller,kind=helper.prepare_image(s.getvalue(),'noisy.png',20_000)
        self.assertLess(len(smaller),20000)
        with Image.open(io.BytesIO(smaller)) as out:
            self.assertLess(out.width,460)


class HttpTests(unittest.TestCase):
    def test_local_upload_and_origin_guards(self):
        with tempfile.TemporaryDirectory() as tmp:
            srv=helper.server(0,Path(tmp)/'receipts.sqlite3')
            srv.api=FakeAPI()
            thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
            def req(method,path,body=None,headers=None):
                c=http.client.HTTPConnection('127.0.0.1',srv.server_port,timeout=10)
                try:
                    c.request(method,path,body,headers or {});r=c.getresponse()
                    return r.status,r.read().decode()
                finally:c.close()
            def post(token,origin):
                fields={'action':'draft','csrf':token,'cover_id':'old-cover','appid':'wx'+'1'*16,
                        'secret':'fixture-secret','package':package()}
                boundary='mmif123'
                chunks=[]
                for name,value in fields.items():
                    filename='; filename="paper.zip"' if isinstance(value,bytes) else ''
                    chunks.append(('--'+boundary+'\r\nContent-Disposition: form-data; name="'+name+'"'+filename+'\r\n\r\n').encode()+
                                  (value if isinstance(value,bytes) else value.encode())+b'\r\n')
                data=b''.join(chunks)+('--'+boundary+'--\r\n').encode()
                return req('POST','/sync',data,{'Content-Type':'multipart/form-data; boundary='+boundary,'Origin':origin})
            try:
                self.assertEqual(req('GET','/',headers={'Host':'foreign.example'})[0],403)
                status,page=req('GET','/');self.assertEqual(status,200)
                csrf=re.search(r'name="csrf" value="([^"]+)',page)[1];origin='http://'+srv.host
                self.assertEqual(post(csrf,'https://another.example')[0],403)
                self.assertEqual(post('wrong',origin)[0],403)
                self.assertFalse(srv.api.requests)
                status,done=post(csrf,origin)
                self.assertEqual(status,200)
                self.assertIn('draft-in-wechat',done)
                self.assertNotIn('fixture-secret',done)
            finally:
                srv.shutdown();srv.server_close();thread.join(timeout=2)


if __name__=='__main__':
    unittest.main()
