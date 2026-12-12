import crypto from "node:crypto";

/**
 * Creative draw. Before the Creative Director sees a request, the server draws a set of binding constraints at random.
 * Two people sending the same prompt get different draws, so they get different sites. The draw decides form;
 * the project still decides meaning. It is stored in Project DNA so later edits stay inside the same world.
 */
/**
 * How far the design is allowed to go. The person's own words decide it:
 *  - clean: they asked for clean, minimal, simple, professional. Refined and calm, never strange.
 *  - bold (default): distinctive and memorable, but a visitor understands the page at a glance.
 *  - wild: they asked for experimental, weird, crazy. Anything goes.
 */
export type Intensity = "product" | "modern" | "clean" | "bold" | "wild"; // modern is the house standard. bold is only kept so older projects still read correctly.
export interface CreativeSeed { movement: string; layout: string; technique: string; color: string; display: string[]; body: string[]; wildcards: string[]; intensity?: Intensity; world?: import("./game-draw").WorldDraw }
const WILD_WORDS = /\b(wild|crazy|insane|weird|strange|experimental|avant[- ]?garde|psychedelic|chaotic|chaos|unhinged|trippy|glitch\w*|brutalis\w*|maximalis\w*|surreal|out of the box|outside the box|never seen|skitz\w*|galen|galet|knäpp\w*|sjuk\w*|flippad\w*|experimentell\w*)\b/i;
const CLEAN_WORDS = /\b(clean|minimal\w*|simple|simplistic|sleek|elegant|refined|professional|corporate|serious|trustworthy|premium|classy|polished|crisp|tidy|understated|stilren\w*|ren|rent|enkel\w*|proffs\w*|professionell\w*|seriös\w*)\b/i;
/** Read the intensity from the request. Asking for clean wins over everything else in the sentence. */
/** How far the design may go, from the person's own words. Without a word about it, a project gets the house standard: clean, modern, high tech. */
const TECH_WORDS = /\b(modern|high[- ]?tech|hi[- ]?tech|futuristic|future|tech|cinematic|animat\w*|3d|webgl|cyber\w*|sci[- ]?fi|next[- ]?gen\w*|cutting[- ]edge|state of the art)\b/i;
/** Asking for modern, high tech or animated is asking for the house standard, also when the same sentence says clean or insane. */
/** Things people use rather than look at: protocols, apps, dashboards, agents, privacy tools. They get the product level. */
const PRODUCT_WORDS = /\b(protocol|liquidity|defi|stak(e|ing)|vaults?|yield|lend(ing)?|borrow\w*|dex|swaps?|exchange|trading|terminal|dashboard|analytics|screener|portfolio tracker|launchpad|fair[- ]?launch|airdrop|vesting|token lock\w*|locker|bridge|payments?|wallet|privacy|confidential|encrypt\w*|shield\w*|stealth|zk|zero[- ]knowledge|ai agents?|agents?|onchain|on[- ]chain|crypto|web3|tokeni[sz]ed|infrastructure|platform|app|super[- ]?app|saas|oracle|treasury|dao|governance|rwa|stocks|perps?|perpetuals?|custody|settlement|rfq|otc|market[- ]?maker|operating system)\b/i;
/** A request that is about play or character keeps the show level, even when it also names a product. */
const PLAY_WORDS = /\b(meme\w*|games?|rpg|mmo|platformer|shooter|roguelike|voxel|nintendo|n64|arcade|retro|pixel\w*|8[- ]?bit|16[- ]?bit|toy|cartoon\w*|mascot|frog|doge?|cat|pepe|playful|fun|festival|poster|comic|anime)\b/i;
export function intensityOf(prompt: string): Intensity { if (PRODUCT_WORDS.test(prompt) && !PLAY_WORDS.test(prompt) && !WILD_WORDS.test(prompt)) return "product"; return TECH_WORDS.test(prompt) ? "modern" : CLEAN_WORDS.test(prompt) ? "clean" : WILD_WORDS.test(prompt) ? "wild" : "modern"; }

