/* سَلَّم — محطة الضخ ثلاثية الأبعاد
 *
 * المشهد كله بيقرا من أرقام المحاكاة، مفيش حركة متعمولة:
 *   level    → ارتفاع السائل في الخزان الشفاف
 *   qOut     → سرعة المروحة والمضخة + سريان في ماسورة الطرد
 *   qIn      → سريان في ماسورة التغذية
 *   pressure → إبرة مؤشر الضغط + لون المؤشر
 *   inletOpen/outletOpen → زاوية يد الصمام
 *   temp     → لون جسم الموتور (سخونة)
 *   trips/alarms → شموس الإنذار
 */
(function (root) {
  'use strict';

  var TANK_R = 1.0;
  var TANK_H = 4.0;
  var TANK_X = -2.7;
  var TANK_Y = 0.35;
  var PUMP_X = 0.45;
  var PIPE_Y = 0.55;

  function tex(fn, w, h) {
    var c = document.createElement('canvas');
    c.width = w || 512; c.height = h || 512;
    fn(c.getContext('2d'), c.width, c.height);
    var t = new THREE.CanvasTexture(c);
    return t;
  }

  function concreteTex() {
    var t = tex(function (g, w, h) {
      g.fillStyle = '#33383e';
      g.fillRect(0, 0, w, h);
      for (var i = 0; i < 9000; i++) {
        var v = 38 + Math.random() * 40;
        g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 8) + ',' + (0.06 + Math.random() * 0.12) + ')';
        g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
      }
      g.strokeStyle = 'rgba(20,22,26,.5)';
      g.lineWidth = 3;
      for (var k = 0; k <= w; k += 128) {
        g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.stroke();
        g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 4);
    return t;
  }

  function gaugeFaceTex() {
    return tex(function (g, w, h) {
      g.fillStyle = '#f2f0e8';
      g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#22262b'; g.lineWidth = 8;
      g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 8, 0, Math.PI * 2); g.stroke();
      // تدريج من ٠ لـ ٨ بار
      for (var i = 0; i <= 8; i++) {
        var a = (-225 + (i / 8) * 270) * Math.PI / 180;
        var r1 = w / 2 - 26, r2 = w / 2 - (i % 2 ? 44 : 56);
        g.strokeStyle = i >= 6 ? '#c8452f' : '#22262b';
        g.lineWidth = i % 2 ? 3 : 6;
        g.beginPath();
        g.moveTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1);
        g.lineTo(w / 2 + Math.cos(a) * r2, h / 2 + Math.sin(a) * r2);
        g.stroke();
      }
      g.fillStyle = '#22262b';
      g.font = 'bold 44px sans-serif';
      g.textAlign = 'center';
      g.fillText('bar', w / 2, h / 2 + 74);
    }, 256, 256);
  }

  function create(host, rt) {
    if (typeof THREE === 'undefined') return null;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return null; }

    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.domElement.className = 'plant3d-canvas';
    host.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0d11);
    scene.fog = new THREE.Fog(0x0a0d11, 18, 40);

    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    camera.position.set(4.9, 3.3, 7.1);

    var controls = null;
    if (THREE.OrbitControls) {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.target.set(-0.4, 1.7, 0);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.5;
      controls.maxDistance = 16;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.update();
    } else {
      camera.lookAt(-0.4, 1.7, 0);
    }

    /* ------------------------------- إضاءة ------------------------------- */
    scene.add(new THREE.HemisphereLight(0x7d90a8, 0x14171b, 0.32));
    var key = new THREE.DirectionalLight(0xfff0d6, 1.25);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 34;
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    key.shadow.bias = -0.0006;
    scene.add(key);
    var fill = new THREE.DirectionalLight(0x5f7ea8, 0.35);
    fill.position.set(-7, 5, -5);
    scene.add(fill);
    var work = new THREE.PointLight(0xffd9a0, 0.5, 18, 2);
    work.position.set(0.5, 4.2, 2.2);
    scene.add(work);

    /* ------------------------------- المكان ------------------------------ */
    var shadowTex = tex(function (g, w, h) {
      var grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grd.addColorStop(0, 'rgba(0,0,0,0.6)');
      grd.addColorStop(0.5, 'rgba(0,0,0,0.26)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }, 128, 128);

    function contact(x, z, w, d, op) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: op == null ? 0.8 : op }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.008, z);
      m.renderOrder = 1;
      scene.add(m);
    }

    var floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 22),
      new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 1, metalness: 0, color: 0x8a9099 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    var wallMat = new THREE.MeshStandardMaterial({ color: 0x191e24, roughness: 0.92, metalness: 0.08 });
    var backWall = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 0.4), wallMat);
    backWall.position.set(0, 4, -7.5);
    backWall.receiveShadow = true;
    scene.add(backWall);
    var sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 16), wallMat);
    sideWall.position.set(-10.5, 4, 0);
    scene.add(sideWall);
    var endWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 16), wallMat);
    endWall.position.set(10.5, 4, 0);
    scene.add(endWall);

    var steel = new THREE.MeshStandardMaterial({ color: 0x3a4149, roughness: 0.5, metalness: 0.75 });
    for (var cx = -9; cx <= 9; cx += 4.5) {
      var col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 7.4, 0.26), steel);
      col.position.set(cx, 3.7, -7.2);
      col.castShadow = true;
      scene.add(col);
    }

    // خطوط أمان على الأرض
    var hazard = new THREE.MeshStandardMaterial({ color: 0xd9a02a, roughness: 0.8, emissive: 0x2a1e04, emissiveIntensity: 0.5 });
    [[0, -2.6, 11, 0.08], [0, 2.6, 11, 0.08], [-5.5, 0, 0.08, 5.2], [5.5, 0, 0.08, 5.2]].forEach(function (l) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(l[2], 0.012, l[3]), hazard);
      m.position.set(l[0], 0.006, l[1]);
      scene.add(m);
    });

    /* -------------------------------- الخزان ----------------------------- */
    var tankGroup = new THREE.Group();
    tankGroup.position.set(TANK_X, 0, 0);
    scene.add(tankGroup);

    var shellMat = new THREE.MeshStandardMaterial({
      color: 0xa8cdf0, roughness: 0.08, metalness: 0.2,
      transparent: true, opacity: 0.3, side: THREE.DoubleSide
    });
    var shell = new THREE.Mesh(new THREE.CylinderGeometry(TANK_R, TANK_R, TANK_H, 40, 1, true), shellMat);
    shell.position.y = TANK_Y + TANK_H / 2;
    tankGroup.add(shell);

    // قاع وسقف
    var lidMat = new THREE.MeshStandardMaterial({ color: 0x3d464f, roughness: 0.45, metalness: 0.8 });
    var bottom = new THREE.Mesh(new THREE.CylinderGeometry(TANK_R + 0.04, TANK_R + 0.04, 0.1, 40), lidMat);
    bottom.position.y = TANK_Y;
    bottom.castShadow = true;
    bottom.receiveShadow = true;
    tankGroup.add(bottom);
    var top = new THREE.Mesh(new THREE.CylinderGeometry(TANK_R + 0.04, TANK_R + 0.04, 0.08, 40), lidMat);
    top.position.y = TANK_Y + TANK_H;
    top.castShadow = true;
    tankGroup.add(top);

    // السائل — بيتغيّر ارتفاعه مع المنسوب
    var liquidMat = new THREE.MeshStandardMaterial({
      color: 0x1f7fc0, emissive: 0x0d4a75, emissiveIntensity: 0.55,
      transparent: true, opacity: 0.9, roughness: 0.2, metalness: 0.2
    });
    var liquid = new THREE.Mesh(new THREE.CylinderGeometry(TANK_R - 0.03, TANK_R - 0.03, 1, 36), liquidMat);
    liquid.geometry.translate(0, 0.5, 0);   // نقطة الأصل في القاع
    liquid.position.y = TANK_Y + 0.05;
    tankGroup.add(liquid);

    // سطح السائل (دائرة لامعة)
    var surfaceMat = new THREE.MeshStandardMaterial({
      color: 0x6fc2ff, emissive: 0x2b7fbf, emissiveIntensity: 0.5,
      transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.3
    });
    var surface = new THREE.Mesh(new THREE.CircleGeometry(TANK_R - 0.04, 36), surfaceMat);
    surface.rotation.x = -Math.PI / 2;
    tankGroup.add(surface);

    var waterline = new THREE.Mesh(
      new THREE.TorusGeometry(TANK_R - 0.02, 0.022, 8, 44),
      new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x4aa3ff, emissiveIntensity: 1.6, roughness: 0.2 })
    );
    waterline.rotation.x = Math.PI / 2;
    tankGroup.add(waterline);

    var bandMat = new THREE.MeshStandardMaterial({ color: 0x59636e, roughness: 0.4, metalness: 0.85 });
    [0.15, 0.5, 0.85].forEach(function (f) {
      var band = new THREE.Mesh(new THREE.TorusGeometry(TANK_R + 0.015, 0.035, 8, 40), bandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = TANK_Y + TANK_H * f;
      tankGroup.add(band);
    });

    // سلّم وعلامات المستوى
    var markMat = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.6 });
    for (var mh = 0.5; mh < TANK_H; mh += 0.5) {
      var mark = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.02), markMat);
      mark.position.set(TANK_R + 0.03, TANK_Y + mh, 0);
      tankGroup.add(mark);
    }
    var ladder = new THREE.Group();
    ladder.position.set(TANK_R + 0.45, 0, 0.2);
    for (var ly = 0.2; ly < TANK_H + 0.4; ly += 0.34) {
      var rung = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.42), steel);
      rung.position.y = ly;
      ladder.add(rung);
    }
    [-0.2, 0.2].forEach(function (z) {
      var rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, TANK_H + 0.5, 0.05), steel);
      rail.position.set(0, (TANK_H + 0.5) / 2, z);
      ladder.add(rail);
    });
    tankGroup.add(ladder);
    contact(TANK_X, 0, 3.4, 3.4, 0.85);

    /* -------------------------------- المضخة ----------------------------- */
    var pump = new THREE.Group();
    pump.position.set(PUMP_X, 0, 0);
    scene.add(pump);

    var basePlate = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x2f363e, roughness: 0.6, metalness: 0.7 }));
    basePlate.position.set(-0.25, 0.08, 0);
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    pump.add(basePlate);

    // جسم المضخة (حلزون)
    var volute = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 32),
      new THREE.MeshStandardMaterial({ color: 0x2c6f9c, roughness: 0.45, metalness: 0.65 }));
    volute.rotation.x = Math.PI / 2;
    volute.position.set(0.55, 0.62, 0);
    volute.castShadow = true;
    pump.add(volute);

    // غطا شفاف نشوف منه المروحة
    var cover = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: 0xbfe4ff, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.3 }));
    cover.rotation.x = Math.PI / 2;
    cover.position.set(0.55, 0.62, 0.19);
    pump.add(cover);

    // المروحة (بتلف)
    var impeller = new THREE.Group();
    impeller.position.set(0.55, 0.62, 0.02);
    for (var b = 0; b < 6; b++) {
      var blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.02),
        new THREE.MeshStandardMaterial({ color: 0xd6dde4, roughness: 0.3, metalness: 0.9 }));
      blade.position.y = 0.15;
      blade.rotation.z = 0.4;
      var holder = new THREE.Group();
      holder.rotation.z = (b / 6) * Math.PI * 2;
      holder.add(blade);
      impeller.add(holder);
    }
    impeller.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0x9aa5b0, roughness: 0.3, metalness: 0.9 })));
    pump.add(impeller);

    // الموتور
    var motorMat = new THREE.MeshStandardMaterial({ color: 0x2b5d84, roughness: 0.5, metalness: 0.6 });
    var motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.1, 28), motorMat);
    motorBody.rotation.z = Math.PI / 2;
    motorBody.position.set(-0.75, 0.62, 0);
    motorBody.castShadow = true;
    pump.add(motorBody);

    var motorFins = new THREE.MeshStandardMaterial({ color: 0x2a5578, roughness: 0.55, metalness: 0.6 });
    for (var mf = -0.45; mf <= 0.45; mf += 0.22) {
      var fin = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.014, 6, 26), motorFins);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(-0.75 + mf, 0.62, 0);
      pump.add(fin);
    }

    // مروحة تبريد الموتور
    var fanGroup = new THREE.Group();
    fanGroup.position.set(-1.42, 0.62, 0);
    pump.add(fanGroup);
    var fanBlades = new THREE.Group();
    for (var fb = 0; fb < 6; fb++) {
      var fblade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x8d97a2, roughness: 0.4, metalness: 0.8 }));
      fblade.position.y = 0.14;
      var fh = new THREE.Group();
      fh.rotation.x = (fb / 6) * Math.PI * 2;
      fh.add(fblade);
      fanBlades.add(fh);
    }
    fanGroup.add(fanBlades);
    var fanGuard = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 26),
      new THREE.MeshStandardMaterial({ color: 0x6b7681, roughness: 0.4, metalness: 0.9 }));
    fanGuard.rotation.y = Math.PI / 2;
    fanGuard.position.copy(fanGroup.position);
    pump.add(fanGuard);

    // صندوق أطراف
    var term = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.6, metalness: 0.6 }));
    term.position.set(-0.75, 0.95, 0);
    pump.add(term);
    contact(PUMP_X - 0.25, 0, 2.9, 1.6, 0.9);

    /* ------------------------------- المواسير ---------------------------- */
    var pipeMat = new THREE.MeshStandardMaterial({ color: 0x6b7681, roughness: 0.35, metalness: 0.9 });

    function pipe(x1, y1, z1, x2, y2, z2, r) {
      var dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r || 0.11, r || 0.11, len, 16), pipeMat);
      m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dx, dy, dz).normalize());
      m.castShadow = true;
      scene.add(m);
      return m;
    }

    // سحب: من قاع الخزان للمضخة
    pipe(TANK_X + TANK_R, PIPE_Y, 0, PUMP_X - 0.1, PIPE_Y, 0, 0.13);
    // طرد: من المضخة لفوق ثم للصمام ثم للمخرج
    pipe(PUMP_X + 0.55, 1.0, 0, PUMP_X + 0.55, 2.05, 0, 0.11);
    pipe(PUMP_X + 0.55, 2.05, 0, 2.6, 2.05, 0, 0.11);
    pipe(2.6, 2.05, 0, 2.6, 0.9, 0, 0.11);
    pipe(2.6, 0.9, 0, 4.4, 0.9, 0, 0.11);
    // تغذية: من الشبكة للخزان من فوق
    pipe(-5.2, 4.5, 0, TANK_X, 4.5, 0, 0.1);
    pipe(TANK_X, 4.5, 0, TANK_X, TANK_Y + TANK_H + 0.05, 0, 0.1);

    // سريان: كرات صغيرة بتتحرك جوه ماسورة الطرد والتغذية
    var flowMat = new THREE.MeshStandardMaterial({ color: 0x7fd4ff, emissive: 0x2f8fd6, emissiveIntensity: 1.4, roughness: 0.3 });
    var flowDots = [];
    for (var i = 0; i < 10; i++) {
      var dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), flowMat);
      dot.visible = false;
      scene.add(dot);
      flowDots.push(dot);
    }
    var fillDots = [];
    for (var j = 0; j < 6; j++) {
      var fdot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), flowMat);
      fdot.visible = false;
      scene.add(fdot);
      fillDots.push(fdot);
    }

    // مسار الطرد (نقاط على شكل حرف L)
    var outletPath = [
      [PUMP_X + 0.55, 1.05], [PUMP_X + 0.55, 2.05], [2.6, 2.05], [2.6, 0.9], [4.4, 0.9]
    ];
    function pathPoint(path, t) {
      // t من ٠ لـ ١ على طول المسار
      var segs = [];
      var total = 0;
      for (var i = 1; i < path.length; i++) {
        var d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
        segs.push(d); total += d;
      }
      var target = t * total;
      for (var k = 1; k < path.length; k++) {
        if (target <= segs[k - 1] || k === path.length - 1) {
          var f = Math.min(1, target / segs[k - 1]);
          return [
            path[k - 1][0] + (path[k][0] - path[k - 1][0]) * f,
            path[k - 1][1] + (path[k][1] - path[k - 1][1]) * f
          ];
        }
        target -= segs[k - 1];
      }
      return path[path.length - 1];
    }

    /* -------------------------------- الصمامات --------------------------- */
    function valve(x, y, z, horizontal) {
      var g = new THREE.Group();
      g.position.set(x, y, z);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14),
        new THREE.MeshStandardMaterial({ color: 0x8a6a2f, roughness: 0.4, metalness: 0.85 }));
      g.add(body);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: 0x9aa5b0, roughness: 0.35, metalness: 0.9 }));
      stem.position.y = 0.2;
      g.add(stem);
      var handle = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.045, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xd94b3a, roughness: 0.5, metalness: 0.3 }));
      handle.position.y = 0.32;
      g.add(handle);
      scene.add(g);
      return { group: g, handle: handle };
    }
    var valveIn = valve(-4.3, 4.5, 0);     // صمام التغذية
    var valveOut = valve(2.6, 1.35, 0);    // صمام الطرد

    /* ------------------------------ مؤشر الضغط --------------------------- */
    var gauge = new THREE.Group();
    gauge.position.set(1.9, 2.35, 0.16);
    scene.add(gauge);
    var gaugeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 32),
      new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.5, metalness: 0.7 }));
    gaugeBody.rotation.x = Math.PI / 2;
    gauge.add(gaugeBody);
    var face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32),
      new THREE.MeshStandardMaterial({ map: gaugeFaceTex(), roughness: 0.7 }));
    face.position.z = 0.056;
    gauge.add(face);
    var needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xc8452f, roughness: 0.4, emissive: 0x3a0a06, emissiveIntensity: 0.6 }));
    needle.geometry.translate(0, 0.11, 0);
    needle.position.z = 0.07;
    gauge.add(needle);
    var needleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a1e22 }));
    needleCap.rotation.x = Math.PI / 2;
    needleCap.position.z = 0.08;
    gauge.add(needleCap);
    var gaugeLight = new THREE.PointLight(0xffe0a0, 0.25, 2, 2);
    gaugeLight.position.set(0, 0, 0.4);
    gauge.add(gaugeLight);

    /* ------------------------------ برج الإنذار -------------------------- */
    var tower = new THREE.Group();
    tower.position.set(3.9, 0, -1.5);
    scene.add(tower);
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.5, metalness: 0.7 }));
    pole.position.y = 1.2;
    pole.castShadow = true;
    tower.add(pole);
    function beacon(y, color) {
      var mat = new THREE.MeshStandardMaterial({ color: 0x14181c, emissive: color, emissiveIntensity: 0.04, roughness: 0.35, transparent: true, opacity: 0.95 });
      var m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 20), mat);
      m.position.y = y;
      tower.add(m);
      return mat;
    }
    var beaconGreen = beacon(2.5, 0x2fe07a);
    var beaconAmber = beacon(2.24, 0xffb02e);
    var beaconRed = beacon(1.98, 0xff3b3b);
    contact(3.9, -1.5, 1.0, 1.0, 0.6);

    /* --------------------------- لوحة صغيرة على الحيطة -------------------- */
    var plateTex = tex(function (g, w, h) {
      g.fillStyle = '#1c2126'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f0a92b'; g.fillRect(0, 0, w, 46);
      g.fillStyle = '#12151a';
      g.font = 'bold 30px sans-serif';
      g.fillText('PUMP STATION  P-101', 22, 34);
      g.fillStyle = '#cfd6de';
      g.font = '22px sans-serif';
      g.fillText('خزان T-101  ·  مضخة P-101  ·  صمام V-102', 22, 96);
      g.fillStyle = '#7d8b9c';
      g.font = '18px sans-serif';
      g.fillText('سَلَّم — محاكاة عملية', 22, 132);
    }, 640, 200);
    var sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.06),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.8 }));
    sign.position.set(-1.6, 3.5, -7.24);
    scene.add(sign);

    /* ------------------------------- الحركة ------------------------------ */
    var st = {
      level: 0.9, qOut: 0, qIn: 0, pressure: 0, temp: 28,
      inlet: 0, outlet: 0, pump: 0, trips: 0,
      alarms: {}, relief: 0
    };
    var impellerAngle = 0, fanAngle = 0, flowPhase = 0, fillPhase = 0;
    var levelSmooth = 0.9, pressSmooth = 0;
    var running = true;

    function update(snap) {
      if (!snap) return;
      var pr = snap.process;
      if (!pr) return;
      st.level = pr.level;
      st.qOut = pr.qOut;
      st.qIn = pr.qIn;
      st.pressure = pr.pressure;
      st.temp = pr.temp;
      st.inlet = pr.inletOpen;
      st.outlet = pr.outletOpen;
      st.pump = pr.pumpOn;
      st.trips = pr.tripOverload || pr.tripDry;
      st.relief = pr.reliefOpen;
      st.alarms = pr.alarms || {};
    }

    var clock = new THREE.Clock();

    function frame() {
      if (!running) return;
      var dt = Math.min(clock.getDelta(), 0.1);

      // سائل الخزان
      levelSmooth += (st.level - levelSmooth) * Math.min(1, dt * 8);
      var h = Math.max(0.001, levelSmooth);
      liquid.scale.y = h;
      liquid.position.y = TANK_Y + 0.05;
      surface.position.y = TANK_Y + 0.05 + h;
      waterline.position.y = TANK_Y + 0.05 + h;
      var pct = levelSmooth / TANK_H;
      liquidMat.color.setHex(pct < 0.12 ? 0xd9a02a : 0x2f8fd6);
      surfaceMat.color.setHex(pct < 0.12 ? 0xf0c05a : 0x6fc2ff);

      // المضخة: المروحة بتلف بمعدل السحب
      var speed = st.qOut / 14;
      impellerAngle += dt * speed * 26;
      impeller.rotation.z = impellerAngle;
      fanAngle += dt * (st.pump ? 22 : 0);
      fanBlades.rotation.x = fanAngle;

      // المؤشر: ٠–٨ بار على ٢٧٠°
      pressSmooth += (st.pressure - pressSmooth) * Math.min(1, dt * 9);
      var a = (-225 + (Math.min(8, pressSmooth) / 8) * 270) * Math.PI / 180;
      needle.rotation.z = -a - Math.PI / 2;
      var hot = Math.min(1, Math.max(0, (st.temp - 40) / 45));
      needle.material.emissiveIntensity = 0.4 + hot * 2.2;

      // الصمامات: يد بتلف ٩٠° لما تفتح
      var inTarget = st.inlet ? Math.PI / 2 : 0;
      var outTarget = st.outlet ? Math.PI / 2 : 0;
      valveIn.handle.rotation.y += (inTarget - valveIn.handle.rotation.y) * Math.min(1, dt * 9);
      valveOut.handle.rotation.y += (outTarget - valveOut.handle.rotation.y) * Math.min(1, dt * 9);
      valveIn.handle.material.color.setHex(st.inlet ? 0x37d67a : 0xd94b3a);
      valveOut.handle.material.color.setHex(st.outlet ? 0x37d67a : 0xd94b3a);

      // السريان في ماسورة الطرد
      var flowOn = st.qOut > 0.4;
      flowPhase = (flowPhase + dt * (st.qOut / 14) * 0.55) % 1;
      flowDots.forEach(function (dot, i) {
        dot.visible = flowOn;
        if (!flowOn) return;
        var t = (flowPhase + i / flowDots.length) % 1;
        var p = pathPoint(outletPath, t);
        dot.position.set(p[0], p[1], 0.14);
        var s = 0.7 + Math.sin(t * Math.PI * 2) * 0.25;
        dot.scale.setScalar(s);
      });

      // السريان في ماسورة التغذية
      var fillOn = st.qIn > 0.4;
      fillPhase = (fillPhase + dt * 0.5) % 1;
      fillDots.forEach(function (dot, i) {
        dot.visible = fillOn;
        if (!fillOn) return;
        var t = (fillPhase + i / fillDots.length) % 1;
        var x = -5.2 + t * (5.2 + TANK_X) ;
        dot.position.set(x, 4.5, 0.13);
        if (t > 0.82) dot.position.set(TANK_X, 4.5 - (t - 0.82) / 0.18 * (TANK_H * 0.9), 0);
      });

      // شموس الإنذار
      beaconGreen.emissiveIntensity = st.pump ? 2.0 : 0.05;
      beaconAmber.emissiveIntensity = (st.alarms.highLevel || st.alarms.lowLevel) ? 2.2 : 0.05;
      beaconRed.emissiveIntensity = (st.alarms.highPressure || st.trips || st.relief) ? 2.4 : 0.05;

      if (controls) controls.update();
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }

    function resize() {
      var w = host.clientWidth || 900;
      var hh = host.clientHeight || 520;
      renderer.setSize(w, hh);
      camera.aspect = w / hh;
      camera.updateProjectionMatrix();
    }
    resize();
    if (root.ResizeObserver) new ResizeObserver(resize).observe(host);
    else root.addEventListener('resize', resize);

    requestAnimationFrame(frame);

    return {
      update: update,
      resize: resize,
      camera: camera,
      state: st,
      debug: function () {
        return {
          liquidH: liquid.scale.y,
          impeller: impeller.rotation.z,
          fan: fanBlades.rotation.x,
          needle: needle.rotation.z,
          valveIn: valveIn.handle.rotation.y,
          valveOut: valveOut.handle.rotation.y,
          flowVisible: flowDots.filter(function (d) { return d.visible; }).length,
          fillVisible: fillDots.filter(function (d) { return d.visible; }).length,
          beacons: [beaconGreen.emissiveIntensity, beaconAmber.emissiveIntensity, beaconRed.emissiveIntensity]
        };
      },
      dispose: function () {
        running = false;
        renderer.dispose();
        if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }

  root.PlcStation3D = { create: create };
})(typeof self !== 'undefined' ? self : globalThis);
