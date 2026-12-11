# Chomp Duel

A real-time 1v1 maze game for two phones, hosted on Cloudflare. Sister game to Sky Duel and Road Duel.

- `public/chompduel/index.html`: the game (a single canvas page), including the chomper customizer and the practice bot.
- `src/index.js`: a tiny relay (one Durable Object per room code) that forwards each phone's look, position, size and eaten dots.

How it plays: swipe to steer. Dots are +1, fruit +8, and eaten dots grow back every 20 seconds. The big blinking dots give a 4-second speed boost. When you touch your rival, the bigger chomper wins the round (the bigger one moves a touch slower, so the smaller one can escape). If nobody is chomped in 80 seconds, the bigger one wins the round. Pick 1 round or best of 3, 5 or 7 in the lobby.

Each round is a new level with its own theme and maze shape (Candy Garden, Frosty Caves, Lava Lair, Jungle Ruins, Neon Grid, Haunted Hall). From level 2, Spooks leave a box in the middle one by one; the first one guards the box. Touching a Spook costs 40% of your size and freezes you in place for 1.5 seconds (your rival can still chomp you). Flip the switch inside the box and for 10 seconds every Spook hunts your rival and can't hurt you. Otherwise a Spook heading home to the box catches anyone, so sneaking in is risky.

Both phones get the same seed and level, so the maze, dots and fruit timings are identical. Each phone sends which dots it has eaten (as a bitset), the smaller player's own phone decides when it was caught, and the host's phone runs the Spooks and shares their positions.

## Run locally

    npm install
    npx wrangler dev --port 8790

Open http://localhost:8790/chompduel/#CODE in two tabs with the same code.

## Deploy

Live at https://paulmercur.io/chompduel (route set in `wrangler.toml`).

    npx wrangler deploy
