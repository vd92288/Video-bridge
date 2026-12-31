import urllib.request,urllib.parse,urllib.error,pathlib,json,hashlib,time,re
R=pathlib.Path('vb-pass-1700');base='https://video-bridge-test.onrender.com';revision='b9380fea4e4b03c987cd26071b84ff276798a55c'
def check(name,ok,detail):
 (R/(name+'.json')).write_text(json.dumps({'name':name,'pass':bool(ok),'detail':detail},indent=2));print(name,ok,str(detail)[:500],flush=True)
for _ in range(36):
 try:
  with urllib.request.urlopen(base+'/api/health',timeout=20) as f:d=json.loads(f.read())
  if d.get('revision')==revision:break
 except Exception:pass
 time.sleep(5)
else:
 check('S01-stage-fingerprint',False,locals().get('d'));raise RuntimeError('Deployment not confirmed')
check('S01-stage-fingerprint',d.get('version')=='1.5.64' and 'usgs-original-playback' in d.get('features',[]),d)
def req(path,headers={}):
 try:
  with urllib.request.urlopen(urllib.request.Request(base+path,headers=headers),timeout=95) as f:return f.status,{k.lower():v for k,v in f.headers.items()},f.read(15_000_001)
 except urllib.error.HTTPError as e:return e.code,{k.lower():v for k,v in e.headers.items()},e.read()
 except Exception as e:return 0,{},str(e).encode()
def reject(label,path,want,code=400,headers={}):
 s,h,b=req(path,headers);check(label,s==code and want.lower() in b.decode(errors='replace').lower(),{'http':s,'response':b.decode(errors='replace')[:400],'content_range':h.get('content-range')})
q=lambda s,**kwargs:urllib.parse.urlencode({'source':s,**kwargs})
shore='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline'
sunset='https://www.usgs.gov/media/videos/delta-shoreline-sunset'
reject('S02-play-missing-token','/api/usgs-play','One verified playback session')
reject('S03-play-malformed-token','/api/usgs-play?token=invalid','One verified playback session')
reject('S04-play-unknown-token','/api/usgs-play?token='+'a'*32,'Playback session expired',404)
reject('S05-play-duplicate-token','/api/usgs-play?token='+'a'*32+'&token='+'b'*32,'One verified playback session')
reject('S06-play-inject-arbitrary-source','/api/usgs-play?token='+'a'*32+'&url=https://www.example.com/file.mp4','One verified playback session')
s,h,b=req('/api/usgs-inspect?'+q(sunset))
ref=json.loads(pathlib.Path('vb-pass-1630/sunset-source.json').read_text());p=pathlib.Path('vb-pass-1630/sunset-original.mp4')
try:
 d=json.loads(b);want=hashlib.sha256(json.dumps([ref['source'],ref['etag'],ref['bytes']],separators=(',',':')).encode()).hexdigest()
 ok=s==200 and d['size']==ref['bytes'] and d['version']==want and d['preview'] is False and re.fullmatch(r'[A-Za-z0-9_-]{32}',d['playToken'])
except Exception:ok=False;d=b.decode(errors='replace')[:400]
check('S07-large-playback-session',ok,{'http':s,'response':{**d,'playToken':'[ephemeral]'} if isinstance(d,dict) else d})
if not ok:raise RuntimeError('Could not obtain verified playback session')
url='/api/usgs-play?'+urllib.parse.urlencode({'token':d['playToken']});n=ref['bytes']
def check_range(label,range_spec,a,z):
 s,h,b=req(url,{'Range':range_spec})
 with p.open('rb') as f:f.seek(a);expected=f.read(z-a+1)
 check(label,s==206 and h.get('content-range')==f'bytes {a}-{z}/{n}' and h.get('content-length')==str(z-a+1) and b==expected,{'http':s,'range':range_spec,'content_range':h.get('content-range'),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'expected_sha256':hashlib.sha256(expected).hexdigest()})
check_range('S08-prefix-range','bytes=0-4095',0,4095)
check_range('S09-suffix-range','bytes=-4096',n-4096,n-1)
a=50_000_000;check_range('S10-midstream-range',f'bytes={a}-{a+65535}',a,a+65535)
check_range('S11-open-ended-range',f'bytes={n-8192}-',n-8192,n-1)
check_range('S12-clamped-end-range',f'bytes={n-1024}-{n+10000}',n-1024,n-1)
reject('S13-unsatisfiable-play-range',url,'valid single byte range',416,{'Range':f'bytes={n}-'})
reject('S14-multipart-play-range',url,'valid single byte range',416,{'Range':'bytes=0-10,20-30'})
reject('S15-reversed-play-range',url,'valid single byte range',416,{'Range':'bytes=10-2'})
s,h,b=req('/api/usgs-original?'+q(shore));sha=hashlib.sha256(b).hexdigest();expected='3924f372b68626e0ab391431126cac790d416879ca7455bdbce7a563ffa2d9b0'
check('S16-small-checksum-copy-regression',s==200 and sha==h.get('x-video-sha256')==expected and len(b)==9783782,{'http':s,'bytes':len(b),'sha256':sha,'header_sha256':h.get('x-video-sha256'),'expected':expected,'error':b.decode(errors='replace')[:400] if s!=200 else None})
