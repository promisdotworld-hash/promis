"""Runpod serverless entry. The image arrives as base64 in the request, so the worker never fetches a URL."""
import base64, binascii
import runpod
import engine

def handler(job):
    i = job.get("input") or {}
    try: data = base64.b64decode(i.get("image_base64") or "", validate=True)
    except (binascii.Error, ValueError): return {"error": "The reference image could not be read."}
    if not 100 < len(data) <= 6 * 1024 * 1024: return {"error": "The reference image must be under 6 MB."}
    res = max(64, min(320, int(i.get("resolution", 256)))); budget = max(2000, min(100000, int(i.get("triangles", 40000))))
    try: glb, stats = engine.generate(data, res, budget)
    except ValueError as e: return {"error": str(e)}
    return {"glb_base64": base64.b64encode(glb).decode(), "stats": stats}

engine.load()
runpod.serverless.start({"handler": handler})
