import json,pathlib,urllib.request,urllib.parse,hashlib,subprocess,concurrent.futures
R=pathlib.Path('vb-pass-1530');BASE='https://video-bridge-test.onrender.com'
legacy=json.load(open('legacy-report.json'))['legacyControls'];sources=[
{'id':'nasa','url':'https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2020/10/STScI-01EVS1ECHP2BTC1EMVJQ12QXHE.mp4','sha256':'8a547a7a6f81f30070a5b86f7d1cb20259ac7ef3d890a881916d0b4af0c6e19c','mime':'video/mp4'},
{'id':'boat','url':'https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/boat_near_sacramento.mp4','sha256':'32aed6052fda93ccabc8bfefab85cbe139860cf599f2d7816bdd216a5ae24c76','mime':'video/mp4'}]
ids=['apollo8','impact1984','magic1900','tich1900','fair1939']
for k,row in zip(ids,legacy):
 s=row['source'];sources.append({'id':k,'url':s['url'].split('?')[0],'reference':s['reference'],'sha256':s['sha256'],'mime':'video/ogg','legacy':s})
def record(name,ok,data):
 (R/(name+'.json')).write_text(json.dumps({'name':name,'pass':bool(ok),'data':data},indent=2));print(name,ok, str(data)[:430],flush=True)
def check(s):
 id=s['id'];u=BASE+'/api/video?'+urllib.parse.urlencode({'url':s['url']});p=R/(id+('.mp4' if s['mime']=='video/mp4' else '.ogv'))
 try:
  with urllib.request.urlopen(u,timeout=75) as f:
   b=f.read(15_000_001);status=f.status;ct=f.headers.get('Content-Type')
  p.write_bytes(b);sha=hashlib.sha256(b).hexdigest();q=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames,duration,avg_frame_rate:format=duration','-of','json',str(p)]))
  ok=status==200 and ct.startswith(s['mime']) and sha==s['sha256'] and len(b)<=15_000_000 and len(q['streams'])==1 and q['streams'][0]['codec_type']=='video'
  record('full-'+id,ok,{'http':status,'mime':ct,'bytes':len(b),'sha256':sha,'probe':q,'source':s})
  if not ok:record('range-'+id,False,'Unverified baseline; stopped');return
  req=urllib.request.Request(u,headers={'Range':'bytes=-4096'})
  with urllib.request.urlopen(req,timeout=45) as f:c=f.read(4097);status=f.status;ct=f.headers.get('Content-Type');cr=f.headers.get('Content-Range')
  record('range-'+id,status==206 and c==b[-4096:] and ct.startswith(s['mime']) and cr==f'bytes {len(b)-4096}-{len(b)-1}/{len(b)}',{'http':status,'mime':ct,'range':cr,'exact_tail':c==b[-4096:]})
 except Exception as e:
  if not (R/('full-'+id+'.json')).exists():record('full-'+id,False,{'error':str(e)})
  if not (R/('range-'+id+'.json')).exists():record('range-'+id,False,{'error':str(e)})
with urllib.request.urlopen(BASE+'/api/health',timeout=30) as f:
 a=json.loads(f.read());record('fingerprint',f.status==200 and a['revision']=='1b4340419cc5ed6ddbeafac5c35a25a97ac2e3a4',a)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(check,sources))
