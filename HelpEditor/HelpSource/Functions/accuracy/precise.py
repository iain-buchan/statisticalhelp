# How accurate are the probability functions of Excel and of the new engine? A 60-figure calculation of our own judges both (no library of statistics).
#   precise.py make <list>                                     the formulas, in the form that ExcelAsk reads
#   precise.py judge <Excel's answers> <engine's answers> [out]  one line for each function: errors where there is an answer, worst relative error, and where
import sys, re, math
from decimal import Decimal as D, getcontext, localcontext
getcontext().prec = 60; ONE, HALF, TINY = D(1), D('0.5'), D(10) ** -400
PI = D('3.14159265358979323846264338327950288419716939937510582097494459230781640628620899')
from fractions import Fraction
def bern(n):
    B = [Fraction(0)] * (n + 1); A = [Fraction(0)] * (n + 1)
    for m in range(n + 1):
        A[m] = Fraction(1, m + 1)
        for j in range(m, 0, -1): A[j - 1] = j * (A[j - 1] - A[j])
        B[m] = A[0]
    return B
B = bern(44); STIR = [D(B[2 * k].numerator) / D(B[2 * k].denominator) / (2 * k * (2 * k - 1)) for k in range(1, 22)]; L2PI = (2 * PI).ln() / 2
def lg(z):
    z = D(z); shift = ONE
    while z < 60: shift *= z; z += 1
    s = (z - HALF) * z.ln() - z + L2PI; w = ONE / z; w2 = w * w
    for c in STIR: s += c * w; w *= w2
    return s - shift.ln()
def pq(a, x):                       # lower and upper incomplete gamma, each with all its figures
    a, x = D(a), D(x)
    if x <= 0: return D(0), ONE
    front = (a * x.ln() - x - lg(a)).exp()
    if x < a + 1:
        t = s = ONE / a; n = a
        while True:
            n += 1; t *= x / n; s += t
            if t < s * D(10) ** -58: break
        return s * front, ONE - s * front
    b = x + 1 - a; c = ONE / TINY; d = ONE / b; h = d; i = 0
    while True:
        i += 1; an = -i * (i - a); b += 2; d = an * d + b; d = ONE / (d if d else TINY); c = b + an / c; c = c if c else TINY; e = d * c; h *= e
        if abs(e - 1) < D(10) ** -57: break
    return ONE - front * h, front * h
def beta(a, b, x, y):               # regularized incomplete beta at x and its complement, y = 1 - x
    a, b, x, y = D(a), D(b), D(x), D(y)
    if x <= 0: return D(0), ONE
    if y <= 0: return ONE, D(0)
    if x > (a + 1) / (a + b + 2): r = beta(b, a, y, x) if y <= (b + 1) / (a + b + 2) or True and x > (a + 1) / (a + b + 2) and y < x or y <= (b + 1) / (a + b + 2) else None; return (r[1], r[0]) if r else None
    front = (lg(a + b) - lg(a) - lg(b) + a * x.ln() + b * y.ln()).exp(); c = ONE; d = ONE - (a + b) * x / (a + 1); d = ONE / (d if d else TINY); h = d; m = 0
    while True:
        m += 1; m2 = 2 * m
        aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2)); d = ONE + aa * d; d = ONE / (d if d else TINY); c = ONE + aa / c; c = c if c else TINY; h *= d * c
        aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1)); d = ONE + aa * d; d = ONE / (d if d else TINY); c = ONE + aa / c; c = c if c else TINY; e = d * c; h *= e
        if abs(e - 1) < D(10) ** -57: break
    v = front * h / a; return v, ONE - v