// ---- product: the standard for anything people use. The interface itself is the hero: real components, real token marks, one accent, exact structure. ----
// What the hero scene is. Each one is built from the product's own interface, set in space, so no two products open the same way.
const PRODUCT_SCENES = [
  "an isometric board: the product's modules stand as real interface cards on a tilted slab in true perspective, value chips float above them on thin posts, soft contact shadows, the whole board leans toward the pointer",
  "a living system map: one central product card with satellite cards around it, joined by curved connectors that draw themselves and carry small lights from card to card; every card shows a real control or a real value",
  "a pinned scroll story: one hero card (the account, the agent, the vault) stands alone on a stage; as the visitor scrolls, chapters change the scene around it (cards attach, connectors draw, a ring closes, values resolve) while the headline beside it changes with each chapter and step dots mark progress",
  "an exploded stack: the layers of the product as glass panels floating one above the other in 3D, each a real slice of interface; scrolling separates them and labels each layer, the pointer tilts the stack",
  "a core with satellites: one real three.js object at the centre (a lens, a prism, an engine, a vault mechanism, a reactor, chosen for this product) with interface cards held in orbit around it, each pinned to a point in the 3D space",
  "the product at work: the real app screen floats in perspective, larger than the viewport so it is cropped by it, and plays a short loop of itself being used (a value typed, a route found, a state confirmed), then rests",
  "a hand of cards: positions, pools or assets as physical cards with their token marks, fanned out in 3D; they lift toward the pointer, flip to show detail, and deal themselves in on load",
  "a line through stations: something travels left to right through the product's stages (request, check, simulate, sign, settle, or this product's own), each stage a card that lights and reports as it passes",
  "a network in space: a three.js field of connected points with a few of them opened into interface cards that show what that node is doing; lines pulse when value moves",
  "a control surface: sliders, toggles, limits and a live readout laid out as one large instrument in perspective; the visitor can move the controls and the readout answers at once",
  "a ledger that redacts itself: rows of real looking entries stream past in perspective and, as they cross a line, their sensitive fields blur, scramble and lock, leaving only what the owner chose to show",
  "a vault in section: a real three.js object cut open to show what is kept inside, with interface cards calling out each protected part",
];
const PRODUCT_LAYOUTS = [
  "split hero: headline, one line of context and two actions on the left, the interface scene filling the right and running past the edge; then one section per capability, each with its own real component",
  "centred hero: a tight headline and actions, then the interface scene wide underneath it, wider than the text column; then sections that alternate text and component from side to side",
  "story hero: the first screens are the pinned scroll story, then a calm product section and a clear end",
  "hero then bento: after the hero, one bento grid of differently sized tiles, each tile a small working piece of the product with its own motion, then deeper sections",
  "hero then terminal: after the hero, the real data table or main tool at full width, usable right on the home page, then the explanation",
];
const PRODUCT_COLORS = [
  "light: warm paper white (#F6F7F5) with white cards, near black ink and ONE mint green accent", "light: a soft blue grey sky gradient behind white cards, deep navy ink and ONE aqua to green accent", "dark: near black (#070808) with graphite cards, hairline borders and ONE aqua accent",
  "light: bone white with white cards, ink and ONE electric violet accent", "dark: deep navy with slightly lighter navy cards and ONE amber accent", "light: pale lilac grey with white cards, indigo ink and ONE coral accent",
  "dark: graphite with charcoal cards and ONE lime accent", "dark: true black with hairline bordered cards and ONE ice blue accent", "light: pale sage with white cards, forest ink and ONE orange accent",
  "dark: midnight plum with aubergine cards and ONE rose accent", "light: clean white with very light grey panels, ink and ONE cobalt accent", "dark: charcoal with warm dark cards and ONE copper accent",
  "light: pale ice blue with white cards, slate ink and ONE magenta accent", "dark: deep forest green black with dark green cards and ONE cream to gold accent",
];
const PRODUCT_DISPLAY = ["Inter Tight", "Geist", "Manrope", "Sora", "Outfit", "Plus Jakarta Sans", "Hanken Grotesk", "Instrument Sans", "Onest", "Figtree", "Schibsted Grotesk", "Albert Sans", "Urbanist", "Space Grotesk", "DM Sans", "Bricolage Grotesque", "Red Hat Display"];
const PRODUCT_MOTION = [
  "connectors draw themselves on entry and carry a small light along the path every few seconds", "data arrives through skeleton shimmer placeholders that have the exact shape of what replaces them", "numbers roll to their value in tabular figures",
  "cards lift a few pixels with a deeper shadow under the pointer and settle with a soft spring", "the hero scene leans toward the pointer with real perspective and eases back", "charts draw from left to right once, when they enter view",
  "headlines reveal line by line from under a mask", "token marks pop in one after another with a short stagger", "the primary button is magnetic and its arrow slides on hover",
  "a pinned section advances through numbered steps as the visitor scrolls, with step dots at the side", "the active state travels: a soft highlight moves from card to card to show the flow", "a light and dark switch in the navigation, remembered, with both themes fully designed",
  "floating chips bob slowly at different rhythms so the scene is never still and never busy", "sensitive values are masked as dots and resolve character by character when revealed",
];

