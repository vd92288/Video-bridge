import urllib.request,struct,hashlib,json,pathlib,subprocess,re
R=pathlib.Path('vb-pass-1900')
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs): return None
def request(url,headers={}):
 return urllib.request.build_opener(NoRedirect()).open(urllib.request.Request(url,headers={'User-Agent':'VideoBridge/1.1 (+link-based video review)',**headers}),timeout=45)
def boxes(b):
 i=0
 while i<len(b):
  n,t=struct.unpack('>I4s',b[i:i+8]);head=8
  if n==1:n=struct.unpack('>Q',b[i+8:i+16])[0];head=16
  if n==0:n=len(b)-i
  assert n>=head and i+n<=len(b);yield t,b[i+head:i+n];i+=n
def identify(k,page,src,credit,full=False):
 tag=None;total=None
 def get(a,b):
  nonlocal tag,total
  with request(src,{'Range':f'bytes={a}-{b}',**({'If-Match':tag} if tag else {})}) as f:
   assert f.status==206 and f.headers['Content-Type']=='video/mp4';cr=f.headers['Content-Range'];size=int(cr.split('/')[-1]);assert cr==f'bytes {a}-{b}/{size}'
   t=f.headers.get('ETag');assert t and t.startswith('"') and (tag is None or tag==t) and (total is None or total==size)
   tag=t;total=size;data=f.read(b-a+2);assert len(data)==b-a+1;return data
 b=get(0,15);i=0;roots=[];handlers=[]
 if not 24<=total<=150_000_000:
  print(k,'excluded size',total,flush=True);return
 while i<total:
  b=get(i,min(total-1,i+15));n,t=struct.unpack('>I4s',b[:8]);head=8
  if n==1:n=struct.unpack('>Q',b[8:16])[0];head=16
  if n==0:n=total-i
  assert n>=head and i+n<=total;roots.append(t)
  if t==b'moov':
   assert n<2_000_000;moov=list(boxes(get(i,i+n-1)));assert len(moov)==1 and moov[0][0]==b'moov'
   child=list(boxes(moov[0][1]));assert not any(x==b'mvex' for x,v in child)
   tracks=[v for x,v in child if x==b'trak']
   for track in tracks:
    media=[v for x,v in boxes(track) if x==b'mdia'];assert len(media)==1
    hdlr=[v for x,v in boxes(media[0]) if x==b'hdlr'];assert len(hdlr)==1;handlers.append(hdlr[0][8:12].decode())
  i+=n
 meta={'id':k,'page':page,'source':src,'credit':credit,'size':total,'etag':tag,'handlers':handlers,'box_types':[x.decode() for x in roots],'silent':handlers==['vide']}
 (R/(k+'-meta.json')).write_text(json.dumps(meta,indent=2));print(k,'metadata',meta,flush=True)
 if handlers!=['vide'] or b'ftyp' not in roots or b'mdat' not in roots or b'moof' in roots or not full:return
 digest=hashlib.sha256();count=0;p=R/(k+'.mp4')
 with request(src,{'If-Match':tag}) as f,p.open('wb') as out:
  assert f.status==200 and f.headers['ETag']==tag and int(f.headers['Content-Length'])==total
  while chunk:=f.read(1024*1024):
   count+=len(chunk);assert count<=total;digest.update(chunk);out.write(chunk)
 assert count==total
 d=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height,nb_frames,duration:format=duration','-of','json',str(p)]));assert len(d['streams'])==1 and d['streams'][0]['codec_type']=='video'
 out={**meta,'sha256':digest.hexdigest(),'probe':d};(R/(k+'-source.json')).write_text(json.dumps(out,indent=2));print(k,'full verified',out,flush=True)

for k,id in [('fog','E15AC08A-A4B0-C708-82080C9ACDE99606'),('bear','DF8397E6-F49E-C233-ED83B01210B4C9C1'),('waterfall','E248DA0A-AEB5-7693-C969666B6A06E2DF')]:
 try:
  page='https://www.nps.gov/media/video/view.htm?id='+id
  html=(R/('nps-'+k+'.html')).read_text()
  assert re.search(r'No audio\.?',html,re.I) and 'Multimedia credited to NPS without any copyright symbol are public domain' in html
  credit=re.search(r'<h[234][^>]*>Credit</h[234]>\s*<p[^>]*>([^<]+)',html,re.I)
  if not credit:
   print(k,'credit block',html[html.find('>Credit<')-100:html.find('>Credit<')+350]);continue
  credit=credit.group(1).strip();assert credit.startswith('NPS:') and '©' not in credit
  src=re.search(r"element.setAttribute\('href', '(https://www\.nps\.gov/nps-audiovideo/legacy/redw/"+id+r"/[^']+\.mp4)'\);",html).group(1)
  identify(k,page,src,credit,full=True)
 except Exception as e:
  print(k,'EXCLUDED',type(e).__name__,str(e),flush=True)
  if getattr(e,'code',None) in (403,429):break
