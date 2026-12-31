import urllib.request,urllib.parse,urllib.error,pathlib,json,hashlib,time,re
R=pathlib.Path('vb-pass-1730');base='https://video-bridge-test.onrender.com';revision='d6e01acf7843e54e4a7d96f5f4c44674354761e2'
def check(name,ok,detail):
 (R/(name+'.json')).write_text(json.dumps({'name':name,'pass':bool(ok),'detail':detail},indent=2));print(name,bool(ok),str(detail)[:500],flush=True)
for _ in range(36):
 try:
  with urllib.request.urlopen(base+'/api/health',timeout=20) as f:d=json.loads(f.read())
  if d.get('revision')==revision:break
 except Exception:pass
 time.sleep(5)
else:
 check('S11-stage-fingerprint',False,locals().get('d'));raise RuntimeError('Deployment not confirmed')
check('S11-stage-fingerprint',d.get('version')=='1.5.65' and 'nasa-publisher-original' in d.get('features',[]),d)
def req(path,headers={}):
 try:
  with urllib.request.urlopen(urllib.request.Request(base+path,headers=headers),timeout=95) as f:return f.status,{k.lower():v for k,v in f.headers.items()},f.read(15_000_001)
 except urllib.error.HTTPError as e:return e.code,{k.lower():v for k,v in e.headers.items()},e.read()
 except Exception as e:return 0,{},str(e).encode()
def reject(label,page,want):
 s,h,b=req('/api/publisher-inspect?'+urllib.parse.urlencode({'source':page}));check(label,s==400 and want.lower() in b.decode(errors='replace').lower(),{'http':s,'response':b.decode(errors='replace')[:400]})
reject('S12-reject-external-page','https://www.youtube.com/watch?v=abc','canonical public USGS or NASA')
reject('S13-reject-publisher-silent-label-but-audio-track','https://science.nasa.gov/resource/apollo-11-launch/','one silent video track')
reject('S14-reject-third-party-credit','https://science.nasa.gov/asset/webb/big-bang-animation/','NASA-only')
reject('S15-reject-ambiguous-rendition','https://science.nasa.gov/asset/webb/water-escaping-from-mars/','multiple or missing video renditions')
time.sleep(61)
ref=json.loads((R/'webborbit-source.json').read_text());p=R/'webborbit.mp4'
s,h,b=req('/api/publisher-inspect?'+urllib.parse.urlencode({'source':ref['page']}))
try:
 d=json.loads(b);want=hashlib.sha256(json.dumps([ref['source'],ref['etag'],ref['size']],separators=(',',':')).encode()).hexdigest()
 ok=s==200 and d['size']==ref['size'] and d['version']==want and d['preview'] is False and d['provider']=='NASA' and d['credit']=='NASA-GSFC' and re.fullmatch(r'[A-Za-z0-9_-]{32}',d['playToken'])
except Exception:ok=False;d=b.decode(errors='replace')[:400]
check('S16-verified-dynamic-NASA-session',ok,{'http':s,'response':{**d,'playToken':'[ephemeral]'} if isinstance(d,dict) else d})
if not ok:raise RuntimeError('Could not obtain verified NASA playback session')
url='/api/publisher-play?'+urllib.parse.urlencode({'token':d['playToken']});a=10_000_000;z=a+65535
s,h,b=req(url,{'Range':f'bytes={a}-{z}'})
with p.open('rb') as f:f.seek(a);expect=f.read(z-a+1)
check('S17-NASA-exact-streaming-range',s==206 and h.get('content-range')==f'bytes {a}-{z}/{ref["size"]}' and b==expect,{'http':s,'range':h.get('content-range'),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'expected':hashlib.sha256(expect).hexdigest()})
