import urllib.request,urllib.parse,urllib.error,pathlib,json,hashlib,time
R=pathlib.Path('vb-pass-1600');base='https://video-bridge-test.onrender.com';revision='b08c3b37cfeaa90129806a13f2780c5e8acfb090'
def check(name,ok,detail):
 (R/(name+'.json')).write_text(json.dumps({'name':name,'pass':bool(ok),'detail':detail},indent=2));print(name,ok,str(detail)[:350],flush=True)
for _ in range(24):
 try:
  with urllib.request.urlopen(base+'/api/health',timeout=20) as f:d=json.loads(f.read())
  if d.get('revision')==revision:break
 except Exception:pass
 time.sleep(5)
else:raise RuntimeError('Deployment not confirmed')
check('S09-stage-fingerprint',d.get('version')=='1.5.62' and 'usgs-publisher-original' in d.get('features',[]),d)
def req(path):
 try:
  with urllib.request.urlopen(base+path,timeout=95) as f:return f.status,dict(f.headers),f.read(15_000_001)
 except urllib.error.HTTPError as e:return e.code,dict(e.headers),e.read()
 except Exception as e:return 0,{},str(e).encode()
def reject(label,qs,want):
 s,h,b=req('/api/usgs-original?'+qs);check(label,s==400 and want.lower() in b.decode(errors='replace').lower(),{'http':s,'response':b.decode(errors='replace')[:400]})
q=lambda s:urllib.parse.urlencode({'source':s})
shore='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline'
reject('S10-duplicate-source',q(shore)+'&'+q(shore),'one public USGS video page')
reject('S11-reject-external-host',q('https://www.youtube.com/watch?v=TVHziUcMzds'),'canonical public USGS')
reject('S12-reject-altered-query',q(shore+'?foo=bar'),'canonical public USGS')
reject('S13-reject-no-silence-disclosure',q('https://www.usgs.gov/media/videos/thermal-image-sequence-summit-lava-lake-motion'),'explicitly identify this video as silent')
reject('S14-reject-publisher-oversize',q('https://www.usgs.gov/media/videos/delta-shoreline-sunset'),'15 MB copy limit')
s,h,b=req('/api/usgs-original?'+q(shore));sha=hashlib.sha256(b).hexdigest();actual=next((v for k,v in h.items() if k.lower()=='x-video-sha256'),None);expected='3924f372b68626e0ab391431126cac790d416879ca7455bdbce7a563ffa2d9b0'
check('S15-new-dynamic-exact-response',s==200 and sha==actual==expected and len(b)==9783782,{'http':s,'bytes':len(b),'sha256':sha,'header_sha256':actual,'expected':expected,'error':b.decode(errors='replace')[:400] if s!=200 else None})
if s==200:(R/'shoreline-stage.mp4').write_bytes(b)
