# NIST's Statistical Reference Datasets in the worksheet functions of Excel and of the new engine; exact fractions judge both.
#   nist.py make <example workbook> <list>;  nist.py judge <example workbook> <Excel's answers> <engine's answers>
# NumAcc1 to 4 and Wampler1 to 5 are defined by formulas; Michelson and Longley stand in the Example workbook.
import sys, re, zipfile, json, math
from fractions import Fraction as F
from decimal import Decimal, getcontext
getcontext().prec = 60
def workbook(path):
    z = zipfile.ZipFile(path); t = lambda n: z.read(n).decode('utf-8'); strings = [''.join(re.findall(r'<t[^>]*>([^<]*)</t>', s)) for s in re.findall(r'<si>(.*?)</si>', t('xl/sharedStrings.xml'), re.S)] if 'xl/sharedStrings.xml' in z.namelist() else []; out = {}
    for n in [n for n in z.namelist() if n.startswith('xl/worksheets/sheet')]:
        c = {}
        for ref, attr, body in re.findall(r'<c r="([A-Z]+\d+)"([^>]*?)(?:/>|>(.*?)</c>)', t(n), re.S):
            v = re.search(r'<v>([^<]*)</v>', body or ''); c[ref] = None if not v else strings[int(v[1])] if 't="s"' in attr else v[1]
        out[n] = c
    return out
def column(book, head):
    for c in book.values():
        for ref, v in c.items():
            if v and v.strip().lower() == head.lower():
                L = re.match('[A-Z]+', ref)[0]; r = int(ref[len(L):]) + 1; o = []
                while c.get(f'{L}{r}'): o.append(float(c[f'{L}{r}'])); r += 1
                return o
    return None
def data(path):
    b = workbook(path); alt = lambda m, a, c: [m] + [a if i % 2 == 0 else c for i in range(1000)]; x = list(range(21)); d = [759, -2048, 2048, -2048, 2523, -2048, 2048, -2048, 1838, -2048, 2048, -2048, 1838, -2048, 2048, -2048, 2523, -2048, 2048, -2048, 759]; w = [sum(v ** k for k in range(6)) for v in x]
    uni = {'NumAcc1': [10000001.0, 10000003.0, 10000002.0], 'NumAcc2': alt(1.2, 1.1, 1.3), 'NumAcc3': alt(1000000.2, 1000000.1, 1000000.3), 'NumAcc4': alt(10000000.2, 10000000.1, 10000000.3), 'Michelson': column(b, 'Michelson')}
    X = [[float(v ** k) for v in x] for k in range(1, 6)]
    reg = {'Wampler1': (list(map(float, w)), X), 'Wampler2': ([float(F(sum(F(v ** k, 10 ** k) for k in range(6)))) for v in x], X)} | {f'Wampler{n}': ([float(a + m * e) for a, e in zip(w, d)], X) for n, m in ((3, 1), (4, 100), (5, 10000))}
    return b, uni, reg
