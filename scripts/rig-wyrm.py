# Gives a four-legged, winged creature that came as one still mesh a body that can fly: wings that hinge at the shoulder and again half way out,
# a neck, four legs and a tail of six bones, every bone unturned at rest. kit.wings flies it.
# The model stands on y = 0 with its head toward -x (as Tripo left the ember drake, drawn from its side) and its wings raised: a sheet hanging from the
# arm. Here it is turned to face +z, and each wing is laid flat for flight (rolled about its own arm so the sheet trails behind, then lowered).
#   python3 -I scripts/rig-wyrm.py in.glb out.glb
import json, struct, sys
import numpy as np
src, out = sys.argv[1], sys.argv[2]; TILT = 0.3   # how far she tips forward in flight (kit.wings tilt): her back slopes up to the shoulders when she stands
b = open(src, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + jl]); bin0 = 20 + jl + 8
pr = j["meshes"][0]["primitives"][0]
def acc(i, n):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a["componentType"]]
    return np.frombuffer(b, dtype=dt, count=a["count"] * n, offset=bin0 + v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, n)
P0 = acc(pr["attributes"]["POSITION"], 3).astype(np.float64); N0 = acc(pr["attributes"]["NORMAL"], 3).astype(np.float64); UV = acc(pr["attributes"]["TEXCOORD_0"], 2).astype(np.float32); I = acc(pr["indices"], 1).astype(np.uint32).reshape(-1)
turn = lambda A: np.stack([A[:, 2], A[:, 1], -A[:, 0]], 1)            # a quarter turn about y: the head comes round to +z
P, N = turn(P0), turn(N0); X, Y, Z = P[:, 0], P[:, 1], P[:, 2]; AX = np.abs(X); n = len(P)
sm = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))
# the tail: what lies behind the hips and low, followed along its curl
tail = (Z < -0.1) & (Y < 0.5) & (AX < 0.7); t = (-Z + X)[tail]; q = np.quantile(t, np.linspace(0, 1, 15)); knots = []
for k in range(7):
    lo, hi = q[k * 2], q[min(14, k * 2 + 2)]; m = tail.copy(); m[tail] = (t >= lo) & (t <= hi); knots.append(P[m].mean(0))
knots = np.array(knots); knots[0] = [0, knots[0][1], min(-0.08, knots[0][2])]
def seg(p):
    best = None
    for i in range(6):
        a, c = knots[i], knots[i + 1]; d = c - a; tt = np.clip(((p - a) @ d) / (d @ d), 0, 1); dist = np.linalg.norm(p - (a + np.outer(tt, d)), axis=1)
        best = (dist, np.full(len(p), i), tt) if best is None else tuple(np.where(dist < best[0], v, w) for v, w in zip((dist, np.full(len(p), i), tt), best))
    return best
names = ["root", "body", "wing_l", "tip_l", "wing_r", "tip_r", "head", "leg_l", "leg_r", "hind_l", "hind_r"] + ["tail%d" % i for i in range(6)] + ["tail_end"]; ix = {k: i for i, k in enumerate(names)}
Wt = np.zeros((n, len(names))); left = np.ones(n)
def give(k, a):
    global left
    a = np.minimum(left, np.clip(a, 0, 1)); Wt[:, ix[k]] += a; left = left - a
dist, si, tt = seg(P); tw = np.where(tail, sm(0.16, 0.1, dist) * sm(-0.06, -0.16, Z), 0)
for i in range(6):
    on = si == i; give("tail%d" % i, np.where(on & (tt >= 0.5), tw * (1.5 - tt if i < 5 else 1), 0) + np.where(on & (tt < 0.5), tw * (0.5 + tt), 0))
    if i < 5: give("tail%d" % (i + 1), np.where(on & (tt >= 0.5), tw * (tt - 0.5), 0))
    give("tail%d" % (i - 1) if i else "body", np.where(on & (tt < 0.5), tw * (0.5 - tt), 0))
