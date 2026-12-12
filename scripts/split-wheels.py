# Cuts the four wheels out of a car that came as one mesh, so they can turn and steer.
# The car stands on y = 0, lengthwise along z, nose toward +z (as scripts/gen-hq.mjs leaves a vehicle). The wheels are found where the mesh
# touches the ground; every triangle that lies wholly inside a wheel's cylinder becomes that wheel. Writes a GLB with five named nodes:
# body, wheel_fl, wheel_fr, wheel_rl, wheel_rr (each wheel's own origin on its axle). kit.carModel drives it.
#   python3 -I scripts/split-wheels.py in.glb out.glb [radius]
import json, struct, sys
import numpy as np
src, out = sys.argv[1], sys.argv[2]
b = open(src, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + jl]); bin0 = 20 + jl + 8
assert len(j["meshes"]) == 1 and len(j["meshes"][0]["primitives"]) == 1, "one mesh, one primitive expected"
pr = j["meshes"][0]["primitives"][0]
def acc(i, n):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a["componentType"]]
    assert not v.get("byteStride") or v["byteStride"] == np.dtype(dt).itemsize * n
    return np.frombuffer(b, dtype=dt, count=a["count"] * n, offset=bin0 + v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, n)
P = acc(pr["attributes"]["POSITION"], 3).astype(np.float32); N = acc(pr["attributes"]["NORMAL"], 3).astype(np.float32); UV = acc(pr["attributes"]["TEXCOORD_0"], 2).astype(np.float32); I = acc(pr["indices"], 1).astype(np.uint32).reshape(-1, 3)
H = float(P[:, 1].max()); low = P[P[:, 1] < 0.012 * H]
wheels = {}
for name, sx, sz in (("fl", 1, 1), ("fr", -1, 1), ("rl", 1, -1), ("rr", -1, -1)):
    m = low[(low[:, 0] * sx > 0) & (low[:, 2] * sz > 0)]; assert len(m) >= 3, "no ground contact found for wheel " + name
    x0, x1 = float(m[:, 0].min()), float(m[:, 0].max()); zc = float((m[:, 2].min() + m[:, 2].max()) / 2); xo = x1 if sx > 0 else x0
    face = P[(np.abs(P[:, 0] - xo) < 0.06 * H) & (np.abs(P[:, 2] - zc) < 0.5 * H) & (P[:, 1] > 0.2 * H) & (P[:, 1] < 0.45 * H)]
    r = float(sys.argv[3]) if len(sys.argv) > 3 else float(np.percentile(np.abs(face[:, 2] - zc), 97))
    wheels[name] = dict(xc=(x0 + x1) / 2, zc=zc, r=r, x0=x0 - 0.03 * H, x1=x1 + 0.05 * H)
r = float(np.median([w["r"] for w in wheels.values()]))            # one size for all four: a car's wheels match
owner = np.full(len(P), -1, np.int8); near = np.zeros(len(P), bool)
for k, (name, w) in enumerate(wheels.items()):
    w["r"] = r; d = np.hypot(P[:, 2] - w["zc"], P[:, 1] - r); slab = (P[:, 0] > w["x0"]) & (P[:, 0] < w["x1"]); owner[(d <= r * 1.03) & slab] = k; near |= (d <= r * 1.16) & slab & (P[:, 1] < r * 1.05)
to = owner[I]; tri = np.where((to[:, 0] >= 0) & (to[:, 0] == to[:, 1]) & (to[:, 1] == to[:, 2]), to[:, 0], -1)
# triangles that bridged a wheel and the body would stretch as it turns: they are thrown away
junk = (tri < 0) & (to >= 0).any(1); tri[junk] = -2
chunks = []; off = 0; views = []; accs = []; meshes = []; nodes = []
def view(data, target=None):
    global off
    raw = data.tobytes(); pad = (4 - off % 4) % 4
    if pad: chunks.append(b"\0" * pad); off += pad
    views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), **({"target": target} if target else {})}); chunks.append(raw); off += len(raw); return len(views) - 1
images = []
for im in j.get("images", []):
    v = j["bufferViews"][im["bufferView"]]; im = dict(im); im["bufferView"] = view(np.frombuffer(b, dtype=np.uint8, count=v["byteLength"], offset=bin0 + v.get("byteOffset", 0))); images.append(im)
def part(name, sel, centre):
    idx = I[sel]; used, inv = np.unique(idx, return_inverse=True); p = P[used] - np.array(centre, np.float32); ni = inv.reshape(-1).astype(np.uint32)
    a0 = len(accs); accs.append({"bufferView": view(p, 34962), "componentType": 5126, "count": len(p), "type": "VEC3", "min": p.min(0).tolist(), "max": p.max(0).tolist()})
    accs.append({"bufferView": view(N[used], 34962), "componentType": 5126, "count": len(p), "type": "VEC3"}); accs.append({"bufferView": view(UV[used], 34962), "componentType": 5126, "count": len(p), "type": "VEC2"})
    accs.append({"bufferView": view(ni, 34963), "componentType": 5125, "count": len(ni), "type": "SCALAR"})
    meshes.append({"name": name, "primitives": [{"attributes": {"POSITION": a0, "NORMAL": a0 + 1, "TEXCOORD_0": a0 + 2}, "indices": a0 + 3, "material": pr.get("material", 0)}]})
    nodes.append({"name": name, "mesh": len(meshes) - 1, "translation": [float(c) for c in centre]}); return len(idx)
report = {"dropped": int(junk.sum()), "body": part("body", tri == -1, (0, 0, 0))}
for k, (name, w) in enumerate(wheels.items()): report["wheel_" + name] = part("wheel_" + name, tri == k, (w["xc"], r, w["zc"]))
g = {"asset": {"version": "2.0", "generator": "promis split-wheels"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": meshes, "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": off}],
     "materials": j.get("materials", []), "textures": j.get("textures", []), "images": images, "samplers": j.get("samplers", []),
     "extras": {"wheels": {k: {"x": round(w["xc"], 4), "z": round(w["zc"], 4)} for k, w in wheels.items()}, "radius": round(r, 4), "height": round(H, 4)}}
for k in ("extensionsUsed", "extensionsRequired"):
    if j.get(k): g[k] = j[k]
js = json.dumps(g, separators=(",", ":")).encode(); js += b" " * ((4 - len(js) % 4) % 4); binb = b"".join(chunks); binb += b"\0" * ((4 - len(binb) % 4) % 4)
open(out, "wb").write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(binb), 0x004E4942) + binb)
print("wrote", out, "radius", round(r, 3), {k: v for k, v in report.items()}, {k: (round(w["xc"], 3), round(w["zc"], 3)) for k, w in wheels.items()})
