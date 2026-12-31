import urllib.request,urllib.parse,urllib.error,pathlib,json,hashlib,time
R=pathlib.Path('vb-pass-1630');base='https://video-bridge-test.onrender.com';revision='20c0addbda50eba31fffbbdc44a1065bc47297c2'
def check(name,ok,detail):
 (R/(name+'.json')).write_text(json.dumps({'name':name,'pass':bool(ok),'detail':detail},indent=2));print(name,ok,str(detail)[:500],flush=True)
for _ in range(36):
 try:
  with urllib.request.urlopen(base+'/api/health',timeout=20) as f:d=json.loads(f.read())
  if d.get('revision')==revision:break
 except Exception:pass
 time.sleep(5)
else:
 check('S05-stage-fingerprint',False,d);raise RuntimeError('Deployment not confirmed')
check('S05-stage-fingerprint',d.get('version')=='1.5.63' and 'usgs-streamed-original' in d.get('features',[]),d)
def req(path,headers={}):
 try:
  with urllib.request.urlopen(urllib.request.Request(base+path,headers=headers),timeout=95) as f:return f.status,dict(f.headers),f.read(15_000_001)
 except urllib.error.HTTPError as e:return e.code,dict(e.headers),e.read()
 except Exception as e:return 0,{},str(e).encode()
def reject(label,path,want,code=400,headers={}):
 s,h,b=req(path,headers);check(label,s==code and want.lower() in b.decode(errors='replace').lower(),{'http':s,'response':b.decode(errors='replace')[:400]})
q=lambda s,**kwargs:urllib.parse.urlencode({'source':s,**kwargs})
shore='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline'
sunset='https://www.usgs.gov/media/videos/delta-shoreline-sunset'
reject('S06-inspect-duplicate','/api/usgs-inspect?'+q(shore)+'&'+q(shore),'one public USGS')
reject('S07-download-missing-version','/api/usgs-download?'+q(shore),'one verified version')
reject('S08-download-malformed-version','/api/usgs-download?'+q(shore,version='tampered'),'one verified version')
reject('S09-download-partial-range','/api/usgs-download?'+q(shore,version='a'*64),'Partial downloads',416,{'Range':'bytes=0-1023'})
reject('S10-external-page','/api/usgs-inspect?'+q('https://www.youtube.com/watch?v=ABC'),'canonical public USGS')
reject('S11-altered-query','/api/usgs-inspect?'+q(shore+'?foo=bar'),'canonical public USGS')
reject('S12-no-silence-disclosure','/api/usgs-inspect?'+q('https://www.usgs.gov/media/videos/thermal-image-sequence-summit-lava-lake-motion'),'explicitly identify this video as silent')
time.sleep(61)
s,h,b=req('/api/usgs-inspect?'+q(sunset))
try:
 d=json.loads(b);ref=json.loads((R/'sunset-source.json').read_text());want=hashlib.sha256(json.dumps([ref['source'],ref['etag'],ref['bytes']],separators=(',',':')).encode()).hexdigest()
 ok=s==200 and d=={'size':ref['bytes'],'version':want,'preview':False}
except Exception as e:ok=False;d=b.decode(errors='replace')[:400]
check('S13-large-inspection-exact-version',ok,{'http':s,'response':d})
reject('S14-changed-version','/api/usgs-download?'+q(sunset,version='a'*64),'Publisher original changed',409)
reject('S15-large-preview-cap','/api/usgs-original?'+q(sunset),'15 MB copy limit')
s,h,b=req('/api/usgs-original?'+q(shore));sha=hashlib.sha256(b).hexdigest();actual=next((v for k,v in h.items() if k.lower()=='x-video-sha256'),None);expected='3924f372b68626e0ab391431126cac790d416879ca7455bdbce7a563ffa2d9b0'
check('S16-small-existing-exact-path',s==200 and sha==actual==expected and len(b)==9783782,{'http':s,'bytes':len(b),'sha256':sha,'header_sha256':actual,'expected':expected,'error':b.decode(errors='replace')[:400] if s!=200 else None})
