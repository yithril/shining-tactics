# Shining Tactics

A small turn-based tactics game in the style of early 1990s fantasy strategy games. It runs in the browser.

**[Play the demo](https://yithril.github.io/shining-tactics/)**

The demo is the first battle: Kael, Lyra and Toren against General Varn and his goblins.

| Key | What it does |
|---|---|
| Arrow keys, or click a square | Move |
| Enter | Open the menu, choose |
| Esc | Go back |

## Running it yourself

You need Node.js 20 or newer.

```
npm install
npm run dev
```

This opens the Workbench, where the maps, characters, art and story are made. `npm run build:game` builds only the game into `dist`.

Making new art with PixelLab needs your own key: copy `.env.example` to `.env.local` and add it there.
