# Promis

Describe a game in your own words, in any language, and Promis builds it: a playable 3D world in the browser with a hero, a place, a goal and controls for keyboard, mouse and phone. Then keep talking to it to change anything.

Live at [promis.world](https://promis.world).

## What is in this repository

| Path | What it is |
| --- | --- |
| `src/app` | The Next.js app: landing page, the Lab (where a game is made), play pages, showcase, account and credits |
| `src/lib/creation` | The creation pipeline: reading the idea, planning the world, its climate and mood, the hero, and the steps that build it |
| `src/lib/kits` | Game kits, the kinds of game the pipeline can make: arena, dungeon, horde, royale, towers, obby, farm, western, horror, moba, stealth, soccer, city builder, flight, survival, puzzle rooms, rhythm, foot race, fishing and more |
| `engine/src` | The Promis game engine (three.js): terrain, water, weather, characters, physics, cameras, phone controls, kits and world themes. Joined into one file by `npm run engine` |
| `public/games` | Ready games made with the engine, playable as plain pages |
| `contracts` | Solidity contracts: credit payments, staking, NFT, airdrop and vesting templates |
| `tests` | Vitest suite: pipeline, engine worlds played headless in node, kits, payments, security |

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3000
```

Without model keys the pipeline still runs on its built-in rules and the asset library, so worlds can be made and played locally. Add the keys listed in `.env.example` for the full pipeline.

Open a ready game straight away: `http://localhost:3000/games/shattermoon.html`, `/games/spellshot.html`, `/games/spirebreak.html`.

```bash
npm run engine         # rebuild public/games/promis-game.js from engine/src
npm test               # the test suite
npm run typecheck
npm run test:contracts # contracts on a local chain
```

## How a game is made

1. **Understand.** The idea is read into a game design: what the player does, the place, the look, the mood, the hero.
2. **Plan.** A kit is picked for what the player does, and the world is laid out: land, water, climate, plants, buildings, landmarks, a safe start.
3. **Build.** The engine builds the world live in the browser while the player can already move. Models come from the asset library or are made for the world, the hero as its own 3D model.
4. **Change.** Every later message becomes operations on the world: add a place, change the rules, the camera, the time of day. Every version is kept and can be restored.

## $PROMIS

Credits can be paid in ETH, a stablecoin or $PROMIS on Robinhood Chain. $PROMIS is priced at its live market price from the onchain pool, with a discount, and every $PROMIS paid is sent straight to the burn address `0x000000000000000000000000000000000000dEaD`. Promis never holds it, and anyone can check the burns onchain.

$PROMIS token: `0xaeb60473d69b26ef599356799a21a572b7a85490`

The contracts in `contracts/` are tested on a local chain. They are not audited.

## Not in this repository

- Keys and secrets. They live in the deployment's environment, never in code.
- The admin panel of promis.world.

## Stack

Next.js 15, React 19, three.js, TypeScript, Tailwind, viem, Solidity, Vitest.

## License

[AGPL-3.0](LICENSE). You may use, change and share this code. If you run a changed version as a service for others, you must publish its source under the same license.
