// Prova una partita con 3 giocatori simulati: node test/impostore.mjs [URL del server]
// (default http://127.0.0.1:2567, in produzione https://stefanovaleri.tech/gioco)
import { Client } from "@colyseus/sdk";
const URL = process.argv[2] || "http://127.0.0.1:2567";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, msg) => { console.log((c ? "OK  " : "FAIL") + " " + msg); if (!c) process.exitCode = 1; };
function gioc(pid, nome) { return { pid, nome, c: new Client(URL), v: null }; }
async function entra(g, cod) {
  g.r = cod ? await g.c.joinById(cod, { pid: g.pid, nome: g.nome }) : await g.c.create("impostore", { pid: g.pid, nome: g.nome });
  g.r.onMessage("stato", v => { g.v = v; });
  g.r.onMessage("chiusa", () => { g.chiusa = true; });
  await sleep(300);
}
const A = gioc("a", "Anna"), B = gioc("b", "Bruno"), C = gioc("c", "Carla");
await entra(A); const cod = A.r.roomId;
ok(/^[A-Z2-9]{4}$/.test(cod), "codice " + cod);
await entra(B, cod); await entra(C, cod);
ok(A.v.giocatori.length === 3 && A.v.host === "a", "3 giocatori, Anna capo");
B.r.send("inizia"); await sleep(200); ok(A.v.fase === "lobby", "solo il capo può iniziare");
A.r.send("inizia"); await sleep(300);
const all = [A, B, C];
ok(all.every(g => g.v.fase === "indizi"), "fase indizi");
const imp = A.v.ordine.find(id => all.find(g => g.pid === id).v.mia?.imp);
ok(!!imp && A.v.ordine[0] !== imp, "un impostore, mai primo: " + imp);
const img = all.find(g => g.pid !== imp).v.mia;
ok(all.filter(g => g.pid !== imp).every(g => g.v.mia.nome === img.nome), "gli altri vedono la stessa immagine: " + img.nome);
ok(!JSON.stringify(all.find(g => g.pid === imp).v).includes(img.nome), "all'impostore non arriva il nome dell'immagine");
// indizi in ordine
for (const [i, id] of A.v.ordine.entries()) {
  const g = all.find(x => x.pid === id);
  g.r.send("indizio", { p: "parola" + (i === 1 ? "" : i) }); await sleep(150);
}
ok(A.v.fase === "voto" && A.v.indizi.length === 3, "tre indizi, si vota");
// Bruno perde la rete e torna (riconnessione automatica)
await sleep(5200);
B.r.connection.transport.ws?.close?.(); await sleep(3500);
ok(A.v.giocatori.find(g => g.id === "b").online, "Bruno perde la rete e si ricollega da solo");
// voti: tutti contro l'impostore
for (const g of all) { const bersaglio = g.pid === imp ? A.v.ordine.find(x => x !== imp) : imp; g.r.send("voto", { id: bersaglio }); }
await sleep(3000);
ok(A.v.fase === "svela" && A.v.svela.preso === true, "svelato, impostore preso");
ok(A.v.giocatori.filter(g => g.id !== imp).every(g => g.punti === 1), "1 punto a chi ha votato giusto");
// ricarica pagina di Carla: nuova sessione stesso pid
const C2 = gioc("c", "Carla"); await entra(C2, cod);
ok(C2.v.giocatori.length === 3 && C2.v.giocatori.find(g => g.id === "c").punti === C.v.giocatori.find(g => g.id === "c").punti, "Carla rientra e ritrova i punti");
// codice sbagliato
try { await new Client(URL).joinById("ZZZZ", { pid: "x", nome: "X" }); ok(false, "codice sbagliato accettato"); }
catch (e) { ok(true, "codice sbagliato rifiutato: code=" + e.code + " " + e.message); }
// chiusura dal capo
A.r.send("chiudi"); await sleep(800);
ok(B.chiusa && C2.chiusa, "il capo chiude, gli altri lo sanno (B " + B.chiusa + ", C2 " + C2.chiusa + ")");
process.exit();
