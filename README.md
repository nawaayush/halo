# Halo

A dark, all-black music player with restrained neon accents, line-synced lyrics, queue, playlists, and iTunes search. Built to feel firm and subtle, not flashy.

## Run it

ES modules need a local server (they don't load over `file://`).

    node serve.mjs

Then open http://localhost:8137

## What's inside

- `index.html` — shell: sidebar nav, search, dock transport, lyrics stage, queue panel
- `css/app.css` — all-black design system with tint-step elevation, restrained neon accents (#00F5FF, #00FF7E, #FF2E50), Fraunces/Literata/Manrope typography
- `js/main.js` — player engine: play/pause, seek, shuffle, repeat, queue, liked tracks, custom playlists in localStorage, synced lyrics with auto-scroll, canvas visualizer, keyboard shortcuts, playback rate control
- `js/itunes.js` — iTunes Search API client (JSONP, no API key needed) powering browse and search
- `js/catalog.js` — local track list with synced lyrics
- `media/` — bundled audio track ("Amazing Grace")
- `serve.mjs` — static file server on port 8137

## Keyboard

- Space — play/pause
- ← / → — seek -5/+5s
- L — toggle lyrics stage
- Esc — close panels

## Branding

"halo - we up!" — black base, restrained neon, built for late-night listening.
