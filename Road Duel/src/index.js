// Road Duel relay: one Durable Object per room code.
// Each phone keeps a small "presence" object (name, ready state, distance, lane position).
// The relay stores each connection's latest presence and forwards it to everyone else in the room.
import { DurableObject } from "cloudflare:workers";

const MAX_PEERS = 6;          // 2 players + a few spectators
const MAX_MSG = 2048;         // bytes per message
const CODE = /^[A-Z0-9]{3,8}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.endsWith("/ws")) {
      const code = (url.searchParams.get("room") || "").toUpperCase();
      if (!CODE.test(code)) return new Response("Bad room code", { status: 400 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    if (url.pathname === "/") return Response.redirect(url.origin + "/roadduel/", 302);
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
    server.send(JSON.stringify({ t: "hello", id, peers }));
    this.broadcast({ t: "p", id, p: {} }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_MSG) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m?.t !== "p" || typeof m.p !== "object" || m.p === null || Array.isArray(m.p)) return;
    const a = ws.deserializeAttachment();
    a.p = m.p;                      // clients always send their whole presence
    ws.serializeAttachment(a);
    this.broadcast({ t: "p", id: a.id, p: a.p }, ws);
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
