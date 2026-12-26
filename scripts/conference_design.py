"""Shared marks for shortcut tiles and their conference cards."""
import html


# Line drawings use the same stroke treatment as the site's navigation icons.
MARKS = {
    'UbiComp': ('#185975', 'M12 9V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v4M12 23v5h8v-5 M11 9h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3 M11 16h3l2-4 2 7 1-3h2'),
    'CSCW': ('#77426b', 'M4 6h17v12H11l-5 4v-4H4z M21 12h7v13h-3v3l-5-3h-6v-7 M8 10h9m-9 4h5'),
    'ICDE': ('#236049', 'M4 8h8v6H4z M20 18h8v6h-8z M4 21h8v6H4z M12 11h4v10h4 M16 21v3h-4 M20 5h8v6h-8z M20 8h-4v3'),
    'SIGMOD': ('#984524', 'M5 9h6m3 0h13M5 16h13m4 0h5M5 23h4m4 0h14 M11 6h3v6h-3z M18 13h4v6h-4z M9 20h4v6H9z'),
    'VLDB': ('#514894', 'M5 9a11 4 0 0 0 22 0 11 4 0 0 0-22 0 M5 9v14a11 4 0 0 0 22 0V9 M5 16a11 4 0 0 0 22 0'),
    'CVPR': ('#32549b', 'M10 5H5v5m17-5h5v5M5 22v5h5m17-5v5h-5 M8 16q8-12 16 0-8 12-16 0Z M19 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'),
    'ICCV': ('#176868', 'M26.5 16a10.5 10.5 0 1 1-21 0 10.5 10.5 0 1 1 21 0Z M12 6l7 10m6-6-7 11m6 2-12-1m1 4-6-11m0-4 11-1'),
    'ECCV': ('#76578b', 'm4 13 12-7 12 7-12 7z M5 18l11 6 11-6 M8 23l8 4 8-4'),
    'AAAI': ('#9a4c35', 'M6 24l9-17 11 17H6Zm5-8h10 M15 7l2 17 M7 24l10-8 9 8'),
    'ACM MM': ('#a03c64', 'M4 14v5m4-9v13m4-18v22m4-17v13m4-10v6m4-11v16m4-11v7'),
    'ICLR': ('#506c32', 'M4 19c3-12 8-16 15-13s12 11 7 17-17 8-19 1 6-18 13-14 6 12 0 13-9-4-5-8'),
    'NeurIPS': ('#63459a', 'M7 7l10 7 8-7M7 25l10-11 8 11M7 7v18m18-18v18 M9 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0'),
    'ICML': ('#28668e', 'M5 5v22h23 M8 10c5 0 3 9 7 9s3-6 6-5 3 7 7 8'),
    'ACL': ('#8c4e73', 'M4 6h20v14H12l-6 5v-5H4z M9 11h10m-10 4h7 M14 24h7l5 4v-5h2V11'),
    'KDD': ('#7e6029', 'm5 8 6-3 7 4-2 7-9 1z M16 16l7 2 4-7 M23 18l1 8-7 1-4-5 M9 11h.8m12 11h.8m5-15h.8'),
    'SIGIR': ('#36744f', 'M22 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z M20 20l8 8 M8 11h10m-10 4h6'),
    'WWW': ('#266c7d', 'M27 16a11 11 0 1 1-22 0 11 11 0 1 1 22 0Z M16 5c-8 5-8 17 0 22 8-5 8-17 0-22Z M6 12h20M6 20h20'),
    'SIGGRAPH': ('#9a482d', 'm16 3 12 22-13 4L4 23z M16 3l-1 26m13-4L9 15l-5 8m5-8 12-3'),
    'IEEE VR': ('#43599b', 'M6 10h20l3 10-3 3h-6l-4-4-4 4H6l-3-3z M8 14h4v3H8zm12 0h4v3h-4z M11 7h10'),
    'IEEE VIS': ('#38634d', 'M5 5v22h23 M10 21V13h3v8zm7 0V7h3v14zm7 0v-9h3v9z'),
    'CHI': ('#844b4d', 'm11 8 1 17 4-6 6 7 3-2-6-7 7-1z M7 5L5 3m5 1 1-2M6 9l-3 1'),
    'UIST': ('#665a29', 'M5 8h11m6 0h5M5 16h4m6 0h12M5 24h14m6 0h2 M16 5h6v6h-6zm-7 8h6v6H9zm10 8h6v6h-6z'),
}
FALLBACK = ('#554284', 'M5 7h22v20H5z M5 12h22 M10 4v6m12-6v6')


def identity(conference):
    label = conference['name'].partition(' ·')[0]
    name, _, year = label.rpartition(' ')
    return MARKS.get(name if len(year) == 4 and year.isdigit() else label, FALLBACK)


def mark(conference):
    _, path = identity(conference)
    return (f'<svg class="conference-mark" viewBox="0 0 32 32" fill="none" stroke="currentColor" '
            f'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" '
            f'focusable="false"><path d="{html.escape(path, quote=True)}"/></svg>')
