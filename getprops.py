import json, os, subprocess, urllib.request

API = 'https://api.polyhaven.com/files/'
OUT = '/workspace/plc/assets/props'
ASSETS = [('Barrel_01', '1k'), ('plastic_crate_03', '1k'), ('cardboard_box_01', '1k'), ('metal_toolbox', '1k')]


def get(url, path):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=90) as r, open(path, 'wb') as f:
        f.write(r.read())
    return os.path.getsize(path)


def shrink(path, px):
    tmp = path + '.tmp.jpg'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-vf', 'scale=%d:%d' % (px, px), '-q:v', '7', tmp], check=True)
    os.replace(tmp, path)


for aid, res in ASSETS:
    d = os.path.join(OUT, aid)
    os.makedirs(d, exist_ok=True)
    meta = json.load(urllib.request.urlopen(urllib.request.Request(API + aid, headers={'User-Agent': 'Mozilla/5.0'}), timeout=40))
    entry = meta['gltf'][res]['gltf']
    gl_url = entry['url']
    gl_path = os.path.join(d, aid + '.gltf')
    get(gl_url, gl_path)
    total = os.path.getsize(gl_path)
    for rel, info in entry.get('include', {}).items():
        p = os.path.join(d, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        total += get(info['url'], p)
        if p.lower().endswith('.jpg'):
            shrink(p, 256)
    print(aid, 'ok', total // 1024, 'KB raw')
