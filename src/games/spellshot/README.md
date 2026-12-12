# Spellshot

A team shooter in a storybook kingdom. Four guilds, twelve heroes, twelve spell-powered weapons, five vehicles. Bright, chunky and funny in the way of the old 3D adventure games, aiming for the pace and feel of a modern arena shooter. The world, the heroes and the weapons are original.

## Status: a first playable slice
`/games/spellshot.html` is the Four Keeps map with Skirmish (first to twenty).

Built and checked in headless Chrome:
- All 43 models are generated in the `spellshot` style: 12 heroes, 12 weapons, 5 vehicles, 14 world pieces. References are in `refs/`.
- The 12 heroes are rigged (skeleton, walk, run, attacks, death, and holding, firing and reloading a gun).
- You play Pip Cinderwick in third person with the Boltcaster held level in both hands. Eleven other heroes are bots with their own weapons.
- Nine weapons work, on the engine's five gun kinds. Crates give weapons, tea and gold. Karts, the wagon, the snail and the broom can be driven.
- Checked: all 103 placed models load, a bot can be shot down and scores, a round ends, a kart can be entered and driven.

## What is not built
- Teams. The bots fight you, not each other, and network play is everyone against everyone.
- Hero moves and abilities: every hero plays the same apart from health, speed and weapon.
- Pot Lobber, Thunderdrum and the Guild Mallet are models only: arcing shots, explosions and a cover-breaking swing do not exist.
- Frost, coins and flame are names: those weapons behave as plain rifle, smg and shotgun.
- Shields, slide, mantle, spring pads that launch you, recoil patterns, per-weapon reload animation, weapon sounds.
- Crown the Flag, Vault Heist, Last Guild Standing. Saltwhistle Bay, Tanglewood, The Cogworks.
- The balloon is a model only. The broom drives on the ground like a car.
- In the check, the magazine was not full again after the reload time. Not yet looked into.
- The land, grass, sky, interface, effects and sounds are the engine's.
- Weight: a view of the map draws over two million triangles in the test renderer. Each hero is about 30 000. Frame rate on real hardware is not measured, and lighter models for distance are needed.
- Whether it is fun has not been judged.

## Files
- `design.ts`: heroes, weapons, vehicles, pieces, maps, modes and feel targets as data.
- `engine/demos/spellshot.js`: the playable slice.
- `node --experimental-strip-types scripts/gen-assets.mjs spellshot` makes any model that is missing (keys in the environment, costs money). `--dry` lists and spends nothing.

## Next
1. Teams, so the guilds fight each other.
2. Slide and mantle, shields, hit feedback and recoil: the feel.
3. Arcing and exploding shots for the launchers.
4. One move and one ability per hero.
5. Lighter models and a frame rate measured on a real machine.
