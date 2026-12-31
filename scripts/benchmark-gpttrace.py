"""Research-only GPTTrace v8 per-frame ONNX comparison.
Publisher: https://huggingface.co/nakas/gpttrace-video-v8 (weights CC BY-SA 4.0).
Pinned revision 871aa986c6df888d35b6e7747d3d6b5eeac65226.
No weights are bundled or fetched; use authorized local visual files.
Scores are model logits, not calibrated probabilities or authenticity verdicts.
"""
import argparse, hashlib, subprocess, json, time, pathlib
import numpy as np
import onnxruntime as ort
parser=argparse.ArgumentParser(description="Local-only research benchmark; no automatic model/media downloads or production inference.")
parser.add_argument("--model-dir",required=True,type=pathlib.Path,help="Directory containing the pinned config.json and frames.onnx")
parser.add_argument("--results-dir",required=True,type=pathlib.Path)
parser.add_argument("videos",nargs="+",type=pathlib.Path,help="Authorized local video files")
args=parser.parse_args()
root=args.model_dir.resolve()
args.results_dir.mkdir(parents=True,exist_ok=True)
MODEL_SHA="ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819"
CONFIG_SHA="07f490904d86f4af07605eba19d5dcb11702119ade530238ddda4c5411a900e9"
def sha256(path):
 with path.open("rb") as f:
  return hashlib.file_digest(f,"sha256").hexdigest()
if sha256(root/"frames.onnx")!=MODEL_SHA or sha256(root/"config.json")!=CONFIG_SHA:
 raise ValueError("Model/config must match the pinned published revision.")
if any(not p.is_file() for p in args.videos):
 raise ValueError("Only authorized existing local video paths are accepted.")
if len({p.stem for p in args.videos})!=len(args.videos):
 raise ValueError("Video filenames must be distinct for separate result records.")
cfg=json.loads((root/'config.json').read_text())
o=ort.SessionOptions()
o.intra_op_num_threads=4
o.inter_op_num_threads=1
o.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
# Model file is pinned and checksum-verified before this script is run.
t=time.monotonic();sess=ort.InferenceSession(str(root/'frames.onnx'),sess_options=o,providers=['CPUExecutionProvider'])
print('loaded',round(time.monotonic()-t,2),sess.get_inputs()[0].shape,sess.get_outputs()[0].name,flush=True)
assert sess.get_inputs()[0].name=='pixel_values' and sess.get_inputs()[0].shape==[1,3,448,448]
def infer(x):
 return float(sess.run(['logit'],{'pixel_values':np.ascontiguousarray(x,np.float32)})[0].item())
probe=((np.arange(1*3*448*448,dtype=np.int64)%251)/125.-1.).astype(np.float32).reshape(1,3,448,448)
t=time.monotonic();actual=infer(probe)
expected=cfg['frames_onnx']['probe_logit_cpu'][0]
print('probe',actual,'expected',expected,'seconds',round(time.monotonic()-t,2),flush=True)
assert abs(actual-expected)<=.02,'published self-check mismatch'
def sample(path):
 p=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,avg_frame_rate:format=duration','-of','json',str(path)]))
 stream=p['streams'][0];w,h=stream['width'],stream['height'];a,b=map(int,stream['avg_frame_rate'].split('/'));fps=a/b;dur=float(p['format']['duration'])
 scale=448/min(w,h);w,h=[max(2,int(round(x*scale/2))*2) for x in (w,h)]
 frames=[]
 # Match publisher sampling contract: native eight then eight at 4 fps,
 # from the middle; resize short-side 448 and centre crop.
 for start,filter in [(0.5*max(0,dur-8/fps-.1),f'scale={w}:{h}'),(0.5*max(0,dur-2),f'fps=4,scale={w}:{h}')]:
  raw=subprocess.check_output(['ffmpeg','-v','error','-ss',f'{start:.3f}','-i',str(path),'-an','-vf',filter,'-frames:v','8','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
  if len(raw)!=8*w*h*3:raise RuntimeError('Insufficient decoded frames; no padding for this smoke set')
  img=np.frombuffer(raw,np.uint8).reshape(8,h,w,3)
  y,x=(h-448)//2,(w-448)//2
  frames.extend(img[:,y:y+448,x:x+448])
 return frames
for p in args.videos:
 t=time.monotonic();arr=sample(p);scores=[]
 for i,frame in enumerate(arr):
  x=(frame.astype(np.float32).transpose(2,0,1)[None]/127.5-1)
  scores.append(infer(x))
  if i in (3,7,11,15):print(p.stem,'frames',i+1,'elapsed',round(time.monotonic()-t,2),flush=True)
 med=float(np.median(scores));threshold=cfg['thresholds']['frames']['served'];balanced=cfg['thresholds']['frames']['balanced']
 result={'fixtureId':p.stem,'model':'gpttrace-video-v8 frames_fp16w','modelRevision':'871aa986c6df888d35b6e7747d3d6b5eeac65226','modelSha256':'ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819','ort':ort.__version__,'scoreLogitMedian':med,'perFrameLogits':scores,'servedThreshold':threshold,'flaggedAtServed':med>threshold,'balancedThreshold':balanced,'flaggedAtBalanced':med>balanced,'elapsedSeconds':round(time.monotonic()-t,2)}
 (args.results_dir/(p.stem+'-local-result.json')).write_text(json.dumps(result,indent=2))
 print(json.dumps(result),flush=True)
