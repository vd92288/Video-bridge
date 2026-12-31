import json,pathlib,time,hashlib,resource
import numpy as np,onnxruntime as ort
R=pathlib.Path('vb-high-quality-holdout');p=pathlib.Path('vb-detector-recovery/frames_fp16w.onnx');assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()=='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819'
(R/'local').mkdir(exist_ok=True);opt=ort.SessionOptions();opt.intra_op_num_threads=4;opt.inter_op_num_threads=1;opt.enable_cpu_mem_arena=False;opt.enable_mem_pattern=False;opt.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
s=ort.InferenceSession(str(p),sess_options=opt,providers=['CPUExecutionProvider']);done=set();deadline=time.monotonic()+1800
while len(done)<10 and time.monotonic()<deadline:
 try:rows=json.loads((R/'selected.json').read_text())
 except (FileNotFoundError,json.JSONDecodeError):time.sleep(2);continue
 for m in rows:
  id=m['id'];o=R/'local'/(id+'.json')
  if id in done:continue
  if o.exists():done.add(id);continue
  arr=np.load(R/id/'raw.npy');assert hashlib.sha256(arr.tobytes()).hexdigest()==m['raw_sha256'];t=time.monotonic();scores=[float(s.run(['logit'],{'pixel_values':np.ascontiguousarray(x.astype(np.float32).transpose(2,0,1)[None]/127.5-1)})[0].item()) for x in arr];med=float(np.median(scores));d={**m,'median_logit':med,'flagged':med>2.0797,'threshold':2.0797,'frame_logits':scores,'elapsed':time.monotonic()-t,'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss};o.write_text(json.dumps(d,indent=2));done.add(id);print(len(done),id,m['label'],round(med,3),d['flagged'],flush=True)
 time.sleep(2)
