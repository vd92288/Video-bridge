"""Exploratory image-detector median pooling on authorized silent clips.
Community Forensics ViT-small, MIT, corrected full ONNX from
https://huggingface.co/buildborderless/CommunityForensics-DeepfakeDet-ViT
pinned ac6ee457bea904a373065754107451793b56db00. Not a video detector, no
probabilities or proof. Source clip/license details from previous benchmark.
"""
import pathlib,json,hashlib,time,subprocess,resource
import numpy as np,onnxruntime as ort
root=pathlib.Path('vb-cf-research');dataset=pathlib.Path('vb-detector-recovery')
model=root/'model.onnx';assert hashlib.file_digest(model.open('rb'),'sha256').hexdigest()=='a42c7d740fbb345ba9a26d469b22f301d73089ce3c6da993877ed2b6965a8ba1'
config=json.loads((root/'config.json').read_text());assert config['num_labels']==1 and config['num_attention_heads']==6 and config['intermediate_size']==1536
pre=json.loads((root/'preprocessor.json').read_text())
mean=np.array(pre['image_mean'],np.float32);std=np.array(pre['image_std'],np.float32)
opts=ort.SessionOptions();opts.intra_op_num_threads=2;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL;opts.enable_cpu_mem_arena=False;opts.enable_mem_pattern=False
s=ort.InferenceSession(str(model),sess_options=opts,providers=['CPUExecutionProvider'])
assert s.get_inputs()[0].name=='pixel_values'
def sample(path,inds=None):
 info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',str(path)]));assert all(x['codec_type']=='video' for x in info['streams'])
 v=info['streams'][0];w,h=v['width'],v['height'];scale=440/min(w,h);w,h=round(w*scale),round(h*scale)
 if inds is None:
  start=max(0,(float(info['format']['duration'])-10)/2);sel='fps=1';args=['-ss',str(start)]
 else:sel='select='+ '+'.join('eq(n\\,%d)'%i for i in inds);args=[]
 filt=f'{sel},scale={w}:{h}:flags=bicubic,crop=384:384'
 raw=subprocess.check_output(['ffmpeg','-v','error','-threads','1',*args,'-i',str(path),'-an','-vf',filt,'-fps_mode','passthrough','-frames:v','8','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert len(raw)==8*384*384*3,(path,len(raw))
 return np.frombuffer(raw,np.uint8).reshape(8,384,384,3)
def score(id,label,variant,p,inds=None,meta=None):
 out=root/'scores';out.mkdir(exist_ok=True);file=out/(id+'-'+variant+'.json')
 if file.exists():return
 t=time.monotonic();arr=sample(p,inds);scores=[]
 for f in arr:
  x=np.ascontiguousarray(((f.astype(np.float32)/255-mean)/std).transpose(2,0,1)[None])
  scores.append(float(s.run(None,{'pixel_values':x})[0].item()))
 med=float(np.median(scores));d={'id':id,'label':label,'variant':variant,'median_logit':med,'image_threshold_flag':med>0,'frame_logits':scores,'seconds':time.monotonic()-t,'peakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'source':meta}
 file.write_text(json.dumps(d,indent=2));print(id,variant,label,round(med,3),med>0,round(d['seconds'],2),flush=True)
for id,label,indices in json.loads((dataset/'labels.json').read_text()):
 for v,p in [('original',dataset/'clips'/(id+'.mp4')),('compressed',dataset/'samples-compressed'/id/'compressed.mp4')]:
  score(id,label,v,p,list(map(int,indices.split(';'))))
for p in sorted(pathlib.Path('vb-split-research/legacy').glob('*.ogv')):
 score(p.stem,'historical_non_generated','legacy',p,None,json.loads(p.with_name(p.name+'.json').read_text()))
