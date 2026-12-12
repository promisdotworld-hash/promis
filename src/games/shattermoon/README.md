# Shattermoon 64

The first flagship world made with Promis Game Studio and the Promis 3D engine. This file says what is built, what is only described, and how each was checked. Status as of 2026-11-16.

Play it: `/games/shattermoon.html` (also listed on `/games`).

## The four references
`refs/A-moon-wanderer.png`, `refs/B-moon-cottage.png`, `refs/C-floating-island.png`, `refs/D-moonshard-weapon.png`. They are kept unchanged and nothing was redrawn.

## Art bible
Written from the four references and stored as the `shattermoon` style in `src/lib/promis3d-style.ts`. Every new reference image is drawn by it, so the objects share one look.

- World: bright, playful low-poly fantasy on floating islands under a shattered moon. Charming and slightly ridiculous, like a toy kingdom.
- Colour: royal purple and violet, warm gold, cream plaster, warm brown wood, lavender-grey stone, bright grass green, small cyan crystals.
- Material: flat hand-painted colour on faceted forms. Painted wood, soft plaster, chunky cut stone, gold trim, faceted crystal.
- Shape: chunky, exaggerated. Roofs are bent wizard hats. Golden crescents, zigzag trim, small gold stars.
- Light: windows glow warm yellow, crystals glow soft cyan.
- Never: realism, anime illustration, neon, fine surface noise.

## How it is built
- Engine: the Promis game engine (`engine/src`, Three.js). It supplies the rules: movement, jumping, the camera, collision, combat, skills, quests, shops, the bag, saving and death. Everything you see standing in the world is Shattermoon's own. The game is a configuration of the engine (`engine/demos/shattermoon.js`), not a second engine.
- New in the engine for this: a game can stand its own models in the world (`world.scenery`), leave any place empty to bring its own (`empty: true`), turn off the engine's plants (`dress: false`), lift a model into the sky (`lift`), colour its paths (`path`), and use a model with no skeleton as a person or creature.
- Assets: words or a reference image, then a drawing in the art bible's style, then a textured model from Stable Fast 3D on a GPU worker, simplified to a budget per kind (building 20,000 triangles, prop 6,000).
- World data: `world.ts` (six regions, abilities). Asset data: `manifest.ts` (about 200 assets with budgets, tier and status).

## What is built and checked
| Part | State | How it was checked |
|---|---|---|
| The whole world from the game's own models | Built | Configuration test: no engine building, plant or figure is used. In a browser: all 145 models that have land under them arrive |
| The Moon Wanderer from reference A as the hero | Built | In a browser: it loads as the player at 1.75 m, walks 7 m, hops and sways as it goes |
| Six villagers and six creatures as generated figures | Built | In a browser: all 6 people and all 48 creatures are generated models |
| Movement, jump, collision | Built | In a browser: walks freely on the square, jumps 1.3 m, does not end inside the tavern |
| Ten quests (kill, collect, reach, chains) | Built | Configuration test: every objective can be met and every reward exists. One quest played through in a browser: talk, accept, fight, hand in, 50 gold |
| Shop, bag, equipping | Built | In a browser: buys an item, opens the bag, equips the Lunar sword |
| Five abilities, three unlocked by level | Built | In a browser: each one fires |
| Saving, death, respawn | Built | In a browser: saves, dies, comes back. Loading a save after a page reload was not confirmed: the test run timed out on the reload |
| Gravity wells and sky islands | Built (2026-11-20) | In a browser: each of the three wells lifts the Wanderer from the ground onto its island (6 to 8 m/s, through the rock), they land on top, the two moonshards and the chest up there are taken, and stepping back in lets them down to the ground with no damage |
| Glassfall Peaks (fourth world) | Built (2026-11-20) | In a browser: the portal at the Moon Shrine opens after the Coral King; snow climate, Frostwick Camp with Warden Hesk and two quests, two gravity wells to sky islands with Moonglass on top (lifted to 27.5 m and 31 m and landed), and the Rime Halls: three halls, a lever puzzle in the second, the Glass Colossus in the last, a Starlit Shard as the reward. Made from the existing Shattermoon models, recoloured |
| The Ashen Vaults and The Drowned Vault (dungeons) | Built (2026-11-21) | In a browser: Emberroot Hollow's vaults (plates, the Cinder Warden, 260 gold) and Glimmerdeep Reef's vault (levers, the Abyss Crab, 340 gold) were played through hall by hall and paid out. Every world now has a dungeon |
| The Undercroft (dungeon) | Built (2026-11-20) | In a browser: the arch by the Old Crescent leads into three halls (4, 4 and 3 foes, the rock golem in the last); every far door opens only when its hall is clear, and the second hall also needs its three pressure plates lit at once (tested: stepping on them slowly fails, quickly opens it); the reward (2 star elixirs, 300 gold, 200 xp) is paid and the Wanderer comes back out by the arch |
| Music per world | Built (2026-11-21) | Configuration: Lunavale plays the adventure theme, Emberroot the dark one, Glimmerdeep the crystal one, Glassfall the overworld one, and every dungeon hall switches to the dungeon theme with cave ambience (an engine change, for every game). These are tracks from the Promis sound library; music written for Shattermoon is still missing |
| Moonhook (grapple skill) | Built (2026-11-21) | In a browser: it lands only where there is room to stand (a patch at least 1.4 m across): on the general store's roof (5 m), on the smithy's lower roof (3.4 m), on the lighthouse's gallery rather than its narrow tip; within 24 m, and it costs nothing when there is nothing to catch |
| Walking up walls with the boots | Built (2026-11-20) | In a browser: with the boots on, running into the blacksmith rose 5.8 m and went over its 5.1 m roof, the body lying back against the wall; without the boots the hero stays on the ground. A roof that overhangs stops the climb, and a climb is capped at 14 m |
| Gravity Boots (skill) | Built (2026-11-20) | Configuration test and in a browser: a jump goes from 1.4 m to 5.5 m (measured) and falls slow to about 8 m/s, for 8 seconds |
| 47 generated models | Built | Each is a valid GLB with textures. What is placed many times is under 3,000 triangles |

