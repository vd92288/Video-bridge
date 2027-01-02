"""Offline proof for a new lossless encode of a local, authorized silent MP4.
No URLs, no remote fetching, no automatic exports. The input must be YUV420P
with one video track. All decoded-plane SHA-256 hashes, presentation timestamps
and frame durations must match; the new container SHA-256 must differ.
"""
import argparse
import hashlib
import json
import pathlib
import subprocess
import tempfile
from fractions import Fraction


def run(args):
    return subprocess.check_output(args, stderr=subprocess.PIPE, text=True)


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def probe(path):
    p=json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-show_frames','-of','json',str(path)]))
    tracks=p['streams'];assert len(tracks)==1 and tracks[0]['codec_type']=='video','Only one silent video stream is supported'
    t=tracks[0];assert t['pix_fmt']=='yuv420p','The strict proof requires native 8-bit YUV420P, not converted pixels'
    assert 0<int(t['width'])<=1920 and 0<int(t['height'])<=1920 and int(t['width'])*int(t['height'])<=1920*1080
    assert 0<float(p['format']['duration'])<=30.001,'Input exceeds proof duration limit'
    base=Fraction(t['time_base']);frames=p['frames'];assert 0<len(frames)<=1800
    stamps=[int(x['best_effort_timestamp'])*base for x in frames]
    first=stamps[0];assert all(b>a for a,b in zip(stamps,stamps[1:])),'Nonmonotonic presentation timestamps'
    durations=[]
    for i,frame in enumerate(frames):
        v=frame.get('duration',frame.get('pkt_duration'))
        if v is not None: durations.append(int(v)*base)
        elif i+1<len(stamps):durations.append(stamps[i+1]-stamps[i])
        else:durations.append(int(t['duration_ts'])*base-(stamps[-1]-first))
    assert all(d>0 for d in durations),'Missing or invalid frame duration'
    return t,tuple(zip(stamps,durations))


def framehashes(path):
    data=run(['ffmpeg','-v','error','-i',str(path),'-map','0:v:0','-an','-fps_mode','passthrough','-f','framehash','-hash','sha256','-'])
    return tuple(line.rsplit(',',1)[-1].strip() for line in data.splitlines() if line and not line.startswith('#'))


def verify_frames(original, rebuilt, timeline, rebuilt_timeline):
    if rebuilt != original:
        raise ValueError('At least one decoded frame differs, is absent, or is reordered')
    if rebuilt_timeline != timeline:
        raise ValueError('Frame presentation timing or duration changed')


def prove(source,destination,preset='medium',expected_sha=None):
    assert source.is_file() and source.suffix.lower()=='.mp4','Input must be an existing local MP4'
    assert 0<source.stat().st_size<=15_000_000,'Input exceeds 15 MB proof limit'
    original_sha=sha(source)
    if expected_sha is not None:assert original_sha==expected_sha,'Source checksum mismatch'
    before,timeline=probe(source);original=framehashes(source)
    assert len(original)==len(timeline),'Decoded frame count mismatch'
    assert destination!=source and not destination.exists(),'Output must be new; input is never overwritten'
    # Encode in software using lossless H.264. Pass presentation timing through
    # and use the input's rational timescale rather than imposing a new FPS.
    timescale=Fraction(before['time_base']).denominator
    try:
        subprocess.run(['ffmpeg','-v','error','-nostdin','-i',str(source),'-map','0:v:0','-an','-fps_mode','passthrough','-enc_time_base','demux','-c:v','libx264','-preset',preset,'-crf','0','-pix_fmt','yuv420p','-video_track_timescale',str(timescale),'-fs','180000000','-n',str(destination)],check=True,timeout=180)
        after,rebuilt_timeline=probe(destination);rebuilt=framehashes(destination)
        assert sha(destination)!=original_sha,'Result is not a newly encoded file'
        assert (before['width'],before['height'])==(after['width'],after['height']),'Geometry changed'
        verify_frames(original,rebuilt,timeline,rebuilt_timeline)
        return {'frames':len(original),'identical_sha256_frames':len(rebuilt),'timing_difference_ms':0,'source_bytes':source.stat().st_size,'new_bytes':destination.stat().st_size,'profile':after['profile'],'pixel_format':after['pix_fmt'],'preset':preset,'source_sha256':original_sha,'output_sha256':sha(destination),'phone_playback':'unverified'}
    except BaseException:
        destination.unlink(missing_ok=True);raise


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=pathlib.Path)
    parser.add_argument('--sha256',help='Optional known source SHA-256')
    parser.add_argument('--preset',choices=['ultrafast','fast','medium','slow'],default='medium')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='vb-proof-') as tmp:
        # A transient proof file; no user-facing or original-file download.
        print(json.dumps(prove(args.source.resolve(),pathlib.Path(tmp)/'new-lossless.mp4',args.preset,args.sha256)))
