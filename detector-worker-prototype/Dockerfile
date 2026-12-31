# Private trial only. No secret or model weights in Git.
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY worker.py fetch_model.py ./
RUN python fetch_model.py
ENV DETECTOR_MODEL_PATH=/app/frames_fp16w.onnx DETECTOR_BIND=0.0.0.0 DETECTOR_THREADS=2
EXPOSE 8080
CMD ["python","-u","worker.py"]
