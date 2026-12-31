"""Research-only partial-generation splice experiment on two pinned silent, authorized fixtures.
No downloads, no remote API calls, labels withheld from model. Reused sources are not independent.
A fixed, predeclared 6-second grid is compared with sparse whole-clip and prefix samples.
All profiles use identical raw decoded RGB preprocessing and fixed published threshold.
"""
import argparse, hashlib, pathlib, json, subprocess, math, time
import numpy as np
from PIL import Image
import onnxruntime as ort
P=argparse.ArgumentParser();P.add_argument('root',type=pathlib.Path);a=P.parse_args();root=a.root
source_specs=[('boat.mp4','32aed6052fda93ccabc8bfefab85cbe139860cf599f2d7816bdd216a5ae24c76',False,'USGS, public domain','https://www.usgs.gov/media/videos/boat-near-sacramento'),('vae92c8e9e3e1.mp4','ae92c8e9e3e10fd34490f7db14946d143878bd5cc4f6a4da0411d1326beab1a9',True,'WasItAIGenerated, Hunyuan 1.5, CC BY 4.0','https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10')]
def sha(path):
 with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def probe(path):
 s=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height,avg_frame_rate,duration,nb_frames','-of','json',str(path)]))['streams'];assert len(s)==1 and s[0]['codec_type']=='video';return s[0]
def run(args):subprocess.run(args,check=True)
parts=[];lo=0
for name,expected,label,credit,url in source_specs:
 src=root/'inputs'/name;assert sha(src)==expected; original=probe(src);part=root/'results'/('normalized-'+name);run(['ffmpeg','-y','-v','error','-i',str(src),'-an','-vf','fps=30,scale=1280:720:flags=bicubic,setsar=1','-c:v','libx264','-preset','fast','-crf','16','-g','30','-bf','0','-pix_fmt','yuv420p','-threads','2',str(part)]);meta=probe(part);assert meta['avg_frame_rate']=='30/1' and (meta['width'],meta['height'])==(1280,720);n=int(meta['nb_frames']);parts.append({'source':name,'sourceSha256':expected,'labelAI':label,'credit':credit,'url':url,'sourceMetadata':original,'normalizedSha256':sha(part),'frameRangeInclusive':[lo,lo+n-1],'timeRangeSeconds':[lo/30,(lo+n)/30],'normalizedMetadata':meta});lo+=n
