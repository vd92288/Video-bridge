import urllib.request,struct,hashlib,subprocess,json,pathlib
R=pathlib.Path('vb-pass-1630')
page='https://www.usgs.gov/media/videos/delta-shoreline-sunset'
src='https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/delta_shoreline_at_sunset.mp4'
def get(url,headers={}):
 return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'VideoBridge/1.1 (+link-based video review)',**headers}),timeout=45)
with get(page) as f: html=f.read(500001).decode()
assert src in html and 'Public Domain' in html and ('This video has no audio.' in html or 'No audio is associated with this video.' in html)
(R/'sunset.html').write_text(html)
print('S01 publisher public domain and silence verified',flush=True)
tag=None;total=None
def get_range(a,b):
 global tag,total
 with get(src,{'Range':f'bytes={a}-{b}',**({'If-Match':tag} if tag else {})}) as f:
  assert f.status==206 and f.headers['Content-Type']=='video/mp4'
  cr=f.headers['Content-Range']; i=int(cr.split('/')[-1]); assert cr==f'bytes {a}-{b}/{i}' 
  t=f.headers['ETag'];assert t.startswith('"') and (tag is None or tag==t) and (total is None or total==i)
  tag=t;total=i; data=f.read(b-a+2);assert len(data)==b-a+1
  return data
h=get_range(0,15);assert 15_000_000<total<=150_000_000
print('S02 version-pinned size',total,tag,flush=True)
def boxes(b):
 i=0
 while i<len(b):
  n,t=struct.unpack('>I4s',b[i:i+8]);start=8
  if n==1:n=struct.unpack('>Q',b[i+8:i+16])[0];start=16
  if n==0:n=len(b)-i
  assert n>=start and i+n<=len(b)
  yield t,b[i+start:i+n];i+=n
i=0;roots=[];silent=False
while i<total:
 b=get_range(i,min(total-1,i+15));n,t=struct.unpack('>I4s',b[:8]);head=8
 if n==1:n=struct.unpack('>Q',b[8:16])[0];head=16
 if n==0:n=total-i
 assert n>=head and i+n<=total;roots.append(t)
 if t==b'moov':
  assert n<2_000_000
  moov=list(boxes(get_range(i,i+n-1)));assert len(moov)==1 and moov[0][0]==b'moov'
  child=list(boxes(moov[0][1]));assert not any(k==b'mvex' for k,v in child)
  tracks=[v for k,v in child if k==b'trak'];assert len(tracks)==1
  media=[v for k,v in boxes(tracks[0]) if k==b'mdia'];assert len(media)==1
  hdlr=[v for k,v in boxes(media[0]) if k==b'hdlr'];assert len(hdlr)==1 and hdlr[0][8:12]==b'vide';silent=True
 i+=n
assert silent and b'ftyp' in roots and b'mdat' in roots and b'moof' not in roots
print('S03 metadata confirms one silent track',roots,flush=True)
p=R/'sunset-original.mp4';digest=hashlib.sha256();size=0
with get(src,{'If-Match':tag}) as f, p.open('wb') as out:
 assert f.status==200 and f.headers['ETag']==tag and int(f.headers['Content-Length'])==total
 while b:=f.read(1024*1024):
  size+=len(b);assert size<=total;digest.update(b);out.write(b)
assert size==total
d=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height,nb_frames,duration:format=duration','-of','json',str(p)]));assert len(d['streams'])==1 and d['streams'][0]['codec_type']=='video'
report={'page':page,'source':src,'bytes':size,'etag':tag,'sha256':digest.hexdigest(),'probe':d};(R/'sunset-source.json').write_text(json.dumps(report,indent=2))
print('S04 independently retrieved exact full source and silent ffprobe',report,flush=True)
