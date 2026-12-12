/**
 * Shattermoon 64: the world as data. Six regions are described; one is built.
 * "built" means it can be played today. "planned" means it exists only as this description.
 */
export type RegionStatus = "built" | "planned";
export interface Region { id: string; name: string; status: RegionStatus; mood: string; landmark: string; mechanic: string; places: string[]; creatures: string[]; boss: string | null; unlock: string; music: string }
export const REGIONS: Region[] = [
  { id: "lunavale", name: "Lunavale", status: "built", mood: "Bright, warm, colourful, inviting. Where the core of the game is learned.", landmark: "The fountain square under hat-shaped roofs",
    mechanic: "None: walking, jumping, fighting, talking and trading.", places: ["Lunavale square", "The Moon Shrine", "The Old Crescent", "Windwatch Light", "Goblin Hollow", "The Bell Cellar", "Clockroot Gate"], creatures: ["Moon slime", "Moon bat", "Clockwork beetle", "Forest goblin", "Rock golem"], boss: "Old Gnash, Keeper of the Bell", unlock: "The start of the game.", music: "A light waltz for a town that takes nothing seriously." },
  { id: "emberroot", name: "Emberroot Hollow", status: "built", mood: "Forges, lava rivers and stubborn smiths under a red sky.", landmark: "Tyrant's Caldera, a crater of glowing rock",
    mechanic: "A portal world: reached through the orange portal at the Moon Shrine once the Moonbell rings.", places: ["Forge Camp", "The Cinder Steps", "Glow Vents", "Tyrant's Caldera"], creatures: ["Magma newt", "Cinder golem", "Ash bat"], boss: "The Cinder Tyrant", unlock: "Take the Moonbell back from Old Gnash.", music: "Anvils keeping time." },
  { id: "glimmerdeep", name: "Glimmerdeep Reef", status: "built", mood: "Coral isles in a warm turquoise sea, a harbour of shell-roofed stalls.", landmark: "The Drowned Throne",
    mechanic: "A portal world: reached through the teal portal once the Cinder Tyrant falls.", places: ["Shellwick Harbour", "Glimmer Light", "Pearl Grotto", "The Drowned Throne"], creatures: ["Coral crab", "Tide slime", "Shell beetle"], boss: "The Coral King", unlock: "Beat the Cinder Tyrant.", music: "A slow tide with a steel drum." },
  { id: "clockroot", name: "Clockroot Forest", status: "planned", mood: "An ancient forest where trees and time are tied together.", landmark: "A tree with a clock face grown into its trunk",
    mechanic: "Marked areas move between past and present when a root clock is struck.", places: ["Tree villages", "Living wooden bridges", "Underground ruins", "The Clockroot Dungeon"], creatures: ["Walking mushroom", "Forest sprite", "Clockwork beetle", "Haunted lantern"], boss: "The Clockroot Guardian", unlock: "Clockroot Gate opens once the Moonbell rings again.", music: "Woodwinds over a ticking that is never quite in time." },
  { id: "glassfall", name: "Glassfall Peaks", status: "planned", mood: "A mountain kingdom hung above enormous waterfalls.", landmark: "A waterfall that falls upward for its last hundred metres",
    mechanic: "Gravity boots walk marked walls and overhangs.", places: ["Crystal caves", "Broken stone bridges", "Mountain temples", "Abandoned mines"], creatures: ["Crystal slime", "Crystal golem", "Lunar wolf"], boss: "The Moon Devourer", unlock: "Gravity boots, upgraded in Clockroot.", music: "Cold bells and long held strings." },
  { id: "citadel", name: "The Inverted Citadel", status: "planned", mood: "An upside-down kingdom that insists everyone else is the wrong way up.", landmark: "A castle hanging from the underside of its island",
    mechanic: "Marked rooms flip which way is down.", places: ["Reversed towers", "Upside-down streets", "Ancient libraries", "Suspended prisons"], creatures: ["Clockwork guardian", "Floating eye"], boss: "King Upside-Down", unlock: "Moon Grapple, found in Glassfall.", music: "A court march played backwards." },
  { id: "wastes", name: "Hollow Moon Wastes", status: "planned", mood: "The remains of the first moon. Mysterious and lonely, still a cartoon.", landmark: "A crater with an observatory tipped on its side",
    mechanic: "Low gravity: long jumps, slow falls.", places: ["Lunar deserts", "Fallen moon temples", "Hidden laboratories"], creatures: ["Lost moon spirit", "Rock golem", "Magical crow"], boss: "The Forgotten Astronomer", unlock: "Time Echo, earned in the Citadel.", music: "One slow piano, far away." },
  { id: "dreamtide", name: "Dreamtide Archipelago", status: "planned", mood: "Islands that exist inside dreams and do not hold still.", landmark: "An island shaped like a teapot pouring a waterfall",
    mechanic: "Dream Sight shows paths and objects that are otherwise not there.", places: ["Floating libraries", "Living doors", "Dream merchants", "Miniature worlds"], creatures: ["Floating eye", "Small dragon", "Lost moon spirit"], boss: "The Unmaker", unlock: "Dream Sight, the last ability.", music: "A lullaby that changes key when you look away." },
];
/** Abilities, in the order the world hands them out. Only those marked built can be used today. */
export const ABILITIES = [
  { id: "slash", name: "Crescent Slash", status: "built", purpose: "The basic strike with the Moonshard.", unlock: "From the start." },
  { id: "wheel", name: "Moon Wheel", status: "built", purpose: "A whirl of the Moonshard that hits everything around the Wanderer.", unlock: "From the start." },
  { id: "crescent", name: "Crescent Wave", status: "built", purpose: "A wave of moonlight along the ground that throws back what it meets.", unlock: "From the start." },
  { id: "skyfall", name: "Skyfall", status: "built", purpose: "A leap onto a foe that ends in a slam.", unlock: "Level 2." },
  { id: "mend", name: "Moonlight Mend", status: "built", purpose: "Heals the Wanderer.", unlock: "Level 2." },
  { id: "shield", name: "Crystal Shield", status: "built", purpose: "A brief barrier.", unlock: "Level 3." },
  { id: "boots", name: "Gravity Boots", status: "built", purpose: "For eight seconds the ground lets go: jumps go about four times as high and falls drift down without harm. With the gravity wells under the sky islands it is how the Wanderer reaches what floats. Walking on walls is still planned.", unlock: "From the start." },
  { id: "grapple", name: "Moon Grapple", status: "planned", purpose: "Reach marked distant platforms.", unlock: "Glassfall Peaks." },
  { id: "echo", name: "Time Echo", status: "planned", purpose: "Work time-bound mechanisms.", unlock: "The Inverted Citadel." },
  { id: "sight", name: "Dream Sight", status: "planned", purpose: "Reveal dream objects.", unlock: "Hollow Moon Wastes." },
] as const;
