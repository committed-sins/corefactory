# CoreFactory: Entwicklung

Reines JavaScript (ES-Module) mit Three.js r170 aus `vendor/`. Kein Build-Schritt, keine Pakete, keine Asset-Dateien.

## Starten

`start.cmd` oder `python tools/serve.py [port] [--lan] [--open]`, Standard ist http://localhost:5174. Jeder andere Webserver geht auch, `file://` nicht.

Adresszusätze: `?q=0|1|2` für die Grafikstufe, `?touch` erzwingt die Touch-Steuerung.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/data.js` | Alle Spielwerte und Texte: Materialien, Rezepte, Gebäude, Forschung, Erzadern, Tonbänder, Vor- und Abspann |
| `src/story.js` | Die Ziele der Reihe nach, mit Texten und Bedingung |
| `src/factory.js` | Simulation: Raster, Bänder, Maschinen, Strom, Forschung, Speichern. Kennt keine Grafik |
| `src/machines.js` | Maschinen-, Band- und Materialmodelle (Instancing), Bauvorschau, Symbole |
| `src/world.js` | Halle, Hof, Gelände, Stadt, Kollisionen |
| `src/gfx.js` | Rauschen, Geometrie-Baukasten (abgeschrägte Kanten), Himmel, Regen, Partikel, Blitz |
| `src/materials.js` | Prozedurale Texturen und die Verwitterung im Shader: Lackabplatzer, Rost, Schmutz, Pfützen, Nässe |
| `src/post.js` | Bildkette ab Grafikstufe 1: Umgebungsverdeckung, Lichtstrahlen, Überstrahlen, Farbabstimmung |
| `src/plants.js` | Tannen und die Wiese, die um den Spieler mitwandert |
| `src/debris.js` | Gesteinsbrocken, die beim Abbau wegfliegen |
| `src/player.js` | Bewegung, Akku, Roboterarm |
| `src/main.js` | Spielablauf, Bauen, Benutzen, Zwischensequenzen, Licht und Tageszeit |
| `src/hud.js`, `src/style.css`, `index.html` | Anzeige und Menüs |
| `src/input.js`, `src/audio.js` | Eingabe, erzeugte Geräusche |
| `src/controls.js` | Tastenbelegung und Handyknöpfe. Aktionen heißen nach ihrer Standardtaste (`KeyE`), in Spieltexten steht dafür `{KeyE}` |
| `src/backup.js` | Sicherungen des Spielstands: Kopiertext und, als Artefakt, die Datenbank (`saves/<Gerät>_<Spiel>_<Tag>`) |
| `src/shared.js`, `tools/server.mjs` | Gemeinsame Welt: lokaler Platz `corefactory-world-v1`, Abgleich über `/api/world`, Server mit Passwort und älteren Ständen |
| `src/annex.js` | Erweiterungen des Gebäudes: Modelle, Bauplätze, Drohnen. Kosten und Texte stehen in `EXTENSIONS` (`src/data.js`), die Wirkung in `src/factory.js` über `ext` |
| Restaurierung | Arbeiten und Kosten in `REPAIRS` (`src/data.js`), Ablauf in `repairs()` (`src/main.js`), Aussehen in `World.setRepair()` und über die `mend`-Werte in `src/materials.js` |
| `src/music.js`, `music/` | Musikauswahl nach Tageszeit und Handlung, freie Aufnahmen (CC0) mit [Quellen](music/CREDITS.md) |

## Regeln der Simulation

- Ein Feld ist 2 × 2 m. Richtung 0 zeigt nach +z (Süden), 1 nach +x, 2 nach -z, 3 nach -x.
- Maschinen nehmen von hinten und von den Seiten an und geben vorne aus. Der Kern nimmt alles an und füllt das Lager.
- Zu wenig Strom hält nichts an, alles läuft nur langsamer.
- Die Kernausgabe lässt von Baumaterial immer 40 Stück übrig, damit niemand sich festfährt.
- Abreißen gibt alles zurück.

## Testen

`tools/playtest.js` spielt den ganzen Fortschritt ohne Grafik in unter einer Sekunde durch. Im Spiel, sobald der Kern wach ist, in der Browser-Konsole:

```js
(await import('/tools/playtest.js')).run()
```

Das Ergebnis nennt die Spielzeit je Forschung oder die Stelle, an der es hängt. `game.simulate(60)` spult eine Minute vor.

`(await import('/tools/extras.js')).run()` prüft alles außerhalb der Geschichte: jede Forschung, die neuen Maschinen, Strom, Erweiterungen und das Speichern. `failed` muss leer sein. Es räumt dabei das laufende Werk ab, also nur mit einem Testspielstand benutzen.

## Veröffentlichen

Ein GitHub-Release `vX.Y.Z` baut das Container-Image, der Server holt es sich selbst. Der Build trägt den Tag in `index.html` ein, der Startbildschirm zeigt ihn an. Ohne Release steht dort „Entwicklungsversion“. Einrichtung und Ablauf: [deploy/README.md](deploy/README.md). Neue Dateien oder Ordner, die der Browser braucht, müssen auch ins `Dockerfile`.

`node tools/server-test.mjs` prüft den Server mit der gemeinsamen Welt. Ausprobieren: `COREFACTORY_WORLD_KEY=nur-lokal node tools/server.mjs`, dann http://localhost:8080. Mit `tools/serve.py` gibt es keine gemeinsame Welt.

## Spielstände übernehmen

Der Spielstand liegt im Browser unter `corefactory-save-v1`. Auf eine andere Adresse kommt er so:

1. Als Text: im Menü „Spielstand sichern“ kopieren und am neuen Ort unter „Text laden“ einfügen.
2. Aus der Datenbank des Artefakts: die Sammlung `saves` exportieren und mit `python -I tools/import_saves.py <Export> <Zielordner>` auspacken. Den Inhalt von `save` aus der JSON-Datei ebenfalls unter „Text laden“ einfügen.

Spielstände gehören nicht in dieses Repository.

## Noch offen

- Auf einem echten Handy ist das Spiel ungetestet, bisher nur mit simulierten Berührungen.
- Auf dem Server wird nur die gemeinsame Welt gesichert. Das eigene Spiel liegt dort weiter nur im Browser, dafür gibt es den Kopiertext.
- Geplant sind Konten, eigene Welten auf dem Server und gemeinsames Spielen. Bis dahin gilt: Spielen zwei gleichzeitig in der gemeinsamen Welt, behält der Server den Stand, der zuerst gespeichert wurde, und der andere spielt auf einer Kopie weiter.
