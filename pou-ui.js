/* سَلَّم — واجهة البلوكات (POU) والهياكل (UDT) */
(function () {
  'use strict';
  var P = window.PlcPou;
  function el(id) { return document.getElementById(id); }
  if (!P) return;

  function api() { return window.PlcAppApi; }
  function program() { var a = api(); return a ? a.program() : null; }

  function typeList(p) {
    return P.builtins().concat(p.pous || []);
  }

  function renderTypes() {
    var p = program(); if (!p) return;
    var sel = el('pou-type'); if (!sel) return;
    var cur = sel.value;
    sel.innerHTML = '';
    typeList(p).forEach(function (t) {
      var o = document.createElement('option');
      o.value = t.id; o.textContent = t.name;
      sel.appendChild(o);
    });
    if (cur) sel.value = cur;
    renderParams();
  }

  function renderParams() {
    var p = program(); if (!p) return;
    var box = el('pou-params'); if (!box) return;
    var sel = el('pou-type');
    var t = typeList(p).filter(function (x) { return x.id === (sel && sel.value); })[0];
    box.innerHTML = '';
    if (!t) return;
    (t.params || []).forEach(function (pr) {
      var wrap = document.createElement('label');
      wrap.className = 'mb-num';
      wrap.style.minWidth = '150px';
      var span = document.createElement('span');
      span.textContent = pr.label || pr.name;
      span.style.fontSize = '11px';
      span.style.color = '#8ea0b5';
      var inp = document.createElement('input');
      inp.className = 'input';
      inp.id = 'pou-p-' + pr.name;
      if (pr.value !== undefined) inp.value = pr.value;
      inp.placeholder = pr.addr ? 'عنوان' : 'قيمة';
      wrap.appendChild(span);
      wrap.appendChild(inp);
      box.appendChild(wrap);
    });
  }

  function renderList() {
    var p = program(); if (!p) return;
    var box = el('pou-list'); if (!box) return;
    box.innerHTML = '';
    var insts = p.instances || [];
    if (!insts.length) {
      box.innerHTML = '<p class="hint">مفيش بلوكات لسه. اختار نوع، اكتب اسم، واملأ العناوين وبعدين «أضف بلوك».</p>';
      if (el('pou-status')) el('pou-status').textContent = 'مفيش بلوكات';
      return;
    }
    var total = 0;
    insts.forEach(function (inst) {
      var rungs = P.expandInstance(p, inst);
      total += rungs.length;
      var miss = P.missingParams(p, inst);
      var row = document.createElement('div');
      row.className = 'io-row';
      var t = typeList(p).filter(function (x) { return x.id === inst.typeId; })[0];
      var name = document.createElement('span');
      name.className = 'io-name';
      name.textContent = (inst.name || '(بدون اسم)') + ' — ' + (t ? t.name : inst.typeId);
      var info = document.createElement('span');
      info.className = 'io-val';
      info.textContent = rungs.length + ' رنق' + (miss.length ? ' · ناقص: ' + miss.join('، ') : '');
      var del = document.createElement('button');
      del.className = 'mini-btn';
      del.type = 'button';
      del.textContent = 'حذف';
      del.addEventListener('click', function () {
        p.instances = p.instances.filter(function (x) { return x.id !== inst.id; });
        var a = api(); if (a) { a.save(); a.reload(); }
        renderList();
      });
      row.appendChild(name); row.appendChild(info); row.appendChild(del);
      box.appendChild(row);
    });
    if (el('pou-status')) el('pou-status').textContent = insts.length + ' بلوك · ' + total + ' رنق موسّعة';
  }

  function addInstance() {
    var p = program(); if (!p) return;
    var sel = el('pou-type');
    var t = typeList(p).filter(function (x) { return x.id === (sel && sel.value); })[0];
    if (!t) return;
    var map = {}, missing = [];
    (t.params || []).forEach(function (pr) {
      var inp = el('pou-p-' + pr.name);
      var v = inp ? inp.value.trim() : '';
      if (pr.addr) {
        if (!v) { missing.push(pr.label || pr.name); return; }
        map[pr.name] = v.toUpperCase();
      } else if (v !== '') {
        map[pr.name] = Number(v);
      }
    });
    if (missing.length) {
      var a0 = api(); if (a0) a0.toast('ناقص عنوان: ' + missing.join('، '), true);
      return;
    }
    P.normalize(p);
    p.instances.push({ id: 'in' + Date.now().toString(36), typeId: t.id, name: (el('pou-name').value || '').trim() || t.name, map: map });
    var a = api();
    if (a) { a.save(); a.reload(); a.toast('البلوك اتضاف — الرنقات الموسّعة بقت شغالة'); }
    if (el('pou-name')) el('pou-name').value = '';
    renderList();
  }

  function renderCustom() {
    var p = program(); if (!p) return;
    var box = el('pou-custom'); if (!box) return;
    box.innerHTML = '';
    var list = p.pous || [];
    if (!list.length) {
      box.innerHTML = '<p class="hint">مفيش بلوكات مخصصة لسه. اكتب اسم ورموز فوق، واضغط «أنشئ بلوك»، وبعدين «حرّر الجسم».</p>';
      return;
    }
    list.forEach(function (fb) {
      var row = document.createElement('div');
      row.className = 'io-row';
      var name = document.createElement('span');
      name.className = 'io-name';
      var rungs = (fb.body || []).length;
      name.textContent = fb.name + ' — ' + (fb.params || []).length + ' رمز · ' + (rungs ? rungs + ' رنق' : 'الجسم فاضي');
      var edit = document.createElement('button');
      edit.className = 'mini-btn';
      edit.type = 'button';
      edit.textContent = 'حرّر الجسم';
      edit.addEventListener('click', function () {
        var a = api();
        if (!a || !a.pouEnter) return;
        if (!a.pouEnter(fb.id)) a.toast('مش قادر يفتح البلوك', true);
      });
      var del = document.createElement('button');
      del.className = 'mini-btn';
      del.type = 'button';
      del.textContent = 'حذف';
      del.addEventListener('click', function () {
        var used = (p.instances || []).filter(function (i) { return i.typeId === fb.id; });
        if (used.length) {
          var a1 = api(); if (a1) a1.toast('البلوك مستخدم في ' + used.length + ' instance — امسحهم الأول', true);
          return;
        }
        p.pous = p.pous.filter(function (x) { return x.id !== fb.id; });
        var a2 = api(); if (a2) { a2.save(); a2.reload(); }
        renderTypes(); renderCustom();
      });
      row.appendChild(name); row.appendChild(edit); row.appendChild(del);
      box.appendChild(row);
    });
  }

  function addCustom() {
    var p = program(); if (!p) return;
    var nameEl = el('pou-new-name'), parEl = el('pou-new-params');
    var name = nameEl ? nameEl.value.trim() : '';
    var params = P.parseParams(parEl ? parEl.value : '');
    if (!name) { var a0 = api(); if (a0) a0.toast('اكتب اسم البلوك', true); return; }
    if (!params.length) { var a1 = api(); if (a1) a1.toast('لازم رمز واحد على الأقل (زي start = زرار تشغيل)', true); return; }
    if ((p.pous || []).some(function (x) { return x.name === name; })) {
      var a2 = api(); if (a2) a2.toast('فيه بلوك بنفس الاسم', true);
      return;
    }
    P.normalize(p);
    var fb = P.newPou(name, params);
    p.pous.push(fb);
    var a = api();
    if (a) { a.save(); a.reload(); a.toast('البلوك اتضاف — اضغط «حرّر الجسم» عشان تكتب منطقه'); }
    if (nameEl) nameEl.value = '';
    if (parEl) parEl.value = '';
    renderTypes(); renderCustom();
  }

  function renderUdt() {
    var p = program(); if (!p) return;
    var box = el('udt-list'); if (!box) return;
    box.innerHTML = '';
    var udts = p.udts || [];
    if (!udts.length) {
      box.innerHTML = '<p class="hint">مفيش هياكل. مثال: Motor + سرعة على MW5 + حالة على M0.1، وبعدها في ST تقدر تكتب <code>Motor.speed</code>.</p>';
      return;
    }
    udts.forEach(function (u) {
      (u.fields || []).forEach(function (f) {
        var row = document.createElement('div');
        row.className = 'io-row';
        var n = document.createElement('span');
        n.className = 'io-name';
        n.textContent = u.name + '.' + f.name;
        var v = document.createElement('span');
        v.className = 'io-val';
        v.textContent = f.addr;
        var del = document.createElement('button');
        del.className = 'mini-btn';
        del.type = 'button';
        del.textContent = 'حذف';
        del.addEventListener('click', function () {
          u.fields = u.fields.filter(function (x) { return x !== f; });
          p.udts = p.udts.filter(function (x) { return (x.fields || []).length; });
          var a = api(); if (a) a.save();
          renderUdt();
        });
        row.appendChild(n); row.appendChild(v); row.appendChild(del);
        box.appendChild(row);
      });
    });
  }

  function addUdtField() {
    var p = program(); if (!p) return;
    var name = (el('udt-name').value || '').trim();
    var field = (el('udt-field').value || '').trim();
    var addr = (el('udt-addr').value || '').trim().toUpperCase();
    if (!name || !field || !addr) {
      var a0 = api(); if (a0) a0.toast('لازم اسم الهيكل واسم الحقل والعنوان', true);
      return;
    }
    P.normalize(p);
    var u = p.udts.filter(function (x) { return x.name === name; })[0];
    if (!u) { u = { id: 'udt' + Date.now().toString(36), name: name, fields: [] }; p.udts.push(u); }
    u.fields.push({ name: field, addr: addr });
    var a = api(); if (a) { a.save(); a.toast('الحقل اتضاف'); }
    el('udt-field').value = ''; el('udt-addr').value = '';
    renderUdt();
  }

  function init() {
    if (!el('pou-card')) return;
    renderTypes(); renderList(); renderCustom(); renderUdt();
    if (el('pou-type')) el('pou-type').addEventListener('change', renderParams);
    if (el('pou-add')) el('pou-add').addEventListener('click', addInstance);
    if (el('udt-add')) el('udt-add').addEventListener('click', addUdtField);
    if (el('pou-new-add')) el('pou-new-add').addEventListener('click', addCustom);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 300); });
  else setTimeout(init, 300);

  window.PlcPouUi = { refresh: function () { renderTypes(); renderList(); renderCustom(); renderUdt(); } };
})();
