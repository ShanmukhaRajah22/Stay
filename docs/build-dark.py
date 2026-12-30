"""Render README.md and api.md into a dark offline page. Requires Mistune 3."""

import os
import re
from html import escape
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import mistune


DOCS = Path(__file__).resolve().parent
README = DOCS.parent / "README.md"
API = DOCS / "api.md"
OUTPUT = DOCS / "index.html"


def slug(text):
    return re.sub(r"[^\w -]", "", text.lower()).replace(" ", "-")


class DarkRenderer(mistune.HTMLRenderer):
    def __init__(self, source):
        super().__init__()
        self.source = source

    def heading(self, text, level, **attrs):
        anchor = slug(re.sub(r"<[^>]+>", "", text))
        return f'<h{level} id="{anchor}">{text}</h{level}>\n'

    def destination(self, url):
        parsed = urlsplit(url)
        if parsed.scheme or parsed.netloc or not parsed.path:
            return url
        target = (self.source.parent / parsed.path).resolve()
        if target in (README, API, OUTPUT):
            anchor = parsed.fragment or {README: "stay", API: "stay-api-reference", OUTPUT: "stay"}[target]
            return f"#{anchor}"
        return urlunsplit(("", "", os.path.relpath(target, DOCS), parsed.query, parsed.fragment))

    def link(self, text, url, title=None):
        return super().link(text, self.destination(url), title)

    def image(self, text, url, title=None):
        return super().image(text, self.destination(url), title)


def render(source):
    markdown = mistune.create_markdown(renderer=DarkRenderer(source), plugins=["table", "url"])
    return markdown(source.read_text(encoding="utf-8"))


style = """
:root { color-scheme: dark; background: #08090a; color: #eceeea; font: 16px/1.65 system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; }
a { color: #a5dfbd; text-underline-offset: .2em; }
a:hover { color: #fff; }
a:focus-visible { outline: 2px solid #a5dfbd; outline-offset: 3px; }
.layout { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: clamp(2rem, 5vw, 5rem); max-width: 100rem; margin: 0 auto; padding: 3rem clamp(1.2rem, 5vw, 4rem); }
nav { position: sticky; top: 2rem; align-self: start; border-right: 1px solid #252a2b; padding-right: 1.25rem; }
nav a { display: block; padding: .33rem 0; color: #d7dfd9; text-decoration: none; font-size: .9rem; }
nav a:hover { text-decoration: underline; }
nav strong { display: block; margin: .75rem 0 .4rem; color: #a5dfbd; }
nav .brand { font: 2.6rem/1 Georgia, serif; color: #f1ecda; margin-bottom: 1.25rem; }
main { min-width: 0; }
h1, h2, h3 { color: #f3efe0; line-height: 1.15; scroll-margin-top: 1.5rem; }
h1 { font: clamp(3rem, 8vw, 5.6rem)/.95 Georgia, serif; margin: 0 0 1.4rem; }
h2 { font: clamp(2rem, 5vw, 3rem)/1.08 Georgia, serif; margin: 3rem 0 1rem; }
h3 { font-size: 1.3rem; margin: 2.3rem 0 .8rem; }
p, ul, ol { max-width: 80ch; }
main > p:has(> img) { max-width: none; }
img { display: block; max-width: 100%; height: auto; border-radius: .65rem; }
pre, table { max-width: 100%; margin: 1.2rem 0; }
pre { padding: 1.1rem; border: 1px solid #292f30; border-radius: .65rem; overflow: auto; background: #111416; }
code { font: .9em/1.5 ui-monospace, monospace; color: #e9d8af; }
:not(pre) > code { background: #161a1c; padding: .08em .25em; border-radius: .25em; overflow-wrap: anywhere; }
table { display: block; overflow-x: auto; border-spacing: 0; }
th, td { padding: .65rem .85rem; text-align: left; vertical-align: top; border-bottom: 1px solid #262b2e; }
th { background: #161a1c; color: #f1ecda; }
td:has(img) { min-width: 10rem; width: 1%; padding: .35rem; }
td:has(img) img { width: 100%; }
#stay-api-reference { border-top: 1px solid #2a3430; padding-top: 3.5rem; margin-top: 4rem; }
@media (max-width: 800px) { .layout { display: block; padding-top: 1.5rem; } nav { position: static; border-right: 0; border-bottom: 1px solid #292f30; padding: 0 0 1rem; margin-bottom: 2rem; } nav a { display: inline-block; margin-right: .9rem; } nav .brand { display: block; } }
"""

navigation = {
    "Guide": ["Quick start", "Product walkthrough", "Architecture", "File structure", "Checks", "Bundled photography"],
    "API reference": ["Conventions", "Accounts and sessions", "Public listings and reviews", "Site Admin listings", "Bookings", "Search and AI"],
}
sidebar = ['<a class="brand" href="#stay">Stay.</a>']
for section, headings in navigation.items():
    sidebar.append(f"<strong>{escape(section)}</strong>")
    sidebar.extend(f'<a href="#{slug(heading)}">{escape(heading)}</a>' for heading in headings)

OUTPUT.write_text(f'''<!doctype html>
<!-- Generated from README.md and docs/api.md by docs/build-dark.py. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stay documentation</title>
<style>{style}</style>
</head>
<body>
<div class="layout">
<nav aria-label="Documentation contents">{"".join(sidebar)}</nav>
<main>{render(README)}
{render(API)}</main>
</div>
</body>
</html>
''', encoding="utf-8")