// ---- modern: the house standard. Clean and high tech, with motion as the showpiece. The references vary the result without turning it into a theme. ----
const MODERN_MOVEMENTS = [
  "the launch site of a new game console from the most loved game company in the world: bright, toy like, full of character, everything bounces and answers the pointer, a hero object you want to pick up",
  "a poster that came alive: giant condensed type edge to edge on one saturated colour field, a 3D object turning behind the letters, a second colour that hits like a punch",
  "the reveal site of a blockbuster game: a real time 3D scene as the whole first screen, the camera moving with the scroll, a title that lands with weight",
  "an arcade cabinet turned into a site: chunky shapes, score counters that roll, buttons that press down, light that chases around the edges",
  "a character driven brand: one mascot in real 3D with eyes that follow the pointer, that reacts to every click and shows up again in every section",
  "a Formula 1 team's season launch: speed, carbon and one screaming colour, live telemetry, aggressive italic type, things that streak past",
  "a collectible toy drop: glossy objects on a turntable under studio light, satisfying snaps and pops, bold flat colour behind them",
  "a frontier AI lab launch, made exciting: a living particle intelligence that fills the screen and reshapes itself into each section's idea",
  "a music festival line up site: saturated colour, oversized type in motion, rhythm in every reveal, the page changes colour as the story turns",
  "a top tier crypto protocol at its most confident: glowing data flowing through a real 3D structure the visitor can turn, huge numbers, total clarity",
  "a sci-fi film title sequence turned into a site: deep space colour, light streaks, monumental type revealed line by line, a 3D object at the centre of everything",
  "a sports brand campaign: a hero object frozen mid motion in 3D, hard diagonal cuts, giant numerals, energy in every transition",
  "the site of a world class 3D studio: a stage of glossy physical objects that collide and flee the pointer, a thick ribbon of colour that weaves through the whole page behind and in front of the type, panels that bend as they scroll past, small pill buttons and tiny capital labels around very large thin type",
  "a scroll journey: after the opening, the page becomes a flight; the camera travels through a tunnel of real geometry with one figure or object leading the way, single words grow until the camera passes through a letter, and each chapter has its own colour world and light",
  "a hand drawn world you travel through: fine ink line art with flat fills in two colours, the camera gliding across a landscape as the page scrolls, one bright marker the visitor follows from place to place",
  "one colour of light in the dark: a night landscape in a single glowing hue on near black, a luminous monolith standing in still water with its reflection, streams of light running over the terrain, a city of small lit nodes joined by lines; the page is a sequence of full screen chapters with a chapter rail at the side",
  "an instrument panel around a world: a hairline frame inset from the viewport edges, a chapter rail on the left, a status bar along the bottom (a scroll hint, a progress line, small readouts), buttons with one cut corner, tiny wide spaced capitals; inside the frame a cinematic 3D scene",
  "a storybook in real 3D: toon shaded objects with ink outlines and flat pastel fills, a small character who travels from act to act, each act its own colour world, chunky act titles that burn away, and moments where the visitor presses and holds to make the next thing happen",
  "a living map: the product's world as a glowing network seen from above that the visitor drags and zooms, with a compass, a scale bar, a list of places at the side and cards that open from points on the map",
  "deep space with glass in it: a near black void, an emblem of iridescent glass and chrome turning at the centre, dense clouds of coloured particles drifting around it, frosted glass panels floating at angles in the 3D space with the content on them, small monospace interface text, titles that flicker with a split of red and cyan as they arrive",
  "soft architecture: a calm pastel room in real 3D (arches, stairs, still water, a pearl sphere) in matte plaster tones and gentle daylight, with the headline set large in the middle of it, one line in an italic serif and one in a clean grotesk",
  "a gallery on a milky stage: large image like panels in a two column grid that bulge and curve while the page moves and settle flat when it rests, filter pills with small counts above them, a title and a thin rule under each, round buttons pinned in the corners",
  "a playful finale site: calm and precise at the top, then it loosens; by the end, flat sticker shapes with white outlines float and bump around a hero figure in real 3D and the last headline sits in the middle of the party",
];
const modernLayouts = () => [ // every one of these opens on a full screen show; none of them puts the visual in a box beside the text
  "cinematic scroll: a full screen hero where the signature visual is the whole background, then sections the visual travels through and reacts to", "poster then product: a full screen poster of giant type over the live visual, then the working product directly under it, big and clear",
  "sticky stage: after the full screen hero, the visual stays pinned as a stage while short chapters slide over it and change its state", "chapters: full screen scenes, each with one statement and one state of the visual, snapping softly from one to the next, then a clean product section",
  "bento after the show: a full screen hero, then a tidy grid of differently sized tiles, each holding one live thing and each with its own small motion", "data on stage: a full screen hero whose visual is driven by the live data itself, with the numbers set huge right on top of it",
];
const MODERN_TECHNIQUES = ["three-scene", "three-scene", "three-scene", "webgl-shader", "canvas-particles"]; // real time GPU work only: SVG and CSS shapes read as cheap next to it
const MODERN_COLORS = [
  "royal blue field, crisp white type, one sunshine yellow that hits hard", "signal red and white with ink black, like a game console box", "acid lime on graphite black with white type", "sunshine yellow field with ink black type and hot pink",
  "electric coral on deep teal", "ultraviolet with neon cyan, like light through glass", "emerald green field with cream type and one orange", "hot magenta on midnight navy with white",
  "sky blue and white with one tomato red, bright as a toy", "sunset: orange into violet, glowing on near black", "mint and deep navy with one coral", "liquid chrome on true black with one electric blue",
  "black with an iridescent gradient that lives only in the 3D object", "tangerine field with deep purple type and white", "grass green and sunshine yellow on white, with black outlines", "cobalt and hot orange on off black",
  "one hue only: electric blue light on midnight navy, with white type", "one hue only: amber light on near black, with cream type", "one hue only: mint light on deep green black",
  "void black with iridescent glass: the colour lives only in oil slick reflections and in particle clouds of violet, teal and lime", "plaster pastels in daylight: blush pink, lilac shadow and warm white, with ink black type", "milky white stage with soft grey shadows, where every colour comes from the content panels, and ink black type",
  "flat pastels with ink lines: dusty mauve, apricot and pale mint, one cherry red dot", "flat pastels with ink lines: sage, butter and lilac, one cobalt accent",
];
const MODERN_DISPLAY = ["Big Shoulders Display", "Anton", "Archivo Black", "Unbounded", "Bricolage Grotesque", "Dela Gothic One", "Syne", "Bebas Neue", "Rubik Mono One", "Lilita One", "Titan One", "Chakra Petch", "Space Grotesk", "Familjen Grotesk", "Zen Dots", "Bowlby One", "Sora", "Red Rose"];
const MODERN_WILDCARDS = [
  "the hero headline is enormous, set in the display face, and reveals line by line from under a mask", "a short preloader shows the brand mark forming, then opens into the hero", "the signature visual responds to both scroll and pointer, and changes state between sections",
  "one section is pinned while its content plays like a short film as you scroll", "buttons are magnetic: they lean toward the pointer and settle with a soft spring", "a band of oversized moving type runs between two sections",
  "numbers count up in tabular figures and are treated as heroes", "the cursor carries a soft light or a small custom shape that grows over anything clickable", "images and cards tilt in 3D toward the pointer with real light",
  "scrolling changes the colour of the whole page once, at the moment the story turns", "section titles split into letters that arrive with a stagger", "the brand mark is animated and lives in the navigation",
  "the preloader is a large counter that rolls from 0 to 100 and then wipes away", "a thick ribbon line draws itself down the page with the scroll, passing behind some blocks and in front of others", "wide panels curve like a sheet in the wind while they scroll and flatten when they stop",
  "the stage has small plus shaped registration marks at its corners and a tiny capital label under it", "list items show small capital tags above the title, and an arrow slides in before the title on hover", "the page ends with a quiet line that says to keep scrolling, and a progress bar fills as the next page approaches",
  "headlines decode: the letters start scrambled and spaced out and settle into the words within half a second", "a chapter rail at the side lists the chapters in tiny capitals and marks the current one with a small square", "one moment asks the visitor to press and hold: a ring fills around the pointer and the scene transforms when it closes",
  "a short card row teaches the controls (scroll, drag, click), numbered 001, 002, 003, before an interactive part begins", "the preloader is one outlined numeral counting up around a single bright dot that becomes the brand's marker for the rest of the page", "a thin progress line with named chapters sits at the bottom of the screen",
  "the main headline pairs two faces: one line in an italic high contrast serif (Instrument Serif or Playfair Display), one in the grotesk", "moving between pages plays a full screen wipe: a sheet of the page colour covers the screen, the page changes under it, and it lifts", "titles arrive with a brief red and cyan split that snaps together",
  "content panels are frosted glass: a blurred, slightly tinted sheet with a bright hairline edge, floating at a slight angle", "a small prompt in the corner asks what the visitor is looking for and lists the answers as arrows in monospace", "round icon buttons are pinned in the corners of the screen and stay there on every page",
];