def lnbeta(a, b): return lg(a) + lg(b) - lg(D(a) + D(b))
# each distribution: (lower, upper, density) at x
def norm(z): z = D(z); p, q = pq(HALF, z * z / 2); f = (-z * z / 2).exp() / (2 * PI).sqrt(); return ((q / 2, HALF + p / 2) if z < 0 else (HALF + p / 2, q / 2)) + (f,)
def stud(t, v): t, v = D(t), D(v); s = v + t * t; i, j = beta(v / 2, HALF, v / s, t * t / s); f = (-lnbeta(v / 2, HALF) - v.ln() / 2 - (v + 1) / 2 * (s / v).ln()).exp(); return ((i / 2, ONE - i / 2) if t < 0 else (ONE - i / 2, i / 2)) + (f,)
def gam(x, a, b=1): x, a, b = D(x), D(a), D(b); u = x / b; p, q = pq(a, u); return p, q, ((a - 1) * u.ln() - u - lg(a)).exp() / b if u > 0 else D(0)
def chi(x, v): return gam(x, D(v) / 2, 2)
def fis(x, m, n): x, m, n = D(x), D(m), D(n); s = m * x + n; p, q = beta(m / 2, n / 2, m * x / s, n / s); return p, q, (m / 2 * (m / n).ln() + (m / 2 - 1) * x.ln() - (m + n) / 2 * (s / n).ln() - lnbeta(m / 2, n / 2)).exp()
def bet(x, a, b): x, a, b = D(x), D(a), D(b); p, q = beta(a, b, x, 1 - x); return p, q, ((a - 1) * x.ln() + (b - 1) * (1 - x).ln() - lnbeta(a, b)).exp()
def binp(k, n, p): p = D(p); return D(math.comb(int(n), int(k))) * p ** int(k) * (1 - p) ** int(n - k)
def bin_(k, n, p): p = D(p); k, n = int(k), int(n); lo, up = (ONE, D(0)) if k >= n else beta(n - k, k + 1, 1 - p, p); return lo, up, binp(k, n, p) if n <= 2000 else (lg(n + 1) - lg(k + 1) - lg(n - k + 1) + k * p.ln() + (n - k) * (1 - p).ln()).exp()
def poi(k, m): m = D(m); k = int(k); p, q = pq(k + 1, m); return q, p, (k * m.ln() - m - lg(k + 1)).exp()
def nbi(f, s, p): p = D(p); f, s = int(f), int(s); lo, up = beta(s, f + 1, p, 1 - p); return lo, up, (lg(f + s) - lg(f + 1) - lg(s) + s * p.ln() + f * (1 - p).ln()).exp()
def hyp(k, n, K, N): c = lambda i: D(math.comb(int(K), i)) * D(math.comb(int(N - K), int(n) - i)) / D(math.comb(int(N), int(n))); return sum((c(i) for i in range(max(0, int(n + K - N)), int(k) + 1)), D(0)), None, c(int(k))
def erf(x): x = D(x); p, q = pq(HALF, x * x); return (p, q) if x >= 0 else (-p, 1 + p)
def tail(kind, r): return r[{'lower': 0, 'upper': 1, 'density': 2}[kind]]
DIRECT = {
 'NORM.S.DIST': lambda a: tail('lower' if a[1] else 'density', norm(a[0])), 'NORMSDIST': lambda a: norm(a[0])[0], 'NORM.DIST': lambda a: tail('lower', norm((D(a[0]) - D(a[1])) / D(a[2]))) if a[3] else norm((D(a[0]) - D(a[1])) / D(a[2]))[2] / D(a[2]),
 'GAUSS': lambda a: erf(D(a[0]) / D(2).sqrt())[0] / 2, 'PHI': lambda a: norm(a[0])[2], 'ERF': lambda a: erf(a[0])[0] if len(a) == 1 else (erf(a[0])[1] - erf(a[1])[1] if a[0] > 0 else erf(a[1])[0] - erf(a[0])[0]), 'ERF.PRECISE': lambda a: erf(a[0])[0], 'ERFC': lambda a: erf(a[0])[1], 'ERFC.PRECISE': lambda a: erf(a[0])[1],
 'LOGNORM.DIST': lambda a: norm((D(a[0]).ln() - D(a[1])) / D(a[2]))[0] if a[3] else norm((D(a[0]).ln() - D(a[1])) / D(a[2]))[2] / D(a[2]) / D(a[0]),
 'T.DIST': lambda a: tail('lower' if a[2] else 'density', stud(a[0], a[1])), 'T.DIST.RT': lambda a: stud(a[0], a[1])[1], 'T.DIST.2T': lambda a: 2 * stud(a[0], a[1])[1], 'TDIST': lambda a: D(a[2]) * stud(a[0], a[1])[1],
 'CHISQ.DIST': lambda a: tail('lower' if a[2] else 'density', chi(a[0], a[1])), 'CHISQ.DIST.RT': lambda a: chi(a[0], a[1])[1], 'CHIDIST': lambda a: chi(a[0], a[1])[1],
 'F.DIST': lambda a: tail('lower' if a[3] else 'density', fis(*a[:3])), 'F.DIST.RT': lambda a: fis(*a)[1], 'FDIST': lambda a: fis(*a)[1],
 'GAMMA.DIST': lambda a: tail('lower' if a[3] else 'density', gam(*a[:3])), 'BETA.DIST': lambda a: tail('lower' if a[3] else 'density', bet(*a[:3])), 'GAMMA': lambda a: lg(a[0]).exp(), 'GAMMALN': lambda a: lg(a[0]), 'GAMMALN.PRECISE': lambda a: lg(a[0]),
 'BINOM.DIST': lambda a: tail('lower' if a[3] else 'density', bin_(a[0], a[1], a[2])), 'POISSON.DIST': lambda a: tail('lower' if a[2] else 'density', poi(a[0], a[1])), 'NEGBINOM.DIST': lambda a: tail('lower' if a[3] else 'density', nbi(*a[:3])), 'HYPGEOM.DIST': lambda a: tail('lower' if a[4] else 'density', hyp(*a[:4])),
 'EXPON.DIST': lambda a: (1 - (-D(a[0]) * D(a[1])).exp()) if a[2] else D(a[1]) * (-D(a[0]) * D(a[1])).exp(), 'WEIBULL.DIST': lambda a: wei(*a), 'FISHER': lambda a: ((1 + D(a[0])) / (1 - D(a[0]))).ln() / 2, 'FISHERINV': lambda a: ((2 * D(a[0])).exp() - 1) / ((2 * D(a[0])).exp() + 1)}
