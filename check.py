"""Smoke-test the generated page without a browser or network."""
from html.parser import HTMLParser
from pathlib import Path
import re

root = Path("dist")
ids, targets, files, downloads = set(), set(), set(), []


class Page(HTMLParser):
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and "src" in values:
            assert values.get("type") == "module" and values.get("src") == "/play.js"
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
# Only the entry choice runs before the tour module, ahead of both views.
entry = "<script>document.currentScript.parentElement.dataset.ticket = !/^#(home|tour|story|window)$/.test(location.hash)</script>"
assert html.count("<script") == 2
assert html.index(entry) < html.index('id="theatre"') < html.index('id="product"')
assert not targets - ids, targets - ids
assert {"home", "tour", "story", "downloads", "opening", "day", "night"} <= targets
assert len(downloads) == 4 and {Path(url).suffix for url in downloads} == {".exe", ".dmg", ".rpm", ".deb"}
assert {"play", "window", "program", "words", "guide"} <= targets
assert "/play.js" in files
files.update({"/puppets.js", "/puppets/brush.js", "/puppets/women.js"})
for css in [name for name in files if name.endswith(".css")]:
    files.update(re.findall(r"url\((/[^)]+)\)", (root / css[1:]).read_text()))
for path in files:
    assert (root / path[1:]).stat().st_size > 0, path
print(f"OK: {len(files)} local assets, {len(targets)} targets, four installers")
