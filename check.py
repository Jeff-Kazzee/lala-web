"""Smoke-test the generated page without a browser or network."""
from html.parser import HTMLParser
from pathlib import Path
import re

root = Path("dist")
github_links = set()
ids, targets, files, downloads = set(), set(), set(), []


class Page(HTMLParser):
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        assert tag != "script", "Expected static HTML"
        if "id" in values:
            assert values["id"] not in ids, values["id"]
            ids.add(values["id"])
        for key in ("for", "popovertarget"):
            if key in values:
                targets.add(values[key])
        for key in ("href", "src"):
            url = values.get(key, "")
            if url.startswith("https://github.com/"):
                github_links.add(url)
            if url.startswith("#"):
                targets.add(url[1:])
            if url.startswith("/"):
                files.add(url)
            if values.get("class") == "installer" and key == "href":
                assert url.startswith("https://github.com/kazzee-labs/lala/releases/download/")
                downloads.append(url)


Page().feed((root / "index.html").read_text(encoding="utf-8"))
assert not targets - ids, targets - ids
assert {"home", "tour", "story", "downloads", "opening", "day", "night"} <= targets
assert len(downloads) == 4 and {Path(url).suffix for url in downloads} == {".exe", ".dmg", ".rpm", ".deb"}
css, = [name for name in files if name.endswith(".css")]
files.update(re.findall(r"url\((/[^)]+)\)", (root / css[1:]).read_text()))
for path in files:
    assert (root / path[1:]).stat().st_size > 0, path

assert "https://github.com/kazzee-labs/lala-web/tree/story/lake-theatre" in github_links
assert "https://github.com/kazzee-labs/lala" in github_links
assert not any(url.startswith("https://github.com/Jeff-Kazzee/lala") for url in github_links)
print(f"OK: {len(files)} local assets, {len(targets)} targets, four installers")
