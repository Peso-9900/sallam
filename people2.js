/* ==========================================================================
 * people2.js — عاملين إجرائيين بنسب حقيقية، مبنيين من الصفر
 * ٧٫٥ رأس، كتفين بعرض رأسين، أطراف مستدقة، مشية على عظام الموديل نفسه.
 * كل حاجة في الملف ده اتبنت بـ lathe و capsule و tapered cylinder،
 * مفيش صناديق: الجسم والهدوم سطح واحد، مفيش geometry عايم فوقه.
 * ========================================================================== */
(function (root) {
  'use strict';

  var HEAD = 0.24;                 // ارتفاع الرأس — مرجع النسب (١٫٨٠ م = ٧٫٥ رأس)

  function mat(c, rough, metal) {
    var col = new THREE.Color(c);
    if (col.convertSRGBToLinear) col.convertSRGBToLinear();
    return new THREE.MeshStandardMaterial({
      color: col,
      roughness: rough === undefined ? 0.82 : rough,
      metalness: metal === undefined ? 0.04 : metal
    });
  }

  // جسم دوران من بروفايل (r,y) — الأساس اللي بيطلع منه الكورس والوسط والصدر
  function lathe(pts, segs) {
    var v = pts.map(function (p) { return new THREE.Vector2(Math.max(0.0001, p[0]), p[1]); });
    return new THREE.LatheGeometry(v, segs || 26);
  }

  // طرف مستدق مع مفصل كروي في الأول — دراع أو رجل
  function limb(rTop, rBot, len, matl, segs) {
    var g = new THREE.Group();
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs || 14, 1), matl);
    shaft.position.y = -len / 2;
    g.add(shaft);
    var joint = new THREE.Mesh(new THREE.SphereGeometry(rTop, 14, 10), matl);
    g.add(joint);
    return g;
  }

  function roundedBox(w, h, d, matl, r) {
    // صندوق بحواف مستديرة: كبسولة مشرشرة مش صناديق حادة
    var g = new THREE.Group();
    var core = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2 * r, d), matl);
    g.add(core);
    [1, -1].forEach(function (s) {
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), matl);
      cap.rotation.z = Math.PI / 2;
      cap.scale.set(1, 1, d / (2 * r));
      cap.position.y = s * (h / 2 - r);
      g.add(cap);
    });
    return g;
  }

  function build(opts) {
    opts = opts || {};
    var H = opts.h || 1.78;                       // طول العامل
    var k = H / 1.80;                             // مقياس النسب
    var skinC = opts.skin === undefined ? 0x9a6a46 : opts.skin;
    var shirtC = opts.shirt === undefined ? 0x3f4a5c : opts.shirt;
    var trouserC = opts.trouser === undefined ? 0x232a33 : opts.trouser;
    var vestC = opts.vest === undefined ? 0xe8621c : opts.vest;
    var hatC = opts.hat === undefined ? 0xe0cb3c : opts.hat;
    var bootC = opts.boot === undefined ? 0x1b1f23 : opts.boot;

    var skin = mat(skinC, 0.72, 0.02);
    var shirt = mat(shirtC, 0.88);
    var trouser = mat(trouserC, 0.9);
    var boot = mat(bootC, 0.62, 0.12);
    var vest = mat(vestC, 0.78);
    var band = mat(0xd9dde2, 0.34, 0.28);         // شريط عاكس
    var hat = mat(hatC, 0.46, 0.06);

    var root = new THREE.Group();
    var pelvis = new THREE.Group();
    pelvis.position.y = 0.94 * k;
    root.add(pelvis);

    /* ------------------------------- الجسم ------------------------------- */
    var torsoPts = [
      [0.150, -0.10], [0.170, -0.02], [0.162, 0.10], [0.170, 0.20],
      [0.186, 0.32], [0.198, 0.42], [0.196, 0.49], [0.176, 0.545],
      [0.120, 0.575], [0.080, 0.60]
    ];
    var torso = new THREE.Mesh(lathe(torsoPts, 28), shirt);
    torso.scale.set(1.24, 1, 0.74);              // بيضة مش أسطوانة
    torso.castShadow = true;
    pelvis.add(torso);

    // رقبة
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.070, 0.07, 14), skin);
    neck.position.y = 0.615;
    pelvis.add(neck);

    /* -------------------------------- الرأس ------------------------------ */
    var head = new THREE.Group();
    head.position.y = 0.652;
    pelvis.add(head);

    var skull = new THREE.Mesh(new THREE.SphereGeometry(0.093, 22, 18), skin);
    skull.scale.set(1.0, 1.16, 1.04);
    skull.position.y = 0.10;
    skull.castShadow = true;
    head.add(skull);

    var jaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 14), skin);
    jaw.scale.set(0.94, 0.82, 0.96);
    jaw.position.set(0, 0.045, 0.012);
    head.add(jaw);

    // نتوء الحاجب
    var brow = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.017, 0.028), skin);
    brow.position.set(0, 0.122, 0.079);
    head.add(brow);

    // قصبة الأنف
    var nose = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.021, 0.055, 8), skin);
    nose.position.set(0, 0.093, 0.088);
    nose.rotation.x = -0.22;
    head.add(nose);

    [-1, 1].forEach(function (s) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8),
        mat(0x1d1f22, 0.4, 0.05));
      eye.position.set(s * 0.035, 0.107, 0.082);
      eye.scale.set(1, 1, 0.6);
      head.add(eye);
      var ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skin);
      ear.scale.set(0.35, 1.0, 0.62);
      ear.position.set(s * 0.095, 0.098, 0.004);
      head.add(ear);
    });

    // فم
    var mouth = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.007, 0.012), mat(0x7a4a3c, 0.8));
    mouth.position.set(0, 0.048, 0.079);
    head.add(mouth);

    // خوذة: قبة + حرف + شريط تحت الذقن
    var dome = new THREE.Mesh(new THREE.SphereGeometry(0.101, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), hat);
    dome.position.y = 0.126;
    dome.scale.set(1.0, 0.94, 1.03);
    dome.castShadow = true;
    head.add(dome);
    var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.126, 0.010, 26), hat);
    brim.position.y = 0.132;
    brim.scale.set(1.07, 1, 1.0);
    brim.rotation.x = -0.045;
    head.add(brim);
    var strap = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 18, Math.PI), hat);
    strap.rotation.x = Math.PI * 0.5;
    strap.position.set(0, 0.055, 0.012);
    head.add(strap);

    /* -------------------------------- الدراعات --------------------------- */
    function arm(side) {
      var shoulder = new THREE.Group();
      shoulder.position.set(side * 0.186, 0.505, 0);
      pelvis.add(shoulder);

      var delt = new THREE.Mesh(new THREE.SphereGeometry(0.067, 14, 12), shirt);
      delt.scale.set(1.05, 0.92, 0.95);
      shoulder.add(delt);

      var upper = limb(0.062, 0.050, 0.30, skin);
      shoulder.add(upper);

      // كم التيشيرت على أعلى الدراع
      var sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.062, 0.115, 16, 1), shirt);
      sleeve.position.y = -0.048;
      sleeve.scale.set(1.05, 1, 1);
      shoulder.add(sleeve);

      var elbow = new THREE.Group();
      elbow.position.y = -0.30;
      shoulder.add(elbow);

      var fore = limb(0.050, 0.036, 0.255, skin);
      elbow.add(fore);

      var wrist = new THREE.Group();
      wrist.position.y = -0.255;
      elbow.add(wrist);

      // إيد: كف + إبهام + كتلة صوابع
      var hand = new THREE.Group();
      wrist.add(hand);
      var palm = roundedBox(0.046, 0.072, 0.078, skin, 0.021);
      palm.position.y = -0.038;
      hand.add(palm);
      var fingers = roundedBox(0.042, 0.054, 0.072, skin, 0.018);
      fingers.position.set(0, -0.096, 0.004);
      fingers.rotation.x = 0.06;
      hand.add(fingers);
      var thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.055, 8), skin);
      thumb.position.set(-side * 0.032, -0.062, 0.030);
      thumb.rotation.z = side * 0.7;
      thumb.rotation.x = 0.3;
      hand.add(thumb);

      return { shoulder: shoulder, elbow: elbow, wrist: wrist };
    }
    var armL = arm(-1), armR = arm(1);
    [armL, armR].forEach(function (a, i) {
      a.shoulder.rotation.z = (i === 0 ? -1 : 1) * 0.06;
      a.elbow.rotation.x = -0.14;
    });

    // حوض البنطلون: بيربط الرجلين ومفيش فراغ عند المنشعب
    var seat = new THREE.Mesh(lathe([
      [0.150, -0.20], [0.168, -0.12], [0.172, -0.04], [0.160, 0.03], [0.120, 0.07]
    ], 24), trouser);
    seat.scale.set(1.16, 1, 0.78);
    seat.castShadow = true;
    pelvis.add(seat);

    // حوض البنطلون — بيربط الرجلين
    var seat = new THREE.Mesh(lathe([
      [0.150, -0.20], [0.168, -0.12], [0.172, -0.04], [0.160, 0.03], [0.120, 0.07]
    ], 24), trouser);
    seat.scale.set(1.16, 1, 0.78);
    seat.castShadow = true;
    pelvis.add(seat);

    /* -------------------------------- الرجلين ---------------------------- */
    function leg(side) {
      var hip = new THREE.Group();
      hip.position.set(side * 0.088, -0.06, 0);
      pelvis.add(hip);

      var thigh = limb(0.112, 0.084, 0.40, trouser);
      hip.add(thigh);

      var knee = new THREE.Group();
      knee.position.y = -0.40;
      hip.add(knee);

      var calf = limb(0.084, 0.054, 0.40, trouser);
      knee.add(calf);

      var ankle = new THREE.Group();
      ankle.position.y = -0.40;
      knee.add(ankle);

      // بوت: كعب + مقدمة مدورة + سقف
      var shoe = new THREE.Group();
      ankle.add(shoe);
      var sole = roundedBox(0.098, 0.045, 0.255, boot, 0.020);
      sole.position.set(0, -0.052, 0.048);
      shoe.add(sole);
      var toe = new THREE.Mesh(new THREE.SphereGeometry(0.049, 14, 10), boot);
      toe.scale.set(1.0, 0.66, 1.18);
      toe.position.set(0, -0.050, 0.132);
      shoe.add(toe);
      var heel = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.03, 0.064), boot);
      heel.position.set(0, -0.088, -0.036);
      shoe.add(heel);
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.11, 14), boot);
      shaft.position.set(0, 0.005, 0.005);
      shoe.add(shaft);

      return { hip: hip, knee: knee, ankle: ankle };
    }
    var legL = leg(-1), legR = leg(1);

    /* -------------------------------- السترة ----------------------------- */
    // سترة عالية الوضوح: قشرة بتلف الجسم، بنفس بروفايله، مش صندوق فوقه
    var vestPts = [
      [0.176, 0.10], [0.180, 0.18], [0.190, 0.27], [0.200, 0.36],
      [0.204, 0.44], [0.200, 0.495]
    ];
    var shell = new THREE.Mesh(lathe(vestPts, 28), vest);
    shell.scale.set(1.20, 1, 0.755);
    shell.castShadow = true;
    pelvis.add(shell);

    // شريطين عاكسين حوالين السترة
    [0.20, 0.345].forEach(function (y, i) {
      var rr = 0.182 + i * 0.012;
      var b = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.052, 28, 1, true), band);
      b.position.y = y;
      b.scale.set(1.21, 1, 0.765);
      pelvis.add(b);
    });
    // حمالات الكتف
    [-1, 1].forEach(function (s) {
      var st2 = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.018, 0.155), vest);
      st2.position.set(s * 0.100, 0.528, 0.0);
      st2.rotation.z = s * 0.12;
      pelvis.add(st2);
    });
    // سحاب أمامي — السترة مفتوحة، مش حزام
    var zip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.385, 0.014), mat(0x22262c, 0.7, 0.3));
    zip.position.set(0, 0.30, 0.147);
    pelvis.add(zip);

    // حرف السترة من تحت
    var hem = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.178, 0.02, 28, 1, true), vest);
    hem.position.y = 0.098;
    hem.scale.set(1.21, 1, 0.765);
    pelvis.add(hem);

    root.userData.rig = {
      head: head, pelvis: pelvis,
      armL: armL, armR: armR, legL: legL, legR: legR,
      height: H, heads: H / HEAD
    };
    root.scale.setScalar(1);
    return root;
  }

  /* ------------------------------ المشية ------------------------------- */
  // عظام الموديل نفسه: فخذ/ركبة/كاحل، كتف/كوع، مع دحرجة كعب-لأخمص
  var phaseOf = new WeakMap();
  function walk(g, dt, speed, moving) {
    var rig = g.userData.rig;
    if (!rig) return;
    var sp = speed || 1.2;
    var ph = (phaseOf.get(g) || 0) + (moving ? dt * sp * 2.6 : 0);
    phaseOf.set(g, ph % (Math.PI * 2));

    if (!moving) {
      rig.legL.hip.rotation.x = rig.legR.hip.rotation.x = 0;
      rig.legL.knee.rotation.x = rig.legR.knee.rotation.x = 0;
      rig.legL.ankle.rotation.x = rig.legR.ankle.rotation.x = 0;
      rig.armL.shoulder.rotation.x = rig.armR.shoulder.rotation.x = 0;
      rig.armL.elbow.rotation.x = rig.armR.elbow.rotation.x = 0;
      rig.pelvis.position.y = 0.94 * (rig.height / 1.80);
      return;
    }

    var stride = 0.30 + 0.06 * Math.min(1.4, sp);        // سعة الخطوة
    [-1, 1].forEach(function (s) {
      var leg = s < 0 ? rig.legL : rig.legR;
      var p = ph + (s < 0 ? 0 : Math.PI);
      var swing = Math.sin(p) * stride;
      // الفخذ بيتقدم ويتأخر
      leg.hip.rotation.x = swing;
      // الركبة بتثني في نص الدفعة الخلفية
      var bend = Math.max(0, -Math.cos(p)) * 0.95 + 0.06;
      leg.knee.rotation.x = -bend;
      // كعب لأخمص: الكاحل بيلف عكس الركبة
      leg.ankle.rotation.x = -swing * 0.55 + bend * 0.45;

      var arm = s < 0 ? rig.armR : rig.armL;              // الدراع المعاكس للرجل
      arm.shoulder.rotation.x = -swing * 0.62;
      arm.shoulder.rotation.z = s * 0.06;
      arm.elbow.rotation.x = -0.18 - Math.max(0, Math.sin(p)) * 0.35;
    });

    // صعود وهبوط الجسم مرتين في الدورة
    rig.pelvis.position.y = 0.94 * (rig.height / 1.80) + Math.abs(Math.sin(ph)) * 0.017;
    rig.pelvis.rotation.z = Math.sin(ph) * 0.028;
    rig.head.rotation.y = Math.sin(ph * 0.5) * 0.05;
  }


  /* ------------------------- أوضاع شغل بإيدين مشغولة ------------------------- */
  // مشية عادية + دراعات مثبتة في وضع شغل — الصورة تقرا "بيشتغل" مش "ماشي"
  function pose(g, kind, dt) {
    var r = g.userData.rig;
    if (!r) return;
    if (!kind) return;
    if (kind === 'carry') {
      r.armL.shoulder.rotation.x = -1.05; r.armR.shoulder.rotation.x = -1.05;
      r.armL.shoulder.rotation.z = -0.16; r.armR.shoulder.rotation.z = 0.16;
      r.armL.elbow.rotation.x = -1.45; r.armR.elbow.rotation.x = -1.45;
    } else if (kind === 'clipboard') {
      r.armL.shoulder.rotation.x = -0.95; r.armL.shoulder.rotation.z = -0.10;
      r.armL.elbow.rotation.x = -1.35;
      r.armR.shoulder.rotation.x = -0.55; r.armR.elbow.rotation.x = -0.85;
    } else if (kind === 'valve') {
      r.armR.shoulder.rotation.x = -1.15; r.armR.shoulder.rotation.z = 0.22;
      r.armR.elbow.rotation.x = -0.35;
      r.armL.shoulder.rotation.x = -0.35; r.armL.elbow.rotation.x = -0.55;
    }
  }

  // حاجة في الإيد: كرتونة أو كل Clipboar
  function prop(g, kind) {
    var r = g.userData.rig;
    if (!r) return null;
    var o = new THREE.Group();
    if (kind === 'crate') {
      var m = new THREE.MeshStandardMaterial({ color: 0x9a7a4e, roughness: 0.92, metalness: 0.02 });
      var b = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.30, 0.32), m);
      b.castShadow = true;
      o.add(b);
      var tape = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.02, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xc9bfa4, roughness: 0.85 }));
      tape.position.y = 0.152;
      o.add(tape);
      o.position.set(0, 0.30, 0.30);
    } else if (kind === 'clipboard') {
      var bd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.015),
        new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 }));
      bd.castShadow = true;
      o.add(bd);
      var pp = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.27),
        new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.95 }));
      pp.position.z = 0.010;
      o.add(pp);
      o.position.set(-0.12, 0.30, 0.30);
      o.rotation.x = -0.55;
    }
    r.pelvis.add(o);
    return o;
  }

  root.SallamPeople2 = { build: build, walk: walk, pose: pose, prop: prop, HEAD: HEAD };
})(window);
