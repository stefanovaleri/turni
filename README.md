# Turni Squadriglie

Pagina web (`sito/turni/index.html`) che mostra il prossimo appuntamento del reparto: per
le riunioni una ruota con i turni delle squadriglie, per gli altri eventi
(uscite, giorni senza attività, fiere…) l'evento al posto dei turni. Il
calendario sta in un Google Sheet; la rotazione si calcola da sola.

## Il calendario

Una riga per appuntamento, con queste colonne (l'intestazione serve: le colonne
si riconoscono dal nome):

| Data       | Fino al    | Evento              | Note               |
|------------|------------|---------------------|--------------------|
| 24/10/2026 |            | Attività            | 15.30-18.00        |
| 31/10/2026 |            | NO ATTIVITÀ         |                    |
| 10/10/2026 | 11/10/2026 | Uscita dei passaggi | Orario da definire |

- **Evento** `Attività` (o vuoto) = riunione con i turni. Qualsiasi altro testo
  è un evento senza turni; se inizia con `NO` o `Nessuna` la pagina mostra
  "Nessuna attività".
- **Fino al** solo per eventi di più giorni (uscite, campi).
- **Note**: orario, luogo… compare sotto la data.

`calendario.csv` contiene il calendario ottobre–dicembre 2026, pronto da
importare (File → Importa → Carica → *Sostituisci foglio corrente*).

## Come funziona la rotazione

Alla prima riunione con turni: Volpi → Pulizie, Puma → Merenda, Corvi → Diario,
Cobra → quarto turno. A ogni riunione successiva ogni squadriglia passa al turno
seguente (Volpi: Pulizie → Merenda → Diario → … → Pulizie). Gli eventi senza
turni non fanno avanzare la rotazione.

⚠️ La rotazione dipende dalla **posizione** di ogni riunione nell'elenco: non
cancellare le riunioni passate, altrimenti i turni futuri slittano. Se una
riunione salta, cambiala in `NO ATTIVITÀ` (o toglila) *prima* che avvenga.

## Configurazione

1. **Google Sheet**: crea il foglio come sopra (o importa `calendario.csv`).
2. **Pubblicalo**: File → Condividi → Pubblica sul web → scegli il foglio →
   formato *Valori separati da virgola (.csv)* → Pubblica. Copia il link.
3. Incolla il link in `sito/turni/index.html`, nella costante `SHEET_CSV_URL`. Se resta
   vuota, la pagina legge `calendario.csv` dal sito stesso.
4. Per cambiare nomi, icone, colori o ordine di squadriglie/turni modifica
   `SQUADRIGLIE` e `TURNI` (stesso numero di elementi).
5. Il logo al centro della ruota è `sito/logo.png` (logo AGESCI dal sito
   agesci.it); se manca si vede il giglio ⚜️.

Grafica secondo il *Manuale Immagine Coordinata AGESCI 2016*: palette viola
AGESCI + colori branche (verde E/G per le etichette), font Roboto / Roboto Slab,
icone a tratto di penna con ombra lilla, emblema non modificato e su fondo bianco.

La ruota gira all'apertura della pagina e si ferma sui turni della prossima
riunione; si può rigirare toccandola, o toccando un appuntamento nell'elenco.
Per vedere la pagina come apparirà in un altro giorno: `?oggi=2026-10-30`.

## Pubblicazione

Il sito è su **https://stefanovaleri.tech/**: la pagina iniziale porta ai turni
(`/turni/`), ai giochi (`/impostore/`, `/parole/`, `/bugia/`) e al quiz
(`/quiz/`). I vecchi indirizzi su GitHub Pages rimandano lì da soli.

- `sito/`: le pagine, con librerie e font in `sito/vendor/` (nessun servizio esterno).
- `server/`: il server di gioco (Node.js + Colyseus) per le partite in rete.
- `deploy/`: configurazione di Caddy e del servizio `giochi` sulla VPS.

Per pubblicare: `./deploy.sh` (copia tutto con `rsync`; il server di gioco si
riavvia solo se è cambiato, perché il riavvio chiude le partite in corso).

## Prova in locale

```sh
cd server && npm install && npm start      # server di gioco su localhost:2567
cd sito && python3 -m http.server 8000     # poi apri http://localhost:8000
cd server && npm test                      # partita di prova con 3 giocatori simulati
```
