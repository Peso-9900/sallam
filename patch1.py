import io

p = '/workspace/plc/line3d.js'
s = io.open(p, encoding='utf-8').read()

anchor = "    /* دمج كل الهندسة الساكنة في المشهد + خبز الإضاءة المحيطة في ألوان الرؤوس */"

code = """    /* ---- خرائط PBR حقيقية (ambientCG، CC0): ستانلس مشغول ---- */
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

    (function textureMetals() {
      var seen = [];
      scene.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        var list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) {
          if (!m || !m.isMeshStandardMaterial) return;
          if (seen.indexOf(m) >= 0) return;
          seen.push(m);
          if (m.metalness < 0.55 || m.map || m.transparent) return;
          m.map = TEX.metalC;
          m.normalMap = TEX.metalN;
          m.roughnessMap = TEX.metalR;
          m.metalnessMap = TEX.metalM;
          m.color.setHex(0xd8dde2);
          m.roughness = 0.85;
          m.metalness = 1.0;
          m.envMapIntensity = 1.0;
          m.needsUpdate = true;
        });
      });
    })();

"""

assert anchor in s
s = s.replace(anchor, code + anchor, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('patched textures')
