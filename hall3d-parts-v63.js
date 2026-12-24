/* سَلَّم — صالة التعبئة (Three.js، كل حاجة مولّدة بالكود بأبعاد حقيقية)
 *
 * القاعدة: كل جسم هنا مبني من دالة بأرقام حقيقية بالمتر (قطر مواسير، مسافات فلانشات،
 * ارتفاع السقف...). مفيش مجسمات جاهزة ولا صور، كل الخامات كمان مرسومة على canvas.
 *
 * الأداء: الهندسة الساكنة كلها بتتجمّع في ٣ ميشات (معدن، مدهون، أرضية) بـvertex colors،
 * يعني الصالة كلها بتترسم في كام draw call. الأجسام المتحركة بس (الأزاز، الشريط،
 * الفوهة، رأس التغطية، المؤشرات) ميشات منفصلة.
 *
 * كل حركة في المشهد جاية من snapshot المحاكاة: مفيش حركة متعمولة.
 */
(function (root) {
  'use strict';

  var T = root.THREE;

  // أبعاد الصالة بالمتر
  var HALL = {
    X0: 0, X1: 26, Z0: 0, Z1: 15,
    EAVE: 6.6, RIDGE: 8.6,
    AISLE_Z0: 8.6, AISLE_Z1: 11.2
  };

  // خط التعبئة: نفس أرقام bottling.js (BELT_START -0.45 .. BELT_END 6.45، المحطة 3.55)
  var LINE = {
    x0: 7.0, z: 5.2,          // أصل الخط في الصالة
    beltY: 0.92, beltW: 0.34,
    start: -0.45, end: 6.45, station: 3.55,
    bottleR: 0.062, bottleH: 0.29
  };

  var COL = {
    concrete: 0x74776f,
    concreteDark: 0x53564f,
    steel: 0x8e969d,
    steelDark: 0x474d54,
    pipe: 0xa6aeb5,
    pipeDark: 0x6b737a,
    paintBlue: 0x2f5f8a,
    paintGreen: 0x2f6b4f,
    safety: 0xd8a52a,
    safetyDark: 0x8a6a15,
    red: 0xa8322c,
    black: 0x24282c,
    cardboard: 0xa8845a,
    wood: 0x9a7a4e,
    drumBlue: 0x27506e,
    white: 0xc6ccd1,
    glass: 0xa8c8d8
  };

  /* ------------------------------------------------------------------ */
  /* أدوات بناء الهندسة                                                  */
  /* ------------------------------------------------------------------ */

  function Builder() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.tris = 0;
  }

  var _v = new T.Vector3();
  var _n = new T.Vector3();
  var _nm = new T.Matrix3();
  var _c = new T.Color();

  // بيضيف geometry بعد تحويل، وبلون لكل رأس (عشان خامة واحدة تخدم الصالة كلها)
  Builder.prototype.add = function (geo, mtx, color, tint) {
    var g = geo.index ? geo.toNonIndexed() : geo;
    var p = g.attributes.position;
    var n = g.attributes.normal;
    _nm.getNormalMatrix(mtx);
    _c.set(color);
    if (tint) { _c.offsetHSL(0, 0, tint); }
    for (var i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(mtx);
      this.pos.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize();
      this.nor.push(_n.x, _n.y, _n.z);
      // تفاوت بسيط في اللون حسب المكان: بيمنع الأسطح الكبيرة إنها تبان مسطحة
      var g1 = Math.sin(_v.x * 7.13 + _v.y * 3.7 + _v.z * 5.31) * 43758.5453;
      var gr = 0.94 + ((g1 - Math.floor(g1)) * 0.11);
      this.col.push(_c.r * gr, _c.g * gr, _c.b * gr);
    }
    this.tris += p.count / 3;
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  };

  Builder.prototype.mesh = function (opts) {
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    var m = new T.MeshStandardMaterial(Object.assign({
      vertexColors: true, roughness: 0.78, metalness: 0.12
    }, opts || {}));
    var mesh = new T.Mesh(g, m);
    mesh.frustumCulled = true;
    return mesh;
  };

  var _mtx = new T.Matrix4();
  var _q = new T.Quaternion();
  var _e = new T.Euler();
  var _s = new T.Vector3();
  var _p = new T.Vector3();

  function M(x, y, z, rx, ry, rz, sx, sy, sz) {
    _p.set(x, y, z);
    _e.set(rx || 0, ry || 0, rz || 0);
    _q.setFromEuler(_e);
    _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
    return _mtx.compose(_p, _q, _s);
  }

  function box(B, x, y, z, w, h, d, color, ry, tint) {
    return B.add(new T.BoxGeometry(w, h, d), M(x, y, z, 0, ry || 0, 0), color, tint);
  }

  // أسطوانة: axis = 'y' (افتراضي) أو 'x' أو 'z'
  function cyl(B, x, y, z, r, h, color, axis, seg, tint, rTop) {
    var geo = new T.CylinderGeometry(rTop == null ? r : rTop, r, h, seg || 12, 1, false);
    var rx = 0, rz = 0;
    if (axis === 'x') { rz = Math.PI / 2; }
    else if (axis === 'z') { rx = Math.PI / 2; }
    return B.add(geo, M(x, y, z, rx, 0, rz), color, tint);
  }

  function sphere(B, x, y, z, r, color, seg) {
    return B.add(new T.SphereGeometry(r, seg || 10, seg || 8), M(x, y, z), color);
  }

  // قوس (كوع) ٩٠ درجة: بيتحط في ركن المسار
  function elbow(B, x, y, z, r, tube, color, plane) {
    var geo = new T.TorusGeometry(r, tube, 8, 10, Math.PI / 2);
    var rx = 0, ry = 0, rz = 0;
    if (plane === 'xy') { rz = 0; }
    else if (plane === 'yz') { ry = Math.PI / 2; }
    else if (plane === 'xz') { rx = Math.PI / 2; }
    return B.add(geo, M(x, y, z, rx, ry, rz), color);
  }

  // فلانشة: قرص + دايرة مسامير
  function flange(B, x, y, z, axis, d, color) {
    var r = d * 0.62;
    var h = 0.022;
    if (axis === 'x') {
      cyl(B, x, y, z, r, h, color, 'x', 14);
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2;
        cyl(B, x, y + Math.sin(a) * r * 0.72, z + Math.cos(a) * r * 0.72, 0.009, h * 1.7, COL.steelDark, 'x', 6);
      }
    } else if (axis === 'z') {
      cyl(B, x, y, z, r, h, color, 'z', 14);
      for (var j = 0; j < 8; j++) {
        var b = (j / 8) * Math.PI * 2;
        cyl(B, x + Math.sin(b) * r * 0.72, y + Math.cos(b) * r * 0.72, z, 0.009, h * 1.7, COL.steelDark, 'z', 6);
      }
    } else {
      cyl(B, x, y, z, r, h, color, 'y', 14);
      for (var k = 0; k < 8; k++) {
        var c = (k / 8) * Math.PI * 2;
        cyl(B, x + Math.sin(c) * r * 0.72, y, z + Math.cos(c) * r * 0.72, 0.009, h * 1.7, COL.steelDark, 'y', 6);
      }
    }
  }

  // ماسورة بين نقطتين + فلانشات كل مسافة
  function pipeSeg(B, a, b, d, color, flangeEvery) {
    var ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
    var len = Math.sqrt(ax * ax + ay * ay + az * az);
    if (len < 1e-4) return;
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2;
    var geo = new T.CylinderGeometry(d / 2, d / 2, len, 12, 1, false);
    var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(ax / len, ay / len, az / len));
    var mtx = new T.Matrix4().compose(new T.Vector3(mx, my, mz), q, new T.Vector3(1, 1, 1));
    B.add(geo, mtx, color);
    if (flangeEvery) {
      var n = Math.max(1, Math.floor(len / flangeEvery));
      var axis = Math.abs(ax) > Math.abs(az) ? 'x' : 'z';
      for (var i = 1; i <= n; i++) {
        var t = i / (n + 1);
        flange(B, a[0] + ax * t, a[1] + ay * t, a[2] + az * t, axis, d, COL.pipeDark);
      }
    }
  }

  // مسار مواسير: نقاط + كواع ناعمة عند الأركان
  function pipeRun(B, pts, d, color, flangeEvery, knee) {
    for (var i = 0; i < pts.length - 1; i++) {
      pipeSeg(B, pts[i], pts[i + 1], d, color, flangeEvery);
    }
    if (knee !== false) {
      for (var j = 1; j < pts.length - 1; j++) {
        sphere(B, pts[j][0], pts[j][1], pts[j][2], d * 0.62, color, 10);
      }
    }
  }

  // كلامب على حامل: حلقة + ذراع للحيطة
  function clamp(B, x, y, z, d, toX) {
    B.add(new T.TorusGeometry(d * 0.62, d * 0.10, 6, 12), M(x, y, z, Math.PI / 2, 0, 0), COL.steelDark);
    if (toX != null) {
      box(B, (x + toX) / 2, y, z, Math.abs(toX - x), 0.05, 0.05, COL.steelDark);
    }
  }

  /* ------------------------------------------------------------------ */
  /* خامات مرسومة                                                       */
  /* ------------------------------------------------------------------ */

  function canvasTex(w, h, draw, repeatX, repeatY) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c);
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    else if (T.sRGBEncoding) t.encoding = T.sRGBEncoding;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || 1);
    t.anisotropy = 4;
    return t;
  }

  function rnd(seed) {           // مولد أرقام ثابت عشان المشهد يطلع زي بعضه كل مرة
    var s = seed || 1;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }

  function floorTex() {
    return canvasTex(512, 512, function (g, w, h) {
      g.fillStyle = '#34372f';
      g.fillRect(0, 0, w, h);
      var R = rnd(7);
      // تفاوت لوني في الخرسانة
      for (var i = 0; i < 900; i++) {
        var v = 46 + R() * 26;
        g.fillStyle = 'rgba(' + Math.round(v) + ',' + Math.round(v + 2) + ',' + Math.round(v - 2) + ',' + (0.04 + R() * 0.07) + ')';
        var s = 14 + R() * 40;
        g.fillRect(R() * w, R() * h, s, s);
      }
      // بقع زيت خفيفة
      for (var k = 0; k < 14; k++) {
        g.fillStyle = 'rgba(70,66,60,' + (0.03 + R() * 0.05) + ')';
        g.beginPath();
        g.ellipse(R() * w, R() * h, 10 + R() * 30, 8 + R() * 22, R() * 3, 0, Math.PI * 2);
        g.fill();
      }
      // تفاوت بين الصبات: بقع كبيرة فاتحة وغامقة
      for (var q = 0; q < 7; q++) {
        var cx2 = R() * w, cy2 = R() * h, rr = 60 + R() * 120;
        var pg = g.createRadialGradient(cx2, cy2, 4, cx2, cy2, rr);
        var up = R() > 0.5;
        pg.addColorStop(0, up ? 'rgba(96,99,92,.16)' : 'rgba(38,40,36,.22)');
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = pg; g.fillRect(cx2 - rr, cy2 - rr, rr * 2, rr * 2);
      }
      // خطوط فواصل الصبة
      g.strokeStyle = 'rgba(30,32,28,.75)';
      g.lineWidth = 3;
      g.strokeRect(1, 1, w - 2, h - 2);
    }, 6, 4);
  }

  function claddingTex() {
    // كسوة معدنية: بانلات عريضة بخط حاد بينها، مش حبيبات رأسية
    return canvasTex(512, 512, function (g, w, h) {
      g.fillStyle = '#7c838a';
      g.fillRect(0, 0, w, h);
      var R = rnd(23);
      var pw = 64;                       // بانل ~٠.٩م بعد التكرار
      for (var px = 0; px < w; px += pw) {
        var v = 128 + R() * 8;
        var grad = g.createLinearGradient(px, 0, px + pw, 0);
        grad.addColorStop(0, 'rgb(' + (v - 4) + ',' + (v - 3) + ',' + (v - 2) + ')');
        grad.addColorStop(0.5, 'rgb(' + (v + 3) + ',' + (v + 4) + ',' + (v + 5) + ')');
        grad.addColorStop(1, 'rgb(' + (v - 3) + ',' + (v - 2) + ',' + (v - 1) + ')');
        g.fillStyle = grad;
        g.fillRect(px, 0, pw, h);
        // خط البانل: حاد ورقيق
        g.fillStyle = 'rgba(40,44,48,.42)';
        g.fillRect(px, 0, 1, h);
        g.fillStyle = 'rgba(255,255,255,.07)';
        g.fillRect(px + 1, 0, 1, h);
      }
      // وصلة أفقية واحدة + بقع اتساخ خفيفة
      g.fillStyle = 'rgba(40,44,48,.28)';
      g.fillRect(0, h * 0.52, w, 1);
      for (var k = 0; k < 26; k++) {
        g.fillStyle = 'rgba(48,52,54,' + (0.015 + R() * 0.02) + ')';
        var bw = 20 + R() * 60, bh = 40 + R() * 120;
        g.fillRect(R() * w, R() * h, bw, bh);
      }
    }, 2.2, 2);
  }

  function gratingTex() {
    return canvasTex(64, 64, function (g, w, h) {
      g.fillStyle = '#3a3f44';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#8b939a';
      for (var y = 2; y < h; y += 8) g.fillRect(0, y, w, 4);
      g.fillStyle = 'rgba(20,22,25,.8)';
      for (var x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
    }, 1, 1);
  }

  function signTex(kind) {
    return canvasTex(128, 128, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      if (kind === 'exit') {
        g.fillStyle = '#1f7a3d'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff';
        g.fillRect(84, 30, 14, 60);
        g.beginPath(); g.moveTo(30, 60); g.lineTo(70, 34); g.lineTo(70, 50); g.lineTo(84, 50);
        g.lineTo(84, 70); g.lineTo(70, 70); g.lineTo(70, 86); g.closePath(); g.fill();
      } else if (kind === 'eyewash') {
        g.fillStyle = '#1f7a3d'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 48, 22, 0, Math.PI * 2); g.fill();
        g.fillRect(52, 74, 24, 26);
      } else if (kind === 'hazard') {
        g.fillStyle = '#e8b428'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#222'; g.beginPath();
        g.moveTo(64, 18); g.lineTo(112, 104); g.lineTo(16, 104); g.closePath(); g.fill();
        g.fillStyle = '#e8b428'; g.fillRect(58, 44, 12, 34); g.fillRect(58, 86, 12, 10);
      } else {                       // لوحة خط إنتاج
        g.fillStyle = '#2b3138'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f0a92b'; g.fillRect(6, 6, w - 12, 6);
        g.fillStyle = '#dfe3e6';
        g.font = 'bold 44px monospace'; g.textAlign = 'center';
        g.fillText('L-101', 64, 74);
        g.font = 'bold 16px monospace';
        g.fillText('FILLING', 64, 100);
      }
    }, 1, 1);
  }

  function labelTex(text, bg) {
    return canvasTex(256, 64, function (g, w, h) {
      g.fillStyle = bg || 'rgba(20,24,28,0.85)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e9eef2';
      g.font = 'bold 34px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 2);
    }, 1, 1);
  }

  // خامة بروز (bump) رمادية من ضوضاء: بتخلي الأرضية والحيطة تلمع بشكل غير منتظم
  function bumpTex(seed, cell) {
    return canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      var R = rnd(seed || 3);
      var c = cell || 4;
      for (var y = 0; y < h; y += c) {
        for (var x = 0; x < w; x += c) {
          var v = 96 + R() * 64;
          g.fillStyle = 'rgb(' + (v | 0) + ',' + (v | 0) + ',' + (v | 0) + ')';
          g.fillRect(x, y, c, c);
        }
      }
    }, 4, 4);
  }

  // شريط الليبل على الأزازة
  function bottleLabelTex() {
    return canvasTex(256, 128, function (g, w, h) {
      g.fillStyle = '#f2f4f2'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1d5f8a'; g.fillRect(0, 0, w, 26);
      g.fillStyle = '#c9352c'; g.fillRect(0, h - 22, w, 22);
      g.fillStyle = '#1d5f8a';
      g.font = 'bold 44px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('SALLAM', w / 2, h / 2 + 2);
      g.fillStyle = 'rgba(0,0,0,.18)';
      for (var i = 0; i < 6; i++) g.fillRect(i * 44 + 8, 34, 3, h - 60);
    }, 1, 1);
  }

  // كرتونة مطبوعة: بند نقش، شريط لاصق، وعلامة
  function cartonTex() {
    return canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#b08a5c'; g.fillRect(0, 0, w, h);
      var R = rnd(41);
      for (var i = 0; i < 240; i++) {
        g.fillStyle = 'rgba(' + (150 + R() * 40 | 0) + ',' + (115 + R() * 30 | 0) + ',' + (70 + R() * 25 | 0) + ',' + (0.06 + R() * 0.1) + ')';
        g.fillRect(R() * w, R() * h, 6 + R() * 24, 3 + R() * 10);
      }
      // شريط لاصق في النص
      g.fillStyle = 'rgba(214,204,180,.85)';
      g.fillRect(w / 2 - 14, 0, 28, h);
      g.fillStyle = 'rgba(120,96,66,.35)';
      g.fillRect(w / 2 - 14, 0, 2, h); g.fillRect(w / 2 + 12, 0, 2, h);
      // علامة ونص
      g.fillStyle = '#2f3b46';
      g.fillRect(24, 34, 46, 46);
      g.fillStyle = '#b08a5c'; g.fillRect(30, 40, 34, 10);
      g.fillStyle = '#2f3b46';
      g.font = 'bold 20px monospace'; g.textAlign = 'left';
      g.fillText('SALLAM', 22, 108);
      g.font = 'bold 14px monospace';
      g.fillText('1/1', 22, 130);
      g.fillRect(22, 140, 70, 3);
      // سهم لفوق
      g.beginPath(); g.moveTo(200, 40); g.lineTo(216, 60); g.lineTo(184, 60); g.closePath(); g.fill();
      g.fillRect(197, 60, 6, 26);
    }, 1, 1);
  }

  root.PlcHallParts = {
    HALL: HALL, LINE: LINE, COL: COL, Builder: Builder, M: M,
    box: box, cyl: cyl, sphere: sphere, elbow: elbow, flange: flange,
    pipeSeg: pipeSeg, pipeRun: pipeRun, clamp: clamp,
    canvasTex: canvasTex, rnd: rnd, floorTex: floorTex, claddingTex: claddingTex,
    gratingTex: gratingTex, signTex: signTex, labelTex: labelTex,
    bumpTex: bumpTex, bottleLabelTex: bottleLabelTex, cartonTex: cartonTex
  };
})(typeof self !== 'undefined' ? self : globalThis);
