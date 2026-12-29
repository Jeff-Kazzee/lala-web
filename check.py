"""Smoke-test the generated page without a browser or network."""
from html.parser import HTMLParser
from pathlib import Path
import re

root = Path("dist")
ids, targets, files, downloads = set(), set(), set(), []
preloads, scripts, canonicals = set(), [], []


class Page(HTMLParser):
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script":
            assert "src" not in values
            scripts.append(values["data-play"])
        if tag == "link" and values.get("rel") == "modulepreload":
            preloads.add(values["href"])
        if tag == "link" and values.get("rel") == "canonical":
            canonicals.append(values["href"])
        if "id" in values:
            assert values["id"] not in ids, values["id"]
            ids.add(values["id"])
        for key in ("for", "popovertarget"):
            if key in values:
                targets.add(values[key])
        for key in ("href", "src"):
            url = values.get(key, "")
            if url.startswith("#"):
                targets.add(url[1:])
            if url.startswith("/"):
                files.add(url)
            if values.get("class") == "installer" and key == "href":
                assert url.startswith("https://github.com/Jeff-Kazzee/lala/releases/download/")
                downloads.append(url)


html = (root / "index.html").read_text(encoding="utf-8")
Page().feed(html)
# Load ticket controls before either view, without waiting on a network response.
assert len(scripts) == 1 and re.fullmatch(r"/assets/play\.[0-9a-f]+\.js", scripts[0])
assert preloads == {scripts[0], "/puppets.js", "/puppets/brush.js", "/puppets/women.js"}
bootstrap = Path("src/ticket.js").read_text(encoding="utf-8")
assert "</script" not in bootstrap.lower()
assert html.index('id="theatre"') < html.index(bootstrap) < html.index('class="invite"') < html.index('id="product"')
assert "<style>" in html and "/ticket/" not in html
assert html.count("data:image/webp;base64,") == 3
assert html.count("data:font/woff2;base64,") == 3
assert (root / scripts[0][1:]).read_bytes() == Path("src/play.js").read_bytes()
assert len(canonicals) == 1
home = canonicals[0]
assert home == "https://justlalaapp.xyz/"
assert f'<meta property="og:url" content="{home}">' in html
assert f'<meta property="og:image" content="{home}invitation.jpg">' in html
assert (root / "invitation.jpg").read_bytes().startswith(b"\xff\xd8")
assert html.count('class="beat"') == 3
assert html.count('data-pin=') == 4
assert 'class="hero"' not in html
assert f"<loc>{home}</loc>" in (root / "sitemap.xml").read_text()
assert f"Sitemap: {home}sitemap.xml" in (root / "robots.txt").read_text()
assert not targets - ids, targets - ids
assert {"home", "tour", "story", "downloads", "opening", "day", "night"} <= targets
assert len(downloads) == 4 and {Path(url).suffix for url in downloads} == {".exe", ".dmg", ".rpm", ".deb"}
assert {"play", "window", "program", "words", "enlarge"} <= targets
files.update(re.findall(r"url\((/[^)]+)\)", html))
for path in files:
    assert (root / path[1:]).stat().st_size > 0, path
print(f"OK: {len(files)} local assets, {len(targets)} targets, four installers")
