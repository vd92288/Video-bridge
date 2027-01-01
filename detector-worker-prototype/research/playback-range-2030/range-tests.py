import urllib.request as r, urllib.parse as p, urllib.error as e, json, hashlib
from pathlib import Path
base='https://video-bridge-test.onrender.com'
page='https://images.nasa.gov/details/ART-SAW4_2022_325_1305_SHARED_art001m1203251305'
variant='56f5a2ef27c4d154fea29c7691f79da040ca0e58eb8e27b624844da11e3bdf25'
version='cd22199156a5a9c6b37da3203663ee033ed2fbc4c1e7ab02d91bb4a60d7c1ec6'
ref=Path('vb-pass-1930/earthrise-large.mp4')
total=ref.stat().st_size
results=[]
def call(path,params,range_=None,limit=200000):
 u=base+path+'?'+p.urlencode(params)
 req=r.Request(u,headers={'Range':range_} if range_ else {})
 try:
  with r.urlopen(req,timeout=25) as res:return res.status,dict(res.headers.items()),res.read(limit)
 except e.HTTPError as err:return err.code,dict(err.headers.items()),err.read(2048)
def add(name,passed,**evidence):
 item=dict(test=name,result='pass' if passed else 'fail',evidence=evidence);results.append(item);print(item,flush=True)
# First obtain distinct session via normal qualifying source check.
params={'source':page,'variant':variant}
code,headers,body=call('/api/publisher-inspect',params)
try: info=json.loads(body)
except: info={}
add('Fresh selected source preflight for range contract',code==200 and info.get('version')==version and info.get('size')==total and bool(info.get('playToken')),status=code,size=info.get('size'),correct_version=info.get('version')==version)
if code!=200 or not info.get('playToken'):
 Path('vb-pass-2030/range-results.json').write_text(json.dumps(results,indent=2));raise SystemExit
token=info['playToken'];args={'token':token}
cases=[
 ('Header bytes', 'bytes=0-63',0,63),
 ('Middle offset bytes','bytes=44275724-44275851',44275724,44275851),
 ('Final bytes via suffix','bytes=-128',total-128,total-1),
 ('Final bytes via open end',f'bytes={total-64}-',total-64,total-1),
 ('Upper bound clamps to file length',f'bytes={total-32}-{total+100}',total-32,total-1),
]
for name,rg,start,end in cases:
 code,headers,body=call('/api/publisher-play',args,rg)
 with ref.open('rb') as f:f.seek(start);expected=f.read(end-start+1)
 h={k.lower():v for k,v in headers.items()}; content_range=f'bytes {start}-{end}/{total}'
 add(name,code==206 and h.get('content-range')==content_range and h.get('content-length')==str(end-start+1) and body==expected,status=code,content_range=h.get('content-range'),length=len(body),byte_match=body==expected)
 if code in [429,403,503]:break
else:
 for name,rg in [('Multiple ranges refused','bytes=0-1,4-5'),('Reversed range refused','bytes=40-20'),('Out-of-file range refused',f'bytes={total}-'),('Empty suffix refused','bytes=-0')]:
  code,headers,body=call('/api/publisher-play',args,rg)
  h={k.lower():v for k,v in headers.items()}
  add(name,code==416 and h.get('content-range')==f'bytes */{total}',status=code,content_range=h.get('content-range'))
  if code in [429,403,503]:break
 # Different version should refuse even though the source can still be read; no full transfer.
 code,headers,body=call('/api/publisher-download',{'source':page,'variant':variant,'version':'0'*64})
 add('Stale version rejected before download',code==409 and b'changed' in body,status=code,message=body.decode(errors='replace')[:200])
 # Native download resume is intentionally refused before fetching publisher.
 if code not in [403,429,503]:
  code,headers,body=call('/api/publisher-download',{'source':page,'variant':variant,'version':version},'bytes=0-10')
  add('Partial download cannot masquerade as complete original',code==416 and b'Restart' in body,status=code,message=body.decode(errors='replace')[:200])
Path('vb-pass-2030/range-results.json').write_text(json.dumps(results,indent=2))
