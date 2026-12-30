"""Arabic with all vowel signs -> phonemes for the lips (align.py), and plain letters for the recogniser check."""
import re
C = {'ب': 'b', 'ت': 't', 'ث': 'θ', 'ج': 'dʒ', 'ح': 'h', 'خ': 'χ', 'د': 'd', 'ذ': 'ð', 'ر': 'ʁ', 'ز': 'z', 'س': 's', 'ش': 'ʃ', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'ð', 'ع': 'ʔ', 'غ': 'ʁ', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'j', 'ء': 'ʔ', 'أ': 'ʔ', 'إ': 'ʔ', 'ؤ': 'ʔ', 'ئ': 'ʔ'}
A, U, I, SH, SK, FN, DN, KN = '\u064e\u064f\u0650\u0651\u0652\u064b\u064c\u064d'; SUN = 'تثدذرزسشصضطظلن'; V = {A: 'a', U: 'u', I: 'i', FN: 'an', DN: 'un', KN: 'in'}
def word(w, last):
    """one word; `last`: before a pause the final short vowel and the n-ending are not spoken"""
    w = w.replace('هَذ', 'هَاذ'); o, i = [], 0
    if w[:2] in ('ال',) or re.match('[وبف][' + A + I + ']ال', w):                      # the article
        if w[0] != 'ا': o += [C[w[0]], V[w[1]]]; w = w[2:]
        rest = w[2:]; o += [] if o else ['a']
        if rest[0] in SUN: w = rest
        else: o += ['l']; w = rest[1:] if rest[0] == SK else rest
    while i < len(w):
        c = w[i]; m = ''; i += 1
        while i < len(w) and '\u064b' <= w[i] <= '\u0652': m += w[i]; i += 1
        if c in 'اٱى' :
            if m and m != SK and not o: o += ['ʔ', V[m[-1]]]
            elif o and o[-1] in ('a', 'an'): pass
            elif not o: o.append('a')
            continue
        if c == 'آ': o += ['ʔ', 'a']; continue
        if c == 'ة': c_ = 't' if not (last and i >= len(w)) else ''
        else: c_ = C[c]
        v = next((V[k] for k in m if k in V), '')
        if c in 'وي' and not v and SH not in m and o and o[-1] == {'و': 'u', 'ي': 'i'}[c]: continue
        if last and i >= len(w) and (v in ('a', 'u', 'i', 'un', 'in')) : v = '' 
        if c_: o.append(c_)
        if v: o += list(v)
    s = ''.join(o); vs = [k for k, x in enumerate(o) if x in 'aui']                      # stress on the last but one syllable
    if vs: k = vs[-2] if len(vs) > 1 else vs[0]; s = ''.join(('ˈ' if j == k else '') + x for j, x in enumerate(o))
    return s
def ipa(t):
    out = []
    for w in re.findall(r'[^\s]+', t):
        p = re.search(r'[.،؟:!,]+$', w); q = p[0] if p else ''; out.append(word(w[:len(w) - len(q)], bool(q)) + q.replace('،', ',').replace('؟', '?'))
    return ' '.join(out)
def plain(t):
    t = re.sub('[\u064b-\u0652\u0670ـ]', '', t); return re.sub('[أإآٱ]', 'ا', t).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
if __name__ == '__main__':
    from lines import L, WHO
    for l in L:
        if WHO[l[2]]['lang'] == 'ar': print(l[0], ipa(l[3]))