def wei(x, a, b, c): u = (D(a) * (D(x) / D(b)).ln()).exp(); return 1 - (-u).exp() if c else D(a) / D(x) * u * (-u).exp()
# inverses: the error of an answer x is (its probability - the wanted one) / (x times the density); (distribution at x, wanted tail, wanted probability, scale of x)
INVERSE = {
 'NORM.S.INV': lambda x, a: (norm(x), 'lower', D(a[0]), D(x)), 'NORMSINV': lambda x, a: (norm(x), 'lower', D(a[0]), D(x)), 'NORM.INV': lambda x, a: (norm((D(x) - D(a[1])) / D(a[2])), 'lower', D(a[0]), D(x) / D(a[2])), 'LOGNORM.INV': lambda x, a: (norm((D(x).ln() - D(a[1])) / D(a[2])), 'lower', D(a[0]), ONE / D(a[2])),
 'CONFIDENCE.NORM': lambda x, a: (norm(D(x) * D(a[2]).sqrt() / D(a[1])), 'upper', D(a[0]) / 2, D(x) * D(a[2]).sqrt() / D(a[1])), 'CONFIDENCE.T': lambda x, a: (stud(D(x) * D(a[2]).sqrt() / D(a[1]), a[2] - 1), 'upper', D(a[0]) / 2, D(x) * D(a[2]).sqrt() / D(a[1])),
 'T.INV': lambda x, a: (stud(x, a[1]), 'lower', D(a[0]), D(x)), 'T.INV.2T': lambda x, a: (stud(x, a[1]), 'upper', D(a[0]) / 2, D(x)), 'TINV': lambda x, a: (stud(x, a[1]), 'upper', D(a[0]) / 2, D(x)),
 'CHISQ.INV': lambda x, a: (chi(x, a[1]), 'lower', D(a[0]), D(x)), 'CHISQ.INV.RT': lambda x, a: (chi(x, a[1]), 'upper', D(a[0]), D(x)), 'F.INV': lambda x, a: (fis(x, a[1], a[2]), 'lower', D(a[0]), D(x)), 'F.INV.RT': lambda x, a: (fis(x, a[1], a[2]), 'upper', D(a[0]), D(x)),
 'GAMMA.INV': lambda x, a: (gam(x, a[1], a[2]), 'lower', D(a[0]), D(x)), 'BETA.INV': lambda x, a: (bet(x, a[1], a[2]), 'lower', D(a[0]), D(x))}
