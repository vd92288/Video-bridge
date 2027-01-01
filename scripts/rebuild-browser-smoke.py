"""Exercise real decoding and encoding of a synthetic, silent original."""
import base64
import pathlib
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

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
        browser.close()
