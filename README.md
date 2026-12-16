# Clinedit

A video editor for Android with AI tools, effects, transitions, keyframes, frame markers and template import. Made by Clinton Tech.

The editor draws every frame on a 2D canvas inside a WebView, so effects and transitions work on any phone. A small Kotlin layer handles files, saving, and the API keys.

## What it does

- **Timeline editing.** Main track, two overlay tracks, two text tracks, two audio tracks. Split, trim by dragging handles, move, reorder, copy, delete, speed (0.1x to 8x), volume, mute and fades. Undo and redo.
- **Effects.** 31 effects: blur, glow, glitch, RGB split, VHS, grain, shake, beat zoom, wave, bulge, pixelate, mirror, kaleidoscope, grids, scanlines, old film, snow, light leak, sparkle and more, each with an amount slider. 22 colour filters and a brightness, contrast, saturation and hue adjuster.
- **Transitions.** 44 transitions between clips on the main track: dissolves, fades through black or white, push, cover, reveal, wipes, circles, diamond, clock, barn doors, blinds, mosaic, zooms, spin, flip, glitch, pixelate, ripple, whip pan and more. Length is adjustable.
- **Animations.** In and out animations for any clip (fade, zoom, slide, spin, pop, bounce).
- **Frame marks.** Timecode in minutes, seconds and frames, one-frame stepping, markers you can name and colour, and jump between markers. Keyframes for scale, position, rotation and opacity, shown as diamonds on the clip.
- **Text.** Titles with font, colour, outline, background, typewriter reveal and animations.
- **AI tools** (use your own API key):
  - **Captions** from the speech in a clip, timed, with Nigerian English and Nigerian Pidgin kept as spoken.
  - **Fix captions**, **Writer** (titles, description, hashtags) and **Auto edit** (picks transitions, looks and a title from a short brief).
- **Templates.** Opens CapCut draft files (`draft_content.json`, or a zip that holds one) and Clinedit templates (`.clinedit.json`). Clips, text, speed, volume, transforms, transitions, in/out animations and keyframes are rebuilt, and you then pick your own footage. CapCut effects, stickers and filters are not copied, and the app lists what it skipped. Drafts that CapCut has encrypted cannot be opened.
- **Export.** Records the project to MP4 (or WebM when MP4 is not available) at 720p or 1080p and 24, 30 or 60 frames per second. It plays through once in real time while recording, so keep the app open. Saved to `Movies/Clinedit`.
- **Settings** has a key box for Gemini, OpenAI, Groq, OpenRouter, Anthropic and custom servers, each with a link to the page where the key is made. Instructions are built in.

## API keys

| Provider | Get a key |
| --- | --- |
| Google Gemini | https://aistudio.google.com/apikey |
| OpenAI | https://platform.openai.com/api-keys |
| Groq | https://console.groq.com/keys |
| OpenRouter | https://openrouter.ai/keys |
| Anthropic | https://console.anthropic.com/settings/keys |

Captions need a key that can read audio (Gemini, OpenAI, Groq). Keys are stored on the phone by the Android side and are never handed to the page.

## Limits

- The effect and transition lists are Clinedit's own. CapCut has thousands of effects from its online library, which cannot be copied; new ones are added in `app/src/main/assets/js/fx.js`.
- Export runs in real time and uses the phone's video encoder, so long 1080p projects take as long as the video.
- Editing uses the phone's video decoders; keep an eye on very large or high-resolution clips on older phones.

## Build

GitHub Actions builds an APK on every push to `main` and publishes it as a release. Add `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` and `KEY_PASSWORD` as repository secrets to sign with your own key. Local build: `gradle assembleRelease` (JDK 17, Android SDK 34).

## Credits

Caveat font (SIL Open Font License), fflate (MIT).
