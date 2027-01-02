"""Real link-only publisher-counterpart browser tests, no provider credentials.
The NASA pages themselves embed these exact YouTube IDs and offer the silent
MP4 renditions. Output is a new encode; it is NOT taken from the YouTube stream.
Only the temporary local test files are processed; no video artifacts published.
"""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from playwright.sync_api import sync_playwright, expect

CATALOG = json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import {YOUTUBE_PUBLISHER_CATALOG as c} from './public/youtube-publisher-catalog.js';console.log(JSON.stringify(c))"]))
ENV = {k:v for k,v in os.environ.items() if k in ('PATH','HOME','LANG','TMPDIR')}
BASE = 'http://127.0.0.1:8744'

def inspect(path):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(path)]))

with tempfile.TemporaryDirectory() as directory, sync_playwright() as p:
    browser=p.chromium.launch(headless=True, **({"executable_path":os.environ["VB_CHROMIUM_EXECUTABLE"]} if os.environ.get("VB_CHROMIUM_EXECUTABLE") else {}))
    failures=[]
    for i,(video_id,entry) in enumerate(CATALOG.items()):
        url = ['https://www.youtube.com/watch?v='+video_id, 'https://youtu.be/'+video_id, 'https://www.youtube.com/shorts/'+video_id][i]
        # Fresh local process for each independent check to respect production
        # rate limits; no env-provided registry, token or API budget is inherited.
        server=subprocess.Popen(['node','server.js'],env={**ENV,'PORT':'8744'})
        page=None
        try:
            for _ in range(30):
                try:
                    urllib.request.urlopen(BASE+'/api/health',timeout=1).close();break
                except OSError:time.sleep(1)
            else:raise RuntimeError('Local server never became ready')
            page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            gate=page.request.get(BASE+'/api/social-rebuild-status',params={'url':url})
            assert gate.ok and gate.json()['kind']=='publisher-counterpart' and gate.json()['ready'],gate.text()
            page.goto(BASE+'/rebuild-link.html?'+urllib.parse.urlencode({'url':url}))
            expect(page.locator('#linkRebuildUrl')).to_have_value(url if i==2 else 'https://www.youtube.com/watch?v='+video_id)
            # One explicit action starts the source check; no registering source.
            with page.expect_response(lambda r:'/api/social-rebuild-source' in r.url and r.request.method=='POST',timeout=90000) as info:
                page.locator('#linkRebuildStart').click()
            response=info.value
            assert response.ok,response.text()
            assert response.headers['x-video-source-kind']=='publisher-counterpart'
            raw=response.body();assert len(raw)==entry['bytes'] and hashlib.sha256(raw).hexdigest()==entry['sha256']
            source=pathlib.Path(directory)/(video_id+'-reference.mp4');source.write_bytes(raw)
            page.locator('#linkRebuildStatus.good,#linkRebuildStatus.error').wait_for(state='visible',timeout=180000)
            assert page.locator('#linkRebuildSave').is_visible(),page.locator('#linkRebuildStatus').inner_text()
            expect(page.locator('#linkRebuildDetails')).to_contain_text('every frame passed visual guard')
            expect(page.locator('#linkRebuildDetails')).to_contain_text('visual match to YouTube playback not independently verified')
            expect(page.locator('#linkRebuildCredit')).to_contain_text(entry['credit'])
            expect(page.locator('#linkRebuildReference')).to_have_attribute('href',entry['reference'])
            with page.expect_download() as info:page.locator('#linkRebuildSave').click()
            downloaded=info.value;output=pathlib.Path(directory)/(video_id+'-'+downloaded.suggested_filename);downloaded.save_as(str(output))
            assert output.suffix=='.mp4' and output.read_bytes()!=raw
            a,b=inspect(source),inspect(output);s,t=a['streams'][0],b['streams'][0]
            print(video_id,'source and output:',[(x['width'],x['height'],x['nb_read_frames'],x['duration']) for x in (s,t)],flush=True)
            assert len(a['streams'])==len(b['streams'])==1 and s['codec_type']==t['codec_type']=='video'
            assert (s['width'],s['height'],int(s['nb_read_frames']))==(t['width'],t['height'],int(t['nb_read_frames']))==(entry['width'],entry['height'],entry['frames'])
            assert abs(float(a['format']['duration'])-float(b['format']['duration']))<.06
            quality=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(source),'-i',str(output),'-filter_complex',
             '[0:v]settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[a];[1:v]settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[b];[a][b]ssim=shortest=1',
             '-an','-f','null','-'],capture_output=True,text=True,check=True).stderr
            score=re.search(r'All:([0-9.]+)',quality);assert score,quality[-2000:]
            print('REBUILT',video_id,'SSIM',score.group(1),'bytes',output.stat().st_size,'frames',t['nb_read_frames'],flush=True)
            assert float(score.group(1))>=.90
            # Independent exact-pixel proof on the already authorized, checksum-
            # verified silent source. This is NOT the browser/device export.
            exact=subprocess.run(['python','scripts/prove-lossless-reconstruction.py',str(source),'--sha256',entry['sha256'],'--preset','ultrafast'],capture_output=True,text=True,check=True,timeout=180)
            report=json.loads(exact.stdout)
            assert report['frames']==report['identical_sha256_frames']==entry['frames']
            print('OFFLINE EXACT PROOF',video_id,json.dumps(report),flush=True)
            # Unknown YouTube link: no downloadable original or replacement,
            # offer only ordinary official-player navigation instead.
            page.locator('#linkRebuildUrl').fill('https://youtu.be/aBcDeFgHiJk')
            page.locator('#linkRebuildStart').click()
            expect(page.locator('#linkRebuildStatus')).to_contain_text('not an authorized downloadable source')
            assert page.locator('#linkRebuildSave').is_hidden()
            assert page.locator('#linkRebuildWatch').is_visible()
        except Exception as e:
            failures.append((video_id,str(e)))
            print('FAILED',video_id,str(e),flush=True)
        finally:
            if page:page.close()
            server.terminate();server.wait(timeout=10)
    browser.close()
    if failures:raise RuntimeError('One or more independent reconstructions failed: '+repr(failures))

