# Promis 3D worker: TripoSR

One image in, one game-ready GLB out, as a Runpod serverless worker.

Licences: TripoSR code and weights are MIT (https://huggingface.co/stabilityai/TripoSR). Background removal is rembg (MIT) with the u2net model (Apache 2.0).

## What it does
1. Cuts the subject out if the image has no transparency, centres it.
2. Runs TripoSR and extracts a mesh with colour per vertex.
3. Turns it upright with the front toward +Z, drops loose fragments, simplifies to the triangle budget (40,000 by default), converts colour to linear light, puts it on the ground, writes normals.

## Request and answer
    { "input": { "image_base64": "...", "resolution": 256, "triangles": 40000 } }
    { "glb_base64": "...", "stats": { ... } }   or   { "error": "..." }

The image travels inside the request, so the worker never fetches a URL.

## Tested
`engine.py` and `handler.py` (through Runpod's local test mode) were run on a 2 core CPU on 2026-11-16: about 50 seconds per model at resolution 256.
The Docker image and the GPU path are tested only once a job has gone through the live endpoint.

## Notes
`transformers` must stay at 4.x: version 5 renamed the image encoder's layers and the checkpoint no longer loads.
`shims/torchmcubes.py` replaces the compiled marching cubes module with scikit-image.
TripoSR is pinned to commit 107cefdc244c39106fa830359024f6a2f1c78871.

## Local run
    TRIPOSR_REPO=/path/to/TripoSR TRIPOSR_WEIGHTS=/path/to/weights python engine.py reference.png model.glb 256 40000
