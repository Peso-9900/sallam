/* سَلَّم — خط الإنتاج ثلاثي الأبعاد
 *
 * المشهد كله بيقرا من لقطة الخط (snap.line). مفيش حركة متعمولة:
 *   T-101 منسوب → ارتفاع السائل | P-101 سريان → سرعة المروحة + كرات السريان + الضغط
 *   HX-101 سخان → لون الجسم وحرارة الخروج | T-102 منسوب وحرارة → السائل ولونه
 *   P-102 سريان → مروحة + كرات | صمام التعبئة → تيار السائل | السير → حركة العبوات وامتلاؤها
 *   الحمايات والإنذارات → شموس برج الإنذار
 */
(function (root) {
  'use strict';

  var T_R = 0.85;          // نصف قطر الخزان في المشهد
  var T_H = 2.6;           // ارتفاع الخزان في المشهد (المنسوب بيتحوّل نسبةً)
  var PROC_H = 2.4;        // ارتفاع الخزان في المحاكاة (م)

  var X_T1 = -5.6, X_P1 = -3.5, X_HX = -1.3, X_T2 = 1.0, X_P2 = 3.3, X_FILL = 5.6;
  var PIPE_Y = 0.62;

  function tex(fn, w, h) {
    var c = document.createElement('canvas');
    c.width = w || 512; c.height = h || 512;
    fn(c.getContext('2d'), c.width, c.height);
    return new THREE.CanvasTexture(c);
  }

  function concreteTex() {
    var t = tex(function (g, w, h) {
      g.fillStyle = '#20242a';
      g.fillRect(0, 0, w, h);
      for (var i = 0; i < 9000; i++) {
        var v = 26 + Math.random() * 34;
        g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 8) + ',' + (0.06 + Math.random() * 0.12) + ')';
        g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
      }
      // بقع واسعة غير منتظمة — أرضية إيبوكسي مصبوبة مش شبكة
      for (var b2 = 0; b2 < 26; b2++) {
        var bx = Math.random() * w, by = Math.random() * h, br = 40 + Math.random() * 150;
        var grd2 = g.createRadialGradient(bx, by, 2, bx, by, br);
        var tone = Math.random() > 0.5 ? '255,255,255' : '0,0,0';
        grd2.addColorStop(0, 'rgba(' + tone + ',' + (0.055 + Math.random() * 0.10) + ')');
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
    return t;
  }

  function gaugeFaceTex(label, max) {
    return tex(function (g, w, h) {
      var cx = w / 2, cy = h / 2, R = w / 2 - 4;
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#eceee9';
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#20242a'; g.lineWidth = R * 0.055;
      g.beginPath(); g.arc(cx, cy, R - R * 0.03, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(200,69,47,.85)'; g.lineWidth = R * 0.09;
      g.beginPath();
      g.arc(cx, cy, R * 0.79, (-225 + (0.75) * 270) * Math.PI / 180, (-225 + 270) * Math.PI / 180);
      g.stroke();
      for (var i = 0; i <= 40; i++) {
        var f = i / 40;
        var a = (-225 + f * 270) * Math.PI / 180;
        var major = i % 5 === 0;
        var r1 = R * 0.90, r2 = R * (major ? 0.72 : 0.81);
        g.strokeStyle = (f >= 0.75) ? '#b03a26' : '#1b1f24';
        g.lineWidth = major ? R * 0.032 : R * 0.016;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        g.stroke();
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold ' + Math.round(R * 0.19) + 'px sans-serif';
      for (var n = 0; n <= max; n += 2) {
        var na = (-225 + (n / max) * 270) * Math.PI / 180;
        g.fillStyle = n / max >= 0.75 ? '#b03a26' : '#1b1f24';
        g.fillText(String(n), cx + Math.cos(na) * R * 0.56, cy + Math.sin(na) * R * 0.56);
      }
      g.fillStyle = '#1b1f24';
      g.font = 'bold ' + Math.round(R * 0.15) + 'px sans-serif';
      g.fillText(label, cx, cy + R * 0.42);
    }, 512, 512);
  }

  function create(host, rt) {
    if (typeof THREE === 'undefined') return null;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    } catch (e) { return null; }

    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.62;
    renderer.domElement.className = 'plant3d-canvas';
    host.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f14);
    // مفيش ضباب ولا هيمنة جوية — صورة نضيفة وحادة من الطرف للطرف
    scene.fog = null;

    // خريطة بيئة حقيقية (HDRI من Poly Haven، CC0) — المعدن لازم يلاقي حاجة يعكسها
    var ENV = { ready: false, tex: null };
    if (THREE.RGBELoader) {
      try {
        new THREE.RGBELoader().load('assets/env/empty_warehouse_01_1k.hdr', function (t) {
          t.mapping = THREE.EquirectangularReflectionMapping;
          var pm = new THREE.PMREMGenerator(renderer);
          pm.compileEquirectangularShader();
          ENV.tex = pm.fromEquirectangular(t).texture;
          scene.environment = ENV.tex;
          scene.traverse(function (o) {
            if (o.isMesh && o.material && o.material.isMeshStandardMaterial) { var mm = o.material; mm.envMapIntensity = (mm.metalness > 0.5) ? 1.15 : 0.8; }
          });
          ENV.ready = true;
          t.dispose(); pm.dispose();
        }, undefined, function () { ENV.ready = false; });
      } catch (e) { ENV.ready = false; }
    }

    // كادرين: زاوية تأسيسية منخفضة على طول الخط، وزاوية قريبة على الخزانات والتعبئة
    var VIEWS = {
      wide: { pos: new THREE.Vector3(-4.35, 2.05, 6.35), target: new THREE.Vector3(1.35, 1.32, -1.55), fov: 47 },
      close: { pos: new THREE.Vector3(8.6, 2.25, 4.3), target: new THREE.Vector3(3.0, 1.1, -0.2), fov: 44 },
      // كادر متوسط على مستوى عين إنسان (١.٧٢ م) — العامل عند شباك غرفة التحكم
      medium: { pos: new THREE.Vector3(2.7, 1.66, -5.6), target: new THREE.Vector3(4.6, 1.22, -9.15), fov: 52 }
    };
    var viewName = 'wide';
    var camera = new THREE.PerspectiveCamera(54, 1, 0.1, 160);
    function applyView() {
      var v = VIEWS[viewName] || VIEWS.wide;
      camera.position.copy(v.pos);
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(v.target);
      if (controls) { controls.target.copy(v.target); controls.update(); }
    }
    applyView();

    var controls = null;
    if (THREE.OrbitControls) {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.target.copy(VIEWS.wide.target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3;
      controls.maxDistance = 26;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.update();
    }

    /* ------------------------------- إضاءة ------------------------------- */
    scene.add(new THREE.HemisphereLight(0x22303e, 0x05070a, 0.035));
    var key = new THREE.DirectionalLight(0xffeedd, 0.78);
    key.position.set(6.5, 9.5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 44;
    key.shadow.camera.left = -13;
    key.shadow.camera.right = 13;
    key.shadow.camera.top = 11;
    key.shadow.camera.bottom = -11;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.035;
    scene.add(key);
    var rim = new THREE.DirectionalLight(0xff8a3d, 0.22);
    rim.position.set(-7, 4.5, -6);
    scene.add(rim);
    var fillL = new THREE.DirectionalLight(0x5d86b6, 0.10);
    fillL.position.set(-6, 2.5, 6);
    scene.add(fillL);
    var work = new THREE.PointLight(0xffc07a, 1.25, 22, 2);
    work.position.set(0.4, 6.0, 1.6);
    scene.add(work);

    // لمبات high-bay حقيقية: جسم + عاكس + شمعة، وصفين على طول الصالة
    var lampBodyMat = new THREE.MeshStandardMaterial({ color: 0x2b323a, roughness: 0.42, metalness: 0.85 });
    var lampReflMat = new THREE.MeshStandardMaterial({ color: 0xb9c3cc, roughness: 0.22, metalness: 0.95, side: THREE.DoubleSide });
    var bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffd9a0, emissiveIntensity: 2.6, roughness: 0.4 });
    function highBay(x, z, y, inten, dist) {
      var g = new THREE.Group();
      // عمود تعليق من الشيرب حتى اللمبة
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 5.9, 8), lampBodyMat);
      rod.position.y = 3.05;
      g.add(rod);
      var hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 12), lampBodyMat);
      hook.position.y = 0.30;
      hook.rotation.x = Math.PI * 0.5;
      g.add(hook);
      // عاكس ألومنيوم مسحوب: واسع وضحل
      var refl = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.50, 0.20, 26, 1, true), lampReflMat);
      refl.position.y = 0.06;
      g.add(refl);
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.10, 20), lampBodyMat);
      cap.position.y = 0.20;
      g.add(cap);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), bulbMat);
      bulb.position.y = 0.02;
      g.add(bulb);
      var pt = new THREE.PointLight(0xffe9d2, inten, dist || 20, 2);
      pt.position.y = -0.14;
      g.add(pt);
      g.position.set(x, y, z);
      scene.add(g);
      return g;
    }
    // سقف حقيقي: شيربات وكمرات وصاج — مش فراغ أسود
    (function roof() {
      var steel = new THREE.MeshStandardMaterial({ color: 0x4a535d, roughness: 0.65, metalness: 0.75 });
      var deckM = new THREE.MeshStandardMaterial({ color: 0x2a3037, roughness: 0.92, metalness: 0.25 });
      var deck = new THREE.Mesh(new THREE.BoxGeometry(46, 0.25, 30), deckM);
      deck.position.set(2, 13.35, -3);
      deck.receiveShadow = true;
      scene.add(deck);
      // كمرات عرضية (purlins)
      for (var pz = -16; pz <= 10; pz += 2.6) {
        var pur = new THREE.Mesh(new THREE.BoxGeometry(44, 0.16, 0.12), steel);
        pur.position.set(2, 12.95, pz);
        scene.add(pur);
      }
      // شيربات (trusses) كل 5.4 م
      for (var tx = -14; tx <= 20; tx += 5.4) {
        var bot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 28), steel);
        bot.position.set(tx, 11.7, -3);
        scene.add(bot);
        var top = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 28), steel);
        top.position.set(tx, 13.0, -3);
        scene.add(top);
        for (var dz = -16; dz < 10; dz += 2.0) {
          var diag = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 2.34), steel);
          diag.position.set(tx, 12.35, dz + 1.0);
          diag.rotation.x = (Math.floor((dz + 16) / 2) % 2 === 0) ? 0.56 : -0.56;
          scene.add(diag);
        }
      }
    })();

    [-6.2, -1.4, 3.4, 8.2, 13.0].forEach(function (x, i) {
      highBay(x, 1.7, 5.9, 1.85, 24);
      if (i % 2 === 0) highBay(x, -4.6, 5.9, 1.55, 22);
    });

    /* ------------------------------- المكان ------------------------------ */
    var shadowTex = tex(function (g, w, h) {
      var grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grd.addColorStop(0, 'rgba(0,0,0,0.6)');
      grd.addColorStop(0.5, 'rgba(0,0,0,0.26)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }, 128, 128);

    /* --------- دمج الهندسة الساكنة: نص نداءات الرسم على الموبايل --------- */
    function mergeGeos(geos) {
      var pos = [], nor = [], uv = [], idx = [], off = 0, hasN = true, hasU = true;
      geos.forEach(function (g) {
        if (!g.attributes.normal) hasN = false;
        if (!g.attributes.uv) hasU = false;
      });
      geos.forEach(function (g) {
        var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
        for (var i = 0; i < p.count; i++) {
          pos.push(p.getX(i), p.getY(i), p.getZ(i));
          if (hasN) nor.push(n.getX(i), n.getY(i), n.getZ(i));
          if (hasU) uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
        }
        if (g.index) { for (var j = 0; j < g.index.count; j++) idx.push(g.index.getX(j) + off); }
        else { for (var k = 0; k < p.count; k++) idx.push(k + off); }
        off += p.count;
        g.dispose();
      });
      var out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (hasN) out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      if (hasU) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      out.setIndex(idx);
      var col = new Float32Array(pos.length);
      for (var c = 0; c < col.length; c++) col[c] = 1;
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }

    var DYN = [];
    function dyn(o) { if (o) DYN.push(o); return o; }

    var AO_BOXES = [];
    var AO_BAKE_MS = 0, AO_BAKE_MESHES = 0;
    function collectAOBoxes(root) {
      root.traverse(function (o) {
        if (!o.isMesh || !o.geometry) return;
        if (o.material && o.material.transparent) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        var bb = new THREE.Box3().setFromObject(o);
        if (bb.isEmpty()) return;
        var sz = bb.getSize(new THREE.Vector3());
        if (sz.x * sz.y * sz.z < 0.0004) return;      // مسامير وبراغي مش بتعمل ظل محسوس
        AO_BOXES.push(bb);
      });
    }

    var AO_GRID = null;
    function buildAOGrid() {
      var cell = 1.1, map = {};
      function key(x, y, z) { return (Math.floor(x / cell)) + ',' + (Math.floor(y / cell)) + ',' + (Math.floor(z / cell)); }
      AO_BOXES.forEach(function (bb, i) {
        for (var x = bb.min.x; x <= bb.max.x + cell; x += cell) {
          for (var y = Math.max(0, bb.min.y); y <= bb.max.y + cell; y += cell) {
            for (var z = bb.min.z; z <= bb.max.z + cell; z += cell) {
              var k = key(x, y, z);
              (map[k] || (map[k] = [])).push(i);
            }
          }
        }
      });
      AO_GRID = { cell: cell, map: map, key: key };
    }

    function occupied(x, y, z) {
      var g = AO_GRID, list = g.map[g.key(x, y, z)];
      if (!list) return false;
      for (var i = 0; i < list.length; i++) {
        var bb = AO_BOXES[list[i]];
        if (x > bb.min.x - 0.01 && x < bb.max.x + 0.01 &&
            y > bb.min.y - 0.01 && y < bb.max.y + 0.01 &&
            z > bb.min.z - 0.01 && z < bb.max.z + 0.01) return true;
      }
      return false;
    }

    // اتجاهات نصف كرة ثابتة
    var AO_DIRS = (function () {
      var out = [];
      for (var i = 0; i < 9; i++) {
        var a = (i / 9) * Math.PI * 2;
        var r = 0.35 + 0.55 * ((i % 3) / 2);
        out.push([Math.cos(a) * r, Math.sqrt(Math.max(0.05, 1 - r * r)), Math.sin(a) * r]);
      }
      return out;
    })();

    function bakeVertexAO(meshes, maxDist) {
      maxDist = maxDist || 1.1;
      var steps = 5;
      meshes.forEach(function (mesh) {
        var geo = mesh.geometry;
        var pos = geo.attributes.position, nor = geo.attributes.normal;
        if (!pos || !nor) return;
        var colors = new Float32Array(pos.count * 3);
        var m = mesh.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(m);
        var v = new THREE.Vector3(), n = new THREE.Vector3();
        for (var i = 0; i < pos.count; i++) {
          v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m);
          n.set(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(nm).normalize();
          var occ = 0;
          for (var d = 0; d < AO_DIRS.length; d++) {
            var dir = AO_DIRS[d];
            // اتجاه في نصف الكرة حول النرمال
            var tx = -n.z, ty = 0, tz = n.x;              // تماس أفقي
            var tl = Math.sqrt(tx * tx + tz * tz) || 1;
            tx /= tl; tz /= tl;
            var bx = n.y * tz - n.z * ty, by = n.z * tx - n.x * tz, bz = n.x * ty - n.y * tx;
            var dx = tx * dir[0] + bx * dir[2] + n.x * dir[1];
            var dy = ty * dir[0] + by * dir[2] + n.y * dir[1];
            var dz = tz * dir[0] + bz * dir[2] + n.z * dir[1];
            for (var st = 1; st <= steps; st++) {
              var t = (st / steps) * maxDist;
              if (occupied(v.x + dx * t, v.y + dy * t, v.z + dz * t)) {
                occ += 1 - (st - 1) / steps;
                break;
              }
            }
          }
          var ao = 1 - 0.78 * (occ / AO_DIRS.length);
          if (n.y < 0.2) ao *= 0.92;                      // وشوش لتحت أغمق شوية
          ao = Math.max(0.25, Math.min(1, ao));
          colors[i * 3] = ao; colors[i * 3 + 1] = ao; colors[i * 3 + 2] = ao;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      });
    }

    function bakeStatic(group, keep) {
      keep = keep || [];
      var buckets = {}, order = [], remove = [];
      group.updateMatrixWorld(true);
      var inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
      group.traverse(function (o) {
        if (!o.isMesh) return;
        for (var p = o; p && p !== group; p = p.parent) { if (keep.indexOf(p) >= 0) return; }
        var m = o.material;
        if (!m || Array.isArray(m) || m.transparent) return;
        var g2 = o.geometry.clone();
        g2.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        var sig = [m.type, m.color ? m.color.getHexString() : '', m.roughness, m.metalness,
                   m.emissive ? m.emissive.getHexString() : '', m.emissiveIntensity,
                   m.transparent, m.opacity, m.side, m.flatShading,
                   m.map ? m.map.uuid : ''].join('|');
        if (!buckets[sig]) { buckets[sig] = { mat: m, geos: [] }; order.push(sig); }
        buckets[sig].geos.push(g2);
        remove.push(o);
      });
      remove.forEach(function (o) { if (o.parent) o.parent.remove(o); });
      order.forEach(function (k) {
        var bk = buckets[k];
        if (!bk.geos.length) return;
        var mat = bk.mat.clone();
        mat.vertexColors = true;
        var mesh = new THREE.Mesh(mergeGeos(bk.geos), mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.bakedAO = true;
        group.add(mesh);
      });
      return group;
    }

    function contact(x, z, w, d, op) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: op == null ? 0.8 : op }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.008, z);
      m.renderOrder = 1;
      scene.add(m);
    }

    /* ---- خرائط PBR حقيقية (ambientCG، CC0): ستانلس مشغول + صاج مضلّع للحيطان ---- */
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

    var fTex = concreteTex();
    fTex.wrapS = fTex.wrapT = THREE.RepeatWrapping;
    fTex.repeat.set(2.4, 1.3);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 24, 88, 48),
      new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.95, metalness: 0,
        color: new THREE.Color(0x555c64).convertSRGBToLinear() }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    var wallMat = new THREE.MeshStandardMaterial({ color: 0x363d45, roughness: 0.94, metalness: 0.18,
      normalMap: TEX.wallN, roughnessMap: TEX.wallR });
    wallMat.normalScale.set(0.34, 0.34);
    var backWall = new THREE.Mesh(new THREE.BoxGeometry(46, 13, 0.4), wallMat);
    backWall.position.set(2, 6.5, -16);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // أعمدة وكمرات قدام الصاج المضلّع — بتقطع التكرار وبتدي عمق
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
    var endWallMat = new THREE.MeshStandardMaterial({ color: 0x3a424a, roughness: 0.9, metalness: 0.2 });
    var endWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 13, 26), endWallMat);
    endWall.position.set(20, 6.5, 0);
    scene.add(endWall);
    var ceiling = new THREE.Mesh(new THREE.PlaneGeometry(46, 26),
      new THREE.MeshStandardMaterial({ color: 0x0e1216, roughness: 0.95, metalness: 0 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(2, 11.6, -3.5);
    scene.add(ceiling);

    var steel = new THREE.MeshStandardMaterial({ color: 0x3a4149, roughness: 0.5, metalness: 0.75 });
    for (var cx = -12; cx <= 12; cx += 4.5) {
      var col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 8.4, 0.26), steel);
      col.position.set(cx, 4.2, -7.2);
      col.castShadow = true;
      scene.add(col);
    }

    var hazard = new THREE.MeshStandardMaterial({ color: 0x6f5a1e, roughness: 0.85, emissive: 0x120c02, emissiveIntensity: 0.35 });
    [[0, -3.2, 20, 0.08], [0, 3.2, 20, 0.08]].forEach(function (l) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(l[2], 0.012, l[3]), hazard);
      m.position.set(l[0], 0.006, l[1]);
      scene.add(m);
    });

    // عمق المشهد: مواسير على الحيطة الخلفية + درابزين ميزانين + صينية كابلات
    var wallPipeMat = new THREE.MeshStandardMaterial({ color: 0x59636e, roughness: 0.45, metalness: 0.8 });
    function wallPipe(y, r) {
      // الماسورة بتمتد من حيطة لحيطة (٤٦ م) — مفيش طرف قاطع في الهوا
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 46, 14), wallPipeMat);
      m.rotation.z = Math.PI / 2;
      m.position.set(2, y, -15.55);
      m.castShadow = true;
      scene.add(m);
      for (var x = -20.4; x <= 24.4; x += 2.8) {
        // كعب (shoe) + ذراع + بلاطة على الحيطة
        var shoe = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.022, r + 0.022, 0.11, 12, 1, true), wallPipeMat);
        shoe.rotation.z = Math.PI / 2;
        shoe.position.set(x, y, -15.55);
        scene.add(shoe);
        var br = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.30), wallPipeMat);
        br.position.set(x, y - r - 0.035, -15.68);
        scene.add(br);
        var plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.025), wallPipeMat);
        plate.position.set(x, y - r - 0.09, -15.80);
        scene.add(plate);
      }
    }
    wallPipe(3.05, 0.14);
    wallPipe(2.45, 0.1);
    wallPipe(3.7, 0.08);

    (function ladderTray() {
      var trayMat = new THREE.MeshStandardMaterial({ color: 0x6c757f, roughness: 0.52, metalness: 0.82 });
      var L = 44, cx = 2, ty = 6.2, tz = -15.52;
      [-0.18, 0.18].forEach(function (dz) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.10, 0.035), trayMat);
        rail.position.set(cx, ty, tz + dz);
        scene.add(rail);
      });
      for (var x = cx - L / 2 + 0.2; x < cx + L / 2; x += 0.6) {
        var rung = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.028, 0.36), trayMat);
        rung.position.set(x, ty - 0.05, tz);
        scene.add(rung);
      }
      // كوابل جوه الصينية
      [[0x1b1f24, 0.034, -0.11], [0x2b3038, 0.030, 0.0], [0x3b2a1e, 0.026, 0.10]].forEach(function (c) {
        var cab = new THREE.Mesh(new THREE.CylinderGeometry(c[1], c[1], L - 0.6, 8),
          new THREE.MeshStandardMaterial({ color: c[0], roughness: 0.88, metalness: 0.05 }));
        cab.rotation.z = Math.PI / 2;
        cab.position.set(cx, ty + 0.02, tz + c[2]);
        scene.add(cab);
      });
      for (var bx = cx - L / 2 + 1.4; bx < cx + L / 2; bx += 2.6) {
        var arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.44), trayMat);
        arm.position.set(bx, ty - 0.12, tz + 0.06);
        scene.add(arm);
        var pl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.20, 0.025), trayMat);
        pl.position.set(bx, ty - 0.12, -15.80);
        scene.add(pl);
      }
    })();

    // ممر معلّق (catwalk) على الحيطة الشمال — أرضية مشربية ودرابزين على الحرف الداخلي
    var railMat = new THREE.MeshStandardMaterial({ color: 0x2f353c, roughness: 0.6, metalness: 0.65 });
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x39414a, roughness: 0.62, metalness: 0.72 });
    var CAT_Y = 4.7, CAT_X = -8.8, CAT_W = 1.9, CAT_Z0 = -13.5, CAT_Z1 = -2.0;
    var catLen = CAT_Z1 - CAT_Z0, catZ = (CAT_Z0 + CAT_Z1) / 2;
    var deck = new THREE.Mesh(new THREE.BoxGeometry(CAT_W, 0.12, catLen), deckMat);
    deck.position.set(CAT_X, CAT_Y, catZ);
    deck.castShadow = true; deck.receiveShadow = true;
    scene.add(deck);
    for (var bz = CAT_Z0; bz <= CAT_Z1; bz += 3.2) {
      var beam = new THREE.Mesh(new THREE.BoxGeometry(CAT_W + 0.3, 0.34, 0.14), deckMat);
      beam.position.set(CAT_X, CAT_Y - 0.23, bz);
      scene.add(beam);
    }
    var catEdge = CAT_X + CAT_W / 2 - 0.06;
    for (var pz = CAT_Z0; pz <= CAT_Z1; pz += 2.4) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.08), railMat);
      post.position.set(catEdge, CAT_Y + 0.62, pz);
      scene.add(post);
    }
    [1.13, 0.62].forEach(function (dy) {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, catLen), railMat);
      bar.position.set(catEdge, CAT_Y + dy, catZ);
      scene.add(bar);
    });
    var toe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, catLen), railMat);
    toe.position.set(catEdge, CAT_Y + 0.1, catZ);
    scene.add(toe);
    // سلم صعود للممر
    var stairMat = new THREE.MeshStandardMaterial({ color: 0x4c555f, roughness: 0.55, metalness: 0.7 });
    for (var st = 0; st < 13; st++) {
      var stepM = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.3), stairMat);
      stepM.position.set(CAT_X + 0.9, 0.4 + st * 0.38, CAT_Z1 - 0.6 - st * 0.34);
      scene.add(stepM);
    }

    var pipeMat = new THREE.MeshStandardMaterial({ color: 0x6b7681, roughness: 0.35, metalness: 0.9 });
    function pipe(x1, y1, z1, x2, y2, z2, r) {
      var dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r || 0.1, r || 0.1, len, 14), pipeMat);
      m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
      m.castShadow = true;
      scene.add(m);
      return m;
    }

    /* --------------- صالة أكبر: صوامع، ونش علوي، غرفة تحكم، تعبئة --------------- */
    var hallSteel = new THREE.MeshStandardMaterial({ color: 0x272d34, roughness: 0.55, metalness: 0.72 });
    var siloMat = new THREE.MeshStandardMaterial({ color: 0x59616a, roughness: 0.55, metalness: 0.45 });

    function silo(x, z, r, h) {
      var g = new THREE.Group();
      g.position.set(x, 0, z);
      scene.add(g);
      var body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 26), siloMat);
      body.position.y = h / 2 + 2.6;
      body.castShadow = true;
      g.add(body);
      var cone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.22, 1.5, 26, 1, true), siloMat);
      cone.position.y = 2.6 - 0.75;
      g.add(cone);
      var skirt = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.26, r * 0.4, 2.6, 18, 1, true), hallSteel);
      skirt.position.y = 1.3;
      g.add(skirt);
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.92, 0.85, 22), siloMat);
      cap.position.y = h + 2.6 + 0.4;
      g.add(cap);
      [0.3, 0.62, 0.9].forEach(function (f) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.05, 8, 26), hallSteel);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 2.6 + h * f;
        g.add(ring);
      });
      var lad = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.55), hallSteel);
      lad.position.set(r + 0.14, h / 2 + 2.6, 0);
      g.add(lad);
      contact(x, z, r * 3.4, r * 3.4, 0.55);
      return g;
    }
    silo(9.0, -12.6, 1.7, 6.8);
    silo(12.0, -14.2, 1.35, 7.6);

    // ونش علوي: قضيبان + كوبري بعارضتين وعربات أطراف + عربة رفع + كابل وبلوك خطاف
    var CRANE_Y = 6.9;
    var CRANE_RAILS = [-6.8, -13.0];
    CRANE_RAILS.forEach(function (cz, i) {
      var len = i === 0 ? 15 : 26, cxr = i === 0 ? 1.5 : 6;
      var crail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.34, 0.26), hallSteel);
      crail.position.set(cxr, CRANE_Y, cz);
      scene.add(crail);
      var flange = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.44), hallSteel);
      flange.position.set(cxr, CRANE_Y - 0.2, cz);
      scene.add(flange);
    });
    var BR_X = 7.2;
    [-0.42, 0.42].forEach(function (dx) {
      var gird = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 7.6), hallSteel);
      gird.position.set(BR_X + dx, CRANE_Y + 0.6, -9.9);
      gird.castShadow = true;
      scene.add(gird);
    });
    [1.03, 0.12].forEach(function (dy) {
      var chord = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.11, 7.6), hallSteel);
      chord.position.set(BR_X, CRANE_Y + dy, -9.9);
      scene.add(chord);
    });
    CRANE_RAILS.forEach(function (cz) {
      var endc = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.66), hallSteel);
      endc.position.set(BR_X, CRANE_Y + 0.14, cz);
      scene.add(endc);
      [-0.55, 0.55].forEach(function (dx) {
        var wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 12), deckMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(BR_X + dx, CRANE_Y - 0.03, cz + 0.2);
        scene.add(wheel);
      });
    });
    var trolley = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 1.2), deckMat);
    trolley.position.set(BR_X, CRANE_Y + 1.25, -8.4);
    scene.add(trolley);
    var craneCable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.1, 6), hallSteel);
    craneCable.position.set(BR_X, CRANE_Y - 0.45, -8.4);
    scene.add(craneCable);
    var hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.44), hallSteel);
    hookBlock.position.set(BR_X, CRANE_Y - 2.1, -8.4);
    scene.add(hookBlock);
    var craneHook = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 14, Math.PI * 1.45), deckMat);
    craneHook.position.set(BR_X, CRANE_Y - 2.55, -8.4);
    scene.add(craneHook);

    // غرفة تحكم بجدران زجاجية
    var glassMat = new THREE.MeshStandardMaterial({
      color: 0x9fd0e8, transparent: true, opacity: 0.17, roughness: 0.08, metalness: 0.25, side: THREE.DoubleSide
    });
    var roomG = new THREE.Group();
    roomG.position.set(6.0, 0, -11.5);
    scene.add(roomG);
    var RW = 5.4, RD = 3.6, RH = 3.1;
    var roomFloor = new THREE.Mesh(new THREE.BoxGeometry(RW, 0.16, RD), deckMat);
    roomFloor.position.y = 0.08;
    roomG.add(roomFloor);
    var roomRoof = new THREE.Mesh(new THREE.BoxGeometry(RW, 0.14, RD), hallSteel);
    roomRoof.position.y = RH;
    roomG.add(roomRoof);
    [[-RW / 2, 0, 0, RD], [RW / 2, 0, 0, RD], [0, 0, RD / 2, RW]].forEach(function (pane, i) {
      var w = i === 2 ? RW : 0.07, d = i === 2 ? 0.07 : RD;
      var glass = new THREE.Mesh(new THREE.BoxGeometry(w, RH - 0.2, d), glassMat);
      glass.position.set(pane[0], RH / 2, pane[2]);
      roomG.add(glass);
    });
    [[-RW / 2, -RD / 2], [RW / 2, -RD / 2], [-RW / 2, RD / 2], [RW / 2, RD / 2], [0, RD / 2]].forEach(function (c) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.1, RH, 0.1), hallSteel);
      post.position.set(c[0], RH / 2, c[1]);
      roomG.add(post);
    });
    // مكتب وشاشات جوّه الغرفة
    var deskMat = new THREE.MeshStandardMaterial({ color: 0x2b323a, roughness: 0.6, metalness: 0.5 });
    var desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.8), deskMat);
    desk.position.set(0, 0.95, -0.7);
    roomG.add(desk);
    [-0.75, 0, 0.75].forEach(function (dx, i) {
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x1d2a35, emissive: i === 1 ? 0xffb066 : 0xffd39a, emissiveIntensity: 1.05 }));
      scr.position.set(dx, 1.28, -0.78);
      roomG.add(scr);
    });
    var roomGlow = new THREE.PointLight(0xffc07a, 1.6, 16, 2);
    roomGlow.position.set(6.0, 2.3, -11.5);
    scene.add(roomGlow);

    // منطقة تعبئة: منصة نقالة وكراتين مرصوصة
    var boxMat = new THREE.MeshStandardMaterial({ color: 0x6b5940, roughness: 0.9, metalness: 0.05 });
    var palletMat = new THREE.MeshStandardMaterial({ color: 0x453626, roughness: 0.92, metalness: 0.05 });
    function pallet(x, z, rows, cols, layers) {
      var g = new THREE.Group();
      g.position.set(x, 0, z);
      scene.add(g);
      var p = new THREE.Mesh(new THREE.BoxGeometry(cols * 0.46 + 0.1, 0.12, rows * 0.46 + 0.1), palletMat);
      p.position.y = 0.06;
      g.add(p);
      for (var L = 0; L < layers; L++) {
        for (var i = 0; i < cols; i++) {
          for (var j = 0; j < rows; j++) {
            var box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), boxMat);
            box.position.set((i - (cols - 1) / 2) * 0.46, 0.29 + L * 0.36, (j - (rows - 1) / 2) * 0.46);
            box.castShadow = true;
            g.add(box);
          }
        }
      }
      contact(x, z, cols * 0.9, rows * 0.9, 0.6);
      return g;
    }
    pallet(8.6, -5.4, 2, 2, 3);
    pallet(10.6, -6.4, 3, 2, 2);
    pallet(7.4, -8.2, 2, 2, 4);

    // مواسير وكابينات على الحيطة النهائية يمين الكادر
    var cabMat = new THREE.MeshStandardMaterial({ color: 0x4d565f, roughness: 0.55, metalness: 0.65 });
    [0.6, 2.2].forEach(function (cz) {
      var vp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 11, 12), wallPipeMat);
      vp.position.set(19.6, 5.5, cz);
      scene.add(vp);
    });
    [-1.2, 0.6, 2.6].forEach(function (cz, i) {
      var cab = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 1.1), cabMat);
      cab.position.set(19.5, 2.2 + i * 0.1, cz);
      scene.add(cab);
      var lamp3 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x53e08a }));
      lamp3.position.set(19.3, 2.75 + i * 0.1, cz + 0.4);
      scene.add(lamp3);
    });

    // محطة تغليف (لاصق + كراتين) في الناحية اليمنى
    var beltMat = new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.85, metalness: 0.3 });
    var pkgG = new THREE.Group();
    pkgG.position.set(13.2, 0, -5.4);
    scene.add(pkgG);
    var belt = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.0), beltMat);
    belt.position.y = 0.92;
    pkgG.add(belt);
    [-1.5, 1.5].forEach(function (dx) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.12), hallSteel);
      leg.position.set(dx, 0.46, 0);
      pkgG.add(leg);
    });
    [-0.52, 0.52].forEach(function (dz) {
      var side = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.06), hallSteel);
      side.position.set(0, 1.06, dz);
      pkgG.add(side);
    });
    var gantry = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), hallSteel);
    gantry.position.set(0.9, 1.75, 0);
    pkgG.add(gantry);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.9), deckMat);
    head.position.set(0.9, 2.35, 0);
    pkgG.add(head);
    var headLamp2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0x53e08a }));
    headLamp2.position.set(0.9, 2.12, 0.5);
    pkgG.add(headLamp2);
    [-1.4, -0.4, 0.7].forEach(function (dx) {
      var carton = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.62), boxMat);
      carton.position.set(dx, 1.22, 0);
      carton.castShadow = true;
      pkgG.add(carton);
    });
    contact(13.2, -5.4, 5.2, 2.0, 0.55);
    pallet(15.6, -7.6, 3, 2, 3);

    // صف تاني من لمبات السقف (إضاءة من غير مصادر ضوء جديدة)
    [-8, -2.5, 3, 8.5, 14].forEach(function (x) {
      var shade2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.2, 0.3, 16, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x3a424b, roughness: 0.5, metalness: 0.8, side: THREE.DoubleSide }));
      shade2.position.set(x, 8.3, -6.4);
      scene.add(shade2);
      var bulb2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffdca8 }));
      bulb2.position.set(x, 8.12, -6.4);
      scene.add(bulb2);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.3, 6), hallSteel);
      stem.position.set(x, 9.95, -6.4);
      scene.add(stem);
    });

    /* ------------------------------- الخزانات ---------------------------- */
    function tank(x, label) {
      var g = new THREE.Group();
      g.position.set(x, 0, 0);
      scene.add(g);

      var shell = new THREE.Mesh(new THREE.CylinderGeometry(T_R, T_R, T_H, 36, 1, true),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(0xa2a8ae).convertSRGBToLinear(),
          roughness: 0.27, metalness: 1.0, side: THREE.DoubleSide }));
      shell.position.y = 0.22 + T_H / 2;
      g.add(shell);

      var lidMat = new THREE.MeshStandardMaterial({ color: 0x3d464f, roughness: 0.45, metalness: 0.8 });
      var bottom = new THREE.Mesh(new THREE.CylinderGeometry(T_R + 0.04, T_R + 0.04, 0.12, 36), lidMat);
      bottom.position.y = 0.22;
      bottom.castShadow = true; bottom.receiveShadow = true;
      g.add(bottom);
      var top = new THREE.Mesh(new THREE.CylinderGeometry(T_R + 0.04, T_R + 0.04, 0.09, 36), lidMat);
      top.position.y = 0.22 + T_H;
      top.castShadow = true;
      g.add(top);

      var liqMat = new THREE.MeshStandardMaterial({
        color: 0x1168b4, emissive: 0x0b4d86, emissiveIntensity: 0.75,
        transparent: false, opacity: 1, roughness: 0.15, metalness: 0.15
      });
      var liq = new THREE.Mesh(new THREE.CylinderGeometry(T_R - 0.03, T_R - 0.03, 1, 32), liqMat);
      liq.geometry.translate(0, 0.5, 0);
      liq.position.y = 0.26;
      g.add(liq);

      var surfMat = new THREE.MeshStandardMaterial({
        color: 0x59b6ef, emissive: 0x2f86cf, emissiveIntensity: 1.15,
        transparent: true, opacity: 0.9, roughness: 0.08, metalness: 0.25
      });
      var surf = new THREE.Mesh(new THREE.CircleGeometry(T_R - 0.04, 32), surfMat);
      surf.rotation.x = -Math.PI / 2;
      g.add(surf);

      var line = new THREE.Mesh(new THREE.TorusGeometry(T_R - 0.02, 0.02, 8, 40),
        new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x4aa3ff, emissiveIntensity: 1.4, roughness: 0.2 }));
      line.rotation.x = Math.PI / 2;
      g.add(line);

      // بطانة داخلية غامقة: الخزان الفاضي يبان وعا خالي، مش فتحة في المكنة
      var liner = new THREE.Mesh(new THREE.CylinderGeometry(T_R - 0.014, T_R - 0.014, T_H - 0.02, 36, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.88, metalness: 0.18, side: THREE.BackSide }));
      liner.position.y = 0.22 + T_H / 2;
      g.add(liner);

      // منوَل (manway) بمسامير + فوهة علوية + مخرج سفلي — كيت خزان حقيقي
      var mwMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b0, roughness: 0.35, metalness: 0.88 });
      // عنق المنوَل: أسطوانة بارزة من جسم الخزان
      var mwNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.11, 26), mwMat);
      mwNeck.rotation.x = Math.PI / 2;
      mwNeck.position.set(-0.30, 1.35, T_R + 0.055);
      mwNeck.castShadow = true;
      g.add(mwNeck);
      // حشوة (gasket) بين العنق والغطا
      var mwGasket = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.022, 26),
        new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.95, metalness: 0.05 }));
      mwGasket.rotation.x = Math.PI / 2;
      mwGasket.position.set(-0.30, 1.35, T_R + 0.118);
      g.add(mwGasket);
      // الغطا نفسه: بارز ٦ سم عن العنق
      var manway = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.228, 0.062, 26), mwMat);
      manway.rotation.x = Math.PI / 2;
      manway.position.set(-0.30, 1.35, T_R + 0.158);
      manway.castShadow = true;
      g.add(manway);
      var mwCap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.30), mwMat);
      mwCap.rotation.x = -Math.PI / 2;
      mwCap.position.set(-0.30, 1.35, T_R + 0.19);
      g.add(mwCap);
      var mwBolt = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.35, metalness: 0.9 });
      for (var mb = 0; mb < 12; mb++) {
        var ma = (mb / 12) * Math.PI * 2;
        var bm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.085, 6), mwBolt);
        bm.rotation.x = Math.PI / 2;
        bm.position.set(-0.30 + Math.cos(ma) * 0.255, 1.35 + Math.sin(ma) * 0.255, T_R + 0.135);
        g.add(bm);
      }
      // لسان المفصلة
      var mwHinge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 0.13), mwBolt);
      mwHinge.position.set(-0.30, 1.35 + 0.275, T_R + 0.14);
      g.add(mwHinge);
      var mwPin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.15, 8), mwBolt);
      mwPin.rotation.z = Math.PI / 2;
      mwPin.position.set(-0.30, 1.35 + 0.285, T_R + 0.19);
      g.add(mwPin);
      // مقبض: قضيب مزدوج على وش الغطا
      [-0.075, 0.075].forEach(function (dx) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), mwBolt);
        post.rotation.x = Math.PI / 2;
        post.position.set(-0.30 + dx, 1.35 - 0.09, T_R + 0.21);
        g.add(post);
      });
      var mwHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.17, 10), mwBolt);
      mwHandle.rotation.z = Math.PI / 2;
      mwHandle.position.set(-0.30, 1.35 - 0.09, T_R + 0.245);
      g.add(mwHandle);

      var topNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.26, 14), mwMat);
      topNoz.position.set(0.34, 0.22 + T_H + 0.10, 0);
      g.add(topNoz);
      var topFl = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.045, 18), mwMat);
      topFl.position.set(0.34, 0.22 + T_H + 0.24, 0);
      g.add(topFl);

      var botNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 14), mwMat);
      botNoz.rotation.x = Math.PI / 2;
      botNoz.position.set(0.30, 0.30, -T_R - 0.10);
      g.add(botNoz);

      // سلم بأطواق على ضهر الخزان
      var ladMat = new THREE.MeshStandardMaterial({ color: 0x3f4852, roughness: 0.6, metalness: 0.7 });
      [-0.17, 0.17].forEach(function (sx) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, T_H + 0.35, 0.07), ladMat);
        rail.position.set(sx, (T_H + 0.35) / 2 + 0.22, -T_R - 0.12);
        g.add(rail);
      });
      for (var r = 0; r < 9; r++) {
        var rung = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.34, 8), ladMat);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(0, 0.42 + r * 0.30, -T_R - 0.12);
        g.add(rung);
      }

      // لوحة اسم الخزان
      if (label) {
        var tagTex = tex(function (gg, w, hh3) {
          gg.fillStyle = '#161b20'; gg.fillRect(0, 0, w, hh3);
          gg.fillStyle = '#f0a92b'; gg.fillRect(0, 0, w, 30);
          gg.fillStyle = '#12151a'; gg.font = 'bold 20px sans-serif';
          gg.fillText(label.split('·')[0].trim(), 10, 22);
          gg.fillStyle = '#cfd6de'; gg.font = '14px sans-serif';
          gg.fillText(label.split('·')[1] ? label.split('·')[1].trim() : '', 10, 56);
          gg.fillStyle = '#7d8b9c'; gg.font = '12px sans-serif';
          gg.fillText('2.4 m³  ·  SS316', 10, 80);
        }, 300, 96);
        var tag = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.23),
          new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.82 }));
        tag.position.set(0.30, 1.62, T_R + 0.005);
        g.add(tag);
      }

      // أنبوبة مستوى نضيفة على وش الخزان — المستوى يتقري من نظرة
      var sgZ = T_R + 0.055;
      var sgGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, T_H - 0.04, 14, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xd6ecfb, roughness: 0.04, metalness: 0.1,
          transparent: true, opacity: 0.30, side: THREE.DoubleSide }));
      sgGlass.position.set(0, 0.24 + (T_H - 0.04) / 2, sgZ);
      g.add(sgGlass);
      var sgLiq = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 1, 12), liqMat);
      sgLiq.geometry.translate(0, 0.5, 0);
      sgLiq.position.set(0, 0.26, sgZ);
      g.add(sgLiq);
      var sgCapT = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.07, 12), bandMat);
      sgCapT.position.set(0, 0.24 + T_H - 0.04, sgZ);
      g.add(sgCapT);
      var sgCapB = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.07, 12), bandMat);
      sgCapB.position.set(0, 0.24, sgZ);
      g.add(sgCapB);

      var glow = new THREE.PointLight(0x4fb4ff, 1.3, 5, 2);
      glow.position.set(x, 1.4, 0);
      scene.add(glow);

      var bandMat = new THREE.MeshStandardMaterial({ color: 0x59636e, roughness: 0.4, metalness: 0.85 });
      [0.15, 0.5, 0.85].forEach(function (f) {
        var band = new THREE.Mesh(new THREE.TorusGeometry(T_R + 0.015, 0.032, 8, 36), bandMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.22 + T_H * f;
        g.add(band);
      });

      contact(x, 0, 3.0, 3.0, 0.85);
      bakeStatic(g, [liq, surf, line, sgLiq]);
      dyn(liq); dyn(surf); dyn(line); dyn(sgLiq);
      return { group: g, liquid: liq, liqMat: liqMat, surface: surf, surfMat: surfMat, waterline: line, glow: glow, sight: sgLiq };
    }
    var tank1 = tank(X_T1, 'T-101 · FEED TANK');
    var tank2 = tank(X_T2, 'T-102 · PRODUCT TANK');

    /* ------------------------------- المضخات ----------------------------- */
    function pump(x, color) {
      var g = new THREE.Group();
      g.position.set(x, 0, 0);
      scene.add(g);

      var base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x2f363e, roughness: 0.6, metalness: 0.7 }));
      base.position.set(-0.2, 0.07, 0);
      base.castShadow = true; base.receiveShadow = true;
      g.add(base);

      var volute = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 28),
        new THREE.MeshStandardMaterial({ color: color, roughness: 0.45, metalness: 0.65 }));
      volute.rotation.x = Math.PI / 2;
      volute.position.set(0.5, 0.56, 0);
      volute.castShadow = true;
      g.add(volute);

      var cover = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 28),
        new THREE.MeshStandardMaterial({ color: 0xbfe4ff, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.3 }));
      cover.rotation.x = Math.PI / 2;
      cover.position.set(0.5, 0.56, 0.18);
      g.add(cover);

      var impeller = new THREE.Group();
      impeller.position.set(0.5, 0.56, 0.02);
      for (var b = 0; b < 6; b++) {
        var blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.27, 0.02),
          new THREE.MeshStandardMaterial({ color: 0xd6dde4, roughness: 0.3, metalness: 0.9 }));
        blade.position.y = 0.135;
        blade.rotation.z = 0.4;
        var holder = new THREE.Group();
        holder.rotation.z = (b / 6) * Math.PI * 2;
        holder.add(blade);
        impeller.add(holder);
      }
      impeller.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10),
        new THREE.MeshStandardMaterial({ color: 0x9aa5b0, roughness: 0.3, metalness: 0.9 })));
      g.add(impeller);

      var motorMat = new THREE.MeshStandardMaterial({ color: 0x2b5d84, roughness: 0.5, metalness: 0.6 });
      var motor = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.95, 24), motorMat);
      motor.rotation.z = Math.PI / 2;
      motor.position.set(-0.72, 0.56, 0);
      motor.castShadow = true;
      g.add(motor);

      var fan = new THREE.Group();
      fan.position.set(-1.28, 0.56, 0);
      g.add(fan);
      var fanBlades = new THREE.Group();
      for (var f = 0; f < 6; f++) {
        var fb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.07),
          new THREE.MeshStandardMaterial({ color: 0x8d97a2, roughness: 0.4, metalness: 0.8 }));
        fb.position.y = 0.13;
        var fh = new THREE.Group();
        fh.rotation.x = (f / 6) * Math.PI * 2;
        fh.add(fb);
        fanBlades.add(fh);
      }
      fan.add(fanBlades);
      var guard = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x6b7681, roughness: 0.4, metalness: 0.9 }));
      guard.rotation.y = Math.PI / 2;
      guard.position.copy(fan.position);
      g.add(guard);

      /* ---- تفاصيل المكنة الحقيقية: فوهات وفلانشات ومسامير وغطا كوبلن ولوحة بيانات ---- */
      var flangeMat = new THREE.MeshStandardMaterial({ color: 0x8b959e, roughness: 0.35, metalness: 0.9 });
      var boltMat = new THREE.MeshStandardMaterial({ color: 0x6a747d, roughness: 0.4, metalness: 0.92 });
      var bodyMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.45, metalness: 0.65 });
      var darkMat = new THREE.MeshStandardMaterial({ color: 0x2b3238, roughness: 0.7, metalness: 0.4 });

      function boltedFlange(r, y, xz, vertical) {
        var fl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.055, 20), flangeMat);
        fl.position.set(xz[0], y, xz[1]);
        if (!vertical) fl.rotation.x = Math.PI / 2;
        fl.castShadow = true;
        g.add(fl);
        for (var k = 0; k < 6; k++) {
          var a = (k / 6) * Math.PI * 2;
          var bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 6), boltMat);
          bolt.position.set(xz[0] + Math.cos(a) * r * 0.78, y, xz[1] + Math.sin(a) * r * 0.78);
          if (!vertical) { bolt.rotation.x = Math.PI / 2; bolt.position.set(xz[0] + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, xz[1]); }
          g.add(bolt);
        }
      }

      // فوهة الطرد لفوق
      var dis = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.34, 16), bodyMat);
      dis.position.set(0.5, 1.02, 0);
      dis.castShadow = true;
      g.add(dis);
      boltedFlange(0.165, 1.2, [0.5, 0], true);

      // فوهة السحب على المحور
      var suc = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.22, 16), bodyMat);
      suc.rotation.x = Math.PI / 2;
      suc.position.set(0.5, 0.56, -0.28);
      suc.castShadow = true;
      g.add(suc);
      boltedFlange(0.16, 0.56, [0.5, -0.40], false);

      // غطا الكوبلن بين الموتور والطلمبة
      var cguard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.26), darkMat);
      cguard.position.set(-0.16, 0.60, 0);
      cguard.castShadow = true;
      g.add(cguard);
      for (var cgx = -0.34; cgx <= 0.02; cgx += 0.06) {
        var slot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.2, 0.27), new THREE.MeshStandardMaterial({ color: 0x161b20, roughness: 0.9 }));
        slot.position.set(cgx, 0.60, 0);
        g.add(slot);
      }

      // علبة أطراف الموتور + زعانف تبريد
      var tbox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.20), darkMat);
      tbox.position.set(-0.72, 0.94, 0);
      tbox.castShadow = true;
      g.add(tbox);
      var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.30, 8), darkMat);
      cable.position.set(-0.72, 1.14, 0.02);
      cable.rotation.z = 0.22;
      g.add(cable);
      for (var fx = -1.12; fx <= -0.34; fx += 0.078) {
        var fin = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.012, 6, 22), boltMat);
        fin.rotation.y = Math.PI / 2;
        fin.position.set(fx, 0.56, 0);
        g.add(fin);
      }

      // لوحة بيانات على وش الطلمبة
      var plate = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.10, 0.014),
        new THREE.MeshStandardMaterial({ color: 0xc9d2d9, roughness: 0.55, metalness: 0.3 }));
      plate.position.set(0.5, 0.30, 0.20);
      g.add(plate);

      // حوض تجميع صغير تحت الختم
      var tray2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.42), darkMat);
      tray2.position.set(0.28, 0.17, 0);
      g.add(tray2);

      contact(x - 0.2, 0, 2.6, 1.5, 0.9);
      bakeStatic(g, [impeller, fan]);
      dyn(impeller); dyn(fan);
      return { group: g, impeller: impeller, fanBlades: fanBlades, motorMat: motorMat };
    }
    var pump1 = pump(X_P1, 0x2c6f9c);
    var pump2 = pump(X_P2, 0x2f7a5e);

    /* --------------------------- المبادل الحراري ------------------------- */
    var hx = new THREE.Group();
    hx.position.set(X_HX, 0, 0);
    scene.add(hx);

    var hxStand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x2f363e, roughness: 0.6, metalness: 0.7 }));
    hxStand.position.set(0, 0.07, 0);
    hxStand.castShadow = true;
    hx.add(hxStand);

    // جسم معدني لامع + أطواق + فلنجات + فوهات + لوحة اسم
    var hxMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.28, metalness: 0.92, emissive: 0x000000, emissiveIntensity: 0.6 });
    var hxShell = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.9, 28), hxMat);
    hxShell.rotation.z = Math.PI / 2;
    hxShell.position.set(0, 0.95, 0);
    hxShell.castShadow = true;
    hx.add(hxShell);

    var tubeMat = new THREE.MeshStandardMaterial({ color: 0x7d8792, roughness: 0.3, metalness: 0.95 });
    for (var ty = -0.18; ty <= 0.19; ty += 0.18) {
      for (var tz = -0.18; tz <= 0.19; tz += 0.18) {
        var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), tubeMat);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(0.97, 0.95 + ty, tz);
        hx.add(tube);
      }
    }

    var flangeMat = new THREE.MeshStandardMaterial({ color: 0x6f7883, roughness: 0.35, metalness: 0.9 });
    [-0.95, 0.95].forEach(function (dx) {
      var fl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.1, 30), flangeMat);
      fl.rotation.z = Math.PI / 2;
      fl.position.set(dx, 0.95, 0);
      fl.castShadow = true;
      hx.add(fl);
      for (var k = 0; k < 8; k++) {
        var bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 6), tubeMat);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(dx, 0.95 + Math.sin(k / 8 * Math.PI * 2) * 0.47, Math.cos(k / 8 * Math.PI * 2) * 0.47);
        hx.add(bolt);
      }
    });

    var hxBand = new THREE.MeshStandardMaterial({ color: 0x5d6470, roughness: 0.4, metalness: 0.9 });
    [-0.45, 0, 0.45].forEach(function (dx) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.028, 8, 26), hxBand);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(dx, 0.95, 0);
      hx.add(ring);
    });

    [[-0.55], [0.55]].forEach(function (nz) {
      var noz = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 14), flangeMat);
      noz.position.set(nz[0], 1.37, 0);
      hx.add(noz);
      var nf = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), flangeMat);
      nf.position.set(nz[0], 1.56, 0);
      hx.add(nf);
    });

    var plateTex = tex(function (g, w, hh2) {
      g.fillStyle = '#1c2126'; g.fillRect(0, 0, w, hh2);
      g.fillStyle = '#f0a92b'; g.fillRect(0, 0, w, 34);
      g.fillStyle = '#12151a'; g.font = 'bold 22px sans-serif';
      g.fillText('HX-101', 12, 25);
      g.fillStyle = '#cfd6de'; g.font = '15px sans-serif';
      g.fillText('SHELL & TUBE  ·  2.8 MW', 12, 62);
      g.fillStyle = '#7d8b9c'; g.font = '13px sans-serif';
      g.fillText('STEAM 8 bar  ·  WATER/WATER', 12, 86);
    }, 320, 100);
    var plate = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.27),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.8 }));
    plate.position.set(0, 0.95, 0.48);
    hx.add(plate);

    bakeStatic(hx, []);
    contact(X_HX, 0, 2.4, 1.5, 0.85);

    // مؤشر حرارة المبادل
    var hxGauge = new THREE.Group();
    hxGauge.position.set(X_HX + 0.1, 1.72, 0.42);
    hxGauge.rotation.y = 0.08;
    scene.add(hxGauge);
    var H_R = 0.062;                              // ١٢٤ مم — حرارة، مقاس حقيقي
    var hxBodyG = new THREE.Mesh(new THREE.CylinderGeometry(H_R, H_R, 0.046, 30),
      new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.45, metalness: 0.8 }));
    hxBodyG.rotation.x = Math.PI / 2;
    hxGauge.add(hxBodyG);
    var hxBezel = new THREE.Mesh(new THREE.TorusGeometry(H_R, 0.006, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xa8b2bb, roughness: 0.3, metalness: 0.92 }));
    hxBezel.position.z = 0.024;
    hxGauge.add(hxBezel);
    var hxFace = new THREE.Mesh(new THREE.CircleGeometry(H_R - 0.007, 32),
      new THREE.MeshStandardMaterial({ map: gaugeFaceTex('°C', 12), roughness: 0.55, metalness: 0.05, emissive: 0x2a2a26, emissiveIntensity: 0.35 }));
    hxFace.position.z = 0.021;
    hxGauge.add(hxFace);
    var hxNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.048, 0.004),
      new THREE.MeshStandardMaterial({ color: 0xd23b25, roughness: 0.35, emissive: 0x5a0f06, emissiveIntensity: 0.9 }));
    hxNeedle.geometry.translate(0, 0.019, 0);
    hxNeedle.position.z = 0.026;
    hxGauge.add(hxNeedle);
    dyn(hxNeedle);
    var hxHub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.011, 12),
      new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.5, metalness: 0.6 }));
    hxHub.rotation.x = Math.PI / 2;
    hxHub.position.z = 0.028;
    hxGauge.add(hxHub);
    // ستاند مؤشر الحرارة: بلاطة + عمود + ذراع + وصلة نبضة — مش مؤشر على عصاية
    (function hxGaugeStand() {
      var sx = X_HX + 0.1, sz = 0.42;
      var mSt = new THREE.MeshStandardMaterial({ color: 0x8d97a2, roughness: 0.35, metalness: 0.92 });
      var base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.24), mSt);
      base.position.set(sx, 0.012, sz);
      base.castShadow = true; scene.add(base);
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 1.36, 12), mSt);
      post.position.set(sx, 0.69, sz);
      post.castShadow = true; scene.add(post);
      var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.30, 10), mSt);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(sx, 1.40, sz - 0.14);
      scene.add(arm);
      var clamp = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), mSt);
      clamp.position.set(sx, 1.40, sz);
      scene.add(clamp);
      // وصلة النبضة لتحت ناحية المبادل
      var imp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 8), mSt);
      imp.position.set(sx, 1.16, sz + 0.12);
      scene.add(imp);
      var tee = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085),
        new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.35, metalness: 0.9 }));
      tee.position.set(sx, 1.42, sz + 0.12);
      scene.add(tee);
    })();

    /* ---------------------------- مؤشر ضغط P-101 ------------------------- */
    var gauge = new THREE.Group();
    gauge.position.set(X_P1 + 1.3, 1.58, 0.1);   // ١٬٥٨ م — في مستوى نظر المشغّل
    gauge.rotation.y = -0.17;
    scene.add(gauge);
    var G_R = 0.075;                               // قطر ١٥٠ مم — مقاس gauge حقيقي
    var gaugeBody = new THREE.Mesh(new THREE.CylinderGeometry(G_R, G_R, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.45, metalness: 0.8 }));
    gaugeBody.rotation.x = Math.PI / 2;
    gauge.add(gaugeBody);
    var gBezel = new THREE.Mesh(new THREE.TorusGeometry(G_R, 0.007, 8, 30),
      new THREE.MeshStandardMaterial({ color: 0xa8b2bb, roughness: 0.3, metalness: 0.92 }));
    gBezel.position.z = 0.026;
    gauge.add(gBezel);
    var gFace = new THREE.Mesh(new THREE.CircleGeometry(G_R - 0.008, 36),
      new THREE.MeshStandardMaterial({ map: gaugeFaceTex('bar', 8), roughness: 0.55, metalness: 0.05, emissive: 0x2a2a26, emissiveIntensity: 0.35 }));
    gFace.position.z = 0.023;
    gauge.add(gFace);
    var needle = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.058, 0.004),
      new THREE.MeshStandardMaterial({ color: 0xd23b25, roughness: 0.35, emissive: 0x5a0f06, emissiveIntensity: 0.9 }));
    needle.geometry.translate(0, 0.023, 0);
    needle.position.z = 0.028;
    gauge.add(needle);
    dyn(needle);
    var gHub = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 12),
      new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.5, metalness: 0.6 }));
    gHub.rotation.x = Math.PI / 2;
    gHub.position.z = 0.030;
    gauge.add(gHub);
    var needleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a1e22 }));
    needleCap.rotation.x = Math.PI / 2;
    needleCap.position.z = 0.095;
    gauge.add(needleCap);
    var stemMat = new THREE.MeshStandardMaterial({ color: 0x8d97a2, roughness: 0.35, metalness: 0.92 });
    // ستاند مؤشر حقيقي: بلاطة أرضية + عمود + كوع + وصلة نبضة من الماسورة + محبس عزل
    (function gaugeStand() {
      var gx = X_P1 + 1.3;
      var base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.26), stemMat);
      base.position.set(gx, 0.012, 0.10);
      base.castShadow = true; scene.add(base);
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 1.34, 12), stemMat);
      post.position.set(gx, 0.68, 0.10);
      post.castShadow = true; scene.add(post);
      var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.34, 10), stemMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(gx, 1.34, 0.02);
      scene.add(arm);
      var clamp = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), stemMat);
      clamp.position.set(gx, 1.34, 0.10);
      scene.add(clamp);
      // وصلة النبضة: من الماسورة (٠٫٩ م) لفوق للمؤشر
      var imp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), stemMat);
      imp.position.set(gx, 1.12, 0.0);
      scene.add(imp);
      var isoTee = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09),
        new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.35, metalness: 0.9 }));
      isoTee.position.set(gx, 1.36, 0.0);
      scene.add(isoTee);
      var handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.022),
        new THREE.MeshStandardMaterial({ color: 0xc23a22, roughness: 0.5, metalness: 0.3 }));
      handle.position.set(gx + 0.07, 1.40, 0.0);
      scene.add(handle);
    })();

    /* -------------------------------- المواسير --------------------------- */
    pipe(X_T1 + T_R, PIPE_Y, 0, X_P1 - 0.1, PIPE_Y, 0, 0.12);                 // سحب T-101
    pipe(X_P1 + 0.5, 0.9, 0, X_P1 + 0.5, 1.5, 0, 0.1);
    pipe(X_P1 + 0.5, 1.5, 0, X_HX - 1.0, 1.5, 0, 0.1);                        // P-101 ← HX
    pipe(X_HX + 1.0, 1.0, 0, X_T2 - T_R, 1.0, 0, 0.1);                        // HX ← T-102
    pipe(X_T2 + T_R, PIPE_Y, 0, X_P2 - 0.1, PIPE_Y, 0, 0.12);                 // سحب T-102
    pipe(X_P2 + 0.5, 0.9, 0, X_P2 + 0.5, 1.7, 0, 0.1);
    pipe(X_P2 + 0.5, 1.7, 0, X_FILL - 0.6, 1.7, 0, 0.1);                      // P-102 ← التعبئة
    pipe(X_FILL - 0.6, 1.7, 0, X_FILL - 0.6, 1.15, 0, 0.09);
    // تغذية T-101 من فوق
    pipe(X_T1 - 1.6, 3.4, 0, X_T1, 3.4, 0, 0.09);
    pipe(X_T1, 3.4, 0, X_T1, 0.22 + T_H + 0.05, 0, 0.09);

    /* ------------------------------- الصمامات ---------------------------- */
    function valve(x, y, z) {
      var g = new THREE.Group();
      g.position.set(x, y, z);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0x8a6a2f, roughness: 0.4, metalness: 0.85 }));
      g.add(body);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x9aa5b0, roughness: 0.35, metalness: 0.9 }));
      stem.position.y = 0.18;
      g.add(stem);
      var handle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xd94b3a, roughness: 0.5, metalness: 0.3 }));
      handle.position.y = 0.29;
      g.add(handle);
      scene.add(g);
      return handle;
    }
    var vFeed = dyn(valve(X_T1 - 1.6, 3.4, 0));   // V-101
    var vDisch = dyn(valve(X_P1 + 0.5, 1.5, 0));  // V-102

    /* --------------------------- السير والتعبئة -------------------------- */
    var beltGroup = new THREE.Group();
    beltGroup.position.set(X_FILL, 0, 0);
    scene.add(beltGroup);

    var beltMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.96, metalness: 0.02 });
    var belt = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 0.95), beltMat);
    belt.position.set(1.0, 0.62, 0);
    belt.castShadow = true; belt.receiveShadow = true;
    beltGroup.add(belt);
    // حواجز جانبية + وصلة السير — مش بلاطة بيضة
    var railBelt = new THREE.MeshStandardMaterial({ color: 0x6f7883, roughness: 0.42, metalness: 0.9 });
    [-0.50, 0.50].forEach(function (dz) {
      var rail = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.09, 0.045), railBelt);
      rail.position.set(1.0, 0.73, dz);
      rail.castShadow = true;
      beltGroup.add(rail);
    });
    for (var sx = -1.0; sx < 3.4; sx += 1.1) {
      var seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.94),
        new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.98, metalness: 0 }));
      seam.position.set(sx, 0.702, 0);
      beltGroup.add(seam);
    }

    var beltLeg = new THREE.MeshStandardMaterial({ color: 0x3a4149, roughness: 0.5, metalness: 0.8 });
    [-1.0, 1.0, 3.0].forEach(function (dx) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), beltLeg);
      leg.position.set(dx, 0.28, 0.4);
      beltGroup.add(leg);
      var leg2 = leg.clone();
      leg2.position.z = -0.4;
      beltGroup.add(leg2);
    });

    // بكرة السير
    var rollerMat = new THREE.MeshStandardMaterial({ color: 0x59636e, roughness: 0.4, metalness: 0.9 });
    [-1.2, 3.2].forEach(function (dx) {
      var roller = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.95, 16), rollerMat);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(dx, 0.62, 0);
      beltGroup.add(roller);
    });

    /* ---- كيت التعبئة: حواجز توجيه، ستوب بستم، لوحة تحكم، ستارة أمان، صينية كابلات ---- */
    (function fillerKit() {
      var railMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.35, metalness: 0.9 });
      var frameMat = new THREE.MeshStandardMaterial({ color: 0x3a4149, roughness: 0.5, metalness: 0.8 });
      var darkMat2 = new THREE.MeshStandardMaterial({ color: 0x22282e, roughness: 0.8, metalness: 0.3 });

      // حواجز توجيه على جانبَي السير
      [-0.52, 0.52].forEach(function (dz) {
        var gr = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.05, 0.035), railMat);
        gr.position.set(1.0, 0.78, dz);
        beltGroup.add(gr);
        for (var bx = -0.9; bx <= 3.0; bx += 1.3) {
          var br = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.04), frameMat);
          br.position.set(bx, 0.70, dz);
          beltGroup.add(br);
        }
      });

      // ستوب بستم عند نهاية الخط
      var stopBody = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 12), railMat);
      stopBody.position.set(2.75, 0.95, 0.30);
      beltGroup.add(stopBody);
      var stopPlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.34), railMat);
      stopPlate.position.set(2.62, 0.80, 0.12);
      beltGroup.add(stopPlate);
      var stopBracket = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), frameMat);
      stopBracket.position.set(2.75, 1.08, 0.30);
      beltGroup.add(stopBracket);

      // لوحة تحكم التعبئة بشاشة صغيرة
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.35, 0.07), frameMat);
      post.position.set(3.75, 0.67, -0.92);
      beltGroup.add(post);
      var boxc = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.12), darkMat2);
      boxc.position.set(3.75, 1.40, -0.92);
      beltGroup.add(boxc);
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.15),
        new THREE.MeshStandardMaterial({ color: 0x0d2233, emissive: 0x1f6fae, emissiveIntensity: 0.85, roughness: 0.3 }));
      scr.position.set(3.75, 1.42, -0.855);
      beltGroup.add(scr);
      [[-0.09, 0x37d67a], [0, 0xd94b3a], [0.09, 0xf0a92b]].forEach(function (b) {
        var btn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10),
          new THREE.MeshStandardMaterial({ color: b[1], emissive: b[1], emissiveIntensity: 0.5, roughness: 0.5 }));
        btn.rotation.x = Math.PI / 2;
        btn.position.set(3.75 + b[0], 1.31, -0.855);
        beltGroup.add(btn);
      });

      // ستارة أمان عند مدخل السير
      [-0.62, 0.62].forEach(function (dz) {
        var sp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, 0.06), frameMat);
        sp.position.set(-1.35, 0.57, dz);
        beltGroup.add(sp);
        var strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.95, 0.02),
          new THREE.MeshStandardMaterial({ color: 0x2a3138, emissive: 0xf0a92b, emissiveIntensity: 0.25, roughness: 0.6 }));
        strip.position.set(-1.35, 0.62, dz + (dz > 0 ? -0.035 : 0.035));
        beltGroup.add(strip);
      });

      // صينية كابلات تحت السير
      var ctray = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 0.18), frameMat);
      ctray.position.set(1.0, 0.34, -0.62);
      beltGroup.add(ctray);
      var cbl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 4.1, 8), darkMat2);
      cbl.rotation.z = Math.PI / 2;
      cbl.position.set(1.0, 0.38, -0.62);
      beltGroup.add(cbl);
    })();

    // رأس التعبئة
    var headGroup = dyn(new THREE.Group());
    headGroup.position.set(-1.2, 1.05, 0);
    beltGroup.add(headGroup);
    var headBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.3, 18),
      new THREE.MeshStandardMaterial({ color: 0x8d97a2, roughness: 0.35, metalness: 0.85 }));
    headGroup.add(headBody);
    var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.35, 12),
      new THREE.MeshStandardMaterial({ color: 0xb9c2cb, roughness: 0.3, metalness: 0.9 }));
    nozzle.position.y = -0.3;
    headGroup.add(nozzle);
    var headLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x14181c, emissive: 0x2fe07a, emissiveIntensity: 0.05 }));
    headLamp.position.set(0, 0.2, 0.14);
    headGroup.add(headLamp);

    // تيار السائل من الفوهة
    var streamMat = new THREE.MeshStandardMaterial({ color: 0x7fd4ff, emissive: 0x2f8fd6, emissiveIntensity: 1.4, transparent: true, opacity: 0.85 });
    var stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), streamMat);
    stream.position.set(-1.2, 0.68, 0);
    stream.visible = false;
    beltGroup.add(stream);

    // العبوات
    var bottleMat = new THREE.MeshStandardMaterial({ color: 0xdff0fb, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.20, side: THREE.DoubleSide });
    var fillMat = new THREE.MeshStandardMaterial({ color: 0x1f6fc4, emissive: 0x0d3f78, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.05 });
    var capMat = new THREE.MeshStandardMaterial({ color: 0xd94b3a, roughness: 0.45, metalness: 0.3 });
    var bottles = [];
    for (var bi = 0; bi < 10; bi++) {
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.46, 18), bottleMat);
      body.position.y = 0.23;
      g.add(body);
      var shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.19, 0.13, 18), bottleMat);
      shoulder.position.y = 0.52;
      g.add(shoulder);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 14), bottleMat);
      neck.position.y = 0.64;
      g.add(neck);
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14), capMat);
      cap.position.y = 0.73;
      g.add(cap);
      var inner = new THREE.Mesh(new THREE.CylinderGeometry(0.179, 0.179, 1, 18), fillMat);
      inner.geometry.translate(0, 0.5, 0);
      inner.position.y = 0.02;
      inner.scale.y = 0.001;
      g.add(inner);
      g.position.set(-1.2 + bi * 0.44, 0.7, 0);
      g.visible = false;
      beltGroup.add(g);
      dyn(g);
      bottles.push({ group: g, inner: inner, fill: -1 });
    }

    /* ------------------------------ برج الإنذار -------------------------- */
    var tower = new THREE.Group();
    tower.position.set(X_T2 - 1.2, 0, -1.8);
    scene.add(tower);
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 10),
      new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.5, metalness: 0.7 }));
    pole.position.y = 1.35;
    pole.castShadow = true;
    tower.add(pole);
    var halos = [];
    function beacon(y, color) {
      var mat = new THREE.MeshStandardMaterial({ color: 0x10161b, emissive: color, emissiveIntensity: 0.02, roughness: 0.55, metalness: 0.0 });
      var m = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 20), mat);
      m.position.y = y;
      tower.add(m);
      var halo = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 12),
        new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.position.y = y;
      tower.add(halo);
      halos.push(halo.material);
      return mat;
    }
    var bGreen = beacon(2.72, 0x2fe07a);
    var bAmber = beacon(2.36, 0xffb02e);
    var bRed = beacon(2.0, 0xff3b3b);
    var beaconLight = new THREE.PointLight(0xff3b3b, 0, 9, 2);
    beaconLight.position.set(X_T2 - 1.2, 2.4, -1.8);
    scene.add(beaconLight);
    contact(X_T2 - 1.2, -1.8, 1.0, 1.0, 0.6);

    // برك ضوء دافية على الأرضية تحت لمبات الصف التاني — بتخلي العمق يبان
    var poolTex = tex(function (g, w, h) {
      var grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grd.addColorStop(0, 'rgba(255,214,160,0.95)');
      grd.addColorStop(0.45, 'rgba(255,190,120,0.32)');
      grd.addColorStop(1, 'rgba(255,180,110,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }, 128, 128);
    [-8, -2.5, 3, 8.5, 14].forEach(function (x) {
      var pool = new THREE.Mesh(new THREE.PlaneGeometry(8, 8),
        new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.014, -6.4);
      pool.renderOrder = 2;
      scene.add(pool);
    });

    // بركة ضوء دافية بتطلع من غرفة التحكم على الأرضية قدامها
    var roomPool = new THREE.Mesh(new THREE.PlaneGeometry(9, 7),
      new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    roomPool.rotation.x = -Math.PI / 2;
    roomPool.position.set(6.0, 0.016, -8.6);
    roomPool.renderOrder = 2;
    scene.add(roomPool);

    /* --------------------------- العمال --------------------------- */
    // ألوان العامل: برتقالي أمان مشبع (مش كريمي)، خوذة صفرا بحرام غامق، رجلين وجزم غامقة
    var SKIN = 0xb87a55, VEST = 0xd03600, BAND = 0xdde5ee, TROUSER = 0x242e3a, HELMET = 0xf0b40a,
        BOOT = 0x121619, SLEEVE = 0x20272f, HATBAND = 0x161b21;
    var OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x05070a, side: THREE.BackSide });

    function box(w, h, d, color, rough, emis, ei) {
      var m = new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.75 : rough, metalness: 0.08 });
      if (emis) { m.emissive = new THREE.Color(emis); m.emissiveIntensity = ei == null ? 0.5 : ei; }
      return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    }

    // حدّ غامق حوالين الشكل (hull معكوس) — بيرسم الصورة الظلّية لما العامل يبقى صغير في الكادر
    function hull(mesh, t) {
      t = t || 0.032;
      var geo = mesh.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      var s = new THREE.Vector3();
      geo.boundingBox.getSize(s);
      var m = new THREE.Mesh(geo, OUTLINE_MAT);
      m.scale.set(1 + 2 * t / Math.max(0.02, s.x), 1 + 2 * t / Math.max(0.02, s.y), 1 + 2 * t / Math.max(0.02, s.z));
      m.position.copy(mesh.position);
      m.rotation.copy(mesh.rotation);
      mesh.parent.add(m);
      return m;
    }

    function makeWorker(opts) {
      opts = opts || {};
      var g = new THREE.Group();
      scene.add(g);
      dyn(g);

      // الرجل: فخذ + رُكبة (مفصل حقيقي) + سمانة + جزمة
      var legs = [0, 1].map(function (i) {
        var hip = new THREE.Group();
        hip.position.set(i === 0 ? -0.145 : 0.145, 0.88, 0);
        var thigh = box(0.165, 0.46, 0.175, TROUSER, 0.85);
        thigh.position.y = -0.23;
        hip.add(thigh);
        hull(thigh, 0.022);
        var knee = new THREE.Group();
        knee.position.y = -0.46;
        hip.add(knee);
        var shin = box(0.15, 0.40, 0.16, TROUSER, 0.85);
        shin.position.y = -0.20;
        knee.add(shin);
        hull(shin, 0.02);
        var ankle = new THREE.Group();
        ankle.position.y = -0.40;
        knee.add(ankle);
        var boot = box(0.17, 0.11, 0.25, BOOT, 0.6);
        boot.position.set(0, -0.055, 0.045);
        ankle.add(boot);
        g.add(hip);
        return { hip: hip, knee: knee, ankle: ankle };
      });

      // الجزء العلوي في جروب مستقل عشان الميل البسيط لقدام وقت المشي
      var body = new THREE.Group();
      body.position.y = 0.88;
      g.add(body);

      var torso = box(0.40, 0.56, 0.24, VEST, 0.62, 0x8a2200, 0.55);
      torso.position.y = 0.30;
      torso.castShadow = true;
      body.add(torso);
      hull(torso, 0.03);
      [0.18, 0.40].forEach(function (y) {
        var band = box(0.415, 0.05, 0.255, BAND, 0.35, 0x3a4048, 0.45);
        band.position.y = y;
        body.add(band);
      });
      var shoulders = box(0.44, 0.10, 0.26, VEST, 0.62, 0x8a2200, 0.55);
      shoulders.position.y = 0.56;
      body.add(shoulders);

      var arms = [0, 1].map(function (i) {
        var sh = new THREE.Group();
        sh.position.set(i === 0 ? -0.26 : 0.26, 0.54, 0);
        var arm = box(0.11, 0.58, 0.13, SLEEVE, 0.85);
        arm.position.y = -0.29;
        sh.add(arm);
        var hand = box(0.10, 0.12, 0.12, SKIN, 0.9);
        hand.position.y = -0.62;
        sh.add(hand);
        body.add(sh);
        return sh;
      });

      var neck = box(0.11, 0.08, 0.11, SKIN, 0.9);
      neck.position.y = 0.62;
      body.add(neck);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10),
        new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.9 }));
      head.position.y = 0.72;
      body.add(head);
      hull(head, 0.026);
      var hatMat = new THREE.MeshStandardMaterial({ color: opts.helmet || HELMET, roughness: 0.45, metalness: 0.08,
        emissive: new THREE.Color(0x4a3400), emissiveIntensity: 0.4 });
      var hat = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
      hat.position.y = 0.745;
      body.add(hat);
      hull(hat, 0.026);
      var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.022, 16), hatMat);
      brim.position.set(0, 0.745, 0.055);
      body.add(brim);
      // حرام غامق عند قاعدة الخوذة — بيفصل الراس عن الكتف
      var hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.134, 0.038, 16),
        new THREE.MeshStandardMaterial({ color: HATBAND, roughness: 0.7, metalness: 0.1 }));
      hatBand.position.y = 0.742;
      body.add(hatBand);

      if (opts.crate) {
        var crate = box(0.42, 0.32, 0.32, 0x6b5940, 0.9);
        crate.position.set(0, 0.18, 0.30);
        crate.castShadow = true;
        body.add(crate);
        arms[0].rotation.x = -1.25;
        arms[1].rotation.x = -1.25;
      }

      var wsh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.6 }));
      wsh.rotation.x = -Math.PI / 2;
      wsh.position.y = 0.013;
      wsh.renderOrder = 1;
      g.add(wsh);

      g.position.set(opts.pts[0][0], 0, opts.pts[0][1]);
      return { g: g, legs: legs, arms: arms, body: body, pts: opts.pts, i: opts.i == null ? 1 : opts.i,
               timer: 0, phase: 0, speed: opts.speed || 0.85, walking: false, crate: !!opts.crate };
    }

    var workers = [
      makeWorker({ pts: [[4.35, -9.12, 999, Math.PI]], i: 0, speed: 0.22, helmet: 0xffd24a }),
      makeWorker({ pts: [[-2.75, -1.90, 400, 0.26], [-0.3, -2.1, 3.0], [1.6, -2.0, 2.5],
                         [3.4, -2.2, 3.0], [1.6, -2.0, 0], [-0.3, -2.1, 0], [-2.4, -2.0, 0], [-5.6, -2.1, 0]],
                 speed: 0.45, i: 0 }),
      makeWorker({ pts: [[4.6, -2.5, 5], [5.2, -2.9, 4]], speed: 0.2, helmet: 0xffb020 }),
      makeWorker({ pts: [[12.4, -6.4, 3], [10.2, -7.9, 1], [7.6, -9.4, 3], [10.2, -7.9, 1], [12.4, -6.4, 1]],
                 speed: 0.42, crate: true, helmet: 0xffd24a })
    ];

    // مؤقتًا: العمال مخفيين لحد ما الناس الحقيقية تدخل — مصنع فاضي أحسن من عمال كرتون
    var SHOW_PEOPLE = false;
    workers.forEach(function (w) { w.g.visible = SHOW_PEOPLE; });

    /* ---------- المرحلة ٣: ناس بـrig حقيقي مكان المكعبات ---------- */
    var WORKER_LOOK = [
      { src: 'm', height: 1.87, vest: 0xf05a1e, hat: 0xf5c518, pants: 0x2b3037 },
      { src: 'f', height: 1.71, vest: 0xe8e04a, hat: 0xf5c518, pants: 0x39414b, legs: 1.12 },
      { src: 'm', height: 1.77, vest: 0xf5c518, hat: 0xe8e04a, pants: 0x2b3037 },
      { src: 'm', height: 1.83, vest: 0xf05a1e, hat: 0xfafafa, pants: 0x33383f, crate: true }
    ];
    if (window.SallamPeople) {
      SallamPeople.attach(workers);
      SallamPeople.load(function () {
        workers.forEach(function (w, i) {
          SallamPeople.dress(w, WORKER_LOOK[i % WORKER_LOOK.length]);
        });
        // كل واحد يبدأ في وضع مختلف عشان ما يمشوش متزامنين
        workers.forEach(function (w, i) { if (w.rig && w.rig.walk) w.rig.walk.time = i * 0.31; });
      });
    }

    function updateWorkers(dt) {
      workers.forEach(function (w) {
        var target = w.pts[w.i % w.pts.length];
        var dx = target[0] - w.g.position.x, dz = target[1] - w.g.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 0.06) {
          var step = Math.min(dist, w.speed * dt);
          w.g.position.x += dx / dist * step;
          w.g.position.z += dz / dist * step;
          var want = Math.atan2(dx, dz);
          var diff = ((want - w.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          w.g.rotation.y += diff * Math.min(1, dt * 5);
          w.phase += dt * w.speed * 3.4;
          w.walking = true;
        } else {
          w.walking = false;
          w.timer += dt;
          if (target[3] != null) {              // وقفة بمواجهة محددة (بيتفرّج على حاجة)
            var d2 = ((target[3] - w.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            w.g.rotation.y += d2 * Math.min(1, dt * 2.5);
          }
          if (w.timer >= (target[2] || 0)) { w.timer = 0; w.i = (w.i + 1) % w.pts.length; }
          w.phase += dt * 0.9;
        }
        // مشية بشرية: أقصى فتح بين الرجلين = عرض الكتفين، والرُكبة بتتني وهي بترفع
        var ph = w.phase;
        var amp = w.walking ? 0.24 : 0.05;
        var a0 = Math.sin(ph) * amp;
        w.legs[0].hip.rotation.x = a0;
        w.legs[1].hip.rotation.x = -a0;
        var k0 = Math.max(0, Math.sin(ph - 0.75));
        var k1 = Math.max(0, Math.sin(-ph - 0.75));
        w.legs[0].knee.rotation.x = w.walking ? Math.pow(k0, 1.2) * 0.95 : 0;
        w.legs[1].knee.rotation.x = w.walking ? Math.pow(k1, 1.2) * 0.95 : 0;
        // دحرجة القدم: كعب أول ما تنزل، أصابع وقت الدفع
        var roll0 = Math.max(-0.26, Math.min(0.3, a0 * 1.15));
        var roll1 = Math.max(-0.26, Math.min(0.3, -a0 * 1.15));
        w.legs[0].ankle.rotation.x = w.walking ? roll0 : 0;
        w.legs[1].ankle.rotation.x = w.walking ? roll1 : 0;
        if (!w.crate) {
          w.arms[0].rotation.x = a0 * 0.42;
          w.arms[1].rotation.x = -a0 * 0.42;
        }
        w.body.rotation.x += ((w.walking ? 0.045 : 0.0) - w.body.rotation.x) * Math.min(1, dt * 4);
        w.g.position.y = w.walking ? Math.abs(Math.sin(ph)) * 0.022 : 0;
      });
    }

    /* ---- بروبس حقيقية ممسوحة ضوئيًا (Poly Haven، CC0) ---- */
    var PROP_FILES = ['Barrel_01', 'plastic_crate_03', 'cardboard_box_01', 'metal_toolbox',
      'steel_frame_shelves_01', 'hand_truck', 'tool_cart', 'ladder_sectioned_01',
      'metal_tool_chest', 'korean_fire_extinguisher_01', 'oil_tin', 'old_tyre', 'barrel_03'];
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
      ['metal_toolbox', 4.2, -12.6, 2.6, 1],
      ['steel_frame_shelves_01', -11.8, -14.0, 0.2, 1],
      ['metal_tool_chest', -6.6, -6.2, 1.2, 1],
      ['tool_cart', 2.0, -5.2, 0.4, 1],
      ['hand_truck', 4.6, -0.9, 0.85, 1],
      ['ladder_sectioned_01', 17.0, -14.4, 0.3, 1],
      ['korean_fire_extinguisher_01', 13.6, -14.9, 0.5, 1],
      ['oil_tin', -3.2, -1.6, 0.9, 1],
      ['old_tyre', 7.0, -9.6, 0.7, 1],
      ['barrel_03', 0.6, -6.4, 0.3, 1],
      ['barrel_03', 3.2, -12.3, 1.8, 0.95],
      ['plastic_crate_03', -4.9, -11.9, 0.5, 1],
      ['cardboard_box_01', 11.8, -6.2, 0.9, 1.1]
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

    /* ============ عمال حقيقيين: جسم إجرائي بنسب صحيحة، مشية على عظامه ============ */
    var PEOPLE2 = [];
    (function people2() {
      if (!window.SallamPeople2) return;
      var plan = [
        // عامل التعبئة — واقف/ماشي جانب خط التعبئة
        { h: 1.84, skin: 0x8f5f3d, shirt: 0x3f4a5c, trouser: 0x232a33, vest: 0xe8621c, hat: 0xe0cb3c,
          pts: [[5.2, -4.0], [5.5, -6.6]], sp: 0.6, pose: 'clipboard', prop: 'clipboard' },
        // عامل بيعدي قدام T-102
        { h: 1.72, skin: 0xa06a42, shirt: 0x4a5560, trouser: 0x2a3038, vest: 0xc8d43a, hat: 0xf0efe6,
          pts: [[0.4, -3.6], [4.2, -3.9]], sp: 1.22 },
        // عامل عند باب غرفة التحكم
        { h: 1.79, skin: 0x9a6a46, shirt: 0x39424e, trouser: 0x232a33, vest: 0xe8621c, hat: 0xe0cb3c,
          pts: [[4.8, -8.9], [7.4, -8.2]], sp: 1.0, pose: 'carry', prop: 'crate' },
        // عامل بيشيل كرتونة جانب الرصّات
        { h: 1.69, skin: 0x8a5a38, shirt: 0x455060, trouser: 0x2a3038, vest: 0xc8d43a, hat: 0xe0cb3c,
          pts: [[8.4, -4.6], [9.9, -6.0]], sp: 0.85, pose: 'carry', prop: 'crate' },
        // عامل قريب من طلمبة التغذية
        { h: 1.87, skin: 0xa87850, shirt: 0x3f4a5c, trouser: 0x1f252c, vest: 0xe8621c, hat: 0xf0efe6,
          pts: [[-2.9, -3.4], [-1.5, -3.8]], sp: 1.0, pose: 'valve' }
      ];
      plan.forEach(function (p, i) {
        var g = SallamPeople2.build({ h: p.h, skin: p.skin, shirt: p.shirt, trouser: p.trouser, vest: p.vest, hat: p.hat });
        g.position.set(p.pts[0][0], 0, p.pts[0][1]);
        g.rotation.y = Math.atan2(p.pts[1][0] - p.pts[0][0], p.pts[1][1] - p.pts[0][1]);
        g.traverse(function (n) { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
        scene.add(g);
        if (SallamPeople2.prop && p.prop) SallamPeople2.prop(g, p.prop);
        if (SallamPeople2.pose && p.pose) SallamPeople2.pose(g, p.pose);
        PEOPLE2.push({ g: g, pts: p.pts, i: 1, sp: p.sp, wait: i * 0.35, pose: p.pose });
      });
    })();

    function updatePeople2(dt) {
      PEOPLE2.forEach(function (p) {
        if (p.wait > 0) { p.wait -= dt; SallamPeople2.walk(p.g, dt, p.sp * 0.45, true); if (p.pose) SallamPeople2.pose(p.g, p.pose); return; }
        var tgt = p.pts[p.i % p.pts.length];
        var dx = tgt[0] - p.g.position.x, dz = tgt[1] - p.g.position.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        if (d < 0.08) { p.i++; p.wait = 0.35; return; }
        var step = Math.min(d, p.sp * dt);
        p.g.position.x += dx / d * step;
        p.g.position.z += dz / d * step;
        var want = Math.atan2(dx, dz);
        var diff = ((want - p.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        p.g.rotation.y += diff * Math.min(1, dt * 4);
        SallamPeople2.walk(p.g, dt, p.sp, true);
        if (p.pose) SallamPeople2.pose(p.g, p.pose);
      });
    }

    /* ============ تفاصيل مسكونة: قاذورات وأرض مش نضيفة، دعامات مواسير،
                    كوابل وقنوات، ومعدات على الحيطة اليمين ============ */
    (function inhabited() {
      function M(c, r, m) { return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); }
      var steelG = M(0x7c858f, 0.46, 0.86);
      var cvs = function (w, h, draw) {
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        draw(c.getContext('2d'), w, h);
        var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return t;
      };
      function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

      /* ---------- ١) الأرض: كفرات في ممر الحركة، بقع زيت، قاذورات عند الحيطة ---------- */
      var r1 = rng(31);
      var oilTex = cvs(256, 256, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        for (var i = 0; i < 30; i++) {
          var x = w / 2 + (r1() - 0.5) * w * 0.55, y = h / 2 + (r1() - 0.5) * h * 0.55;
          var r = 8 + r1() * 46;
          var gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, 'rgba(18,15,12,' + (0.26 + r1() * 0.34).toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(22,18,14,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.284); g.fill();
        }
      });
      var r2 = rng(77);
      var trackTex = cvs(512, 256, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        [86, 168].forEach(function (cy) {
          for (var i = 0; i < 60; i++) {
            var x = (i / 60) * w;
            var wob = Math.sin(i * 0.35) * 3;
            g.fillStyle = 'rgba(16,14,12,' + (0.11 + r2() * 0.17).toFixed(3) + ')';
            g.fillRect(x, cy + wob - 11, w / 60 + 1, 22);
          }
          // نقشة الكفر
          for (var k = 0; k < 90; k++) {
            var kx = r2() * w;
            g.fillStyle = 'rgba(9,8,7,' + (0.13 + r2() * 0.20).toFixed(3) + ')';
            g.fillRect(kx, cy - 9 + r2() * 18, 3 + r2() * 9, 2 + r2() * 3);
          }
        });
      });
      var r3 = rng(151);
      var grimeTex = cvs(512, 128, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        var gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, 'rgba(20,18,16,0)');
        gr.addColorStop(0.55, 'rgba(18,16,14,0.30)');
        gr.addColorStop(1, 'rgba(16,14,12,0.62)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (var i = 0; i < 90; i++) {
          var x = r3() * w, y = h - r3() * h * 0.55, r = 3 + r3() * 16;
          var g2 = g.createRadialGradient(x, y, 0, x, y, r);
          g2.addColorStop(0, 'rgba(14,12,10,' + (0.10 + r3() * 0.18).toFixed(3) + ')');
          g2.addColorStop(1, 'rgba(14,12,10,0)');
          g.fillStyle = g2; g.beginPath(); g.arc(x, y, r, 0, 6.284); g.fill();
        }
      });
      function decal(map, w, d, x, z, rz, op) {
        var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
          new THREE.MeshStandardMaterial({ map: map, transparent: true, opacity: op === undefined ? 1 : op,
            roughness: 0.95, metalness: 0, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rz || 0;
        m.position.set(x, 0.009, z);
        m.renderOrder = 3;
        scene.add(m);
        return m;
      }
      // ممر الحركة قدام الخط
      decal(trackTex, 17, 1.7, 3.4, 2.5, 0, 0.85);
      decal(trackTex, 15, 1.6, 6.0, -8.4, Math.PI * 0.5, 0.7);
      decal(trackTex, 13, 1.5, 2.0, -12.2, 0, 0.6);
      // بقع زيت واتساخ تحت المضخات ومسار التعبئة
      decal(oilTex, 1.5, 1.4, X_P1 - 0.35, 0.75, 0.4, 0.9);
      decal(oilTex, 1.2, 1.2, X_P2 + 0.15, 0.85, 2.1, 0.85);
      decal(oilTex, 1.8, 1.6, X_FILL - 1.5, 0.9, 1.0, 0.8);
      decal(oilTex, 1.3, 1.3, X_HX + 0.4, 0.7, 0.2, 0.7);
      decal(oilTex, 2.2, 2.0, -8.2, -11.6, 0.8, 0.75);
      decal(oilTex, 1.6, 1.6, 15.4, -11.2, 1.4, 0.6);
      // قاذورات على طول قاعدة الحيطة الخلفية (أرض + حيطة)
      decal(grimeTex, 44, 1.6, 2, -14.7, Math.PI, 0.9);
      (function wallGrime() {
        var m = new THREE.Mesh(new THREE.PlaneGeometry(44, 1.35),
          new THREE.MeshStandardMaterial({ map: grimeTex, transparent: true, opacity: 0.85,
            roughness: 0.95, metalness: 0, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        m.position.set(2, 0.66, -15.78);
        m.renderOrder = 3;
        scene.add(m);
      })();

      /* ---------- ٢) دعامات المواسير: أرجل من الأرض + كرسي + مسمار U ---------- */
      function pipeSupport(x, y, z, r) {
        var g = new THREE.Group();
        g.position.set(x, 0, z);
        [-0.17, 0.17].forEach(function (dx) {
          var leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, y - 0.07, 0.055), steelG);
          leg.position.set(dx, (y - 0.07) / 2, 0);
          leg.castShadow = true;
          g.add(leg);
          var foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.13), steelG);
          foot.position.set(dx, 0.01, 0);
          g.add(foot);
        });
        var cross = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.07), steelG);
        cross.position.set(0, y - 0.075, 0);
        g.add(cross);
        var saddle = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.018, r + 0.018, 0.09, 12, 1, true), steelG);
        saddle.rotation.z = Math.PI / 2;
        saddle.position.set(0, y - 0.05, 0);
        g.add(saddle);
        var ub = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.008, 6, 14, Math.PI), steelG);
        ub.rotation.y = Math.PI / 2;
        ub.position.set(0, y - 0.01, 0);
        g.add(ub);
        scene.add(g);
      }
      pipeSupport(-4.35, 0.62, 0, 0.12);
      pipeSupport(2.55, 0.62, 0, 0.12);
      pipeSupport(-2.65, 1.5, 0, 0.10);
      pipeSupport(-0.05, 1.0, 0, 0.10);
      pipeSupport(4.05, 1.7, 0, 0.10);
      pipeSupport(4.85, 1.7, 0, 0.10);

      /* ---------- ٣) قنوات وكوابل: نزلات من الصينية على الحيطة + صناديق وصل ---------- */
      var conduit = M(0x8d97a2, 0.42, 0.8);
      var jbMat = M(0x565f68, 0.6, 0.55);
      [-6.2, -1.0, 4.2, 9.4, 14.6].forEach(function (cx) {
        var run = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 4.7, 10), conduit);
        run.position.set(cx, 3.75, -15.45);
        scene.add(run);
        for (var y = 1.5; y < 6.0; y += 1.2) {
          var cl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.09), conduit);
          cl.position.set(cx, y, -15.52);
          scene.add(cl);
        }
        var jb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.16), jbMat);
        jb.position.set(cx, 1.28, -15.44);
        jb.castShadow = true;
        scene.add(jb);
        var jbDoor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.29, 0.012), M(0x6b747d, 0.5, 0.6));
        jbDoor.position.set(cx, 1.28, -15.355);
        scene.add(jbDoor);
      });
      // كابل ملفوف معلّق على الحيطة
      [[12.2, 2.35], [16.4, 2.15], [-9.6, 2.2]].forEach(function (cc) {
        for (var i = 0; i < 3; i++) {
          var coil = new THREE.Mesh(new THREE.TorusGeometry(0.19 - i * 0.012, 0.021, 6, 18),
            M(0x23282e, 0.85, 0.05));
          coil.position.set(cc[0], cc[1] - i * 0.045, -15.42);
          scene.add(coil);
        }
        var hook = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.10), steelG);
        hook.position.set(cc[0], cc[1] + 0.20, -15.60);
        scene.add(hook);
      });

      /* ---------- ٤) الحيطة اليمين: طفاية، بكرة خرطوم، لوحة إعلانات، لوحة كهربا ---------- */
      var redM = M(0x9e1f18, 0.42, 0.25);
      // طفاية حريق + ستاند
      (function extinguisher() {
        var ex = 13.0;
        var body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.52, 16), redM);
        body.position.set(ex, 1.42, -15.50);
        body.castShadow = true;
        scene.add(body);
        var top = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 8, 0, 6.284, 0, 1.3), redM);
        top.position.set(ex, 1.68, -15.50);
        scene.add(top);
        var valve = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.05), M(0x1b1f24, 0.5, 0.6));
        valve.position.set(ex, 1.76, -15.50);
        scene.add(valve);
        var hose = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.30, 8), M(0x14171a, 0.9, 0.05));
        hose.position.set(ex + 0.06, 1.60, -15.44);
        hose.rotation.z = 0.18;
        scene.add(hose);
        var bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.18), steelG);
        bracket.position.set(ex, 1.20, -15.55);
        scene.add(bracket);
        var sign = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.02),
          M(0xb8261c, 0.5, 0.1));
        sign.position.set(ex, 2.12, -15.72);
        scene.add(sign);
        var signFace = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26),
          new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6, metalness: 0 }));
        signFace.position.set(ex, 2.12, -15.705);
        scene.add(signFace);
      })();
      // بكرة خرطوم
      (function hoseReel() {
        var hx2 = 15.2, hy = 1.30;
        var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.22, 22), redM);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(hx2, hy, -15.44);
        disc.castShadow = true;
        scene.add(disc);
        var arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.30), steelG);
        arm.position.set(hx2, hy + 0.26, -15.62);
        scene.add(arm);
        var hoseOut = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.5, 8), M(0x1a1d21, 0.9, 0.05));
        hoseOut.position.set(hx2, hy - 0.28, -15.42);
        scene.add(hoseOut);
      })();
      // لوحة إعلانات: برواز + ورق
      (function noticeboard() {
        var nx = 17.4, ny = 1.62;
        var frame = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.78, 0.04), M(0x3a424a, 0.7, 0.35));
        frame.position.set(nx, ny, -15.70);
        scene.add(frame);
        var face = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.70),
          new THREE.MeshStandardMaterial({ color: 0xd8d3c4, roughness: 0.92, metalness: 0 }));
        face.position.set(nx, ny, -15.675);
        scene.add(face);
        var r4 = rng(913);
        for (var i = 0; i < 5; i++) {
          var pw = 0.16 + r4() * 0.08, ph = 0.20 + r4() * 0.06;
          var paper = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph),
            new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf4f1e8 : 0xe8e4d4, roughness: 0.95, metalness: 0 }));
          paper.position.set(nx - 0.40 + (i % 3) * 0.34 + r4() * 0.04, ny + 0.16 - Math.floor(i / 3) * 0.26, -15.672);
          scene.add(paper);
        }
      })();
      // لوحة كهربا على الحيطة
      (function panel() {
        var px = 11.0;
        var cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.20), M(0x4d565f, 0.55, 0.6));
        cab.position.set(px, 1.55, -15.55);
        cab.castShadow = true;
        scene.add(cab);
        var door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.86, 0.014), M(0x59636d, 0.5, 0.6));
        door.position.set(px, 1.55, -15.44);
        scene.add(door);
        var lamp4 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0x53e08a }));
        lamp4.position.set(px + 0.20, 1.92, -15.43);
        scene.add(lamp4);
        var handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), steelG);
        handle.position.set(px - 0.23, 1.55, -15.42);
        scene.add(handle);
      })();
    })();

    /* ------------------------------- الحركة ------------------------------ */
    var COOL = new THREE.Color(0x0f74c4);
    var WARM = new THREE.Color(0xe08a1e);
    var tmpCol = new THREE.Color();
    function tint(temp) {
      var k = Math.max(0, Math.min(1, (temp - 28) / 10));   // ٢٨° أزرق → ٣٨° دافي
      tmpCol.copy(COOL).lerp(WARM, k);
      return tmpCol;
    }
    function tintInto(mat, temp, glow) {          // لون + إضاءة ذاتية بنفس الحرارة
      var c = tint(temp);
      mat.color.copy(c);
      if (mat.emissive) mat.emissive.copy(c).multiplyScalar(glow);
      return c;
    }

    var st = {
      t1: 0.7, t2: 0.1, t1Temp: 25, t2Temp: 25,
      q1: 0, q2: 0, fillQ: 0, p1: 0, hxOut: 25,
      pump1: false, pump2: false, heater: false, fillValve: false, conv: false,
      feedValve: false, bottles: [], trips: {}, alarms: {}
    };
    var t1Smooth = 0.7, t2Smooth = 0.1, pressSmooth = 0, hxSmooth = 25;
    var imp1 = 0, imp2 = 0, fan1 = 0, fan2 = 0;
    var frames = 0;

    function update(snap) {
      if (!snap || !snap.line) return;
      var L = snap.line;
      st.t1 = L.t1.level; st.t1Temp = L.t1.temp;
      st.t2 = L.t2.level; st.t2Temp = L.t2.temp;
      st.q1 = L.p1.q; st.q2 = L.p2.q; st.fillQ = L.p2.fillQ || 0;
      st.p1 = L.p1.pressure;
      st.hxOut = L.hx.tOut;
      st.pump1 = !!L.p1.on; st.pump2 = !!L.p2.on;
      st.heater = !!L.hx.heater;
      st.fillValve = !!L.filler.valve;
      st.conv = !!L.filler.conveyor;
      st.feedValve = !!L.feed.valve;
      st.bottles = L.filler.bottles || [];
      st.trips = L.trips || {};
      st.alarms = L.alarms || {};
    }


    /* ---------------- كثافة الصالة: تفاصيل بتخلي المكان مصنع حقيقي ---------------- */
    (function dressHall() {
      var mSteel = new THREE.MeshStandardMaterial({ color: 0x3d444c, roughness: 0.55, metalness: 0.7 });
      var mDark = new THREE.MeshStandardMaterial({ color: 0x22282e, roughness: 0.82, metalness: 0.3 });
      var mWood = new THREE.MeshStandardMaterial({ color: 0x7b5b37, roughness: 0.92, metalness: 0.03 });
      var mCard = new THREE.MeshStandardMaterial({ color: 0xb28a56, roughness: 0.94, metalness: 0.02 });
      var mPaint = new THREE.MeshStandardMaterial({ color: 0x3a3527, roughness: 0.94, metalness: 0.03 });
      var mRub = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.96, metalness: 0.04 });
      var mRed = new THREE.MeshStandardMaterial({ color: 0x8c2a1e, roughness: 0.68, metalness: 0.2 });
      var mBlue = new THREE.MeshStandardMaterial({ color: 0x2c4a63, roughness: 0.7, metalness: 0.25 });
      var mGreen = new THREE.MeshStandardMaterial({ color: 0x2f5a3c, roughness: 0.72, metalness: 0.2 });

      function box(w, h, d, mat) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); }
      function cyl(r, h, mat, seg) { return new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 14), mat); }
      function put(g, x, y, z, ry) {
        g.position.set(x, y, z);
        if (ry) g.rotation.y = ry;
        g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        scene.add(g);
        return g;
      }
      function paint(w, d, x, z, mat, ry) {
        var m = box(w, 0.012, d, mat);
        m.position.set(x, 0.006, z);
        if (ry) m.rotation.y = ry;
        m.receiveShadow = true;
        scene.add(m);
        return m;
      }

      // خطوط المشي والتحذير على الأرض
      paint(12.0, 0.09, 2.0, 2.55, mPaint);
      paint(12.0, 0.09, 2.0, 2.95, mPaint);
      paint(0.09, 1.4, -3.9, -0.4, mPaint);
      paint(0.09, 1.4, 10.2, -0.4, mPaint);
      paint(0.09, 3.6, 6.4, 1.6, mPaint);

      // منصات نقالة + كراتين
      function pallet(x, z, ry, tiers) {
        var g = new THREE.Group();
        for (var i = 0; i < 5; i++) {
          var pl = box(1.18, 0.045, 0.16, mWood);
          pl.position.set(0, 0.09, -0.44 + i * 0.22);
          g.add(pl);
        }
        var deck = box(1.24, 0.05, 1.0, mWood);
        deck.position.y = 0.135;
        g.add(deck);
        for (var t = 0; t < (tiers || 2); t++) {
          var n = 0;
          for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
            var c = box(0.56, 0.42, 0.44, mCard);
            c.position.set(-0.3 + a * 0.6, 0.36 + t * 0.45, -0.22 + b * 0.46);
            c.rotation.y = (n++ % 2 ? 0.03 : -0.02);
            g.add(c);
          }
        }
        return put(g, x, 0, z, ry);
      }
      pallet(11.9, 1.35, 0.16, 2);
      pallet(13.4, 1.55, -0.22, 3);
      pallet(12.6, 3.05, 0.5, 1);
      pallet(-6.4, -6.3, 0.1, 2);

      // براميل
      function drums(x, z, n, mat) {
        var g = new THREE.Group();
        for (var i = 0; i < n; i++) {
          var d = cyl(0.29, 0.88, mat || mBlue, 16);
          d.position.set((i % 3) * 0.63, 0.44, -Math.floor(i / 3) * 0.63);
          var ring = cyl(0.305, 0.045, mSteel, 16);
          ring.position.set(d.position.x, 0.62, d.position.z);
          g.add(d); g.add(ring);
        }
        return put(g, x, 0, z, 0);
      }
      drums(-7.4, 2.1, 4, mBlue);
      drums(-7.2, 0.5, 3, mGreen);
      drums(15.2, -3.4, 5, mBlue);

      // عربة صيانة + علبة عِدَد
      (function trolley() {
        var g = new THREE.Group();
        var top = box(1.0, 0.06, 0.62, mRed); top.position.y = 0.86; g.add(top);
        var mid = box(0.94, 0.05, 0.56, mRed); mid.position.y = 0.45; g.add(mid);
        for (var i = 0; i < 4; i++) {
          var leg = box(0.05, 0.86, 0.05, mSteel);
          leg.position.set(i < 2 ? -0.44 : 0.44, 0.43, i % 2 ? -0.26 : 0.26);
          g.add(leg);
        }
        var tray = box(0.46, 0.12, 0.3, mDark); tray.position.set(-0.2, 0.95, 0); g.add(tray);
        var can = cyl(0.09, 0.22, mPaint, 10); can.position.set(0.3, 0.99, 0.06); g.add(can);
        for (var w = 0; w < 4; w++) {
          var wh = cyl(0.075, 0.05, mRub, 10);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(w < 2 ? -0.38 : 0.38, 0.075, w % 2 ? -0.26 : 0.26);
          g.add(wh);
        }
        put(g, 11.9, 0, 4.3, -0.9);
      })();

      // كابلات ملقاة على الأرض + بكرة
      (function cables() {
        var g = new THREE.Group();
        for (var i = 0; i < 3; i++) {
          var c = new THREE.Mesh(new THREE.TorusGeometry(0.42 - i * 0.09, 0.035, 6, 20, Math.PI * 1.7), mRub);
          c.rotation.x = -Math.PI / 2;
          c.position.set(0, 0.04 + i * 0.02, 0);
          g.add(c);
        }
        var reel = cyl(0.42, 0.34, mDark, 14); reel.rotation.x = Math.PI / 2; reel.position.set(1.5, 0.42, 0.2);
        g.add(reel);
        put(g, 9.4, 0, 4.1, 0.3);
      })();

      // مخارج كهربا على الحيطة + كابينة تحكم جانبية
      (function cabinets() {
        var g = new THREE.Group();
        var body = box(2.2, 2.0, 0.5, mDark); body.position.set(0, 1.0, 0); g.add(body);
        var door = box(1.0, 1.85, 0.05, mSteel); door.position.set(-0.52, 1.0, 0.27); g.add(door);
        var door2 = box(1.0, 1.85, 0.05, mSteel); door2.position.set(0.52, 1.0, 0.27); g.add(door2);
        var led = box(0.06, 0.06, 0.02, mPaint); led.position.set(-0.15, 1.55, 0.31); g.add(led);
        put(g, -4.6, 0, -13.4, 0.05);
      })();

      // لوحة إعلانات صغيرة + طفاية حريق
      (function wallBits() {
        var sign = box(1.3, 0.5, 0.04, mPaint); sign.position.set(5.6, 2.5, -15.75);
        scene.add(sign);
        var ext = cyl(0.11, 0.52, mRed, 12); ext.position.set(8.6, 1.15, -15.7);
        ext.castShadow = true; scene.add(ext);
        var brk = box(0.06, 0.3, 0.2, mDark); brk.position.set(8.6, 1.15, -15.85); scene.add(brk);
      })();

      // صينية كابلات معلّقة فوق الخط
      (function overhead() {
        var g = new THREE.Group();
        var tray = box(19, 0.06, 0.4, mSteel); tray.position.set(3.2, 4.35, -2.6); g.add(tray);
        for (var i = 0; i < 3; i++) {
          var cb = cyl(0.05, 18.6, mRub, 8);
          cb.rotation.z = Math.PI / 2;
          cb.position.set(3.2, 4.4, -2.72 + i * 0.13);
          g.add(cb);
        }
        for (var x = -5.5; x < 12; x += 3.2) {
          var rod = box(0.05, 1.3, 0.05, mSteel); rod.position.set(x, 5.0, -2.6); g.add(rod);
        }
        put(g, 0, 0, 0, 0);
      })();

      // مساحة عمل: طربيزة ورشة صغيرة على الشمال
      (function bench() {
        var g = new THREE.Group();
        var top = box(2.4, 0.08, 0.8, mWood); top.position.y = 0.9; g.add(top);
        for (var i = 0; i < 4; i++) {
          var leg = box(0.08, 0.9, 0.08, mSteel);
          leg.position.set(i < 2 ? -1.1 : 1.1, 0.45, i % 2 ? -0.32 : 0.32);
          g.add(leg);
        }
        var vise = box(0.22, 0.2, 0.18, mSteel); vise.position.set(-0.9, 1.04, 0.1); g.add(vise);
        put(g, -7.6, 0, -9.6, 0.18);
      })();
    })();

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
          m.normalMap = TEX.metalN;
          m.normalScale.set(0.018, 0.018);
          m.roughness = 0.19;
          m.metalness = 1.0;
          m.envMapIntensity = 1.35;
          m.needsUpdate = true;
        });
      });
    })();

    /* دمج كل الهندسة الساكنة في المشهد + خبز الإضاءة المحيطة في ألوان الرؤوس */
    collectAOBoxes(scene);
    bakeStatic(scene, DYN);
    (function () {
      var t0 = (root.performance || Date).now();
      buildAOGrid();
      // الخبز على الأرض بس: هي السطح اللي بيبان عليه ظل التلامس،
      // والأجسام المنحنية بتخبز نفسها وتطلع خطوط — فبنسيبها للـAO الحقيقي.
      var merged = [];
      scene.traverse(function (o) {
        if (!o.isMesh || !o.userData.bakedAO) return;
        var bb = new THREE.Box3().setFromObject(o);
        var sz = bb.getSize(new THREE.Vector3());
        if (sz.y < 0.35 && sz.x > 12 && sz.z > 8) merged.push(o);   // الأرض
      });
      bakeVertexAO(merged, 1.2);
      AO_BAKE_MS = Math.round((root.performance || Date).now() - t0);
      AO_BAKE_MESHES = merged.length;
    })();

    /* ---------------- عدسة: tilt-shift + تدريج لوني (photographic pass) ---------------- */
    var POST = {
      on: true, focus: 0.455, band: 0.075, falloff: 0.19, falloffB: 0.40, amount: 0, exposure: 1,
      sat: 1.16, contrast: 1.10, warm: 0.0, vig: 0.0, grain: 0.0,
      ao: true, aoStr: 1.0, aoRadius: 0.55, aoBias: 0.035, aoDebug: false, aoDiv: 2
    };
    var rtScene = null, rtHalf = null, postScene = null, postCam = null,
        matH = null, matV = null, postQuad = null,
        rtAO = null, rtAOc = null, matND = null, matAO = null, aoQuad = null, aoScene = null;

    var POST_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

    var POST_FS = [
      'uniform sampler2D tDiffuse;',
      'uniform vec2 uTexel;',
      'uniform vec2 uDir;',
      'uniform float uFocus, uBand, uFalloff, uFalloffB, uAmount;',
      'uniform float uGrade, uSat, uContrast, uWarm, uVig, uGrain, uTime, uExposure;',
      'uniform sampler2D tAO;',
      'uniform float uAOStr;',
      'uniform vec2 uAOTexel;',
      'varying vec2 vUv;',
      'void main(){',
      '  float below = step(vUv.y, uFocus);',
      '  float d = abs(vUv.y - uFocus);',
      '  float fall = mix(uFalloff, uFalloffB, below);',
      '  float coc = smoothstep(uBand, uBand + fall, d);',
      '  float r = coc * uAmount;',
      '  vec4 sum = vec4(0.0); float wsum = 0.0;',
      '  for (int i = -4; i <= 4; i++) {',
      '    float fi = float(i);',
      '    float w = exp(-fi * fi / 8.0);',
      '    sum += texture2D(tDiffuse, vUv + uDir * uTexel * r * fi * 0.25) * w;',
      '    wsum += w;',
      '  }',
      '  vec4 c = sum / wsum;',
      '  if (uGrade > 0.5) {',
      '    c.rgb *= uExposure;',
      '    vec3 lin = max(c.rgb, 0.0);',
      '    vec3 col = mix(lin * 12.92, 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), lin));',
      '    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));',
      '    col = mix(vec3(l), col, uSat);',
      '    col = (col - 0.5) * uContrast + 0.5;',
      '    col *= vec3(1.0 + uWarm, 1.0, 1.0 - uWarm * 0.75);',
      '    vec2 q = vUv - vec2(0.5, 0.5);',
      '    if (uAOStr > 0.001) {',
      '      float a = texture2D(tAO, vUv + uAOTexel * vec2(-1.0, -1.0)).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2( 0.0, -1.0)).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2( 1.0, -1.0)).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2(-1.0,  0.0)).r',
      '              + texture2D(tAO, vUv).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2( 1.0,  0.0)).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2(-1.0,  1.0)).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2( 0.0,  1.0)).r',
      '              + texture2D(tAO, vUv + uAOTexel * vec2( 1.0,  1.0)).r;',
      '      a /= 9.0;',
      '      if (uAOStr > 1.5) { gl_FragColor = vec4(vec3(a), 1.0); return; }',
      '      col *= mix(1.0, a, uAOStr);',
      '    }',
      '    col *= 1.0 - uVig * dot(q, q) * 1.7;',
      '    float g = fract(sin(dot(vUv * vec2(12.9898, 78.233) + uTime, vec2(1.0))) * 43758.5453);',
      '    col += (g - 0.5) * uGrain;',
      '    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
      '  } else {',
      '    gl_FragColor = c;',
      '  }',
      '}'
    ].join('\n');

    /* ---------------- إضاءة محيطة بالفضاء الشاشي (SSAO) ---------------- */
    var ND_VS = [
      'varying vec3 vNv;',
      'varying float vZ;',
      'void main(){',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vNv = normalize(normalMatrix * normal);',
      '  vZ = -mv.z;',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n');

    var ND_FS = [
      'varying vec3 vNv;',
      'varying float vZ;',
      'void main(){',
      '  float d = clamp(vZ / 64.0, 0.0, 1.0);',
      '  float q = d * 255.0;',
      '  float hi = floor(q) / 255.0;',
      '  float lo = q - floor(q);',
      '  gl_FragColor = vec4(hi, lo, vNv.xy * 0.5 + 0.5);',
      '}'
    ].join('\n');

    var AO_FS = [
      'uniform sampler2D tND;',
      'uniform vec2 uTexel;',
      'uniform float uTanHalf, uAspect, uRadius, uBias, uStr;',
      'varying vec2 vUv;',
      'void main(){',
      '  vec4 s = texture2D(tND, vUv);',
      '  float d = s.r + s.g / 255.0;',
      '  if (d <= 0.0005 || d >= 0.9995) { gl_FragColor = vec4(1.0); return; }',
      '  float z = d * 64.0;',
      '  vec3 n = vec3(s.b * 2.0 - 1.0, s.a * 2.0 - 1.0, 0.0);',
      '  n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));',
      '  vec3 pos = vec3((vUv.x * 2.0 - 1.0) * uTanHalf * uAspect * z,',
      '                  (vUv.y * 2.0 - 1.0) * uTanHalf * z, -z);',
      '  float ang = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;',
      '  vec3 rnd = vec3(cos(ang), sin(ang), 0.0);',
      '  vec3 t = normalize(rnd - n * dot(rnd, n) + vec3(0.0001));',
      '  vec3 b = cross(n, t);',
      '  float occ = 0.0;',
      '  for (int i = 0; i < 12; i++) {',
      '    float fi = float(i);',
      '    float a = fi * 2.3999632 + ang;',
      '    float rr = uRadius * sqrt((fi + 0.6) / 12.0);',
      '    vec3 dir = normalize(t * cos(a) + b * sin(a) + n * 0.62);',
      '    vec3 sp = pos + dir * rr;',
      '    float sz = -sp.z;',
      '    if (sz < 0.05) continue;',
      '    vec2 suv = vec2(sp.x / (sz * uTanHalf * uAspect), sp.y / (sz * uTanHalf)) * 0.5 + 0.5;',
      '    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;',
      '    vec4 t2 = texture2D(tND, suv);',
      '    float sd = t2.r + t2.g / 255.0;',
      '    float ssz = sd * 64.0;',
      '    if (sd >= 0.9995) continue;',
      '    float diff = z - ssz;',
      '    if (diff > uBias && diff < uRadius * 3.0) {',
      '      occ += clamp(1.0 - diff / (uRadius * 3.0), 0.0, 1.0);',
      '    }',
      '  }',
      '  float ao = 1.0 - uStr * (occ / 12.0);',
      '  gl_FragColor = vec4(clamp(ao, 0.0, 1.0));',
      '}'
    ].join('\n');

    function postUniforms(isGrade) {
      return {
        tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) },
        uDir: { value: new THREE.Vector2(1, 0) },
        uFocus: { value: POST.focus }, uBand: { value: POST.band },
        uFalloff: { value: POST.falloff }, uFalloffB: { value: POST.falloffB }, uAmount: { value: POST.amount },
        uGrade: { value: isGrade ? 1 : 0 }, uSat: { value: POST.sat },
        uContrast: { value: POST.contrast }, uWarm: { value: POST.warm },
        uVig: { value: POST.vig }, uGrain: { value: POST.grain }, uTime: { value: 0 },
        uExposure: { value: POST.exposure == null ? 1 : POST.exposure },
        tAO: { value: null }, uAOStr: { value: 0 },
        uAOTexel: { value: new THREE.Vector2(1 / 550, 1 / 450) }
      };
    }

    function initPost() {
      try {
        var pr = renderer.getPixelRatio();
        var w = Math.max(4, Math.floor((host.clientWidth || 900) * pr));
        var hh = Math.max(4, Math.floor((host.clientHeight || 520) * pr));
        var o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
                  format: THREE.RGBAFormat, stencilBuffer: false, depthBuffer: true };
        if (rtScene) { rtScene.dispose(); rtHalf.dispose(); }
        rtScene = new THREE.WebGLRenderTarget(w, hh, o);
        rtHalf = new THREE.WebGLRenderTarget(Math.max(4, w >> 1), Math.max(4, hh >> 1), o);
        rtScene.texture.encoding = THREE.LinearEncoding;
        rtHalf.texture.encoding = THREE.LinearEncoding;
        if (rtAO) { rtAO.dispose(); rtAOc.dispose(); }
        var aoo = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
                    format: THREE.RGBAFormat, stencilBuffer: false, depthBuffer: true };
        var ad = Math.max(1, POST.aoDiv | 0 || 2);
        rtAO = new THREE.WebGLRenderTarget(Math.max(4, Math.floor(w / ad)), Math.max(4, Math.floor(hh / ad)), aoo);
        rtAOc = new THREE.WebGLRenderTarget(Math.max(4, Math.floor(w / ad)), Math.max(4, Math.floor(hh / ad)), aoo);
        rtAO.texture.encoding = THREE.LinearEncoding;
        rtAOc.texture.encoding = THREE.LinearEncoding;
        if (!postScene) {
          postScene = new THREE.Scene();
          postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
          matH = new THREE.ShaderMaterial({ uniforms: postUniforms(false), vertexShader: POST_VS,
            fragmentShader: POST_FS, depthTest: false, depthWrite: false });
          matV = new THREE.ShaderMaterial({ uniforms: postUniforms(true), vertexShader: POST_VS,
            fragmentShader: POST_FS, depthTest: false, depthWrite: false });
          matND = new THREE.ShaderMaterial({ vertexShader: ND_VS, fragmentShader: ND_FS,
            uniforms: {}, side: THREE.DoubleSide });
          matAO = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: AO_FS,
            depthTest: false, depthWrite: false,
            uniforms: { tND: { value: null }, uTexel: { value: new THREE.Vector2(1 / 550, 1 / 450) },
              uTanHalf: { value: 0.5 }, uAspect: { value: 1.0 }, uRadius: { value: POST.aoRadius },
              uBias: { value: POST.aoBias }, uStr: { value: POST.aoStr } } });
          aoQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matAO);
          aoQuad.frustumCulled = false;
          aoScene = new THREE.Scene();
          aoScene.add(aoQuad);
          postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matH);
          postQuad.frustumCulled = false;
          postScene.add(postQuad);
        }
        POST.on = true;
        try { root.__aoDbg = { mat: matAO, nd: matND, rt: rtAOc, rtND: rtAO, scene: aoScene, quad: aoQuad, r: renderer, cam: postCam }; } catch (e) {}
        return true;
      } catch (e) {
        POST.on = false;
        return false;
      }
    }

    function postSync() {
      var sc = POST.amount * ((rtScene.width || 1100) / 1100);
      [matH, matV].forEach(function (m) {
        m.uniforms.uFocus.value = POST.focus;
        m.uniforms.uBand.value = POST.band;
        m.uniforms.uFalloff.value = POST.falloff;
        m.uniforms.uFalloffB.value = POST.falloffB;
        m.uniforms.uAmount.value = sc;
        m.uniforms.uSat.value = POST.sat;
        m.uniforms.uContrast.value = POST.contrast;
        m.uniforms.uWarm.value = POST.warm;
        m.uniforms.uVig.value = POST.vig;
        m.uniforms.uGrain.value = POST.grain;
        m.uniforms.uExposure.value = POST.exposure == null ? 1 : POST.exposure;
        m.uniforms.uTime.value = (frames % 1000) * 0.37;
      });
    }

    var _clearCol = new THREE.Color(0x000000);

    var lastInfo = { calls: 0, tris: 0 };

    function renderAO() {
      root.__aoCalls = (root.__aoCalls || 0) + 1;
      renderer.getClearColor(_clearCol);
      var _clearA = renderer.getClearAlpha();
      scene.overrideMaterial = matND;
      renderer.setRenderTarget(rtAO);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      renderer.setClearColor(_clearCol, _clearA);
      matAO.uniforms.tND.value = rtAO.texture;
      matAO.uniforms.uTexel.value.set(1 / rtAO.width, 1 / rtAO.height);
      matAO.uniforms.uTanHalf.value = Math.tan(camera.fov * Math.PI / 360);
      matAO.uniforms.uAspect.value = camera.aspect;
      matAO.uniforms.uRadius.value = POST.aoRadius;
      matAO.uniforms.uBias.value = POST.aoBias;
      matAO.uniforms.uStr.value = POST.aoStr;
      renderer.setRenderTarget(rtAOc);
      renderer.render(aoScene, postCam);
      renderer.setRenderTarget(null);
    }

    function renderPost() {
      postSync();
      renderer.setRenderTarget(rtScene);
      renderer.render(scene, camera);
      lastInfo = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      if (POST.ao) renderAO();
      renderer.setRenderTarget(rtHalf);
      postQuad.material = matH;
      matH.uniforms.tDiffuse.value = rtScene.texture;
      matH.uniforms.uTexel.value.set(1 / rtScene.width, 1 / rtScene.height);
      matH.uniforms.uDir.value.set(1, 0);
      renderer.render(postScene, postCam);
      renderer.setRenderTarget(null);
      postQuad.material = matV;
      matV.uniforms.tDiffuse.value = rtHalf.texture;
      matV.uniforms.uTexel.value.set(1 / rtHalf.width, 1 / rtHalf.height);
      matV.uniforms.tAO.value = POST.ao ? rtAOc.texture : null;
      matV.uniforms.uAOStr.value = POST.ao ? (POST.aoDebug ? 2.0 : 1.0) : 0.0;
      matV.uniforms.uAOTexel.value.set(1 / rtAOc.width, 1 / rtAOc.height);
      matV.uniforms.uDir.value.set(0, 1);
      renderer.render(postScene, postCam);
    }

    /* ---------------- جودة تلقائية: الصفحة لازم تجري على موبايل متوسط ---------------- */
    var QUALITY = {
      level: 0,
      auto: true,
      levels: [
        { name: 'full',  dpr: 2,    ao: true,  aoDiv: 2, shadow: 1024, grain: 0, postAmount: 0 },
        { name: 'high',  dpr: 1.5,  ao: true,  aoDiv: 2, shadow: 1024, grain: 0, postAmount: 0 },
        { name: 'mid',   dpr: 1.25, ao: false, aoDiv: 3, shadow: 768,  grain: 0,     postAmount: 0 },
        { name: 'low',   dpr: 1,    ao: false, aoDiv: 3, shadow: 512,  grain: 0,     postAmount: 0 }
      ],
      applied: -1,
      samples: 0,
      acc: 0,
      warm: 0
    };

    function applyQuality(level) {
      var L = QUALITY.levels[Math.max(0, Math.min(QUALITY.levels.length - 1, level | 0))];
      QUALITY.level = Math.max(0, Math.min(QUALITY.levels.length - 1, level | 0));
      QUALITY.applied = QUALITY.level;
      var dpr = Math.min(root.devicePixelRatio || 1, L.dpr);
      renderer.setPixelRatio(Math.max(0.5, dpr));
      renderer.setSize(host.clientWidth || 900, host.clientHeight || 520, false);
      POST.ao = L.ao;
      POST.aoDiv = L.aoDiv;
      POST.grain = L.grain;
      POST.amount = L.postAmount;
      if (key.shadow.mapSize.x !== L.shadow) {
        key.shadow.mapSize.set(L.shadow, L.shadow);
        if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
      }
      if (POST.on) initPost();
      QUALITY.samples = 0; QUALITY.acc = 0;
      return L.name;
    }

    function qualityTick(dt) {
      if (!QUALITY.auto) return;
      QUALITY.warm += dt;
      if (QUALITY.warm < 1.5) return;
      QUALITY.samples++;
      QUALITY.acc += dt;
      if (QUALITY.samples < 45) return;
      var avg = QUALITY.acc / QUALITY.samples;
      QUALITY.samples = 0; QUALITY.acc = 0;
      var fps = 1 / Math.max(0.0001, avg);
      if (fps < 26 && QUALITY.level < QUALITY.levels.length - 1) applyQuality(QUALITY.level + 1);
      else if (fps > 55 && QUALITY.level > 0) applyQuality(QUALITY.level - 1);
    }

    var clock = new THREE.Clock();
    var CAMMOVE = null;

    function stepDolly(dt) {
      if (!CAMMOVE) return;
      CAMMOVE.t += dt;
      var k = Math.min(1, CAMMOVE.t / CAMMOVE.dur);
      var e = k * k * (3 - 2 * k);
      var a = CAMMOVE.a, b = CAMMOVE.b;
      var L = function (i) { return a[i] + (b[i] - a[i]) * e; };
      var v = VIEWS.__free || (VIEWS.__free = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45 });
      viewName = '__free';
      v.pos.set(L(0), L(1), L(2));
      v.target.set(L(3), L(4), L(5));
      v.fov = L(6);
      if (a.length > 7 && b.length > 7) POST.focus = L(7);
      applyView();
      if (k >= 1) CAMMOVE = null;
    }

    function frame() {
      var dt = Math.min(clock.getDelta(), 0.1);
      frames++;
      qualityTick(dt);
      stepDolly(dt);
      updateWorkers(dt);
      updatePeople2(dt);
      if (window.SallamPeople && SHOW_PEOPLE) SallamPeople.update(dt);

      // خزان التغذية
      t1Smooth += (st.t1 - t1Smooth) * Math.min(1, dt * 8);
      var h1 = Math.max(0.001, Math.min(1, t1Smooth / PROC_H) * T_H);
      tank1.liquid.scale.y = h1;
      tank1.sight.scale.y = h1;
      tank1.surface.position.y = 0.26 + h1;
      tank1.waterline.position.y = 0.26 + h1;
      var pct1 = t1Smooth / PROC_H;
      tank1.liqMat.color.setHex(pct1 < 0.12 ? 0xc98a12 : 0x1168b4);
      tank1.surfMat.color.setHex(pct1 < 0.12 ? 0xe0a832 : 0x59b6ef);
      tank1.glow.position.y = 0.3 + h1 * 0.8;
      tank1.glow.color.setHex(pct1 < 0.12 ? 0xffa02a : 0x4fb4ff);

      // خزان المنتج: لونه بيقلب دافي مع الحرارة
      t2Smooth += (st.t2 - t2Smooth) * Math.min(1, dt * 8);
      var h2 = Math.max(0.001, Math.min(1, t2Smooth / PROC_H) * T_H);
      tank2.liquid.scale.y = h2;
      tank2.sight.scale.y = h2;
      tank2.surface.position.y = 0.26 + h2;
      tank2.waterline.position.y = 0.26 + h2;
      var hot2 = Math.max(0, Math.min(1, (st.t2Temp - 30) / 20));
      tintInto(tank2.liqMat, st.t2Temp, 0.55);
      tintInto(tank2.surfMat, st.t2Temp + 6, 0.8);
      tank2.glow.position.y = 0.3 + h2 * 0.8;
      tank2.glow.color.copy(tint(st.t2Temp + 14));

      // المضخات
      imp1 += dt * (st.q1 / 44) * 24;
      pump1.impeller.rotation.z = imp1;
      fan1 += dt * (st.pump1 ? 20 : 0);
      pump1.fanBlades.rotation.x = fan1;
      imp2 += dt * (st.q2 / 34) * 24;
      pump2.impeller.rotation.z = imp2;
      fan2 += dt * (st.pump2 ? 20 : 0);
      pump2.fanBlades.rotation.x = fan2;

      // ضغط P-101
      pressSmooth += (st.p1 - pressSmooth) * Math.min(1, dt * 9);
      var a = (-225 + (Math.min(8, pressSmooth) / 8) * 270) * Math.PI / 180;
      needle.rotation.z = -a - Math.PI / 2;

      // حرارة المبادل
      hxSmooth += (st.hxOut - hxSmooth) * Math.min(1, dt * 6);
      var ta = (-225 + (Math.max(0, Math.min(120, hxSmooth)) / 120) * 270) * Math.PI / 180;
      hxNeedle.rotation.z = -ta - Math.PI / 2;
      var hot = Math.max(0, Math.min(1, (st.hxOut - 30) / 20));
      hxMat.emissive.setHex(0xff6a1a);
      hxMat.emissiveIntensity = st.heater ? 0.25 + hot * 0.9 : 0.02;

      // الصمامات
      vFeed.rotation.y += ((st.feedValve ? Math.PI / 2 : 0) - vFeed.rotation.y) * Math.min(1, dt * 9);
      vFeed.material.color.setHex(st.feedValve ? 0x37d67a : 0xd94b3a);
      vDisch.rotation.y += ((st.pump1 ? Math.PI / 2 : 0) - vDisch.rotation.y) * Math.min(1, dt * 9);
      vDisch.material.color.setHex(st.pump1 ? 0x37d67a : 0xd94b3a);

      // تيار التعبئة
      tintInto(fillMat, st.t2Temp, 0.75);
      tintInto(streamMat, st.t2Temp + 6, 1.1);
      var filling = st.fillValve && st.fillQ > 0.2;
      stream.visible = filling;
      if (filling) {
        stream.scale.y = 1 + Math.sin(performance.now() / 90) * 0.08;
        headLamp.material.emissiveIntensity = 2.2;
      } else {
        headLamp.material.emissiveIntensity = 0.05;
      }

      // العبوات: بتتحرك مع لقطة السير
      for (var i = 0; i < bottles.length; i++) {
        var b = bottles[i];
        var src = st.bottles[i];
        if (!src || !src.present) { b.group.visible = false; continue; }
        b.group.visible = true;
        var targetX = -1.2 + i * 0.44;
        b.group.position.x += (targetX - b.group.position.x) * Math.min(1, dt * 12);
        var f = Math.max(0, Math.min(1, src.fill || 0));
        b.inner.scale.y = Math.max(0.001, f * 0.42);
      }

      // شموس الإنذار
      var red = !!(st.trips && st.trips.any);
      var amber = !!(st.alarms && (st.alarms.lowT1 || st.alarms.highT1 || st.alarms.lowT2 || st.alarms.highT2 || st.alarms.spill));
      bGreen.emissiveIntensity = (st.pump1 || st.pump2) ? 0.55 : 0.02;
      bAmber.emissiveIntensity = amber ? 0.7 : 0.02;
      bRed.emissiveIntensity = red ? 0.85 : 0.02;
      halos[0].opacity = (st.pump1 || st.pump2) ? 0.34 : 0;
      halos[1].opacity = amber ? 0.4 : 0;
      halos[2].opacity = red ? 0.46 : 0;
      beaconLight.intensity = red ? 2.4 : (amber ? 1.6 : 0);
      beaconLight.color.setHex(red ? 0xff3b3b : 0xffb02e);

      if (controls) controls.update();
      if (POST.on && rtScene) renderPost();
      else renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }

    function resize() {
      var w = host.clientWidth || 900;
      var hh = host.clientHeight || 520;
      renderer.setSize(w, hh);
      camera.aspect = w / hh;
      camera.updateProjectionMatrix();
      if (POST.on) initPost();
    }
    initPost();
    resize();
    // على الموبايل ابدأ من مستوى أقل من أول لحظة، والقياس يرفعه لو الجهاز قادر
    // الموبايل: AO مخبوز على الأرض، من غير pass نورمال/عمق خالص، DPR 1.25 وظل 768
    if ((root.matchMedia && root.matchMedia('(pointer: coarse)').matches) || (root.innerWidth || 1200) < 820) {
      applyQuality(2);
    }
    if (root.ResizeObserver) new ResizeObserver(resize).observe(host);
    else root.addEventListener('resize', resize);

    requestAnimationFrame(frame);

    return {
      update: update,
      resize: resize,
      camera: camera,
      scene: scene,
      state: st,
      resetView: function () { applyView(); },
      setView: function (name) {
        viewName = (name === 'close' || name === 'medium') ? name : 'wide';
        // One band height for every shot: raising it on the close shot (tried at 0.575)
        // pushed the bottles out of focus, and the bottles are the hero of that shot.
        POST.focus = viewName === 'close' ? 0.425 : 0.455;
        applyView(); return viewName;
      },
      setPost: function (o) {
        if (!o) return POST;
        Object.keys(o).forEach(function (k) { if (k in POST) POST[k] = o[k]; });
        if (o.on && !rtScene) initPost();
        return POST;
      },
      quality: function (level) {
        if (level === undefined) return { level: QUALITY.level, name: QUALITY.levels[QUALITY.level].name, auto: QUALITY.auto };
        if (level === 'auto') { QUALITY.auto = true; return 'auto'; }
        QUALITY.auto = false;
        return applyQuality(level);
      },
      info: function () {
        return { calls: lastInfo.calls, tris: lastInfo.tris,
                 bakeMs: AO_BAKE_MS, bakedMeshes: AO_BAKE_MESHES, boxes: AO_BOXES.length,
                 textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
                 dpr: renderer.getPixelRatio(), size: [renderer.domElement.width, renderer.domElement.height],
                 aoDiv: POST.aoDiv, ao: POST.ao, shadows: key.shadow.mapSize.x };
      },
      setQuality: function (r) {
        renderer.setPixelRatio(Math.max(0.35, Math.min(1, Number(r) || 1)));
        renderer.setSize(host.clientWidth || 900, host.clientHeight || 520, false);
        return renderer.getPixelRatio();
      },
      // حركة كاميرا ناعمة: من موضع لموضع في مدة محددة (دوللي)
      dolly: function (from, to, seconds) {
        CAMMOVE = { a: from.slice(), b: to.slice(), t: 0, dur: Math.max(1, seconds || 12) };
        return true;
      },
      stopDolly: function () { CAMMOVE = null; },
      setCam: function (px, py, pz, tx, ty, tz, fov, band) {
        // كاميرا حرة: تُكتب في مدخل منفصل حتى لا تلوّث الكوادر المسماة
        if (!VIEWS.__free) VIEWS.__free = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 45 };
        viewName = '__free';
        var v = VIEWS.__free;
        v.pos.set(px, py, pz); v.target.set(tx, ty, tz); if (fov) v.fov = fov;
        if (band) POST.focus = band;
        applyView(); return viewName;
      },
      colors: function () {
        return { t1: tank1.liqMat.color.getHexString(), t2: tank2.liqMat.color.getHexString(),
                 fill: fillMat.color.getHexString(), t1Temp: st.t1Temp, t2Temp: st.t2Temp };
      },
      viewName: function () { return viewName; },
      people: function () {
        return workers.map(function (w) {
          return { x: +w.g.position.x.toFixed(2), z: +w.g.position.z.toFixed(2),
                   y: +w.g.rotation.y.toFixed(2), walking: !!w.walking, rig: !!w.rig };
        });
      },
      debug: function () {
        return {
          frames: frames,
          t1H: tank1.liquid.scale.y,
          t2H: tank2.liquid.scale.y,
          imp1: pump1.impeller.rotation.z,
          imp2: pump2.impeller.rotation.z,
          fan1: pump1.fanBlades.rotation.x,
          needle: needle.rotation.z,
          hxNeedle: hxNeedle.rotation.z,
          hxGlow: hxMat.emissiveIntensity,
          feedValve: vFeed.rotation.y,
          dischValve: vDisch.rotation.y,
          stream: stream.visible,
          bottlesVisible: bottles.filter(function (b) { return b.group.visible; }).length,
          bottleFill: bottles.map(function (b) { return +b.inner.scale.y.toFixed(2); }),
          beacons: [bGreen.emissiveIntensity, bAmber.emissiveIntensity, bRed.emissiveIntensity]
        };
      },
      dispose: function () {
        renderer.dispose();
        if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }

  root.PlcLine3D = { create: create };
})(typeof self !== 'undefined' ? self : globalThis);
