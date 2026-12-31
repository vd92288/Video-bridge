"""Reproducible pull of licensed original model; never download user media."""
import hashlib,pathlib,urllib.request
from worker import REV,SHA
base=f'https://huggingface.co/nakas/gpttrace-video-v8/resolve/{REV}/'
p=pathlib.Path('/app/frames_fp16w.onnx')
urllib.request.urlretrieve(base+'onnx/frames_fp16w.onnx',p)
with p.open('rb') as f:
    if hashlib.file_digest(f,'sha256').hexdigest()!=SHA:
        p.unlink();raise RuntimeError('Pinned model checksum mismatch')
urllib.request.urlretrieve(base+'ATTRIBUTION.md','/app/GPTTrace-ATTRIBUTION.md')
