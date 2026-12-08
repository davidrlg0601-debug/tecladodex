export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      if (req.headers.get("Upgrade") !== "websocket")
        return new Response("Expected websocket", { status: 426 });
      const room = url.searchParams.get("room") || "";
      const role = url.searchParams.get("role");
      if (!/^\d{6}$/.test(room) || !["pc", "device"].includes(role))
        return new Response("Parametros invalidos", { status: 400 });
      const stub = env.ROOM.get(env.ROOM.idFromName(room));
      return stub.fetch(req);
    }
    return new Response("tecladodex ok");
  },
};

export class Room {
  constructor(state) {
    this.state = state;
  }

  async fetch(req) {
    const role = new URL(req.url).searchParams.get("role");
    const [client, server] = Object.values(new WebSocketPair());
    for (const old of this.state.getWebSockets(role)) {
      try { old.close(1000, "substituido"); } catch {}
    }
    this.state.acceptWebSocket(server, [role]);
    this.notify();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    const mine = this.state.getTags(ws)[0];
    const target = mine === "pc" ? "device" : "pc";
    for (const p of this.state.getWebSockets(target)) {
      try { p.send(msg); } catch {}
    }
  }

  webSocketClose(ws) { this.notify(ws); }
  webSocketError(ws) { this.notify(ws); }

  notify(exclude) {
    const alive = (r) =>
      this.state.getWebSockets(r).filter((w) => w !== exclude && w.readyState === 1);
    const pcs = alive("pc");
    const devs = alive("device");
    const n = pcs.length && devs.length ? 1 : 0;
    const msg = JSON.stringify({ t: "peer", n });
    for (const w of [...pcs, ...devs]) {
      try { w.send(msg); } catch {}
    }
  }
}
