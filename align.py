"""Many-to-many EM alignment of CMUdict spellings to phonemes.
Output: aligned.tsv  word \t freq \t g1:p1 g2:p2 ...  (phoneme parts joined by '.')"""
import re, math, sys, collections
from wordfreq import zipf_frequency

import os, cmudict
D = os.path.join(os.path.dirname(cmudict.__file__), 'data', 'cmudict.dict')
MINZ = float(sys.argv[1]) if len(sys.argv) > 1 else 2.3
# chunks that may spell two phonemes, and the only phoneme pairs each may spell (m and l: a schwa with no letter of
# its own, as in prism, chasm, rhythm, bumbling)
TWO = {
    'x': {'K.S', 'G.Z', 'K.SH', 'G.ZH'}, 'xe': {'K.S'}, 'xc': {'K.S'}, 'xh': {'G.Z', 'K.S'}, 'cc': {'K.S'},
    'qu': {'K.W'}, 'u': {'Y.UW', 'Y.UH', 'Y.AX', 'AX.W'}, 'ue': {'Y.UW', 'Y.UH'}, 'ew': {'Y.UW', 'Y.UH'}, 'eu': {'Y.UW', 'Y.UH'},
    'o': {'W.AH', 'W.AX', 'W.AA'}, 'le': {'AX.L'}, 'm': {'AX.M'}, 'l': {'AX.L'},
}
# rare one-letter pairs that are real spellings all the same
RARE_OK = {('f', 'V')}  # of
VOWEL_LETTERS = set('aeiouy')
VOWEL_PHONES = {'AA', 'AE', 'AH', 'AX', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW'}
MAXG = 4          # max letters per grapheme chunk
ITERS = 8
REFIT = 3         # EM iterations after each round of dropping badly aligned words
MINPAIR = 6       # a one-letter pair used by fewer aligned words than this may mark a shifted alignment
KEEP = 0.05       # expected count a pair needs to survive an EM iteration
# letter names, to recognise abbreviations read letter by letter (ceo, ok): they say nothing about spelling
LETTER = {'a': 'EY', 'b': 'B IY', 'c': 'S IY', 'd': 'D IY', 'e': 'IY', 'f': 'EH F', 'g': 'JH IY', 'h': 'EY CH',
          'i': 'AY', 'j': 'JH EY', 'k': 'K EY', 'l': 'EH L', 'm': 'EH M', 'n': 'EH N', 'o': 'OW', 'p': 'P IY',
          'q': 'K Y UW', 'r': 'AA R', 's': 'EH S', 't': 'T IY', 'u': 'Y UW', 'v': 'V IY',
          'w': 'D AH B AX L Y UW', 'x': 'EH K S', 'y': 'W AY', 'z': 'Z IY'}

def norm_phones(ps):
    out = []
    for p in ps:
        if p == 'AH0': out.append('AX')          # keep schwa distinct
        else: out.append(re.sub(r'\d', '', p))
    return out

entries = []
seen = set()
spelled_out = 0
for line in open(D, encoding='utf-8'):
    line = line.split('#')[0].strip()
    if not line: continue
    w, *ps = line.split()
    base = re.sub(r'\(\d+\)$', '', w)
    if not re.fullmatch(r'[a-z]+', base): continue
    zf = zipf_frequency(base, 'en')
    if zf < MINZ: continue
    ps = norm_phones(ps)
    # single letters stay: 'a' and 'i' are words
    if len(base) > 1 and ' '.join(ps) == ' '.join(LETTER[ch] for ch in base):
        spelled_out += 1
        continue
    key = (base, tuple(ps))
    if key in seen: continue
    seen.add(key)
    entries.append((base, ps, zf))

# A pronunciation that is another pronunciation of the same word with one consonant left out (percentage without
# its /t/, twenty as "twenny") records a sound change, not a spelling: its letters would have to swallow the
# missing sound (nt:N). Skip it.
def drops_consonant(short, long):
    if len(long) != len(short) + 1: return False
    return any(long[i] not in VOWEL_PHONES and long[:i] + long[i+1:] == short for i in range(len(long)))

prons_of = collections.defaultdict(list)
for base, ps, _ in entries:
    prons_of[base].append(ps)
before = len(entries)
entries = [e for e in entries if not any(drops_consonant(e[1], other) for other in prons_of[e[0]])]
dropped_variants = before - len(entries)
print('entries', len(entries), 'skipped as spelled-out letters', spelled_out,
      'skipped as dropped-consonant variants', dropped_variants, file=sys.stderr)

prob = {}

def pair_options(w, ps, i, j):
    """yield (gl, pl, key) for chunks starting at letter i, phone j.
    Any chunk of 1..MAXG letters can spell one phoneme; a TWO chunk can also spell one of its phoneme pairs."""
    for gl in range(1, MAXG + 1):
        if i + gl > len(w): break
        g = w[i:i+gl]
        if j < len(ps):
            yield gl, 1, (g, ps[j])
        if j + 1 < len(ps) and g in TWO and ps[j] + '.' + ps[j+1] in TWO[g]:
            yield gl, 2, (g, ps[j] + '.' + ps[j+1])

def init_prior(gl, pl):
    # favour short chunks initially
    return math.exp(-1.5 * (gl - 1)) * (0.2 if pl == 2 else 1.0)

def em_iter(entries, first):
    counts = collections.defaultdict(float)
    total_ll = 0.0
    for w, ps, _ in entries:
        L, P = len(w), len(ps)
        # forward
        fw = [[0.0]*(P+1) for _ in range(L+1)]
        fw[0][0] = 1.0
        for i in range(L):
            for j in range(P):
                a = fw[i][j]
                if a == 0: continue
                for gl, pl, k in pair_options(w, ps, i, j):
                    pr = init_prior(gl, pl) if first else prob.get(k, 0.0)
                    if not pr: continue
                    fw[i+gl][j+pl] += a * pr
        Z = fw[L][P]
        if Z <= 0: continue
        total_ll += math.log(Z)
        bw = [[0.0]*(P+1) for _ in range(L+1)]
        bw[L][P] = 1.0
        for i in range(L-1, -1, -1):
            for j in range(P-1, -1, -1):
                s = 0.0
                for gl, pl, k in pair_options(w, ps, i, j):
                    pr = init_prior(gl, pl) if first else prob.get(k, 0.0)
                    if not pr: continue
                    s += pr * bw[i+gl][j+pl]
                bw[i][j] = s
        for i in range(L):
            for j in range(P):
                a = fw[i][j]
                if a == 0: continue
                for gl, pl, k in pair_options(w, ps, i, j):
                    pr = init_prior(gl, pl) if first else prob.get(k, 0.0)
                    if not pr: continue
                    c = a * pr * bw[i+gl][j+pl] / Z
                    if c > 1e-6: counts[k] += c
    tot = sum(counts.values())
    # pruned pairs are gone for good: later EM iterations and Viterbi both give them zero
    newp = {k: v / tot for k, v in counts.items() if v > KEEP}
    return newp, total_ll

for it in range(ITERS):
    prob, ll = em_iter(entries, it == 0)
    print('iter', it, 'll', round(ll), 'pairs', len(prob), file=sys.stderr)

def viterbi(w, ps):
    L, P = len(w), len(ps)
    best = [[(-1e18, None)]*(P+1) for _ in range(L+1)]
    best[0][0] = (0.0, None)
    for i in range(L):
        for j in range(P):
            s = best[i][j][0]
            if s <= -1e17: continue
            for gl, pl, k in pair_options(w, ps, i, j):
                pr = prob.get(k)
                if not pr: continue
                ns = s + math.log(pr)
                if ns > best[i+gl][j+pl][0]:
                    best[i+gl][j+pl] = (ns, (i, j, k))
    if best[L][P][1] is None: return None
    out = []; i, j = L, P
    while (i, j) != (0, 0):
        pi, pj, k = best[i][j][1]
        out.append(k); i, j = pi, pj
    return out[::-1]

def suspect(k, n):
    """A rare one-letter pair other than vowel letter -> vowel sound (a:N, n:T, c:AX) is the mark of a word whose
    letters slid off their sounds. Rare multi-letter chunks are kept: that is where silent letters live (would)."""
    g, p = k
    if n >= MINPAIR or len(g) > 1 or '.' in p or k in RARE_OK: return False  # two-phoneme pairs are whitelisted
    return not (g in VOWEL_LETTERS and p in VOWEL_PHONES)

# A word whose sounds don't line up with its letters (a sound with no letter, a foreign spelling) gets forced
# into a shifted alignment. Drop those words and refit, until stable.
for rnd in range(3):
    aligned = [(e, viterbi(e[0], e[1])) for e in entries]
    use = collections.Counter(k for _, a in aligned if a for k in a)
    keep = [e for e, a in aligned if a and not any(suspect(k, use[k]) for k in a)]
    dropped = len(entries) - len(keep)
    print('round', rnd, 'dropped', dropped, 'words with suspect pairs or no alignment', file=sys.stderr)
    if not dropped: break
    entries = keep
    for it in range(REFIT):
        prob, ll = em_iter(entries, False)
        print('  refit', it, 'll', round(ll), 'pairs', len(prob), file=sys.stderr)

fail = 0
with open('aligned.tsv', 'w') as f:
    for w, ps, zf in entries:
        a = viterbi(w, ps)
        if not a: fail += 1; continue
        f.write(f"{w}\t{zf:.2f}\t{' '.join(g+':'+p for g,p in a)}\n")
print('aligned', len(entries) - fail, 'failed', fail, file=sys.stderr)
