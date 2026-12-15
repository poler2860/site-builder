#!/usr/bin/env python3
"""Pack index.html + vendor/ + src/ into one file: dist/Site Builder.html.

The team only needs that one file. Double-click it to open the editor.
Run:  python3 build.py
"""
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "dist" / "Site Builder.html"


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def inline_css(match):
    href = match.group(1)
    css = read(href)
    if href.endswith("font-awesome.min.css"):
        # Keep only the woff2 font, embedded as base64.
        font = base64.b64encode((ROOT / "vendor/fonts/fontawesome-webfont.woff2").read_bytes()).decode()
        css = re.sub(
            r"@font-face\{[^}]*\}",
            "@font-face{font-family:'FontAwesome';src:url(data:font/woff2;base64,%s) format('woff2');"
            "font-weight:normal;font-style:normal}" % font,
            css,
            count=1,
        )
    return "<style>/* %s */\n%s\n</style>" % (href, css.replace("</style", "<\\/style"))


def inline_js(match):
    src = match.group(1)
    js = read(src).replace("</script", "<\\/script")
    return "<script>/* %s */\n%s\n</script>" % (src, js)


def main():
    html = read("index.html")
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', inline_css, html)
    html = re.sub(r'<script src="([^"]+)"></script>', inline_js, html)
    assert 'src="vendor' not in html and 'href="vendor' not in html, "a file was not inlined"
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print("Wrote %s (%d KB)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1024))


if __name__ == "__main__":
    main()
