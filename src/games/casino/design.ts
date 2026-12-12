/**
 * Fortune Falls: the design, as data. A casino brawler with player against player: a greedy little tycoon with a gold cane fights rival
 * high rollers across a toy-bright casino resort, and bets his winnings at slots, dice, roulette and coin flips. Every bet is in game
 * coins only: nothing can be bought with or cashed out for real money.
 * Every model is made by the Promis 3D engine from its `subject`, in the "casino" style. The world and its people are original: no figure,
 * logo or board game character is taken from anywhere.
 */
export type Status = "planned" | "generated" | "in game";
export interface Piece { id: string; kind: "character" | "creature" | "building" | "nature" | "prop"; triangles: number; subject: string; file: string; status: Status }

const A = (id: string, kind: Piece["kind"], file: string, triangles: number, subject: string): Piece => ({ id, kind, file, triangles, subject, status: "generated" });
const FIG = "standing in a relaxed A-pose with the arms held away from the body, empty hands";

export const PIECES: Piece[] = [
  A("hero-baron", "character", "chars/baron", 20000, `a short round cheerful casino tycoon with a big friendly grin and one gold tooth, slicked black hair and thick black eyebrows, a crimson velvet suit with gold pinstripes, a gold waistcoat with a chain pocket watch, a green dealer's visor, chunky gold rings, shiny black shoes, ${FIG}`),
  A("rival-dealer", "character", "chars/dealer", 9000, `a tall skinny sly card dealer with a long pointed chin, clean shaven with slick silver hair and narrow eyes, a burgundy waistcoat with a bow tie over a white shirt, charcoal trousers, playing cards fanned in his shirt pocket, ${FIG}`),
  A("rival-bouncer", "character", "chars/bouncer", 9000, `a huge friendly-looking bouncer with a square jaw and tiny sunglasses, a tight purple suit, a necklace of giant poker chips, big fists, ${FIG}`),
  A("rival-diva", "character", "chars/diva", 9000, `a glamorous high-roller woman in a short sequined gold dress, big red curly hair, a feather boa and a jewelled tiara, sparkling bracelets, ${FIG}`),
  A("rival-shark", "creature", "chars/shark", 9000, `a stocky blue shark-headed loan collector standing on two legs, in a grey pinstripe suit and a fedora hat, holding nothing, grinning with big blunt cartoon teeth, ${FIG}`),
  A("rival-slotbot", "creature", "chars/slotbot", 9000, `a short chubby walking slot-machine robot with stubby legs and arms, a red body, three cherry and seven symbols on its belly screen and a lever for one arm, ${FIG}`),
  A("rival-diceimp", "creature", "chars/diceimp", 9000, `a small mischievous imp whose head is a big white die with black dots, purple body, little horns on top of the die, pointy shoes, ${FIG}`),
  A("weapon-goldcane", "prop", "weapons/goldcane", 2500, "a short polished gold walking cane with a big round ruby knob on top, seen from the side"),
  A("piece-casino", "building", "world/casino", 7000, "a grand casino palace with a big gold dome, red and white striped awnings, a wide stair to big gold doors, giant playing cards and dice on the roof, neon signs"),
  A("piece-slots", "prop", "world/slots", 4000, "a giant chunky slot machine twice the height of a person, red and gold, three reels showing cherries, bells and lucky sevens, a big lever on the side, lights round the top"),
  A("piece-dice", "prop", "world/dicetable", 4000, "a craps dice table with green felt and a curved wooden rail, two oversized red dice and stacks of chips on it"),
  A("piece-roulette", "prop", "world/roulette", 4000, "a roulette table with a big spinning wheel in red, black and gold, green felt with numbers, chip stacks"),
  A("piece-cards", "prop", "world/cardtable", 4000, "a half-moon card table with green felt, a deck of oversized cards and chip stacks, a small brass lamp"),
  A("piece-vault", "building", "world/vault", 7000, "a squat bank vault building with a giant round steel vault door on the front, gold trim, bags of coins with dollar-free coin symbols stacked outside"),
  A("piece-sign", "building", "world/sign", 5000, "a tall neon lucky-seven sign on a gold pole with a starburst behind it, pink and cyan neon tubes"),
  A("piece-cardtower", "building", "world/cardtower", 7000, "a tower built from giant playing cards leaning on each other in tiers, red and white, a flag on top"),
  A("piece-wheel", "building", "world/prizewheel", 5000, "a big upright prize wheel on a stand with coloured wedges and gold pegs, a pointer at the top"),
  A("piece-chips", "prop", "world/chips", 2500, "a cluster of tall stacks of glossy poker chips in red, blue, green and gold"),
  A("piece-coins", "prop", "world/coins", 2500, "a heap of shiny gold coins with a few gems on top"),
  A("piece-palm", "nature", "world/palm", 3500, "a stylised palm tree with a gold trunk ringed like stacked coins and emerald green leaves"),
  A("piece-bigdice", "prop", "world/bigdice", 2000, "two giant white dice with red dots leaning on each other, rounded edges"),
  A("piece-rope", "prop", "world/rope", 2000, "a red velvet rope between two short gold posts"),
  A("piece-chest", "prop", "world/chest", 2500, "a chunky treasure chest overflowing with gold coins and chips, gold bands"),
  A("vehicle-kart", "prop", "vehicles/kart", 9000, "a small gold go-kart shaped like a stretched limousine with red velvet seats, chunky wheels and a lucky seven on the bonnet, seen from the side"),
];
export const allAssets = () => PIECES.map((p) => ({ id: p.id, kind: p.kind === "creature" ? ("character" as const) : p.kind, triangles: p.triangles, texture: 1024, subject: p.subject, status: p.status, file: p.file }));
