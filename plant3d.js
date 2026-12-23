/* سَلَّم — المصنع ثلاثي الأبعاد (Three.js)
 *
 * المشهد ده مابيقررش أي حاجة. كل حركة فيه جاية من أرقام المحرك:
 *   rpm      → سرعة دوران المروحة والعمود
 *   conveyor → سرعة السير (والقطع بتتحرك من snapshot.parts)
 *   lamp     → لمبة البيان
 *   sensor   → شعاع الحساس
 *   overload → اللمبة الحمرا في برج الإشارة
 * عشان كده اللي بيشوفه الطالب هو البرنامج فعلاً، مش أنيميشن متعمول.
 */
(function (root) {
  'use strict';

  var BELT_START = -3.0;
  var BELT_LEN = 6.0;
  var BELT_Y = 0.92;

  function makeConcreteTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 512;
    var g = c.getContext('2d');
    g.fillStyle = '#33383e';
    g.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 9000; i++) {
      var v = 40 + Math.random() * 40;
      g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 7) + ',' + (0.06 + Math.random() * 0.12) + ')';
      g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    g.strokeStyle = 'rgba(20,22,26,.55)';
    g.lineWidth = 3;
    for (var k = 0; k <= 512; k += 128) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.stroke();
      g.beginPath(); g.moveTo(0, k); g.lineTo(512, k); g.stroke();
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 5);
    t.anisotropy = 4;
    return t;
  }

  function makeBeltTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = '#1b1e22';
    g.fillRect(0, 0, 256, 64);
    for (var x = 0; x < 256; x += 16) {
      g.fillStyle = (x / 16) % 2 ? '#22262b' : '#191c20';
      g.fillRect(x, 0, 8, 64);
    }
    g.fillStyle = 'rgba(255,255,255,.05)';
    g.fillRect(0, 0, 256, 3);
    g.fillRect(0, 61, 256, 3);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 1);
    return t;
  }

  function create(host, rt) {
    if (typeof THREE === 'undefined') return null;

    var W = host.clientWidth || 900;
    var H = host.clientHeight || 520;

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    host.appendChild(renderer.domElement);
    renderer.domElement.className = 'plant3d-canvas';

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e12);
    scene.fog = new THREE.Fog(0x0b0e12, 16, 34);

    var camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 120);
    camera.position.set(-7.9, 3.0, 5.9);

    var controls = null;
    if (THREE.OrbitControls) {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.target.set(-0.1, 1.0, -0.3);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.2;
      controls.maxDistance = 18;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.update();
    } else {
      camera.lookAt(-0.1, 1.0, -0.3);
    }

    /* ------------------------------ الإضاءة ------------------------------ */
    scene.add(new THREE.HemisphereLight(0x7d90a8, 0x14171b, 0.30));

    var key = new THREE.DirectionalLight(0xfff0d6, 1.15);
    key.position.set(6, 9, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    key.shadow.bias = -0.0006;
    scene.add(key);

    var fill = new THREE.DirectionalLight(0x5f7ea8, 0.28);
    fill.position.set(-7, 5, -6);
    scene.add(fill);

    var workLight = new THREE.PointLight(0xffd9a0, 0.55, 16, 2);
    workLight.position.set(1.2, 3.6, 1.4);
    scene.add(workLight);

    /* --------------------------- ظل التلامس ---------------------------- */
    var shadowTex = (function () {
      var c = document.createElement('canvas');
      c.width = c.height = 128;
      var g = c.getContext('2d');
      var grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      grd.addColorStop(0, 'rgba(0,0,0,0.62)');
      grd.addColorStop(0.45, 'rgba(0,0,0,0.30)');
      grd.addColorStop(0.75, 'rgba(0,0,0,0.10)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();

    function contactShadow(parent, x, z, w, d, op) {
      var m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: op == null ? 1 : op })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.008, z);
      m.renderOrder = 1;
      parent.add(m);
      return m;
    }

    /* ------------------------------ الأرض ------------------------------- */
    var floor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 20),
      new THREE.MeshStandardMaterial({ map: makeConcreteTexture(), roughness: 1.0, metalness: 0.0, color: 0x8a9099 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // حواجز أرضية (خطوط صفراء) حوالين منطقة المعدة
    var lineMat = new THREE.MeshStandardMaterial({ color: 0xd9a02a, roughness: 0.7, emissive: 0x3a2a05, emissiveIntensity: 0.4 });
    [[-4.6, 0.005, 0, 0.09, 8.4], [4.6, 0.005, 0, 0.09, 8.4]].forEach(function (l) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(l[3], 0.012, l[4]), lineMat);
      m.position.set(l[0], l[1], l[2]);
      scene.add(m);
    });

    /* ------------------------------ الجدران ------------------------------ */
    var wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1f25, roughness: 0.92, metalness: 0.08 });
    var back = new THREE.Mesh(new THREE.BoxGeometry(26, 7, 0.4), wallMat);
    back.position.set(0, 3.5, -6.2);
    back.receiveShadow = true;
    scene.add(back);

    var side = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 12), wallMat);
    side.position.set(-9.4, 3.5, -0.2);
    side.receiveShadow = true;
    scene.add(side);

    var front = new THREE.Mesh(new THREE.BoxGeometry(26, 7, 0.4), wallMat);
    front.position.set(0, 3.5, 7.2);
    front.receiveShadow = true;
    scene.add(front);

    // حيطة نهاية الخط (الجهة البعيدة) — بتقفل المشهد بدل الفراغ
    var endWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 14), wallMat);
    endWall.position.set(9.2, 3.5, 0.4);
    endWall.receiveShadow = true;
    scene.add(endWall);

    // لوحة كبيرة على حيطة النهاية
    var endSign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.7, metalness: 0.4 }));
    endSign.position.set(8.96, 3.2, 0.2);
    scene.add(endSign);
    var endStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xd9a02a, roughness: 0.7, emissive: 0x2a1e04, emissiveIntensity: 0.6 }));
    endStripe.position.set(8.94, 2.5, 0.2);
    scene.add(endStripe);

    var winMat = new THREE.MeshStandardMaterial({ color: 0x7f93a8, emissive: 0x2a3a4c, emissiveIntensity: 0.5, roughness: 0.6 });
    for (var wx = -6; wx <= 6; wx += 4) {
      var win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.06), winMat);
      win.position.set(wx, 5.1, 6.98);
      scene.add(win);
    }

    // أعمدة معدنية
    var steel = new THREE.MeshStandardMaterial({ color: 0x3a4149, roughness: 0.55, metalness: 0.7 });
    for (var px = -8; px <= 8; px += 4) {
      var col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.4, 0.28), steel);
      col.position.set(px, 3.2, -5.9);
      col.castShadow = true;
      scene.add(col);
    }

    // شبكة مواسير وكوابل على الحيطة
    var pipeMat = new THREE.MeshStandardMaterial({ color: 0x4a5560, roughness: 0.4, metalness: 0.85 });
    [3.1, 3.45].forEach(function (y, i) {
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 18, 12), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, y, -5.85 + i * 0.16);
      pipe.castShadow = true;
      scene.add(pipe);
    });

    /* --------------------------- المعدة الأساسية ------------------------- */
    var machine = new THREE.Group();
    scene.add(machine);

    var frameMat = new THREE.MeshStandardMaterial({ color: 0x2f363e, roughness: 0.45, metalness: 0.8 });
    var darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e2328, roughness: 0.6, metalness: 0.7 });

    // جسم السير
    var beltTex = makeBeltTexture();
    var beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.85, metalness: 0.1 });
    var belt = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN, 0.06, 0.62), beltMat);
    belt.position.set(0, BELT_Y, 0);
    belt.castShadow = true;
    belt.receiveShadow = true;
    machine.add(belt);

    // جناب السير
    [-0.34, 0.34].forEach(function (z) {
      var rail = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN + 0.2, 0.16, 0.07), frameMat);
      rail.position.set(0, BELT_Y - 0.02, z);
      rail.castShadow = true;
      machine.add(rail);
    });

    // بكرات
    var rollers = [];
    var rollerMat = new THREE.MeshStandardMaterial({ color: 0x5a636d, roughness: 0.35, metalness: 0.9 });
    for (var rx = -3; rx <= 3; rx += 1.0) {
      var roller = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.66, 16), rollerMat);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, BELT_Y - 0.09, 0);
      roller.castShadow = true;
      machine.add(roller);
      rollers.push(roller);
    }

    // أرجل
    [[-2.6, -0.34], [-2.6, 0.34], [2.6, -0.34], [2.6, 0.34], [0, -0.34], [0, 0.34]].forEach(function (p) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, BELT_Y - 0.12, 0.1), frameMat);
      leg.position.set(p[0], (BELT_Y - 0.12) / 2, p[1]);
      leg.castShadow = true;
      machine.add(leg);
    });

    // الموتور
    var motor = new THREE.Group();
    motor.position.set(-3.95, 0.78, 0);
    machine.add(motor);

    var motorBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.31, 1.42, 36),
      new THREE.MeshStandardMaterial({ color: 0x2b5d84, roughness: 0.46, metalness: 0.62 })
    );
    motorBody.rotation.z = Math.PI / 2;
    motorBody.castShadow = true;
    motor.add(motorBody);

    var finMat = new THREE.MeshStandardMaterial({ color: 0x2a5578, roughness: 0.55, metalness: 0.6 });
    for (var f = -0.52; f <= 0.52; f += 0.26) {
      var fin = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.012, 6, 26), finMat);
      fin.rotation.y = Math.PI / 2;
      fin.position.x = f;
      motor.add(fin);
    }

    var bellMat = new THREE.MeshStandardMaterial({ color: 0x24506f, roughness: 0.42, metalness: 0.7 });
    [-0.75, 0.75].forEach(function (ex) {
      var bell = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.245, 0.16, 32), bellMat);
      bell.rotation.z = Math.PI / 2;
      bell.position.x = ex;
      bell.castShadow = true;
      motor.add(bell);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.017, 8, 30),
        new THREE.MeshStandardMaterial({ color: 0x9aa5b0, roughness: 0.35, metalness: 0.9 }));
      rim.rotation.y = Math.PI / 2;
      rim.position.x = ex + (ex > 0 ? 0.08 : -0.08);
      motor.add(rim);
    });

    var term = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.26), darkMetal);
    term.position.set(0.06, 0.35, 0);
    term.castShadow = true;
    motor.add(term);
    var termLid = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.04, 0.29),
      new THREE.MeshStandardMaterial({ color: 0x3a434c, roughness: 0.5, metalness: 0.7 }));
    termLid.position.set(0.06, 0.46, 0);
    motor.add(termLid);
    var termCable = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95 }));
    termCable.rotation.z = 0.5;
    termCable.position.set(0.16, 0.6, 0);
    motor.add(termCable);

    var plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xb8c0c9, roughness: 0.4, metalness: 0.6 }));
    plate.position.set(-0.1, 0.06, 0.305);
    motor.add(plate);

    [-0.42, 0.42].forEach(function (fx) {
      var foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.5), frameMat);
      foot.position.set(fx, -0.36, 0);
      foot.castShadow = true;
      motor.add(foot);
    });

    var outShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 14),
      new THREE.MeshStandardMaterial({ color: 0xc7ced6, roughness: 0.22, metalness: 1 }));
    outShaft.rotation.z = Math.PI / 2;
    outShaft.position.x = 0.94;
    motor.add(outShaft);

    // مروحة التبريد (بتلف)
    var fanPivot = new THREE.Group();
    fanPivot.position.set(-4.52, 0.78, 0);
    machine.add(fanPivot);
    var fanBlades = new THREE.Group();
    for (var b = 0; b < 6; b++) {
      var blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.24, 0.09),
        new THREE.MeshStandardMaterial({ color: 0x8d97a2, roughness: 0.4, metalness: 0.8 })
      );
      blade.position.set(0, 0.14, 0);
      blade.rotation.z = (b / 6) * Math.PI * 2;
      var holder = new THREE.Group();
      holder.rotation.x = (b / 6) * Math.PI * 2;
      holder.add(blade);
      fanBlades.add(holder);
    }
    fanPivot.add(fanBlades);
    var fanGuard = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.02, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0x6b7681, roughness: 0.4, metalness: 0.9 })
    );
    fanGuard.rotation.y = Math.PI / 2;
    fanGuard.position.copy(fanPivot.position);
    machine.add(fanGuard);

    // عمود الإدارة بين الموتور والسير
    var shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.75, 12),
      new THREE.MeshStandardMaterial({ color: 0xc2c9d1, roughness: 0.25, metalness: 1 })
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(-3.28, 0.78, 0);
    machine.add(shaft);

    /* --------------------------- الحساس والقطع --------------------------- */
    var sensorGroup = new THREE.Group();
    sensorGroup.position.set(0.9, BELT_Y, 0);
    machine.add(sensorGroup);

    var sensorPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), darkMetal);
    sensorPost.position.set(0, 0.21, 0.42);
    sensorPost.castShadow = true;
    sensorGroup.add(sensorPost);

    var sensorHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5, metalness: 0.5, emissive: 0xff2222, emissiveIntensity: 0.2 })
    );
    sensorHead.position.set(0, 0.42, 0.36);
    sensorGroup.add(sensorHead);

    var beamMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.0 });
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 6), beamMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(0, 0.42, 0.05);
    sensorGroup.add(beam);

    // القطع
    var partMat = new THREE.MeshStandardMaterial({ color: 0xb9c2cc, roughness: 0.55, metalness: 0.35 });
    var partGeo = new THREE.BoxGeometry(0.26, 0.2, 0.26);
    var partPool = {};
    function getPart(id) {
      if (!partPool[id]) {
        var m = new THREE.Mesh(partGeo, partMat);
        m.castShadow = true;
        m.receiveShadow = true;
        machine.add(m);
        partPool[id] = m;
      }
      return partPool[id];
    }

    /* ------------------------------ اللمبة ------------------------------- */
    var lampGroup = new THREE.Group();
    lampGroup.position.set(3.55, 0, -0.15);
    machine.add(lampGroup);

    var lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.9, 12), darkMetal);
    lampPole.position.y = 0.95;
    lampPole.castShadow = true;
    lampGroup.add(lampPole);

    var lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 20, 1, true), frameMat);
    lampShade.position.y = 1.98;
    lampShade.rotation.x = Math.PI;
    lampGroup.add(lampShade);

    var bulbMat = new THREE.MeshStandardMaterial({
      color: 0x3a3a30, emissive: 0xffd48a, emissiveIntensity: 0, roughness: 0.3
    });
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), bulbMat);
    bulb.position.y = 1.9;
    lampGroup.add(bulb);

    var lampLight = new THREE.PointLight(0xffce7a, 0, 9, 2);
    lampLight.position.set(3.55, 1.85, -0.15);
    machine.add(lampLight);

    /* --------------------------- برج الإشارة ----------------------------- */
    var towerGroup = new THREE.Group();
    towerGroup.position.set(3.0, 0, -0.85);
    machine.add(towerGroup);

    var towerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 10), darkMetal);
    towerPole.position.y = 1.0;
    towerPole.castShadow = true;
    towerGroup.add(towerPole);

    function towerLamp(y, color) {
      var mat = new THREE.MeshStandardMaterial({ color: 0x1a1d21, emissive: color, emissiveIntensity: 0.05, roughness: 0.35, transparent: true, opacity: 0.95 });
      var m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 18), mat);
      m.position.y = y;
      towerGroup.add(m);
      return mat;
    }
    var towerGreen = towerLamp(2.08, 0x2fe07a);
    var towerAmber = towerLamp(1.88, 0xffb02e);
    var towerRed = towerLamp(1.68, 0xff3b3b);

    /* --------------------------- لوحة التحكم ----------------------------- */
    var cab = new THREE.Group();
    cab.position.set(-0.6, 0, -1.9);
    machine.add(cab);

    var cabBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.0, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x2a3037, roughness: 0.6, metalness: 0.5 })
    );
    cabBody.position.y = 1.0;
    cabBody.castShadow = true;
    cabBody.receiveShadow = true;
    cab.add(cabBody);

    var cabDoor = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.82, 0.03), new THREE.MeshStandardMaterial({ color: 0x333a42, roughness: 0.55, metalness: 0.55 }));
    cabDoor.position.set(0, 1.0, 0.29);
    cab.add(cabDoor);

    var handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), new THREE.MeshStandardMaterial({ color: 0xb9c2cc, roughness: 0.3, metalness: 0.9 }));
    handle.position.set(0.56, 1.0, 0.33);
    cab.add(handle);

    // شاشة الـ HMI على الباب
    var hmiMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0x2f8fd6, emissiveIntensity: 0.35, roughness: 0.25 });
    var hmiScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.44), hmiMat);
    hmiScreen.position.set(0, 1.42, 0.31);
    cab.add(hmiScreen);

    // لمبات حالة على الباب
    var doorLamp1 = new THREE.MeshStandardMaterial({ color: 0x101418, emissive: 0x2fe07a, emissiveIntensity: 0.1, roughness: 0.4 });
    var doorLamp2 = new THREE.MeshStandardMaterial({ color: 0x101418, emissive: 0xff3b3b, emissiveIntensity: 0.1, roughness: 0.4 });
    var dl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), doorLamp1);
    dl1.rotation.x = Math.PI / 2;
    dl1.position.set(-0.34, 0.92, 0.31);
    cab.add(dl1);
    var dl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), doorLamp2);
    dl2.rotation.x = Math.PI / 2;
    dl2.position.set(-0.1, 0.92, 0.31);
    cab.add(dl2);

    // كابل من اللوحة للموتور
    var cableMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9 });
    var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8), cableMat);
    cable.rotation.z = Math.PI / 2;
    cable.rotation.y = 0.42;
    cable.position.set(-2.6, 0.2, -1.2);
    machine.add(cable);

    /* --------------------------- تفاصيل المكان --------------------------- */

    contactShadow(machine, -3.95, 0, 2.0, 1.5, 0.9);
    contactShadow(machine, -1.6, 0, 1.6, 1.0, 0.5);
    contactShadow(machine, 0.2, 0, 1.8, 1.0, 0.45);
    contactShadow(machine, 2.2, 0, 1.8, 1.0, 0.5);
    contactShadow(machine, -0.6, -1.9, 2.1, 1.2, 0.8);
    contactShadow(machine, 3.55, -0.15, 1.0, 1.0, 0.7);
    contactShadow(machine, 3.0, -0.85, 0.8, 0.8, 0.6);

    var floorCableMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.95 });
    function floorCable(x1, z1, x2, z2, r) {
      var dx = x2 - x1, dz = z2 - z1;
      var len = Math.sqrt(dx * dx + dz * dz);
      var c = new THREE.Mesh(new THREE.CylinderGeometry(r || 0.032, r || 0.032, len, 8), floorCableMat);
      c.rotation.z = Math.PI / 2;
      c.rotation.y = -Math.atan2(dz, dx);
      c.position.set((x1 + x2) / 2, (r || 0.032) + 0.004, (z1 + z2) / 2);
      c.castShadow = true;
      scene.add(c);
      return c;
    }
    floorCable(-0.6, -1.35, -3.6, -0.5, 0.036);
    floorCable(-3.6, -0.5, -3.95, -0.35, 0.03);
    floorCable(0.4, -1.3, 2.6, -0.9, 0.03);
    floorCable(-0.9, -1.2, -2.2, -2.6, 0.028);

    var woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9, metalness: 0.02 });
    function pallet(x, z, rot) {
      var g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rot || 0;
      for (var i = -1; i <= 1; i++) {
        var bearer = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.12), woodMat);
        bearer.position.set(0, 0.05, i * 0.36);
        bearer.castShadow = true;
        bearer.receiveShadow = true;
        g.add(bearer);
      }
      for (var j = -2; j <= 2; j++) {
        var slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.86), woodMat);
        slat.position.set(j * 0.26, 0.115, 0);
        slat.castShadow = true;
        g.add(slat);
      }
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xa88a5f, roughness: 0.95 }));
      box.position.set(0.05, 0.35, 0);
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
      scene.add(g);
      contactShadow(scene, x, z, 1.7, 1.3, 0.55);
      return g;
    }
    pallet(-6.6, -3.2, 0.3);
    pallet(-7.4, -2.0, -0.2);

    var binGroup = new THREE.Group();
    binGroup.position.set(2.9, 0, -2.3);
    var bin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x9c3b2e, roughness: 0.7, metalness: 0.2 }));
    bin.position.y = 0.25;
    bin.castShadow = true;
    bin.receiveShadow = true;
    binGroup.add(bin);
    var binLid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.06, 0.64),
      new THREE.MeshStandardMaterial({ color: 0x7d2f25, roughness: 0.7 }));
    binLid.position.y = 0.53;
    binGroup.add(binLid);
    for (var sb = 0; sb < 4; sb++) {
      var smallBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), partMat);
      smallBox.position.set(-0.3 + sb * 0.2, 0.6, (sb % 2) * 0.12 - 0.06);
      smallBox.castShadow = true;
      binGroup.add(smallBox);
    }
    scene.add(binGroup);
    contactShadow(scene, 2.9, -2.3, 1.5, 1.1, 0.6);

    var boardCanvas = document.createElement('canvas');
    boardCanvas.width = 512;
    boardCanvas.height = 256;
    var bgc = boardCanvas.getContext('2d');
    bgc.fillStyle = '#e8e4d8';
    bgc.fillRect(0, 0, 512, 256);
    bgc.fillStyle = '#c8452f';
    bgc.fillRect(0, 0, 512, 34);
    bgc.fillStyle = '#f5f2e9';
    bgc.font = 'bold 22px sans-serif';
    bgc.fillText('SAFETY FIRST', 18, 25);
    for (var pp = 0; pp < 6; pp++) {
      bgc.fillStyle = pp % 2 ? '#f7f4ea' : '#dcd8cc';
      bgc.fillRect(24 + (pp % 3) * 156, 60 + Math.floor(pp / 3) * 92, 132, 76);
      bgc.strokeStyle = '#9a958a';
      bgc.lineWidth = 2;
      bgc.strokeRect(24 + (pp % 3) * 156, 60 + Math.floor(pp / 3) * 92, 132, 76);
    }
    var boardTex = new THREE.CanvasTexture(boardCanvas);
    var board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.85 }));
    board.position.set(-3.4, 3.1, -5.98);
    scene.add(board);
    var boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.45, 0.06), frameMat);
    boardFrame.position.set(-3.4, 3.1, -6.02);
    scene.add(boardFrame);

    var hazardMat = new THREE.MeshStandardMaterial({ color: 0xd9a02a, roughness: 0.8, emissive: 0x2a1e04, emissiveIntensity: 0.5 });
    [[0, -2.9, 9.4, 0.08], [0, 2.9, 9.4, 0.08], [-4.7, 0, 0.08, 5.8], [4.7, 0, 0.08, 5.8]].forEach(function (l) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(l[2], 0.012, l[3]), hazardMat);
      m.position.set(l[0], 0.006, l[1]);
      scene.add(m);
    });

    /* ------------------------------ الحركة ------------------------------- */

    var state = { rpm: 0, conveyor: 0, lamp: 0, sensor: 0, overload: 0, motor: 0, fan: 0 };
    var beltOffset = 0;
    var fanAngle = 0;
    var lastParts = {};

    function update(snap) {
      if (!snap || !snap.plant) return;
      var p = snap.plant;
      state.rpm = p.rpm || 0;
      state.conveyor = p.conveyor ? 1 : 0;
      state.lamp = p.lamp ? 1 : 0;
      state.sensor = p.ins && p.ins.sensor ? 1 : 0;
      state.overload = p.ins && p.ins.overload ? 1 : 0;
      state.motor = p.motor ? 1 : 0;
      state.fan = p.fan ? 1 : 0;

      var seen = {};
      (p.parts || []).forEach(function (part) {
        var m = getPart(part.id);
        m.visible = true;
        m.position.set(BELT_START + part.x * BELT_LEN, BELT_Y + 0.13, 0);
        seen[part.id] = 1;
      });
      Object.keys(partPool).forEach(function (id) {
        if (!seen[id]) { partPool[id].visible = false; }
      });
      lastParts = seen;
    }

    var clock = new THREE.Clock();
    var running = true;

    function frame() {
      var dt = Math.min(clock.getDelta(), 0.1);
      if (!running) return;

      // دوران المروحة من الـ rpm (مش من الصورة، عشان تبان ناعمة)
      var rps = state.rpm / 60;
      fanAngle += rps * Math.PI * 2 * dt;
      fanBlades.rotation.x = fanAngle;
      shaft.rotation.x = fanAngle;

      // السير: النقشة بتتحرك والقطع بتتحرك من الصورة
      if (state.conveyor) beltOffset -= dt * 0.55;
      beltTex.offset.x = beltOffset;
      rollers.forEach(function (r) { r.rotation.y += dt * (state.conveyor ? 6 : 0); });

      // اللمبة
      var lampOn = state.lamp === 1;
      bulbMat.emissiveIntensity += ((lampOn ? 2.4 : 0) - bulbMat.emissiveIntensity) * Math.min(1, dt * 8);
      lampLight.intensity += ((lampOn ? 2.2 : 0) - lampLight.intensity) * Math.min(1, dt * 8);

      // الحساس
      beamMat.opacity += ((state.sensor ? 0.75 : 0.05) - beamMat.opacity) * Math.min(1, dt * 10);
      sensorHead.material.emissiveIntensity = state.sensor ? 2.2 : 0.15;

      // برج الإشارة
      towerGreen.emissiveIntensity = state.motor ? 1.9 : 0.05;
      towerAmber.emissiveIntensity = state.conveyor ? 1.9 : 0.05;
      towerRed.emissiveIntensity = state.overload ? 2.2 : 0.05;

      // شاشة الـ HMI
      hmiMat.emissiveIntensity = 0.3 + (state.motor ? 0.35 : 0) + Math.sin(performance.now() / 900) * 0.05;
      doorLamp1.emissiveIntensity = state.motor ? 1.8 : 0.08;
      doorLamp2.emissiveIntensity = state.overload ? 2.0 : 0.08;

      if (controls) controls.update();
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }

    function resize() {
      var w = host.clientWidth || 900;
      var h = host.clientHeight || 520;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    if (root.ResizeObserver) {
      var ro = new ResizeObserver(resize);
      ro.observe(host);
    } else {
      root.addEventListener('resize', resize);
    }

    requestAnimationFrame(frame);

    return {
      update: update,
      resize: resize,
      dispose: function () {
        running = false;
        renderer.dispose();
        if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      },
      scene: scene,
      camera: camera
    };
  }

  root.Plc3D = { create: create };
})(typeof self !== 'undefined' ? self : globalThis);