// ---- clean: many different kinds of restraint, so clean sites still do not look alike ----
const CLEAN_MOVEMENTS = [
  "Swiss editorial design: strict grid, generous white space, one typeface doing everything", "Japanese minimal packaging: quiet surfaces, small precise type, one confident mark", "Scandinavian product design: warm neutrals, soft geometry, honest materials",
  "contemporary architecture monograph: large calm images, thin rules, small captions", "private bank annual report: deep single colour, fine serif numerals, absolute order", "modern art gallery identity: white space as the main element, tiny labels, one strong title",
  "precision instrument maker: technical calm, fine lines, exact alignment", "high end audio brand: matte black, subtle gradients of light, restrained detail", "luxury watchmaker catalogue: slow, exact, one object lit beautifully",
  "premium developer tool: dark neutral canvas, sharp type, one precise accent", "Dieter Rams era product manual: less but better, every element earns its place", "contemporary fintech at its best: calm confidence, clear numbers, soft depth",
  "boutique hotel identity: elegant serif, muted palette, unhurried pacing", "aerospace engineering brochure: clean diagrams, cool tones, quiet authority", "scientific institute: clear hierarchy, measured colour, data shown plainly",
];
const CLEAN_LAYOUTS_TEXT = [
  "classic landing flow: a clear top navigation, a hero with headline and one visual, then calm full width sections with plenty of air", "editorial two column: a strong left aligned headline column and a supporting content column, aligned to one grid",
  "centred column: a narrow, perfectly centred reading width with large margins and occasional full bleed bands", "bento grid: a tidy grid of differently sized tiles with consistent gaps and radii, each holding one thing",
  "split hero: text on one side, the signature visual on the other, followed by simple stacked sections", "data first: the live data sits high on the page in a beautifully set table or cards, framed by short statements",
];
const CLEAN_LAYOUTS = CLEAN_LAYOUTS_TEXT;
const CLEAN_TECHNIQUES = ["webgl-shader", "canvas-particles", "three-scene", "webgl-shader", "three-scene"];
const CLEAN_COLORS = [
  "near black with warm off white and one precise accent", "pure white with graphite text and one saturated accent used sparingly", "deep navy with soft white and a single pale highlight", "warm paper white with ink black and one muted earth tone",
  "charcoal with cool grey steps and one electric accent", "monochrome: one hue in five careful steps, nothing else", "soft off white with forest green and fine dark rules", "midnight with silver greys and one small glowing colour",
  "bone and stone neutrals with a single deep colour for emphasis", "black and white only, hierarchy through scale and weight",
];
const CLEAN_DISPLAY = ["Inter Tight", "Manrope", "Sora", "Outfit", "Plus Jakarta Sans", "Space Grotesk", "DM Sans", "Hanken Grotesk", "Instrument Sans", "Onest", "Figtree", "Geist", "Schibsted Grotesk", "Bricolage Grotesque", "Fraunces", "Instrument Serif", "Newsreader", "Cormorant Garamond", "Playfair Display", "DM Serif Display", "Libre Caslon Display"];
const CLEAN_WILDCARDS = [
  "one accent colour, used on at most three things per screen", "numbers are set in tabular figures and treated as the most beautiful thing on the page", "a single hairline rule system divides everything, nothing is boxed",
  "corners share one radius everywhere", "the headline is short: seven words or fewer", "every section opens with a small quiet label above its title", "motion is slow and continuous, nothing ever snaps or bounces",
  "depth comes from soft light and shadow, never from borders", "white space is doubled wherever it feels almost enough", "icons are drawn as thin single weight lines in one style", "the hero has exactly one call to action",
];
// ---- bold: the full pools minus what makes a page hard to use ----
const HARD_LAYOUTS = /horizontal scroll|broken grid|map:|terminal:|single viewport dashboard|diagonal|vertical type|sticky ledger|index first/;
const HARD_WILDCARDS = /overlaps images and other text|upside down|navigation lives at the bottom|less than half the width|body text is unusually large|cursor leaves a trace|headlines are set vertically/;


