
/* سَلَّم — المرحلة ٣: ناس بـrig حقيقي
   الشخصيات من Quaternius (Ultimate Animated Character Pack) بترخيص CC0 ١.٠،
   مقصوصة على المشي/الوقوف/الحمل. السترة والخوذة ألوان المادة الأصلية. */
(function () {
  var P = { ready: false, models: {}, pending: 0, err: null };
  var FILES = { m: 'assets/Worker_Male.min.glb', f: 'assets/Worker_Female.min.glb' };

  P.load = function (onReady) {
    if (!THREE.GLTFLoader) { P.err = 'no GLTFLoader'; return; }
    var loader = new THREE.GLTFLoader(), keys = Object.keys(FILES);
    keys.forEach(function (k) {
      loader.load(FILES[k], function (g) {
        P.models[k] = g;
        if (++P.pending === keys.length) { P.ready = true; if (onReady) onReady(); }
      }, undefined, function (e) {
        P.err = String(e && e.message ? e.message : e);
        if (++P.pending === keys.length && onReady) onReady();
      });
    });
  };

  var LEG_BONES = ['UpperLeg.L', 'UpperLeg.R', 'LowerLeg.L', 'LowerLeg.R'];
  var ARM_BONES = ['UpperArm.L', 'UpperArm.R', 'LowerArm.L', 'LowerArm.R'];

  // GLTFLoader بيشيل النقط من أسماء العضم (UpperLeg.L -> UpperLegL)
  function bone(root, n) {
    return root.getObjectByName(n) || root.getObjectByName(n.replace(/\./g, ''));
  }

  P.dress = function (w, opts) {
    opts = opts || {};
    var src = P.models[opts.src || 'm'];
    if (!src) return false;
    var root = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
      ? THREE.SkeletonUtils.clone(src.scene) : src.scene.clone(true);

    root.traverse(function (n) {
      if (!n.isMesh) return;
      n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false;
      var m = n.material; if (!m) return;
      m = m.clone(); n.material = m;
      if (m.name === 'Vest') { m.color.setHex(opts.vest || 0xf05a1e); m.roughness = 0.62; m.metalness = 0.03; }
      else if (m.name === 'Hat') { m.color.setHex(opts.hat || 0xf5c518); m.roughness = 0.38; m.metalness = 0.06; }
      else if (m.name === 'Pants') { m.color.setHex(opts.pants || 0x2b3037); m.roughness = 0.93; m.metalness = 0.0; }
      else if (m.name === 'Shirt') { m.color.setHex(opts.shirt || 0x3f4b57); m.roughness = 0.9; }
      else if (m.name === 'Skin') { m.color.setHex(opts.skin || 0xa9765a); m.roughness = 0.72; m.metalness = 0.0; }
      else if (m.name === 'Face') { m.color.setHex(0x2a1c14); m.roughness = 0.6; }
      else if (m.name === 'Hair') { m.color.setHex(0x241c17); m.roughness = 0.85; }
    });

    // نسبة الطول: سبعة رؤوس ونص — رجل وذراع أطول، رقبة أطول قليلًا
    var st = { legs: opts.legs || 1.10, arms: opts.arms || 1.05, neck: opts.neck || 1.05 };
    var _v = new THREE.Vector3();
    function applyStretch() {
      var i, b;
      for (i = 0; i < LEG_BONES.length; i++) { b = bone(root, LEG_BONES[i]); if (b) b.scale.y = st.legs; }
      for (i = 0; i < ARM_BONES.length; i++) { b = bone(root, ARM_BONES[i]); if (b) b.scale.y = st.arms; }
      b = bone(root, 'Neck'); if (b) b.scale.y = st.neck;
    }
    // قياس حقيقي من العضم: قاع القدم، قمة الراس، قاعدة الرقبة
    function measure() {
      root.scale.setScalar(1); root.position.set(0, 0, 0);
      applyStretch();
      root.updateMatrixWorld(true);
      var fy = Infinity, hy = null, ny = null, b;
      ['Foot.L', 'Foot.R'].forEach(function (n) { b = bone(root, n); if (b) { b.getWorldPosition(_v); fy = Math.min(fy, _v.y); } });
      b = bone(root, 'Head'); if (b) { b.getWorldPosition(_v); hy = _v.y; }
      b = bone(root, 'Neck'); if (b) { b.getWorldPosition(_v); ny = _v.y; }
      if (!isFinite(fy)) fy = 0;
      var bottom = fy - 0.09, top = (hy == null ? 1.7 : hy) + 0.145;
      return { bottom: bottom, top: top, neck: (ny == null ? 1.5 : ny) };
    }
    var m = measure(), ratio = (m.top - m.bottom) / Math.max(0.05, m.top - m.neck);
    var want = opts.heads || 7.6;
    for (var it = 0; it < 8 && Math.abs(ratio - want) > 0.06; it++) {
      st.legs *= 1 + (want / ratio - 1) * 0.55;
      if (st.legs > 1.35) st.legs = 1.35;
      if (st.legs < 1.0) st.legs = 1.0;
      m = measure(); ratio = (m.top - m.bottom) / Math.max(0.05, m.top - m.neck);
    }
    var s = (opts.height || 1.78) / Math.max(0.2, m.top - m.bottom);
    root.scale.setScalar(s);
    root.position.y = -m.bottom * s;

    // شرايط عاكسة على السترة — بتتحرك مع العضم
    var torso = bone(root, 'Torso');
    if (torso && opts.bands !== false) {
      var bandMat = new THREE.MeshStandardMaterial({ color: 0xcfd8e0, roughness: 0.28, metalness: 0.35,
        emissive: 0x2b3339, emissiveIntensity: 0.35 });
      [0.05, 0.17].forEach(function (yy) {
        var bnd = new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.034, 0.225), bandMat);
        bnd.position.set(0, yy, 0);
        torso.add(bnd);
      });
    }

    // شنطة/صندوق اللي شايله
    if (opts.crate) {
      var crate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.32, 0.30),
        new THREE.MeshStandardMaterial({ color: 0x8a6b3f, roughness: 0.9 }));
      crate.castShadow = true;
      if (torso) { crate.position.set(0, 0.12, 0.24); torso.add(crate); }
    }

    // ---- هدوم الشغل: بنطلون طويل، جزم، كم، خوذة بقرنة وحزام ذقن ----
    if (opts.garments !== false) {
      var trouserMat = new THREE.MeshStandardMaterial({ color: opts.pants || 0x2b3037, roughness: 0.92 });
      var shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirt || 0x3f4b57, roughness: 0.88 });
      var bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.7, metalness: 0.1 });
      var hatMat = new THREE.MeshStandardMaterial({ color: opts.hat || 0xf5c518, roughness: 0.36, metalness: 0.08 });

      function put(boneName, geo, mat, x, y, z, rx) {
        var b = bone(root, boneName); if (!b) return null;
        var m = new THREE.Mesh(geo, mat);
        m.position.set(x || 0, y || 0, z || 0);
        if (rx) m.rotation.x = rx;
        m.castShadow = true; m.receiveShadow = true;
        b.add(m); return m;
      }
      // الرجل: فخذ وسمانة بنطلون
      ['L', 'R'].forEach(function (sd) {
        put('UpperLeg.' + sd, new THREE.CylinderGeometry(0.135, 0.118, 0.50, 10), trouserMat, 0, 0.23, 0);
        put('LowerLeg.' + sd, new THREE.CylinderGeometry(0.118, 0.098, 0.50, 10), trouserMat, 0, 0.23, 0);
        put('Foot.' + sd, new THREE.BoxGeometry(0.17, 0.14, 0.34), bootMat, 0, -0.02, 0.05);
      });
      // الكم
      ['L', 'R'].forEach(function (sd) {
        put('UpperArm.' + sd, new THREE.CylinderGeometry(0.092, 0.082, 0.40, 8), shirtMat, 0, 0.20, 0);
        put('LowerArm.' + sd, new THREE.CylinderGeometry(0.082, 0.072, 0.38, 8), shirtMat, 0, 0.19, 0);
      });
      // الخوذة: قبة + قرنة + حزام ذقن
      var hb = bone(root, 'Head');
      if (hb) {
        var dome = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
        dome.position.y = 0.055; dome.castShadow = true; hb.add(dome);
        var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.022, 20), hatMat);
        brim.position.set(0, 0.06, 0.035); brim.castShadow = true; hb.add(brim);
        var chin = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.011, 6, 14, Math.PI), bootMat);
        chin.position.set(0, 0.02, 0.02); chin.rotation.x = Math.PI * 0.5; chin.rotation.z = Math.PI;
        hb.add(chin);
      }
    }

    var mixer = new THREE.AnimationMixer(root);
    var acts = {};
    (src.animations || []).forEach(function (c) { acts[c.name] = mixer.clipAction(c); });
    var walk = acts.Walk || acts.Walk_Fwd_Loop || null;
    var idle = acts.Idle || acts.Idle_Loop || null;
    var carry = acts.Walk_Carry || walk;
    [walk, idle, carry].forEach(function (a) { if (a) { a.play(); a.setEffectiveWeight(0); } });
    if (idle) idle.setEffectiveWeight(1);

    if (!w.blocky) {
      w.blocky = w.g.children.slice().filter(function (o) {
        return !(o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry');
      });
    }
    w.blocky.forEach(function (o) { o.visible = false; });
    w.g.add(root);
    w.rig = { root: root, mixer: mixer, acts: acts, walk: walk, idle: idle, carry: carry,
              st: st, applyStretch: applyStretch, blend: 0, mode: 'idle', scale: s, heads: ratio };
    return true;
  };

  P.update = function (dt) {
    for (var i = 0; i < P.workers.length; i++) {
      var w = P.workers[i], r = w.rig;
      if (!r) continue;
      var want = w.walking ? 1 : 0;
      r.blend += (want - r.blend) * Math.min(1, dt * 5.5);
      var a = w.crate && r.carry ? r.carry : r.walk;
      if (a) a.setEffectiveWeight(r.blend);
      if (r.idle) r.idle.setEffectiveWeight(1 - r.blend);
      if (a) a.timeScale = Math.max(0.65, Math.min(1.7, (w.speed || 0.85) / 0.9));
      r.mixer.update(dt);
      r.applyStretch();
    }
  };

  P.attach = function (list) { P.workers = list; };

  // قياس النسب: طول كلي + عدد الرؤوس (من أعلى الراس لقاعدة الرقبة)
  P.measure = function (w) {
    var r = w.rig; if (!r) return null;
    r.root.updateMatrixWorld(true);
    var bb = new THREE.Box3().setFromObject(r.root);
    var head = r.root.getObjectByName('Head'), neck = r.root.getObjectByName('Neck');
    var v = new THREE.Vector3(), headY = 0, neckY = 0;
    if (head) { head.getWorldPosition(v); headY = v.y; }
    if (neck) { neck.getWorldPosition(v); neckY = v.y; }
    var headH = Math.max(0.05, bb.max.y - neckY);
    return { h: +(bb.max.y - bb.min.y).toFixed(3), minY: +bb.min.y.toFixed(3),
             headH: +headH.toFixed(3), heads: +((bb.max.y - bb.min.y) / headH).toFixed(2),
             headY: +headY.toFixed(3), neckY: +neckY.toFixed(3) };
  };
  window.SallamPeople = P;
})();
