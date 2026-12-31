import json,urllib.request,urllib.error,urllib.parse,pathlib,hashlib,time
root='https://video-bridge-test.onrender.com'
mars='https://science.nasa.gov/asset/webb/water-escaping-from-mars/'
usgs='https://www.usgs.gov/media/videos/san-francisco-bay-delta-shoreline'
mixed='https://science.nasa.gov/asset/webb/how-planets-form/'
nasa='https://science.nasa.gov/asset/webb/james-webb-space-telescope-orbit/'
R=pathlib.Path('vb-pass-1800')
def check(name,path,params,expected_status,expected_text=None):
 u=root+path+'?'+urllib.parse.urlencode(params,doseq=True)
 try:
  with urllib.request.urlopen(u,timeout=85) as r: status=r.status;body=r.read(100000)
 except urllib.error.HTTPError as e:status=e.code;body=e.read(100000)
 try:d=json.loads(body)
 except:d={'body':body[:200].decode(errors='replace')}
 print(name,status,d,flush=True)
 result={'name':name,'status':status,'expected_status':expected_status,'response':{k:v for k,v in d.items() if k!='playToken'},'pass':status==expected_status and (not expected_text or expected_text.lower() in json.dumps(d).lower())}
 (R/(name+'.json')).write_text(json.dumps(result,indent=2))
 return d,status
for name,path,params,expected,txt in [
 ('S13-invalid-variant','/api/publisher-inspect',{'source':mars,'variant':'not-a-hash'},400,'Supply one'),
 ('S14-duplicate-variant','/api/publisher-inspect',{'source':mars,'variant':['a'*64,'b'*64]},400,'Supply one'),
 ('S15-legacy-variant','/api/usgs-inspect',{'source':usgs,'variant':'a'*64},400,'Supply one'),
 ('S16-direct-url-variant','/api/publisher-inspect',{'source':mars,'variant':'https://assets.science.nasa.gov/video.mp4'},400,'Supply one'),
 ('S17-unknown-variant','/api/publisher-inspect',{'source':mars,'variant':'a'*64},400,'changed'),
 ('S18-mixed-credit-rejected','/api/publisher-inspect',{'source':mixed},400,'NASA-only'),
 ('S19-nasa-single-source-regression','/api/publisher-inspect',{'source':nasa},200,None),
 ('S20-usgs-single-source-regression','/api/usgs-inspect',{'source':'https://www.usgs.gov/media/videos/delta-shoreline-sunset'},200,None),
]:
 d,status=check(name,path,params,expected,txt)
 if status==429:
  print('STOP: rate limit. No further publisher requests.');break
