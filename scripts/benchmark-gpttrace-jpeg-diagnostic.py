"""Research-only paired-preprocessing diagnostic for eight native source frames.
Input must be a user-authorized video-only file. No download or network calls.
Compare JPEG roundtrip versus no JPEG, keeping exact native frame indices,
640px bicubic resize, centre448 preprocessing, model and threshold constant.
"""
import argparse, pathlib, hashlib, subprocess, json, math, io, time
import numpy as np
from PIL import Image
import onnxruntime as ort
p=argparse.ArgumentParser();p.add_argument('model',type=pathlib.Path);p.add_argument('input',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);a=p.parse_args()
def sha(path):
 with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
model_sha='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819';config_sha='07f490904d86f4af07605eba19d5dcb11702119ade530238ddda4c5411a900e9'
assert sha(a.model/'frames.onnx')==model_sha and sha(a.model/'config.json')==config_sha
cfg=json.loads((a.model/'config.json').read_text());o=ort.SessionOptions();o.inter_op_num_threads=1;o.intra_op_num_threads=4;ss=ort.InferenceSession(str(a.model/'frames.onnx'),sess_options=o,providers=['CPUExecutionProvider']);assert ss.get_inputs()[0].shape==[1,3,448,448]
def infer(x):return float(ss.run(['logit'],{'pixel_values':np.ascontiguousarray(x,np.float32)})[0].item())
probe=((np.arange(3*448*448,dtype=np.int64)%251)/125.-1.).astype(np.float32).reshape(1,3,448,448);probe_logit=infer(probe);assert abs(probe_logit-cfg['frames_onnx']['probe_logit_cpu'][0])<=.02
s=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height,duration,nb_frames','-of','json',str(a.input)]))['streams'];assert len(s)==1 and s[0]['codec_type']=='video';s=s[0];w,h,n,dur=int(s['width']),int(s['height']),int(s['nb_frames']),float(s['duration']);last=min(n-1,math.floor(14.5*n/dur));idx=[math.floor(i*last/7+.5) for i in range(8)];assert len(set(idx))==8
filt='select='+'+'.join('eq(n\\,'+str(i)+')' for i in idx);raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(a.input),'-an','-vf',filt,'-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);assert len(raw)==8*w*h*3
threshold=cfg['thresholds']['frames']['served'];results={'modelSha256':model_sha,'modelRevision':'871aa986c6df888d35b6e7747d3d6b5eeac65226','configSha256':config_sha,'ort':ort.__version__,'probeLogit':probe_logit,'sourceSha256':sha(a.input),'sourceFrames':n,'duration':dur,'indices':idx,'threshold':threshold,'profiles':{}}
for mode in ['raw640','jpeg85']:
 logits=[];hashes=[];t=time.monotonic()
 for frame in np.frombuffer(raw,np.uint8).reshape(8,h,w,3):
  im=Image.fromarray(frame).resize((640,max(2,round(h/w*640))),Image.Resampling.BICUBIC)
  if mode=='jpeg85':
   b=io.BytesIO();im.save(b,format='JPEG',quality=85);data=b.getvalue();im=Image.open(io.BytesIO(data)).convert('RGB')
  else:data=im.tobytes()
  hashes.append(hashlib.sha256(data).hexdigest());scale=448/min(im.width,im.height);im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.BICUBIC);x=(im.width-448)//2;y=(im.height-448)//2;im=im.crop((x,y,x+448,y+448));logits.append(infer(np.asarray(im,dtype=np.float32).transpose(2,0,1)[None]/127.5-1));print(mode,len(logits),logits[-1],flush=True)
 med=float(np.median(logits));results['profiles'][mode]={'medianLogit':med,'logits':logits,'frameSha256':hashes,'flaggedAtServed':med>threshold,'seconds':round(time.monotonic()-t,3)};a.output.write_text(json.dumps(results,indent=2));print(mode,med,flush=True)
