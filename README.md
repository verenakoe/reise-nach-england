# Reise nach England

Jump-'n'-Run-Lernspiel für Englisch, 1. Klasse AHS. Die Spielfigur reist von Innsbruck nach London.
An jeder Schranke wartet eine Aufgabe (Wortschatz oder Grammatik).

## Regeln

- 15 Units, eine pro Reiseziel. Jede Unit hat 3 bis 6 Etappen mit rund 10 Wörtern und 3 bis 4 Grammatikaufgaben.
- Eine Etappe ist erst geschafft, wenn jede ihrer Aufgaben mindestens einmal richtig beantwortet wurde.
  Falsch beantwortete Aufgaben kommen später in der Etappe wieder, spätestens bei der letzten Kontrolle.
- Die nächste Etappe öffnet erst danach. Einstieg ist nur bei Unit 1.
- Ab der zweiten Etappe kommen pro Etappe 3 Wiederholungsaufgaben aus früheren Etappen dazu.
- Der Spielstand wird nach jeder Schranke im Browser gespeichert (localStorage).
  Für einen Gerätewechsel gibt es auf der Karte "Spielstand sichern" und "Spielstand laden".

## Starten

Das Spiel besteht nur aus statischen Dateien, ohne Build-Schritt.

Lokal braucht es einen kleinen Webserver, weil der Browser JavaScript-Module nicht direkt von der Festplatte lädt:

```bash
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen.

Online über GitHub Pages: im Repository unter Settings, Pages als Quelle "Deploy from a branch", Branch `main`, Ordner `/ (root)` wählen.

## Aufbau

- `index.html`, `css/style.css`: Karte und Oberfläche
- `js/content.js`: alle Wörter, Grammatikaufgaben, Reiseroute, Aufteilung in Etappen
- `js/level.js`: Streckenbau (Gräben, Kisten, Plattformen, Gegner, Schranken)
- `js/game.js`: Engine (Bewegung, Kollision, Zeichnen, Ton)
- `js/quiz.js`: Aufgaben anzeigen und prüfen
- `js/save.js`: Spielstand
- `js/main.js`: Ablauf

## Inhalte

Wörter und Aufgaben sind eigene, lehrwerksnahe Inhalte. Sie sind keine Abschrift der Wordlist im Schulbuch und können davon abweichen.
Wörter ändern: in `js/content.js` im Feld `v` der Unit, Format `englisch=deutsch`, getrennt durch `;`.
