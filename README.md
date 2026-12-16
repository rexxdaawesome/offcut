# Offcut

A free video editor for creators that runs in your browser. Cut clips on a real timeline, add text effects, looks and transitions, pull in free stock video, music and sound effects, and export to WebM. There is no sign-up and no watermark. Projects and imported files are saved in your browser.

## Pages

- **Projects** (`index.html`): start from a template or reopen a saved project.
- **Editor** (`editor.html`): Effect Controls, Program monitor, Project bin, a timeline with T1/V2/V1/A1/A2 tracks, audio meters, Export video and Export frame.
- **Free stock** (`stock.html`): Mixkit videos, music and sound effects. Use "Add to project" to send them to the editor's bin.
- **Effects** (`effects.html`): live previews of text effects, looks and transitions.
- **Asset packs** (`packs.html`): free packs of looks, titles, captions, transitions, sounds and music.

## Run it locally

It's a static site with no build step:

```bash
npm run media
```

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. `npm run media` downloads the bundled stock files from Mixkit into `media/`. Those files are not kept in this repository.

## Tests

```bash
npm test
```

```bash
npm run smoke
```

`npm run smoke` drives the editor in Chromium with Playwright. Set `BASE=https://your-site/` to test a deployed copy.

## Deploying

`npm run build` writes a minified copy of the site to `dist/`. In `vercel.json`, requests for `/media/video`, `/media/audio` and `/media/thumbs` are rewritten to the same files on Mixkit's CDN, so the media never needs uploading.

## Credits

Stock video, music and sound effects come from [Mixkit](https://mixkit.co) and are free to use under the [Mixkit License](https://mixkit.co/license/). Asset packs are Offcut presets, except "Whoosh & Hit" and "Lo-fi Beats", which use Mixkit audio.