All browser checks ran in headless Chrome with software rendering. Nothing has been measured on a real graphics card, and no frame rate is claimed.

## How the figures move
A generated figure comes out of the 3D engine as one still mesh. `scripts/rig-figure.mjs` gives it a skeleton afterwards: it measures the mesh (where the legs part, where the arms hang free of the body), places the joints, weights the skin, and writes the clips into the file (idle, walk, run, three attacks, cast, hurt, jump, death, and three for holding a gun). Four kinds: biped, wing, blob, crawler. `scripts/rig-figures.json` lists every figure and its kind; `node scripts/rig-all.mjs` rigs any that are not rigged yet.

What it cannot do: fingers, faces and cloth do not move. A figure whose arms are fused to its body (Old Gnash, Miss Quill) keeps its arms still and strikes with its whole body. Where a hand rested against a leg, a small piece of cloth can come along with the hand. The clips are written by hand in code, not captured from a person.

## What is not built
- The Moonshard is in the Wanderer's hand as the generated model. The other three weapons are still the engine's own shapes.
- Moonshards lie in the world (17) and six chests open once each; both are remembered in the save. Chests tip open as one piece: the lid is not a separate part.
- The Clockroot Gate and the arch at the Old Crescent lead to each other. That is travel inside the one island, not a second region.
- The islands in the sky are scenery. The world is one island with a floating look, not several joined islands. The land itself is shaped by the engine's generator from this game's own seed and layout.
- The Bell Cellar is an open arena with the bell in it, not a dungeon with rooms.
- Grass blades, sky, water, spell effects, the interface and the sounds are the engine's.
- Regions five to eight, walking upside down on ceilings, more puzzle kinds, time echo, dream sight, crafting, the world composer, the world editor, music and sound made for this game: described, not built.
- Frame rate on a real graphics card has not been measured. In the software renderer used for the checks, a village view draws about 1.4 million triangles, which is heavy.
- Whether it is fun has not been judged. It needs people to play it.

## Cost of this slice
38 reference images from the image model and about 50 model jobs on the GPU worker.

## Next
1. A dungeon with rooms for the Bell Cellar, and a second island to walk onto.
2. Generated models for the other weapons, and lighter models for things far away.
3. Sound and music made for this game.
4. Measure the frame rate on real hardware and cut what is too heavy.
