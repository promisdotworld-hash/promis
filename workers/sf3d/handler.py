"""Runpod serverless entry for the Stable Fast 3D worker. Same request and answer as the TripoSR worker."""
import base64, binascii
import runpod
import engine

def handler(job):
    i = job.get("input") or {}
    try: data = base64.b64decode(i.get("image_base64") or "", validate=True)
    except (binascii.Error, ValueError): return {"error": "The reference image could not be read."}
    if not 100 < len(data) <= 6 * 1024 * 1024: return {"error": "The reference image must be under 6 MB."}
    res = int(i.get("resolution", 256)); texture = int(i.get("texture") or (512 if res <= 128 else 1024 if res <= 256 else 2048)); texture = 512 if texture <= 512 else 1024 if texture <= 1024 else 2048
    budget = max(1500, min(100000, int(i.get("triangles", 40000))))
    try: glb, stats = engine.generate(data, texture, budget)
    except ValueError as e: return {"error": str(e)}
    if len(glb) > 7 * 1024 * 1024: return {"error": "The model came out too large to return."}
    return {"glb_base64": base64.b64encode(glb).decode(), "stats": stats}

runpod.serverless.start({"handler": handler})
