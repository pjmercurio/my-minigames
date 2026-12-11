// Doodle Relay relay: one Durable Object per room code.
// Two kinds of messages:
//  - presence (t:"p"): each phone's small live status (name, player id, turn timer). Kept per connection, forwarded to everyone else.
//  - shared store (t:"s"): the game itself (the "go" message and each finished drawing part). Saved in the room's storage,
//    forwarded to everyone else, and sent to anyone who (re)connects, so a dropped phone catches up.
import { DurableObject } from "cloudflare:workers";

const MAX_PEERS = 6;            // 4 players + a couple of watchers
const MAX_PRESENCE = 2048;      // bytes per presence message
const MAX_STORE = 100_000;      // bytes per stored value (one drawing part)
const MAX_KEYS = 12;            // "go" + 8 parts, with a little room
const CODE = /^[A-Z0-9]{3,8}$/;
const KEY = /^[A-Za-z0-9_]{1,16}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.endsWith("/ws")) {
      const code = (url.searchParams.get("room") || "").toUpperCase();
      if (!CODE.test(code)) return new Response("Bad room code", { status: 400 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    if (url.pathname === "/") return Response.redirect(url.origin + "/doodlerelay/", 302);
    return env.ASSETS.fetch(req);
  },
};

export class Room extends DurableObject {
  async fetch(req) {
    const socks = this.ctx.getWebSockets();
    if (socks.length >= MAX_PEERS) return new Response("Room full", { status: 403 });
    const [client, server] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, p: {} });
    const peers = socks.map(ws => ws.deserializeAttachment()).filter(Boolean);
    const store = Object.fromEntries(await this.ctx.storage.list());
    server.send(JSON.stringify({ t: "hello", id, peers, store }));
    this.broadcast({ t: "p", id, p: {} }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_STORE + 200) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m?.t === "p") {
      if (raw.length > MAX_PRESENCE || typeof m.p !== "object" || m.p === null || Array.isArray(m.p)) return;
      const a = ws.deserializeAttachment();
      a.p = m.p;                    // clients always send their whole presence
      ws.serializeAttachment(a);
      this.broadcast({ t: "p", id: a.id, p: a.p }, ws);
      return;
    }
    if (m?.t === "s") {
      // "reset" wipes the room's stored game (a new game is starting)
      if (m.k === "reset") { await this.ctx.storage.deleteAll(); this.broadcast({ t: "s", k: "reset" }, ws); return; }
      if (typeof m.k !== "string" || !KEY.test(m.k) || typeof m.v !== "string" || m.v.length > MAX_STORE) return;
      const keys = await this.ctx.storage.list();
      if (!keys.has(m.k) && keys.size >= MAX_KEYS) return;
      await this.ctx.storage.put(m.k, m.v);
      this.broadcast({ t: "s", k: m.k, v: m.v }, ws);
    }
  }

  async webSocketClose(ws) { this.gone(ws); }
  async webSocketError(ws) { this.gone(ws); }

  gone(ws) {
    const a = ws.deserializeAttachment();
    if (a) this.broadcast({ t: "left", id: a.id }, ws);
    try { ws.close(1000); } catch {}
  }

  broadcast(msg, except) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try { ws.send(s); } catch {}
    }
  }
}
