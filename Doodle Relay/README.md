# Doodle Relay

A real-time cooperative drawing game for 2 to 4 phones, hosted on Cloudflare. Sister game to Sky Duel, Road Duel and Chomp Duel.

- `public/doodlerelay/index.html`: the game (one page): lobby, drawing pad, waiting screen and the slow reveal.
- `src/index.js`: a small relay (one Durable Object per room code). It forwards each phone's live status, and it keeps the game's shared store (the game's start message and each finished part) in the room's storage, so a phone that drops out catches up when it reconnects.

How it plays: the host starts a game with everyone in the room (2 to 4 players, in a shuffled order) and a random prompt. The picture is a grid of 2 x 4 tiles, filled in a random order that always grows from what's already drawn. On your turn you get 25 seconds to draw a tile, and you only see a thin edge of each neighbouring tile (above, below, left or right) that's already drawn. Players take turns until all 8 tiles are done. Then everyone watches the picture being redrawn tile by tile, in the order it was drawn. You can save the picture, watch again, or play again (a different player starts). If the next player has left, the one after them steps in. "Draw solo" lets you draw all 8 parts yourself.

## Run locally

    npm install
    npx wrangler dev --port 8791

Open http://localhost:8791/doodlerelay/#CODE in two or more tabs with the same code.

## Deploy

Live at https://paulmercur.io/doodlerelay (route set in `wrangler.toml`).

    npx wrangler deploy
