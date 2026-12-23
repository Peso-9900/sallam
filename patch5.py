import io
p = '/workspace/plc/line3d.js'
s = io.open(p, encoding='utf-8').read()

# 1) floor texture: poured epoxy, no repeating grid
old_floor = """      g.strokeStyle = 'rgba(18,20,24,.55)';
      g.lineWidth = 3;
      for (var k = 0; k <= w; k += 128) {
        g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.stroke();
        g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 4);
    return t;"""
new_floor = """      // بقع واسعة غير منتظمة — أرضية إيبوكسي مصبوبة مش شبكة
      for (var b2 = 0; b2 < 26; b2++) {
        var bx = Math.random() * w, by = Math.random() * h, br = 40 + Math.random() * 150;
        var grd2 = g.createRadialGradient(bx, by, 2, bx, by, br);
        var tone = Math.random() > 0.5 ? '255,255,255' : '0,0,0';
        grd2.addColorStop(0, 'rgba(' + tone + ',' + (0.025 + Math.random() * 0.05) + ')');
        grd2.addColorStop(1, 'rgba(' + tone + ',0)');
        g.fillStyle = grd2;
        g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
      }
      // خربشة وعلامات عجل
      for (var sc = 0; sc < 18; sc++) {
        g.strokeStyle = 'rgba(12,14,17,' + (0.05 + Math.random() * 0.12) + ')';
        g.lineWidth = 1 + Math.random() * 3;
        var x0 = Math.random() * w, y0 = Math.random() * h;
        g.beginPath();
        g.moveTo(x0, y0);
        g.bezierCurveTo(x0 + (Math.random() - 0.5) * 220, y0 + (Math.random() - 0.5) * 90,
                        x0 + (Math.random() - 0.5) * 320, y0 + (Math.random() - 0.5) * 140,
                        x0 + (Math.random() - 0.5) * 420, y0 + (Math.random() - 0.5) * 60);
        g.stroke();
      }
      // فواصل صبّ نادرة وبعيدة — خطين بس على مستوى التكستشر
      g.strokeStyle = 'rgba(10,12,15,.75)';
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, 96); g.lineTo(w, 96); g.stroke();
      g.beginPath(); g.moveTo(352, 0); g.lineTo(352, h); g.stroke();
      g.strokeStyle = 'rgba(120,132,145,.10)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, 99); g.lineTo(w, 99); g.stroke();
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.2, 1.6);
    return t;"""
assert old_floor in s
s = s.replace(old_floor, new_floor, 1)

# 2) metal normal scale way down
old_ns = """          m.normalMap = TEX.metalN;
          m.normalScale.set(0.45, 0.45);
          m.roughnessMap = TEX.metalR;
          m.roughness = 0.62;"""
new_ns = """          m.normalMap = TEX.metalN;
          m.normalScale.set(0.05, 0.05);
          m.roughnessMap = TEX.metalR;
          m.roughness = 0.42;"""
assert old_ns in s
s = s.replace(old_ns, new_ns, 1)

# 3) structural columns and beams in front of the cladding to break the tiling
old_wall_add = """    // حيطة عند آخر الخط وسقف — عشان مفيش فراغ أسود في الكادر
    var endWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 13, 26), wallMat);"""
new_wall_add = """    // أعمدة وكمرات قدام الصاج المضلّع — بتقطع التكرار وبتدي عمق
    (function structure() {
      var colMat = new THREE.MeshStandardMaterial({ color: 0x6f7a84, roughness: 0.55, metalness: 0.85 });
      for (var cx = -14; cx <= 18; cx += 4.6) {
        var col = new THREE.Mesh(new THREE.BoxGeometry(0.34, 12.4, 0.46), colMat);
        col.position.set(cx, 6.2, -15.62);
        col.castShadow = true; col.receiveShadow = true;
        scene.add(col);
        var base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.62), colMat);
        base.position.set(cx, 0.25, -15.62);
        scene.add(base);
      }
      [-10.4, -4.2, 2.0, 8.2, 14.4].forEach(function (cy) {
        var beam = new THREE.Mesh(new THREE.BoxGeometry(40, 0.34, 0.5), colMat);
        beam.position.set(2, cy, -15.58);
        beam.castShadow = true;
        scene.add(beam);
      });
      // كمرة أفقية سميكة تحت السقف
      var big = new THREE.Mesh(new THREE.BoxGeometry(40, 0.62, 0.72), colMat);
      big.position.set(2, 12.3, -15.4);
      scene.add(big);
    })();

    // حيطة عند آخر الخط وسقف — عشان مفيش فراغ أسود في الكادر
    var endWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 13, 26), wallMat);"""
assert old_wall_add in s
s = s.replace(old_wall_add, new_wall_add, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
