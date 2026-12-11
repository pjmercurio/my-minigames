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
| `Mini Mayhem` | https://paulmercur.io/minimayhem | Quick-fire mini games for 1-4 players (45 games, 5 to 25 rounds) |
| `Sub Hunt` | https://paulmercur.io/subhunt | Subs vs a convoy of ships for 1-2, seen from the side: courses, torpedoes, sonar and depth charges |

## Screenshots

<table>
<tr>
<td align="center" valign="top" width="25%"><img src="screenshots/hub.png" width="180" alt="Games Hub"><br><b>Games Hub</b><br><sub>The grid of games</sub></td>
<td align="center" valign="top" width="25%"><img src="screenshots/skyduel.png" width="180" alt="Sky Duel"><br><b>Sky Duel</b><br><sub>Practice solo</sub></td>
<td align="center" valign="top" width="25%"><img src="screenshots/roadduel.png" width="180" alt="Road Duel"><br><b>Road Duel</b><br><sub>Practice solo</sub></td>
<td align="center" valign="top" width="25%"><img src="screenshots/chompduel.png" width="180" alt="Chomp Duel"><br><b>Chomp Duel</b><br><sub>Practice vs bot</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="25%"><img src="screenshots/doodlerelay.png" width="180" alt="Doodle Relay"><br><b>Doodle Relay</b><br><sub>Drawing a tile</sub></td>
<td align="center" valign="top" width="25%"><img src="screenshots/surething.png" width="180" alt="Sure Thing"><br><b>Sure Thing</b><br><sub>A question and its wager</sub></td>
<td align="center" valign="top" width="25%"><img src="screenshots/minimayhem.png" width="180" alt="Mini Mayhem"><br><b>Mini Mayhem</b><br><sub>Dodgeball, one of 45 games</sub></td>
<td align="center" valign="top" width="25%"><img src="screenshots/subhunt.png" width="180" alt="Sub Hunt"><br><b>Sub Hunt</b><br><sub>Ships vs the computer's subs</sub></td>
</tr>
</table>

Taken on a phone-sized screen (390×844) from the live site. To retake them all, run `node screenshots/shoot.mjs` from this folder (it uses Google Chrome, headless).

To add a game: make a new folder next to these (copying Road Duel is a good start), give it its own route in `wrangler.toml`, then add a card for it in `Games Hub/public/games/index.html`.
