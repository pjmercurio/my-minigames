# Sub Hunt

A slow, planning game for 1 or 2 players at https://paulmercur.io/subhunt. Three submarines stalk a convoy of three surface ships. The sea is seen from the side: sky across the top quarter, the surface below it, and the ocean down to 300 m filling the rest.

- **Subs win** by sinking every ship within 5 minutes.
- **Ships win** by holding out until time runs out, or by sinking every sub.

Play against a friend (one takes the subs, the other the ships), or against the computer as either side.

## Controls

Nothing is fast, so the game is about planning ahead, like an air-traffic screen.

**Subs**
- Drag from a sub to draw its course through the water: along, up or down (20 to 300 m). A sub stops and hovers at the end of its course.
- Hold a sub for a moment, then drag outward to aim a torpedo. The line shows its path, where it arms, and an X where it will break the surface. Release to fire.
- A torpedo runs straight. If it comes up under a ship, the ship sinks; if not, it breaks the surface and is spent. Aim where the ship will be, not where it is.
- Each sub has 3 torpedoes. A torpedo can't hit anything until it has run a short way (arming distance), so point-blank shots don't work.
- Every depth charge shows the depth it goes off at and its blast zone, so you can get out of the way.

**Ships**
- Drag a ship sideways to send it there; it slows and stops when it arrives. Tap a ship to stop it. Ships take a few seconds to speed up, slow down or turn round.
- Drag down from a ship to drop a depth charge: let go at the depth it should go off (snapped to 10 m). Each ship has 10 charges and a short reload.
- Ships can't see subs. Every 4 seconds a sonar ping finds subs within reach (about 160 m straight down) and shows a rough contact (orange). A torpedo launch shows where it was fired from, and a torpedo's wake shows up once it is within about 90 m of the surface.

## Numbers

All in `public/subhunt/core.js` (`C`). The screen is 360 × 600; the surface is at y 150, and depth is 1.4 units a metre.

| | |
|---|---|
| Ship | 18 units/s, about 3 s to get up to speed or stop |
| Sub | 11 units/s, any direction |
| Torpedo | 50 units/s, range 420, arms after 70, hits within 21 of a ship, 3 per sub, 6 s reload |
| Depth charge | sinks 80 units/s (about 57 m/s), blast radius 40, 10 per ship, 2.5 s reload |
| Sonar | reaches 230 from each ship, every 4 s; torpedo wakes seen in the top 125 |

## How it works

- `public/subhunt/core.js`: the rules with no drawing: movement, weapons, sonar, the computer players, and the two-phone sync. The test scripts use it too.
- `public/subhunt/index.html`: lobby, drawing, controls.
- `src/index.js`: the room relay (a Durable Object per room code), shared with the other games.

With two phones, each phone runs its own side and shares where its units are and what it fired, about 10 times a second. The ships' phone decides whether a torpedo hit one of its ships and runs the sonar; the subs' phone decides whether a depth charge got one of its subs. Torpedoes and charges move along fixed paths from when and where they were fired, so both phones see them in the same place. The game clock follows real time from the start, so a phone that stalls catches up.

## Balance

Computer against computer, the ships win about 60% of games, and games average about 3 minutes. People will play differently, so expect to tune `C` (the wake depth, `WAKE`, swings it the most).

## Run and deploy

```bash
npx wrangler dev
```

```bash
npx wrangler deploy
```