def judge(job):
    f, excel, engine = job; m = re.fullmatch(r'([A-Z.0-9]+)\((.*)\)', f); n = m[1]; a = [v == 'TRUE' if v in ('TRUE', 'FALSE') else float(v) for v in m[2].split(',')]; out = []; exact = None
    try:
        if n in DIRECT:
            exact = DIRECT[n](a)
            if abs(exact) < D('2.3E-308') or abs(exact) > D('1.7E308'): return f, n, None, None, None
    except Exception as e: return f, n, f'!{type(e).__name__} {e}', None, None
    if n in DIRECT:
        for v in (excel, engine):
            try: x = float(v)
            except ValueError: out.append(v); continue
            out.append(abs(float((D(x) - exact) / exact)) if exact else abs(x))
        return f, n, exact, out[0], out[1]
    def off(x):                     # how far the probability at x is from the wanted one, on the smaller tail, as a share of x
        r, side, p, scale = INVERSE[n](x, a); lo, up = r[0], r[1]; w, u = (p, 1 - p) if side == 'lower' else (1 - p, p)
        return ((lo - w) if lo < up else (u - up)) / (scale * r[2])
    def solve():                    # the exact answer: from the nearer of the two by Newton's method, or by halving on a scale of logarithms
        for v in (engine, excel):
            try: x = D(float(v))
            except ValueError: continue
            if x == 0: continue
            try:
                for _ in range(6):
                    e = off(x)
                    if abs(e) > D('0.01'): break
                    x *= 1 - e
                    if abs(e) < D(10) ** -25: return x
            except Exception: pass
        lo, hi = D('1E-330'), D('1E700')
        if n == 'BETA.INV': hi = 1 - D(10) ** -50
        sign = 1
        r, side, p, scale = INVERSE[n](D(1) if n != 'BETA.INV' else HALF, a); w, u = (p, 1 - p) if side == 'lower' else (1 - p, p)
        for _ in range(400):
            m = (lo * hi).sqrt(); r = INVERSE[n](m, a)[0]; below = r[0] < w if w < HALF else r[1] > u
            if below: lo = m
            else: hi = m
            if hi / lo - 1 < D(10) ** -22: break
        return lo
    middle = n in ('NORM.S.INV', 'NORMSINV', 'T.INV') and a[0] == 0.5 or n in ('T.INV.2T', 'TINV') and a[0] == 1
    try:
        exact = D(0) if middle else solve()
        if n not in ('NORM.INV',) and exact and (abs(exact) < D('2.3E-308') or abs(exact) > D('1.7E308')): return f, n, None, None, None
    except Exception as e: return f, n, f'!{type(e).__name__} {e}', None, None
    for v in (excel, engine):
        try: x = float(v)
        except ValueError: out.append(v); continue
        out.append(abs(float((D(x) - exact) / exact)) if exact else abs(x))
    return f, n, exact, out[0], out[1]
