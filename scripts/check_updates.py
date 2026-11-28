"""Check the public update timeline and its latest entry for a website release."""
import argparse
import json
import subprocess
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOG = 'data/updates.json'


def validate(entries):
    if not isinstance(entries, list) or not entries:
        raise ValueError('内容更新日志至少需要一条记录')
    previous = None
    for index, entry in enumerate(entries, start=1):
        stamp = datetime.fromisoformat(entry['time'])
        if stamp.utcoffset() != timedelta(hours=8) or (previous and stamp > previous):
            raise ValueError(f'第 {index} 条更新须使用北京时间，按时间从新到旧排列')
        if not entry['title'].strip() or not isinstance(entry['changes'], list) or not entry['changes']:
            raise ValueError(f'第 {index} 条更新缺少标题或具体内容')
        if any(not isinstance(change, str) or not change.strip() for change in entry['changes']):
            raise ValueError(f'第 {index} 条更新含有空白内容')
        previous = stamp


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True)


def published_file(path):
    return (path.endswith('.html') or path.startswith(('assets/', 'data/', 'downloads/'))
            or path in {'robots.txt', 'sitemap.xml', 'CNAME', '.nojekyll'})


def check_release(base, entries):
    paths = git('diff', '--name-only', '-z', '--no-renames', base, '--').split('\x00')
    published = {path for path in paths if published_file(path)}
    if not (published - {LOG}):
        return
    # Correcting a historical entry also regenerates its copy on the About page.
    if published == {LOG, 'about.html'} and not any(p.startswith('scripts/') for p in paths):
        return
    if not git('ls-tree', '--name-only', base, '--', LOG).strip():
        return  # First release with a validated public timeline.
    latest_before = json.loads(git('show', f'{base}:{LOG}'))[0]
    if entries[0]['changes'] == latest_before['changes']:
        raise ValueError('网站已修改，请在 data/updates.json 最新条目写明本次的时间和具体更新')
    if datetime.fromisoformat(entries[0]['time']) < datetime.fromisoformat(latest_before['time']):
        raise ValueError('本次更新时间早于上次发布记录')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', help='previous release commit to compare with the built site')
    args = parser.parse_args()
    entries = json.loads((ROOT / LOG).read_text())
    validate(entries)
    if args.base and args.base.strip('0'):
        check_release(args.base, entries)
    print(f"PASS: {len(entries)} dated website updates; latest {entries[0]['time']}.")
