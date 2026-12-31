import csv,json,pathlib,hashlib,urllib.request,subprocess,struct,concurrent.futures,io,sys
from PIL import Image
import numpy as np
R=pathlib.Path('vb-high-quality-holdout');BASE='https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10/resolve/main/'
old={x[0] for x in json.loads(pathlib.Path('vb-detector-recovery/labels.json').read_text())};old|={'jNQXAC9IVRw'}
old_sources={m['source_url'] for m in csv.DictReader((R/'metadata.csv').open()) if m['id'] in old}
rows=[m for m in csv.DictReader((R/'metadata.csv').open()) if m['media']=='video' and m['variant']=='original' and m['id'] not in old and (not m['source_url'] or m['source_url'] not in old_sources) and m['license'] in ('CC BY 4.0','CC0','CC BY-SA 4.0','CC BY 4.0 (WasItAIGenerated)') and m['file'].endswith('.mp4')]
# Independent fixed ordering, before any model output. Select first five eligible per class.
rows.sort(key=lambda m:hashlib.sha256(('VB-holdout-20261231-v1:'+m['id']).encode()).hexdigest())
(R/'candidate-order.json').write_text(json.dumps(rows,indent=2))
def rng(u,start,end):
 req=urllib.request.Request(u,headers={'Range':f'bytes={start}-{end}'})
 with urllib.request.urlopen(req,timeout=25) as f:
  if f.status!=206:raise ValueError('range not honored')
  c=f.headers['Content-Range'];total=int(c.split('/')[-1]);return f.read(end-start+1),total
def safe_moov(u):
 b,total=rng(u,0,15)
 if total>32_000_000:raise ValueError('too large')
 i=0
 while i<total:
  b,_=rng(u,i,i+15)
  n,t=struct.unpack('>I4s',b[:8]);head=8
  if n==1:n=struct.unpack('>Q',b[8:16])[0];head=16
  if n==0:n=total-i
  if n<head or i+n>total:raise ValueError('bad box')
  if t==b'moov':
   if n>2_000_000:raise ValueError('large metadata')
   b,_=rng(u,i,i+n-1)
   # Conservatively reject any audio-handler identity or audio codec marker.
   if b'soun' in b or b'mp4a' in b or b'Opus' in b or b'ac-3' in b or b'enca' in b:raise ValueError('audio track or marker present')
   if b'vide' not in b:raise ValueError('no verified video handler')
   return total
  i+=n
 raise ValueError('no moov')
def prepare(m):
 d=R/m['id'];d.mkdir(exist_ok=True);u=BASE+m['file'];p=d/'original.mp4';n=safe_moov(u)
 with urllib.request.urlopen(u,timeout=40) as f:
  b=f.read(n+1)
 assert len(b)==n and hashlib.sha256(b).hexdigest().startswith(m['id'][1:]);p.write_bytes(b)
 q=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height,avg_frame_rate,nb_frames:format=duration','-of','json',str(p)]));assert all(x['codec_type']!='audio' for x in q['streams']);s=next(x for x in q['streams'] if x['codec_type']=='video');w,h=s['width'],s['height'];dur=float(q['format']['duration']);a,b=map(float,s['avg_frame_rate'].split('/'));fps=a/b
 if min(w,h)<480 or not 2<=dur<=15 or fps<4:raise ValueError(f'not eligible native {w}x{h}, {dur}s')
 count=int(s.get('nb_frames') or round(dur*fps));center=count//2;indices=[min(count-1,max(0,round(center+(i-3.5)*fps/4))) for i in range(8)];assert len(set(indices))==8
 # preserve source aspect for qualitative review, no user-visible alteration, and lossless model crop separately
 sel='select='+ '+'.join('eq(n\\,%s)'%i for i in indices);factor=min(1,960/max(w,h));ww,hh=[max(2,round(x*factor/2)*2) for x in (w,h)]
 def raw(vf,ww,hh):
  x=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-threads','1','-i',str(p),'-an','-vf',vf,'-fps_mode','passthrough','-frames:v','8','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);assert len(x)==8*ww*hh*3;return np.frombuffer(x,np.uint8).reshape(8,hh,ww,3)
 for i,x in enumerate(raw(sel+f',scale={ww}:{hh}',ww,hh)):
  im=Image.fromarray(x);buf=io.BytesIO();im.save(buf,format='JPEG',quality=95,subsampling=0)
  if len(buf.getvalue())>370000:buf=io.BytesIO();im.save(buf,format='JPEG',quality=89,subsampling=0)
  assert len(buf.getvalue())<=375000;(d/f'{i}.jpg').write_bytes(buf.getvalue())
 scale=448/min(w,h);cw,ch=[max(448,round(x*scale/2)*2) for x in (w,h)];arr=raw(sel+f',scale={cw}:{ch},crop=448:448',448,448);np.save(d/'raw.npy',arr)
 out={**m,'source_sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'native':[w,h],'visual_sample':[ww,hh],'duration':dur,'indices':indices,'offsets':[i/fps for i in indices],'raw_sha256':hashlib.sha256(arr.tobytes()).hexdigest()};(d/'meta.json').write_text(json.dumps(out,indent=2));return out
selected=json.loads((R/'selected.json').read_text()) if (R/'selected.json').exists() else [];seen={x['source_url'] for x in selected if x['source_url']};counts={k:sum(x['label']==k for x in selected) for k in ('ai','real')};done={x['id'] for x in selected}
confirmed_ineligible={line.split()[1] for line in (R/'prep.log').read_text().splitlines() if line.startswith('skipped ') and ('audio track' in line or 'not eligible native' in line or 'too large' in line)}
for row in rows:
 if row['id'] in confirmed_ineligible:continue
 if counts[row['label']]>=5 or row['id'] in done or (row['source_url'] and row['source_url'] in seen):continue
 try:
  x=prepare(row);selected.append(x);seen.add(row['source_url']) if row['source_url'] else None;counts[row['label']]+=1;print('selected',x['id'],x['label'],x['native'],flush=True);(R/'selected.json').write_text(json.dumps(selected,indent=2))
 except Exception as e:print('skipped',row['id'],str(e),flush=True)
 if all(v==5 for v in counts.values()):break
print('final',counts,flush=True)
