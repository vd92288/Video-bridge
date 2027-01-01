import urllib.request as q,urllib.parse as p,json,pathlib
R=pathlib.Path('vb-pass-0244')
class NoRedirect(q.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
op=q.build_opener(NoRedirect)
ua='VideoBridge/1.5.71 (https://video-bridge-test.onrender.com/; exact-copy source verification)'
titles=['File:Approaching the Garip Islands by boat.webm','File:Earthworm video.webm','File:American white pelicans trying to catch fish.webm']
u='https://commons.wikimedia.org/w/api.php?'+p.urlencode({'action':'query','format':'json','formatversion':'2','prop':'imageinfo','titles':'|'.join(titles),'iiprop':'url|size|sha1|mime|timestamp|user|extmetadata|metadata','iilimit':'1'})
with op.open(q.Request(u,headers={'User-Agent':ua,'Accept':'application/json'}),timeout=40) as r:
 assert r.status==200 and 'application/json' in r.headers['Content-Type']
 data=json.loads(r.read(360000));(R/'commons-response.json').write_text(json.dumps(data,indent=2));print('count',len(data['query']['pages']))
for item in data['query']['pages']:
 i=item['imageinfo'][0];m=i['extmetadata']
 print(item['title'],i['url'],i['size'],i['sha1'],i['mime'],i.get('timestamp'),i.get('user'), {x:m.get(x,{}).get('value') for x in ['LicenseShortName','LicenseUrl','Artist','Credit','ImageDescription','AttributionRequired','Restrictions','Copyrighted']},flush=True)
 print('metadata',i.get('metadata'),flush=True)
