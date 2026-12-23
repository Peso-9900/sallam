import io
p = '/workspace/plc/line3d.js'
s = io.open(p, encoding='utf-8').read()
old = """          m.map = TEX.metalC;
          m.normalMap = TEX.metalN;
          m.roughnessMap = TEX.metalR;
          m.metalnessMap = TEX.metalM;
          m.color.setHex(0xd8dde2);
          m.roughness = 0.85;
          m.metalness = 1.0;
          m.envMapIntensity = 1.0;"""
new = """          m.normalMap = TEX.metalN;
          m.normalScale.set(0.45, 0.45);
          m.roughnessMap = TEX.metalR;
          m.roughness = 0.62;
          m.metalness = 1.0;
          m.envMapIntensity = 1.15;"""
assert old in s
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
