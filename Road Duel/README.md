# Road Duel

A real-time 1v1 top-down racing game for two phones, hosted on Cloudflare. Sister game to Sky Duel.

- `public/roadduel/index.html`: the game (a single canvas page).
- `src/index.js`: a tiny relay (one Durable Object per room code) that forwards each phone's distance, lane position and ready state to the other phone.

Three tracks, picked in the lobby (the latest pick by either player wins):

- **Country Road**: cars and trucks, oil slicks; boost pads and shields.
- **Desert Canyon**: jeeps, campers, tumbleweeds, rocks and sand traps; jump ramps and nitro.
- **Neon City**: taxis, buses, lane-weaving sports cars, roadwork cones; ghost mode and zap (slows your rival).

Both phones get the same seed and track, so the road, traffic and items are identical. Whoever crosses the line in fewer frames from the green light wins.

## Run locally

    npm install
    npx wrangler dev --port 8788

Open http://localhost:8788/roadduel/#CODE in two tabs with the same code.

## Deploy

Live at https://paulmercur.io/roadduel (route set in `wrangler.toml`).

    npx wrangler deploy
