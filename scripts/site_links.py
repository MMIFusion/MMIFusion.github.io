"""Check public website destinations before a generated page is published."""
import re
from html.parser import HTMLParser
from urllib.parse import urlsplit


def checked_url(raw):
    # Check the original spelling first. URL parsers can discard whitespace or
    # interpret backslashes differently, changing the destination a reader sees.
    if not isinstance(raw, str) or not raw or raw.startswith('//') or '\\' in raw or any(
        c.isspace() or ord(c) < 32 or ord(c) == 127 for c in raw
    ):
        raise ValueError('expected an explicit web URL or a site-relative link')
    parsed = urlsplit(raw)
    if parsed.scheme or parsed.netloc:
        if (parsed.scheme not in ('http', 'https') or
            not raw.lower().startswith(parsed.scheme + '://') or not parsed.hostname or
            parsed.username is not None or parsed.password is not None):
            raise ValueError('expected an HTTP(S) address without embedded credentials')
        _ = parsed.port  # Also rejects malformed ports.
    return parsed


def check_search_destination(category, href):
    parsed = checked_url(href)
    if category == '论文阅读':
        if (parsed.scheme != 'https' or parsed.hostname != 'mp.weixin.qq.com' or
            parsed.port not in (None, 443) or
            not (parsed.path == '/s' or parsed.path.startswith('/s/'))):
            raise ValueError('paper search results must lead to a WeChat article')
    elif parsed.netloc or not re.fullmatch(r'[a-z][a-z0-9-]*\.html', parsed.path):
        raise ValueError('a directory search result must lead to a local site page')
    return parsed


class PageLinks(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for name, raw in attrs:
            if name in ('href', 'src', 'action', 'formaction', 'poster'):
                checked_url(raw)


def validate_page_links(html, filename):
    parser = PageLinks()
    try:
        parser.feed(html)
        parser.close()
    except ValueError as exc:
        line, _ = parser.getpos()
        raise ValueError(f'{filename}:{line}: {exc}') from exc
