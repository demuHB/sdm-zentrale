# SDM Zentrale – Showsteuerung für „Schlag den Mulert“

Browser-App für unsere Show **„Schlag den Mulert“** (angelehnt an „Schlag den Raab“, mit 20 Spielen).
Reines HTML/CSS/JavaScript – keine Installation, kein Server, keine Internetverbindung nötig.

**Live:** https://demuhb.github.io/sdm-zentrale/

## Funktionen

### Scoreboard
- Klick auf **„Dennis gewinnt“ / „Daniel gewinnt“** (oder Tasten `←` / `→`) – das Spiel wird gewertet.
- Punkte steigen wie bei Raab: Spiel 1 = 1 Punkt … Spiel 20 = 20 Punkte (insgesamt 210).
- Die Kachel des aktuellen Spiels leuchtet oben golden.
- **Matchball** wird angezeigt, sobald ein Kandidat mit dem nächsten Spiel uneinholbar vorne wäre.
- **Sieg** wird angezeigt, sobald die Show rechnerisch entschieden ist (auch Gleichstand → Stechen).
- **Punkteverteilung** (`D`): Tortendiagramm „Nach X Spielen“ mit gespielten und offenen Punkten wird groß über dem Scoreboard eingeblendet.
- **Rückgängig** (`Backspace`) für Fehlklicks.

### Spielauswahl
- Spiele eintragen (einzeln oder viele auf einmal), umbenennen, löschen, vorübergehend aus dem Topf nehmen.
- **„Spiel X auslosen“** (`S`) zieht zufällig ein Spiel aus dem Topf und spielt die Animation mit Sound (`f8.wav`).
- Mit ▶ neben einem Spiel kann es auch gezielt (ohne Zufall) präsentiert werden.
- Export/Import der Spieleliste als Datei.

### Einstellungen
- Namen der Kontrahenten frei änderbar, Seiten tauschbar.
- Animations-Hintergrund: Weiß (wie im Video), Dunkel, Greenscreen oder Transparent (für OBS).
- Lautstärke, Ende der Animation (Zoom wie im Video oder Spielname stehen lassen).

### Für die Show
- **Präsentationsmodus** (`P`): Vollbild ohne Bedienelemente (Steuerleiste erscheint beim Drüberfahren unten).
- **Zuschauerfenster**: öffnet ein zweites Fenster nur mit der Anzeige (auf Beamer/TV ziehen, einmal klicken für Ton & Vollbild).
  Bedient wird weiter im Hauptfenster – beide Fenster bleiben automatisch synchron.
- Alles wird im Browser gespeichert (übersteht Neuladen). „Neue Show starten“ setzt Punkte und Auslosungen zurück.

## Tastenkürzel
| Taste | Aktion |
|---|---|
| `←` / `1` | Linker Kandidat gewinnt das aktuelle Spiel |
| `→` / `2` | Rechter Kandidat gewinnt das aktuelle Spiel |
| `Backspace` | Letztes Spiel rückgängig |
| `D` | Punkteverteilung ein/aus |
| `S` | Nächstes Spiel auslosen |
| `P` | Präsentationsmodus |
| `Esc` | Animation überspringen / Overlay schließen |

## Lokal starten
`index.html` einfach im Browser öffnen (Chrome/Edge empfohlen).
