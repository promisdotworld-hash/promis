/* GENERATED from src/lib/stage/level.ts and src/lib/stage/interior.ts by node_modules/_to_delete/sb-2026-11-30/gen-blocks.cjs (STAGE-B):
   the same plans the server's stage presets make, so a game's own code can lay a level or the inside of a place in the browser.
   tests/sb-stages.test.ts checks the two give the same plan for the same words and seed: regenerate this file when the .ts files change. */
const PK_LEVEL_PLAN = (() => {
/* STAGE-B: the "level" stage, a shooter's world. Not an island: a level of rooms joined by corridors, under a ceiling, with cover to fight
   from, long sightlines down the corridors, a start room and an objective room at the far end, and patrols in the rooms between.
   It is laid on a grid whose columns and rows alternate room and corridor, so every room meets its corridors on whole walls and the engine's
   own interior (walls cut where a door stands, floors, ceilings, lights and furniture by room role) draws it. The engine's first person play
   (engine/src/99989f-fps.js) runs bp.fps: the weapon in hand, hitscan shots, ammo and reload, enemies that patrol, take cover and shoot back.
   The look is read off the place words: a space station, a warehouse, a castle, a jungle base, a city block. Original content only. */
const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const r1 = (v) => Math.round(v * 10) / 10;
/** The kind of place a shooter level is, read off its words. */
function levelTheme(words) {
    const w = String(words || "").toLowerCase();
    if (/space|station|starship|ship\b|orbit|alien|sci-?fi|moon|mars|colony|lab\b|laboratory|rymd/.test(w))
        return "station";
    if (/castle|medieval|knight|dungeon|keep|fortress|crypt|slott|borg/.test(w))
        return "castle";
    if (/jungle|military|army|bunker|base\b|outpost|compound|soldier|djungel/.test(w))
        return "jungle";
    if (/city|street|office|block|downtown|urban|skyscraper|mall|subway|metro|stad/.test(w))
        return "city";
    return "warehouse";
}
/** What each theme is made of: the engine's interior kind, its colours, its rooms by name (the engine furnishes a room by its role). */
const LEVEL_LOOK = {
    station: { kind: "station", height: 4.2, floor: "#5d6773", wall: "#3d4651", trim: "#9fb3c8", light: "#cfe8ff", cover: "#6d7a88", rooms: ["command deck", "reactor room", "hangar", "crew quarters", "med bay", "cargo hold", "workshop", "data archive", "airlock"], weapon: "pulse rifle", foe: "space", goal: "reactor core", extras: { pipes: true, strips: true, hazard: true } },
    warehouse: { kind: "industrial", height: 6, floor: "#7c7f84", wall: "#6f7a85", trim: "#f2c230", light: "#fff3dc", cover: "#8a6a45", rooms: ["loading bay", "cargo hold", "workshop", "storage", "control room", "store room", "garage", "office"], weapon: "assault rifle", foe: "city", goal: "the shipment", extras: { pipes: true, strips: false, hazard: true } },
    castle: { kind: "castle", height: 5.5, floor: "#6d6a64", wall: "#8a857c", trim: "#5b4a3a", light: "#ffd9a0", cover: "#7a6a58", rooms: ["great hall", "armoury", "chapel", "barracks", "library", "store room", "forge", "gatehouse"], weapon: "repeating crossbow", foe: "medieval", goal: "the war banner", extras: { pipes: false, strips: false, hazard: false } },
    jungle: { kind: "bunker", height: 4, floor: "#5f615e", wall: "#6b6862", trim: "#e8c43a", light: "#ffd9b0", cover: "#5a6b45", rooms: ["command post", "armoury", "barracks", "comms room", "med tent", "store room", "generator room", "motor pool"], weapon: "carbine", foe: "village", goal: "the radio mast", extras: { pipes: true, strips: false, hazard: true } },
    city: { kind: "lab", height: 4, floor: "#d9dde2", wall: "#c9ced6", trim: "#3a4048", light: "#f4f8ff", cover: "#5a6068", rooms: ["lobby", "office", "server room", "archive", "break room", "security", "conference room", "store room"], weapon: "smg", foe: "city", goal: "the server room", extras: { pipes: false, strips: true, hazard: false } },
};
/** STAGE-D: the second weapon of each theme: a sidearm that hits hard and fires slow, for close corners. */
const SIDEARM = {
    station: { name: "arc pistol", mag: 8, reserve: 40, damage: 48, rpm: 240, reload: 1.2, range: 60 },
    warehouse: { name: "shotgun", mag: 6, reserve: 30, damage: 70, rpm: 80, reload: 2.4, range: 25 },
    castle: { name: "hand crossbow", mag: 4, reserve: 24, damage: 80, rpm: 70, reload: 1.6, range: 50 },
    jungle: { name: "revolver", mag: 6, reserve: 36, damage: 52, rpm: 160, reload: 1.8, range: 60 },
    city: { name: "pistol", mag: 12, reserve: 48, damage: 34, rpm: 300, reload: 1.1, range: 60 },
};
/** A shooter level for these words: rooms and corridors on a grid, doors where they meet, cover, patrols, a start and an objective. */
function buildLevel(spec, words, seed = 1) {
    const theme = levelTheme(`${spec.place || ""} ${words}`), L = LEVEL_LOOK[theme], R = rng(seed ^ 0x5b1e);
    /* columns and rows: room, corridor, room, corridor, room (a corridor is 4 m: two can pass, one can hold it) */
    const nC = 3 + (R() < 0.5 ? 1 : 0), nR = 3, COR = 4;
    const widths = [], depths = [];
    for (let i = 0; i < nC; i++) {
        widths.push(r1(12 + R() * 6));
        if (i < nC - 1)
            widths.push(COR);
    }
    for (let i = 0; i < nR; i++) {
        depths.push(r1(11 + R() * 5));
        if (i < nR - 1)
            depths.push(COR);
    }
    const W = widths.reduce((a, b) => a + b, 0), D = depths.reduce((a, b) => a + b, 0);
    const xs = [];
    {
        let x = -W / 2;
        for (const w of widths) {
            xs.push(x + w / 2);
            x += w;
        }
    } /* exact: a door must sit on the very wall two cells share */
    const zs = [];
    {
        let z = -D / 2;
        for (const d of depths) {
            zs.push(z + d / 2);
            z += d;
        }
    }
    /* every cell is a room (even column and row), a corridor, or a crossing; a room or two at the edge may be left out so no two levels are the same shape */
    const isRoom = (i, j) => i % 2 === 0 && j % 2 === 0, cells = new Map();
    const roomNames = [...L.rooms];
    for (let i = roomNames.length - 1; i > 0; i--) {
        const k = Math.floor(R() * (i + 1));
        [roomNames[i], roomNames[k]] = [roomNames[k], roomNames[i]];
    }
    const roomCells = [];
    for (let i = 0; i < widths.length; i += 2)
        for (let j = 0; j < depths.length; j += 2)
            roomCells.push([i, j]);
    const start = roomCells[0], goal = roomCells[roomCells.length - 1];
    const drop = new Set();
    {
        const edge = roomCells.filter(([i, j]) => !(i === start[0] && j === start[1]) && !(i === goal[0] && j === goal[1]) && (i === 0 || j === 0 || i === widths.length - 1 || j === depths.length - 1));
        const n = Math.floor(R() * 2);
        for (let k = 0; k < n && edge.length; k++)
            drop.add(edge.splice(Math.floor(R() * edge.length), 1)[0].join(","));
    }
    let nRoom = 0;
    for (let i = 0; i < widths.length; i++)
        for (let j = 0; j < depths.length; j++) {
            if (drop.has(`${i},${j}`))
                continue;
            const room = isRoom(i, j), w = widths[i], d = depths[j];
            const name = room ? (i === start[0] && j === start[1] ? "spawn room" : i === goal[0] && j === goal[1] ? `${L.goal === "reactor core" ? "reactor room" : "objective"}` : roomNames[nRoom++ % roomNames.length]) : "corridor";
            cells.set(`${i},${j}`, { id: room ? `room-${i}-${j}` : `cor-${i}-${j}`, x: xs[i], z: zs[j], w, d, name, ...(room ? {} : { role: "corridor" }) });
        }
    /* doors: wherever a corridor meets a room or another corridor (two rooms never meet: a corridor is always between) */
    const doors = [];
    for (const [k, c] of cells) {
        const [i, j] = k.split(",").map(Number);
        const right = cells.get(`${i + 1},${j}`), down = cells.get(`${i},${j + 1}`);
        if (right && (c.role === "corridor" || right.role === "corridor"))
            doors.push({ x: c.x + c.w / 2, z: c.z, along: "z", w: c.role === "corridor" && right.role === "corridor" ? COR : 2.4 });
        if (down && (c.role === "corridor" || down.role === "corridor"))
            doors.push({ x: c.x, z: c.z + c.d / 2, along: "x", w: c.role === "corridor" && down.role === "corridor" ? COR : 2.4 });
    }
    const rooms = [...cells.values()];
    /* cover: low walls and crates in the rooms, kept off the doors and off the line between them, so there is always a way through */
    const cover = [];
    const nearDoor = (x, z) => doors.some((dd) => Math.hypot(dd.x - x, dd.z - z) < 3.4);
    for (const r of rooms) {
        if (r.role === "corridor")
            continue;
        const n = 2 + Math.floor(R() * 3);
        for (let k = 0, tries = 0; k < n && tries < 40; tries++) {
            const low = R() < 0.6, w = low ? r1(2 + R() * 2.2) : 1.2, d = low ? 0.6 : 1.2, h = low ? 1.1 : r1(1.2 + R() * 0.6), rot = R() < 0.5;
            const x = r1(r.x + (R() - 0.5) * (r.w - 4)), z = r1(r.z + (R() - 0.5) * (r.d - 4));
            if (nearDoor(x, z) || Math.abs(x - r.x) < 1.6 && Math.abs(z - r.z) < 1.6)
                continue;
            if (cover.some((c) => Math.hypot(c.x - x, c.z - z) < 3))
                continue;
            cover.push({ x, z, w: rot ? d : w, d: rot ? w : d, h });
            k++;
        }
    }
    /* the start, the objective, and the patrols: one or two in every room but the start, walking the room's corners; a guard on each long corridor */
    const sRoom = cells.get(start.join(",")), gRoom = cells.get(goal.join(","));
    const enemies = [];
    for (const r of rooms) {
        if (r === sRoom)
            continue;
        const corridor = r.role === "corridor", n = corridor ? (R() < 0.25 ? 1 : 0) : r === gRoom ? 3 : 1 + (R() < 0.5 ? 1 : 0);
        for (let k = 0; k < n; k++) {
            const hx = r.w / 2 - 2, hz = r.d / 2 - 2, pts = corridor ? [[r1(r.x - (r.w > r.d ? hx : 0)), r1(r.z - (r.w > r.d ? 0 : hz))], [r1(r.x + (r.w > r.d ? hx : 0)), r1(r.z + (r.w > r.d ? 0 : hz))]] : [[r1(r.x - hx), r1(r.z - hz)], [r1(r.x + hx), r1(r.z - hz)], [r1(r.x + hx), r1(r.z + hz)], [r1(r.x - hx), r1(r.z + hz)]];
            const s = Math.floor(R() * pts.length), patrol = [...pts.slice(s), ...pts.slice(0, s)];
            enemies.push({ id: `foe-${enemies.length + 1}`, x: patrol[0][0], z: patrol[0][1], patrol, kind: r === gRoom && k === 0 ? "heavy" : "rifle" });
        }
    }
    const spawn = { x: r1(sRoom.x - sRoom.w / 4), y: 0, z: r1(sRoom.z - sRoom.d / 4), yaw: Math.atan2(gRoom.x - sRoom.x, gRoom.z - sRoom.z) };
    const interior = { kind: L.kind, height: L.height, rooms, doors, floor: L.floor, wall: L.wall, trim: L.trim, light: L.light, extras: L.extras };
    /* STAGE-D: a second weapon for close work, ammo in the rooms, and the rooms themselves for the foes' way-finding */
    const side = SIDEARM[theme], pickups = rooms.filter((r) => r.role !== "corridor" && r !== sRoom).map((r, i) => ({ x: r1(r.x + (i % 2 ? 1 : -1) * Math.min(3, r.w / 4)), z: r1(r.z - Math.min(2.5, r.d / 4)), mags: 1.5 }));
    const fps = { theme, weapon: { name: L.weapon, mag: theme === "castle" ? 12 : 30, reserve: theme === "castle" ? 48 : 120, damage: theme === "castle" ? 55 : 24, rpm: theme === "castle" ? 140 : 600, reload: theme === "castle" ? 2.2 : 1.7, range: 120 }, weapons: [side], pickups, nav: { rooms: rooms.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d })), doors: doors.map((d) => ({ x: d.x, z: d.z, along: d.along, w: d.w })) }, cover, enemies, foe: L.foe, coverColor: L.cover, objective: { x: gRoom.x, z: gRoom.z, name: L.goal, room: gRoom.id }, health: 100 };
    return {
        stage: "level",
        parts: { mode: "interior", interior, fps, structures: [], props: [], landmarks: [], paths: [], water: null, vegetation: [], playMode: { camera: "first", move: "walk", aim: "camera", hero: "hands", hud: ["crosshair"] } },
        spawn,
        provides: ["first person view", "weapon in hand", "two weapons", "weapon swap", "ammo pickups", "shooting", "ammo and reload", "enemies that shoot back", "cover", "corridors", "rooms", "objective", theme],
    };
}

