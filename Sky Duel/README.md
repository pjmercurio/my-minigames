# Sky Duel

A real-time 1v1 flappy-style race for two phones, hosted on Cloudflare.

- `public/index.html`: the game, served as a static file.
- `src/index.js`: a tiny relay (one Durable Object per room code) that forwards each phone's bird height, score and ready state to the other phone.

## Run locally

    npm install
    npx wrangler dev

Open http://localhost:8787 in two tabs with the same `#CODE` on the end.

## Deploy to your own domain

1. Your domain needs to use Cloudflare for DNS (free plan is fine).
2. Log in once: `npx wrangler login`
3. In `wrangler.toml`, uncomment the `routes` line and set your domain or subdomain, e.g. `duel.example.com`.
4. Deploy: `npx wrangler deploy`

Without step 3 it still deploys, at `https://sky-duel.<your-account>.workers.dev`.

## Playing

Open the site: you get a room code (e.g. `#KXQ7`) in the address bar. Tap **Copy invite link** and send it to your friend, or have them type the code under **Friend's code**. Both tap **I'm ready**.

Cost: Workers and Durable Objects free tier covers casual play easily.
