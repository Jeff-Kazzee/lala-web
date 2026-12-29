"""Smoke-test the generated page without a browser or network."""
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import struct

root = Path("dist")
ids, targets, files, downloads = set(), set(), set(), []
preloads, scripts, canonicals = set(), [], []
metadata, structured = {}, []
github_links = []


class Page(HTMLParser):
    reading_schema = False
    github_href = None

    def handle_data(self, data):
        if self.github_href and data.strip():
            github_links.append((data.strip(), self.github_href))
            self.github_href = None
        if self.reading_schema:
            structured.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag == "a":
            self.github_href = None
        if tag == "script":
            self.reading_schema = False

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "a" and values.get("href", "").startswith("https://github.com/"):
            self.github_href = values["href"]
        if tag == "script":
            assert "src" not in values
            self.reading_schema = values.get("type") == "application/ld+json"
            if not self.reading_schema:
                scripts.append(values["data-play"])
        if tag == "meta" and "content" in values:
            key = values.get("name") or values["property"]
            assert key not in metadata, key
            metadata[key] = values["content"]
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
                assert url.startswith("https://github.com/kazzee-labs/lala/releases/download/")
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
assert ".here.now" not in html
assert '<html lang="en">' in html and html.count("<h1") == 1
assert "AI coding agents" in metadata["description"]
assert "max-image-preview:large" in metadata["robots"] and "noindex" not in metadata["robots"]
assert metadata["og:url"] == home and metadata["og:type"] == "website"
assert metadata["twitter:card"] == "summary_large_image"
for field in ("title", "description", "image", "image:alt"):
    assert metadata["og:" + field] == metadata["twitter:" + field] != ""

# The public card and icons must match the formats and dimensions we advertise.
card = metadata["og:image"]
assert card == metadata["og:image:secure_url"] and card.startswith(home)
assert metadata["og:image:type"] == "image/jpeg"
jpeg = (root / card.removeprefix(home)).read_bytes()
assert jpeg[:2] == bytes.fromhex("ffd8")
frame = re.search(rb"\xff[\xc0\xc2]..\x08(.{4})", jpeg, re.S)
assert frame, "Missing JPEG frame"
height, width = struct.unpack(">HH", frame.group(1))
assert (width, height) == (1200, 630)
assert (str(width), str(height)) == (metadata["og:image:width"], metadata["og:image:height"])
for icon, size in (("favicon-96.png", 96), ("apple-touch-icon.png", 180)):
    png = (root / icon).read_bytes()
    assert png[:8] == bytes.fromhex("89504e470d0a1a0a")
    assert struct.unpack(">II", png[16:24]) == (size, size)
    assert f'href="/{icon}"' in html

assert len(structured) == 1 and structured[0]["@context"] == "https://schema.org"
graph = {node["@type"]: node for node in structured[0]["@graph"]}
page, app = graph["WebPage"], graph["SoftwareApplication"]
assert graph["WebSite"]["url"] == page["url"] == app["url"] == home
assert page["isPartOf"]["@id"] == graph["WebSite"]["@id"]
assert page["mainEntity"]["@id"] == app["@id"]
assert page["primaryImageOfPage"]["url"] == app["image"] == card
assert f'<title>{page["name"]}</title>' in html
assert app["name"] == metadata["og:site_name"]
assert app["author"]["name"] == metadata["author"]
repo = "https://github.com/kazzee-labs/lala"
version = app["softwareVersion"]
assert version == "0.1.1"
assert app["sameAs"] == repo
assert app["license"] == f"{repo}/blob/main/LICENSE"
assert app["installUrl"] == f"{repo}/blob/main/docs/get-started.md"
assert app["downloadUrl"] == app["offers"]["url"] == f"{repo}/releases/tag/v{version}"
installers = {
    "Windows": f"Lala_{version}_x64-setup.exe",
    "macOS": f"Lala_{version}_aarch64.dmg",
    "Debian / Ubuntu": f"Lala_{version}_amd64.deb",
    "Fedora / RHEL": f"Lala-{version}-1.x86_64.rpm",
}
expected = {
    "GitHub ↗": repo,
    "Docs ↗": f"{repo}/tree/main/docs",
    "Website source ↗": "https://github.com/Jeff-Kazzee/lala-web/tree/story/lake-theatre",
    "Setup guide ↗": app["installUrl"],
    "Release notes ↗": app["downloadUrl"],
}
for platform, filename in installers.items():
    expected[platform] = f"{repo}/releases/download/v{version}/{filename}"
assert sorted(github_links) == sorted(expected.items()), github_links
assert all("/v" + app["softwareVersion"] + "/" in url for url in downloads)
for image in app["screenshot"]:
    assert image.startswith(home) and (root / image.removeprefix(home)).is_file()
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
print(f"OK: {len(files)} local assets, {len(targets)} targets, four installers, social images and structured data")
