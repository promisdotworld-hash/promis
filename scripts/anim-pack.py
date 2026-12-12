#!/usr/bin/env python3
"""ANIM 2026-12-02: packs the Quaternius Universal Animation Library (CC0) into Promis's own compact clip pack.

Reads the Standard GLB (root motion off), keeps the body bones (no fingers), samples every chosen clip at 30 fps,
stores rotations as int16 quaternions and the pelvis position in millimetres, and measures each loop's natural
ground speed (per metre of hip height) so the engine can match stride to the controller's speed.
The raw download is never shipped; only this pack is.

Usage: python3 scripts/anim-pack.py <UAL1_Standard.glb> <out.json>
"""
import base64, json, struct, sys
import numpy as np

FPS = 30
KEEP = ["root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head",
        "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
        "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]
LOOPS = {"Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Crouch_Fwd_Loop", "Crouch_Idle_Loop", "Jump_Loop", "Swim_Fwd_Loop", "Swim_Idle_Loop",
         "Driving_Loop", "Sitting_Idle_Loop", "Sitting_Talking_Loop", "Idle_Talking_Loop", "Pistol_Idle_Loop", "Spell_Simple_Idle_Loop", "Dance_Loop",
         "Walk_Formal_Loop", "Push_Loop", "Idle_Torch_Loop", "Sword_Idle"}
SKIP = {"A_TPose"}
GAITS = {"Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Crouch_Fwd_Loop", "Walk_Formal_Loop", "Swim_Fwd_Loop", "Push_Loop"}


def read_glb(path):
    b = open(path, "rb").read()
    jl = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    o = 20 + jl
    bl = struct.unpack("<I", b[o:o + 4])[0]
    return j, b[o + 8:o + 8 + bl]


def accessor(j, binb, i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    n = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
    assert a["componentType"] == 5126
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", 4 * n)
    out = np.zeros((a["count"], n), np.float32)
    for k in range(a["count"]):
        out[k] = struct.unpack_from("<" + "f" * n, binb, off + k * stride)
    return out


def qmul(a, b):
    ax, ay, az, aw = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    bx, by, bz, bw = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qrot(q, v):
    u = q[..., :3]; w = q[..., 3:4]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def slerp_track(times, vals, t, is_q):
    i = np.clip(np.searchsorted(times, t, side="right") - 1, 0, len(times) - 1)
    j2 = np.clip(i + 1, 0, len(times) - 1)
    span = np.maximum(times[j2] - times[i], 1e-6)
    f = np.clip((t - times[i]) / span, 0, 1)[:, None]
    a, b = vals[i], vals[j2]
    if is_q:
        d = np.sum(a * b, -1, keepdims=True)
        b = np.where(d < 0, -b, b)
        r = a * (1 - f) + b * f
        return r / np.linalg.norm(r, axis=-1, keepdims=True)
    return a * (1 - f) + b * f


def main(src, out):
    j, binb = read_glb(src)
    nodes = j["nodes"]
    names = [n.get("name", "") for n in nodes]
    parent = [-1] * len(nodes)
    for i, n in enumerate(nodes):
        for c in n.get("children", []):
            parent[c] = i
    idx = {names[i]: i for i in range(len(nodes))}
    keep = [k for k in KEEP if k in idx]
    rest = {}
    for k in keep:
        n = nodes[idx[k]]
        rest[k] = {"t": n.get("translation", [0, 0, 0]), "r": n.get("rotation", [0, 0, 0, 1])}
    # the root's parents (armature, scene node) folded into one rotation so the pack is y up
    up = np.array([0, 0, 0, 1.0])
    p = parent[idx["root"]]
    chain = []
    while p >= 0:
        chain.append(nodes[p]); p = parent[p]
    for n in reversed(chain):
        up = qmul(up, np.array(n.get("rotation", [0, 0, 0, 1.0])))
    kp = {k: (keep.index(names[parent[idx[k]]]) if parent[idx[k]] >= 0 and names[parent[idx[k]]] in keep else -1) for k in keep}

    def fk(local_r, local_t):
        """world rotation and position of every kept bone, frames x bones"""
        F = local_r.shape[0]
        wr = np.zeros((F, len(keep), 4)); wp = np.zeros((F, len(keep), 3))
        for bi, k in enumerate(keep):
            pi = kp[k]
            if pi < 0:
                wr[:, bi] = qmul(np.broadcast_to(up, (F, 4)), local_r[:, bi]); wp[:, bi] = qrot(np.broadcast_to(up, (F, 4)), local_t[:, bi])
            else:
                wr[:, bi] = qmul(wr[:, pi], local_r[:, bi]); wp[:, bi] = wp[:, pi] + qrot(wr[:, pi], local_t[:, bi])
        return wr, wp

    r0 = np.array([[rest[k]["r"] for k in keep]], np.float64)
    t0 = np.array([[rest[k]["t"] for k in keep]], np.float64)
    _, wp0 = fk(r0, t0)
    hip_h = float(wp0[0, keep.index("pelvis"), 1] - min(wp0[0, keep.index("foot_l"), 1], wp0[0, keep.index("foot_r"), 1]))
    clips = {}
    for a in j["animations"]:
        nm = a["name"]
        if nm in SKIP:
            continue
        ch = {}
        dur = 0
        for c in a["channels"]:
            node = c["target"]["node"]; path = c["target"]["path"]
            if names[node] not in keep or path not in ("rotation", "translation"):
                continue
            s = a["samplers"][c["sampler"]]
            tt = accessor(j, binb, s["input"])[:, 0]; vv = accessor(j, binb, s["output"])
            ch[(names[node], path)] = (tt, vv); dur = max(dur, float(tt[-1]))
        F = max(2, int(round(dur * FPS)) + 1)
        ts = np.linspace(0, dur, F)
        lr = np.repeat(r0, F, 0).copy(); lt = np.repeat(t0, F, 0).copy()
        for bi, k in enumerate(keep):
            if (k, "rotation") in ch:
                lr[:, bi] = slerp_track(*ch[(k, "rotation")], ts, True)
            if (k, "translation") in ch:
                lt[:, bi] = slerp_track(*ch[(k, "translation")], ts, False)
        # sign continuity so int16 quaternions blend without flips
        for bi in range(len(keep)):
            for f in range(1, F):
                if np.dot(lr[f, bi], lr[f - 1, bi]) < 0:
                    lr[f, bi] = -lr[f, bi]
        q16 = np.clip(np.round(lr * 32767), -32767, 32767).astype("<i2")
        pel = lt[:, keep.index("pelvis")]
        p16 = np.clip(np.round(pel * 1000), -32767, 32767).astype("<i2")
        entry = {"dur": round(dur, 4), "frames": F, "loop": nm in LOOPS,
                 "q": base64.b64encode(q16.tobytes()).decode(), "p": base64.b64encode(p16.tobytes()).decode()}
        if nm in GAITS:
            _, wp = fk(lr, lt)
            pel_w = wp[:, keep.index("pelvis")]
            # the speed at which a planted foot moves back under the body: the ground speed with no slide
            vs = []
            for foot in ("ball_l", "ball_r"):
                fw = wp[:, keep.index(foot)] - pel_w
                low = wp[:, keep.index(foot), 1] < wp[:, keep.index(foot), 1].min() + 0.006
                d = np.linalg.norm(np.diff(fw[:, [0, 2]], axis=0), axis=1) * FPS * (F - 1) / max(dur * FPS, 1e-3)
                m = low[1:] & low[:-1]
                if m.sum() >= 2:
                    vs.append(float(np.percentile(d[m], 40)))
            if vs:
                entry["speed"] = round(float(np.mean(vs)) / hip_h, 4)  # ground speed in hip heights per second
        clips[nm] = entry
    pack = {"v": 1, "source": "Quaternius Universal Animation Library (Standard), CC0 1.0, https://quaternius.com/packs/universalanimationlibrary.html",
            "fps": FPS, "hip": round(hip_h, 4), "up": [float(x) for x in up],
            "bones": [{"name": k, "parent": kp[k], "t": [round(float(x), 6) for x in rest[k]["t"]], "r": [round(float(x), 6) for x in rest[k]["r"]]} for k in keep],
            "clips": clips}
    json.dump(pack, open(out, "w"), separators=(",", ":"))
    print("bones", len(keep), "clips", len(clips), "hip", hip_h, "bytes", len(json.dumps(pack)))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
