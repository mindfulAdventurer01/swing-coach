FROM node:22-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
ARG INSTALL_POSE=1
ARG INCLUDE_MODEL=0
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-liberation && rm -rf /var/lib/apt/lists/*
COPY requirements*.txt ./
RUN if [ "$INSTALL_POSE" = "1" ]; then \
    apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/* && pip install --no-cache-dir -r requirements.txt && python -m pip check && python -c "import mediapipe, av, numpy; from mediapipe.tasks.python import vision; print(vision.PoseLandmarker, av.__version__)"; \
    else pip install --no-cache-dir -r requirements-core.txt; fi
RUN groupadd --system swing && useradd --system --gid swing --create-home swing
COPY backend/ backend/
COPY scripts/check_pose_runtime.py scripts/check_pose_runtime.py
COPY models/ models/
COPY download_model.py /opt/swing/download_model.py
RUN if [ "$INCLUDE_MODEL" = "1" ]; then \
    python /opt/swing/download_model.py && \
    python -c "import av, mediapipe as mp; from mediapipe.tasks.python import BaseOptions, vision; opt=vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path='/opt/swing/models/pose_landmarker_full.task')); vision.PoseLandmarker.create_from_options(opt).close()"; fi
COPY licenses/ licenses/
COPY --from=frontend /app/frontend/dist frontend/dist
RUN mkdir /app/data && chown swing:swing /app/data
ENV HOME=/home/swing SWING_DATA_DIR=/app/data
USER swing
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 CMD python -c "from urllib.request import urlopen; import json; assert json.load(urlopen('http://127.0.0.1:8000/api/status',timeout=2))['app_id']=='swing-coach-local'"
CMD ["python","-m","uvicorn","backend.main:app","--host","0.0.0.0","--port","8000"]
