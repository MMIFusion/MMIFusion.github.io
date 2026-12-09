"""Write imported article data and keep one archive-wide sync time in Beijing time."""
from datetime import datetime, timedelta, timezone
import json

BEIJING = timezone(timedelta(hours=8))


def save_archive(directory, *, articles=None, stats=None):
    """An unchanged re-import does not move the timestamp shown to readers."""
    index = directory / 'articles.json'
    counts = directory / 'article-stats.json'
    previous = json.loads(index.read_text()) if index.exists() else {}
    archive = dict(previous if articles is None else articles)
    if not archive.get('articles'):
        raise ValueError('Cannot record a sync without an article index')

    old_content = {k: v for k, v in previous.items() if k != 'syncedAt'}
    archive.pop('syncedAt', None)
    stats_changed = stats is not None and (not counts.exists() or json.loads(counts.read_text()) != stats)
    if archive == old_content and not stats_changed and previous.get('syncedAt'):
        return

    def write(path, value):
        path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

    # Write the new counts before reporting their sync in the public index.
    if stats_changed:
        write(counts, stats)
    archive = {'syncedAt': datetime.now(BEIJING).isoformat(timespec='seconds'), **archive}
    write(index, archive)
