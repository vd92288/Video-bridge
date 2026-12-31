"""Local integration tests using silent publicly licensed labeled clip; tokens never logged."""
import pathlib,os,time,json,subprocess,secrets,urllib.request,urllib.error,threading,base64,io,hashlib
import numpy as np
from PIL import Image
root=pathlib.Path.cwd()
clip=root/'vb-detector-int8/clips/v36e3c2d971d5.mp4'
meta=json.loads((root/'vb-detector-int8/samples/v36e3c2d971d5/meta.json').read_text())
assert hashlib.file_digest(clip.open('rb'),'sha256').hexdigest()==meta['input_sha256']
d=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height','-of','json',str(clip)]));assert all(x['codec_type']!='audio' for x in d['streams']);s=next(x for x in d['streams'] if x['codec_type']=='video')
w,h=s['width'],s['height'];scale=448/min(w,h);w,h=[max(2,int(round(x*scale/2))*2) for x in (w,h)]
f='select='+ '+'.join('eq(n\\,%d)'%i for i in meta['indices'])+f',scale={w}:{h},crop=448:448'
raw=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-threads','1','-i',str(clip),'-an','-vf',f,'-fps_mode','passthrough','-frames:v','8','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
assert len(raw)==8*448*448*3
frames=[];hashes=[]
for t,arr in zip(meta['timestamps'],np.frombuffer(raw,np.uint8).reshape(8,448,448,3)):
 b=io.BytesIO();Image.fromarray(arr).save(b,format='PNG',compress_level=3);frames.append({'timeSeconds':t,'pngBase64':base64.b64encode(b.getvalue()).decode()});hashes.append(hashlib.sha256(arr.tobytes()).hexdigest())
token=secrets.token_urlsafe(48)
env={**os.environ,'DETECTOR_TOKEN':token,'DETECTOR_MODEL_PATH':str(root/'vb-detector-int8/frames_fp16w.onnx'),'PORT':'8081','DETECTOR_BIND':'127.0.0.1','DETECTOR_THREADS':'2'}
proc=subprocess.Popen(['python','-u',str(root/'detector-worker-prototype/worker.py')],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}));url='http://127.0.0.1:8081'
def req(path,body=None,auth=True,timeout=300):
 h={'Content-Type':'application/json'}
 if auth:h['Authorization']='Bearer '+token
 q=urllib.request.Request(url+path,data=json.dumps(body).encode() if body is not None else None,headers=h)
 try:
  with opener.open(q,timeout=timeout) as response:return response.status,json.load(response)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
checks=[]
def test(name,condition,detail=None):
 checks.append({'name':name,'passed':bool(condition),'detail':detail});print(name,bool(condition),flush=True)
try:
 for _ in range(90):
  if proc.poll() is not None:raise RuntimeError('Worker exited during startup')
  try:s,h=req('/health',timeout=2);break
  except Exception:time.sleep(1)
 else:raise RuntimeError('Worker startup failed.')
 test('health',s==200 and h['ready'])
 s,d=req('/v1/score',{'frames':[]},auth=False);test('unauthorized blocked',s==401)
 s,d=req('/v1/score',{'frames':frames,'url':'https://example.com'});test('arbitrary URL rejected',s==400)
 bad=[dict(x) for x in frames];bad[1]['timeSeconds']=bad[0]['timeSeconds'];s,d=req('/v1/score',{'frames':bad});test('duplicate offset rejected',s==400)
 bad=[dict(x) for x in frames];bad[0]['pngBase64']=base64.b64encode(b'not-a-png').decode();s,d=req('/v1/score',{'frames':bad});test('invalid or JPEG bytes rejected',s==400)
 result={}
 def main_call():
  try:result['http'],result['body']=req('/v1/score',{'frames':frames})
  except Exception as e:result['failure']=str(e)
 thread=threading.Thread(target=main_call);thread.start();time.sleep(1.5)
 s,d=req('/v1/score',{'frames':[]},timeout=10);test('single concurrency enforced',s==503)
 thread.join(300)
 d=result.get('body',{});test('actual original model inference',result.get('http')==200 and d.get('samplePixelSha256')==hashes and d.get('thresholdSignal')=='above_threshold' and d.get('provenance')=='not_checked',d)
 test('original preserves raw-frame match',abs(d.get('medianLogit',0)-2.947690963745117)<0.10,{'logit':d.get('medianLogit')})
finally:
 proc.terminate()
 try:proc.wait(timeout=10)
 except subprocess.TimeoutExpired:proc.kill();proc.wait()
 (root/'detector-worker-prototype/smoke-results.json').write_text(json.dumps(checks,indent=2))
 print('passed',sum(c['passed'] for c in checks),'of',len(checks),flush=True)
