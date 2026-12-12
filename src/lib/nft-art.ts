import { keccak256, toHex } from "viem";

/**
 * Default art for a PromisNFT collection: one deterministic generative piece per token, drawn as SVG from the contract address and the token id.
 * The same token always gets the same piece. A creator who has their own art points the collection at it with setBaseURI.
 */
const PALETTES: [string, string[]][] = [
  ["Ember", ["#1b0f0a", "#ff5a1f", "#ffb347", "#ffe8c2"]], ["Tide", ["#06141f", "#1479c9", "#5fd4e6", "#e6fbff"]], ["Moss", ["#0c150d", "#3f8f4a", "#b7d86a", "#f4f7dc"]],
  ["Orchid", ["#150a1c", "#9b3fd6", "#f08ad6", "#fde9fb"]], ["Bone", ["#141311", "#8c8576", "#d9d2c1", "#faf7ef"]], ["Signal", ["#0a0a12", "#3b5bff", "#ff3d7f", "#fff06a"]],
  ["Citrus", ["#12140a", "#c4d400", "#ff8a00", "#fff7d1"]], ["Glacier", ["#0b1016", "#5b7c99", "#b9d7ea", "#f7fbfc"]],
];
const PATTERNS = ["Mirror", "Quarter turn", "Diagonal", "Scatter"] as const;
const SHAPES = ["Discs", "Tiles", "Arcs", "Mixed"] as const;

export function nftArt(contract: string, id: number): { svg: string; attributes: { trait_type: string; value: string | number }[] } {
  const hash = keccak256(toHex(`${contract.toLowerCase()}:${id}`)).slice(2);
  let cursor = 0;
  const next = (mod: number) => { const v = parseInt(hash.slice(cursor % 60, (cursor % 60) + 4), 16); cursor += 3; return v % mod; };
  const [paletteName, [bg, a, b, c]] = PALETTES[next(PALETTES.length)];
  const pattern = PATTERNS[next(PATTERNS.length)], shapes = SHAPES[next(SHAPES.length)];
  const n = 6, cell = 100, pad = 100, fill = 35 + next(40); // percent of cells drawn
  const cells: (number | null)[][] = Array.from({ length: n }, () => Array<number | null>(n).fill(null));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const src = pattern === "Mirror" ? [Math.min(x, n - 1 - x), y] : pattern === "Quarter turn" ? (x < n / 2 ? (y < n / 2 ? [x, y] : [y, n - 1 - x]) : y < n / 2 ? [n - 1 - y, x] : [n - 1 - x, n - 1 - y]) : pattern === "Diagonal" ? [Math.min(x, y), Math.max(x, y)] : [x, y];
    const v = parseInt(hash.slice(((src[0] * 7 + src[1] * 13) * 2) % 62, (((src[0] * 7 + src[1] * 13) * 2) % 62) + 2), 16);
    cells[y][x] = v % 100 < fill ? v : null;
  }
  const parts: string[] = []; let drawn = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = cells[y][x]; if (v == null) continue; drawn++;
    const color = [a, b, c][v % 3], px = pad + x * cell, py = pad + y * cell, kind = shapes === "Mixed" ? ["Discs", "Tiles", "Arcs"][(v >> 2) % 3] : shapes;
    if (kind === "Discs") parts.push(`<circle cx="${px + 50}" cy="${py + 50}" r="${(v >> 4) % 2 ? 44 : 30}" fill="${color}"/>`);
    else if (kind === "Tiles") parts.push(`<rect x="${px + 6}" y="${py + 6}" width="88" height="88" rx="${(v >> 4) % 2 ? 44 : 14}" fill="${color}"/>`);
    else { const q = (v >> 3) % 4, cx = px + (q % 2 ? 100 : 0), cy = py + (q > 1 ? 100 : 0); parts.push(`<path d="M${cx} ${cy} L${cx + (q % 2 ? -94 : 94)} ${cy} A94 94 0 0 ${q === 0 || q === 3 ? 1 : 0} ${cx} ${cy + (q > 1 ? -94 : 94)} Z" fill="${color}"/>`); }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800"><rect width="800" height="800" fill="${bg}"/><rect x="60" y="60" width="680" height="680" rx="28" fill="none" stroke="${c}" stroke-opacity=".18" stroke-width="2"/>${parts.join("")}<text x="740" y="778" text-anchor="end" font-family="ui-monospace,Menlo,monospace" font-size="22" fill="${c}" fill-opacity=".6">#${id}</text></svg>`;
  return { svg, attributes: [{ trait_type: "Palette", value: paletteName }, { trait_type: "Pattern", value: pattern }, { trait_type: "Shapes", value: shapes }, { trait_type: "Marks", value: drawn }] };
}