lst=root/'results'/'concat.txt';lst.write_text('\n'.join("file 'normalized-"+p['source']+"'" for p in parts)+'\n');combined=root/'results'/'mixed.mp4';run(['ffmpeg','-y','-v','error','-f','concat','-safe','1','-i',str(lst),'-c','copy','-an',str(combined)]);meta=probe(combined);n=int(meta['nb_frames']);assert n==lo and abs(float(meta['duration'])-n/30)<.002
# Independently decode combined frames and each normalized segment; verifies exact splice boundary, not estimated by duration.
def framemd5(path):return [line.rsplit(',',1)[-1].strip() for line in subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-an','-f','framemd5','-'],text=True).splitlines() if not line.startswith('#')]
combined_md5=framemd5(combined);expected_md5=sum((framemd5(root/'results'/('normalized-'+p['source'])) for p in parts),[]);assert len(combined_md5)==n and combined_md5==expected_md5
cut=parts[1]['frameRangeInclusive'][0];assert cut==552
model_sha='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819';cfgsha='07f490904d86f4af07605eba19d5dcb11702119ade530238ddda4c5411a900e9';assert sha(root/'model'/'frames.onnx')==model_sha and sha(root/'model'/'config.json')==cfgsha
cfg=json.loads((root/'model'/'config.json').read_text());threshold=cfg['thresholds']['frames']['served']
def samples(first,last,count=8):
 if last-first+1<count:raise ValueError('Insufficient distinct frames')
 return [first+math.floor(i*(last-first)/(count-1)+.5) for i in range(count)]
profiles=[('prefix_14_5',0,min(n-1,435)),('whole_uniform',0,n-1)]+[(f'fixed_6s_{i//180+1}',i,min(n-1,i+179)) for i in range(0,n,180)]
plans=[{'id':id,'requestedFrameRangeInclusive':[lo,hi],'indices':samples(lo,hi),'labelsAI':[j>=cut for j in samples(lo,hi)]} for id,lo,hi in profiles]
res={'experiment':'Known mixed real + generated splice, same previously tested two assets, not independent holdout. Re-encoded to common 1280x720 30 fps H264 CRF16, no audio, then stream-copy concat. Additional JPEG avoided; inherited source/normalization codec compression remains.','sourceParts':parts,'combinedSha256':sha(combined),'combinedMetadata':meta,'exactDecodedSpliceVerifiedByFrameMd5':True,'cutFrameZeroBased':cut,'cutSeconds':cut/30,'modelSha256':model_sha,'modelRevision':'871aa986c6df888d35b6e7747d3d6b5eeac65226','configSha256':cfgsha,'threshold':threshold,'profile':'uniform native samples, 640px RGB bicubic then short-side448 center crop, no extra JPEG; fixed served threshold; not original 16-frame protocol or calibrated probability','plans':plans,'frameResults':{},'results':[]}
out=root/'results'/'mixed-results.json';out.write_text(json.dumps(res,indent=2));print('SOURCE AND PLAN',n,cut,[(p['id'],sum(p['labelsAI'])) for p in plans],flush=True)
o=ort.SessionOptions();o.intra_op_num_threads=4;o.inter_op_num_threads=1;ss=ort.InferenceSession(str(root/'model'/'frames.onnx'),sess_options=o,providers=['CPUExecutionProvider']);assert ss.get_inputs()[0].shape==[1,3,448,448]
def infer(x):return float(ss.run(['logit'],{'pixel_values':np.ascontiguousarray(x,np.float32)})[0].item())
selfcheck=((np.arange(3*448*448,dtype=np.int64)%251)/125.-1.).astype(np.float32).reshape(1,3,448,448);actual=infer(selfcheck);assert abs(actual-cfg['frames_onnx']['probe_logit_cpu'][0])<=.02;res['probeLogit']=actual;res['ort']=ort.__version__
# Decode only the necessary actual frames once; scores cached across overlapping profiles.
indices=sorted(set(sum([p['indices'] for p in plans],[])));filt='select='+'+'.join('eq(n\\,'+str(i)+')' for i in indices);raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(combined),'-an','-vf',filt,'-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);assert len(raw)==len(indices)*1280*720*3
frames=dict(zip(indices,np.frombuffer(raw,np.uint8).reshape(len(indices),720,1280,3)));t=time.monotonic()
for plan in plans:
 scores=[]
 for idx in plan['indices']:
  key=str(idx)
  if key not in res['frameResults']:
   im=Image.fromarray(frames[idx]).resize((640,360),Image.Resampling.BICUBIC);h=hashlib.sha256(im.tobytes()).hexdigest();scale=448/min(im.width,im.height);im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.BICUBIC);x=(im.width-448)//2;y=(im.height-448)//2;im=im.crop((x,y,x+448,y+448));score=infer(np.asarray(im,dtype=np.float32).transpose(2,0,1)[None]/127.5-1);res['frameResults'][key]={'logit':score,'labelAI':idx>=cut,'raw640Sha256':h};print('FRAME',idx,'label',idx>=cut,'logit',score,flush=True)
  scores.append(res['frameResults'][key]['logit'])
 med=float(np.median(scores));record={**plan,'logits':scores,'medianLogit':med,'flaggedAtServed':med>threshold,'AIFrameCount':sum(plan['labelsAI']),'aboveThresholdCount':sum(s>threshold for s in scores)};res['results'].append(record);res['elapsedSeconds']=round(time.monotonic()-t,3);out.write_text(json.dumps(res,indent=2));print('PROFILE',plan['id'],med,record['AIFrameCount'],record['flaggedAtServed'],flush=True)
