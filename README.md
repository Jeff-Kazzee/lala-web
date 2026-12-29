# Lala 拉拉

[Live website](https://graceful-cairn-pp3z.here.now/) for [Lala](https://github.com/Jeff-Kazzee/lala), a desktop app for small teams of AI agents. The site uses [Blood Web](https://github.com/anomalyco/blood-web) to render one static page. Native popovers and radio buttons handle the download picker, opening animation and day/night preview.

## Build

Use Linux with Blood 0.0.25, Clang 16 or newer, Bash, curl, GNU tar and sha256sum. Run from the repository root.

```sh
./build
python3 check.py
python3 -m http.server --bind 127.0.0.1 --directory dist 8000
```

The first build downloads a checksum-pinned Blood Web archive. Subsequent builds use the local cache. The compiler and site generator can then run offline. Previous output moves under target so stale files stay out of the next publish.

Open http://127.0.0.1:8000/ at phone and desktop widths. Open both download buttons, check the four filenames against the [release](https://github.com/Jeff-Kazzee/lala/releases/tag/v0.1.1), dismiss with Escape, watch the opening, and switch between both screenshots using the arrow keys. The installer links point to GitHub. No installers are hosted here.

## Publish

Only publish the contents of dist to [here.now](https://here.now/docs). Use the existing site slug `graceful-cairn-pp3z` when publishing an update. Keep credentials and publisher state outside the published folder. There is no automatic deploy on push.

## Credits

- The heart, hand-drawn 拉 glyph, screenshots and opening animation come from [Lala](https://github.com/Jeff-Kazzee/lala/tree/a1c6a6ef102c0577f1cc457cb6b505a2fdd0d9e5) under the MIT license.
- The lake illustration was generated for this website with OpenAI image generation.
- Alegreya and Alegreya Sans by Juan Pablo del Peral are bundled with their SIL Open Font Licenses in assets.
- The GitHub mark path comes from Blood Web’s landing example. See BLOOD-WEB-LICENSE.
