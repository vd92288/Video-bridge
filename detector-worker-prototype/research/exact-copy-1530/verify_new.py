import urllib.request,urllib.parse,struct,hashlib,subprocess,json,pathlib
import sys
R=pathlib.Path('vb-pass-1530')
src='https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2016/06/STScI-01EVSGTFYCRMVKN1QV11K6Y3SC.mp4'
ref='https://science.nasa.gov/asset/hubble/hubble-time-lapse-of-aurora-on-jupiter-june-2-2016/'
id,src,ref,credit=sys.argv[1:]
def get(a,b):
 q=urllib.request.Request(src,headers={'Range':f'bytes={a}-{b}'})
 with urllib.request.urlopen(q,timeout=25) as r:
  if r.status!=206:raise RuntimeError('publisher range unavailable')
  return r.read(b-a+1),int(r.headers['Content-Range'].split('/')[-1])
h,total=get(0,15);print('total',total,flush=True)
if total>15_000_000:raise RuntimeError('source too large for current exact download limit')
i=0
while i<total:
 b,_=get(i,i+15);n,typ=struct.unpack('>I4s',b[:8]);head=8
 if n==1:n=struct.unpack('>Q',b[8:16])[0];head=16
 if n==0:n=total-i
 if n<head or i+n>total:raise RuntimeError('invalid metadata box')
 if typ==b'moov':
  if n>2_000_000:raise RuntimeError('metadata box oversized')
  b,_=get(i,i+n-1)
  if any(z in b for z in [b'soun',b'mp4a',b'Opus',b'ac-3',b'enca']):raise RuntimeError('audio track present; no full fetch')
  if b'vide' not in b:raise RuntimeError('no video handler')
  break
 i+=n
else:raise RuntimeError('no moov')
with urllib.request.urlopen(src,timeout=45) as f:b=f.read(total+1)
assert len(b)==total;p=R/(id+'.mp4');p.write_bytes(b);d=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames,duration,avg_frame_rate:format=duration','-of','json',str(p)]));assert len(d['streams'])==1 and d['streams'][0]['codec_type']=='video'
out={'id':id,'url':src,'reference':ref,'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b),'probe':d,'credit':credit,'publisher_download':True};(R/(id+'-source.json')).write_text(json.dumps(out,indent=2));print(out,flush=True)
