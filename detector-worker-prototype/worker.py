"""Private research-only Video Bridge detector worker.
Model: GPTTrace AI-video detector v8 (per-frame graph), CC BY-SA 4.0;
https://huggingface.co/nakas/gpttrace-video-v8
No URL fetch, video reconstruction, media storage, probabilities or authenticity verdicts.
"""
import base64,binascii,hashlib,hmac,io,json,math,os,resource,threading,time
from http.server import BaseHTTPRequestHandler,HTTPServer
from socketserver import ThreadingMixIn
from pathlib import Path
from PIL import Image
import numpy as np
import onnxruntime as ort

REV='871aa986c6df888d35b6e7747d3d6b5eeac65226'
SHA='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819'
THRESHOLD=2.0797
N_FRAMES=8
MAX_ENCODED=1_200_000
MAX_BODY=10_000_000
Image.MAX_IMAGE_PIXELS=448*448
ACTIVE=threading.BoundedSemaphore(1)

def sha256(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def validate_frames(body):
    if not isinstance(body,dict) or set(body)!={'frames'}:raise ValueError('Supply only frames, no URLs or metadata.')
    frames=body['frames']
    if not isinstance(frames,list) or len(frames)!=N_FRAMES:raise ValueError('Exactly 8 ordered lossless PNG frames are required for this prototype.')
    data=[];previous=-1.0
    for frame in frames:
        if not isinstance(frame,dict) or set(frame)!={'timeSeconds','pngBase64'}:raise ValueError('Invalid frame fields.')
        t=frame['timeSeconds'];encoded=frame['pngBase64']
        if isinstance(t,bool) or not isinstance(t,(int,float)) or not math.isfinite(t) or not previous<t<=86400 or t<0:raise ValueError('Invalid or nonincreasing frame offset.')
        if not isinstance(encoded,str) or len(encoded)>MAX_ENCODED or len(encoded)%4:raise ValueError('Invalid or oversized image encoding.')
        try:b=base64.b64decode(encoded,validate=True)
        except (ValueError,binascii.Error):raise ValueError('Invalid base64.')
        if not b.startswith(b'\x89PNG\r\n\x1a\n'):raise ValueError('Use lossless PNG, not JPEG or a video.')
        try:
            with Image.open(io.BytesIO(b)) as img:
                if img.format!='PNG' or img.size!=(448,448) or img.mode!='RGB' or getattr(img,'n_frames',1)!=1:raise ValueError('Each frame must be single-frame 448x448 RGB PNG.')
                img.verify()
            with Image.open(io.BytesIO(b)) as img:a=np.array(img,dtype=np.uint8)
        except (OSError,Image.DecompressionBombError,ValueError) as e:raise ValueError('Invalid 448x448 RGB PNG.') from e
        data.append((float(t),a,hashlib.sha256(a.tobytes()).hexdigest()))
        previous=t
    if data[-1][0]-data[0][0]>15:raise ValueError('Sample window exceeds 15 seconds.')
    return data

class Detector:
    def __init__(self,path,threads):
        assert sha256(path)==SHA,'Pinned model hash mismatch'
        opts=ort.SessionOptions();opts.intra_op_num_threads=threads;opts.inter_op_num_threads=1
        opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
        opts.enable_cpu_mem_arena=False;opts.enable_mem_pattern=False
        opts.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        opts.add_session_config_entry('session.disable_prepacking','1')
        self.session=ort.InferenceSession(str(path),sess_options=opts,providers=['CPUExecutionProvider'])
        assert self.session.get_inputs()[0].name=='pixel_values' and self.session.get_inputs()[0].shape==[1,3,448,448]
        self.threads=threads
    def score(self,frames):
        start=time.monotonic();scores=[]
        for _,a,_ in frames:
            x=np.ascontiguousarray(a.astype(np.float32).transpose(2,0,1)[None]/127.5-1)
            v=float(self.session.run(['logit'],{'pixel_values':x})[0].item())
            if not math.isfinite(v):raise RuntimeError('Non-finite model output.')
            scores.append(v)
        med=float(np.median(scores))
        return {'model':'GPTTrace AI-video detector v8 per-frame original','modelRevision':REV,'modelSha256':SHA,'sampleCount':len(frames),'sampleOffsetsSeconds':[t for t,_,_ in frames],'samplePixelSha256':[h for _,_,h in frames],'perFrameLogits':scores,'medianLogit':med,'threshold':THRESHOLD,'thresholdSignal':'above_threshold' if med>THRESHOLD else 'not_above_threshold','provenance':'not_checked','limitations':'Experimental generated-video signal only, not proof of AI or authentic origin. Eight samples are not all video frames. Face swaps, partial edits, low resolution, and compression require other checks. No audio examined.','elapsedSeconds':round(time.monotonic()-start,3),'processPeakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'threads':self.threads}

class Server(ThreadingMixIn,HTTPServer):
    daemon_threads=True
    allow_reuse_address=True
class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,format,*args):pass # never log request URL, credential or frame data
    def respond(self,code,body):
        b=json.dumps(body,allow_nan=False).encode();self.send_response(code)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        self.send_header('Connection','close')
        self.send_header('Content-Length',str(len(b)));self.end_headers()
        try:self.wfile.write(b)
        except (BrokenPipeError,ConnectionResetError):pass
        self.close_connection=True
    def authorized(self):
        presented=self.headers.get('Authorization','')
        return hmac.compare_digest(presented.encode('utf-8'),('Bearer '+self.server.token).encode('utf-8'))
    def do_GET(self):
        if self.path!='/health':return self.respond(404,{'error':'Not found.'})
        # Non-sensitive startup probe only. Model ready iff server opened.
        self.respond(200,{'ready':True,'experimental':True,'modelRevision':REV})
    def do_POST(self):
        if self.path!='/v1/score':return self.respond(404,{'error':'Not found.'})
        self.connection.settimeout(15)
        if not self.authorized():return self.respond(401,{'error':'Unauthorized.'})
        if self.headers.get('Transfer-Encoding') or self.headers.get('Content-Encoding'):return self.respond(400,{'error':'Unsupported request encoding.'})
        if self.headers.get('Content-Type','').split(';',1)[0].strip().lower()!='application/json':return self.respond(415,{'error':'JSON required.'})
        try:n=int(self.headers.get('Content-Length',''))
        except ValueError:return self.respond(411,{'error':'Content length required.'})
        if n<=0 or n>MAX_BODY:return self.respond(413,{'error':'Body exceeds prototype limit.'})
        if not ACTIVE.acquire(blocking=False):return self.respond(503,{'error':'Detector busy. No queued request or automatic retry.'})
        try:
            try:
                raw=self.rfile.read(n)
                if len(raw)!=n:raise ValueError('Incomplete body.')
                frames=validate_frames(json.loads(raw))
            except (ValueError,UnicodeDecodeError,TimeoutError,RecursionError):
                return self.respond(400,{'error':'Invalid ordered lossless frame request.'})
            try:r=self.server.detector.score(frames)
            except Exception:return self.respond(500,{'error':'Detector failed. No result or automatic retry.'})
            self.respond(200,r)
        finally:ACTIVE.release()

def main():
    token=os.environ.get('DETECTOR_TOKEN','')
    if len(token)<32:raise RuntimeError('DETECTOR_TOKEN must be a private random secret of 32+ characters.')
    path=Path(os.environ['DETECTOR_MODEL_PATH'])
    threads=int(os.environ.get('DETECTOR_THREADS','2'))
    if threads not in (1,2,4):raise ValueError('1, 2, or 4 threads only.')
    model=Detector(path,threads)
    host=os.environ.get('DETECTOR_BIND','127.0.0.1');port=int(os.environ.get('PORT','8081'))
    http=Server((host,port),Handler);http.token=token;http.detector=model
    print('READY: private research worker; model verified',flush=True)
    http.serve_forever()
if __name__=='__main__':main()
