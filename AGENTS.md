# CoreFactory: guidance for AI agents and contributors

Player docs: [README.md](README.md) / [README.de.md](README.de.md). Structure, simulation rules and testing: [DEVELOPMENT.md](DEVELOPMENT.md) (German).

- Talk to the maintainers in German (informal "du"). Code, comments, commits and PR titles are English; everything the player sees is German.
- Plain ES modules, vendored Three.js, no build step, no dependencies, no asset files: textures, models and sound effects are generated. The one exception is `music/`: CC0 recordings only, each listed in `music/CREDITS.md`.
- Keep the game original: no names, art, sounds or texts from existing factory games.
- `src/factory.js` must stay free of rendering. Run `tools/playtest.js` after changing recipes, costs, research or belts.
- Never create materials or lights during play (shader recompiles stutter); use the instanced pools in `src/machines.js`.
- The save lives in localStorage under `corefactory-save-v1`. Keep old saves loading or migrate them.
- Commits are signed; never disable signing. Work on a branch.
- Name branches created by AI tools `<tool>/<topic>`: the tool's own prefix, then two to four English words in kebab-case that say what the work is about, such as `save-backup`. Rename generated names such as `<tool>/project-thread-x7k2p9` before the first push.