const MOVEMENTS = [
  "1970s Japanese railway and metro signage", "Swiss International Style pushed to the point of parody", "risograph zine, misregistered two colour print", "NASA mission operations manual, 1969",
  "medieval illuminated manuscript rebuilt with modern type", "Memphis Group furniture catalogue", "Soviet constructivist poster", "Dutch structuralist grid, Wim Crouwel", "Y2K chrome and gel buttons, taken seriously",
  "brutalist concrete architecture monograph", "botanical field guide with engraved plates", "arcade cabinet attract mode", "haute couture lookbook", "weather service bulletin and synoptic charts",
  "blueprint and technical drawing sheet", "underground rave flyer, photocopied", "Bauhaus stage design", "art nouveau poster, Mucha lines", "stock exchange ticker board, 1980s", "cartographic atlas with contour maps",
  "pharmaceutical packaging and leaflet", "newspaper front page on the day of a big event", "tarot deck", "vinyl record sleeve, ECM Records", "children's picture book, cut paper", "luxury watchmaker catalogue",
  "pirate radio and CRT teletext", "Olympic Games pictogram system, Munich 1972", "surrealist collage, Hannah Hoch", "scientific journal figure plates", "airport wayfinding", "comic book splash page",
  "seed packet and almanac", "op art, Bridget Riley", "ukiyo-e woodblock print", "wall of protest posters, wheat pasted", "airline safety card", "museum exhibition catalogue, white cube",
  "terminal user interface, ncurses", "deep sea expedition logbook", "glitch art and datamosh", "Art Deco skyscraper lobby", "skate magazine, mid 1990s", "chess tournament bulletin", "perfume advertisement, 1980s excess",
];
const LAYOUTS = [
  "one continuous poster: a single tall composition, no boxed sections", "horizontal scroll: the page moves sideways like a film strip", "broken grid: blocks rotated, overlapping and deliberately off axis",
  "newspaper columns with rules, jumps and pull quotes", "split screen: two halves telling two parts of the story, scrolling at different speeds", "index first: the whole site is a giant numbered table of contents that unfolds",
  "full screen chapters that snap, one statement each", "marginalia: a narrow main column with dense notes, figures and labels in wide margins", "map: content is placed as locations on a navigable plane",
  "terminal: everything is rows, prompts and status lines", "stacked cards that deal out and pile up as you scroll", "single viewport dashboard that never scrolls, panels swap in place",
  "type specimen: the content is set like a font foundry sheet", "diagonal: every axis sits at an angle, reading runs corner to corner", "sticky ledger: a fixed frame of labels around a scrolling core",
  "gallery wall: irregular frames of different sizes hung on one surface", "ticker: bands of text moving in opposite directions between still sections", "vertical type: key lines run bottom to top along the edges",
];
const TECHNIQUES = ["three-scene", "webgl-shader", "canvas-particles", "css-3d", "kinetic-type", "optical-illusion", "scroll-cinema", "generative-svg"];
const COLORS = [
  "strict black and white, no greys except halftone", "monochrome in one unexpected hue (not blue, not purple)", "duotone: two saturated inks that vibrate against each other", "paper and ink: warm off white, one spot colour",
  "acid: a toxic bright on near black", "pastel candy with one hard black", "earth and mineral pigments", "primary colours only: red, yellow, blue, black, white", "night mode neon signage on wet asphalt black",
  "bleached: almost white on white, contrast from one dark", "metallic: chrome, gunmetal, one warm light", "overprinted: three flat inks that mix where they overlap", "infrared: hot pinks and oranges on deep maroon",
  "hospital: clinical white, mint, signal red", "sunfaded: 1970s browns, mustard, burnt orange", "deep ocean: blacks with bioluminescent accents",
];
const DISPLAY = [
  "Unbounded", "Syne", "Bricolage Grotesque", "Archivo Black", "Anton", "Bebas Neue", "Big Shoulders Display", "Rubik Mono One", "Climate Crisis", "Bungee", "Monoton", "Fraunces", "Playfair Display", "DM Serif Display",
  "Cormorant Garamond", "Instrument Serif", "Bodoni Moda", "Abril Fatface", "UnifrakturCook", "Pirata One", "Press Start 2P", "VT323", "Silkscreen", "Pixelify Sans", "Major Mono Display", "Rubik Glitch", "Nabla", "Gloock",
  "Young Serif", "Zen Dots", "Orbitron", "Michroma", "Chakra Petch", "Familjen Grotesk", "Shrikhand", "Caprasimo", "Rampart One", "Dela Gothic One", "Shippori Mincho", "Reggae One", "Train One", "Londrina Solid",
  "Titan One", "Fredoka", "Caveat", "Permanent Marker", "Rock Salt", "Special Elite", "Space Grotesk", "Darker Grotesque", "Red Rose", "Modak", "Zen Antique", "Lilita One",
];
const BODY = ["Inter", "DM Sans", "Manrope", "Work Sans", "IBM Plex Sans", "Public Sans", "Hanken Grotesk", "Instrument Sans", "Onest", "Figtree", "Outfit", "Sora", "Lora", "Newsreader", "Source Serif 4", "EB Garamond", "Literata", "Spectral", "Crimson Pro", "IBM Plex Mono", "JetBrains Mono", "Space Mono", "DM Mono", "Azeret Mono", "Martian Mono", "Courier Prime"];
const WILDCARDS = [
  "all text is lowercase", "all text is uppercase", "nothing on the page is centred", "at least one line of type is set enormous and cropped by the viewport edge", "the navigation lives at the bottom of the screen",
  "numbers are used as ornament everywhere: sections, margins, counters", "one element rotates slowly, forever", "the cursor leaves a trace or drags something with it", "every section has a different background colour from the palette",
  "there are no rounded corners anywhere", "everything has huge rounded corners", "there is a visible grid or ruler drawn on the page", "text overlaps images and other text on purpose", "one word changes every second",
  "hover reveals a hidden second layer under the content", "margins are extreme: content uses less than half the width", "there are hand drawn marks: arrows, circles, underlines, scribbles (SVG)", "a marquee runs somewhere at all times",
  "the page has a frame: a fixed border with small labels in its corners", "headlines are set vertically at least once", "sections are separated by torn, cut or zigzag edges instead of straight lines", "one colour is reserved for a single element on the whole page",
  "body text is unusually large, headlines unusually small", "footnotes and asterisks are part of the humour or the rigour", "something on the page is deliberately upside down or mirrored", "scrolling changes the colour scheme partway down",
];

const pick = <T,>(arr: T[], avoid: T[] = []): T => { const pool = arr.filter((x) => !avoid.includes(x)); const from = pool.length ? pool : arr; return from[crypto.randomInt(from.length)]; };
const pickN = <T,>(arr: T[], n: number): T[] => { const out: T[] = []; while (out.length < n) { const x = pick(arr, out); out.push(x); } return out; };

