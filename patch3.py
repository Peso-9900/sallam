import io
p = '/workspace/plc/line3d.js'
s = io.open(p, encoding='utf-8').read()

tex_block = """    /* ---- خرائط PBR حقيقية (ambientCG، CC0): ستانلس مشغول ---- */
    var TEX = {};
    function loadTex(url, srgb) {
      var t = new THREE.TextureLoader().load(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      return t;
    }
    TEX.metalC = loadTex('assets/tex/web/metal_Color.jpg', true);
    TEX.metalN = loadTex('assets/tex/web/metal_NormalGL.jpg', false);
    TEX.metalR = loadTex('assets/tex/web/metal_Roughness.jpg', false);
    TEX.metalM = loadTex('assets/tex/web/metal_Metalness.jpg', false);
    [TEX.metalC, TEX.metalN, TEX.metalR, TEX.metalM].forEach(function (t) { t.repeat.set(2, 2); });

"""
assert tex_block in s
s = s.replace(tex_block, "", 1)

new_block = """    /* ---- خرائط PBR حقيقية (ambientCG، CC0): ستانلس مشغول + صاج مضلّع للحيطان ---- */
    var TEX = {};
    function loadTex(url, srgb) {
      var t = new THREE.TextureLoader().load(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      return t;
    }
    TEX.metalN = loadTex('assets/tex/web/metal_NormalGL.jpg', false);
    TEX.metalR = loadTex('assets/tex/web/metal_Roughness.jpg', false);
    TEX.metalM = loadTex('assets/tex/web/metal_Metalness.jpg', false);
    TEX.wallC = loadTex('assets/tex/web/corr_Color.jpg', true);
    TEX.wallN = loadTex('assets/tex/web/corr_NormalGL.jpg', false);
    TEX.wallR = loadTex('assets/tex/web/corr_Roughness.jpg', false);
    [TEX.metalN, TEX.metalR, TEX.metalM].forEach(function (t) { t.repeat.set(2, 2); });
    [TEX.wallC, TEX.wallN, TEX.wallR].forEach(function (t) { t.repeat.set(16, 5); });

"""
anchor = "    var floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 24, 88, 48),"
assert anchor in s
s = s.replace(anchor, new_block + anchor, 1)

old_wall = "    var wallMat = new THREE.MeshStandardMaterial({ color: 0x12161b, roughness: 0.92, metalness: 0.08 });"
new_wall = """    var wallMat = new THREE.MeshStandardMaterial({ color: 0x8f98a1, roughness: 0.78, metalness: 0.55,
      map: TEX.wallC, normalMap: TEX.wallN, roughnessMap: TEX.wallR });"""
assert old_wall in s
s = s.replace(old_wall, new_wall, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
