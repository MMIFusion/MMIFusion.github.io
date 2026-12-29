"""Browser policy for GitHub Pages, which cannot set custom HTTP response headers."""
import base64
import hashlib
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'assets'
BOOTSTRAP = (ASSETS / 'page-bootstrap.js').read_text()
METRIC_PRELOAD = (ASSETS / 'metric-preload.js').read_text()
PREFETCH = (ASSETS / 'navigation-prefetch.json').read_text().strip()


def script_hash(source):
    # Hash trusted source files, never scripts found by parsing the output or a draft.
    digest = hashlib.sha256(source.encode('utf-8')).digest()
    return "'sha256-" + base64.b64encode(digest).decode('ascii') + "'"


def meta(filename):
    studio = filename == 'submission.html'
    inline = [BOOTSTRAP, (ASSETS / 'live-bar.js').read_text(), PREFETCH,
              PREFETCH.replace('"moderate"', '"conservative"')]
    if studio:
        inline.append((ASSETS / 'submission-fragment.js').read_text())
    if filename == 'metrics.html':
        inline.append(METRIC_PRELOAD)
    policy = [
        "default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'self'",
        "script-src 'self' " + ' '.join(map(script_hash, inline)),
        "script-src-attr 'none'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
        # Imported images can be hosted by the author; local uploads use blob/data URLs.
        "img-src 'self' data: blob:" + (' https:' if studio else ''),
        "connect-src 'self' " + ('https: blob: data:' if studio else 'https://bsz.saop.cc/api'),
        "worker-src 'self'", "frame-src " + ("'self'" if studio else "'none'")
    ]
    return ('<meta http-equiv="Content-Security-Policy" content="' + '; '.join(policy) + '">' +
            '<meta name="referrer" content="no-referrer">')
