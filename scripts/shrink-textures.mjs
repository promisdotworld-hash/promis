// Shrinks the pictures inside a .glb so a made model stays light enough for a browser game: every embedded image larger than
// `max` pixels on a side is scaled down, and opaque ones are stored as JPEG. The binary chunk is rebuilt with every buffer view
// moved to its new place, so meshes, skins and animations are untouched. Returns the original buffer when nothing changes.
import sharp from "sharp";

const pad4 = (n) => (n + 3) & ~3;

export async function shrinkTextures(glb, max = 1024, quality = 86) {
  if (glb.readUInt32LE(0) !== 0x46546c67) return glb;
  const jsonLen = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen, bin = binStart + 8 <= glb.length ? glb.subarray(binStart + 8, binStart + 8 + glb.readUInt32LE(binStart)) : Buffer.alloc(0);
  if ((json.buffers || []).length > 1 || json.buffers?.[0]?.uri) return glb;
  const views = json.bufferViews || [], data = views.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  let changed = false;
  for (const img of json.images || []) {
    if (img.bufferView == null) continue;
    const src = data[img.bufferView]; let meta; try { meta = await sharp(src).metadata(); } catch { continue; }
    const big = Math.max(meta.width || 0, meta.height || 0) > max, alpha = !!meta.hasAlpha && (await sharp(src).stats().then((s) => !s.isOpaque).catch(() => true));
    if (!big && (alpha || img.mimeType === "image/jpeg")) continue;
    let p = sharp(src); if (big) p = p.resize({ width: max, height: max, fit: "inside" });
    const out = alpha ? await p.png({ compressionLevel: 9 }).toBuffer() : await p.jpeg({ quality, mozjpeg: true }).toBuffer();
    if (out.length >= src.length && !big) continue;
    data[img.bufferView] = out; img.mimeType = alpha ? "image/png" : "image/jpeg"; changed = true;
  }
  if (!changed) return glb;
  const parts = []; let off = 0;
  views.forEach((v, i) => { const al = pad4(off); if (al > off) parts.push(Buffer.alloc(al - off)); off = al; v.byteOffset = off; v.byteLength = data[i].length; parts.push(data[i]); off += data[i].length; });
  const al = pad4(off); if (al > off) parts.push(Buffer.alloc(al - off));
  const newBin = Buffer.concat(parts); json.buffers = [{ byteLength: newBin.length }];
  let js = Buffer.from(JSON.stringify(json), "utf8"); const jp = pad4(js.length) - js.length; if (jp) js = Buffer.concat([js, Buffer.alloc(jp, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + newBin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(newBin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, js, bh, newBin]);
}
