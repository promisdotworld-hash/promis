// @ts-nocheck
/* 11 Dec 2026, the owner: "vad är dedär för träd": the palm's leaves had lost their cut-out when the library was packed to WebP, so each
   leaf card drew as a dark square. Every library model's leaf, grass or plant material that cuts out (MASK or BLEND) has a colour texture
   that carries alpha. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
function glb(p) { const b = fs.readFileSync(p), L = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + L).toString()), o = 20 + L, BL = b.readUInt32LE(o); return { j, bin: b.subarray(o + 8, o + 8 + BL) }; }
const hasAlpha = (d, mime) => mime === "image/webp" ? d.subarray(12, 16).toString() === "VP8L" || (d.subarray(12, 16).toString() === "VP8X" && (d[20] & 0x10) !== 0) : mime === "image/png" ? d[25] === 4 || d[25] === 6 || d.subarray(0, 4000).includes("tRNS") : false;
describe("library foliage keeps its cut-out", () => {
  it("leaves, grass and plants that cut out carry alpha", () => {
    const bad = [];
    for (const f of fs.readdirSync("public/assetlib/m").filter((x) => x.endsWith(".glb"))) {
      const { j, bin } = glb("public/assetlib/m/" + f);
      for (const m of j.materials || []) { if (!/MASK|BLEND/.test(m.alphaMode || "") || !/leaf|leaves|grass|plant|fern|flower|bush|palm|foliage/i.test(m.name || "")) continue;
        const t = m.pbrMetallicRoughness?.baseColorTexture; if (!t) continue; const tex = j.textures[t.index], src = tex.extensions?.EXT_texture_webp?.source ?? tex.source, im = j.images[src], bv = j.bufferViews[im.bufferView];
        if (!hasAlpha(bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength), im.mimeType)) bad.push(f + " " + m.name); }
    }
    expect(bad).toEqual([]);
  });
});
