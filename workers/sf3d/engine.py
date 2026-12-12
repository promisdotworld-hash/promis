"""Promis 3D worker: Stable Fast 3D. One image in, one textured GLB out.
Licence: Stability AI Community License (free commercial use under 1,000,000 USD annual revenue). The weights are gated: the worker needs a Hugging Face token whose account has accepted the licence."""
import os, sys, io, time, json
CACHE = "/runpod-volume/huggingface-cache"
if os.path.isdir(CACHE) and "HF_HOME" not in os.environ: os.environ["HF_HOME"] = CACHE  # Runpod's cached-model store, when the endpoint has one
sys.path.insert(0, os.environ.get("SF3D_REPO", "/opt/sf3d"))
import numpy as np, torch, trimesh
from PIL import Image
from scipy import ndimage

_model = None; _session = None
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

def load():
    global _model
    if _model is None:
        from sf3d.system import SF3D
        _model = SF3D.from_pretrained(os.environ.get("SF3D_WEIGHTS", "stabilityai/stable-fast-3d"), config_name="config.yaml", weight_name="model.safetensors")
        _model.to(DEVICE); _model.eval(); _model.baker = _cpu_baker()
    return _model

def _cpu_baker():
    """The texture baker is compiled for the CPU only (no CUDA compiler in the image), so its inputs are moved to the CPU and its results moved back."""
    from texture_baker import TextureBaker
    class CpuBaker(TextureBaker):
        def rasterize(self, uv, face_indices, bake_resolution):
            return super().rasterize(uv.detach().float().cpu(), face_indices.detach().cpu(), bake_resolution).to(uv.device)
        def interpolate(self, attr, rast, face_indices):
            return super().interpolate(attr.detach().float().cpu(), rast.detach().float().cpu(), face_indices.detach().cpu()).to(attr.device)
    return CpuBaker()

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
    global _session
    from sf3d.utils import resize_foreground
    im = Image.open(io.BytesIO(data)); im.load()
    if im.width * im.height > 4096 * 4096: raise ValueError("The reference image is too large.")
    im = im.convert("RGBA"); cut = bool(np.asarray(im)[..., 3].min() < 128)
    if not cut:
        import rembg
        if _session is None: _session = rembg.new_session("u2net")
        im = rembg.remove(im, session=_session).convert("RGBA")
    im = clean_alpha(im)
    if int((np.asarray(im)[..., 3] > 0).sum()) < 400: raise ValueError("No subject could be found in the reference image.")
    return resize_foreground(im, 0.85), not cut

def retone(mesh, ref):
    """Stable Fast 3D removes lighting from the colour, which turns dark subjects pale. This gives the texture the same spread of light and dark as the reference image (its darkest tenth as dark as the reference's darkest tenth, and so on) and the same strength of colour. Hue is left alone. Surfaces are made matte: these are painted game assets, not polished metal."""
    mat = mesh.visual.material; tex = getattr(mat, "baseColorTexture", None)
    if tex is None: return None
    t = np.asarray(tex.convert("RGB")).astype(np.float32) / 255.0; r = np.asarray(ref.convert("RGBA")).astype(np.float32) / 255.0
    fg = r[r[..., 3] > 0.9][:, :3]; used = t.sum(-1) > 0.02
    if len(fg) < 100 or used.sum() < 100: return None
    W = np.array([0.2126, 0.7152, 0.0722], np.float32); lt = t @ W; lf = fg @ W
    q = np.linspace(0, 1, 65); src = np.maximum.accumulate(np.quantile(lt[used], q) + np.arange(65) * 1e-6); dst = np.quantile(lf, q)
    ln = np.interp(lt, src, dst); out = t * (ln / np.maximum(lt, 1e-4))[..., None]
    spread = lambda x, l: float(np.mean(np.abs(x - l[..., None]))); k = float(np.clip(spread(fg, lf) / max(spread(out[used], ln[used]), 1e-4), 0.8, 1.8))
    out = ln[..., None] + (out - ln[..., None]) * k
    img = Image.fromarray((np.clip(out, 0, 1) * 255.0 + 0.5).astype(np.uint8)); img.format = "JPEG"; mat.baseColorTexture = img
    mat.roughnessFactor = max(float(mat.roughnessFactor or 0.8), 0.85); mat.metallicFactor = 0.0
    return {"light_before": round(float(lt[used].mean()), 3), "light_after": round(float(ln[used].mean()), 3), "colour": round(k, 2)}

def slim(mesh, size):
    """Smaller textures for smaller things, and the surface-detail map stored as JPEG."""
    mat = mesh.visual.material
    for name in ("baseColorTexture", "normalTexture"):
        im = getattr(mat, name, None)
        if im is None: continue
        if im.width > size: im = im.resize((size, size), Image.LANCZOS)
        im = im.convert("RGB"); im.format = "JPEG"; setattr(mat, name, im)

def generate(data: bytes, texture: int = 1024, triangles: int = 40000):
    t0 = time.time(); model = load(); t1 = time.time()
    image, removed = prepare(data); t2 = time.time()
    with torch.no_grad():
        if DEVICE == "cuda":
            with torch.autocast(device_type="cuda", dtype=torch.bfloat16): mesh, _ = model.run_image(image, bake_resolution=max(texture, 1024), remesh="triangle", vertex_count=max(1000, triangles // 2))
        else: mesh, _ = model.run_image(image, bake_resolution=max(texture, 1024), remesh="triangle", vertex_count=max(1000, triangles // 2))
    t3 = time.time(); gamma = retone(mesh, image); slim(mesh, texture)
    mesh.apply_transform(trimesh.transformations.rotation_matrix(np.pi, [0, 1, 0]))  # front toward +Z, like the other worker
    lo, hi = mesh.bounds; mesh.apply_translation([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    glb = mesh.export(file_type="glb", include_normals=True); t4 = time.time()
    return glb, {"model": "sf3d", "device": DEVICE, "texture": texture, "triangles": int(len(mesh.faces)), "background_removed": removed, "retone": gamma, "load_s": round(t1 - t0, 2), "prepare_s": round(t2 - t1, 2), "generate_s": round(t3 - t2, 2), "finish_s": round(t4 - t3, 2), "bytes": len(glb)}

if __name__ == "__main__":
    glb, stats = generate(open(sys.argv[1], "rb").read(), int(sys.argv[3]) if len(sys.argv) > 3 else 1024, int(sys.argv[4]) if len(sys.argv) > 4 else 40000)
    open(sys.argv[2], "wb").write(glb); print("RESULT " + json.dumps(stats))
