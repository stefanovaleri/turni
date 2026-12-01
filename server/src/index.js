// Server di gioco (Colyseus). Ascolta solo in locale: Caddy lo espone su
// https://stefanovaleri.tech/gioco (vedi deploy/Caddyfile).
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ImpostoreRoom } from "./impostore.js";

const port = Number(process.env.PORT || 2567);
const host = process.env.HOST || "127.0.0.1";

const server = new Server({
  transport: new WebSocketTransport({ pingInterval: 10_000, pingMaxRetries: 3 }),
  greet: false,
});

server.define("impostore", ImpostoreRoom);

await server.listen(port, host);
console.log(`Server di gioco su http://${host}:${port}`);