def grid():
    P = ['1E-300', '1E-100', '1E-50', '1E-20', '1E-16', '1E-15', '1E-12', '1E-10', '1E-8', '1E-6', '0.0001', '0.001', '0.01', '0.025', '0.05', '0.1', '0.25', '0.4', '0.75', '0.9', '0.95', '0.975', '0.99', '0.999', '0.9999', '0.999999', '0.999999999']; V = ['1', '2', '3', '5', '10', '30', '100', '1000', '10000', '1000000']
    Z = ['1E-10', '0.001', '0.1', '0.5', '1', '1.96', '3', '5', '6', '8', '10', '15', '20', '30', '37']; ZZ = Z + ['-' + z for z in Z]; TF = ['TRUE', 'FALSE']; o = []; num = lambda v: repr(v).replace('e', 'E').replace('E+', 'E') if v != int(v) or v > 1e15 else str(int(v))
    add = lambda n, *k: o.append(f'{n}({",".join(k)})')
    for z in ZZ: add('NORM.S.DIST', z, 'TRUE'); add('NORM.S.DIST', z, 'FALSE'); add('NORMSDIST', z); add('GAUSS', z); add('PHI', z); add('ERF', z); add('ERF.PRECISE', z); add('ERFC', z); add('ERFC.PRECISE', z); add('NORM.DIST', num(100 + 15 * float(z)), '100', '15', 'TRUE')
    for x, y in (('1', '2'), ('3', '4'), ('5', '6'), ('6', '7'), ('8', '9'), ('10', '11'), ('0.1', '0.1000001'), ('-1', '1'), ('20', '21')): add('ERF', x, y)
    for p in P:
        add('NORM.S.INV', p); add('NORMSINV', p); add('NORM.INV', p, '100', '15'); add('LOGNORM.INV', p, '1', '0.5')
        for n in ('5', '30', '1000'): add('CONFIDENCE.NORM', p, '15', n); add('CONFIDENCE.T', p, '15', n)
        for v in V: add('T.INV', p, v); add('T.INV.2T', p, v); add('TINV', p, v); add('CHISQ.INV', p, v); add('CHISQ.INV.RT', p, v)
        for v in ('1', '2', '5', '30', '1000', '1000000'):
            for w in ('1', '4', '30', '1000', '1000000'): add('F.INV', p, v, w); add('F.INV.RT', p, v, w)
        for s in ('0.1', '0.5', '1', '2.5', '10', '100', '10000'): add('GAMMA.INV', p, s, '1'); [add('BETA.INV', p, s, t) for t in ('0.1', '0.5', '1', '3', '30', '10000')]
    for v in V:
        for t in ('0.001', '0.1', '1', '2', '4', '10', '50', '1000', '100000'): add('T.DIST', t, v, 'TRUE'); add('T.DIST', '-' + t, v, 'TRUE'); add('T.DIST', t, v, 'FALSE'); add('T.DIST.RT', t, v); add('T.DIST.2T', t, v); add('TDIST', t, v, '2')
        for r in (0.001, 0.1, 0.5, 0.9, 1, 1.1, 1.5, 2, 5, 20): x = num(float(v) * r); add('CHISQ.DIST', x, v, 'TRUE'); add('CHISQ.DIST', x, v, 'FALSE'); add('CHISQ.DIST.RT', x, v); add('CHIDIST', x, v)
    for x in ('0.0001', '0.1', '0.5', '1', '2', '4', '10', '100', '10000'):
        for v in ('1', '2', '5', '30', '1000', '1000000'):
            for w in ('1', '4', '30', '1000', '1000000'): add('F.DIST', x, v, w, 'TRUE'); add('F.DIST', x, v, w, 'FALSE'); add('F.DIST.RT', x, v, w)
    for s in ('0.01', '0.5', '1', '2.5', '10', '100', '10000'):
        for r in (0.0001, 0.1, 0.5, 1, 1.5, 3, 20): x = num(float(s) * r); add('GAMMA.DIST', x, s, '1', 'TRUE'); add('GAMMA.DIST', x, s, '1', 'FALSE'); add('WEIBULL.DIST', num(r), s, '1', 'TRUE') if float(s) <= 100 else 0
        for t in ('0.1', '0.5', '1', '3', '30', '10000'):
            for x in ('1E-10', '0.001', '0.1', '0.3', '0.5', '0.9', '0.999'): add('BETA.DIST', x, s, t, 'TRUE'); add('BETA.DIST', x, s, t, 'FALSE')
    for x in ('1E-300', '1E-10', '0.001', '0.5', '0.999999', '1.000001', '1.5', '1.999999', '2.000001', '3.7', '10', '50.5', '100', '170.5', '1000', '1000000', '1E15'): add('GAMMALN', x); add('GAMMALN.PRECISE', x); add('GAMMA', x) if float(x) < 171 else 0
    for x in ('1E-300', '1E-20', '1E-15', '1E-10', '1E-5', '0.01', '0.3', '0.9', '0.999999'): add('FISHER', x); add('FISHERINV', x); add('EXPON.DIST', x, '1', 'TRUE'); add('EXPON.DIST', x, '2.5', 'TRUE'); add('WEIBULL.DIST', x, '1', '2', 'TRUE'); add('LOGNORM.DIST', x, '1', '0.5', 'TRUE'); add('LOGNORM.DIST', x, '1', '0.5', 'FALSE')
    for n in (10, 100, 1000, 100000):
        for p in ('0.000001', '0.01', '0.3', '0.5', '0.9'):
            for k in sorted({0, 1, int(n * float(p) / 2), int(n * float(p)), min(n, int(n * float(p) * 1.5) + 1), min(n, int(n * float(p) * 2) + 5), n - 1}): add('BINOM.DIST', str(k), str(n), p, 'TRUE'); add('BINOM.DIST', str(k), str(n), p, 'FALSE')
    for m in ('0.001', '0.5', '3', '30', '1000', '100000'):
        for k in sorted({0, 1, int(float(m) / 2), int(float(m)), int(float(m) * 1.5) + 2, int(float(m) * 2) + 5}): add('POISSON.DIST', str(k), m, 'TRUE'); add('POISSON.DIST', str(k), m, 'FALSE')
    for f in (0, 5, 50, 1000):
        for s in (1, 5, 50):
            for p in ('0.001', '0.2', '0.5', '0.95'): add('NEGBINOM.DIST', str(f), str(s), p, 'TRUE'); add('NEGBINOM.DIST', str(f), str(s), p, 'FALSE')
    for k, n, K, N in ((0, 10, 20, 100), (3, 10, 20, 100), (9, 10, 20, 100), (50, 100, 500, 1000), (90, 100, 500, 1000), (5, 50, 1000, 100000), (300, 1000, 5000, 20000)): [add('HYPGEOM.DIST', str(k), str(n), str(K), str(N), c) for c in TF]
    return list(dict.fromkeys(o))
