import numpy as np, torch
from skimage import measure
def marching_cubes(vol, level):
    v, f, _, _ = measure.marching_cubes(vol.detach().cpu().numpy().astype(np.float32), float(level))
    return torch.from_numpy(np.ascontiguousarray(v[:, [2, 1, 0]], dtype=np.float32)), torch.from_numpy(np.ascontiguousarray(f, dtype=np.int64))
