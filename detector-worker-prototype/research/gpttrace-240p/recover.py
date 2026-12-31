import pathlib,hashlib,urllib.request,subprocess,json,csv,concurrent.futures,io
import numpy as np
from PIL import Image
root=pathlib.Path('vb-detector-recovery')
base='https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10/resolve/main/'
labels=[
('v3c3f0ab2a4c9','ai_generated','0;17;34;51;69;86;103;120'),
('v36e3c2d971d5','ai_generated','0;20;40;60;80;100;120;140'),
('v486d509f7f5d','ai_generated','0;20;40;60;80;100;120;140'),
('vfe2c2bc901c6','conventional_edit_or_cgi','0;36;71;107;142;178;213;249'),
('v0cdff3403e5e','ai_generated','0;20;40;60;80;100;120;140'),
('vd39cda96f08e','conventional_edit_or_cgi','0;43;85;128;171;214;256;299'),
('v0643b62c1cd1','ai_generated','0;17;34;51;69;86;103;120'),
('v480eb6a7893c','camera_original','0;36;71;107;142;178;213;249'),
('v1e723ebf3a8e','camera_original','0;43;85;128;171;214;256;299'),
('vc8c3f6d8248d','camera_original','0;34;68;102;136;170;204;238'),
('vb90ed88c28e1','camera_original','0;21;43;64;85;106;128;149'),
('v3fae73976c72','ai_generated','0;17;34;51;69;86;103;120'),
('ve2ea5fe29e63','camera_original','0;43;85;128;171;214;256;299'),
('vde320d3675f1','camera_original','0;43;85;128;170;213;255;298'),
('v7b02eeabd651','ai_generated','0;17;34;51;69;86;103;120'),
('vbe7a246b8157','camera_original','0;43;85;128;171;214;256;299'),
('v5b3eec207c14','camera_original','0;43;85;128;171;214;256;299'),
('v1ebcbbc210b8','ai_generated','0;17;34;51;69;86;103;120'),
('va834d1d27c72','ai_generated','0;17;34;51;69;86;103;120'),
('v368dfe5ff881','ai_generated','0;17;34;51;69;86;103;120')]
def probe(p):
 q=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height,avg_frame_rate:format=duration','-of','json',str(p)]))
 assert all(x['codec_type']!='audio' for x in q['streams']);return next(x for x in q['streams'] if x['codec_type']=='video')
metadata=list(csv.DictReader(io.StringIO(urllib.request.urlopen(base+'metadata.csv',timeout=30).read().decode())))
md={v['id']:v for v in metadata if v['media']=='video' and v['variant']=='original'}
def prepare(case):
 id,label,ind=case; inds=list(map(int,ind.split(';'))); m=md[id]; assert m['label']==('ai' if label=='ai_generated' else 'real')
 out=root/'samples-compressed'/id;out.mkdir(exist_ok=True,parents=True)
 if (out/'meta.json').exists():return
 p=root/'clips'/(id+'.mp4')
 if not p.exists():
  with urllib.request.urlopen(base+m['file'],timeout=60) as f:
   with p.open('wb') as o:
    size=0
    while True:
     b=f.read(1<<20)
     if not b:break
     size+=len(b)
     if size>64_000_000:raise ValueError('clip exceeds safe cap')
     o.write(b)
 assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest().startswith(id[1:])
 s=probe(p);w,h=s['width'],s['height'];scale=240/min(w,h);w,h=[max(2,int(round(x*scale/2))*2) for x in (w,h)]
 temp=out/'compressed.mp4'
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-threads','1','-i',str(p),'-an','-vf',f'scale={w}:{h}','-fps_mode','passthrough','-c:v','libx264','-threads','1','-preset','ultrafast','-crf','34','-pix_fmt','yuv420p',str(temp)],check=True)
 ss=probe(temp);scale=448/min(w,h);ww,hh=[max(2,int(round(x*scale/2))*2) for x in (w,h)]
 f='select='+ '+'.join('eq(n\\,%d)'%i for i in inds)+f',scale={ww}:{hh},crop=448:448'
 raw=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-threads','1','-i',str(temp),'-an','-vf',f,'-fps_mode','passthrough','-frames:v','8','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert len(raw)==8*448*448*3
 for i,frame in enumerate(np.frombuffer(raw,np.uint8).reshape(8,448,448,3)):Image.fromarray(frame).save(out/(f'{i}.jpg'),quality=95,subsampling=0)
 (out/'meta.json').write_text(json.dumps({'id':id,'label':label,'license':m['license'],'author':m['author'],'source_url':m['source_url'],'generator':m['generator'],'indices':inds,'source_sha256':hashlib.file_digest(p.open('rb'),'sha256').hexdigest(),'compressed_sha256':hashlib.file_digest(temp.open('rb'),'sha256').hexdigest(),'dimensions':[w,h],'compression':'H264 CRF34 ultrafast native fps short-side 240, 448 center crop JPEG q95 sampling'}))
 print('prepared',id,label,flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(prepare,labels))
(root/'labels.json').write_text(json.dumps(labels))
