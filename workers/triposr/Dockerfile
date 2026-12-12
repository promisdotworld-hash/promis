FROM pytorch/pytorch:2.6.0-cuda12.4-cudnn9-runtime
ENV DEBIAN_FRONTEND=noninteractive PIP_NO_CACHE_DIR=1 PYTHONUNBUFFERED=1 TRIPOSR_REPO=/opt/TripoSR TRIPOSR_WEIGHTS=/opt/weights
RUN apt-get update && apt-get install -y --no-install-recommends git curl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN pip install "transformers==4.49.0" einops omegaconf trimesh huggingface-hub imageio scikit-image scipy fast-simplification pillow "rembg==2.0.87" onnxruntime runpod
RUN git clone https://github.com/VAST-AI-Research/TripoSR.git /opt/TripoSR && cd /opt/TripoSR && git checkout 107cefdc244c39106fa830359024f6a2f1c78871 && rm -rf .git
RUN mkdir -p /opt/weights && curl -fL -o /opt/weights/model.ckpt https://huggingface.co/stabilityai/TripoSR/resolve/main/model.ckpt && curl -fL -o /opt/weights/config.yaml https://huggingface.co/stabilityai/TripoSR/resolve/main/config.yaml
RUN python -c "import rembg; rembg.new_session('u2net')"
WORKDIR /app
COPY shims ./shims
COPY engine.py handler.py ./
CMD ["python", "-u", "handler.py"]
