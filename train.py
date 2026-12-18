"""Train an interpolated absolute-discount joint trigram over grapheme:phoneme tokens.
Exports public/model.json (compact) and public/dict.tsv (word, zipf, pronunciations)."""
import json, math, re, collections
from wordfreq import zipf_frequency

DISC = 0.75
rows = []
for line in open('aligned.tsv'):
    w, zf, al = line.rstrip('\n').split('\t')
    toks = al.split(' ')
    rows.append((w, float(zf), toks))

# token inventory
cnt = collections.Counter(t for _, _, ts in rows for t in ts)
toks = sorted(cnt, key=lambda t: -cnt[t])
BOS, EOS = 0, 1
idx = {t: i + 2 for i, t in enumerate(toks)}
names = ['<s>', '</s>'] + toks

seqs = [[BOS, BOS] + [idx[t] for t in ts] + [EOS] for _, _, ts in rows]

uni = collections.Counter(); bi = collections.Counter(); tri = collections.Counter()
for s in seqs:
    for i in range(2, len(s)):
        uni[s[i]] += 1
        bi[(s[i-1], s[i])] += 1
        tri[(s[i-2], s[i-1], s[i])] += 1

V = len(names)
N = sum(uni.values())
# unigram with add-0.5
p1 = {t: (uni.get(t, 0) + 0.5) / (N + 0.5 * (V - 1)) for t in range(1, V)}

def interp(counts, lower, hist_len):
    by_h = collections.defaultdict(dict)
    for k, c in counts.items():
        by_h[k[:hist_len]][k[-1]] = c
    probs, gam = {}, {}
    for h, d in by_h.items():
        tot = sum(d.values()); types = len(d)
        g = DISC * types / tot
        gam[h] = g
        for t, c in d.items():
            probs[h + (t,)] = max(c - DISC, 0) / tot + g * lower(h[1:] + (t,) if hist_len > 1 else (t,))
    return probs, gam

def P1(k): return p1[k[-1]]
p2, g2 = interp(bi, P1, 1)
def P2(k):
    if k in p2: return p2[k]
    return g2.get(k[:1], 1.0) * p1[k[-1]]
# prune trigrams seen once before computing
tri_pruned = {k: c for k, c in tri.items() if c >= 2 or k[0] == BOS}
p3, g3 = interp(tri_pruned, P2, 2)

# positional stats per token: initial / medial / final / whole
pos = collections.defaultdict(lambda: [0, 0, 0, 0])
ex = collections.defaultdict(lambda: [[], [], [], []])
for (w, zf, ts) in sorted(rows, key=lambda r: -r[1]):
    n = len(ts)
    for i, t in enumerate(ts):
        k = 3 if n == 1 else (0 if i == 0 else (2 if i == n - 1 else 1))
        pos[t][k] += 1
        if len(ex[t][k]) < 4 and w not in ex[t][k]:
            ex[t][k].append(w)

def r(x): return float(f'{x:.4g}')
model = {
    'tokens': names,
    'p1': [0] + [r(math.log(p1[t])) for t in range(1, V)],
    'p2': [[a, b, r(math.log(p))] for (a, b), p in p2.items()],
    'g2': [[a, r(math.log(g))] for (a,), g in g2.items()],
    'p3': [[a, b, c, r(math.log(p))] for (a, b, c), p in p3.items()],
    'g3': [[a, b, r(math.log(g))] for (a, b), g in g3.items()],
    'pos': [pos[t] if t in pos else [0, 0, 0, 0] for t in names],
    'ex': [ex[t] if t in ex else [[], [], [], []] for t in names],
    'nwords': len(rows),
}
json.dump(model, open('public/model.json', 'w'), separators=(',', ':'))
print('tokens', V, 'bigrams', len(p2), 'trigrams', len(p3))

# dictionary for word lookup + real-word matching
import os, cmudict
D = os.path.join(os.path.dirname(cmudict.__file__), 'data', 'cmudict.dict')
dic = {}
for line in open(D, encoding='utf-8'):
    line = line.split('#')[0].strip()
    if not line: continue
    w, *ps = line.split()
    base = re.sub(r'\(\d+\)$', '', w)
    if not re.fullmatch(r"[a-z]+(?:'[a-z]+)?|[a-z]+'", base): continue
    ps = ['AX' if p == 'AH0' else re.sub(r'\d', '', p) for p in ps]
    dic.setdefault(base, []).append(' '.join(ps))
lines = []
for w, prons in dic.items():
    z = zipf_frequency(w, 'en')
    lines.append(f"{w}\t{round(z,1)}\t{'|'.join(dict.fromkeys(prons))}")
open('public/dict.tsv', 'w').write('\n'.join(lines))
print('dict words', len(lines))