inhead = sm(0.3, 0.4, Z) * sm(0.55, 0.7, Y) * (AX < 0.24)
wing = sm(0.13, 0.25, AX) * sm(0.42, 0.52, Y) * (1 - inhead)
root = {}; tipJ = {}; P_before = P.copy()
for s, sg in (("l", 1), ("r", -1)):
    # each wing is measured as it came (its arm, its sheet, its face) and turned as a whole to lie flat: arm out to the side and a little up, sheet trailing behind
    w = wing * (X * sg > 0); wv = P[w > 0.9]; band = P[(w > 0.2) & (w < 0.8)]; r0 = np.array([sg * 0.13, np.median(band[:, 1]) + 0.04, np.median(band[:, 2])]); root[s] = r0
    c = wv - wv.mean(0); _, _, vt = np.linalg.svd(c, full_matrices=False); e1 = vt[0] * np.sign(vt[0] @ (wv.mean(0) - r0)); top = wv[wv[:, 1] > np.quantile(wv[:, 1], 0.85)].mean(0) - wv.mean(0); e2 = vt[1] * -np.sign(vt[1] @ top)   # e2 runs from the arm (the top edge) across the sheet
    e2 = e2 - e1 * (e1 @ e2); e2 /= np.linalg.norm(e2); e3 = np.cross(e1, e2); d = 0.1; t1 = np.array([sg * np.cos(d), np.sin(d), 0.0]); t2 = np.array([0, -np.sin(TILT), -np.cos(TILT)]); t2 = t2 - t1 * (t1 @ t2); t2 /= np.linalg.norm(t2); t3 = np.cross(t1, t2)   # the sheet trails level once she has tipped forward into flight by TILT
    R = np.stack([t1, t2, t3], 1) @ np.stack([e1, e2, e3], 1).T; Pn = (P - r0) @ R.T + r0; Nn = N @ R.T; P = P + (Pn - P) * w[:, None]; N = N + (Nn - N) * w[:, None]
    reach = np.abs(P[w > 0.9][:, 0]).max(); tipJ[s] = r0 + t1 * (reach * 0.48 - 0.13) / np.cos(d)
N = N / np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; X, Y, Z = P[:, 0], P[:, 1], P[:, 2]; AX = np.abs(X)
for s, sg in (("l", 1), ("r", -1)):
    w = wing * (P_before[:, 0] * sg > 0); far = sm(abs(tipJ[s][0]) - 0.07, abs(tipJ[s][0]) + 0.07, AX); give("tip_" + s, w * far); give("wing_" + s, w * (1 - far))
give("head", inhead)
low = 1 - sm(0.2, 0.34, Y)
for s, sg in (("l", 1), ("r", -1)):
    side = (X * sg > 0.03); give("leg_" + s, low * side * sm(0.14, 0.22, Z)); give("hind_" + s, low * side * (1 - sm(0.14, 0.22, Z)) * sm(-0.16, -0.08, Z))
give("body", left)
order = np.argsort(-Wt, axis=1)[:, :4]; Wk = np.take_along_axis(Wt, order, 1); Wk = Wk / Wk.sum(1, keepdims=True); J4 = order.astype(np.uint16); W4 = Wk.astype(np.float32)
def centre(mask, yq):
    v = P[mask]; return [float(np.median(v[:, 0])), float(np.quantile(v[:, 1], yq)), float(np.median(v[:, 2]))]
bones = {"root": ([0, 0, 0], None), "body": ([0, float(np.median(Y[Wt[:, ix["body"]] > 0.9])), float(np.median(Z[Wt[:, ix["body"]] > 0.9]))], "root"),
         "wing_l": (root["l"].tolist(), "body"), "tip_l": (tipJ["l"].tolist(), "wing_l"), "wing_r": (root["r"].tolist(), "body"), "tip_r": (tipJ["r"].tolist(), "wing_r"),
         "head": ([0, 0.6, float(np.quantile(Z[inhead > 0.5], 0.1))], "body")}
for k in ("leg_l", "leg_r", "hind_l", "hind_r"): bones[k] = (centre(Wt[:, ix[k]] > 0.6, 1.0), "body")
for i in range(6): bones["tail%d" % i] = (knots[i].tolist(), "tail%d" % (i - 1) if i else "body")
bones["tail_end"] = (knots[6].tolist(), "tail5")
# write: one skinned mesh, the skeleton, and a still Idle clip so the game has something to play
chunks = []; off = 0; views = []; accs = []
def view(data, target=None):
    global off
    raw = data.tobytes(); pad = (4 - off % 4) % 4
    if pad: chunks.append(b"\0" * pad); off += pad
    views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), **({"target": target} if target else {})}); chunks.append(raw); off += len(raw); return len(views) - 1
