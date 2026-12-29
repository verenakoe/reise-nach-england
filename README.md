# Reise nach England

Jump-'n'-Run-Lernspiel für Englisch, 1. Klasse AHS. Die Spielfigur reist von Innsbruck nach London.
An jeder Schranke wartet eine Aufgabe (Wortschatz oder Grammatik).

## Regeln

- 15 Units, eine pro Reiseziel. Jede Unit hat 3 bis 6 Etappen mit rund 10 Wörtern und 3 bis 4 Grammatikaufgaben.
- Schranken: an einer Wort-Schranke kommen drei Wörter am Stück, an einer Grammatik-Schranke zwei Aufgaben.
- Falsch beantwortete Aufgaben kommen bei der letzten Kontrolle vor dem Ortsschild wieder.
  Eine Etappe ist erst geschafft, wenn jede Aufgabe mindestens einmal richtig war. Erst dann öffnet die nächste.
- Einstieg ist nur bei Unit 1. Ab der zweiten Etappe kommen 3 Wiederholungsaufgaben aus früheren Etappen dazu.
- Strafpunkte statt Leben: Treffer und Stürze geben einen Strafpunkt. Bei drei folgt eine Extra-Aufgabe aus der Grammatik.
- Strecke: Gräben, Kisten, Schwebebalken, Lifte, Sprungfedern, Tunnel, Koffer und Vögel.
  Sondermünzen machen groß (Kisten und Koffer fliegen weg) oder klein (passt durch Tunnel, springt höher).
- Fahrten mit Auto, Zug oder Bus kosten ein Ticket (5 Münzen).
- Münzen gibt es vor allem für richtige Antworten. Ausgeben: Tickets, Tipps, Jacken und Hüte im Reiseladen.
- Der Spielstand wird nach jeder Aufgabe im Browser gespeichert (localStorage).
  Für einen Gerätewechsel gibt es auf der Karte "Spielstand sichern" und "Spielstand laden".

## Vokabeltrainer

`trainer.html` fragt nur Wörter ab, ohne Strecke. Units sind frei wählbar. Richtungen: Deutsch nach Englisch (tippen),
Englisch nach Deutsch (auswählen), Hören und schreiben. Ein Wort gilt als sicher, wenn es zweimal hintereinander richtig
getippt wurde. Der Trainer speichert getrennt vom Spielstand der Reise.

## Konto (optional)

Mit einem Konto liegt der Spielstand zusätzlich in Firebase und ist auf jedem Gerät gleich. Anmeldung mit Spielname und
Passwort, ohne E-Mail. Solange in `js/cloud.js` bei `CONFIG` nichts eingetragen ist, wird die Anmeldung nicht angezeigt.

Einrichtung in der Firebase-Konsole:

1. Projekt anlegen, Analytics abwählen.
2. Authentication: Anmeldemethode "E-Mail/Passwort" einschalten.
3. Firestore Database anlegen, Standort `eur3 (Europe)`, Produktionsmodus.
4. Diese Regeln unter Firestore, Regeln eintragen und veröffentlichen:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /saves/{uid} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['name', 'game', 'trainer', 'at'])
        && request.resource.data.game.size() < 500000
        && request.resource.data.trainer.size() < 200000;
    }
  }
}
```

5. Projekteinstellungen, Web-App hinzufügen. `apiKey` und `projectId` in `js/cloud.js` eintragen.

Passwort vergessen: in der Konsole unter Authentication, Nutzer das Passwort neu setzen. Der Spielname steht dort als
`spielname@spiel.example.com`. Es wird nie eine E-Mail verschickt.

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
- `trainer.html`, `css/trainer.css`, `js/trainer.js`: Vokabeltrainer
- `js/cloud.js`: Konto, Abgleich des Spielstands mit Firebase
- `js/level.js`: Streckenbau (Hindernisse, Sondermünzen, Fahrten, Schranken)
- `js/game.js`: Engine (Bewegung, Kollision, Zeichnen, Ton)
- `js/figure.js`: Spielfigur zeichnen, Figurenauswahl, Waren im Reiseladen
- `js/quiz.js`: Aufgaben anzeigen und prüfen
- `js/save.js`: Spielstand
- `js/main.js`: Ablauf

## Inhalte

Wörter und Aufgaben sind eigene, lehrwerksnahe Inhalte. Sie sind keine Abschrift der Wordlist im Schulbuch und können davon abweichen.
Wörter ändern: in `js/content.js` im Feld `v` der Unit, Format `englisch=deutsch`, getrennt durch `;`.
