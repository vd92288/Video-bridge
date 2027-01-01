import urllib.request as r, urllib.parse as p, urllib.error as e, json
base='https://video-bridge-test.onrender.com'
page='https://images.nasa.gov/details/ART-SAW4_2022_325_1305_SHARED_art001m1203251305'
checks=[
 ('malformed publisher variant','/api/publisher-inspect',[('source',page),('variant','not-valid')],400,'Supply one public'),
 ('duplicate source','/api/publisher-inspect',[('source',page),('source',page)],400,'Supply one public'),
 ('missing download version','/api/publisher-download',[('source',page),('variant','56f5a2ef27c4d154fea29c7691f79da040ca0e58eb8e27b624844da11e3bdf25')],400,'Supply one public'),
 ('unissued playback token','/api/publisher-play',[('token','0'*32)],404,'Playback session expired'),
 ('unrecognized publisher rendition','/api/publisher-inspect',[('source',page),('variant','0'*64)],400,'Publisher rendition changed'),
]
results=[]
for name,route,qs,expected,snippet in checks:
 try:
  with r.urlopen(base+route+'?'+p.urlencode(qs),timeout=22) as response: code=response.status; body=response.read(2048).decode()
 except e.HTTPError as err: code=err.code; body=err.read(2048).decode()
 except Exception as err: code=0;body=str(err)
 results.append(dict(test=name,status=code,message=body,result='pass' if code==expected and snippet in body else 'fail'))
 print(results[-1],flush=True)
 if code==429:break
open('vb-pass-2000/api-probe.json','w').write(json.dumps(results,indent=2))