def A(data, ct, ty, target=None, mm=False):
    a = {"bufferView": view(data, target), "componentType": ct, "count": len(data), "type": ty}
    if mm: a["min"] = data.min(0).tolist(); a["max"] = data.max(0).tolist()
    accs.append(a); return len(accs) - 1
images = []
for im in j.get("images", []):
    v = j["bufferViews"][im["bufferView"]]; im = dict(im); im["bufferView"] = view(np.frombuffer(b, dtype=np.uint8, count=v["byteLength"], offset=bin0 + v.get("byteOffset", 0))); images.append(im)
Pf = P.astype(np.float32); Pf[:, 1] -= Pf[:, 1].min(); lift = float(P[:, 1].min())
attrs = {"POSITION": A(Pf, 5126, "VEC3", 34962, True), "NORMAL": A(N.astype(np.float32), 5126, "VEC3", 34962), "TEXCOORD_0": A(UV, 5126, "VEC2", 34962), "JOINTS_0": A(J4, 5123, "VEC4", 34962), "WEIGHTS_0": A(W4, 5126, "VEC4", 34962)}
indices = A(I, 5125, "SCALAR", 34963)
world = {k: np.array(v[0]) - np.array([0, lift, 0]) * (k != "root") for k, v in bones.items()}
nodes = [{"name": "wyrm", "mesh": 0, "skin": 0}]; nid = {}
for k in names: nid[k] = len(nodes); par = bones[k][1]; nodes.append({"name": k, "translation": (world[k] - (world[par] if par else 0)).tolist()})
for k in names:
    par = bones[k][1]
    if par: nodes[nid[par]].setdefault("children", []).append(nid[k])
ibm = np.zeros((len(names), 16), np.float32)
for i, k in enumerate(names): ibm[i] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -world[k][0], -world[k][1], -world[k][2], 1]
ib = A(ibm, 5126, "MAT4"); tacc = A(np.array([0, 2], np.float32).reshape(-1), 5126, "SCALAR", None, False); accs[tacc]["min"] = [0]; accs[tacc]["max"] = [2]; racc = A(np.array([[0, 0, 0, 1], [0, 0, 0, 1]], np.float32), 5126, "VEC4")
g = {"asset": {"version": "2.0", "generator": "promis rig-wyrm"}, "scene": 0, "scenes": [{"nodes": [0, nid["root"]]}], "nodes": nodes, "meshes": [{"primitives": [{"attributes": attrs, "indices": indices, "material": pr.get("material", 0)}]}],
     "skins": [{"joints": [nid[k] for k in names], "inverseBindMatrices": ib, "skeleton": nid["root"]}], "animations": [{"name": "Idle", "samplers": [{"input": tacc, "output": racc, "interpolation": "LINEAR"}], "channels": [{"sampler": 0, "target": {"node": nid["body"], "path": "rotation"}}]}],
     "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": off}], "materials": j.get("materials", []), "textures": j.get("textures", []), "images": images, "samplers": j.get("samplers", [])}
js = json.dumps(g, separators=(",", ":")).encode(); js += b" " * ((4 - len(js) % 4) % 4); binb = b"".join(chunks); binb += b"\0" * ((4 - len(binb) % 4) % 4)
open(out, "wb").write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(binb), 0x004E4942) + binb)
E = I.reshape(-1, 3); grow = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) / np.maximum(1e-6, np.linalg.norm(P_before[E[:, 0]] - P_before[E[:, 1]], axis=1)); print("stretched triangles", int((grow > 4).sum()), np.round(P_before[E[grow > 4][:6, 0]], 2).tolist())
print("wrote", out, "height", round(float(Pf[:, 1].max()), 3), "half span", round(float(np.abs(Pf[:, 0]).max()), 3), {k: [round(float(c), 2) for c in world[k]] for k in names}, "share", {k: round(float(Wt[:, ix[k]].mean()), 3) for k in names})
