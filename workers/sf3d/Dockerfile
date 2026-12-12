FROM pytorch/pytorch:2.4.1-cuda12.1-cudnn9-devel
ENV DEBIAN_FRONTEND=noninteractive PIP_NO_CACHE_DIR=1 PYTHONUNBUFFERED=1 SF3D_REPO=/opt/sf3d USE_CUDA=1 USE_NATIVE_ARCH=0 CUDA_HOME=/usr/local/cuda
RUN apt-get update && apt-get install -y --no-install-recommends git build-essential ca-certificates && rm -rf /var/lib/apt/lists/*
RUN git clone https://github.com/Stability-AI/stable-fast-3d.git /opt/sf3d && cd /opt/sf3d && git checkout ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2 && rm -rf .git
RUN pip install einops==0.7.0 jaxtyping==0.2.31 omegaconf==2.3.0 transformers==4.42.3 open_clip_torch==2.24.0 trimesh==4.4.1 numpy==1.26.4 huggingface-hub==0.23.4 rembg==2.0.57 onnxruntime pynanoinstantmeshes==0.0.3 gpytoolbox==0.2.0 scipy runpod
RUN cd /opt/sf3d && pip install ./texture_baker/ ./uv_unwrapper/
RUN python -c "from transformers import Dinov2Model; Dinov2Model.from_pretrained('facebook/dinov2-large'); import open_clip; open_clip.create_model_and_transforms('ViT-B-32', pretrained='laion2b_s34b_b79k'); import rembg; rembg.new_session('u2net')"
WORKDIR /app
COPY sf3d/engine.py sf3d/handler.py ./
CMD ["python", "-u", "handler.py"]
