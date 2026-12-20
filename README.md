# SDM Zentrale – Showsteuerung für „Schlag den Mulert“

Browser-App für unsere Show **„Schlag den Mulert“** (angelehnt an „Schlag den Raab“, mit 20 oder 15 Spielen).
Reines HTML/CSS/JavaScript – keine Installation, kein Server, keine Internetverbindung nötig.

**Live:** https://demuhb.github.io/sdm-zentrale/

## Funktionen

### Scoreboard
- Klick auf **„Dennis gewinnt“ / „Daniel gewinnt“** (oder Tasten `←` / `→`) – das Spiel wird gewertet.
- Punkte steigen wie bei Raab: Spiel 1 = 1 Punkt … Spiel 20 = 20 Punkte (insgesamt 210, bei 15 Spielen 120).
- Die Kachel des aktuellen Spiels leuchtet oben golden.
- **Matchball** wird angezeigt, sobald ein Kandidat mit dem nächsten Spiel uneinholbar vorne wäre.
  Dann wird aus „Auslosen“ der Button **„🔥 Matchball“**: Er spielt die Animation mit „MATCHBALL“ – erst danach kann das Matchball-Spiel ausgelost werden.
- **Stechen**: Bei Gleichstand nach dem letzten Spiel (20 bzw. 15) kann ein Stechen-Spiel ausgelost werden (Animation zeigt „STECHEN“ + Spielname). Der Gewinner des Stechens gewinnt die Show.
- **Sieg** wird angezeigt, sobald die Show entschieden ist.
- **Infos** (`I`): zeigt die Anmerkungen (Regeln, Technik …) zum ausgelosten Spiel in einem Fenster über dem Scoreboard.
- **Punkteverteilung** (`D`): Tortendiagramm „Nach X Spielen“ mit gespielten und offenen Punkten wird groß über dem Scoreboard eingeblendet.
- **Rückgängig** (`Backspace`) für Fehlklicks.

### Spielauswahl
- Spiele eintragen (einzeln oder viele auf einmal), umbenennen, löschen, vorübergehend aus dem Topf nehmen.
- **„Spiel X auslosen“** (`S`) zieht zufällig ein Spiel aus dem Topf und spielt die Animation mit Sound (`f8.wav`):
  „SPIEL X“ dreht sich mit dem goldenen Emblem einmal komplett um – danach steht der Spielname vorne.
- **Gewicht** (optional): 2 = doppelt so wahrscheinlich, 0.5 = halb so wahrscheinlich, 0 = nie zufällig. Die aktuelle Chance wird in % angezeigt.
- **Fest auf** (optional): Spiel garantiert auf eine Spielnummer legen (z. B. „Blamieren oder Kassieren“ → Spiel 10) oder fürs Stechen reservieren.
- **📝 Anmerkungen** pro Spiel (Regeln, Ablauf, technische Notizen) – nach der Auslosung über „📝 Infos“ auf dem Scoreboard abrufbar.
- Mit ▶ neben einem Spiel kann es auch gezielt (ohne Zufall) präsentiert werden.
- Export/Import der Spieleliste als Datei (inkl. Gewicht, Festlegung und Anmerkungen).

### Einstellungen
- Namen der Kontrahenten frei änderbar, Seiten tauschbar.
- Animations-Hintergrund: Dunkel (Standard, Schrift mit Silberkontur wie im Logo), Weiß (wie im Video), Greenscreen oder Transparent (für OBS).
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
| `S` | Nächstes Spiel auslosen / Matchball ankündigen / Stechen auslosen |
| `I` | Anmerkungen zum aktuellen Spiel ein/aus |
| `P` | Präsentationsmodus |
| `Esc` | Animation überspringen / Overlay schließen |

## Lokal starten
`index.html` einfach im Browser öffnen (Chrome/Edge empfohlen).

### Spiele aus Excel übernehmen
In Excel die Zeilen markieren (Spalte A = Spielname, Spalte B = Erklärung), kopieren und unter
**Spielauswahl → „Mehrere Spiele auf einmal einfügen“** einfügen (oder direkt ins Feld „Neues Spiel“).
Die Erklärung wird als Anmerkung übernommen. Gibt es ein Spiel schon, wird nur dessen Anmerkung aktualisiert.

### Infos automatisch
Nach der Auslosung öffnen sich die Anmerkungen automatisch, sobald die Animation vorbei ist (falls welche hinterlegt sind).
Abschaltbar unter **⚙ Einstellungen → Spiel-Animation**.

### Bedienleiste
Rechts oben: 🖥 Zuschauerfenster, ⤢ Präsentationsmodus (Beschriftung beim Drüberfahren) und ⚙ Einstellungen.

### Tempo der Animation
Unter **⚙ Einstellungen → Spiel-Animation** einstellbar (Standard 85 %, 100 % = wie im Originalvideo).

### Anmerkungen formatieren & Links
Unter **Spielauswahl → 📝** gibt es über dem Textfeld eine kleine Werkzeugleiste:
**F** (fett, Strg+B), *K* (kursiv, Strg+I), U (unterstrichen, Strg+U), • Liste, 1. Liste,
Farbpunkte (Textfarbe), 🔗 Link (Strg+K) und ✖ Format (Formatierung entfernen).
Text erst markieren, dann den Knopf drücken.

Im Infos-Fenster sind Links klickbar und öffnen sich in einem neuen Tab. Adressen wie `https://…`
oder `www.…` werden auch ohne den Link-Knopf automatisch klickbar.
Windows-Pfade wie `B:\!My Apps\transfertheater` kann ein Browser aus Sicherheitsgründen nicht öffnen.
Ein Klick darauf **kopiert den Pfad** – dann im Explorer in die Adresszeile einfügen.

### Show mit 15 Spielen
Unter **Einstellungen → Show → Anzahl Spiele** lässt sich zwischen **20 Spielen (210 Punkte)** und **15 Spielen (120 Punkte)** umschalten.
Dann passt sich alles an:
- Scoreboard: oben 8 + 7 Kacheln, unter den Namen je 3 Spalten × 5 Reihen.
- Punkteverteilung (Tortendiagramm) mit 15 Stücken, offene Punkte von 120 aus.
- Matchball, vorzeitiger Sieg (ab 61 Punkten uneinholbar) und Stechen bei Gleichstand nach Spiel 15.
- „Fest auf“ bietet nur Spiel 1–15 an. Ist ein Spiel auf eine höhere Nummer festgelegt, steht das als Hinweis dabei.

Umschalten während einer laufenden Show fragt nach. Wurden schon mehr Spiele gespielt, als die neue Länge erlaubt, wird das Umschalten abgelehnt.

