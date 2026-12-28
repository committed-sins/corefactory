# CoreFactory

🇬🇧 [English](README.md) · 🇩🇪 **Deutsch**

**Ein Fabrik-Aufbauspiel mit Geschichte.** Bau Maschinen, verbinde sie zu Produktionslinien und lass deine Fabrik wachsen. Leicht zu lernen, ohne die Komplexität der großen Fabrikspiele.

![Die Fabrikhalle am Morgen](screenshots/halle-morgen.jpg)
![Die Fabrikhalle bei Nacht](screenshots/halle-nacht.jpg)
![Die restaurierte Halle](screenshots/halle-restauriert.jpg)
![Das erweiterte Werk](screenshots/werk-erweitert.jpg)
![Der Hof am Abend](screenshots/hof-abend.jpg)
![Eisenerz von Hand abbauen, daneben ein Bohrer](screenshots/erzabbau.jpg)

## Geschichte

Du bist K-17, ein alter Roboter in einer verlassenen Fabrik, die seit 41 Jahren vom Stromnetz getrennt ist. Eines Nachts schlägt der Blitz ein und lädt dich gerade so weit auf, dass du aufwachst. Finde die Hauptsicherung, schalte das Werk wieder ans Netz, lade dich voll auf und bau dann deine erste Produktionslinie. Sieben Tonbänder in und um die Fabrik erzählen, warum jemand wollte, dass du wieder aufwachst.

## Das steckt drin

- **Ego-Perspektive, drinnen und draußen**: Halle, Hof, Erzadern, Hügel und eine Stadt am Horizont.
- **Produktionslinien**: Bohrer, Schmelzöfen, Pressen, Montageroboter und mehr, verbunden mit Förderbändern, die du mit der Maus ziehst.
- **Einfache Regeln**: Jede Maschine braucht ein Feld, nimmt Material von hinten und von den Seiten an und gibt es vorne aus. Alles, was im Kern oder in einem Exporter landet, ist dein Baumaterial.
- **Restaurierung**: Sechs Arbeiten machen aus der Ruine wieder eine richtige Fabrikhalle, vom undichten Dach bis zum Hallenkran.
- **Forschung**: 36 Technologien schalten Kupfer, Kohle, Kristalle, Stahl, Glas, neue Maschinen und Verbesserungen für den Roboter frei.
- **Erweiterungen**: Südhalle, Laborflügel, Kühlturm, Solardach, Ladebogen und Drohnenhangar lassen die Fabrik wachsen.
- **Deine Steuerung**: Jede Taste lässt sich umbelegen, am Handy lassen sich die Knöpfe verschieben, vergrößern und spiegeln.
- **Ein Ende**: Bau Kernzellen und zünde den Kern wieder. Danach kannst du weiterbauen.

## Spielen

Das Spiel läuft im Browser und lässt sich von Anfang bis Ende durchspielen. Unter Windows mit installiertem Python reicht ein Doppelklick auf `start.cmd`. Sonst:

```bash
python tools/serve.py --open
```

Läuft mit Maus und Tastatur oder am Handy im Querformat: links laufen, rechts umschauen, der große Knopf macht immer das, was gerade passt. Wie das Spiel innen aufgebaut ist: [DEVELOPMENT.md](DEVELOPMENT.md).

Alles im Spiel erzeugt das Programm beim Laden selbst: Modelle, Texturen, Himmel und Geräusche. Nur die Musik sind Aufnahmen: [freie Stücke (CC0)](music/CREDITS.md) von MintoDog, Tsorthan Grove und The Cynic Project. Gebaut mit [Three.js](https://threejs.org), ohne Game-Engine.

Das Spiel speichert von selbst im Browser. Unter „Spielstand sichern“ im Menü lässt sich der Stand als Text kopieren, aufheben und woanders wieder laden.

## Wünsche und Fehler

Du hast eine Idee? [Schreib uns ein Issue](../../issues). Deutsch oder Englisch, beides passt.

---

© Michael J. Stallinger (MjS) und Christian J. (CjR).

Der Quellcode steht unter der [PolyForm Noncommercial License 1.0.0](LICENSE): Du darfst ihn für nichtkommerzielle Zwecke nutzen, verändern und weitergeben, wenn du die Lizenz und den Copyright-Hinweis mitgibst. Kommerzielle Nutzung braucht unsere Zustimmung.
