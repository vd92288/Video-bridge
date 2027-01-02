"""Original generated fixtures: no remote access, protected content or API calls."""
import importlib.util
import pathlib
import subprocess
import tempfile
import unittest
from fractions import Fraction

spec=importlib.util.spec_from_file_location('proof',pathlib.Path(__file__).with_name('prove-lossless-reconstruction.py'))
proof=importlib.util.module_from_spec(spec);spec.loader.exec_module(proof)

class LosslessProofTest(unittest.TestCase):
    def fixture(self, folder, dims, rate, filter_expr=None, audio=False):
        src=folder/'source.mp4'
        args=['ffmpeg','-v','error','-f','lavfi','-i',f'testsrc2=s={dims}:r={rate}:d=2']
        if audio:args+=['-f','lavfi','-i','anullsrc=r=48000:cl=mono','-shortest','-c:a','aac']
        if filter_expr:args+=['-vf',filter_expr,'-fps_mode','vfr']
        args+=['-c:v','libx264','-pix_fmt','yuv420p','-y',str(src)]
        subprocess.run(args,check=True)
        return src

    def test_lossless_landscape_and_fractional_cadence(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=pathlib.Path(tmp);source=self.fixture(folder,'320x180','30000/1001')
            report=proof.prove(source,folder/'rebuilt.mp4','ultrafast',proof.sha(source))
            self.assertEqual(report['frames'],60)
            self.assertEqual(report['frames'],report['identical_sha256_frames'])
            self.assertEqual(report['timing_difference_ms'],0)
            self.assertNotEqual(report['source_sha256'],report['output_sha256'])
            print('LOSSLESS landscape',report,flush=True)

    def test_lossless_portrait(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=pathlib.Path(tmp);source=self.fixture(folder,'180x320','24')
            report=proof.prove(source,folder/'rebuilt.mp4','ultrafast')
            self.assertEqual(report['frames'],48)
            self.assertEqual(report['frames'],report['identical_sha256_frames'])
            print('LOSSLESS portrait',report,flush=True)

    def test_verification_rejects_mutations(self):
        timeline=((Fraction(0),Fraction(1,30)),(Fraction(1,30),Fraction(1,30)))
        original=('a','b')
        for invalid in [('x','b'),('b','a'),('a',)]:
            with self.subTest(frame_variant=invalid),self.assertRaisesRegex(ValueError,'decoded frame'):
                proof.verify_frames(original,invalid,timeline,timeline)
        with self.assertRaisesRegex(ValueError,'timing'):
            proof.verify_frames(original,original,timeline,((Fraction(0),Fraction(1,30)),(Fraction(1,30),Fraction(1,25))))

    def test_refuses_audio_and_wrong_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=pathlib.Path(tmp);source=self.fixture(folder,'160x90','24',audio=True);dest=folder/'rebuilt.mp4'
            with self.assertRaisesRegex(AssertionError,'silent video stream'):proof.prove(source,dest)
            with self.assertRaisesRegex(AssertionError,'checksum'):proof.prove(source,dest,expected_sha='0'*64)
            self.assertFalse(dest.exists())

if __name__=='__main__':unittest.main(verbosity=2)
