import io
p = '/workspace/plc/line3d.js'
s = io.open(p, encoding='utf-8').read()

anchor = "    /* ------------------------------- الحركة ------------------------------ */"
assert anchor in s

code = """    /* ---- بروبس حقيقية ممسوحة ضوئيًا (Poly Haven، CC0) ---- */
    var PROP_FILES = ['Barrel_01', 'plastic_crate_03', 'cardboard_box_01', 'metal_toolbox'];
    var PROPS = {};
    var propPlaced = false;
    var PROP_PLAN = [
      // [اسم البروب، x، z، دوران، مقياس]
      ['Barrel_01', -8.6, -13.6, 0.4, 1],
      ['Barrel_01', -8.1, -12.9, 1.9, 1],
      ['Barrel_01', -7.5, -13.5, 3.1, 1],
      ['Barrel_01', 15.2, -13.2, 0.9, 1],
      ['Barrel_01', 15.9, -12.6, 2.2, 1],
      ['plastic_crate_03', 9.4, -3.6, 0.3, 1],
      ['plastic_crate_03', 10.2, -3.4, 1.2, 1],
      ['plastic_crate_03', 9.8, -4.2, 2.4, 1],
      ['plastic_crate_03', 12.6, -13.0, 0.7, 1],
      ['cardboard_box_01', 7.4, -4.1, 0.2, 1],
      ['cardboard_box_01', 7.9, -4.4, 1.1, 0.9],
      ['cardboard_box_01', -10.4, -12.9, 2.0, 1],
      ['metal_toolbox', -1.9, -12.4, 0.15, 1],
      ['metal_toolbox', 4.2, -12.6, 2.6, 1]
    ];

    function placeProps() {
      if (propPlaced) return;
      propPlaced = true;
      PROP_PLAN.forEach(function (p) {
        var src = PROPS[p[0]];
        if (!src) return;
        var o = src.clone(true);
        o.position.set(p[1], 0, p[2]);
        o.rotation.y = p[3];
        o.scale.setScalar(p[4]);
        o.traverse(function (n) {
          if (n.isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
            if (n.material && n.material.isMeshStandardMaterial) n.material.envMapIntensity = 1.0;
          }
        });
        scene.add(o);
      });
    }

    if (THREE.GLTFLoader) {
      var propLeft = PROP_FILES.length;
      PROP_FILES.forEach(function (name) {
        new THREE.GLTFLoader().load('assets/props/' + name + '/' + name + '.gltf', function (g) {
          PROPS[name] = g.scene;
          if (--propLeft === 0) placeProps();
        }, undefined, function () { if (--propLeft === 0) placeProps(); });
      });
    }

"""

s = s.replace(anchor, code + anchor, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
