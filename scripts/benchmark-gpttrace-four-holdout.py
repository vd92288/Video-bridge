"""Research-only matched eight native frame samples, not a validated detector."""
import hashlib, json, subprocess, random, time, pathlib, io, sys, math
import numpy as np
from PIL import Image
import onnxruntime as ort
root=pathlib.Path(sys.argv[1])
def sha(p):return hashlib.file_digest(open(p,'rb'),'sha256').hexdigest()
assert sha(root/'model/frames.onnx')=='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819'
assert sha(root/'model/config.json')=='07f490904d86f4af07605eba19d5dcb11702119ade530238ddda4c5411a900e9'
cfg=json.load(open(root/'model/config.json'));o=ort.SessionOptions();o.intra_op_num_threads=4;o.inter_op_num_threads=1
session=ort.InferenceSession(str(root/'model/frames.onnx'),sess_options=o,providers=['CPUExecutionProvider'])
assert session.get_inputs()[0].shape==[1,3,448,448]
def infer(x):return float(session.run(['logit'],{'pixel_values':np.ascontiguousarray(x,np.float32)})[0].item())
probe=((np.arange(3*448*448,dtype=np.int64)%251)/125.-1.).astype(np.float32).reshape(1,3,448,448)
actual=infer(probe);expected=cfg['frames_onnx']['probe_logit_cpu'][0];assert abs(actual-expected)<=.02
print('SELF CHECK',actual,flush=True)
sources=[
 ('nasa',False,'NASA Hubble time-lapse','https://science.nasa.gov/asset/hubble/time-lapse-of-fading-supernova-in-ngc-2525/'),
 ('boat',False,'USGS public-domain camera footage','https://www.usgs.gov/media/videos/boat-near-sacramento'),
 ('v518fd50b69d0',True,'Hailuo 02 CC BY 4.0 WasItAIGenerated','https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10'),
 ('vae5a05f9c755',True,'Hunyuan 1.5 CC BY 4.0 WasItAIGenerated','https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10'),
]
random.Random(20261231).shuffle(sources)
results=[]
for id,label,basis,source in sources:
 p=root/'inputs'/f'{id}.mp4'
 meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height,avg_frame_rate,duration,nb_frames','-of','json',str(p)]))['streams']
 assert len(meta)==1 and meta[0]['codec_type']=='video'
 s=meta[0];n=int(s['nb_frames']);dur=float(s['duration']);fps=n/dur;w=s['width'];h=s['height']
 last=min(n-1,math.floor(14.5*n/dur));idx=[math.floor(i*last/7+.5) for i in range(8)]
 if len(set(idx))!=8:raise ValueError('insufficient distinct frames')
 filt='select='+ '+'.join('eq(n\\,'+str(i)+')' for i in idx)
 raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-an','-vf',filt,'-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert len(raw)==8*w*h*3
 arr=np.frombuffer(raw,np.uint8).reshape(8,h,w,3)
 hashes=[];scores=[];t=time.monotonic()
 for frame in arr:
  im=Image.fromarray(frame);rw=640;rh=max(2,round(h/w*rw));im=im.resize((rw,rh),Image.Resampling.BICUBIC)
  b=io.BytesIO();im.save(b,format='JPEG',quality=85);jpeg=b.getvalue();hashes.append(hashlib.sha256(jpeg).hexdigest())
  im=Image.open(io.BytesIO(jpeg)).convert('RGB');scale=448/min(im.width,im.height);im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.BICUBIC)
  x=(im.width-448)//2;y=(im.height-448)//2;im=im.crop((x,y,x+448,y+448));a=np.asarray(im,dtype=np.float32).transpose(2,0,1)[None]/127.5-1
  scores.append(infer(a))
 med=float(np.median(scores));threshold=cfg['thresholds']['frames']['served'];r={'id':id,'source':source,'labelAI':label,'basis':basis,'inputSha256':sha(p),'sourceFrames':n,'indices':idx,'frameSha256':hashes,'medianLogit':med,'logits':scores,'threshold':threshold,'flagged':med>threshold,'match':(med>threshold)==label,'seconds':round(time.monotonic()-t,3)}
 results.append(r);(root/'result.json').write_text(json.dumps({'profile':'eight uniformly selected native frames within 14.5s, JPEG PIL 85 width640, centre448 RGB; indices match browser selection for known fixtures but not identical browser JPEG bytes; GPTTrace nonstandard eight-frame median at published threshold, not probability','modelRevision':'871aa986c6df888d35b6e7747d3d6b5eeac65226','modelSha256':sha(root/'model/frames.onnx'),'records':results},indent=2));print(id,med,r['match'],r['seconds'],flush=True)
