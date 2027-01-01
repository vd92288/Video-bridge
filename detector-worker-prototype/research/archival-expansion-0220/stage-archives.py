import urllib.request as q,urllib.parse as p,urllib.error as er,json,time,pathlib
root=pathlib.Path('vb-pass-0220')
base='https://video-bridge-test.onrender.com'
out=[]
for n in [2,3,4,5]:
 meta=json.loads((root/f'maunaloa-{n}-meta.json').read_text())
 url=base+'/api/usgs-inspect?'+p.urlencode({'source':meta['page']})
 try:
  with q.urlopen(url,timeout=75) as r:
   body=json.load(r);status=r.status
  expected=body.get('size')==meta['size'] and bool(body.get('playToken')) and len(body.get('version',''))==64
  result=dict(part=n,status=status,size=body.get('size'),version=body.get('version'),play_token=bool(body.get('playToken')),result='pass' if expected else 'fail')
 except er.HTTPError as e:
  result=dict(part=n,status=e.code,error=e.read(1024).decode(),result='fail')
 except Exception as e:result=dict(part=n,error=str(e),result='fail')
 out.append(result);print(result,flush=True)
 if result.get('status') in (429,403,503):break
 time.sleep(14)
(root/'stage-archive-inspections.json').write_text(json.dumps(out,indent=2))
