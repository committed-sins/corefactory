# CoreFactory

🇬🇧 **English** · 🇩🇪 [Deutsch](README.de.md)

**A factory-building game with a story.** Build machines, connect them into production lines and keep your factory growing. Easy to get into, without the complexity of the big factory games.

![The factory hall in the morning](screenshots/halle-morgen.jpg)
![The factory hall at night](screenshots/halle-nacht.jpg)
![The restored hall](screenshots/halle-restauriert.jpg)
![The extended factory](screenshots/werk-erweitert.jpg)
![The yard at dusk](screenshots/hof-abend.jpg)
![Mining iron ore by hand next to a drill](screenshots/erzabbau.jpg)

## Story

You are K-17, an old robot in an abandoned factory that was cut off from the grid 41 years ago. One night lightning strikes and gives you just enough charge to wake up. Find the main fuse, reconnect the factory, recharge at your dock, and then build your first production line. Seven tapes hidden in and around the factory tell you why someone wanted you to wake up.

## What's in it

- **First person, inside and outside**: the hall, the yard, ore veins, hills and a city on the horizon.
- **Production lines**: drills, furnaces, presses, assemblers and more, connected by belts you draw with the mouse.
- **Simple rules**: every machine fills one square, takes goods from the back and the sides and hands them out at the front. Everything delivered to the core is your building material.
- **Restoration**: six jobs turn the ruin back into a proper factory hall, from the leaking roof to the overhead crane.
- **Research**: 36 technologies unlock copper, coal, crystals, steel, glass, new machines and upgrades for the robot.
- **Extensions**: a second hall, a laboratory wing, a cooling tower, a solar roof, a charging arch and a drone hangar make the factory grow.
- **Your controls**: every key can be rebound, and on phones the buttons can be moved, resized and mirrored.
- **An ending**: rebuild the core cells and light the core again. After that you can keep building.

## Play

The game runs in the browser and can be played from start to finish. The game itself is in German. On Windows with Python installed, double-click `start.cmd`. On any system:

```bash
python tools/serve.py --open
```

Plays with mouse and keyboard, or on a phone in landscape: left thumb walks, right thumb looks, the big button does whatever fits. How it works inside: [DEVELOPMENT.md](DEVELOPMENT.md) (in German).

Everything in the game is made by the program while it loads: models, textures, sky and sounds. Only the music is recorded: [free pieces (CC0)](music/CREDITS.md) by MintoDog, Tsorthan Grove and The Cynic Project. Built with [Three.js](https://threejs.org), without a game engine.

The game saves by itself in the browser. The menu item “Spielstand sichern” copies the save as text, so you can keep it or load it elsewhere.

## Ideas and bugs

Have an idea? [Open an issue](../../issues). English or German, both are fine.

---

© Michael J. Stallinger (MjS) and Christian J. (CjR).

The source code is available under the [PolyForm Noncommercial License 1.0.0](LICENSE): you may use, change and share it for noncommercial purposes, as long as you pass on the license and the copyright notice. Commercial use needs our permission.
