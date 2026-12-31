"""Exploratory CPU adaptation of SPLIT (Hyun & Kim, ECCV 2026, MIT).
https://github.com/mldljyh/SPLIT commit 062820b4db407e69e94ef23ae5feb59a5a621fd0
Not an official reproduction: deterministic 8fps centered 2s, decoded BGR
frames without extra JPEG; ResNet18 feature encoder exported by us. No threshold
fitted locally; report pairwise ranking only on the same 20 public controls.
"""
import pathlib,subprocess,json,time,resource,hashlib,math
import numpy as np
import onnxruntime as ort
root=pathlib.Path('vb-split-research');dataset=pathlib.Path('vb-detector-recovery')
rows=json.loads((dataset/'labels.json').read_text())
o=ort.SessionOptions();o.intra_op_num_threads=1;o.inter_op_num_threads=1;o.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL;o.enable_cpu_mem_arena=False;o.enable_mem_pattern=False
model=root/'resnet18-features.onnx'
s=ort.InferenceSession(str(model),sess_options=o,providers=['CPUExecutionProvider'])
assert s.get_inputs()[0].shape==[1,3,224,224] and s.get_outputs()[0].shape==[1,512,7,7]
def samples(path):
 md=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',str(path)]))
 assert all(v['codec_type']!='audio' for v in md['streams'])
 v=next(v for v in md['streams'] if v['codec_type']=='video');w,h=v['width'],v['height'];d=float(md['format']['duration']);start=math.floor(max(0,d-3)/2)
 # As authors' cv2 BGR pipeline: crop 10% of the long side on each edge.
 l=int(w*.1) if w>h else 0;u=int(h*.1) if h>=w else 0
 vf=f'fps=8,crop={w-2*l}:{h-2*u}:{l}:{u},scale=224:224:flags=bilinear'
 raw=subprocess.check_output(['ffmpeg','-v','error','-threads','1','-ss',str(start),'-i',str(path),'-an','-vf',vf,'-frames:v','16','-pix_fmt','bgr24','-f','rawvideo','pipe:1'])
 assert len(raw)==16*224*224*3
 return np.frombuffer(raw,np.uint8).reshape(16,224,224,3),start
mean=np.array([.485,.456,.406],np.float32);std=np.array([.229,.224,.225],np.float32)
def components(p):
 # Feature space norms and patch-motion gradients equivalent to paper, not a binary detector.
 diff=np.diff(p,axis=0);L1=np.linalg.norm(diff,axis=-1).sum(axis=0)
 L2=np.linalg.norm(p[2:]-p[:-2],axis=-1).sum(axis=0)/2*(len(p)-1)/(len(p)-2)
 ttr=float(((np.log(L1+1e-8)-np.log(L2+1e-8))/.693147).mean())
 lsmi=float((np.linalg.norm(np.diff(diff,axis=1),axis=-1).mean()+np.linalg.norm(np.diff(diff,axis=2),axis=-1).mean())/2)
 return ttr,lsmi,(ttr**8)*lsmi
out=root/'scores';out.mkdir(exist_ok=True)
for id,label,_ in rows:
 for variant,path in [('original',dataset/'clips'/(id+'.mp4')),('compressed',dataset/'samples-compressed'/id/'compressed.mp4')]:
  dest=out/(id+'-'+variant+'.json')
  if dest.exists():continue
  t=time.monotonic();frames,start=samples(path);feat=[]
  for frame in frames:
   x=np.ascontiguousarray(((frame.astype(np.float32)/255-mean)/std).transpose(2,0,1)[None])
   feat.append(s.run(['patches'],{'pixel_values':x})[0][0].transpose(1,2,0))
  ttr,lsmi,v=components(np.stack(feat));r={'id':id,'label':label,'variant':variant,'score':v,'ttr':ttr,'lsmi':lsmi,'startSeconds':start,'frames':16,'fps':8,'seconds':time.monotonic()-t,'peakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'modelBytes':model.stat().st_size}
  dest.write_text(json.dumps(r,indent=2));print(id,variant,label,round(v,4),round(r['seconds'],2),flush=True)
