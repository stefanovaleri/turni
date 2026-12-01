// L'impostore: tutti vedono la stessa immagine, tranne uno (l'impostore) che
// non la vede. A turno ognuno scrive una parola, poi si vota chi è l'impostore.
// Regole e punteggi come nella versione che girava sul telefono del capo partita.
import { Stanza, caso, mescola, pulisci, normale } from "./stanza.js";

const MAX_PAROLA = 24, MIN_GIOCATORI = 3;

// Le immagini segrete (scritte a coppie per tema, ma ognuna vale da sola).
const IMMAGINI = [
  [["🏕️", "Tenda"], ["🛖", "Capanna"]],
  [["🎒", "Zaino"], ["🧳", "Valigia"]],
  [["🧭", "Bussola"], ["⌚", "Orologio"]],
  [["🛶", "Canoa"], ["⛵", "Barca a vela"]],
  [["🔦", "Torcia"], ["🕯️", "Candela"]],
  [["🗺️", "Mappa"], ["📖", "Libro"]],
  [["🥾", "Scarponi"], ["👟", "Scarpe da ginnastica"]],
  [["🪓", "Accetta"], ["🔨", "Martello"]],
  [["🌲", "Abete"], ["🌴", "Palma"]],
  [["🏔️", "Montagna"], ["🌋", "Vulcano"]],
  [["🌙", "Luna"], ["☀️", "Sole"]],
  [["🌧️", "Pioggia"], ["❄️", "Neve"]],
  [["🐺", "Lupo"], ["🦊", "Volpe"]],
  [["🦉", "Gufo"], ["🦅", "Aquila"]],
  [["🐻", "Orso"], ["🐼", "Panda"]],
  [["🐝", "Ape"], ["🦋", "Farfalla"]],
  [["🐍", "Serpente"], ["🐛", "Bruco"]],
  [["🐟", "Pesce"], ["🐬", "Delfino"]],
  [["🦆", "Anatra"], ["🐔", "Gallina"]],
  [["🌻", "Girasole"], ["🌹", "Rosa"]],
  [["🍕", "Pizza"], ["🍔", "Hamburger"]],
  [["🍝", "Spaghetti"], ["🍚", "Riso"]],
  [["🍦", "Gelato"], ["🍫", "Cioccolato"]],
  [["🍎", "Mela"], ["🍐", "Pera"]],
  [["🚂", "Treno"], ["🚌", "Pullman"]],
  [["🚲", "Bicicletta"], ["🛴", "Monopattino"]],
  [["⚽", "Calcio"], ["🏀", "Pallacanestro"]],
  [["🎸", "Chitarra"], ["🎻", "Violino"]],
  [["🏰", "Castello"], ["⛪", "Chiesa"]],
  [["🧤", "Guanti"], ["🧦", "Calzini"]],
].flat().map(([emoji, nome]) => ({ emoji, nome }));

export class ImpostoreRoom extends Stanza {
  onCreate(opts) {
    super.onCreate(opts);
    Object.assign(this, { fase: "lobby", round: 0, usate: [], img: 0, imp: null,
      ordine: [], turno: 0, indizi: [], voti: {}, preso: null, guadagni: {}, timerSvela: null });
  }

  nuovoGiocatore(nome) { return { nome, punti: 0 }; }
  puoTogliere() { return this.fase === "lobby"; }
  uscito() { this.controllaVoti(); }

  diTurno() { return this.fase === "indizi" ? this.ordine[this.turno] : null; }
  immagineDi(pid) {
    if (!this.ordine.includes(pid)) return null;
    return pid === this.imp ? { imp: true } : IMMAGINI[this.img];   // l'impostore non ha l'immagine
  }

  vistaPer(pid) {
    const v = this.vistaBase(pid);
    for (const g of v.giocatori) {
      g.inRound = this.ordine.includes(g.id);
      g.votato = this.fase === "voto" && g.id in this.voti;
    }
    Object.assign(v, {
      fase: this.fase, round: this.round, ordine: this.ordine, turno: this.diTurno(), indizi: this.indizi,
      mia: this.fase === "indizi" || this.fase === "voto" ? this.immagineDi(pid) : null,
      mioVoto: this.voti[pid] ?? null, svela: null,
    });
    if (this.fase === "svela") {
      v.svela = { imp: this.imp, ciurma: IMMAGINI[this.img], voti: this.voti, preso: this.preso, guadagni: this.guadagni };
    }
    return v;
  }

