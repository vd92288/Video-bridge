import json,pathlib,hashlib,time,resource
import numpy as np
from PIL import Image
import onnxruntime as ort
root=pathlib.Path('vb-detector-recovery');p=root/'frames_fp16w.onnx'
assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()=='ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819'
o=ort.SessionOptions();o.intra_op_num_threads=4;o.inter_op_num_threads=1;o.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL;o.enable_cpu_mem_arena=False;o.enable_mem_pattern=False;o.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
s=ort.InferenceSession(str(p),sess_options=o,providers=['CPUExecutionProvider'])
assert s.get_inputs()[0].name=='pixel_values' and s.get_inputs()[0].shape==[1,3,448,448]
# Wait only for prepared, independently verified inputs.
for _ in range(120):
 if (root/'labels.json').exists():break
 time.sleep(1)
rows=json.loads((root/'labels.json').read_text())
for id,label,_ in rows:
 out=root/'results'/(id+'.json');dir=root/'samples-compressed'/id
 if out.exists():continue
 assert (dir/'meta.json').exists()
 t=time.monotonic();scores=[]
 for i in range(8):
  frame=np.array(Image.open(dir/(f'{i}.jpg')).convert('RGB'))
  x=np.ascontiguousarray(frame.astype(np.float32).transpose(2,0,1)[None]/127.5-1)
  scores.append(float(s.run(['logit'],{'pixel_values':x})[0].item()))
 med=float(np.median(scores));d={'id':id,'label':label,'model':'fp16-compressed','median_logit':med,'flagged':med>2.0797,'frame_logits':scores,'threshold':2.0797,'seconds':time.monotonic()-t,'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'sample_sha256':[hashlib.file_digest((dir/(f'{i}.jpg')).open('rb'),'sha256').hexdigest() for i in range(8)],'metadata':json.loads((dir/'meta.json').read_text())}
 out.write_text(json.dumps(d,indent=2));print(id,label,round(med,3),d['flagged'],round(d['seconds'],1),flush=True)