def letters(n): return chr(64 + n) if n <= 26 else chr(64 + (n - 1) // 26) + chr(65 + (n - 1) % 26)
def longley(b):
    for c in b.values():
        for ref, v in c.items():
            if v and v.replace(' ', '').startswith('60323'):
                L = re.match('[A-Z]+', ref)[0]; r = int(ref[len(L):]); num = lambda s: sum((ord(ch) - 64) * 26 ** i for i, ch in enumerate(reversed(s))); base = num(L); grab = lambda k: [float(c[f'{letters(base + k)}{r + i}']) for i in range(16) if c.get(f'{letters(base + k)}{r + i}')]
                for side in (1, -6):
                    try: cols = [grab(side + k) for k in range(6)]
                    except ValueError: continue
                    if all(len(q) == 16 for q in cols): return grab(0), cols
    return None
def published(v): return F(repr(v)) if isinstance(v, float) else F(v)          # the number as NIST gives it; F(v) is the number as a cell holds it
def solve(y, X, num=published):
    A = [[F(1)] * len(y)] + [[num(v) for v in c] for c in X]; y = [num(v) for v in y]; p = len(A); M = [[sum(a * b for a, b in zip(A[i], A[j])) for j in range(p)] + [sum(a * b for a, b in zip(A[i], y))] + [F(int(i == j)) for j in range(p)] for i in range(p)]
    for i in range(p):
        k = next(k for k in range(i, p) if M[k][i]); M[i], M[k] = M[k], M[i]; q = M[i][i]; M[i] = [v / q for v in M[i]]
        for k in range(p):
            if k != i and M[k][i]: q = M[k][i]; M[k] = [a - q * b for a, b in zip(M[k], M[i])]
    beta = [M[i][p] for i in range(p)]; sse = sum((v - sum(b * A[i][r] for i, b in enumerate(beta))) ** 2 for r, v in enumerate(y)); m = sum(y) / len(y); sst = sum((v - m) ** 2 for v in y); df = len(y) - p; s2 = sse / df
    root = lambda f: (Decimal(f.numerator) / Decimal(f.denominator)).sqrt()
    return beta, [root(s2 * M[i][p + 1 + i]) for i in range(p)], root(s2), 1 - sse / sst
def questions(path, num=published):          # with the exact answers for the data as published: NIST's certified values
    b, uni, reg = data(path); lo = longley(b); cells = []; ask = []; c = 1; dec = lambda f: Decimal(f.numerator) / Decimal(f.denominator)
    if lo: reg['Longley'] = lo
    for n, v in uni.items():
        L = letters(c); c += 1; cells += [f'{L}{i}\t{repr(x)}' for i, x in enumerate(v, 1)]; f = [num(x) for x in v]; m = sum(f) / len(f); ss = sum((x - m) ** 2 for x in f); R = f'{L}1:{L}{len(v)}'
        ask += [(n, 'mean', f'AVERAGE({R})', dec(m)), (n, 'standard deviation', f'_xlfn.STDEV.S({R})', dec(ss / (len(f) - 1)).sqrt()), (n, 'sum of squares', f'DEVSQ({R})', dec(ss))]
    for n, (y, X) in reg.items():
        L = letters(c); a, z = letters(c + 1), letters(c + len(X)); k = len(y); cells += [f'{letters(c + j)}{i}\t{repr(v)}' for j, q in enumerate([y] + X) for i, v in enumerate(q, 1)]; c += 1 + len(X); beta, se, s, r2 = solve(y, X, num); p = len(X); line = f'LINEST({L}1:{L}{k},{a}1:{z}{k})'; fit = line[:-1] + ',TRUE,TRUE)'          # the coefficients are asked without the statistics
        ask += [(n, f'b{i}', f'INDEX({line},1,{p + 1 - i})', dec(beta[i])) for i in range(p + 1)] + [(n, f'se{i}', f'INDEX({fit},2,{p + 1 - i})', se[i]) for i in range(p + 1)] + [(n, 'r squared', f'INDEX({fit},3,1)', dec(r2)), (n, 'residual sd', f'INDEX({fit},3,2)', s)]
    return cells, ask
if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); cells, ask = questions(sys.argv[2])
    if sys.argv[1] == 'make': open(sys.argv[3], 'w', newline='\n').write('\n'.join(['sheet\tS1'] + cells + [f'{2000 + i}\t{f}\t?' for i, (_, _, f, _) in enumerate(ask, 1)])); print(len(cells), 'numbers', len(ask), 'formulas; sets', *dict.fromkeys(a[0] for a in ask))
    else:
        ex = {p[1]: p[4] for p in (l.split('\t') for l in open(sys.argv[3], encoding='utf-8').read().split('\n')) if len(p) >= 5}; en = {p[0]: p[1] for p in (l.split('\t') for l in open(sys.argv[4], encoding='utf-8').read().split('\n')) if len(p) >= 3}; by = {}
        def figures(v, e):          # the number of figures that are right, at most 15; an exact 0 is judged by its size
            try: x = Decimal(float(v))
            except ValueError: return v
            if e == 0: return 'exact' if x == 0 else f'{float(x):.0e} for 0'
            return min(15.0, round(-math.log10(abs((x - e) / e)), 1)) if x != e else 15.0
        for i, ((n, w, f, e), (_, _, _, h)) in enumerate(zip(ask, questions(sys.argv[2], F)[1]), 1): by.setdefault(n, []).append((w, figures(h, e), figures(ex.get(str(2000 + i), '-'), e), figures(en.get(f, '-'), e)))
        print("figures that agree with NIST's certified values: the most that is possible with the data as cells hold them / Excel for Windows / new engine")
        for n, l in by.items(): print(f'{n:10}', '; '.join(f'{w} {h} / {a} / {b}' for w, h, a, b in l))
