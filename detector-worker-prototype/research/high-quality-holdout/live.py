import json,pathlib,time,base64,urllib.request,urllib.error
R=pathlib.Path('vb-high-quality-holdout');(R/'live').mkdir(exist_ok=True);done=set();deadline=time.monotonic()+1200
while len(done)<10 and time.monotonic()<deadline:
 try:rows=json.loads((R/'selected.json').read_text())
 except (FileNotFoundError,json.JSONDecodeError):time.sleep(2);continue
 for m in rows:
  id=m['id'];o=R/'live'/(id+'.json');attempt=R/'live'/(id+'.attempted');
  if id in done:continue
  if o.exists():done.add(id);continue
  if attempt.exists():print('uncertain previous attempt; do not resubmit',id,flush=True);done.add(id);continue
  body={'authenticityReview':True,'frames':[{'timeSeconds':t,'data':base64.b64encode((R/id/f'{i}.jpg').read_bytes()).decode()} for i,t in enumerate(m['offsets'])]};q=urllib.request.Request('https://video-bridge-test.onrender.com/api/analyze-frames',data=json.dumps(body).encode(),headers={'Content-Type':'application/json'});start=time.monotonic();attempt.write_text(str(time.time()))
  try:
   with urllib.request.urlopen(q,timeout=120) as f:code=f.status;d=json.loads(f.read())
  except urllib.error.HTTPError as e:code=e.code;d=json.loads(e.read())
  except Exception as e:code=0;d={'error':str(e)}
  passed=code==200 and d.get('provenanceStatus')=='not_checked' and d.get('frameEvidence',{}).get('callerOffsetsSeconds')==m['offsets'] and d.get('frameEvidence',{}).get('frameCount')==8
  result={'id':id,'label':m['label'],'native':m['native'],'visual_sample':m['visual_sample'],'http':code,'contract_pass':passed,'response':d,'elapsed':time.monotonic()-start};o.write_text(json.dumps(result,indent=2));done.add(id);print(len(done),id,m['label'],code,d.get('authenticityAssessment',{}).get('assessment',d.get('error')),flush=True)
  if code==429 or 'quota' in str(d.get('error','')).lower():print('STOP quota/rate limit; no retries',flush=True);raise SystemExit
  time.sleep(max(0,18-(time.monotonic()-start)))
 time.sleep(2)
print('completed manual provider attempts',len(done),flush=True)
