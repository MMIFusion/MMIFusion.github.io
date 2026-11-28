"""Check the public update timeline and its latest entry for a website release."""
import argparse
import hashlib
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


def check_dataset_archive():
    entries = json.loads((ROOT / 'data/dataset-updates.json').read_text())
    validate(entries)
    # Hash of 'git log --format="%H %cI" 4fc74fe' in the original Datasets repository.
    # This preserves every historical ID and exact local time, while allowing copy edits.
    expected = '9cda9f181908dd62f47574b8cf58388054b6f822524dd788ded94514ef672dd2'
    history = ''.join(f"{row['commit']} {row['time']}\n" for row in entries)
    if len(entries) != 36 or hashlib.sha256(history.encode()).hexdigest() != expected:
        raise ValueError('数据资源独立站归档应包含并入版本 7f997a2 及之前的全部 35 条记录，以及 4fc74fe 迁移收尾记录的准确时间')
    return len(entries)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True)


def check_history(entries):
    """Require a linked, accurately dated entry for every pre-timeline revision."""
    if git('rev-parse', '--is-shallow-repository').strip() == 'true':
        raise ValueError('完整历史核对需要包含全部提交的检出，请先运行 git fetch --unshallow')
    first_log = git('log', '--reverse', '--diff-filter=A', '--format=%H', '--', LOG).splitlines()[0]
    historical = set(git('rev-list', first_log).splitlines())
    times = dict(line.split() for line in git('log', '--format=%H %cI').splitlines())
    linked, bases = set(), set()
    for entry in entries:
        revision, after = entry.get('commit'), entry.get('after')
        if after:
            if after not in times or after in bases:
                raise ValueError(f'更新的前一版本不存在或重复：{after}')
            bases.add(after)
        if not revision:
            if not after:
                raise ValueError(f'更新缺少可核对的前一版本：{entry["title"]}')
            continue
        if revision in linked or revision not in times:
            raise ValueError(f'历史更新重复或版本不在仓库内：{revision}')
        if datetime.fromisoformat(times[revision]) != datetime.fromisoformat(entry['time']):
            raise ValueError(f'历史时间与提交不符：{revision}')
        linked.add(revision)
    missing = historical - linked
    if missing:
        raise ValueError('缺少历史版本的更新记录：' + ', '.join(sorted(missing)))
    return len(historical)


def published_file(path):
    return (path.endswith('.html') or path.startswith(('assets/', 'data/', 'downloads/'))
            or path in {'robots.txt', 'sitemap.xml', 'CNAME', '.nojekyll'})


def check_release(base, entries):
    if not git('ls-tree', '--name-only', base, '--', LOG).strip():
        return  # First release with a validated public timeline.
    before = json.loads(git('show', f'{base}:{LOG}'))
    # A release keeps its "after" ID even when its final commit is filled in.
    # The original retrospective records use "commit" as their permanent ID.
    for field in ('after', 'commit'):
        old_ids = {row[field] for row in before if field in row}
        new_ids = {row[field] for row in entries if field in row}
        if old_ids - new_ids:
            raise ValueError(f'请保留已发布记录的 {field} 标识和对应条目')
    paths = git('diff', '--name-only', '-z', '--no-renames', base, '--').split('\x00')
    published = {path for path in paths if published_file(path)}
    if not (published - {LOG}):
        return
    # Copy edits on historical records regenerate About. Tests, checks and
    # maintenance notes can accompany these corrections without creating a release.
    page_source_changed = any(p.startswith('scripts/') and not p.startswith(('scripts/test_', 'scripts/check')) for p in paths)
    if published == {LOG, 'about.html'} and not page_source_changed:
        return
    latest_before = before[0]
    if not entries[0].get('after') or any(row.get('after') == entries[0]['after'] for row in before):
        raise ValueError('本次网站更新需要新条目，after 填写更新前对应的版本')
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
    archived = check_history(entries)
    dataset_count = check_dataset_archive()
    if args.base and args.base.strip('0'):
        check_release(args.base, entries)
    print(f"PASS: {len(entries)} dated website updates, all {archived} historical commits accounted for, {dataset_count} independent dataset updates; latest {entries[0]['time']}.")