  nuovoRound() {
    const presenti = [...this.online()].filter(pid => this.giocatori[pid]);
    if (presenti.length < MIN_GIOCATORI) return false;
    let libere = IMMAGINI.map((_, i) => i).filter(i => !this.usate.includes(i));
    if (!libere.length) { this.usate = []; libere = IMMAGINI.map((_, i) => i); }
    this.img = libere[caso(libere.length)];
    this.usate.push(this.img);
    this.ordine = mescola(presenti);
    this.imp = this.ordine[caso(this.ordine.length)];
    if (this.ordine[0] === this.imp) {   // l'impostore non parla mai per primo
      const j = 1 + caso(this.ordine.length - 1);
      [this.ordine[0], this.ordine[j]] = [this.ordine[j], this.ordine[0]];
    }
    Object.assign(this, { turno: 0, indizi: [], voti: {}, preso: null, guadagni: {}, fase: "indizi" });
    this.round++;
    return true;
  }

  prossimoIndizio() {
    this.turno++;
    if (this.turno >= this.ordine.length) { this.fase = "voto"; this.controllaVoti(); }
  }

  svela() {
    this.timerSvela?.clear();
    if (this.fase !== "voto") return;
    const conta = {};
    for (const [v, x] of Object.entries(this.voti)) if (this.giocatori[v]) conta[x] = (conta[x] || 0) + 1;
    const max = Math.max(0, ...Object.values(conta));
    const primi = Object.keys(conta).filter(k => conta[k] === max);
    this.preso = max > 0 && primi.length === 1 && primi[0] === this.imp;
    this.guadagni = {};
    const dai = (pid, n) => { if (this.giocatori[pid]) { this.giocatori[pid].punti += n; this.guadagni[pid] = (this.guadagni[pid] || 0) + n; } };
    for (const [v, x] of Object.entries(this.voti)) if (v !== this.imp && x === this.imp) dai(v, 1);   // ha votato l'impostore
    if (!this.preso) dai(this.imp, 2);                                                                 // l'impostore l'ha fatta franca
    this.fase = "svela";
  }

  // Quando hanno votato tutti i collegati, si svela da solo dopo 2 secondi.
  controllaVoti() {
    this.timerSvela?.clear();
    if (this.fase !== "voto") return;
    const on = this.online();
    const elettori = this.ordine.filter(pid => on.has(pid) && this.giocatori[pid]);
    if (elettori.length && elettori.every(pid => pid in this.voti)) {
      this.timerSvela = this.clock.setTimeout(() => { if (this.fase === "voto") { this.svela(); this.cambiato(); } }, 2000);
    }
  }

  azione(pid, m) {
    const capo = pid === this.capo;
    switch (m.t) {
      case "indizio": {
        if (pid !== this.diTurno()) return false;
        const p = pulisci(m.p, MAX_PAROLA);
        if (!p) return false;
        // Niente parole già dette (non si controlla il nome dell'immagine: rifiutarlo all'impostore gliela svelerebbe).
        if (this.indizi.some(x => normale(x.p) === normale(p))) return false;
        this.indizi.push({ id: pid, p });
        this.prossimoIndizio();
        return true;
      }
      case "voto": {
        if (this.fase !== "voto" || !this.ordine.includes(pid)) return false;
        if (m.id === pid || !this.ordine.includes(m.id)) return false;
        this.voti[pid] = m.id;
        this.controllaVoti();
        return true;
      }
      case "inizia": {
        if (!capo || !["lobby", "svela"].includes(this.fase)) return false;
        if (this.fase === "lobby") for (const k in this.giocatori) this.giocatori[k].punti = 0;
        return this.nuovoRound();
      }
      case "salta":
        if (!capo || this.fase !== "indizi") return false;
        this.prossimoIndizio();
        return true;
      case "vota":
        if (!capo || this.fase !== "indizi") return false;
        this.fase = "voto";
        this.controllaVoti();
        return true;
      case "svela":
        if (!capo) return false;
        this.svela();
        return true;
      case "fine":
        if (!capo || this.fase !== "svela") return false;
        this.fase = "fine";
        return true;
      case "ancora":
        if (!capo || this.fase !== "fine") return false;
        for (const k in this.giocatori) this.giocatori[k].punti = 0;
        Object.assign(this, { fase: "lobby", round: 0, ordine: [], indizi: [], voti: {} });
        return true;
      case "rimuovi": {
        if (!capo || m.id === pid || this.online().has(m.id)) return false;
        if (this.fase === "indizi" || this.fase === "voto") return false;
        if (!this.giocatori[m.id]) return false;
        delete this.giocatori[m.id];
        return true;
      }
    }
    return false;
  }
}
