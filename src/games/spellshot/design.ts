/**
 * Spellshot: the design, as data. A team shooter in a storybook kingdom: guild heroes, spell-powered launchers, carts and gliders, bases to hold.
 * status "generated": the model exists under public/games/spellshot. That says nothing about rules: a hero's move and ability, the launchers, the modes and three of the maps are design only (see README).
 * Every model is made by the Promis 3D engine from the `subject` line, in the "spellshot" style. The world is original: no hero, weapon, map or vehicle is taken from another game.
 */
export type Status = "planned" | "generated" | "in game";
export interface Hero { id: string; name: string; guild: string; role: "assault" | "scout" | "tank" | "support" | "trickster"; hp: number; speed: number; move: string; ability: string; subject: string; rig: "biped"; status: Status }
export interface Weapon { id: string; name: string; kind: "pistol" | "smg" | "rifle" | "shotgun" | "sniper" | "launcher" | "melee"; engine: "pistol" | "smg" | "rifle" | "shotgun" | "sniper" | "new"; damage: number; rate: number; mag: number; feel: string; subject: string; status: Status }
export interface Vehicle { id: string; name: string; seats: number; speed: number; trait: string; subject: string; status: Status }
export interface MapPlan { id: string; name: string; size: number; players: string; idea: string; bases: string[]; landmarks: string[]; status: Status }
export interface Piece { id: string; name: string; kind: "building" | "nature" | "prop"; triangles: number; subject: string; status: Status }

export const GUILDS = { ember: "Ember Guild (red, forge and fire)", tide: "Tide Guild (blue, ships and storms)", bramble: "Bramble Guild (green, woods and beasts)", gilt: "Gilt Guild (yellow, clockwork and coin)" } as const;