/** Draw a fresh seed, steering away from what this owner's recent projects already used. */
/** A request for a story told through a world: it is filmed on the Promis engine with real models, not drawn as 3D code. */
const STORY_WORDS = /\b(story|stories|storybook|journey|voyage|odyssey|tale|saga|fable|legend|pilgrimage|expedition|travell?er|wanderer|through (four|five|six|three|\w+) worlds|in (three|four|five|six) acts)\b/i;
export const isStory = (prompt: string) => STORY_WORDS.test(prompt) && !PLAY_WORDS.test(prompt.replace(/\b(fable|legend)\b/gi, "")) && !PRODUCT_WORDS.test(prompt);
const FILM_WORLD = "a story told in a real 3D world: the page is a film in acts, the camera travels from place to place as the visitor scrolls, a small traveller waits at each place, every act has its own light and colour, and the words sit directly on the picture";
export function drawSeed(recent: Partial<CreativeSeed>[] = [], intensity: Intensity = "modern", prompt = ""): CreativeSeed {
  if (intensity === "modern" && isStory(prompt)) { const s = drawSeed(recent, "modern"); return { ...s, movement: FILM_WORLD, layout: "the film first: a pinned full screen stage that the story plays on while the page scrolls through its acts, then a calm section that says what this is and what to do next", technique: "world-film", wildcards: ["act titles arrive line by line from under a mask and leave fast", "a thin progress line with the act names sits at the bottom of the screen", "the words sit directly on the world, never in a box"] }; }
  const used = <K extends "movement" | "layout" | "technique" | "color">(k: K) => recent.map((r) => r[k]).filter(Boolean) as string[];
  if (intensity === "product") return { intensity, movement: pick(PRODUCT_SCENES, used("movement")), layout: pick(PRODUCT_LAYOUTS, used("layout")), technique: pick(["css-3d", "css-3d", "three-scene", "css-3d", "scroll-cinema"], used("technique").slice(0, 2)), color: pick(PRODUCT_COLORS, used("color")), display: pickN(PRODUCT_DISPLAY, 3), body: pickN(BODY.slice(0, 12), 3), wildcards: pickN(PRODUCT_MOTION, 4) };
  if (intensity === "modern") return { intensity, movement: pick(MODERN_MOVEMENTS, used("movement")), layout: pick(modernLayouts(), used("layout")), technique: pick(MODERN_TECHNIQUES, used("technique").slice(0, 3)), color: pick(MODERN_COLORS, used("color")), display: pickN(MODERN_DISPLAY, 3), body: pickN(BODY.slice(0, 12), 3), wildcards: pickN(MODERN_WILDCARDS, 3) };
  if (intensity === "clean") return { intensity, movement: pick(CLEAN_MOVEMENTS, used("movement")), layout: pick(CLEAN_LAYOUTS, used("layout")), technique: pick(CLEAN_TECHNIQUES, used("technique").slice(0, 3)), color: pick(CLEAN_COLORS, used("color")), display: pickN(CLEAN_DISPLAY, 3), body: pickN(BODY.slice(0, 12), 3), wildcards: pickN(CLEAN_WILDCARDS, 2) };
  if (intensity === "bold") return { intensity, movement: pick(MOVEMENTS, used("movement")), layout: pick(LAYOUTS.filter((l) => !HARD_LAYOUTS.test(l)), used("layout")), technique: pick(TECHNIQUES, used("technique").slice(0, 4)), color: pick(COLORS, used("color")), display: pickN(DISPLAY, 3), body: pickN(BODY, 3), wildcards: pickN(WILDCARDS.filter((w) => !HARD_WILDCARDS.test(w)), 1) };
  return { intensity, movement: pick(MOVEMENTS, used("movement")), layout: pick(LAYOUTS, used("layout")), technique: pick(TECHNIQUES, used("technique").slice(0, 4)), color: pick(COLORS, used("color")), display: pickN(DISPLAY, 3), body: pickN(BODY, 3), wildcards: pickN(WILDCARDS, 2) };
}

