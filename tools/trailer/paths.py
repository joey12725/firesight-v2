"""3,000 real simulated lives for the futures imagery: run from the repository root, `python3 tools/trailer/paths.py tools/trailer/data`."""
import subprocess,json,sys
from concurrent.futures import ThreadPoolExecutor
W=sys.argv[1]
def one(i):
  d=json.loads(subprocess.run(['target/release/firesight','trace','examples/dual-income-family.json','--path',str(i),'--json'],capture_output=True).stdout)
  c={x['key']:x['values'] for x in d['annual']['columns']}
  s={x['scalar']:x['value'] for x in d['scalars']}
  return dict(nw=[round(v/1000) for v in c['net_worth']], st=d['annual']['status'], fi=s.get('fi_age'), dep=s.get('depletion_age'), ret=s.get('retirement_age'))
with ThreadPoolExecutor(4) as ex: out=list(ex.map(one,range(3000)))
json.dump(out,open(W+'/paths.json','w'),separators=(',',':'))
print(len(out), sum(o['dep'] is not None for o in out)/len(out))
