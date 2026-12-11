# Sure Thing

A real-time trivia game for 2 to 8 phones, hosted on Cloudflare. Sister game to Sky Duel, Road Duel, Chomp Duel and Doodle Relay.

- `public/surething/index.html`: the game (one page): lobby, question, reveal and final screens.
- `public/surething/questions.js`: the question bank (184 harder, pub-quiz-level questions). Each line is `[category, question, right answer, wrong, wrong, wrong]`; the game shuffles the answers. Add more any time.
- `src/index.js`: a small relay (one Durable Object per room code). It forwards each phone's live status (name, current answer) and keeps the game's shared store (the start message and the host's game state), so a phone that drops out catches up when it reconnects.

How it plays: the host picks 5, 10 or 15 questions and starts. For each question you have 20 seconds to:
- pick an answer,
- bet on it: ×1 (Hunch), ×2 (Pretty sure) or ×3 (Sure thing!). Right wins 100 points per ×, wrong loses the same,
- guess how many players will get it right. Calling it exactly is +150.

**Bonus rounds:** after every 3rd question (except the last) there's a quick bonus game, about 6-9 seconds. The three games take turns:

- **Stop the clock:** a clock counts up and hides after 2 seconds; tap when you think it hits exactly 5.00.
- **Lightning reflex:** tap the moment the screen turns green; tapping too soon puts you out.
- **Quick count:** dots flash for 1.6 seconds; type how many there were.

The best three get +150, +100 and +50 (ties share a place). Solo, you score by how close you get. Each phone times itself and sends only its result, so a slow connection doesn't cost you.

The question ends early once everyone has locked in. The reveal shows who picked what and their bets, then the scoreboard. The highest score after the last question wins. The host's phone runs the timer and the scoring; if the host leaves, the next player takes over. "Play solo" is the same game on your own (the crowd guess becomes "will you get it right?").

## Run locally

    npm install
    npx wrangler dev --port 8792

Open http://localhost:8792/surething/#CODE in two or more tabs with the same code.

## Deploy

Live at https://paulmercur.io/surething (route set in `wrangler.toml`).

    npx wrangler deploy
