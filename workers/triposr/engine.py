"""Promis 3D worker: one image in, one game-ready GLB out. The model is TripoSR (MIT). Background removal is rembg with u2net (MIT, Apache 2.0)."""
import os, sys, io, time, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "shims"), os.environ.get("TRIPOSR_REPO", "/opt/TripoSR")]
import numpy as np, torch, trimesh
from PIL import Image
from scipy import ndimage

_model = None; _session = None
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

def load():
    global _model
    if _model is None:
        from tsr.system import TSR
        _model = TSR.from_pretrained(os.environ.get("TRIPOSR_WEIGHTS", "/opt/weights"), config_name="config.yaml", weight_name="model.ckpt")
        _model.renderer.set_chunk_size(8192 if DEVICE == "cuda" else 4096); _model.to(DEVICE)
    return _model

def clean_alpha(im):
    """Keeps the solid subject and drops soft glow, haze and specks around it, so they do not become geometry."""
    a = np.asarray(im.convert("RGBA")).copy(); alpha = a[..., 3]; r = max(1, round(min(alpha.shape) / 512))
    core = ndimage.binary_opening(alpha >= 250, iterations=r); lab, n = ndimage.label(core)
    if n == 0: core = alpha >= 128
    elif n > 1:
        sizes = ndimage.sum(core, lab, range(1, n + 1)); core = np.isin(lab, 1 + np.flatnonzero(sizes >= 0.03 * sizes.max()))
    solid = ndimage.binary_dilation(core, iterations=r + 1) & (alpha >= 200)
    a[..., 3] = np.where(solid, 255, 0); a[~solid, :3] = 0
    return Image.fromarray(a)

def prepare(data: bytes):
    """Cuts the subject out if the image has no transparency, centres it, and puts it on the grey the model was trained on."""
    global _session
    from tsr.utils import resize_foreground
    im = Image.open(io.BytesIO(data)); im.load()
    if im.width * im.height > 4096 * 4096: raise ValueError("The reference image is too large.")
    im = im.convert("RGBA"); cut = bool(np.asarray(im)[..., 3].min() < 128)
    if not cut:
        import rembg
        if _session is None: _session = rembg.new_session("u2net")
        im = rembg.remove(im, session=_session).convert("RGBA")
    im = clean_alpha(im)
    if int((np.asarray(im)[..., 3] > 0).sum()) < 400: raise ValueError("No subject could be found in the reference image.")
    a = np.asarray(resize_foreground(im, 0.85)).astype(np.float32) / 255.0
    rgb = a[..., :3] * a[..., 3:4] + 0.5 * (1 - a[..., 3:4])
    return Image.fromarray((rgb * 255).astype(np.uint8)), not cut

def finish(m: trimesh.Trimesh, budget: int):
    """Upright with the front toward +Z, loose fragments dropped, within the triangle budget, colour in linear light, standing on the ground, with normals."""
    before = int(len(m.faces))
    if m.volume < 0: m.invert()
    m.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0])); m.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [0, 1, 0]))
    parts = m.split(only_watertight=False); dropped = 0
    if len(parts) > 1:
        keep = [p for p in parts if len(p.faces) >= max(50, 0.01 * before)]
        if keep: dropped = len(parts) - len(keep); m = trimesh.util.concatenate(keep)
    colours = np.asarray(m.visual.vertex_colors).copy()
    c = colours[:, :3].astype(np.float32) / 255.0; c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); colours[:, :3] = np.clip(c * 255.0 + 0.5, 0, 255).astype(np.uint8)
    pts = np.asarray(m.vertices).copy()
    if len(m.faces) > budget:
        import fast_simplification
        from scipy.spatial import cKDTree
        v, f = fast_simplification.simplify(pts.astype(np.float32), np.asarray(m.faces), target_count=budget)
        _, idx = cKDTree(pts).query(v); m = trimesh.Trimesh(vertices=v, faces=f, vertex_colors=colours[idx], process=False)
    else:
        m = trimesh.Trimesh(vertices=pts, faces=np.asarray(m.faces), vertex_colors=colours, process=False)
    lo, hi = m.bounds; m.apply_translation([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    _ = m.vertex_normals
    return m, {"triangles_from_model": before, "triangles": int(len(m.faces)), "fragments_dropped": dropped}

def generate(data: bytes, resolution: int = 256, budget: int = 40000):
    t0 = time.time(); model = load(); t1 = time.time()
    image, removed = prepare(data); t2 = time.time()
    with torch.no_grad():
        codes = model([image], device=DEVICE)
        mesh = model.extract_mesh(codes, True, resolution=resolution)[0]
    t3 = time.time(); mesh, stats = finish(mesh, budget)
    glb = mesh.export(file_type="glb", include_normals=True); t4 = time.time()
    return glb, {**stats, "device": DEVICE, "resolution": resolution, "background_removed": removed, "load_s": round(t1 - t0, 2), "prepare_s": round(t2 - t1, 2), "generate_s": round(t3 - t2, 2), "finish_s": round(t4 - t3, 2), "bytes": len(glb)}

if __name__ == "__main__":
    glb, stats = generate(open(sys.argv[1], "rb").read(), int(sys.argv[3]) if len(sys.argv) > 3 else 256, int(sys.argv[4]) if len(sys.argv) > 4 else 40000)
    open(sys.argv[2], "wb").write(glb); print("RESULT " + json.dumps(stats))
