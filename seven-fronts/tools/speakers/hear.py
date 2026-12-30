"""Checks intelligibility: an open recogniser writes down each take, compared with the text. python hear.py <asr dir> <voice dir> <out.json>
Hebrew: zipformer2-66m-streaming-he (CC BY 4.0, Yakov Kolani / ivrit.ai); English: Whisper base.en, Arabic: Whisper large-v3-turbo (MIT)."""
import sys, os, re, json, glob, numpy as np, soundfile as sf; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lines import L, S as STREET, WHO; import arabic
def norm(t): t = re.sub(r'[^\w\s]', '', t.replace('"', '').replace('-', ' ')).lower(); return ' '.join(t.split())
def dist(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]
if __name__ == '__main__':
    import sherpa_onnx; asr, src, out = sys.argv[1:4]; R = json.load(open(out)) if os.path.exists(out) else {}
    he = sherpa_onnx.OnlineRecognizer.from_transducer(tokens=f'{asr}/tokens.txt', encoder=f'{asr}/encoder.int8.onnx', decoder=f'{asr}/decoder.int8.onnx', joiner=f'{asr}/joiner.int8.onnx', model_type='zipformer2', num_threads=2, decoding_method='modified_beam_search'); en = ara = None
    for id, who, text in [(l[0], l[2], l[3]) for l in L] + [(l[0], 'ops', l[5]) for l in STREET]:
        for f in sorted(glob.glob(f'{src}/{id}.*wav')):
            k = os.path.basename(f)[:-4]; m = os.path.getmtime(f)
            if k in R and R[k]['m'] == m: continue
            a, sr = sf.read(f, dtype='float32')
            if WHO[who]['lang'] == 'en':
                if en is None: from faster_whisper import WhisperModel; en = WhisperModel('base.en', compute_type='int8', cpu_threads=2)
                from scipy.signal import resample_poly; h = ' '.join(s.text for s in en.transcribe(resample_poly(a, 160, 441).astype('f4') if sr == 44100 else resample_poly(a, 1, 3).astype('f4'), beam_size=5)[0])
            elif WHO[who]['lang'] == 'ar':
                if ara is None: from faster_whisper import WhisperModel; ara = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8', cpu_threads=2, download_root=os.environ.get('FW'))
                from scipy.signal import resample_poly; h = ' '.join(s.text.strip() for s in ara.transcribe(resample_poly(a, 160, 441).astype('f4'), language='ar', beam_size=5, condition_on_previous_text=False)[0])
            else:
                s = he.create_stream(); s.accept_waveform(sr, np.concatenate([np.zeros(sr // 3, 'f4'), a, np.zeros(int(1.5 * sr), 'f4')])); s.input_finished()
                while he.is_ready(s): he.decode_stream(s)
                h = he.get_result(s)
            x, y = (norm(arabic.plain(q)) for q in (text, h)) if WHO[who]['lang'] == 'ar' else (norm(text), norm(h)); R[k] = dict(m=m, wer=round(dist(x.split(), y.split()) / len(x.split()), 3), cer=round(dist(x, y) / len(x), 3), heard=h, dur=round(len(a) / sr, 2)); print(k, R[k]['wer'], R[k]['cer'], h if R[k]['wer'] else '', flush=True); json.dump(R, open(out, 'w'), ensure_ascii=False, indent=0)

