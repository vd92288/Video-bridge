"""Exercise real decoding and encoding of a synthetic, silent original."""
import base64
import hashlib
import json
import pathlib
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect

with tempfile.TemporaryDirectory() as tmp:
    source = pathlib.Path(tmp) / 'source.mp4'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30','-t','2','-an','-c:v','libx264','-pix_fmt','yuv420p','-y',str(source)], check=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
        page.goto('http://127.0.0.1:8742/rebuild-link.html')
        result = page.evaluate("""async data=>{
          const m=await import('/rebuild-link.js');
          const lib=await import('/mediabunny-1.66.8.js');
          const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
          const r=await m.rebuildBytes(bytes,lib,document.createElement('canvas'),new AbortController().signal);
          return {frames:r.frames,width:r.width,height:r.height,duration:r.duration,mime:r.blob.type,size:r.blob.size};
        }""", base64.b64encode(source.read_bytes()).decode())
        assert result['frames']==60, result
        assert (result['width'],result['height'])==(320,180), result
        assert abs(result['duration']-2)<.06, result
        assert result['size']>0 and result['mime'] in ('video/mp4','video/webm'), result
        print(result)
        # Exercise actual UI from authorized link through verification to local download.
        raw=source.read_bytes()
        def inspect(route):
            route.fulfill(json={'size':len(raw),'version':'a'*64,'provider':'USGS','durationSeconds':2})
        def original(route):
            route.fulfill(status=200,headers={'content-type':'video/mp4','content-length':str(len(raw)),'x-video-sha256':hashlib.sha256(raw).hexdigest(),'x-video-source-kind':'registered','x-video-version':'a'*64},body=raw)
        page.route('**/api/publisher-rebuild-inspect?*',inspect)
        page.route('**/api/publisher-rebuild-source?*',original)
        page.locator('#linkRebuildUrl').fill('https://www.usgs.gov/media/videos/synthetic-test-fixture')
        page.locator('#linkRebuildStart').click()
        page.locator('#linkRebuildSave').wait_for(state='visible',timeout=120000)
        with page.expect_download() as info:
            page.locator('#linkRebuildSave').click()
        downloaded=pathlib.Path(tmp)/info.value.suggested_filename
        info.value.save_as(str(downloaded))
        assert downloaded.read_bytes()!=raw, 'must be a newly encoded file'
        metadata=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(downloaded)]))
        tracks=metadata['streams']
        assert len(tracks)==1 and tracks[0]['codec_type']=='video',metadata
        assert (tracks[0]['width'],tracks[0]['height'])==(320,180),metadata
        assert abs(float(metadata['format']['duration'])-2)<.06,metadata
        print('UI download verified:', downloaded.name, downloaded.stat().st_size, 'bytes; new video, not source')
        page.locator('#linkRebuildUrl').fill('https://www.youtube.com/watch?v=jfmXknX3t_4')
        expect(page.locator('#linkRebuildStatus')).to_contain_text('Link changed')
        assert page.locator('#linkRebuildResult').is_hidden()
        assert page.locator('#linkRebuildSave').get_attribute('href') is None
        page.locator('#linkRebuildStart').click()
        expect(page.locator('#linkRebuildStatus')).to_contain_text('not an authorized downloadable source')
        assert page.locator('#linkRebuildSave').is_hidden()
        # Social creator route contract: mock upstream authorization and
        # verified silent transfer; never call paid or third-party APIs here.
        for provider,url in [('x','https://x.com/creator/status/123456789'),('facebook','https://www.facebook.com/creator/videos/987654321/'),('youtube','https://youtu.be/jfmXKNX3t_4'),('tiktok','https://www.tiktok.com/@creator/video/1234567890')]:
            page.route('**/api/social-rebuild-status?*',lambda route: route.fulfill(json={'ready':True,'provider':provider,'kind':'registered'}))
            page.route('**/api/social-rebuild-source',original)
            page.locator('#linkRebuildUrl').fill(url)
            page.locator('#linkRebuildStart').click()
            page.locator('#linkRebuildSave').wait_for(state='visible',timeout=120000)
            with page.expect_download() as info:
                page.locator('#linkRebuildSave').click()
            output=pathlib.Path(tmp)/(provider+'-'+info.value.suggested_filename)
            info.value.save_as(str(output))
            assert output.stat().st_size>0 and output.read_bytes()!=raw
            print(provider+' authorized creator route (mocked upstream): new video downloaded')
            page.unroute('**/api/social-rebuild-status?*')
            page.unroute('**/api/social-rebuild-source')
        browser.close()
