import json,pathlib,urllib.request,urllib.parse,time,hashlib
R=pathlib.Path('vb-pass-1530');base='https://video-bridge-test.onrender.com'
for _ in range(25):
 try:
  with urllib.request.urlopen(base+'/api/health',timeout=20) as f:j=json.loads(f.read())
  if j.get('revision')=='ff1d00511e246ccf58d92ab9186fef6abd33cb2e':break
 except Exception:pass
 time.sleep(5)
else:raise RuntimeError('Deploy fingerprint not verified')
for id in ['aurora','jets']:
 s=json.loads((R/(id+'-source.json')).read_text());p=R/(id+'.mp4');u=base+'/api/video?'+urllib.parse.urlencode({'url':s['url']});q=urllib.request.Request(u,headers={'Range':'bytes=-4096'})
 try:
  with urllib.request.urlopen(q,timeout=35) as f:b=f.read(4097);code=f.status;cr=f.headers.get('Content-Range');ct=f.headers.get('Content-Type')
  result={'http':code,'range':cr,'mime':ct,'exact_tail':b==p.read_bytes()[-4096:],'pass':code==206 and cr==f'bytes {s["bytes"]-4096}-{s["bytes"]-1}/{s["bytes"]}' and ct.startswith('video/mp4') and b==p.read_bytes()[-4096:]}
 except Exception as e:result={'pass':False,'error':str(e)}
 (R/(id+'-live-range.json')).write_text(json.dumps(result,indent=2));print(id,result,flush=True)
