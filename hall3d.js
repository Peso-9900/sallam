/* سَلَّم — صالة التعبئة: المشهد (يستخدم PlcHallParts)
 *
 * كل الأجسام الساكنة بتتجمّع في ميشين، والأجسام المتحركة بتتحدّث من snapshot المحاكاة.
 * مفيش حركة واحدة متعمولة: كل حاجة مربوطة بمخرج أو مدخل في البرنامج.
 */
(function (root) {
  'use strict';

  var T = root.THREE;
  var P = root.PlcHallParts;
  var HALL = P.HALL, LINE = P.LINE, COL = P.COL;
  var B3 = P.Builder, M = P.M, box = P.box, cyl = P.cyl, sphere = P.sphere,
      elbow = P.elbow, flange = P.flange, pipeRun = P.pipeRun, pipeSeg = P.pipeSeg,
      clamp = P.clamp, labelTex = P.labelTex, signTex = P.signTex;

  /* ------------------------------------------------------------------ */
  /* الصالة: أرضية وحيطان وسقف وأعمدة وإضاءة                             */
  /* ------------------------------------------------------------------ */

  function buildShell(host) {
    var g = new T.Group();
    var B = new B3();          // مدهون/خرسانة
    var Bm = new B3();         // معدن
    var W = HALL.X1 - HALL.X0, D = HALL.Z1 - HALL.Z0;

    // أرضية خرسانة (خامة عليها تفاوت لوني)
    var floorGeo = new T.PlaneGeometry(W, D, 1, 1);
    var floorMat = new T.MeshStandardMaterial({
      map: P.floorTex(), roughness: 0.95, metalness: 0.03, color: 0x9a9e94,
      bumpMap: P.bumpTex(11, 3), bumpScale: 0.06, envMapIntensity: 0.09
    });
    var floor = new T.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2, 0, D / 2);
    floor.receiveShadow = false;
    g.add(floor);

    // حيطة ورا (Z=0) وحيطة قدام (Z=D) بكساندة معدنية
    var clad = new T.MeshStandardMaterial({
      map: P.claddingTex(), roughness: 0.6, metalness: 0.4, color: 0x666d73,
      bumpMap: P.bumpTex(5, 6), bumpScale: 0.02, envMapIntensity: 0.26
    });
    var wallBack = new T.Mesh(new T.PlaneGeometry(W, HALL.EAVE), clad);
    wallBack.position.set(W / 2, HALL.EAVE / 2, 0.02);
    g.add(wallBack);
    var wallFront = new T.Mesh(new T.PlaneGeometry(W, HALL.EAVE), clad);
    wallFront.position.set(W / 2, HALL.EAVE / 2, D - 0.02);
    wallFront.rotation.y = Math.PI;
    g.add(wallFront);
    var wallEnd = new T.Mesh(new T.PlaneGeometry(D, HALL.EAVE), clad);
    wallEnd.position.set(W - 0.02, HALL.EAVE / 2, D / 2);
    wallEnd.rotation.y = -Math.PI / 2;
    g.add(wallEnd);
    var wallStart = new T.Mesh(new T.PlaneGeometry(D, HALL.EAVE), clad);
    wallStart.position.set(0.02, HALL.EAVE / 2, D / 2);
    wallStart.rotation.y = Math.PI / 2;
    g.add(wallStart);

    // كمرة رأسية تحت الحيطة (بليتة خرسانة)
    box(B, W / 2, 0.12, 0.16, W, 0.24, 0.3, COL.concreteDark);
    box(B, W / 2, 0.12, D - 0.16, W, 0.24, 0.3, COL.concreteDark);

    // أعمدة HEB 200 كل ٦ متر على الحيطين + كمرات سقف
    for (var x = 0; x <= W; x += 6) {
      [0.3, D - 0.3].forEach(function (z) {
        box(Bm, x, HALL.EAVE / 2, z, 0.2, HALL.EAVE, 0.2, COL.paintBlue);
        box(Bm, x, 0.09, z, 0.34, 0.18, 0.34, COL.steelDark);
      });
      // كمرة سقف مائلة من الحيطة للسقف
      var slope = Math.atan2(HALL.RIDGE - HALL.EAVE, D / 2);
      var len = Math.sqrt(Math.pow(D / 2, 2) + Math.pow(HALL.RIDGE - HALL.EAVE, 2));
      Bm.add(new T.BoxGeometry(0.16, 0.24, len),
        M(x, (HALL.EAVE + HALL.RIDGE) / 2, D / 4, -slope, 0, 0), COL.paintBlue);
      Bm.add(new T.BoxGeometry(0.16, 0.24, len),
        M(x, (HALL.EAVE + HALL.RIDGE) / 2, D * 0.75, slope, 0, 0), COL.paintBlue);
    }
    // كمرات طولية (purlins) على السطح
    for (var z2 = 0.8; z2 < D; z2 += 1.6) {
      var y2 = HALL.EAVE + (HALL.RIDGE - HALL.EAVE) * (1 - Math.abs(z2 - D / 2) / (D / 2));
      box(Bm, W / 2, y2, z2, W, 0.14, 0.1, COL.steelDark);
    }
    // سقف: بلاطات صاج مموج (ميلين)
    var roofMat = new T.MeshStandardMaterial({ map: P.claddingTex(), roughness: 0.72, metalness: 0.3, color: 0x5a6167, envMapIntensity: 0.2 });
    var slope2 = Math.atan2(HALL.RIDGE - HALL.EAVE, D / 2);
    var roofLen = Math.sqrt(Math.pow(D / 2, 2) + Math.pow(HALL.RIDGE - HALL.EAVE, 2));
    var r1 = new T.Mesh(new T.PlaneGeometry(W, roofLen), roofMat);
    r1.position.set(W / 2, (HALL.EAVE + HALL.RIDGE) / 2, D / 4);
    r1.rotation.x = Math.PI / 2 - slope2;
    g.add(r1);
    var r2 = new T.Mesh(new T.PlaneGeometry(W, roofLen), roofMat);
    r2.position.set(W / 2, (HALL.EAVE + HALL.RIDGE) / 2, D * 0.75);
    r2.rotation.x = Math.PI / 2 + slope2;
    g.add(r2);

    // خطوط أفقية في الكسوة: ١.٢م و٢.٤م (بتخليها صاج مش ألواح)
    [1.2, 2.4].forEach(function (sy) {
      box(Bm, W / 2, sy, 0.05, W, 0.05, 0.02, COL.steelDark);
      box(Bm, W / 2, sy, D - 0.05, W, 0.05, 0.02, COL.steelDark);
      box(Bm, 0.05, sy, D / 2, 0.02, 0.05, D, COL.steelDark);
      box(Bm, W - 0.05, sy, D / 2, 0.02, 0.05, D, COL.steelDark);
    });

    // شبابيك شريطية على الحيطة القدامى
    var glass = new T.MeshStandardMaterial({ color: 0x9fb6c4, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.55 });
    for (var wx = 1.5; wx < W - 1; wx += 2.4) {
      var win = new T.Mesh(new T.PlaneGeometry(2.0, 1.7), glass);
      win.position.set(wx, 4.5, D - 0.06);
      win.rotation.y = Math.PI;
      g.add(win);
      box(Bm, wx, 4.5, D - 0.1, 2.1, 0.08, 0.1, COL.steelDark);
    }

    // باب صاج سحّاب على الحيطة الأولى
    box(Bm, 0.12, 2.2, D * 0.5, 0.1, 4.4, 4.0, COL.steelDark);
    for (var dy = 0.35; dy < 4.3; dy += 0.34) {
      box(B, 0.18, dy, D * 0.5, 0.06, 0.3, 3.9, COL.steel, 0, -0.02);
    }

    // كشافات سقف عالية
    var lampMat = new T.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe9bf, emissiveIntensity: 1.1, roughness: 0.4 });
    for (var lx = 3; lx < W; lx += 5.5) {
      [4.2, 10.8].forEach(function (lz) {
        box(Bm, lx, 6.2, lz, 0.06, 0.5, 0.06, COL.steelDark);
        var shade = new T.Mesh(new T.CylinderGeometry(0.42, 0.2, 0.26, 12, 1, true),
          new T.MeshStandardMaterial({ color: 0x3d444a, roughness: 0.6, metalness: 0.5, side: T.DoubleSide }));
        shade.position.set(lx, 5.95, lz);
        g.add(shade);
        var bulb = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), lampMat);
        bulb.position.set(lx, 5.85, lz);
        g.add(bulb);
      });
    }

    // علامات أرضية: مسار المشي (أصفر) وخطوط حارة السير
    var paint = new T.MeshStandardMaterial({ color: 0xd8a52a, roughness: 0.7, metalness: 0.05 });
    var laneL = new T.Mesh(new T.PlaneGeometry(W - 1.2, 0.1), paint);
    laneL.rotation.x = -Math.PI / 2; laneL.position.set(W / 2, 0.012, HALL.AISLE_Z0);
    g.add(laneL);
    var laneR = laneL.clone();
    laneR.position.z = HALL.AISLE_Z1;
    g.add(laneR);
    // هاتشينج عند مدخل الرصيف
    for (var hx = 0; hx < 3; hx++) {
      var stripe = new T.Mesh(new T.PlaneGeometry(0.6, 0.12), paint);
      stripe.rotation.x = -Math.PI / 2;
      stripe.rotation.z = Math.PI / 4;
      stripe.position.set(2.4 + hx * 0.5, 0.013, HALL.AISLE_Z0 + 0.3);
      g.add(stripe);
    }

    // قنوات صرف بجريتنج على طول الممر
    var grateMat = new T.MeshStandardMaterial({ map: P.gratingTex(), roughness: 0.85, metalness: 0.4 });
    var ch1 = new T.Mesh(new T.PlaneGeometry(W - 2, 0.24), grateMat);
    ch1.rotation.x = -Math.PI / 2;
    ch1.position.set(W / 2, 0.014, HALL.AISLE_Z0 - 0.35);
    g.add(ch1);
    box(B, W / 2, 0.02, HALL.AISLE_Z0 - 0.35, W - 2, 0.04, 0.34, COL.concreteDark);

    // لوحات سلامة على الحيطة
    [['exit', 3.2, 2.6], ['hazard', 16.5, 2.4], ['eyewash', 21.5, 1.4], ['line', 9.0, 2.2]].forEach(function (s) {
      var mat = new T.MeshStandardMaterial({ map: signTex(s[0]), roughness: 0.6 });
      var plate = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), mat);
      plate.position.set(s[1], s[2], 0.06);
      g.add(plate);
    });

    g.add(B.mesh({ roughness: 0.72, metalness: 0.2, envMapIntensity: 0.55 }));
    g.add(Bm.mesh({ roughness: 0.3, metalness: 0.9, envMapIntensity: 1.25 }));
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* المواسير: الهيدر، التنزيلات، الصمامات، المؤشرات، أرقام الخطوط        */
  /* ------------------------------------------------------------------ */

  // صمام: جسم + غطا + عمود + يد (أو ليفر أو رأس هواء)
  function valveAssembly(Bm, B, x, y, z, d, kind) {
    var r = d * 0.85;
    cyl(Bm, x, y, z, r, d * 1.5, COL.pipeDark, 'y', 12);          // الجسم
    cyl(Bm, x, y + d * 0.9, z, d * 0.55, d * 0.9, COL.steel, 'y', 12);  // الغطا
    cyl(Bm, x, y + d * 1.45, z, d * 0.12, d * 1.0, COL.steelDark, 'y', 8); // العمود
    if (kind === 'pneu') {
      cyl(Bm, x, y + d * 2.5, z, d * 0.75, d * 1.9, COL.paintBlue, 'y', 12);
      cyl(Bm, x, y + d * 2.5, z, d * 0.78, d * 0.12, COL.steelDark, 'y', 12);
      cyl(B, x, y + d * 3.5, z, d * 0.12, d * 0.5, COL.black, 'y', 8);
    } else if (kind === 'lever') {
      box(Bm, x + d * 0.55, y + d * 1.5, z, d * 1.3, d * 0.12, d * 0.16, COL.red, 0.4);
    } else {
      // يد صمام: طارة + ٦ أسلاك + صرة
      var hy = y + d * 1.95;
      Bm.add(new T.TorusGeometry(d * 0.9, d * 0.09, 6, 14), M(x, hy, z, Math.PI / 2, 0, 0), COL.red);
      for (var i = 0; i < 6; i++) {
        var a = (i / 6) * Math.PI * 2;
        Bm.add(new T.BoxGeometry(d * 0.86, d * 0.05, d * 0.05),
          M(x + Math.cos(a) * d * 0.43, hy, z + Math.sin(a) * d * 0.43, 0, -a, 0), COL.red);
      }
      cyl(Bm, x, hy, z, d * 0.16, d * 0.16, COL.red, 'y', 10);
    }
  }

  // مؤشر ضغط: وش غامق + طوق ستانلس + إبرة + وصلة
  function gaugeAssembly(Bm, x, y, z, r) {
    cyl(Bm, x, y, z - r * 0.5, r * 0.9, r * 0.5, COL.black, 'z', 14);
    Bm.add(new T.TorusGeometry(r * 0.9, r * 0.1, 6, 16), M(x, y, z, 0, 0, 0), COL.steel);
    box(Bm, x, y, z - r * 0.85, r * 0.16, r * 1.4, r * 0.3, COL.steelDark);
    // علامات التدريج
    for (var i = 0; i < 11; i++) {
      var a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      box(Bm, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, z - r * 0.28,
        r * 0.09, r * 0.03, r * 0.02, COL.white, -a);
    }
    return { x: x, y: y, z: z - r * 0.32, r: r };
  }

  function buildPipes() {
    var g = new T.Group();
    var Bm = new B3();
    var B = new B3();
    var W = HALL.X1, D = HALL.Z1;

    // هيدر رئيسي DN80 على الحيطة الورانية + CIP + هواء
    pipeRun(Bm, [[1.2, 3.6, 0.55], [W - 1.2, 3.6, 0.55]], 0.089, COL.pipe, 1.8, false);
    pipeRun(Bm, [[2.0, 4.02, 0.55], [W - 2.0, 4.02, 0.55]], 0.034, COL.pipeDark, 2.4, false);
    pipeRun(Bm, [[2.4, 4.34, 0.62], [W - 3.0, 4.34, 0.62]], 0.028, COL.steel, 2.6, false);
    // كلامبات الهيدر على الحيطة كل ٢ متر
    for (var cx = 1.6; cx < W - 1.4; cx += 2) {
      clamp(Bm, cx, 3.6, 0.55, 0.089, 0.16);
      clamp(Bm, cx + 1, 4.02, 0.55, 0.034, 0.16);
    }
    // أرقام الخطوط على الهيدر
    [[3.4, 'P-101  DN80'], [9.6, 'CIP-01  DN25'], [16.2, 'P-102  DN80'], [22.4, 'AIR-01  DN25']].forEach(function (l) {
      var mat = new T.MeshStandardMaterial({ map: labelTex(l[1]), roughness: 0.7 });
      var plate = new T.Mesh(new T.PlaneGeometry(0.62, 0.155), mat);
      plate.position.set(l[0], 3.78, 0.62);
      g.add(plate);
    });

    // تنزيلات على الحيطة عند كل معدة: ماسورة لتحت + صمام عند ١.٢م + مؤشر عند ١.٦م
    var drops = [
      { x: 3.0, d: 0.05, kind: 'hand' },
      { x: 6.2, d: 0.05, kind: 'pneu' },
      { x: 12.6, d: 0.05, kind: 'hand' },
      { x: 15.8, d: 0.034, kind: 'lever' },
      { x: 19.4, d: 0.05, kind: 'hand' },
      { x: 22.6, d: 0.034, kind: 'pneu' }
    ];
    var gauges = [];
    drops.forEach(function (dp) {
      pipeRun(Bm, [[dp.x, 3.6, 0.55], [dp.x, 1.95, 0.55]], dp.d, COL.pipe, 1.6, false);
      pipeRun(Bm, [[dp.x, 1.95, 0.55], [dp.x, 1.05, 0.55]], dp.d, COL.pipe, 0, false);
      valveAssembly(Bm, B, dp.x, 1.15, 0.55, dp.d, dp.kind);
      gauges.push(gaugeAssembly(Bm, dp.x + 0.16, 1.62, 0.58, 0.055));
      // كوع لبره عند الأرض
      pipeSeg(Bm, [dp.x, 1.05, 0.55], [dp.x, 1.05, 0.95], dp.d, COL.pipe, 0);
      clamp(Bm, dp.x, 2.9, 0.55, dp.d, 0.16);
    });

    // خط المنتج من خزان التغذية للفوهة (DN50) — فوق الخط
    var tx = LINE.x0 + 4.6 - 7.0 + 7.0; // خزان التغذية عند x=4.6 في الصالة
    pipeRun(Bm, [[4.6, 0.55, 5.2], [4.6, 3.05, 5.2], [10.55, 3.05, 5.2], [10.55, 2.35, 5.2]], 0.05, COL.pipe, 1.9, false);
    valveAssembly(Bm, B, 10.55, 2.05, 5.2, 0.05, 'hand');
    gauges.push(gaugeAssembly(Bm, 10.9, 2.72, 5.24, 0.05));

    // خطوط إضافية على الحيطة: ماء تبريد، رجوع CIP، وبخار معزول
    pipeRun(Bm, [[1.4, 2.35, 0.42], [W - 1.0, 2.35, 0.42]], 0.042, COL.pipeDark, 2.2, false);
    pipeRun(Bm, [[1.6, 2.78, 0.42], [W - 1.2, 2.78, 0.42]], 0.03, COL.pipe, 2.4, false);
    pipeRun(Bm, [[2.2, 3.05, 0.72], [W - 2.4, 3.05, 0.72]], 0.06, COL.white, 1.9, false);
    for (var jx = 2.4; jx < W - 2.2; jx += 2.6) {
      clamp(Bm, jx, 2.35, 0.42, 0.042, 0.14);
      clamp(Bm, jx + 1.1, 3.05, 0.72, 0.06, 0.2);
    }
    // خط فوق الخط نفسه (تغذية الفوهة + هواء) مع نزلات
    pipeRun(Bm, [[LINE.x0 - 1.0, 3.15, LINE.z + 0.9], [LINE.x0 + 8.0, 3.15, LINE.z + 0.9]], 0.038, COL.pipe, 2.0, false);
    pipeRun(Bm, [[LINE.x0 - 0.6, 3.45, LINE.z + 0.62], [LINE.x0 + 7.4, 3.45, LINE.z + 0.62]], 0.026, COL.steel, 2.2, false);
    [[LINE.x0 + LINE.station, LINE.z + 0.9], [LINE.x0 + 4.55, LINE.z + 0.62], [LINE.x0 + 6.2, LINE.z + 0.9]].forEach(function (dp2) {
      pipeSeg(Bm, [dp2[0], 3.15, dp2[1]], [dp2[0], 2.55, dp2[1]], 0.03, COL.pipe, 0);
      pipeSeg(Bm, [dp2[0], 2.55, dp2[1]], [dp2[0], 2.55, dp2[1] - 0.42], 0.03, COL.pipe, 0);
    });
    // نزلات تعليق من السقف للمواسير الطايرة
    for (var hx2 = LINE.x0 - 0.6; hx2 < LINE.x0 + 8; hx2 += 2.4) {
      cyl(Bm, hx2, 4.75, LINE.z + 0.9, 0.012, 3.2, COL.steelDark, 'y', 6);
      cyl(Bm, hx2, 4.75, LINE.z + 0.62, 0.012, 2.6, COL.steelDark, 'y', 6);
    }
    // خط الهواء للسدادة والرأس الهوائي
    pipeRun(Bm, [[22.6, 4.34, 0.62], [11.4, 4.34, 0.62], [11.4, 4.34, 5.2], [11.4, 2.6, 5.2]], 0.022, COL.steel, 0, false);

    g.add(B.mesh({ roughness: 0.68, metalness: 0.22, envMapIntensity: 0.6 }));
    g.add(Bm.mesh({ roughness: 0.27, metalness: 0.92, envMapIntensity: 1.35 }));
    g.userData.gauges = gauges;
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* المعدات: لوحات، ترابات كابلات، سقالة بسلم، براميل وباليتات           */
  /* ------------------------------------------------------------------ */

  function cabinet(B, Bm, x, z, w, h, d, screen) {
    box(B, x, h / 2 + 0.1, z, w, h, d, COL.steel, 0, -0.02);
    box(Bm, x, 0.05, z, w * 0.96, 0.1, d * 0.96, COL.steelDark);       // قاعدة
    box(Bm, x, h + 0.13, z, w * 1.04, 0.06, d * 1.04, COL.steelDark);  // غطا
    // شق الباب (إطار غامق رفيع)
    box(Bm, x - w * 0.46, h / 2 + 0.1, z + d / 2 + 0.004, 0.012, h * 0.94, 0.006, COL.black);
    box(Bm, x + w * 0.46, h / 2 + 0.1, z + d / 2 + 0.004, 0.012, h * 0.94, 0.006, COL.black);
    box(Bm, x, h + 0.06, z + d / 2 + 0.004, w * 0.94, 0.012, 0.006, COL.black);
    box(Bm, x, 0.16, z + d / 2 + 0.004, w * 0.94, 0.012, 0.006, COL.black);
    // أكرة الباب
    box(Bm, x + w * 0.38, h / 2 + 0.1, z + d / 2 + 0.03, 0.03, 0.16, 0.03, COL.black);
    if (screen) {
      var sm = new T.MeshStandardMaterial({ color: 0x0d1b26, emissive: 0x2f8fb5, emissiveIntensity: 0.9, roughness: 0.3 });
      var sc = new T.Mesh(new T.PlaneGeometry(w * 0.5, h * 0.28), sm);
      sc.position.set(x, h * 0.66, z + d / 2 + 0.012);
      return sc;
    }
    return null;
  }

  function buildEquipment() {
    var g = new T.Group();
    var B = new B3();
    var Bm = new B3();
    var screens = [];
    var W = HALL.X1, D = HALL.Z1;

    // لوحات تحكم على الحيطة الورانية (متجمّعة عند اليمين = كثافة مش متساوية)
    var s1 = cabinet(B, Bm, 17.4, 0.62, 0.8, 2.1, 0.62, true); if (s1) screens.push(s1);
    cabinet(B, Bm, 18.5, 0.62, 0.8, 2.1, 0.62, false);
    var s2 = cabinet(B, Bm, 19.6, 0.62, 0.8, 2.1, 0.62, true); if (s2) screens.push(s2);
    cabinet(B, Bm, 23.6, 0.62, 0.6, 1.7, 0.5, false);
    // لوحة الخط جنب الماكينة
    var s3 = cabinet(B, Bm, 8.0, 7.1, 0.7, 1.9, 0.55, true); if (s3) screens.push(s3);

    // ترابة كابلات على الحيطة + كابلات + نزلات مواسير
    var trayY = 4.62, trayZ = 0.42;
    box(Bm, HALL.X1 / 2, trayY, trayZ - 0.16, HALL.X1 - 1.6, 0.06, 0.05, COL.steelDark);
    box(Bm, HALL.X1 / 2, trayY, trayZ + 0.16, HALL.X1 - 1.6, 0.06, 0.05, COL.steelDark);
    for (var tx2 = 1.2; tx2 < HALL.X1 - 0.8; tx2 += 0.6) {
      box(Bm, tx2, trayY - 0.02, trayZ, 0.04, 0.03, 0.36, COL.steelDark);
    }
    for (var ci = 0; ci < 4; ci++) {
      cyl(B, HALL.X1 / 2, trayY + 0.02, trayZ - 0.1 + ci * 0.07, 0.022, HALL.X1 - 1.8, ci % 2 ? COL.black : COL.paintBlue, 'x', 8);
    }
    // نزلات مواسير من الترابة للوحات
    [[17.4, 2.6], [19.6, 2.6], [23.6, 2.0], [8.0, 2.4]].forEach(function (nd) {
      cyl(Bm, nd[0], trayY - (trayY - nd[1]) / 2, 0.5, 0.018, trayY - nd[1], COL.steel, 'y', 8);
      box(Bm, nd[0], nd[1] - 0.1, 0.5, 0.16, 0.2, 0.12, COL.steelDark);   // علبة وصل
    });

    // سقالة بسلم ٣٠ درجة + درابزين ١.١ متر + مشط قدم
    var px0 = 2.2, px1 = 5.4, pz0 = 10.6, pz1 = 12.8, deckY = 2.2;
    [px0, px1].forEach(function (x) {
      [pz0, pz1].forEach(function (z) {
        box(Bm, x, deckY / 2, z, 0.14, deckY, 0.14, COL.paintBlue);
        box(Bm, x, 0.06, z, 0.3, 0.12, 0.3, COL.steelDark);
      });
    });
    box(Bm, (px0 + px1) / 2, deckY, (pz0 + pz1) / 2, px1 - px0, 0.08, pz1 - pz0, COL.steelDark);
    box(B, (px0 + px1) / 2, deckY + 0.05, (pz0 + pz1) / 2, px1 - px0 - 0.1, 0.03, pz1 - pz0 - 0.1, COL.steel, 0, 0.04);
    // درابزين: قوائم + عارضة علوية ١.١ + وسطية + مشط قدم
    var railY = deckY + 1.1, midY = deckY + 0.55;
    function railRun(x1, z1, x2, z2) {
      var dx = x2 - x1, dz = z2 - z1;
      var len = Math.sqrt(dx * dx + dz * dz);
      var ang = Math.atan2(dz, dx);
      var steps = Math.max(1, Math.round(len / 1.4));
      for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        box(Bm, x1 + dx * t, deckY + 0.55, z1 + dz * t, 0.05, 1.1, 0.05, COL.safety);
      }
      box(Bm, (x1 + x2) / 2, railY, (z1 + z2) / 2, len, 0.05, 0.05, COL.safety, -ang);
      box(Bm, (x1 + x2) / 2, midY, (z1 + z2) / 2, len, 0.04, 0.04, COL.safety, -ang);
      box(Bm, (x1 + x2) / 2, deckY + 0.12, (z1 + z2) / 2, len, 0.1, 0.03, COL.safetyDark, -ang);
    }
    railRun(px0, pz1, px1, pz1);
    railRun(px1, pz1, px1, pz0);
    railRun(px0, pz0, px0, pz1 * 0.99 - 0.4);

    // سلم ٣٠ درجة: ١١ درجة، رايزر ٢٠٠ مم، نائمة ٢٨٠ مم
    var risers = 11, riser = 0.2, tread = 0.28;
    for (var st = 0; st < risers; st++) {
      var sy = riser * (st + 1);
      var sx = px1 + tread * (st + 1);
      box(Bm, sx, sy - riser / 2, (pz0 + pz1) / 2 + 0.55, tread, 0.04, 0.9, COL.steelDark);
      box(Bm, sx - tread / 2, sy, (pz0 + pz1) / 2 + 0.55, 0.03, riser, 0.9, COL.steelDark);
    }
    // درابزين السلم (الجانبين)
    for (var sr = 0; sr <= risers; sr += 1) {
      var ry = riser * sr;
      box(Bm, px1 + tread * sr, ry + 0.5, (pz0 + pz1) / 2 + 1.0, 0.045, 1.0, 0.045, COL.safety);
    }
    Bm.add(new T.BoxGeometry(Math.sqrt(Math.pow(tread * risers, 2) + Math.pow(riser * risers, 2)), 0.05, 0.05),
      M(px1 + tread * risers / 2, riser * risers / 2 + 1.0, (pz0 + pz1) / 2 + 1.0, 0, 0, Math.atan2(riser, tread)), COL.safety);

    // براميل ٢٠٠ لتر (متجمّعة في الركن)
    var drumSpots = [[23.2, 12.4], [23.9, 12.4], [24.6, 12.4], [23.5, 13.2], [24.3, 13.2], [22.6, 13.3]];
    drumSpots.forEach(function (d, i) {
      cyl(Bm, d[0], 0.44, d[1], 0.29, 0.88, i % 2 ? COL.drumBlue : COL.paintGreen, 'y', 14, 0.02);
      cyl(Bm, d[0], 0.885, d[1], 0.30, 0.02, COL.steelDark, 'y', 14);
      cyl(Bm, d[0], 0.44, d[1], 0.292, 0.03, COL.steelDark, 'y', 14);
    });
    // IBC واحد ١٠٠٠ لتر
    box(Bm, 21.2, 0.15, 13.3, 1.2, 0.12, 1.0, COL.wood);
    box(B, 21.2, 0.78, 13.3, 1.15, 1.1, 0.95, COL.white, 0, -0.03);
    for (var bi = 0; bi < 5; bi++) {
      box(Bm, 20.65 + bi * 0.28, 0.78, 13.79, 0.03, 1.1, 0.03, COL.steelDark);
    }
    box(Bm, 21.2, 1.36, 13.3, 1.2, 0.06, 1.0, COL.steelDark);
    // باليتات بكراتين (١٢٠٠×١٠٠٠)
    function pallet(x, z, layers, ry) {
      box(B, x, 0.07, z, 1.2, 0.14, 1.0, COL.wood, ry || 0);
      for (var i = 0; i < 3; i++) {
        box(Bm, x, 0.02, z - 0.4 + i * 0.4, 1.2, 0.04, 0.1, COL.steelDark, ry || 0);
      }
      for (var L = 0; L < layers; L++) {
        for (var cx2 = -1; cx2 <= 1; cx2++) {
          for (var cz = -1; cz <= 1; cz += 2) {
            box(B, x + cx2 * 0.37, 0.14 + 0.22 + L * 0.44, z + cz * 0.24, 0.34, 0.42, 0.44,
              COL.cardboard, ry || 0, (L % 2 ? 0.03 : -0.02));
          }
        }
      }
    }
    pallet(24.6, 11.2, 2);
    pallet(23.4, 11.3, 1);
    pallet(20.6, 14.0, 2, 0.1);
    // عربة باليت يدوية
    box(Bm, 25.2, 0.16, 9.9, 1.1, 0.06, 0.2, COL.safety);
    box(Bm, 25.2, 0.16, 9.9, 0.08, 0.05, 0.5, COL.steelDark);
    cyl(Bm, 25.7, 0.09, 9.9, 0.09, 0.12, COL.black, 'x', 10);
    Bm.add(new T.BoxGeometry(0.06, 1.1, 0.06), M(24.65, 0.7, 9.9, 0, 0, 0.35), COL.safety);

    // حواجز عند الباب
    [2.2, 3.6].forEach(function (bx) {
      cyl(Bm, bx, 0.5, HALL.Z1 - 1.4, 0.09, 1.0, COL.safety, 'y', 12);
      cyl(Bm, bx, 1.0, HALL.Z1 - 1.4, 0.095, 0.06, COL.black, 'y', 12);
    });


    // ---------- جولة كثافة: الحيطة القدامى والركن اليمين ----------
    // هيدر تاني على الحيطة القدامى + تنزيلات
    pipeRun(Bm, [[1.6, 3.35, D - 0.5], [W - 1.4, 3.35, D - 0.5]], 0.07, COL.pipe, 1.9, false);
    pipeRun(Bm, [[2.2, 3.75, D - 0.5], [W - 2.0, 3.75, D - 0.5]], 0.03, COL.pipeDark, 2.4, false);
    for (var fxp = 3.0; fxp < W - 2.0; fxp += 2.4) {
      clamp(Bm, fxp, 3.35, D - 0.5, 0.07, D - 0.34);
      pipeRun(Bm, [[fxp, 3.35, D - 0.5], [fxp, 1.3, D - 0.5]], 0.042, COL.pipe, 0, false);
      valveAssembly(Bm, B, fxp, 1.35, D - 0.5, 0.042, fxp % 4.8 < 2.4 ? 'hand' : 'lever');
    }
    // كمرات مواسير عابرة من الحيطة للحيطة
    for (var crx = 4.0; crx < W - 2; crx += 6.0) {
      pipeRun(Bm, [[crx, 4.75, 0.6], [crx, 4.75, D - 0.6]], 0.045, COL.pipeDark, 0, false);
      for (var crz = 1.6; crz < D - 1; crz += 3.0) {
        cyl(Bm, crx, 5.7, crz, 0.01, 1.9, COL.steelDark, 'y', 6);
      }
      clamp(Bm, crx, 4.75, 0.6, 0.045, 0.2);
    }

    // ضاغط هواء + مستقبل هواء في الركن
    box(B, 12.6, 0.55, 13.9, 1.5, 1.0, 0.9, COL.paintBlue, 0, -0.02);
    box(Bm, 12.6, 0.05, 13.9, 1.6, 0.1, 1.0, COL.steelDark);
    cyl(Bm, 12.6, 1.25, 13.9, 0.26, 0.4, COL.steel, 'y', 14);
    cyl(B, 14.6, 0.85, 13.9, 0.35, 1.7, COL.pipe, 'y', 16);
    cyl(Bm, 14.6, 1.72, 13.9, 0.36, 0.06, COL.steelDark, 'y', 16);
    pipeSeg(Bm, [13.4, 1.1, 13.9], [14.25, 1.1, 13.9], 0.03, COL.steel, 0);
    // طاولة شغل بمنجلة + دولاب أدوات
    box(B, 9.9, 0.85, 13.6, 2.0, 0.07, 0.7, COL.steelDark);
    box(Bm, 9.0, 0.42, 13.6, 0.07, 0.85, 0.7, COL.steelDark);
    box(Bm, 10.8, 0.42, 13.6, 0.07, 0.85, 0.7, COL.steelDark);
    box(Bm, 10.2, 0.95, 13.6, 0.22, 0.12, 0.16, COL.paintGreen);
    cabinet(B, Bm, 7.4, 13.8, 0.7, 1.6, 0.5, false);
    // بكرات خرطوم + طفاية
    cyl(Bm, 16.2, 1.1, 14.3, 0.2, 0.12, COL.red, 'x', 14);
    cyl(Bm, 6.6, 0.35, 14.35, 0.09, 0.7, COL.red, 'y', 12);
    // كراتين فاضية + ميزان أرضي + برميلين عند آخر الخط
    box(B, 15.4, 0.25, 12.9, 1.1, 0.5, 0.9, COL.cardboard, 0.2);
    box(B, 15.5, 0.72, 12.95, 1.0, 0.44, 0.8, COL.cardboard, 0.1, 0.03);
    box(Bm, 15.2, 0.06, 11.4, 0.9, 0.1, 0.8, COL.steelDark);
    box(B, 15.2, 0.13, 11.4, 0.7, 0.04, 0.6, COL.steel, 0, 0.05);
    cyl(Bm, 16.4, 0.44, 11.2, 0.29, 0.88, COL.paintGreen, 'y', 14, 0.02);
    cyl(Bm, 17.0, 0.44, 11.2, 0.29, 0.88, COL.drumBlue, 'y', 14, 0.02);
    cyl(Bm, 16.4, 0.885, 11.2, 0.30, 0.02, COL.steelDark, 'y', 14);
    cyl(Bm, 17.0, 0.885, 11.2, 0.30, 0.02, COL.steelDark, 'y', 14);

    // خط بخار بجاكيت ألومنيوم وأشرطة تثبيت
    pipeRun(Bm, [[1.0, 4.95, 0.95], [24.4, 4.95, 0.95]], 0.115, 0xc6ccd0, 2.6, false);
    for (var sx2 = 1.4; sx2 < 24.4; sx2 += 1.05) {
      cyl(Bm, sx2, 4.95, 0.95, 0.128, 0.05, COL.steel, 'x', 12);
      if (sx2 % 4.2 < 1.05) cyl(Bm, sx2, 5.55, 0.95, 0.012, 1.05, COL.steelDark, 'y', 6);
    }
    elbow(Bm, 24.4, 4.95, 0.95, 0.22, 0.115, COL.pipe, 'yz');
    // مواسير على منسوب السقف
    pipeRun(Bm, [[0.9, 5.95, 3.2], [24.8, 5.95, 3.2]], 0.05, COL.pipeDark, 3.2, false);
    pipeRun(Bm, [[0.9, 5.88, 10.4], [24.8, 5.88, 10.4]], 0.038, COL.pipe, 3.2, false);
    for (var rx2 = 1.6; rx2 < 24.8; rx2 += 3.1) {
      cyl(Bm, rx2, 6.15, 3.2, 0.01, 0.42, COL.steelDark, 'y', 6);
      cyl(Bm, rx2, 6.08, 10.4, 0.01, 0.35, COL.steelDark, 'y', 6);
    }
    // رف تخزين على الحيطة القدامى (شمال)
    [[2.2, 13.4], [4.8, 13.4]].forEach(function (u) {
      box(Bm, u[0], 1.1, u[1] - 0.5, 0.08, 2.2, 0.08, COL.paintBlue);
      box(Bm, u[0], 1.1, u[1] + 0.5, 0.08, 2.2, 0.08, COL.paintBlue);
    });
    box(Bm, 3.5, 0.65, 13.4, 2.7, 0.06, 1.05, COL.paintBlue);
    box(Bm, 3.5, 1.55, 13.4, 2.7, 0.06, 1.05, COL.paintBlue);
    box(B, 2.9, 0.9, 13.4, 0.7, 0.45, 0.7, COL.cardboard, 0.1);
    box(B, 3.9, 0.92, 13.35, 0.65, 0.5, 0.75, COL.cardboard, -0.05, 0.02);
    box(B, 4.5, 1.8, 13.4, 0.6, 0.42, 0.6, COL.cardboard, 0.15);
    // سكيد مضخة تانية في المنتصف (بيسدّ الفراغ قدام الخط)
    box(Bm, 19.2, 0.09, 5.6, 1.7, 0.18, 0.9, COL.steelDark);
    cyl(B, 18.7, 0.42, 5.6, 0.24, 0.48, COL.paintBlue, 'y', 14);
    cyl(Bm, 18.7, 0.72, 5.6, 0.22, 0.12, COL.steel, 'y', 14);
    cyl(B, 19.7, 0.45, 5.6, 0.2, 0.54, COL.paintGreen, 'x', 14);
    cyl(Bm, 19.35, 0.45, 5.6, 0.06, 0.2, COL.steel, 'x', 10);
    pipeSeg(Bm, [18.7, 0.66, 5.6], [18.7, 1.5, 5.6], 0.07, COL.pipe, 0);
    elbow(Bm, 18.7, 1.5, 5.6, 0.14, 0.07, COL.pipe, 'yz');
    pipeSeg(Bm, [18.7, 1.5, 5.6], [18.7, 1.5, 4.4], 0.07, COL.pipe, 0);
    // طاولة فك وتركيب في الممر
    box(Bm, 20.6, 0.9, 9.2, 1.6, 0.07, 0.8, COL.steelDark);
    [[19.9, 8.85], [21.3, 8.85], [19.9, 9.55], [21.3, 9.55]].forEach(function (l) {
      box(Bm, l[0], 0.45, l[1], 0.06, 0.9, 0.06, COL.steelDark);
    });
    box(B, 20.4, 0.99, 9.2, 0.4, 0.11, 0.3, COL.paintGreen);
    box(Bm, 21.0, 1.0, 9.2, 0.5, 0.13, 0.36, COL.red);
    // كراتين قدام آخر الخط (العمق القريب)
    box(B, 15.9, 0.22, 6.9, 0.9, 0.44, 0.7, COL.cardboard, 0.12);
    box(B, 15.9, 0.66, 6.9, 0.85, 0.42, 0.65, COL.cardboard, -0.08, 0.02);
    box(B, 17.1, 0.18, 7.3, 0.7, 0.36, 0.6, COL.cardboard, -0.2);

    // عناصر قريبة من الكاميرا: بتدي عمق للمشهد
    // باليتة كراتين صغيرة مطبوعة على حافة الكادر + شرنك
    box(Bm, 11.2, 0.09, 6.9, 0.92, 0.13, 0.72, COL.wood, 0.12);
    for (var pi = 0; pi < 3; pi++) {
      box(Bm, 11.2, 0.02, 6.63 + pi * 0.27, 0.92, 0.035, 0.06, COL.steelDark, 0.12);
    }
    var cartonMat = new T.MeshStandardMaterial({
      map: P.cartonTex(), roughness: 0.86, metalness: 0.02, envMapIntensity: 0.22
    });
    function carton(x, y, z, w, h, d, ry) {
      var m = new T.Mesh(new T.BoxGeometry(w, h, d), cartonMat);
      m.position.set(x, y, z); m.rotation.y = ry || 0; g.add(m);
    }
    carton(10.95, 0.32, 6.78, 0.44, 0.3, 0.34, 0.1);
    carton(11.42, 0.32, 6.95, 0.4, 0.3, 0.32, -0.12);
    carton(11.15, 0.62, 6.85, 0.4, 0.28, 0.32, 0.04);
    var wrap = new T.Mesh(new T.BoxGeometry(0.95, 0.66, 0.75),
      new T.MeshStandardMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.13, roughness: 0.25, metalness: 0.05, envMapIntensity: 0.6, depthWrite: false }));
    wrap.position.set(11.2, 0.45, 6.86);
    g.add(wrap);
    // ترولي عدّة
    box(B, 10.5, 0.62, 8.6, 0.7, 0.05, 0.5, COL.red);
    box(B, 10.5, 0.36, 8.6, 0.66, 0.44, 0.46, COL.red, 0, -0.02);
    [[10.2, 8.39], [10.8, 8.39], [10.2, 8.81], [10.8, 8.81]].forEach(function (w) {
      cyl(Bm, w[0], 0.07, w[1], 0.06, 0.05, COL.black, 'y', 8);
    });
    box(Bm, 10.5, 0.86, 8.6, 0.06, 0.42, 0.06, COL.steelDark);
    box(Bm, 10.5, 1.07, 8.6, 0.34, 0.05, 0.05, COL.steelDark);
    // برميل
    cyl(Bm, 12.6, 0.44, 6.25, 0.29, 0.88, COL.drumBlue, 'y', 14, 0.02);
    cyl(Bm, 12.6, 0.885, 6.25, 0.30, 0.02, COL.steelDark, 'y', 14);
    // حاجز معدني
    [[9.85, 8.9], [10.65, 9.05]].forEach(function (bp) {
      cyl(Bm, bp[0], 0.5, bp[1], 0.035, 1.0, COL.safety, 'y', 10);
      cyl(Bm, bp[0], 0.02, bp[1], 0.14, 0.04, COL.steelDark, 'y', 10);
    });
    box(Bm, 10.25, 0.92, 8.98, 0.9, 0.06, 0.05, COL.safety, -0.16);
    g.add(B.mesh({ roughness: 0.7, metalness: 0.2, envMapIntensity: 0.6 }));
    g.add(Bm.mesh({ roughness: 0.32, metalness: 0.88, envMapIntensity: 1.25 }));
    screens.forEach(function (s) { g.add(s); });
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* ماكينة التعبئة: سير، فوهة، رأس تغطية، خزان، مضخة                    */
  /* ------------------------------------------------------------------ */

  function buildLineStatic() {
    var g = new T.Group();
    var B = new B3();
    var Bm = new B3();
    var x0 = LINE.x0, z = LINE.z, by = LINE.beltY;
    var xs = x0 + LINE.start, xe = x0 + LINE.end, stx = x0 + LINE.station;

    // هيكل السير: أرجل كل ١.٥ م + قضيبين طوليين
    for (var x = xs + 0.2; x < xe; x += 1.5) {
      box(Bm, x, by / 2 - 0.06, z - 0.26, 0.06, by - 0.12, 0.06, COL.steel);
      box(Bm, x, by / 2 - 0.06, z + 0.26, 0.06, by - 0.12, 0.06, COL.steel);
      box(Bm, x, 0.05, z - 0.26, 0.24, 0.05, 0.16, COL.steelDark);
      box(Bm, x, 0.05, z + 0.26, 0.24, 0.05, 0.16, COL.steelDark);
      box(Bm, x, 0.28, z, 0.05, 0.05, 0.58, COL.steelDark);
    }
    box(Bm, (xs + xe) / 2, by - 0.09, z - 0.24, xe - xs, 0.08, 0.05, COL.steel);
    box(Bm, (xs + xe) / 2, by - 0.09, z + 0.24, xe - xs, 0.08, 0.05, COL.steel);
    // صينية تحت السير
    box(Bm, (xs + xe) / 2, by - 0.26, z, xe - xs, 0.03, 0.44, COL.steelDark);
    // حماية بلاستيك على الجانبين
    var guardMat = new T.MeshStandardMaterial({ color: 0xa8c4d4, transparent: true, opacity: 0.28, roughness: 0.2, metalness: 0.1 });
    var guard = new T.Mesh(new T.PlaneGeometry(xe - xs - 0.6, 0.34), guardMat);
    guard.position.set((xs + xe) / 2, by + 0.24, z + 0.30);
    g.add(guard);
    for (var gx = xs + 0.4; gx < xe - 0.4; gx += 0.9) {
      box(Bm, gx, by + 0.24, z + 0.31, 0.03, 0.36, 0.03, COL.steel);
    }

    // طاولة دخول (accumulation) ومسار خروج بدرافيل
    box(B, xs - 0.85, by - 0.05, z, 1.5, 0.06, 0.6, COL.steel, 0, 0.02);
    box(Bm, xs - 1.4, by / 2 - 0.1, z - 0.26, 0.06, by - 0.2, 0.06, COL.steel);
    box(Bm, xs - 1.4, by / 2 - 0.1, z + 0.26, 0.06, by - 0.2, 0.06, COL.steel);
    for (var rx = xe + 0.15; rx < xe + 1.4; rx += 0.16) {
      cyl(Bm, rx, by - 0.03, z, 0.028, 0.5, COL.steel, 'z', 8);
    }
    box(Bm, xe + 0.75, by - 0.08, z - 0.26, 1.4, 0.05, 0.05, COL.steel);
    box(Bm, xe + 0.75, by - 0.08, z + 0.26, 1.4, 0.05, 0.05, COL.steel);

    // برج التعبئة: عمودين + عارضة + سلندر هوائي + دليل الفوهة
    box(Bm, stx, 1.55, z - 0.5, 0.08, 1.3, 0.08, COL.steel);
    box(Bm, stx, 1.55, z + 0.5, 0.08, 1.3, 0.08, COL.steel);
    box(Bm, stx, 2.2, z, 0.1, 0.1, 1.1, COL.steel);
    box(Bm, stx, 2.4, z, 0.16, 0.3, 0.16, COL.paintBlue);         // سلندر
    cyl(Bm, stx, 2.1, z, 0.02, 0.35, COL.steel, 'y', 8);          // عمود السلندر
    box(B, stx, 1.05, z, 0.34, 0.04, 0.44, COL.steelDark);        // صينية التنقيط
    // خرطوم المنتج من العارضة للفوهة
    cyl(Bm, stx + 0.12, 1.95, z, 0.018, 0.5, COL.white, 'y', 8);
    // جسم البرج: هاوزنج + خراطيم + حساسات + بوكس كنترول بشاشة + بانل حماية
    box(B, stx, 2.62, z, 0.46, 0.34, 0.4, COL.steel, 0, 0.03);
    box(Bm, stx, 2.44, z, 0.48, 0.04, 0.42, COL.steelDark);
    box(Bm, stx, 2.80, z, 0.40, 0.03, 0.34, COL.steelDark);
    // خرطومين نازلين من الهاوزنج للفوهة
    pipeSeg(Bm, [stx - 0.1, 2.5, z + 0.14], [stx - 0.1, 1.72, z + 0.06], 0.026, COL.black, 0);
    pipeSeg(Bm, [stx + 0.1, 2.5, z - 0.12], [stx + 0.08, 1.86, z - 0.02], 0.02, COL.white, 0);
    // حساس على ذراع: قضيب رفيع + رأس
    cyl(Bm, stx + 0.22, 1.9, z - 0.3, 0.012, 0.42, COL.steel, 'y', 6);
    box(Bm, stx + 0.22, 2.12, z - 0.3, 0.07, 0.09, 0.07, COL.black);
    cyl(Bm, stx - 0.22, 1.78, z + 0.28, 0.012, 0.3, COL.steel, 'y', 6);
    box(Bm, stx - 0.22, 1.94, z + 0.28, 0.06, 0.08, 0.06, COL.paintGreen);
    // بوكس كنترول صغير بشاشة
    box(B, stx + 0.34, 1.5, z + 0.44, 0.22, 0.3, 0.12, COL.steelDark);
    var fs = new T.Mesh(new T.PlaneGeometry(0.14, 0.1),
      new T.MeshStandardMaterial({ color: 0x0d1b26, emissive: 0x2f8fb5, emissiveIntensity: 0.8, roughness: 0.3 }));
    fs.position.set(stx + 0.34, 1.56, z + 0.505);
    g.add(fs);
    cyl(Bm, stx + 0.34, 1.12, z + 0.44, 0.014, 0.5, COL.steelDark, 'y', 6);
    // بانل حماية شفاف قدام رأس التعبئة
    var gp = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), guardMat);
    gp.position.set(stx + 0.02, 1.62, z + 0.34);
    g.add(gp);

    // برج التغطية + مخزن الأغطية
    var capx = x0 + 4.55;
    box(Bm, capx, 1.5, z - 0.42, 0.09, 1.2, 0.09, COL.steel);
    box(Bm, capx, 1.5, z + 0.42, 0.09, 1.2, 0.09, COL.steel);
    box(Bm, capx, 2.08, z, 0.1, 0.1, 0.94, COL.steel);
    box(Bm, capx, 2.32, z, 0.16, 0.36, 0.16, COL.paintBlue);
    cyl(Bm, capx + 0.18, 2.25, z, 0.09, 0.3, COL.steel, 'y', 10);   // مخزن أغطية
    box(B, capx + 0.18, 2.44, z, 0.2, 0.05, 0.2, COL.steelDark);
    // تفاصيل برج التغطية: هاوزنج، خرطوم هواء، حساس، بوكس صغير
    box(B, capx, 2.55, z, 0.4, 0.3, 0.34, COL.steel, 0, 0.03);
    box(Bm, capx, 2.38, z, 0.42, 0.04, 0.36, COL.steelDark);
    pipeSeg(Bm, [capx - 0.12, 2.42, z + 0.1], [capx - 0.12, 1.66, z + 0.05], 0.022, COL.black, 0);
    cyl(Bm, capx + 0.26, 1.72, z + 0.26, 0.012, 0.34, COL.steel, 'y', 6);
    box(Bm, capx + 0.26, 1.9, z + 0.26, 0.06, 0.08, 0.06, COL.black);
    box(B, capx - 0.3, 1.42, z - 0.42, 0.2, 0.26, 0.11, COL.steelDark);
    cyl(Bm, capx - 0.3, 1.06, z - 0.42, 0.013, 0.46, COL.steelDark, 'y', 6);

    // خزان التغذية: ٨٠ لتر (قطر ١.١م × ١.٩م ارتفاع)
    var tx = 4.6, tz = 5.2;
    cyl(B, tx, 1.35, tz, 0.55, 1.9, COL.steel, 'y', 20, 0.02);
    cyl(Bm, tx, 0.35, tz, 0.56, 0.06, COL.steelDark, 'y', 20);
    cyl(Bm, tx, 2.32, tz, 0.56, 0.06, COL.steelDark, 'y', 20);
    cyl(Bm, tx, 2.42, tz, 0.3, 0.14, COL.steel, 'y', 14);
    // أرجل الخزان
    for (var la = 0; la < 4; la++) {
      var ang = (la / 4) * Math.PI * 2 + Math.PI / 4;
      box(Bm, tx + Math.cos(ang) * 0.4, 0.15, tz + Math.sin(ang) * 0.4, 0.07, 0.3, 0.07, COL.steelDark);
    }
    // ماسورة خروج من الخزان للمضخة
    pipeSeg(Bm, [tx + 0.5, 0.5, tz], [5.9, 0.5, tz], 0.045, COL.pipe, 0);

    // مضخة طرد مركزي: قاعدة + حلزون + موتور + واقي الكوبلنج + صينية
    var px = 6.2, pz = 6.5;
    box(B, px, 0.09, pz, 0.9, 0.12, 0.42, COL.steelDark);
    cyl(B, px - 0.16, 0.36, pz, 0.19, 0.16, COL.pipe, 'x', 16);      // الحلزون
    cyl(B, px - 0.16, 0.36, pz, 0.1, 0.2, COL.pipeDark, 'x', 12);
    box(Bm, px + 0.02, 0.36, pz, 0.16, 0.18, 0.18, COL.steelDark);  // واقي الكوبلنج
    cyl(B, px + 0.26, 0.36, pz, 0.15, 0.34, COL.paintBlue, 'x', 14); // الموتور
    for (var fin = 0; fin < 8; fin++) {
      B.add(new T.BoxGeometry(0.32, 0.02, 0.02), M(px + 0.26, 0.36 + 0.14 * Math.cos(fin * 0.78), pz + 0.14 * Math.sin(fin * 0.78)), COL.paintBlue);
    }
    box(Bm, px + 0.44, 0.36, pz, 0.04, 0.16, 0.16, COL.steelDark);
    box(Bm, px, 0.03, pz, 1.0, 0.02, 0.52, COL.steelDark);          // صينية الدرين
    // ماسورة طرد من المضخة لفوق
    pipeRun(Bm, [[px - 0.16, 0.5, pz], [px - 0.16, 1.9, pz], [px - 0.16, 1.9, 5.2], [4.6, 1.9, 5.2]], 0.045, COL.pipe, 1.5, false);

    // برج لمبة + شموس إنذار على برج التعبئة
    box(Bm, stx - 0.32, 2.35, z + 0.5, 0.05, 0.3, 0.05, COL.steelDark);
    cyl(Bm, stx - 0.32, 2.55, z + 0.5, 0.05, 0.08, COL.black, 'y', 10);

    g.add(B.mesh({ roughness: 0.52, metalness: 0.32, envMapIntensity: 0.8 }));
    g.add(Bm.mesh({ roughness: 0.26, metalness: 0.92, envMapIntensity: 1.4 }));
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* الأجسام المتحركة                                                    */
  /* ------------------------------------------------------------------ */

  function beltTexture() {
    return P.canvasTex(256, 64, function (g, w, h) {
      g.fillStyle = '#2b2f33';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a4046';
      for (var x = 0; x < w; x += 32) g.fillRect(x, 0, 18, h);
      g.fillStyle = 'rgba(255,255,255,.05)';
      g.fillRect(0, 2, w, 2);
    }, 6, 1);
  }

  function buildDynamic(scene) {
    var dyn = { bottles: [], caps: [] };
    var x0 = LINE.x0, z = LINE.z, by = LINE.beltY;

    // سطح السير (خامته بتتحرك)
    var beltTex = beltTexture();
    var beltMat = new T.MeshStandardMaterial({ map: beltTex, roughness: 0.85, metalness: 0.1 });
    var belt = new T.Mesh(new T.BoxGeometry(LINE.end - LINE.start, 0.03, 0.34), beltMat);
    belt.position.set(x0 + (LINE.start + LINE.end) / 2, by - 0.02, z);
    scene.add(belt);
    dyn.belt = belt;
    dyn.beltTex = beltTex;

    // الفوهة (تنزل مع Q0.1)
    var nozzle = new T.Group();
    var nm = new T.MeshStandardMaterial({ color: 0xd7dde1, roughness: 0.3, metalness: 0.8 });
    var tip = new T.Mesh(new T.CylinderGeometry(0.016, 0.008, 0.09, 10), nm);
    tip.position.y = -0.045;
    nozzle.add(tip);
    var body = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.1, 12), nm);
    body.position.y = 0.05;
    nozzle.add(body);
    nozzle.position.set(x0 + LINE.station, by + 0.62, z);
    scene.add(nozzle);
    dyn.nozzle = nozzle;

    // رأس التغطية (ينزل مع Q0.2)
    var capHead = new T.Group();
    var chm = new T.MeshStandardMaterial({ color: 0xc9ced2, roughness: 0.35, metalness: 0.75 });
    var hb = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 0.09, 12), chm);
    capHead.add(hb);
    for (var f = 0; f < 3; f++) {
      var fin2 = new T.Mesh(new T.BoxGeometry(0.012, 0.07, 0.012), chm);
      fin2.position.set(Math.cos(f * 2.1) * 0.045, -0.06, Math.sin(f * 2.1) * 0.045);
      capHead.add(fin2);
    }
    capHead.position.set(x0 + 4.55, by + 0.62, z);
    scene.add(capHead);
    dyn.capHead = capHead;

    // خزان التغذية: السائل جوه (بيتغيّر ارتفاعه)
    var liqMat = new T.MeshStandardMaterial({ color: 0x8fd0e6, transparent: true, opacity: 0.88, roughness: 0.2, metalness: 0.05 });
    var liq = new T.Mesh(new T.CylinderGeometry(0.53, 0.53, 1, 18), liqMat);
    liq.position.set(4.6, 0.4, 5.2);
    scene.add(liq);
    dyn.tankLiquid = liq;
    // زجاج بيان المنسوب
    var sgMat = new T.MeshStandardMaterial({ color: 0xd8eef5, transparent: true, opacity: 0.35, roughness: 0.15 });
    var sight = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.7, 8), sgMat);
    sight.position.set(5.12, 1.35, 5.2);
    scene.add(sight);

    // مروحة/كوبلنج المضخة (بتلف مع Q0.3)
    var cpl = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.1, 10), new T.MeshStandardMaterial({ color: 0xd8a52a, roughness: 0.5, metalness: 0.5 }));
    cpl.rotation.z = Math.PI / 2;
    cpl.position.set(6.2 + 0.06, 0.36, 6.5);
    scene.add(cpl);
    dyn.coupling = cpl;
    var key = new T.Mesh(new T.BoxGeometry(0.1, 0.02, 0.02), new T.MeshStandardMaterial({ color: 0x222 }));
    key.position.set(0, 0.05, 0);
    cpl.add(key);

    // لمبة الخط + شموس الإنذار
    var lampMat = new T.MeshStandardMaterial({ color: 0x6b6f73, emissive: 0xffe6a8, emissiveIntensity: 0, roughness: 0.4 });
    var lampMesh = new T.Mesh(new T.SphereGeometry(0.055, 12, 10), lampMat);
    lampMesh.position.set(x0 + LINE.station - 0.32, 2.62, z + 0.5);
    scene.add(lampMesh);
    dyn.lamp = lampMat;
    var beaconMat = new T.MeshStandardMaterial({ color: 0x6b4a10, emissive: 0xffa000, emissiveIntensity: 0, roughness: 0.5 });
    var beacon = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.09, 12), beaconMat);
    beacon.position.set(x0 + LINE.station - 0.32, 2.72, z + 0.5);
    scene.add(beacon);
    dyn.beacon = beaconMat;

    // مؤشر ضغط متحرك على خط المنتج
    var dial = new T.Group();
    var face = new T.Mesh(new T.CircleGeometry(0.045, 18), new T.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.6 }));
    dial.add(face);
    var needle = new T.Mesh(new T.BoxGeometry(0.035, 0.004, 0.002), new T.MeshStandardMaterial({ color: 0xffd27a, emissive: 0x8a6a20, emissiveIntensity: 0.5 }));
    needle.position.set(0.012, 0, 0.004);
    var needlePivot = new T.Group();
    needlePivot.add(needle);
    dial.add(needlePivot);
    dial.position.set(10.9, 2.72, 5.24);
    scene.add(dial);
    dyn.needle = needlePivot;

    // الأزاز: ٤ مجسمات instanced بتخدم العشرة كلهم (جسم، ليبل، سائل، كاب)
    var bottleMat = new T.MeshStandardMaterial({
      color: 0xdff0f6, transparent: true, opacity: 0.62, roughness: 0.08,
      metalness: 0.06, envMapIntensity: 1.6
    });
    var labelMat = new T.MeshStandardMaterial({
      map: P.bottleLabelTex(), roughness: 0.5, metalness: 0.05, envMapIntensity: 0.5
    });
    var capMat = new T.MeshStandardMaterial({
      color: 0xc8a02a, roughness: 0.32, metalness: 0.8, envMapIntensity: 1.2
    });
    var profile = [
      new T.Vector2(0.000, -0.145),
      new T.Vector2(0.050, -0.145),
      new T.Vector2(0.062, -0.130),
      new T.Vector2(0.062, 0.040),
      new T.Vector2(0.056, 0.062),
      new T.Vector2(0.034, 0.090),
      new T.Vector2(0.026, 0.100),
      new T.Vector2(0.026, 0.146),
      new T.Vector2(0.000, 0.148)
    ];
    var bodyIM = new T.InstancedMesh(new T.LatheGeometry(profile, 14), bottleMat, 10);
    var labelIM = new T.InstancedMesh(new T.CylinderGeometry(0.0625, 0.0625, 0.085, 14, 1, true), labelMat, 10);
    var liqIM = new T.InstancedMesh(new T.CylinderGeometry(0.055, 0.055, 1, 12), liqMat, 10);
    var capIM = new T.InstancedMesh(new T.CylinderGeometry(0.027, 0.027, 0.028, 10), capMat, 10);
    [bodyIM, labelIM, liqIM, capIM].forEach(function (im) {
      im.instanceMatrix.setUsage(T.DynamicDrawUsage);
      im.frustumCulled = false;
      scene.add(im);
    });
    dyn.bottleMesh = { body: bodyIM, label: labelIM, liq: liqIM, cap: capIM };
    dyn._m4 = new T.Matrix4();
    dyn._qt = new T.Quaternion();
    dyn._p3 = new T.Vector3();
    dyn._s3 = new T.Vector3();
    return dyn;
  }

  /* ------------------------------------------------------------------ */
  /* ظلال تلامس (أرخص من shadow map وبتبان على الموبايل)                  */
  /* ------------------------------------------------------------------ */

  function blobTexture() {
    return P.canvasTex(128, 128, function (g, w, h) {
      var grad = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(0,0,0,0.8)');
      grad.addColorStop(0.4, 'rgba(0,0,0,0.45)');
      grad.addColorStop(0.78, 'rgba(0,0,0,0.12)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }, 1, 1);
  }

  function buildShadows() {
    var g = new T.Group();
    var tex = blobTexture();
    var mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.62, color: 0x000000 });
    function blob(x, z, w, d, rot) {
      var m = new T.Mesh(new T.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      if (rot) m.rotation.z = rot;
      m.position.set(x, 0.02, z);
      g.add(m);
    }
    blob(LINE.x0 + 3, LINE.z, 9.6, 1.05);         // خط التعبئة
    blob(LINE.x0 + 3.55, LINE.z, 1.15, 1.1);       // قاعدة برج التعبئة
    blob(LINE.x0 + 4.55, LINE.z, 1.1, 1.0);        // قاعدة برج التغطية
    blob(4.6, 5.2, 1.9, 1.9);                     // الخزان
    blob(6.2, 6.5, 1.5, 1.0);                     // المضخة
    [17.4, 18.5, 19.6, 23.6].forEach(function (x) { blob(x, 0.75, 1.2, 1.0); });
    blob(8.0, 7.1, 1.1, 0.9);
    [[23.2, 12.4], [23.9, 12.4], [24.6, 12.4], [23.5, 13.2], [24.3, 13.2], [22.6, 13.3]].forEach(function (d) {
      blob(d[0], d[1], 0.75, 0.75);
    });
    blob(21.2, 13.3, 1.6, 1.4);
    blob(24.6, 11.2, 1.6, 1.4);
    blob(23.4, 11.3, 1.6, 1.4);
    blob(20.6, 14.0, 1.6, 1.4);
    blob(11.2, 6.9, 1.1, 0.9);
    blob(10.5, 8.6, 0.9, 0.75);
    blob(12.6, 6.25, 0.8, 0.8);
    blob(10.25, 8.98, 1.0, 0.45);
    blob(19.8, 11.5, 4.2, 2.8);
    blob(25.2, 9.9, 1.5, 0.7);
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* المشهد                                                              */
  /* ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ */
  /* خريطة بيئة مولّدة بالكود: من غيرها المعدن بيبان بلاستيك رمادي         */
  /* ------------------------------------------------------------------ */

  function buildEnv(renderer, scene) {
    if (!T.PMREMGenerator || !T.EquirectangularReflectionMapping) return;
    var tex = P.canvasTex(512, 256, function (g, w, h) {
      // سقف فاتح
      var sky = g.createLinearGradient(0, 0, 0, h * 0.46);
      sky.addColorStop(0, '#eef3f6');
      sky.addColorStop(1, '#9aa3a9');
      g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.46);
      // حيطة متوسطة
      g.fillStyle = '#6f777d'; g.fillRect(0, h * 0.46, w, h * 0.3);
      // أرضية غامقة
      g.fillStyle = '#2b2e31'; g.fillRect(0, h * 0.76, w, h * 0.24);
      // لمبات السقف: بقع دافية
      for (var i = 0; i < 5; i++) {
        var cx = (i + 0.5) * (w / 5);
        var gr = g.createRadialGradient(cx, h * 0.1, 2, cx, h * 0.1, 54);
        gr.addColorStop(0, 'rgba(255,241,214,1)');
        gr.addColorStop(0.5, 'rgba(255,226,178,0.5)');
        gr.addColorStop(1, 'rgba(255,226,178,0)');
        g.fillStyle = gr; g.fillRect(cx - 60, 0, 120, h * 0.34);
      }
      // ضوء بارد من الشبابيك على جنب
      var win = g.createLinearGradient(0, h * 0.42, 0, h * 0.76);
      win.addColorStop(0, 'rgba(186,214,232,0.95)');
      win.addColorStop(1, 'rgba(150,182,204,0.25)');
      g.fillStyle = win; g.fillRect(w * 0.06, h * 0.44, w * 0.2, h * 0.3);
    }, 1, 1);
    tex.mapping = T.EquirectangularReflectionMapping;
    if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
    else if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    try {
      var pm = new T.PMREMGenerator(renderer);
      if (pm.compileEquirectangularShader) pm.compileEquirectangularShader();
      var rt = pm.fromEquirectangular(tex);
      scene.environment = rt.texture;
      pm.dispose();
    } catch (e) { /* من غير بيئة برضه بيشتغل */ }
    tex.dispose();
  }

  function create(host, rt) {
    var renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    if ('outputColorSpace' in renderer && T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
    else if ('outputEncoding' in renderer && T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;
    if (T.ACESFilmicToneMapping) {
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
    }
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', 'صالة التعبئة ثلاثية الأبعاد');

    var scene = new T.Scene();
    scene.background = new T.Color(0x171c21);
    if (T.Fog) scene.fog = new T.Fog(0x171c21, 30, 70);

    var camera = new T.PerspectiveCamera(44, 1, 0.1, 120);
    var HOME = { pos: new T.Vector3(14.5, 2.75, 9.7), target: new T.Vector3(10.2, 1.0, 5.15) };
    camera.position.copy(HOME.pos);

    var controls = null;
    if (T.OrbitControls) {
      controls = new T.OrbitControls(camera, renderer.domElement);
      controls.target.copy(HOME.target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 3.5;
      controls.maxDistance = 34;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.minPolarAngle = 0.12;
      controls.enablePan = true;
      controls.update();
    }

    // بيئة + إضاءة: بقع نور فوق الخط وسواد بينها، مش غسيل عام
    buildEnv(renderer, scene);
    scene.add(new T.HemisphereLight(0xb9c9d6, 0x14171a, 0.05));
    var key = new T.DirectionalLight(0xffeed4, 0.1);
    key.position.set(9, 16, 7);
    scene.add(key);
    var fill = new T.DirectionalLight(0xa9c6dc, 0.13);
    fill.position.set(22, 7.5, 16);
    scene.add(fill);
    scene.add(new T.AmbientLight(0xffffff, 0.012));

    // ٤ كشافات دافية فوق الخط: بقعة نور على الأرض وسواد بينها
    var spots = [
      [8.4, 6.3, 5.4, 8.4, 0.9, 5.2, 2.3],
      [10.6, 6.3, 5.3, 10.6, 0.9, 5.2, 2.6],
      [13.0, 6.3, 5.4, 13.0, 0.9, 5.2, 2.3],
      [16.6, 6.2, 6.6, 16.6, 0.8, 6.6, 1.35]
    ];
    spots.forEach(function (p) {
      var sp = new T.SpotLight(0xffe7c4, p[6], 11, 0.33, 0.85, 0);
      sp.position.set(p[0], p[1], p[2]);
      sp.target.position.set(p[3], p[4], p[5]);
      scene.add(sp); scene.add(sp.target);
    });
    // لمبة حمرا/دافية عند لوحة التحكم
    var ctrl = new T.PointLight(0xffd9a0, 0.45, 9, 0);
    ctrl.position.set(6.2, 2.4, 4.2);
    scene.add(ctrl);

    scene.add(buildShell(host));
    scene.add(buildShadows());
    var pipes = buildPipes();
    scene.add(pipes);
    scene.add(buildEquipment());
    scene.add(buildLineStatic());
    var dyn = buildDynamic(scene);

    var state = {
      snap: null, visible: true, lastT: 0, raf: 0,
      beltAccum: 0, lastPhase: 0, frames: 0, fps: 0, fpsT: 0,
      w: 1, h: 1
    };

    function resize() {
      var r = host.getBoundingClientRect();
      var w = Math.max(1, Math.round(r.width));
      var h = Math.max(1, Math.round(r.height || 380));
      if (w === state.w && h === state.h) return;
      state.w = w; state.h = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function resetView() {
      camera.position.copy(HOME.pos);
      if (controls) { controls.target.copy(HOME.target); controls.update(); }
    }

    function update(snap) {
      state.snap = snap;
      var b = snap && snap.bottling;
      if (!b) return;

      // الشريط: بنتراكم المسافة عشان الخامة ماتنطّش
      if (typeof b.beltPhase === 'number') {
        var d = b.beltPhase - state.lastPhase;
        if (d < -0.5) d += 1;
        state.beltAccum = (state.beltAccum + d) % 1;
        state.lastPhase = b.beltPhase;
        dyn.beltTex.offset.x = -state.beltAccum * 0.55;
      }

      // الفوهة ورأس التغطية
      dyn.nozzle.position.y = LINE.beltY + 0.62 - 0.34 * (b.nozzle || 0);
      dyn.capHead.position.y = LINE.beltY + 0.62 - 0.27 * (b.capHead || 0);

      // سائل الخزان
      var lvl = Math.max(0.02, (b.tankPct || 0) / 100 * 1.5);
      dyn.tankLiquid.scale.y = lvl;
      dyn.tankLiquid.position.y = 0.42 + lvl / 2;

      // كوبلنج المضخة
      dyn.coupling.rotation.x = (b.pumpAngle || 0) * Math.PI / 180;

      // اللمبة والشموس
      dyn.lamp.emissiveIntensity = b.lamp ? 2.4 : 0.0;
      dyn.lamp.color.setHex(b.lamp ? 0xfff3cf : 0x6b6f73);
      dyn.beacon.emissiveIntensity = b.beacon ? (1.2 + Math.sin(performance.now() / 140) * 1.1) : 0.0;

      // مؤشر الضغط: من منسوب الخزان (٠..١٠٠٪ → ٤٥°..٣١٥°)
      if (dyn.needle) dyn.needle.rotation.z = 2.4 - (b.tankPct || 0) / 100 * 4.0;

      // الأزاز
      var list = b.bottles || [];
      var bm = dyn.bottleMesh, m4 = dyn._m4, qt = dyn._qt, p3 = dyn._p3, s3 = dyn._s3;
      for (var i = 0; i < 10; i++) {
        var bb = list[i];
        if (!bb) {
          m4.makeScale(0, 0, 0);
          bm.body.setMatrixAt(i, m4); bm.label.setMatrixAt(i, m4);
          bm.liq.setMatrixAt(i, m4); bm.cap.setMatrixAt(i, m4);
          continue;
        }
        var bx = LINE.x0 + bb.x, by = LINE.beltY + 0.012 + 0.146, bz = LINE.z;
        var f = Math.max(0, Math.min(1, bb.fill || 0));
        var hgt = Math.max(0.004, f * 0.26);
        qt.set(0, 0, 0, 1);
        s3.set(1, 1, 1);
        p3.set(bx, by, bz); m4.compose(p3, qt, s3); bm.body.setMatrixAt(i, m4);
        p3.set(bx, by - 0.015, bz); m4.compose(p3, qt, s3); bm.label.setMatrixAt(i, m4);
        p3.set(bx, by - 0.145 + hgt / 2, bz); s3.set(1, hgt, 1);
        m4.compose(p3, qt, s3); bm.liq.setMatrixAt(i, m4);
        if (bb.cap) {
          s3.set(1, 1, 1);
          p3.set(bx, by + 0.162, bz); m4.compose(p3, qt, s3);
        } else { m4.makeScale(0, 0, 0); }
        bm.cap.setMatrixAt(i, m4);
      }
      bm.body.instanceMatrix.needsUpdate = true;
      bm.label.instanceMatrix.needsUpdate = true;
      bm.liq.instanceMatrix.needsUpdate = true;
      bm.cap.instanceMatrix.needsUpdate = true;
    }

    function frame() {
      state.raf = requestAnimationFrame(frame);
      var t = performance.now();
      if (t - state.lastT < 28) return;        // ~٣٥ إطار/ث — كفاية وبيوفّر البطارية
      state.lastT = t;
      var visibleNow = !document.hidden && host.offsetParent !== null && host.clientHeight > 40;
      if (!visibleNow) return;
      resize();
      if (controls) controls.update();
      renderer.render(scene, camera);
      state.frames++;
      if (t - state.fpsT > 1000) {
        state.fps = Math.round(state.frames * 1000 / (t - state.fpsT));
        state.frames = 0; state.fpsT = t;
      }
    }

    resize();
    state.fpsT = performance.now();
    frame();

    function dispose() {
      cancelAnimationFrame(state.raf);
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    }

    function stats() {
      var info = renderer.info;
      return {
        fps: state.fps,
        calls: info.render.calls,
        triangles: info.render.triangles,
        size: state.w + 'x' + state.h,
        dpr: renderer.getPixelRatio()
      };
    }

    return { update: update, resize: resize, resetView: resetView, dispose: dispose, stats: stats };
  }

  root.PlcHall3D = { create: create };
})(typeof self !== 'undefined' ? self : globalThis);