export const HEROES: Hero[] = [
  { id: "pip", name: "Pip Cinderwick", guild: "ember", role: "assault", hp: 100, speed: 6.6, move: "slide", ability: "Fire dash: a short burst forward that leaves a burning trail", subject: "a young heroic lamplighter knight in a short red tabard with brass shoulder plates, round goggles pushed up on messy hair, big brown boots and gloves, standing in a relaxed A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "brunda", name: "Brunda Anvilheart", guild: "ember", role: "tank", hp: 160, speed: 5.4, move: "shoulder charge", ability: "Forge wall: raises a low wall of hot iron for cover", subject: "a broad cheerful blacksmith woman in a red leather apron with a huge brass shoulder guard, thick braided hair, heavy boots, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "marlo", name: "Captain Marlo Finn", guild: "tide", role: "assault", hp: 110, speed: 6.4, move: "roll", ability: "Tidal shove: a wave that pushes enemies back", subject: "a grinning sea captain in a blue coat with white trim and brass buttons, a tricorn hat with a feather, a short beard, tall boots, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "nim", name: "Nim Saltwhistle", guild: "tide", role: "scout", hp: 85, speed: 7.4, move: "double jump", ability: "Gull glide: opens a small kite and glides", subject: "a small quick cabin girl in a blue striped shirt and white scarf, a folded paper kite strapped to her back, short hair under a bandana, bare knees and big boots, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "thorn", name: "Old Thorn", guild: "bramble", role: "tank", hp: 170, speed: 5.2, move: "ground stomp", ability: "Root snare: roots hold the first enemy who steps on them", subject: "a huge gentle walking tree-man with bark skin, a mossy beard, a round belly, leaf-green shoulder pads made of big leaves, thick arms held away from the body in an A-pose, empty hands", rig: "biped", status: "generated" },
  { id: "fennel", name: "Fennel Quickpaw", guild: "bramble", role: "scout", hp: 80, speed: 7.6, move: "wall hop", ability: "Burrow: dives underground and comes up a short way off", subject: "a small fox-eared ranger in a green hooded cloak with a leather quiver, a bushy tail, wrapped feet, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "tock", name: "Sir Tock", guild: "gilt", role: "support", hp: 100, speed: 6.0, move: "spring jump", ability: "Wind-up: restores the shields of friends standing near", subject: "a round brass clockwork knight with a big wind-up key in his back, a yellow plume on his helmet, a cream tabard with a gear emblem, stubby legs, arms held away from the body in an A-pose, empty hands", rig: "biped", status: "generated" },
  { id: "dabble", name: "Dabble the Unpaid", guild: "gilt", role: "trickster", hp: 90, speed: 6.8, move: "blink", ability: "Decoy: leaves a copy of herself that walks straight ahead", subject: "a sly apprentice wizard girl in a yellow patched robe cut short at the knees, a bent pointed hat with a coin on the tip, striped stockings, a satchel of scrolls, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "grizz", name: "Grizz", guild: "bramble", role: "assault", hp: 120, speed: 6.2, move: "pounce", ability: "Roar: enemies close by are slowed for a moment", subject: "a stocky bear cub warrior standing upright in a green scarf and a wooden chest plate, round ears, big paws, standing in an A-pose with arms away from the body, empty paws", rig: "biped", status: "generated" },
  { id: "vexa", name: "Vexa Coalsmile", guild: "ember", role: "trickster", hp: 90, speed: 6.9, move: "smoke step", ability: "Smoke pot: a cloud nobody can see through", subject: "a mischievous chimney sweep girl in a red neckerchief and soot-black overalls, a tall crooked top hat with a little chimney smoking on it, a brush on her back, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "bosun", name: "Bosun Kettle", guild: "tide", role: "support", hp: 110, speed: 5.8, move: "anchor swing", ability: "Tea time: sets down a kettle that heals friends near it", subject: "a plump kindly ship's cook in a blue apron and a white cap, a big copper kettle strapped to his back with a pipe of steam, rolled sleeves, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
  { id: "ledger", name: "Madam Ledger", guild: "gilt", role: "scout", hp: 85, speed: 7.0, move: "coin skip", ability: "Audit: marks the richest enemy on the map for the whole team", subject: "a tall thin accountant duelist in a yellow waistcoat and long cream coat tails, small round spectacles, hair in a tight bun with a quill through it, standing in an A-pose with arms away from the body, empty hands", rig: "biped", status: "generated" },
];

export const WEAPONS: Weapon[] = [
  { id: "sparkpistol", name: "Sparkpopper", kind: "pistol", engine: "pistol", damage: 16, rate: 4, mag: 12, feel: "snappy, light kick, every shot a bright pop", subject: "a small chunky one-handed toy spark launcher of brass and red painted wood with a curved wooden grip and a small glass tube of glowing orange potion on top, seen from the side, nozzle pointing right", status: "generated" },
  { id: "hexrepeater", name: "Hex Repeater", kind: "smg", engine: "smg", damage: 10, rate: 11, mag: 30, feel: "fast rattle, climbs upward the longer you hold it", subject: "a short stubby repeating crossbow-gun of green wood and brass with a round drum of glowing green bolts underneath, seen from the side, barrel pointing right", status: "generated" },
  { id: "boltcaster", name: "Boltcaster", kind: "rifle", engine: "rifle", damage: 18, rate: 8, mag: 30, feel: "steady thump, the all-round choice", subject: "a long chunky rifle of blue painted wood and brass with a glass tube of glowing blue potion along the top and a wooden stock, seen from the side, barrel pointing right", status: "generated" },
  { id: "blunderbloom", name: "Blunderbloom", kind: "shotgun", engine: "shotgun", damage: 9, rate: 1.2, mag: 6, feel: "huge kick, a cone of sparks, deadly up close", subject: "a fat short blunderbuss with a wide brass bell mouth shaped like a flower, yellow painted wooden stock with leather straps, seen from the side, barrel pointing right", status: "generated" },
  { id: "starneedle", name: "Starneedle", kind: "sniper", engine: "sniper", damage: 90, rate: 0.8, mag: 5, feel: "one loud crack, a thin trail of light across the map", subject: "a very long thin rifle of dark wood and brass with a big round brass telescope on top and a small glowing white crystal at the tip, seen from the side, barrel pointing right", status: "generated" },
  { id: "potlobber", name: "Pot Lobber", kind: "launcher", engine: "new", damage: 70, rate: 0.9, mag: 4, feel: "lobs a potion flask in an arc that bursts in a splash; needs the engine to learn arcing shots", subject: "a wide short launcher shaped like a brass cauldron on a wooden stock, with round glass potion flasks of purple liquid loaded on top, seen from the side, barrel pointing right", status: "generated" },
  { id: "thunderdrum", name: "Thunderdrum", kind: "launcher", engine: "new", damage: 110, rate: 0.6, mag: 2, feel: "a rocket of bottled lightning; slow, loud, clears a base door", subject: "a big shoulder launcher made from a blue painted barrel with brass bands and a glowing yellow lightning bottle loaded at the back, seen from the side, barrel pointing right", status: "generated" },
  { id: "frostfiddle", name: "Frost Fiddle", kind: "rifle", engine: "rifle", damage: 14, rate: 6, mag: 24, feel: "slows whoever it hits; a support weapon", subject: "a rifle shaped like a pale blue violin with a long brass barrel and icy white crystals growing along it, seen from the side, barrel pointing right", status: "generated" },
  { id: "coinflinger", name: "Coin Flinger", kind: "smg", engine: "smg", damage: 8, rate: 13, mag: 40, feel: "sprays gold coins; hits drop coins the shooter can pick up", subject: "a small yellow painted toy coin launcher with a wooden grip, a brass hopper full of gold coins on top and a crank handle on the side, seen from the side, nozzle pointing right", status: "generated" },
  { id: "bramblebow", name: "Bramble Bow", kind: "sniper", engine: "sniper", damage: 60, rate: 1.4, mag: 1, feel: "silent, draws slowly, no trail; the scout's weapon", subject: "a chunky wooden crossbow wrapped in green vines with a thorn-tipped bolt loaded and leaves on the limbs, seen from the side, pointing right", status: "generated" },
  { id: "mallet", name: "Guild Mallet", kind: "melee", engine: "new", damage: 55, rate: 1.2, mag: 0, feel: "everyone carries one; breaks walls and barrels", subject: "a big wooden mallet with brass bands on a barrel-shaped head and a leather wrapped handle, standing upright", status: "generated" },
  { id: "emberlance", name: "Ember Lance", kind: "shotgun", engine: "shotgun", damage: 12, rate: 1.6, mag: 4, feel: "a short jet of flame; sets wooden cover alight when the engine has fire", subject: "a long red painted metal lance-gun with a brass dragon head at the muzzle and a round tank of glowing orange potion at the back, seen from the side, barrel pointing right", status: "generated" },
];

export const VEHICLES: Vehicle[] = [
  { id: "kettlekart", name: "Kettle Kart", seats: 2, speed: 26, trait: "quick two-seater, steam boost", subject: "a small chunky two-seat racing cart of red painted wood with four fat wheels, a copper kettle engine at the back with a little chimney, brass lamps at the front, seen from a three-quarter angle", status: "generated" },
  { id: "wagon", name: "Guild War Wagon", seats: 4, speed: 18, trait: "slow, armoured, carries the whole squad", subject: "a heavy four-wheeled wooden wagon armoured with brass plates and round shields along the sides, a blue canvas roof, a bench for four, a lantern on a pole, seen from a three-quarter angle", status: "generated" },
  { id: "snailcoach", name: "Snail Coach", seats: 3, speed: 14, trait: "climbs any slope, cannot be flipped", subject: "a giant friendly green snail with a little wooden cabin with windows built on its swirled shell and a saddle seat on its neck, seen from a three-quarter angle", status: "generated" },
  { id: "broomracer", name: "Broom Racer", seats: 1, speed: 32, trait: "fastest thing on the map, no protection; hovers low", subject: "a chunky flying broomstick motorbike with a yellow padded saddle, brass handlebars, a bundle of straw bristles at the back with a small glowing potion engine, seen from the side", status: "generated" },
  { id: "balloonbarge", name: "Balloon Barge", seats: 4, speed: 12, trait: "floats over walls; needs the engine to learn flight", subject: "a small wooden boat hanging under a round patched cream and red hot-air balloon with ropes and sandbags and a brass burner, seen from a three-quarter angle", status: "generated" },
];

export const BASES: Piece[] = [
  { id: "keep", name: "Guild keep", kind: "building", triangles: 30000, subject: "a small chunky stone castle keep with a round tower, a big wooden double door, cream banners and a walkway on top with battlements", status: "generated" },
  { id: "watchtower", name: "Watchtower", kind: "building", triangles: 20000, subject: "a tall wooden watchtower on four thick legs with a ladder, a roofed platform on top and a brass bell", status: "generated" },
  { id: "wall", name: "Palisade wall", kind: "building", triangles: 8000, subject: "one straight section of a thick wooden palisade wall made of sharpened logs bound with iron bands, with a narrow walkway behind", status: "generated" },
  { id: "gatehouse", name: "Gatehouse", kind: "building", triangles: 20000, subject: "a stone gatehouse with an open arched gateway, a raised wooden portcullis, and two short towers with pointed red roofs", status: "generated" },
  { id: "forge", name: "Ember forge", kind: "building", triangles: 20000, subject: "an open blacksmith forge under a red tiled roof with a big brick chimney, an anvil and glowing coals", status: "generated" },
  { id: "dock", name: "Tide dock", kind: "building", triangles: 20000, subject: "a wooden harbour dock house on stilts with a blue roof, coiled ropes, barrels and a small crane", status: "generated" },
  { id: "treehouse", name: "Bramble treehouse", kind: "building", triangles: 20000, subject: "a round wooden house built in the crown of a huge thick tree with a rope bridge stub, round windows and a leafy roof", status: "generated" },
  { id: "vault", name: "Gilt vault", kind: "building", triangles: 20000, subject: "a small round bank vault building of cream stone with a giant brass gear door and a golden dome roof", status: "generated" },
  { id: "bunker", name: "Barrel bunker", kind: "prop", triangles: 8000, subject: "a low curved barricade made of stacked barrels, sandbags and a wooden plank shield", status: "generated" },
  { id: "flag", name: "Guild flag", kind: "prop", triangles: 6000, subject: "a tall wooden flagpole on a round stone base with a large plain cream banner", status: "generated" },
  { id: "crate", name: "Loot crate", kind: "prop", triangles: 6000, subject: "a chunky wooden treasure crate with brass corners and a glowing yellow keyhole", status: "generated" },
  { id: "launchpad", name: "Spring pad", kind: "prop", triangles: 6000, subject: "a round brass spring platform with a big coiled spring underneath and a yellow arrow painted on top", status: "generated" },
  { id: "tree", name: "Storybook tree", kind: "nature", triangles: 6000, subject: "a round chunky tree with a thick short trunk and a big ball of bright green leaves", status: "generated" },
  { id: "rock", name: "Cover rock", kind: "nature", triangles: 6000, subject: "a chest-high chunky grey boulder with a flat top and a patch of moss", status: "generated" },
];

export const MAPS: MapPlan[] = [
  { id: "fourkeeps", name: "Four Keeps", size: 176, players: "4 teams of 3", idea: "One keep in each corner, a market in the middle where the best crates land. Hold the market flag to score.", bases: ["keep", "gatehouse", "wall", "watchtower"], landmarks: ["Ember keep", "Tide keep", "Bramble keep", "Gilt keep", "Crown Market"], status: "in game" },
  { id: "saltwhistle", name: "Saltwhistle Bay", size: 144, players: "2 teams of 4", idea: "A harbour town on a cliff. Attackers come up from the docks, defenders hold the lighthouse. Kart road around the bay.", bases: ["dock", "watchtower", "bunker"], landmarks: ["The Docks", "Lighthouse Hill", "Kettle Road"], status: "planned" },
  { id: "tanglewood", name: "Tanglewood", size: 144, players: "free for all, 8", idea: "Treehouses joined by rope bridges over a forest floor full of cover. Spring pads take you up. Short sight lines.", bases: ["treehouse", "launchpad", "rock"], landmarks: ["The Great Oak", "Mushroom Ring", "Old Thorn's Seat"], status: "planned" },
  { id: "cogworks", name: "The Cogworks", size: 96, players: "2 teams of 3", idea: "A tight arena inside the Gilt mint: moving platforms and one vault in the centre that opens every two minutes.", bases: ["vault", "bunker", "crate"], landmarks: ["The Mint Floor", "The Big Gear"], status: "planned" },
];

export const MODES = [
  { id: "skirmish", name: "Skirmish", rule: "Team deathmatch, first to 30.", engine: "exists (deathmatch)" },
  { id: "crown", name: "Crown the Flag", rule: "Hold the centre flag; a point every two seconds held.", engine: "needs a capture point" },
  { id: "heist", name: "Vault Heist", rule: "Carry coins from the enemy vault back to yours.", engine: "needs a carried objective" },
  { id: "lastguild", name: "Last Guild Standing", rule: "One life each, the storm of ink closes in.", engine: "needs a shrinking zone" },
] as const;

/** How it should feel in the hand. Each line is a target to build and then measure, not something that exists yet. */
export const FEEL = [
  "Third person over the shoulder by default, aim pulls the camera in; first person as an option.",
  "Movement: sprint, slide into crouch, mantle over chest-high cover, one hero move each (see HEROES.move).",
  "Every weapon has its own recoil pattern, a reload you can read from across the yard, and a trail in its guild colour.",
  "Hits answer back: a number, a flash on the target, a short pause in the gun's animation, a sound per material.",
  "Shield first, health second. Shields come back out of fight; health only from kettles, crates and supports.",
  "Vehicles are loud, fast and fragile: a reason to move, never the safest place to be.",
  "No blood. Defeated heroes pop into a puff of their guild colour and drop their crate.",
] as const;

export const allAssets = () => [
  ...HEROES.map((h) => ({ id: "hero-" + h.id, kind: "character" as const, triangles: 30000, texture: 1024, subject: h.subject, status: h.status, file: "heroes/" + h.id })),
  ...WEAPONS.map((w) => ({ id: "weapon-" + w.id, kind: "prop" as const, triangles: 6000, texture: 512, subject: w.subject, status: w.status, file: "weapons/" + w.id })),
  ...VEHICLES.map((v) => ({ id: "vehicle-" + v.id, kind: "prop" as const, triangles: 20000, texture: 1024, subject: v.subject, status: v.status, file: "vehicles/" + v.id })),
  ...BASES.map((b) => ({ id: "piece-" + b.id, kind: b.kind, triangles: b.triangles, texture: b.triangles > 8000 ? 1024 : 512, subject: b.subject, status: b.status, file: "world/" + b.id })),
];
