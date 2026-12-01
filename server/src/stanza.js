// Base comune delle stanze di gioco.
//
// Ogni partita è una stanza Colyseus con un codice di 4 lettere (il roomId).
// I giocatori sono riconosciuti da un id fisso che il telefono tiene in
// localStorage ("pid"): chi ricarica la pagina o rientra dal link ritrova il
// suo posto e i suoi punti. Il server tiene tutto lo stato e manda a ogni
// giocatore solo la sua vista (messaggio "stato"), così le informazioni
// segrete non arrivano mai ai telefoni sbagliati.
//
// Le sottoclassi definiscono:
//   nuovoGiocatore(nome)  -> oggetto giocatore (almeno { nome, punti })
//   vistaPer(pid)         -> quello che vede il giocatore pid
//   azione(pid, m)        -> applica un comando, true se lo stato è cambiato
//   uscito(pid)           -> (facoltativo) un giocatore si è scollegato/ricollegato
import { Room } from "@colyseus/core";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codiciInUso = new Set();

export const MAX_NOME = 20;
export const caso = n => Math.floor(Math.random() * n);
export const mescola = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = caso(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const pulisci = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const normale = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

const RICONNESSIONE_S = 60;          // un telefono che perde la rete può tornare entro 60 s con la stessa sessione
const PASSA_CAPO_MS = 60_000;        // capo partita scollegato da 60 s: il ruolo passa a un altro
const CHIUDI_VUOTA_MS = 30 * 60_000; // stanza senza nessuno da 30 minuti: si chiude

function nuovoCodice() {
  for (;;) {
    const c = Array.from({ length: 4 }, () => ALFABETO[caso(ALFABETO.length)]).join("");
    if (!codiciInUso.has(c)) return c;
  }
}

export class Stanza extends Room {
  maxClients = 40;
  autoDispose = false;          // la chiudo io quando resta vuota a lungo
  maxMessagesPerSecond = 20;

  onCreate() {
    this.roomId = nuovoCodice();
    codiciInUso.add(this.roomId);
    this.giocatori = {};        // pid -> giocatore (in ordine di arrivo)
    this.sessioni = new Map();  // pid -> client collegato
    this.offDa = {};            // pid -> quando si è scollegato (ms)
    this.capo = null;
    this.timerVuota = null;
    this.onMessage("*", (client, tipo, m) => this.daClient(client, tipo, m));
    this.clock.setInterval(() => this.controllaCapo(), 5000);
    this.controllaVuota();
  }

  onDispose() { codiciInUso.delete(this.roomId); }

  // --------------------------- Giocatori -----------------------------------
  online() { return new Set(this.sessioni.keys()); }
  pidDi(client) { return client.userData?.pid; }

  onJoin(client, opts) {
    const pid = pulisci(opts?.pid, 64), nome = pulisci(opts?.nome, MAX_NOME);
    if (!pid || !nome) throw new Error("Mancano il nome o l'id del giocatore.");
    // Lo stesso giocatore da un'altra scheda o dopo un ricaricamento: vale l'ultima.
    const vecchio = this.sessioni.get(pid);
    if (vecchio && vecchio !== client) { vecchio.userData.sostituito = true; vecchio.leave(4001, "Sei entrato da un'altra pagina."); }
    client.userData = { pid };
    this.sessioni.set(pid, client);
    delete this.offDa[pid];
    const g = this.giocatori[pid];
    if (g) g.nome = nome; else this.giocatori[pid] = this.nuovoGiocatore(nome);
    if (!this.capo || !this.giocatori[this.capo]) this.capo = pid;
    this.uscito?.(pid);
    this.controllaVuota();
    this.cambiato();
  }

  onDrop(client) {
    if (client.userData?.sostituito) return;
    this.scollega(client);
    this.allowReconnection(client, RICONNESSIONE_S);
  }

  onReconnect(client) {
    const pid = this.pidDi(client);
    if (!pid || !this.giocatori[pid]) return;
    const vecchio = this.sessioni.get(pid);
    if (vecchio && vecchio !== client) { client.userData.sostituito = true; client.leave(4001); return; }
    this.sessioni.set(pid, client);
    delete this.offDa[pid];
    this.uscito?.(pid);
    this.controllaVuota();
    this.cambiato();
  }

  onLeave(client, code) {
    if (client.userData?.sostituito) return;
    const pid = this.pidDi(client);
    this.scollega(client);
    // Chi esce di sua volontà mentre si aspetta di iniziare non resta in elenco.
    if (pid && client.userData?.esce && this.puoTogliere?.(pid)) { delete this.giocatori[pid]; this.cambiato(); }
  }

  scollega(client) {
    const pid = this.pidDi(client);
    if (!pid || this.sessioni.get(pid) !== client) return;
    this.sessioni.delete(pid);
    this.offDa[pid] = Date.now();
    this.uscito?.(pid);
    this.controllaVuota();
    this.cambiato();
  }

  controllaCapo() {
    if (this.capo && this.sessioni.has(this.capo)) return;
    if (this.capo && Date.now() - (this.offDa[this.capo] ?? 0) < PASSA_CAPO_MS) return;
    const nuovo = Object.keys(this.giocatori).find(pid => this.sessioni.has(pid));
    if (nuovo && nuovo !== this.capo) { this.capo = nuovo; this.cambiato(); }
  }

  controllaVuota() {
    this.timerVuota?.clear();
    this.timerVuota = this.sessioni.size ? null
      : this.clock.setTimeout(() => this.disconnect(), CHIUDI_VUOTA_MS);
  }

  // --------------------------- Messaggi ------------------------------------
  daClient(client, tipo, m) {
    const pid = this.pidDi(client);
    if (!pid || this.sessioni.get(pid) !== client || !this.giocatori[pid]) return;
    m = m && typeof m === "object" ? m : {};
    if (tipo === "esci") { client.userData.esce = true; return; }
    if (tipo === "chiudi") {
      if (pid !== this.capo) return;
      this.broadcast("chiusa", {});
      this.clock.setTimeout(() => this.disconnect(), 300);
      return;
    }
    if (this.azione(pid, { ...m, t: tipo })) this.cambiato();
  }

  // Manda a ognuno la sua vista.
  cambiato() {
    for (const [pid, client] of this.sessioni) client.send("stato", this.vistaPer(pid));
  }

  // Campi comuni a tutte le viste.
  vistaBase(pid) {
    const on = this.online();
    return {
      codice: this.roomId, io: pid, host: this.capo,
      giocatori: Object.entries(this.giocatori).map(([id, g]) => ({ id, nome: g.nome, punti: g.punti, online: on.has(id) })),
    };
  }
}
