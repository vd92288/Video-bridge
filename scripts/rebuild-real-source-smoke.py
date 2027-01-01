"""Isolated, unmocked YouTube registry smoke test; no social media retrieval.

NASA's Wavelengths page embeds jgw2XzmqAFE with a Jupiter aurora description
and credit matching the independently published NASA Hubble clip used here.
Exact equivalence to the YouTube rendition is NOT established. The temporary
registry is solely a test of a real publisher counterpart, not a production
registration or an assertion of creator consent to a specific platform post.
Credit: NASA, ESA, and J. Nichols (University of Leicester).
Publisher reference:
https://science.nasa.gov/asset/hubble/hubble-time-lapse-of-aurora-on-jupiter-june-2-2016/
https://science.nasa.gov/mission/hubble/science/science-behind-the-discoveries/wavelengths/
No video artifacts are published. No paid API credentials are used.
"""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import tempfile
import time
import urllib.request
from playwright.sync_api import sync_playwright

SOURCE_SHA = '2759ef0ccdd82b473ef2ee01bf7ec8637444ad704b66e58080535321f45f1e49'
POST = 'https://www.youtube.com/watch?v=jgw2XzmqAFE'
SOURCE = 'https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2016/06/STScI-01EVSGTFYCRMVKN1QV11K6Y3SC.mp4'
BASE = 'http://127.0.0.1:8743'
# Do not inherit provider API keys, even if introduced in CI later.
env = {k: v for k, v in os.environ.items() if k in ('PATH', 'HOME', 'LANG', 'TMPDIR')}
env.update(PORT='8743', SOCIAL_REBUILD_APPROVED=json.dumps({'youtube': ['jgw2XzmqAFE']}),
           SOCIAL_REBUILD_SOURCES=json.dumps({'youtube': {'jgw2XzmqAFE': {'url': SOURCE, 'sha256': SOURCE_SHA}}}),
           SOCIAL_REBUILD_SOURCE_HOSTS='assets.science.nasa.gov', SOCIAL_REBUILD_ENABLE_X='false')
with subprocess.Popen(['node', 'server.js'], env=env) as server:
    try:
        for _ in range(30):
            try:
                urllib.request.urlopen(BASE + '/api/health', timeout=1).close()
                break
            except OSError:
                time.sleep(1)
        else:
            raise RuntimeError('Local server never became ready')
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
            page.goto(BASE + '/rebuild-link.html')
            # Explicitly ensure arbitrary provider links do not leak into paid
            # calls or show a download. These are test IDs, not live-post tests.
            for provider, url in [
                ('youtube','https://www.youtube.com/watch?v=jfmXknX3t_4'),
                ('x','https://x.com/creator/status/123456789'),
                ('facebook','https://www.facebook.com/creator/videos/987654321/'),
                ('tiktok','https://www.tiktok.com/@creator/video/1234567890')]:
                gate = page.request.get(BASE+'/api/social-rebuild-status', params={'url':url})
                assert gate.ok and gate.json()['provider']==provider and gate.json()['ready'] is False, gate.text()
                denial = page.request.post(BASE+'/api/social-rebuild-source', data={'url':url})
                assert denial.status == 403, denial.text()
                print(provider, 'unapproved input denied by actual server; no paid lookup', flush=True)
            gate = page.request.get(BASE+'/api/social-rebuild-status', params={'url':POST})
            assert gate.ok and gate.json()['ready'] is True and gate.json()['kind']=='registered', gate.text()
            page.locator('#linkRebuildUrl').fill(POST)
            with page.expect_response(lambda res: '/api/social-rebuild-source' in res.url and res.request.method=='POST', timeout=90000) as response:
                page.locator('#linkRebuildStart').click()
            res = response.value
            assert res.ok, res.text()
            assert res.headers['x-video-sha256']==SOURCE_SHA and res.headers['x-video-source-kind']=='registered'
            raw = res.body()
            assert hashlib.sha256(raw).hexdigest()==SOURCE_SHA
            source = pathlib.Path(tmp)/'source.mp4'
            source.write_bytes(raw)
            def inspect(path):
                return json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(path)]))
            original = inspect(source)
            assert len(original['streams'])==1 and original['streams'][0]['codec_type']=='video'
            try:
                page.locator('#linkRebuildSave').wait_for(state='visible',timeout=180000)
            except Exception as exc:
                raise RuntimeError(page.locator('#linkRebuildStatus').inner_text()) from exc
            assert 'visual match to embed not independently verified' in page.locator('#linkRebuildDetails').inner_text()
            with page.expect_download() as info:
                page.locator('#linkRebuildSave').click()
            output = pathlib.Path(tmp)/info.value.suggested_filename
            info.value.save_as(str(output))
            assert hashlib.sha256(output.read_bytes()).hexdigest()!=SOURCE_SHA
            rebuilt = inspect(output)
            s, t = original['streams'][0], rebuilt['streams'][0]
            print('SOURCE metadata:', json.dumps({k:s.get(k) for k in ('width','height','sample_aspect_ratio','display_aspect_ratio','nb_read_frames','nb_frames','duration','start_time','avg_frame_rate','r_frame_rate','side_data_list')}), flush=True)
            print('OUTPUT metadata:', json.dumps({k:t.get(k) for k in ('width','height','sample_aspect_ratio','display_aspect_ratio','nb_read_frames','nb_frames','duration','start_time','avg_frame_rate','r_frame_rate','side_data_list')}), flush=True)
            print('Browser verification:', page.locator('#linkRebuildDetails').inner_text(), flush=True)
            assert len(rebuilt['streams'])==1 and t['codec_type']=='video'
            assert (s['width'],s['height'],s['nb_read_frames'])==(t['width'],t['height'],t['nb_read_frames'])
            assert abs(float(original['format']['duration'])-float(rebuilt['format']['duration']))<.06
            # Compare decoded presentation frames to the verified publisher file.
            # This does not assert equivalence to the social-platform embed.
            quality = subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(source),'-i',str(output),
                '-filter_complex','[0:v]settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[a];[1:v]settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[b];[a][b]ssim=shortest=1',
                '-an','-f','null','-'],capture_output=True,text=True,check=True).stderr
            score = re.search(r'All:([0-9.]+)',quality)
            assert score, quality[-2000:]
            print('Decoded source/output SSIM:', score.group(1), flush=True)
            assert float(score.group(1))>=0.90, 'Reconstruction is visually below trial threshold'
            print('REAL PUBLISHER COUNTERPART, NOT PLATFORM FRAME MATCH:', page.locator('#linkRebuildDetails').inner_text(), output.name, output.stat().st_size, 'bytes', flush=True)
            print('Credit: NASA, ESA, and J. Nichols (University of Leicester)', flush=True)
            browser.close()
    finally:
        server.terminate()
