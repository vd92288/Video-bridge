import urllib.request as q,urllib.parse as p,urllib.error as er,json,pathlib,hashlib,subprocess,struct
R=pathlib.Path('vb-pass-0244')
class NoRedirect(q.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
op=q.build_opener(NoRedirect)
ua='VideoBridge/1.5.71 (https://video-bridge-test.onrender.com/; exact-copy source verification)'
ids={'File:Earthworm video.webm':'earthworm','File:American white pelicans trying to catch fish.webm':'pelicans','File:Approaching the Garip Islands by boat.webm':'islands'}
def vint(b,o,id=False):
 a=b[o];w=next(i for i in range(1,9) if a&(0x100>>i));assert o+w<=len(b)
 n=int.from_bytes(b[o:o+w],'big');return (n if id else n-(1<<(7*w))),w
def one(b,o):
 i,w=vint(b,o,True);n,l=vint(b,o+w);d=o+w+l;unknown=n==(1<<(7*l))-1
 return i,d,(None if unknown else d+n)
def elements(b,start,end):
 while start<end:
  i,d,e=one(b,start);assert e is not None and d<=e<=end
  yield i,d,e;start=e
for item in json.loads((R/'commons-response.json').read_text())['query']['pages']:
 name=ids[item['title']];i=item['imageinfo'][0];m=i['extmetadata'];meta={x['name']:x['value'] for x in i['metadata']}
 if i['size']>15_000_000: print(name,'excluded for new hash-before-delivery 15MB cap',i['size'],flush=True);continue
 assert i['mime']=='video/webm' and i['size']<150000000 and m['LicenseShortName']['value']=='CC0' and m['Restrictions']['value']=='' and 'audio' not in meta
 raw=i['url'];u=p.urlsplit(raw);assert u.scheme=='https' and u.hostname=='upload.wikimedia.org' and u.query=='utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original'
 src=p.urlunsplit((u.scheme,u.netloc,u.path,'',''))
 try:
  with op.open(q.Request(src,headers={'User-Agent':ua,'Range':'bytes=0-65535','Accept-Encoding':'identity'}),timeout=45) as r:
   assert r.status==206 and r.headers['Content-Type'].split(';')[0]=='video/webm' and r.headers.get('Content-Range')==f'bytes 0-65535/{i["size"]}'
   tag=r.headers.get('ETag');assert tag and len(tag)<=100;b=r.read(65537);assert len(b)==65536
  rid,d,e=one(b,0);assert rid==0x1a45dfa3 and e is not None and e<len(b)
  doc=[b[x:y] for t,x,y in elements(b,d,e) if t==0x4282];assert doc==[b'webm']
  sid,d,segend=one(b,e);assert sid==0x18538067
  off=d;tracks=None
  while off<len(b):
   t,x,y=one(b,off)
   if t==0x1f43b675:break
   assert y is not None and y<=len(b)
   if t==0x1654ae6b:
    assert tracks is None;tracks=[]
    for a,c,k in elements(b,x,y):
     if a==0xae:
      fields={t:b[d:e] for t,d,e in elements(b,c,k)}
      tracks.append({'type':int.from_bytes(fields[0x83],'big'),'codec':fields[0x86].decode()})
   off=y
  assert tracks and len(tracks)==1 and tracks[0]['type']==1 and tracks[0]['codec'] in ['V_VP8','V_VP9','V_AV1']
  info=dict(id=name,page='https://commons.wikimedia.org/wiki/'+item['title'].replace(' ','_'),source=src,size=i['size'],etag=tag,sha1=i['sha1'],tracks=tracks,license='CC0',duration=meta.get('playtime_seconds'))
  (R/(name+'-meta.json')).write_text(json.dumps(info,indent=2));print(info,flush=True)
  # Only full-transfer independently verified CC0, physically video-only source.
  path=R/(name+'.webm');h=hashlib.sha256();sha1=hashlib.sha1();count=0
  with op.open(q.Request(src,headers={'User-Agent':ua,'Accept-Encoding':'identity'}),timeout=60) as r,path.open('wb') as out:
   assert r.status==200 and r.headers.get('ETag')==tag and int(r.headers['Content-Length'])==i['size']
   while chunk:=r.read(1024*1024):
    count+=len(chunk);assert count<=i['size'];h.update(chunk);sha1.update(chunk);out.write(chunk)
  assert count==i['size'] and sha1.hexdigest()==i['sha1']
  probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames,duration:format=duration','-of','json',str(path)]));assert len(probe['streams'])==1 and probe['streams'][0]['codec_type']=='video'
  info.update(sha256=h.hexdigest(),probe=probe)
  (R/(name+'-source.json')).write_text(json.dumps(info,indent=2));print(name,'FULL SHA1 MATCH',info,flush=True)
 except Exception as ex:
  import traceback;print(name,'EXCLUDED',type(ex).__name__,str(ex),flush=True);traceback.print_exc()
  if isinstance(ex,er.HTTPError) and ex.code in (403,429,503):break
