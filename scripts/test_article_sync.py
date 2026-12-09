"""Run all three import paths against isolated exports and check the archive clock."""
from contextlib import ExitStack, redirect_stdout
from datetime import datetime, timedelta
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from article_sync import BEIJING
import import_articles
import import_stats
import merge_articles


class ArticleSyncTest(unittest.TestCase):
    def test_import_and_merge(self):
        with TemporaryDirectory() as tmp, ExitStack() as mocks:
            root = Path(tmp)
            data = root / 'data'
            data.mkdir()
            for module in (import_articles, import_stats, merge_articles):
                mocks.enter_context(patch.object(module, 'ROOT', root))
            clock = mocks.enter_context(patch('article_sync.datetime'))
            now = datetime(2027, 1, 4, 0, 15, tzinfo=BEIJING)

            index = data / 'articles.json'
            def stamp():
                return json.loads(index.read_text())['syncedAt']

            def run(module, *args):
                with patch('sys.argv', [module.__name__, *map(str, args)]), redirect_stdout(io.StringIO()):
                    module.main()

            old = root / 'old.xlsx'
            old.write_bytes(b'old')
            new = root / 'new.xlsx'
            new.write_bytes(b'new')
            url = 'https://mp.weixin.qq.com/s/old'
            rows = {1: dict(B='文章标题', F='文章链接', J='阅读数', K='点赞数', N='在看数', O='转发数'),
                    2: dict(B='旧文', C='2027-01-01', D='1', F=url, J='10', K='1', N='0', O='2')}
            mocks.enter_context(patch.object(import_articles, 'read_rows', lambda _: rows.items()))
            mocks.enter_context(patch.object(import_stats, 'read_rows', lambda _: rows.items()))
            clock.now.return_value = now
            run(import_articles, old, '--snapshot-date', '2027-01-02')
            self.assertEqual(stamp(), now.isoformat())
            clock.now.return_value = now + timedelta(minutes=1)
            run(import_articles, old, '--snapshot-date', '2027-01-02')
            self.assertEqual(stamp(), now.isoformat())
            run(import_stats, old)
            self.assertEqual(stamp(), (now + timedelta(minutes=1)).isoformat())
            clock.now.return_value = now + timedelta(minutes=2)
            run(import_stats, old)
            self.assertEqual(stamp(), (now + timedelta(minutes=1)).isoformat())
            rows[2]['J'] = '13'
            run(import_stats, old)
            self.assertEqual(stamp(), (now + timedelta(minutes=2)).isoformat())

            headers = dict(A='标题', I='阅读次数', U='分享次数', AB='在看数', AC='点赞数', AA='收藏数')
            story = dict(A='新文', B='1', C='2027-01-02', D=1, E=2)
            parsed = {old: dict(rows=rows, sheet='微信文章导出', links={}),
                      new: dict(rows={2: headers, 3: story}, sheet='Sheet1',
                                links={'A3': 'https://mp.weixin.qq.com/s/new'})}
            mocks.enter_context(patch.object(merge_articles, 'read_source', lambda src: parsed[src]))
            args = (old, new, '--old-date', '2027-01-02', '--new-date', '2027-01-03',
                    '--workbook-data', root / 'merged.json')
            clock.now.return_value = now + timedelta(minutes=3)
            run(merge_articles, *args)
            self.assertEqual(stamp(), (now + timedelta(minutes=3)).isoformat())
            archive = json.loads(index.read_text())
            self.assertEqual((len(archive['articles']), archive['latestArticleDate'], archive['snapshotDate']),
                             (2, '2027-01-02', '2027-01-03'))
            before = [p.read_bytes() for p in (index, data / 'article-stats.json')]
            clock.now.return_value = now + timedelta(days=1)
            run(merge_articles, *args)
            self.assertEqual(before, [p.read_bytes() for p in (index, data / 'article-stats.json')])
            parsed[new]['links'].clear()
            with self.assertRaisesRegex(ValueError, 'no title hyperlink'):
                run(merge_articles, *args)
            self.assertEqual(before, [p.read_bytes() for p in (index, data / 'article-stats.json')])


if __name__ == '__main__':
    unittest.main()
