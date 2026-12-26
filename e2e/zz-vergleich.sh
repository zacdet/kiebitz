#!/usr/bin/env bash
# Dieselben Tests von main, abwechselnd mit der App von main (alt) und mit der von diesem Branch (neu).
# Aufruf: vergleich.sh <Repo> <Ordner> <Ref neu> <Runden>
set -euo pipefail
repo=$1; ordner=$2; neu=$3; runden=$4
rm -rf "$ordner"; mkdir -p "$ordner/alt" "$ordner/neu"
git -C "$repo" archive origin/main | tar x -C "$ordner/alt"
git -C "$repo" archive origin/main | tar x -C "$ordner/neu"
rm -rf "$ordner/neu/src"; git -C "$repo" archive "$neu" src | tar x -C "$ordner/neu"
for d in alt neu; do (cd "$ordner/$d" && pnpm install --frozen-lockfile --prefer-offline >/dev/null 2>&1); done
for i in $(seq "$runden"); do
  for d in alt neu; do (cd "$ordner/$d" && pnpm e2e > "$ordner/$d-$i.txt" 2>&1 || true); tail -1 "$ordner/$d-$i.txt" | sed "s/^/$d $i: /"; done
done
python3 - "$ordner" "$runden" <<'PY'
import re,sys
ordner,runden=sys.argv[1],int(sys.argv[2])
def zeiten(p):
    d={}
    for l in open(p,errors='replace'):
        m=re.search(r'✓\s+\d+ \[(\w+)\] › (\S+?):\d+:\d+ › (.*) \(([\d.]+)(m?s)\)',l)
        if m: d[(m[1],m[3])]=float(m[4])/(1000 if m[5]=='ms' else 1)
    return d
z={(d,i):zeiten(f'{ordner}/{d}-{i}.txt') for d in ('alt','neu') for i in range(1,runden+1)}
gem=set.intersection(*(set(v) for v in z.values()))
for br in ('chromium','webkit'):
    g=[k for k in gem if k[0]==br]
    print('VERGLEICH',br,len(g),'Tests:',', '.join(f"{d} {i}: {sum(z[d,i][k] for k in g):.1f} s" for i in range(1,runden+1) for d in ('alt','neu')))
PY
