"""Index the captured footage: python3 shots.py <capDir>"""
import json, os, sys
from PIL import Image
d = sys.argv[1]; out = {}
for k in sorted(os.listdir(d)):
    p = f'{d}/{k}'
    if os.path.isdir(p) and '-' in k: f = sorted(os.listdir(p)); w, h = Image.open(f'{p}/{f[0]}').size; out[k] = dict(n=len(f), w=w, h=h)
json.dump(out, open(f'{d}/shots.json', 'w')); print(out)
