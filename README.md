# Lala 拉拉

[Live website](https://justlalaapp.xyz/) · [Lala desktop app](https://github.com/kazzee-labs/lala)

[Blood Web](https://github.com/anomalyco/blood-web) renders a single paper theatre. Tear the ticket to try a session, or open the playbill during the show. The same stage holds every chapter.

- [The true story](https://justlalaapp.xyz/#story) tells the story of the proposal, the wedding and the return to work, based on [OpenAI’s account](https://openai.com/index/surprising-agent-behavior-in-eim1/). The two puppet costumes and staging are Lala’s interpretation.
- [Inside the app](https://justlalaapp.xyz/#tour) lets visitors follow a tide clock fix through the real Lala interface. Choose a red spot or its matching button to zoom in. From a decision in the show, the tour starts on the matching part of the window.
- [Meet Lala](https://justlalaapp.xyz/#home) has the installers and [the full app window](https://justlalaapp.xyz/#window) in both day and night modes.
- Back to the show resumes the current act, including a partly tied thread, an unsent wish and its ink. Browser Back and Forward restore the selected story scene and app detail.

The wedding wish is a local simulation of a Lala session. Names, the lantern task and its file are examples. The wish stays in the current page’s memory. The tour never calls an AI provider, edits a real project or grants permissions. Sound effects are optional and start muted.

## First visit

Blood embeds the ticket controls, styles, lettering, and small previews of the paintings in the page. The sound button works during startup. A tap, keyboard activation, or drag opens the show once the actors are ready. Skip to app cancels a pending entrance. If a module fails to load, the ticket offers a retry and the app link still works. Each direct link paints inside the theatre from the start. Still frames of the same puppets cover a slow download. With JavaScript disabled, the story, app window and downloads stay accessible through plain links.

The small WOFF2 files in `src/ticket` contain the letters used on the invitation and in the first exchange. When those lines change, update the glyphs with FontTools from the corresponding fonts in `assets`. The full fonts cover the rest of the show and user input. Keep full-size scenery out of the initial page except for the one curtain that matches the viewport.

## Build

Use Linux with Blood 0.0.25, Clang 16 or newer, Bash, curl, GNU tar and sha256sum. Run from the repository root.

```sh
./build
python3 check.py
python3 -m http.server --bind 127.0.0.1 --directory dist 8000
```

The first build downloads a checksum-pinned Blood Web archive. Subsequent builds use the local cache. The compiler and site generator can then run offline. Previous output moves under target so stale files stay out of the next publish.

To exercise the tour offline after building, point CHROME to a Chromium executable and run the browser test with Node and playwright-core.

```sh
npm install --prefix .cache/browser --ignore-scripts playwright-core@1.66.1
NODE_PATH="$PWD/.cache/browser/node_modules" node test-tour.cjs
```

The test delays a puppet module and the artwork, exercises the ticket before startup finishes, checks direct links, early taps, failed loads and script-free navigation, then plays the full tour with chapter detours. It also checks the enlarged window and browser history. To test other installed Playwright engines, set `LALA_BROWSER=firefox` or `LALA_BROWSER=webkit` on the same Node command.

Open http://127.0.0.1:8000/ at phone and desktop widths. Tear the ticket, tie the boats together, and try changing the wish before accepting. Check Inside Lala at each decision. Use Skip to app to meet the lead. Visit all three story scenes from the playbill and try the four app details. Open both download buttons, check the four filenames against the [release](https://github.com/kazzee-labs/lala/releases/tag/v0.1.1), dismiss with Escape, watch the opening, and switch between both screenshots using the arrow keys. The installer links point to GitHub. No installers are hosted here.

## Publish

Only publish the contents of dist to [here.now](https://here.now/docs). Use the existing site slug `graceful-cairn-pp3z` when publishing an update. The primary domain is `https://justlalaapp.xyz/`. The here.now address and www must redirect to that domain. Keep credentials and publisher state outside the published folder. There is no automatic deploy on push.

## Link previews and search

Blood writes the canonical link, Open Graph, X card and Schema.org data into the initial HTML. The sitemap lists one page. The hash links select scenes in that page. When the app version changes, update the downloads and `src/schema.json` together.

Run the export only when changing the artwork. It uses the same offline Chromium setup as the tour test.

```sh
NODE_PATH="$PWD/.cache/browser/node_modules" node render-share.cjs
```

Check in the wide JPEG and both PNG icons in `assets`. The 1200×630 and 1080×1080 PNGs for posts stay in `.cache`. Use a new image URL if replacing the card so previously cached previews can refresh.

## Credits

- The heart, hand-drawn 拉 glyph, screenshots and opening animation come from [Lala](https://github.com/kazzee-labs/lala/tree/a1c6a6ef102c0577f1cc457cb6b505a2fdd0d9e5) under the MIT license.
- The scenic illustrations, including the curtains, lake and finale, were made with OpenAI image generation. The puppet rig adapts Lala’s MIT-licensed wedding artwork. The interactive theatre format was inspired by [Meet Zhenya](https://www.aiartscruple.com/meet-zhenya).
- Caveat by the Caveat Project Authors is bundled with its SIL Open Font License.
- Alegreya and Alegreya Sans by Juan Pablo del Peral are bundled with their SIL Open Font Licenses in assets.
- The social cards use the stage, lettering and puppets from this theatre.