NEW = ('ERF.PRECISE', 'ERFC.PRECISE', 'GAUSS', 'PHI', 'GAMMA', 'GAMMALN.PRECISE', 'NORM.S.DIST', 'NORM.DIST', 'NORM.S.INV', 'NORM.INV', 'LOGNORM.DIST', 'LOGNORM.INV', 'CONFIDENCE.NORM', 'CONFIDENCE.T', 'T.DIST', 'T.DIST.RT', 'T.DIST.2T', 'T.INV', 'T.INV.2T', 'CHISQ.DIST', 'CHISQ.DIST.RT', 'CHISQ.INV', 'CHISQ.INV.RT', 'F.DIST', 'F.DIST.RT', 'F.INV', 'F.INV.RT', 'GAMMA.DIST', 'GAMMA.INV', 'BETA.DIST', 'BETA.INV', 'BINOM.DIST', 'POISSON.DIST', 'NEGBINOM.DIST', 'HYPGEOM.DIST', 'EXPON.DIST', 'WEIBULL.DIST')
if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if sys.argv[1] == 'make':
        g = grid(); open(sys.argv[2], 'w', newline='\n').write('\n'.join(['sheet\tS1', 'A1\t1'] + [f'{1000 + i}\t{"_xlfn." if f.split("(")[0] in NEW else ""}{f}\t?' for i, f in enumerate(g, 1)])); print(len(g), 'formulas')
    else:
        from multiprocessing import Pool
        ex = {p[3].lstrip('='): p[4] for p in (l.split('\t') for l in open(sys.argv[2], encoding='utf-8').read().split('\n')) if len(p) >= 5}; en = {p[0].replace('_xlfn.', ''): p[1] for p in (l.split('\t') for l in open(sys.argv[3], encoding='utf-8').read().split('\n')) if len(p) >= 3}
        jobs = [(f, v, en.get(f, 'missing')) for f, v in ex.items()]
        with Pool(12) as pool: res = pool.map(judge, jobs, chunksize=20)
        if len(sys.argv) > 4: open(sys.argv[4], 'w', encoding='utf-8', newline='\n').write('\n'.join('\t'.join([r[0], ex[r[0]], en.get(r[0], ''), str(r[3]), str(r[4]), f'{r[2]:.17g}']) for r in res if r[3] is not None))
        print('function | points | Excel: no answer, off by more than 1E-12, worst | engine: the same'); by = {}
        for r in res: by.setdefault(r[1], []).append(r)
        def tell(rs, i):
            no = [r for r in rs if isinstance(r[i], str)]; nums = [r for r in rs if isinstance(r[i], float)]; w = max(nums, key=lambda r: r[i], default=None); return f'{len(no):4} {sum(r[i] > 1e-12 for r in nums):4} {w[i]:8.1e} {w[0]}' if w else f'{len(no):4}'
        for n, rs in sorted(by.items()):
            bad = [r for r in rs if isinstance(r[2], str)]; rs = [r for r in rs if r[3] is not None]; print(f'{n:16} {len(rs):5} | {tell(rs, 3)} | {tell(rs, 4)}' + (f' | NOT JUDGED {len(bad)}: {bad[0][0]} {bad[0][2]}' if bad else ''))
