import io
p = '/workspace/plc/line3d.js'
s = io.open(p, encoding='utf-8').read()

old = """    // لمبات سقف على طول الخط
    [-5.5, 0, 5.5, 9.5].forEach(function (x) {
      var lamp = new THREE.PointLight(0xffc07a, 0.85, 16, 2);
      lamp.position.set(x, 5.6, 1.6);
      scene.add(lamp);
      var shade = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.19, 0.28, 18, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x3a424b, roughness: 0.5, metalness: 0.8, side: THREE.DoubleSide }));
      shade.position.set(x, 5.82, 1.6);
      scene.add(shade);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffdca8 }));
      bulb.position.set(x, 5.66, 1.6);
      scene.add(bulb);
    });"""

new = """    // لمبات high-bay حقيقية: جسم + عاكس + شمعة، وصفين على طول الصالة
    var lampBodyMat = new THREE.MeshStandardMaterial({ color: 0x2b323a, roughness: 0.42, metalness: 0.85 });
    var lampReflMat = new THREE.MeshStandardMaterial({ color: 0xb9c3cc, roughness: 0.22, metalness: 0.95, side: THREE.DoubleSide });
    var bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffd9a0, emissiveIntensity: 2.6, roughness: 0.4 });
    function highBay(x, z, y, inten, dist) {
      var g = new THREE.Group();
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), lampBodyMat);
      stem.position.y = 0.62;
      g.add(stem);
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.30, 16), lampBodyMat);
      body.position.y = 0.14;
      g.add(body);
      var refl = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.52, 0.30, 18, 1, true), lampReflMat);
      refl.position.y = -0.06;
      g.add(refl);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), bulbMat);
      bulb.position.y = -0.10;
      g.add(bulb);
      var pt = new THREE.PointLight(0xffdca8, inten, dist || 20, 2);
      pt.position.y = -0.22;
      g.add(pt);
      g.position.set(x, y, z);
      scene.add(g);
      return g;
    }
    [-6.2, -1.4, 3.4, 8.2, 13.0].forEach(function (x, i) {
      highBay(x, 1.7, 5.9, 1.15, 22);
      if (i % 2 === 0) highBay(x, -4.6, 5.9, 0.95, 20);
    });"""

assert old in s
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