const LEGIBLE = "Non negotiable at every level: all content is reachable by normal vertical scrolling, nothing essential is hidden behind or under another element, text never sits on top of a busy or moving part of the visual without a calm surface behind it, and contrast holds everywhere.";
/** The customer's own style always wins. This is said at every level, in front of everything else. */
const OWN_STYLE = `FIRST, read the request for a style of its own. If it describes a look, an era, a mood, a material or a reference (for example "like an old school 1994 computer", "vaporwave", "hand drawn", "like a newspaper", "brutalist", "cute and pastel", or a named brand or game to take after), then THAT is the art direction. Commit to it completely, in type, colour, layout, motion and tone of voice, and use the draw below only for what the request leaves open. The customer decides the style.`;
const NAMING = [
  "a coined word that sounds like a real brand (two or three syllables, easy to say, not made of two English words glued together)", "a word borrowed from another language that fits the idea (Latin, Japanese, Finnish, Greek, Swahili, Icelandic and so on)",
  "a name from mythology, astronomy or geology that matches the idea without stating it", "an unexpected concrete object or animal that captures the feeling of the product", "a short, sharp invented word of four to six letters with a strong sound",
  "a name of a place, real or invented, that the product's world could come from", "a single strong verb or adjective, used as a proper name", "a human first name or nickname, as if the product were a character",
];
/** How to name the project, and which names are taken. Every project gets a name of its own. */
export function namingBrief(taken: string[] = []): string {
  const way = NAMING[crypto.randomInt(NAMING.length)];
  return `NAMING (binding). Unless the request gives the name, invent one. Way to find it: ${way}. Never the first name anyone would think of for this kind of product: no literal compounds of the category (for liquidity no Tide, Pool, Flow, Liquid, Stream, Wave, Current, Reservoir, Swap or Fluid; for a token no Coin, Token or Cash; nothing ending in Fi, ify, ly or hub). It must be distinctive, easy to say and good as a logo.${taken.length ? ` These names are already used by this person's other projects, so never use them or anything close to them: ${taken.slice(0, 30).join(", ")}.` : ""}`;
}
/** Names that are too obvious or already taken, for the check after the Creative Director. */
export function nameProblem(name: string, prompt: string, taken: string[] = []): string | null {
  const n = name.trim().toLowerCase(), asked = prompt.toLowerCase();
  if (taken.some((t) => t.trim().toLowerCase() === n)) return `the name "${name}" is already used by another of this person's projects. Invent a different, distinctive name.`;
  if (/\b(tide|pool|flow|liquid|stream|wave|current|reservoir|fluid)\w*/i.test(name) && !asked.includes(n)) return `the name "${name}" is the first word anyone would think of. Invent a distinctive name that is not a literal compound of the category.`;
  return null;
}
/** A game is the game the request asks for: the random draw styles its marketing site and may tint its world, never replaces it. */
const GAME_FIRST = `GAME FIRST (outranks the draw above). This project is a GAME. The game's genre, format, world and feel come from the request and from any game it names: "like Fortnite" means a bright, readable open island battle royale with shooting, a shrinking storm zone and other players; "like Mario Kart" means a colourful kart race with items; "like FarmVille" means a sunny farm. Keep the named game's format and feel, and make the world, cast, names and models original. The draw above only styles the marketing site (type, colour accents, motion) and may tint the game world's palette. It never turns the game into an abstract art piece, a void, glass, a gallery or a concept the request did not ask for.
creative.artDirection opens with one plain sentence saying what the player does and where, in the words a gamer would use (for example: "A bright island battle royale where squads glide in, loot spell launchers and fight as the storm closes."). The website comes after that.`;
export function seedBrief(seed: CreativeSeed, game: boolean): string {
  return game ? `${drawBrief(seed, true)}\n${GAME_FIRST}` : drawBrief(seed, false);
}
function drawBrief(seed: CreativeSeed, game: boolean): string {
  const level = seed.intensity ?? "bold";
  const lines = `- ${level === "clean" ? "Design reference" : "Visual world"}: ${seed.movement}.${level === "clean" ? " Borrow its restraint, proportions and typographic manners." : " Translate its materials, rules and typographic manners to the web. Do not imitate a web trend."}
${game ? "" : `- Page architecture: ${seed.layout}.\n`}- Signature technique: ${seed.technique} (set creative.signature.technique to exactly this).
- Colour strategy: ${seed.color}.
- Typefaces: display from ${seed.display.join(" / ")}, text from ${seed.body.join(" / ")} (all on Google Fonts). Pick one of each that fits.
- ${level === "clean" ? "Refinements" : "Rules of the house"}: ${seed.wildcards.join("; ")}.`;
  if (level === "product") return `DESIGN DIRECTION (binding).
${OWN_STYLE}
OTHERWISE this project is a PRODUCT, and it is designed like the best product companies design theirs: the interface itself is the hero. The standard is a site and an app a serious team would ship and people would trust with money. This direction outranks any general advice against cards or product structure: here the components ARE the design. The draw below makes this product different from every other one.
- Hero scene: ${seed.movement}.
- Page architecture: ${seed.layout}.
- Signature technique: ${seed.technique} (set creative.signature.technique to exactly this).
- Colour: ${seed.color}.
- Typefaces: one grotesk for everything from ${seed.display.join(" / ")}, with text from ${seed.body.join(" / ")} if a second is needed, and a monospace (JetBrains Mono, IBM Plex Mono, Geist Mono or DM Mono) for small labels, addresses and numbers (all on Google Fonts).
- Motion: ${seed.wildcards.join("; ")}.
What the product standard means:
- The hero is the product, set in space. It is composed of REAL interface: cards with a header, an icon chip, labelled values, pills, toggles, sliders, small charts, token marks, a primary action. They are real HTML elements placed in true 3D perspective (and a real three.js object where the draw says so), never a drawing of an interface, never an abstract blob, never a flat illustration. Thin connector lines and chart strokes may be drawn, everything else is built.
- Every section holds one real component, not three feature cards with icons: a data table with token marks and risk pills, a rule builder (WHEN, AND, THEN), a split bar that shows who gets what, an anatomy list (label left, value right), a numbered step rail, a code block with a file name and copy button, a comparison, a calculator, a state diagram. Pick the ones this product needs. No two sections use the same component.
- Section anatomy, everywhere: a small monospace eyebrow label in capitals with wide tracking, a large tight headline of two short lines (the second may be a quieter tone), one or two lines of plain copy, then the component. Generous vertical space between sections.
- Component system, written once and reused: cards with a 14 to 20 pixel radius, a one pixel border and a very soft shadow (on dark: a hairline border and a faint inner light instead of shadow); pills for status and risk in tinted colour; icon chips (a small rounded square holding a 16 pixel line icon); buttons in exactly three ranks (solid, tinted, ghost) with an arrow that moves; inputs with a visible focus state; tables with quiet uppercase column labels and numbers in tabular figures; tabs and segmented switches; toggles; tooltips.
- One accent colour only, used for state and action (live, selected, positive, the main button). Everything else is neutral. Positive and negative numbers use green and red only where they mean that.
- Tokens always show their mark: every token symbol on the page sits beside a round token mark painted by the kit (see the kit documentation for data-promis-logo); pairs show two overlapping marks. Never a plain coloured dot, never an emoji.
- Data is alive and honest: live values come from the kit; while they load, skeleton shimmer in the exact shape of the content; when there is nothing, a designed empty state (icon chip, one sentence, one action). The hero scene may show example values only when a small caption under it says "Illustrative interface". Nothing else on the site is invented.
- When the idea is something people use, plan it as landing plus app: index.html sells it, and structure.sitemap gets app.html, the product itself. The primary button everywhere is "Launch App". Add docs.html only when there is real material for it.
- Privacy products get their own language: the story is public trail versus protected state. Show it with the components themselves: fields that blur, scramble or collapse to dots, a ring or shield that closes around the protected card, connectors that are cut, a "viewing as" switch (public, auditor, owner) that changes what the same card shows, view keys with grantee and expiry, balances masked as dots with a reveal control. Dark surfaces with one cool accent suit it, but follow the colour draw. Be exact about what is really private: describe a mechanism only if this project actually has it, otherwise present it as a designed, clearly labelled "not live yet" interface.
- Finish: perfect alignment on one grid, consistent spacing steps, optical balance in every card, nothing cramped, nothing floating without a reason. Fully responsive: on a phone the scene simplifies to its central card and two satellites, tables become stacked rows, and the app navigation becomes a bottom bar.
Never: a generic template look (centred hero on a gradient, three equal feature cards, logo cloud), decorative blobs or meshes with no meaning, SVG illustrations standing in for interface, stock icons used as decoration, more than one accent colour, invented numbers, invented partners or audits, jargon.
The project's name comes from the idea in the request, never from this reference.
creative.artDirection opens with one sentence naming THIS product's hero scene and its one accent colour, in its own words.
${LEGIBLE}`;
  if (level === "modern") return `DESIGN DIRECTION (binding).
${OWN_STYLE}
OTHERWISE, when the request names no style, this project gets a SIGNATURE IDENTITY: a brand with its own world, made to win site of the day. It must not look like a template, like a white SaaS page, or like any other Promis project. The draw below is the starting point for this one.
${lines.replace("- Visual world:", "- Reference:").replace(" Translate its materials, rules and typographic manners to the web. Do not imitate a web trend.", " Take its ambition, its light and its craft, then make it about this project.").replace("- Rules of the house:", "- Signature moves:")}
What a signature identity means:
- One big idea. Find the single image that IS this product (for liquidity: liquid the visitor stirs; for a fair launch: a vessel a crowd fills; for a game: its world). Name, mark, colour, the hero, motion and copy all come from it.
- The first screen is a show. The signature visual is either full bleed behind the headline, or it lives on one large rounded stage that takes at least two thirds of the viewport and grows to full bleed with the first scroll. It is never a small box beside the text and never shrunk to make room for it. The headline is very large, set in the display face. This first screen must make someone stop scrolling.
- The signature visual is real time GPU work with real things in it: a three.js scene with actual geometry, materials, light and shadow (an object, a character, a machine, a world), or a shader with clear form, or a dense particle system. Never a vague soft blob, never an SVG animation, never CSS shapes, never a looping illustration. It reacts to the pointer at once and changes with the scroll.
- Something alive. Either a mascot or hero object with personality (it looks at the pointer, squashes and stretches, reacts to clicks, returns in later sections), or a set of physical objects with weight and gloss that collide, pile up and scatter from the pointer. Buttons press down, cards pop, numbers roll. Motion uses springs with a little overshoot, at 60 frames per second.
- Colour is owned: follow the colour strategy above with full confidence. Either big flat fields of it, or a pale tinted field (lavender, ice, mint, blush, never plain white, beige, sand or grey) where the 3D objects carry two saturated colours beside black and white.
- Motion tells the story: a short brand preloader, headlines that reveal from masks, at least one pinned scroll section that plays like a film, staggered reveals, the page colour changing once as the story turns.
- Clean means precise, not empty: one grid, generous space, perfect alignment, few elements, each one finished. Still easy: clear navigation, readable body text, the main action and the live data plainly visible.
- Legibility is solved WITHOUT weakening the show: text over the visual gets weight, a shadow, an outline or a soft dark or coloured scrim right behind the letters. The visual is never removed, boxed or flattened to make text readable.
Never, unless the request asks for it: nostalgia, paper, print, craft or storybook looks, generic SaaS blocks (three equal feature cards, logo clouds, a plain centred hero on white), stock gradients, invented jargon or section codes.
The project's name comes from the idea in the request, never from this reference.
creative.artDirection opens with one sentence that states THIS project's big idea in its own words. Never write "house standard", never describe the site as clean, white or minimal unless the request asked for that.
${seed.technique === "world-film" ? `THIS PROJECT IS A STORY IN A WORLD, and that changes the lines above about the signature visual: it is not written as 3D code. It is a real world built from the Promis model library (land, trees, villages, towers, castles, ruins, a traveller) and filmed by a camera that moves from place to place as the page scrolls. Set creative.signature.technique to exactly "world-film". Write creative.signature.concept as the film: three to six acts, and for each one its place (a village, a tower in a pine forest, ruins, a castle, a shrine, a portal, a camp, a market), its land and its light (day, golden, dusk, night), and one line of what happens there. Plan structure.sections so the story comes first and the rest of the page follows it. The style is the library's: clean low poly models with soft light. Do not promise hand drawn textures or custom characters.
` : ""}${LEGIBLE}`;
  if (level === "clean") return `CREATIVE DRAW (binding). The request asks for a CLEAN design, and that word outranks everything else. This draw makes this clean site different from other clean sites, without making it strange.
${lines}
Clean means: a visitor understands the page in three seconds. A normal top navigation. One clear headline. Generous white space. A strict grid with consistent spacing. Few colours. The live data and the main action are plainly visible and easy to use.
The quality comes from craft, not novelty: perfect alignment and rhythm, beautiful type at well chosen sizes, and animation that is smooth, slow and purposeful. The signature visual is an elegant ambient piece that sits behind or beside the content and never competes with it: no props, no scenery, no theme park, no concept the visitor has to decode.
Forbidden here: themed metaphors for the interface (signs, gates, terminals, maps, cockpits), invented section codes or jargon, fixed side rails and frames that shrink the page, rotated or overlapping blocks, all caps display fonts that are hard to read, anything that looks like a game or an art project.
${LEGIBLE}`;
  if (level === "bold") return `CREATIVE DRAW (binding). This was drawn at random for this build so that no two Promis projects look alike, even from the same prompt. Take it seriously, then make it serve this project.
${OWN_STYLE}
${lines}
Aim for distinctive AND usable: a site with a real point of view that a first time visitor still understands at once. Keep a recognisable navigation and a clear reading order. Let the visual world show in type, colour, detail and the signature visual, not by turning the interface into a puzzle. Body text stays in a plainly readable typeface and size.
If it looks like a typical startup or crypto template, it is wrong. If a visitor cannot tell what the site is or where to click, it is also wrong.
${LEGIBLE}`;
  return `CREATIVE DRAW (binding). ${OWN_STYLE}
The request asks for something wild, so go all the way. This was drawn at random so that no two Promis projects look alike. Do not soften it into something familiar. Take it literally, then make it serve this project.
${lines}
The result should feel like it came from a studio with strong, strange opinions. If it looks like a typical startup or crypto site, it is wrong.
${LEGIBLE}`;
}
