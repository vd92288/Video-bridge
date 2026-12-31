"""Research-only original GPTTrace on five authorized silent historical films."""
import pathlib,json,subprocess,hashlib,math,time,resource
import onnxruntime as ort
import numpy as np
root=pathlib.Path('vb-detector-recovery');data=pathlib.Path('vb-split-research/legacy')
p=root/'frames_fp16w.onnx'
assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()=='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819'
opts=ort.SessionOptions();opts.intra_op_num_threads=2;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL;opts.enable_cpu_mem_arena=False;opts.enable_mem_pattern=False;opts.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
s=ort.InferenceSession(str(p),sess_options=opts,providers=['CPUExecutionProvider'])
out=root/'legacy';out.mkdir(exist_ok=True)
for clip in sorted(data.glob('*.ogv')):
 metadata=json.loads(clip.with_name(clip.name+'.json').read_text())
 assert hashlib.file_digest(clip.open('rb'),'sha256').hexdigest()==metadata['sha256']
 v=metadata['probe']['streams'][0];assert all(x['codec_type']=='video' for x in metadata['probe']['streams'])
 duration=float(metadata['probe']['format']['duration']);start=max(0,(duration-10)/2);w,h=v['width'],v['height'];scale=448/min(w,h);w,h=[max(2,int(round(i*scale/2))*2) for i in (w,h)]
 t=time.monotonic();raw=subprocess.check_output(['ffmpeg','-v','error','-threads','1','-ss',f'{start:.3f}','-i',str(clip),'-an','-vf',f'fps=1,scale={w}:{h},crop=448:448','-frames:v','8','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert len(raw)==8*448*448*3
 a=np.frombuffer(raw,np.uint8).reshape(8,448,448,3)
 vals=[float(s.run(['logit'],{'pixel_values':np.ascontiguousarray(frame.astype(np.float32).transpose(2,0,1)[None]/127.5-1)})[0].item()) for frame in a]
 med=float(np.median(vals));r={'id':clip.stem,'source':metadata,'known_label':'historical_non_generated','median_logit':med,'flagged':med>2.0797,'threshold':2.0797,'logits':vals,'startSeconds':start,'frames':8,'sampleFps':1,'seconds':time.monotonic()-t,'peakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss}
 (out/(clip.stem+'.json')).write_text(json.dumps(r,indent=2));print(clip.stem,round(med,3),r['flagged'],round(r['seconds'],1),flush=True)
