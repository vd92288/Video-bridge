import urllib.request as q,urllib.error as er,re,html,json,pathlib
R=pathlib.Path('vb-pass-0220')
class NoRedirect(q.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
op=q.build_opener(NoRedirect)
items=[(f'maunaloa-{i}',f'https://www.usgs.gov/media/videos/mauna-loa-volcano-hawaii-1930s-eruption-part-{i}-5') for i in (1,2,3,4,5)]
items.append(('northridge','https://www.usgs.gov/media/videos/northridge-ca-earthquake-open-file-report-94-179-i-0'))
results=[]
def text(s):return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]*>',' ',s))).strip()
for k,url in items:
 try:
  req=q.Request(url,headers={'User-Agent':'VideoBridge/1.1 (+link-based video review)'})
  with op.open(req,timeout=25) as res:
   b=res.read(500001);assert res.status==200 and len(b)<=500000
   s=b.decode('utf-8');(R/(k+'.html')).write_text(s)
  sl={c:[text(x) for x in re.findall(r'<section\s+class=["\']'+c+r'["\'][^>]*>([\s\S]*?)</section>',s,re.I)] for c in ['source','description']}
  links=list(set(re.findall(r'<a\b[^>]*\bhref=["\']([^"\']+)["\'][^>]*>\s*Download Video\s*</a>',s,re.I)))
  d={'id':k,'page':url,'license':sl['source'],'description':sl['description'],'links':links};results.append(d);print(d,flush=True)
 except Exception as e:
  results.append(dict(id=k,page=url,error=str(e)));print(k,'EXCLUDED',str(e),flush=True)
  if isinstance(e,er.HTTPError) and e.code in (403,429):break
(R/'archival-pages.json').write_text(json.dumps(results,indent=2))
