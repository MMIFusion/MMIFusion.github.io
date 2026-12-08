"""Policy fixtures for ordinary directory URLs and generated download names."""
import unittest

from portal import download_records
from site_links import check_search_destination, checked_url, validate_page_links


class PublicDestinations(unittest.TestCase):
    def test_scholarly_links(self):
        for address in ('about.html#connect', '#content', '/assets/favicon.png',
                        'https://example.org/paper?a=1', 'http://example.org/archive.pdf'):
            checked_url(address)
        for address in ('//example.org/paper', 'file:///notes.txt', 'partial address', 'https:/'):
            with self.subTest(address=address), self.assertRaises(ValueError):
                checked_url(address)
        validate_page_links('<a href="papers.html?q=A&amp;B">论文</a>', 'example.html')
        with self.assertRaisesRegex(ValueError, 'example.html'):
            validate_page_links('<form action="file:///notes.txt"></form>', 'example.html')

    def test_index_destinations(self):
        check_search_destination('站内服务', 'about.html#updates')
        check_search_destination('论文阅读', 'https://mp.weixin.qq.com/s/example')
        for kind,url in [('站内服务','https://example.org/news'), ('论文阅读','https://mp.weixin.qq.com/')]:
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                check_search_destination(kind,url)

    def test_download_identifiers_and_data(self):
        conf={'source':'https://example.org/dates','events':[{'id':'spring-2027'}]}
        self.assertEqual(download_records([conf],[],[])[0][0][1]['id'],'spring-2027')
        for ident in ('spring/2027', 'spring conference', 'mmifusion-calendar'):
            with self.subTest(ident=ident), self.assertRaises(ValueError):
                download_records([dict(conf,events=[{'id':ident}])],[],[])
        with self.assertRaises(ValueError):
            download_records([conf,conf],[],[])
        with self.assertRaises(ValueError):
            download_records([dict(conf,source='drafts/calendar.html')],[],[])
        with self.assertRaises(ValueError):
            download_records([],[],[{'id':'blue','colors':['navy']}])


if __name__=='__main__':
    unittest.main()
