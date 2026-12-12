# Stands a generated model up straight. The 3D model is guessed from a picture taken at an angle, and often comes out leaning.
# It tries small tilts and keeps the one where the most of the model's underside touches the ground, then puts it back on y = 0.
#   python3 scripts/upright.py file.glb [more.glb ...]     (rewrites in place; figures with a skeleton are left alone)
import json, struct, sys, math, numpy as np
def rot(rx, rz):
    cx, sx, cz, sz = math.cos(rx), math.sin(rx), math.cos(rz), math.sin(rz)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
def score(p):
    y = p[:, 1]; lo = y.min(); h = y.max() - lo; base = p[y < lo + 0.03 * h]
    if len(base) < 3: return 0.0
    return float((base[:, 0].max() - base[:, 0].min()) * (base[:, 2].max() - base[:, 2].min())) / (h * h + 1e-9) * min(1.0, len(base) / (0.004 * len(p)))  # a wide footprint, not a single corner
def upright(path):
    b = bytearray(open(path, "rb").read()); jl = struct.unpack_from("<I", b, 12)[0]; j = json.loads(bytes(b[20:20 + jl])); bo = 20 + jl + 8
    if j.get("skins"): return "kept (has a skeleton)"
    prims = [p for m in j["meshes"] for p in m["primitives"]]; sl = []
    for p in prims:
        for key in ("POSITION", "NORMAL"):
            a = j["accessors"][p["attributes"][key]]; v = j["bufferViews"][a["bufferView"]]
            if v.get("byteStride", 12) != 12 or a["componentType"] != 5126: return "kept (unexpected layout)"
            sl.append((key, a, bo + v.get("byteOffset", 0) + a.get("byteOffset", 0), a["count"]))
    P = np.concatenate([np.frombuffer(bytes(b[o:o + n * 12]), dtype="<f4").reshape(-1, 3) for k, a, o, n in sl if k == "POSITION"]).astype(np.float64)
    sub = P[:: max(1, len(P) // 6000)]; best = (score(sub), 0.0, 0.0); s0 = best[0]
    for step, span in ((4, 32), (1, 4), (0.25, 1)):
        cx, cz = best[1], best[2]
        for ax in np.arange(cx - span, cx + span + 1e-9, step):
            for az in np.arange(cz - span, cz + span + 1e-9, step):
                s = score(sub @ rot(math.radians(ax), math.radians(az)).T)
                if s > best[0] * 1.02: best = (s, ax, az)
    tilt = math.hypot(best[1], best[2])
    ext = P.max(0) - P.min(0); tall = ext[1] > 1.3 * max(ext[0], ext[2])
    if tilt > (20 if tall else 37): return "kept (would turn %.0f deg, too much to trust)" % tilt
    if tilt < 1.5 or best[0] < s0 * 1.25: return "straight already (%.1f deg)" % tilt
    R = rot(math.radians(best[1]), math.radians(best[2])); Q = P @ R.T; lo, hi = Q.min(0), Q.max(0); shift = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    for k, a, o, n in sl:
        v = np.frombuffer(bytes(b[o:o + n * 12]), dtype="<f4").reshape(-1, 3).astype(np.float64) @ R.T
        if k == "POSITION": v = v - shift; a["min"] = v.min(0).tolist(); a["max"] = v.max(0).tolist()
        b[o:o + n * 12] = v.astype("<f4").tobytes()
    js = json.dumps(j, separators=(",", ":")).encode(); js += b" " * ((4 - len(js) % 4) % 4); rest = bytes(b[20 + jl:])
    open(path, "wb").write(struct.pack("<III", 0x46546C67, 2, 20 + len(js) + len(rest)) + struct.pack("<II", len(js), 0x4E4F534A) + js + rest); return "stood up: was leaning %.1f deg" % tilt
if __name__ == "__main__":
    for f in sys.argv[1:]: print(f.split("/")[-1], "-", upright(f))
