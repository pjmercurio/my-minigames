# Paulmercur.io Games

Real-time multiplayer phone games on paulmercur.io, each deployed on its own with Cloudflare Workers (`npx wrangler deploy` inside its folder).

| Folder | Live at | What it is |
|---|---|---|
| `Games Hub` | https://paulmercur.io/games | The grid page that links to every game |
| `Sky Duel` | https://paulmercur.io/skyduel | Flappy-style duel with power-ups and areas |
| `Road Duel` | https://paulmercur.io/roadduel | Top-down racing on three tracks |
| `Chomp Duel` | https://paulmercur.io/chompduel | Maze battle: eat dots to grow, chomp your rival |
| `Doodle Relay` | https://paulmercur.io/doodlerelay | Co-op drawing for 2-4: draw a tile, seeing only the edges of its neighbours |
| `Sure Thing` | https://paulmercur.io/surething | Trivia for 2-8 with wagers and crowd guesses |
| `Mini Mayhem` | https://paulmercur.io/minimayhem | Quick-fire mini games for 1-4 players (43 games, 5 to 25 rounds) |
| `Sub Hunt` | https://paulmercur.io/subhunt | Subs vs a convoy of ships for 1-2, seen from the side: courses, torpedoes, sonar and depth charges |

To add a game: make a new folder next to these (copying Road Duel is a good start), give it its own route in `wrangler.toml`, then add a card for it in `Games Hub/public/games/index.html`.
