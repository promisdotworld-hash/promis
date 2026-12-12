# Makes a provider's model fit the game: bakes its rotation, stands it on y=0 facing +Z, shrinks the texture.
import json, struct, sys, io, numpy as np
from PIL import Image
src, dst, flip, tex = sys.argv[1], sys.argv[2], sys.argv[3] == "1", int(sys.argv[4])
b = open(src, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + jl]); bo = 20 + jl; bl = struct.unpack_from("<I", b, bo)[0]; bin_ = b[bo + 8: bo + 8 + bl]
def arr(ai, dt, n): a = j["accessors"][ai]; v = j["bufferViews"][a["bufferView"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0); return np.frombuffer(bin_, dtype=dt, count=a["count"] * n, offset=o).reshape(-1, n).copy()
node = next(n for n in j["nodes"] if "mesh" in n); p = j["meshes"][node["mesh"]]["primitives"][0]; A = p["attributes"]
pos = arr(A["POSITION"], "<f4", 3); nor = arr(A["NORMAL"], "<f4", 3); uv = arr(A["TEXCOORD_0"], "<f4", 2); ia = j["accessors"][p["indices"]]; idx = arr(p["indices"], {5123: "<u2", 5125: "<u4"}[ia["componentType"]], 1).astype("<u4").ravel()
q = node.get("rotation", [0, 0, 0, 1]); x, y, z, w = q; R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
if flip: R = np.diag([-1.0, 1, -1]) @ R
pos = pos @ R.T; nor = nor @ R.T; lo, hi = pos.min(0), pos.max(0); pos -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; pos /= (hi[1] - lo[1]); pos = pos.astype("<f4"); nor = nor.astype("<f4")
iv = j["bufferViews"][j["images"][0]["bufferView"]]; im = Image.open(io.BytesIO(bin_[iv.get("byteOffset", 0): iv.get("byteOffset", 0) + iv["byteLength"]])).convert("RGB"); size0 = im.size; im = im.resize((tex, tex), Image.LANCZOS); o = io.BytesIO(); im.save(o, "PNG", optimize=True); img = o.getvalue()
parts, views, off = [], [], 0
def add(data, target=None):
    global off
    data = data + b"\0" * ((4 - len(data) % 4) % 4); v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
    if target: v["target"] = target
    views.append(v); parts.append(data); off += len(data); return len(views) - 1
acc = [{"bufferView": add(pos.tobytes(), 34962), "componentType": 5126, "count": len(pos), "type": "VEC3", "min": pos.min(0).tolist(), "max": pos.max(0).tolist()}, {"bufferView": add(nor.tobytes(), 34962), "componentType": 5126, "count": len(nor), "type": "VEC3"}, {"bufferView": add(uv.astype("<f4").tobytes(), 34962), "componentType": 5126, "count": len(uv), "type": "VEC2"}, {"bufferView": add(idx.tobytes(), 34963), "componentType": 5125, "count": len(idx), "type": "SCALAR"}]
out = {"asset": {"version": "2.0", "generator": "promis norm"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "world", "children": [1]}, {"name": "geometry", "mesh": 0}], "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}], "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 1}}], "textures": [{"source": 0, "sampler": 0}], "samplers": [{"magFilter": 9729, "minFilter": 9987}], "images": [{"bufferView": add(img), "mimeType": "image/png"}], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": off}]}
js = json.dumps(out).encode(); js += b" " * ((4 - len(js) % 4) % 4); bn = b"".join(parts)
open(dst, "wb").write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(bn)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(bn), 0x004E4942) + bn)
print(dst, "tris", len(idx) // 3, "verts", len(pos), "tex", size0, "->", tex, "MB", round((28 + len(js) + len(bn)) / 1e6, 2), "depth z", pos[:, 2].min().round(2), pos[:, 2].max().round(2))
