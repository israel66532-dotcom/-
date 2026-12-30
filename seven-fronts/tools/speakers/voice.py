"""Voices: BlueTTS v3 (MIT; voice styles from LibriTTS-R, CC BY 4.0, two or three blended into one new voice). python voice.py <blue dir> <out dir> [ids]
python voice.py arabic <supertonic-3 dir> <out dir> [ids]; python voice.py street <blue dir> <out dir> [ids]"""
import sys, os, re, json, numpy as np, soundfile as sf; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lines import L, S as STREET, SCENE, WHO
KIND = sys.argv.pop(1) if sys.argv[1] in ('arabic', 'street') else ''
blue, out = sys.argv[1:3]; only = sys.argv[3:]; os.makedirs(out, exist_ok=True)
VOICE = {'pm': ({'adam': .6, 'david': .4}, .97), 'usa': ({'michael': .5, 'adam': .5}, .95), 'ops': ({'jonathan': .5, 'ariel': .5}, 1.06), 'spox': ({'yael': .5, 'tamar': .5}, 1.0), 'anchor': ({'maya': .55, 'emma': .45}, 1.04), 'man': ({'ethan': .55, 'david': .45}, 1.03), 'field': ({'shira': .6, 'noa': .4}, 1.05), 'enemy': ({'adam': .7, 'daniel': .3}, .88)}
# readings the Hebrew reader got wrong, corrected by hand (IPA with stress)
FIX = [('bebˈejt jeladˈim', 'babˈajit jeladˈim'), ('ubˈatem', 'uvˈatem'), ('kaplˈan', 'kˈaplan'), ('hatˈat-kaʁka ', 'hatˈat kaʁkaʔˈi '), ('ʃalχˈu', 'ʃilχˈu'), ('toʁˈej', 'tuʁˈej'), ('kʃetofˈiaʔa', 'kʃetofˈia'), ('ʃeʃoɡˈeʁ', 'ʃeʃuɡˈaʁ'), ('sifˈaʁti', 'safˈaʁti'), ('bˈo niʁʔˈe', 'bˈoʔu niʁʔˈe'), ('hameʃaɡʁˈim', 'hamaʃɡeʁˈim')]
SEEDS = 3
def style(mix):
    from blue_onnx import load_voice_style, Style
    S = [(load_voice_style([f'{blue}/voices/{v}.json']), w) for v, w in mix.items()]; t = sum(w for _, w in S)
    return Style(sum(s.ttl * w for s, w in S) / t, sum(s.dp * w for s, w in S) / t, model=S[0][0].model, speed_scale=S[0][0].speed_scale)
# Arabic: Supertonic 3 (Supertone Inc., BigScience OpenRAIL-M) with blends of its stock voices
AR = {'enemy': ({'M1': .5, 'M3': .5}, .92), 'arab': ({'M4': .6, 'M2': .4}, 1.0)}
def arabic(st3, out, only):
    from supertonic import TTS; import arabic as ar
    t = TTS(model_dir=st3, auto_download=False, intra_op_num_threads=2); ipa = json.load(open(f'{out}/ipa.json')) if os.path.exists(f'{out}/ipa.json') else {}
    def blend(mix): S = [(t.get_voice_style(v), w) for v, w in mix.items()]; r = S[0][0]; r.ttl, r.dp = sum(s.ttl * w for s, w in S), sum(s.dp * w for s, w in S); return r
    st = {k: blend(v[0]) for k, v in AR.items()}
    for id, ev, who, text, *_ in L:
        if who not in AR or only and id not in only: continue
        ipa[id] = ar.ipa(text); json.dump(ipa, open(f'{out}/ipa.json', 'w'), ensure_ascii=False, indent=1)
        for k in range(SEEDS): np.random.seed(100 + k); a, _ = t.synthesize(text, st[who], total_steps=14, speed=AR[who][1], lang='ar', silence_duration=.35); a = np.asarray(a).squeeze(); sf.write(f'{out}/{id}.{k}.wav', a, 44100)
        print(id, round(len(a) / 44100, 2), ipa[id], flush=True)
if __name__ == '__main__':
    if KIND == 'arabic': arabic(blue, out, only); sys.exit()
    from blue_onnx import BlueTTS; from renikud_onnx import G2P
    tts = BlueTTS(f'{blue}/onnx', f'{blue}/voices/adam.json', precision='fp32', renikud_path=f'{blue}/renikud/model.onnx'); g = G2P(f'{blue}/renikud/model.onnx')
    os.environ['POLYG2P_DATA'] = f'{blue}/poly'; from polyg2p import Phonemizer; en = Phonemizer(data_dir=f'{blue}/poly'); os.environ.setdefault('POLYG2P_EN_MODEL', 'large')
    ipa = json.load(open(f'{out}/ipa.json')) if os.path.exists(f'{out}/ipa.json') else {}; st = {k: style(v[0]) for k, v in VOICE.items()}
    if KIND == 'street':
        for id, place, mix, speed, semi, text in STREET:
            if only and id not in only: continue
            p = g.phonemize(text, speaker=1 if set(mix) & {'adam', 'david', 'ethan', 'michael', 'daniel', 'jonathan', 'ariel'} else 2)
            for a, b in FIX: p = p.replace(a, b)
            ipa[id] = p; json.dump(ipa, open(f'{out}/ipa.json', 'w'), ensure_ascii=False, indent=1); q = style(mix)
            for k in range(SEEDS): np.random.seed(100 + k); a, sr = tts.synthesize(p, lang='he', style=q, speed=speed, text_is_phonemes=True, total_step=12); sf.write(f'{out}/{id}.{k}.wav', a, sr)
            print(id, round(len(a) / sr, 2), p, flush=True)
        sys.exit()
    for id, ev, who, text, sub, when in L:
        if only and id not in only or WHO[who]['lang'] == 'ar': continue
        lang = WHO[who]['lang']; p = en.phonemize(text, 'en') if lang == 'en' else g.phonemize(text, speaker=WHO[who]['sp'])
        for a, b in FIX: p = p.replace(a, b)
        ipa[id] = p; json.dump(ipa, open(f'{out}/ipa.json', 'w'), ensure_ascii=False, indent=1)
        for k in range(SEEDS):
            np.random.seed(100 + k); a, sr = tts.synthesize(p, lang=lang, style=st[who], speed=VOICE[who][1] * (.95 if SCENE.get(id) in ('pm2', 'usa2') else 1), text_is_phonemes=True, total_step=12); sf.write(f'{out}/{id}.{k}.wav', a, sr)
        print(id, round(len(a) / sr, 2), p, flush=True)