return { buildLevel, levelTheme, LEVEL_LOOK };
})();
const PK_INTERIOR_PLAN = (() => {
/* STAGE-B: the "interior" stage, a world that is the inside of one place: a house, a hospital, a ship, a castle hall, a school, a mansion, a shop.
   Not an island with a building on it: the player starts on a floor inside, under a ceiling, in rooms with walls, doors and furniture that
   fit what each room is (a kitchen, a ward, a galley, a throne room), lit room by room. A hall runs down the middle with the rooms off both
   sides; a place with floors ("upstairs", a mansion, a hospital, a tower of floors) gets the same plan again above, joined by a lift in the
   hall. The engine's own interior draws it (walls cut where a door stands, floors, ceilings, lights, furniture by room role); the camera is
   the close third person the engine gives inside, pulled in so it never goes through a wall. Original content only. */
const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const r1 = (v) => Math.round(v * 10) / 10;
/** What kind of place the words are the inside of. */
function placeKind(words) {
    const w = String(words || "").toLowerCase();
    if (/hospital|clinic|asylum|infirmary|ward\b|sjukhus/.test(w))
        return "hospital";
    if (/space ?ship|starship|spacecraft|station|rymdskepp/.test(w))
        return "spaceship";
    if (/\bship\b|galleon|boat|submarine|yacht|ferry|skepp|båt/.test(w))
        return "ship";
    if (/castle|palace|throne|keep|manor hall|great hall|slott/.test(w))
        return "castle";
    if (/school|academy|college|classroom|skola/.test(w))
        return "school";
    if (/shop|store|bakery|cafe|café|tavern|inn\b|restaurant|butik|affär/.test(w))
        return "shop";
    if (/office|bank|hotel|kontor/.test(w))
        return "office";
    if (/museum|gallery|library|museet/.test(w))
        return "museum";
    return "house";
}
/** Each kind: the engine's interior kind (floors and walls), its colours, the rooms off its hall (the engine furnishes a room by its role). */
const PLACE_LOOK = {
    house: { kind: "house", height: 3.2, floor: "#8a5a36", wall: "#e8dcc8", trim: "#6b4a2f", light: "#ffe2b8", hall: "hallway", floors: 1, rooms: [["living room", "living"], ["kitchen", "kitchen"], ["bedroom", "bedroom"], ["bathroom", "bathroom"], ["dining room", "dining"], ["study", "archive"], ["kids' room", "bedroom"], ["laundry", "cargo"]] },
    hospital: { kind: "lab", height: 3.4, floor: "#d9dde2", wall: "#e9eef0", trim: "#5f8fa0", light: "#eef6ff", hall: "corridor", floors: 2, rooms: [["reception", "reception"], ["ward", "med"], ["operating room", "med"], ["doctor's office", "archive"], ["pharmacy", "cargo"], ["waiting room", "living"], ["x-ray room", "workshop"], ["morgue", "bunks"]] },
    ship: { kind: "shop", height: 2.8, floor: "#9a6a42", wall: "#7a5434", trim: "#3b2a1e", light: "#ffd59a", hall: "gangway", floors: 2, rooms: [["captain's cabin", "bedroom"], ["galley", "kitchen"], ["crew bunks", "bunks"], ["cargo hold", "cargo"], ["chart room", "archive"], ["mess", "dining"], ["armoury", "cargo"], ["brig", "bunks"]] },
    spaceship: { kind: "station", height: 3.4, floor: "#5d6773", wall: "#3d4651", trim: "#9fb3c8", light: "#cfe8ff", hall: "corridor", floors: 1, rooms: [["bridge", "command"], ["engine room", "reactor"], ["crew quarters", "bunks"], ["med bay", "med"], ["cargo bay", "cargo"], ["hydroponics", "garden"], ["airlock", "airlock"], ["lab", "workshop"]] },
    castle: { kind: "castle", height: 5.5, floor: "#6d6a64", wall: "#8a857c", trim: "#5b4a3a", light: "#ffd9a0", hall: "gallery", floors: 2, rooms: [["throne room", "throne"], ["great hall", "dining"], ["kitchen", "kitchen"], ["chapel", "shrine"], ["library", "archive"], ["armoury", "cargo"], ["bedchamber", "bedroom"], ["treasury", "cargo"]] },
    school: { kind: "lab", height: 3.4, floor: "#c9b48a", wall: "#e6e2d6", trim: "#4f6b8a", light: "#f6f8ff", hall: "corridor", floors: 2, rooms: [["classroom", "classroom"], ["science lab", "workshop"], ["library", "archive"], ["cafeteria", "dining"], ["gym", "hub"], ["principal's office", "archive"], ["music room", "classroom"], ["art room", "workshop"]] },
    shop: { kind: "shop", height: 3.4, floor: "#9a6a42", wall: "#e8d8bc", trim: "#5b3a22", light: "#ffe0b0", hall: "shop floor", floors: 1, rooms: [["counter", "reception"], ["kitchen", "kitchen"], ["store room", "cargo"], ["back office", "archive"], ["dining room", "dining"]] },
    office: { kind: "lab", height: 3.2, floor: "#8f959c", wall: "#e3e6ea", trim: "#3a4048", light: "#f4f8ff", hall: "corridor", floors: 2, rooms: [["lobby", "reception"], ["open office", "classroom"], ["meeting room", "dining"], ["server room", "archive"], ["break room", "kitchen"], ["boss's office", "archive"], ["vault", "cargo"]] },
    museum: { kind: "castle", height: 5, floor: "#c9c2b4", wall: "#ece6da", trim: "#8a6a45", light: "#fff3dc", hall: "grand hall", floors: 1, rooms: [["sculpture hall", "gallery"], ["painting gallery", "gallery"], ["fossil room", "gallery"], ["reading room", "archive"], ["gift shop", "reception"], ["vault", "cargo"]] },
};
/** The inside of one place for these words: a hall with rooms off both sides, on one or more floors joined by a lift. */
function buildInterior(spec, words, seed = 1) {
    const all = `${spec.place || ""} ${words}`, pk = placeKind(all), L0 = PLACE_LOOK[pk], R = rng(seed ^ 0x1a7e);
    /* LF8: an old house (Victorian, manor, gothic, haunted) has deep wallpaper colours, dark wood and warm light, not a modern beige */
    const L = pk === "house" && /victorian|edwardian|manor|mansion|gothic|haunted|old (family )?house|antique|1800s|19th/i.test(all) ? { ...L0, wall: "#6e7d5c", floor: "#6b4226", trim: "#3e2616", light: "#ffd29a" } : L0;
    const floors = /upstairs|floors|storey|stories|story|levels|tower|mansion|two-storey|våningar|övervåning/.test(all.toLowerCase()) ? Math.max(2, L.floors) : L.floors;
    /* rooms off a hall: n on each side, each its own width; the hall runs along x through the middle */
    const nSide = pk === "shop" ? 2 : 3 + (R() < 0.5 ? 1 : 0), hallD = pk === "castle" || pk === "museum" ? 6 : 3.2, depth = pk === "castle" ? 12 : pk === "house" ? 6.5 : 8;
    const mix = (a) => { for (let i = a.length - 1; i > 0; i--) {
        const k = Math.floor(R() * (i + 1));
        [a[i], a[k]] = [a[k], a[i]];
    } return a; };
    /* the first three rooms of a kind are what make it that place (a house has a living room, a kitchen and a bedroom): always there, in places of their own */
    const names = [...L.rooms.slice(0, 3), ...mix(L.rooms.slice(3))];
    {
        const n = Math.min(names.length, (pk === "shop" ? 2 : 3) * 2);
        const head = mix(names.slice(0, n));
        names.splice(0, n, ...head);
    }
    const widths = [];
    for (let i = 0; i < nSide; i++)
        widths.push(r1((pk === "house" ? 5 : 7) + R() * (pk === "castle" ? 6 : 3)));
    const W = widths.reduce((a, b) => a + b, 0), rooms = [], doors = [];
    let nName = 0;
    for (let deck = 0; deck < floors; deck++) {
        const hall = { id: `hall-${deck}`, x: 0, z: 0, w: r1(W), d: hallD, name: deck ? `${L.hall} upstairs` : L.hall, role: pk === "castle" || pk === "museum" ? "hub" : "corridor", ...(deck ? { deck } : {}) };
        rooms.push(hall);
        let x = -W / 2;
        for (let i = 0; i < nSide; i++) {
            const w = widths[i], cx = x + w / 2;
            x += w; /* exact: a door must sit on the very wall two rooms share */
            for (const side of [-1, 1]) {
                const [name, role] = names[nName++ % names.length], z = side * (hallD / 2 + depth / 2);
                rooms.push({ id: `r${deck}-${i}-${side < 0 ? "n" : "s"}`, x: cx, z, w, d: depth, name: nName > names.length ? `${name} ${Math.ceil(nName / names.length)}` : name, role, ...(deck ? { deck } : {}) });
                doors.push({ x: cx + (R() - 0.5) * Math.max(0, w - 3.2), z: side * hallD / 2, along: "x", w: 1.4, ...(deck ? { deck } : {}) });
            }
        }
        /* rooms side by side on one side open into each other now and then (a kitchen into a dining room) */
        for (let i = 0; i < nSide - 1; i++)
            if (R() < 0.35) {
                const side = R() < 0.5 ? -1 : 1, xb = -W / 2 + widths.slice(0, i + 1).reduce((a, b) => a + b, 0);
                doors.push({ x: xb, z: side * (hallD / 2 + depth / 2), along: "z", w: 1.4, ...(deck ? { deck } : {}) });
            }
    }
    /* the way up: a lift at the far end of the hall from every floor to the next */
    const liftPairs = floors > 1 ? Array.from({ length: floors - 1 }, (_, k) => k) : [];
    /* STAGE-D: stairs too, walked by the controller (a lift alone is no way up for a ghost hunt or a heist): a stairwell, the same side room on
       both floors, the flight along its far wall (clear of its door on the hall); where no room is long enough for the flight, the lift is the way */
    const stairs = [];
    if (floors > 1)
        for (let k = 0; k < floors - 1; k++) {
            const gap = L.height + 0.4, len = r1(Math.ceil(gap / 0.28) * 0.36), sw = 1.2;
            const lo = rooms.filter((q) => (q.deck ?? 0) === k && q.id.startsWith(`r${k}-`) && q.w >= len + 1.2), pick = lo.sort((a, b) => b.w - a.w || a.x - b.x)[0];
            if (!pick)
                continue;
            const up = rooms.find((q) => (q.deck ?? 0) === k + 1 && q.id === pick.id.replace(`r${k}-`, `r${k + 1}-`));
            if (!up)
                continue;
            const side = Math.sign(pick.z), z = r1(pick.z + side * (pick.d / 2 - sw / 2 - 0.1)), x0 = r1(pick.x - len / 2), x1 = r1(pick.x + len / 2);
            pick.name = "stairwell";
            pick.role = "hub";
            up.name = "stairwell upstairs";
            up.role = "hub";
            stairs.push({ x0, x1, z, w: sw, from: k, to: k + 1 });
        }
    /* LF8: a lift only where a lift belongs (a hospital, an office, a spaceship) or where no stairwell could be laid; a home, a castle, a ship or a shop climbs by its stairs (live: a Victorian house had a glowing round lift at the end of its hall) */
    const liftKind = pk === "hospital" || pk === "office" || pk === "spaceship", lifts0 = liftPairs.filter((k) => liftKind || !stairs.some((st) => st.from === k)).map((k) => ({ x: r1(W / 2 - 1.6), z: 0, from: k, to: k + 1 })), lifts = lifts0.length ? lifts0 : undefined;
    const interior = { kind: L.kind, height: L.height, rooms, doors, ...(lifts ? { lifts } : {}), ...(stairs.length ? { stairs } : {}), floor: L.floor, wall: L.wall, trim: L.trim, light: L.light, extras: { pipes: pk === "spaceship", strips: pk === "spaceship" || pk === "hospital", hazard: false } };
    const spawn = { x: r1(-W / 2 + 1.8), y: 0, z: 0, yaw: Math.PI / 2 }; /* at the near end of the ground floor's hall, looking down it */
    return {
        stage: "interior",
        parts: { mode: "interior", interior, structures: [], props: [], landmarks: [], paths: [], water: null, vegetation: [], playMode: { camera: "third", move: "walk", aim: "camera", hero: "figure", hud: [] } },
        spawn,
        provides: ["inside", "rooms", "doors", "furniture", "ceiling", pk, ...(floors > 1 ? ["upstairs"] : []), ...(lifts ? ["lift"] : []), ...(stairs.length ? ["stairs"] : [])],
    };
}

return { buildInterior, placeKind, PLACE_LOOK };
})();
