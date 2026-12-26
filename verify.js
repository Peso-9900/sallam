/* سَلَّم — المحقق (Verifier)
 *
 * المحقق مابيقارنش كود الطالب بحل. بيشغّل برنامجه على سيناريو حقيقي (دوس تشغيل،
 * استنى، دوس إيقاف، فصل أوفرلود...) وبيسجّل اللي المخرجات عملته، وبعدين يحكم على
 * السلوك: الموتور فضل شادّ بعد ما سبت الزرار؟ ولا وقع؟
 *
 * عشان الحكم يبقى عادل ومتكرر، السيناريو بيمشي على الساعة الافتراضية بخطوة ثابتة
 * (٢٠ مللي). نفس البرنامج بيدّي نفس النتيجة بالظبط في كل مرة.
 *
 * أنواع الفحص:
 *   { at, addr, eq }                    بت لازم تساوي قيمة في لحظة معينة
 *   { at, addr, word, eq }              كلمة MW لازم تساوي قيمة
 *   { from, to, addr, eq }              بت لازم تفضل على القيمة دي طول الفترة (never/always)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'), require('./sim.js'), require('./st.js'));
  } else {
    root.PlcVerify = factory(root.Plc, root.PlcSim, root.PlcST);
  }
})(typeof self !== 'undefined' ? self : globalThis, function (Plc, PlcSim, PlcST) {
  'use strict';

  var STEP = 20;

  function readBit(sim, addr) {
    var p = Plc.parseAddr(addr);
    if (!p) return false;
    return !!sim.engine.getBit(addr);
  }

  function readWord(sim, addr) {
    return sim.engine.getWord(addr);
  }

  // تنفيذ سيناريو واحد على برنامج، وإرجاع نتيجة كل فحص
  function runScenario(program, scenario, opts) {
    var stepMs = (opts && opts.stepMs) || STEP;
    var sim = PlcSim.createSim({ stepMs: stepMs });
    sim.load(program);
    sim.setRunning(false);          // إحنا اللي بنحرّك الساعة، خطوة بخطوة

    var steps = (scenario.steps || []).slice().sort(function (a, b) { return a.at - b.at; });
    var duration = scenario.duration || (steps.length ? steps[steps.length - 1].at + 1000 : 3000);

    var results = [];
    var windows = [];
    steps.forEach(function (st) {
      (st.expect || []).forEach(function (e) {
        results.push({ id: e.id || (scenario.id + ':' + st.at), title: e.msg || 'فحص', ok: null, at: st.at, kind: 'point', spec: e });
      });
      (st.window || []).forEach(function (w) {
        windows.push({ spec: w, ok: true, id: w.id || (scenario.id + ':w' + w.from), title: w.msg || 'فحص فترة' });
      });
    });

    function check(spec, value) {
      if (typeof spec.acc === 'number') return value === spec.acc;
      if (typeof spec.gt === 'number') return Number(value) > spec.gt;
      if (typeof spec.lt === 'number') return Number(value) < spec.lt;
      if (typeof spec.gte === 'number') return Number(value) >= spec.gte;
      if (typeof spec.lte === 'number') return Number(value) <= spec.lte;
      if (typeof spec.eq === 'boolean') return value === spec.eq;
      if (typeof spec.eq === 'number') return value === spec.eq;
      return false;
    }

    // نص المتوقع للعرض: "true" أو ">70" أو "<2" ...
    function expectedLabel(spec) {
      if (typeof spec.acc === 'number') return spec.acc;
      if (spec.plantState) return spec.plantState + ' ' + (spec.eq !== undefined ? spec.eq : '');
      if (typeof spec.gt === 'number') return '>' + spec.gt;
      if (typeof spec.lt === 'number') return '<' + spec.lt;
      if (typeof spec.gte === 'number') return '≥' + spec.gte;
      if (typeof spec.lte === 'number') return '≤' + spec.lte;
      return spec.eq;
    }

    var t = 0;
    while (t <= duration) {
      // الأوامر اللي بتحصل في اللحظة دي (قبل دورة المسح)
      steps.forEach(function (st) {
        if (st.at !== t) return;
        if (st.press) sim.press(st.press);
        if (st.release) sim.release(st.release);
        if (st.overload !== undefined) {
          if (!!st.overload !== !!sim.plant.ins.overload) sim.toggleOverload();
        }
        if (st.write) sim.writeBit(st.write.addr, st.write.v);
        if (st.writeWord) sim.writeWord(st.writeWord.addr, st.writeWord.v);
        // تغيير حالة المعدة مباشرة (مثال: ننزّل منسوب الخزان عشان نجرب إعادة التعبئة)
        if (st.plant) { try { Object.assign(sim.plant.state, st.plant); } catch (e) {} }
        if (st.devAlarm && sim.setDevAlarm) sim.setDevAlarm(st.devAlarm);
      });

      sim.stepOnce();

      // الفحوصات اللحظية بعد الدورة
      results.forEach(function (r) {
        if (r.at !== t || r.ok !== null) return;
        var v;
        if (typeof r.spec.acc === 'number') {
          var cp = Plc.parseAddr(r.spec.addr);
          var cc = cp && sim.engine.counters['C' + cp.index];
          v = cc ? cc.acc : 0;
        } else if (r.spec.plantState) {
          v = (sim.plant && sim.plant.state) ? sim.plant.state[r.spec.plantState] : undefined;
        } else if (r.spec.real) {
          v = sim.engine.getReal(r.spec.addr);
        } else if (typeof r.spec.word === 'number' || r.spec.word === true) {
          v = readWord(sim, r.spec.addr);
        } else {
          v = readBit(sim, r.spec.addr);
        }
        r.ok = check(r.spec, v);
        r.actual = v;
        r.expected = expectedLabel(r.spec);
      });

      // فحوصات الفترة
      windows.forEach(function (w) {
        if (t < w.spec.from || t > w.spec.to || !w.ok) return;
        var v = (w.spec.real ? sim.engine.getReal(w.spec.addr) : (w.spec.word ? readWord(sim, w.spec.addr) : readBit(sim, w.spec.addr)));
        if (!check(w.spec, v)) { w.ok = false; w.actual = v; w.at = t; }
      });

      t += stepMs;
    }

    windows.forEach(function (w) {
      results.push({
        id: w.id, title: w.title, ok: w.ok, kind: 'window',
        actual: w.actual, expected: expectedLabel(w.spec), at: w.at
      });
    });

    // أي فحص مالحقش يتقيّم = فشل (مش بنسيب فحص مجهول يعدّي)
    results.forEach(function (r) {
      if (r.ok === null) { r.ok = false; r.unknown = true; }
    });

    return results;
  }

  // فحوصات ثابتة على البرنامج نفسه (قبل أي تشغيل) — للسلم ولـST
  function staticChecks(program) {
    var out = [];
    var hasLadder = !!(program.rungs && program.rungs.length);
    var hasSt = !!(program.st && String(program.st).trim());

    if (!hasLadder && !hasSt) {
      out.push({
        id: 'static:empty',
        title: 'البرنامج فاضي — مفيش رنقات ولا كود ST، فمفيش سلوك يتقيّم',
        ok: false
      });
      return out;
    }

    if (hasLadder) {
      var errs = Plc.validate(program);
      out.push({
        id: 'static:valid',
        title: 'البرنامج سليم (مفيش أخطاء عناوين أو عناصر ناقصة)',
        ok: errs.length === 0,
        detail: errs.slice(0, 3).join(' · ')
      });
    }

    // كود ST بيتترجم فعلاً قبل ما نحكم على سلوكه
    if (hasSt) {
      if (!PlcST) {
        out.push({ id: 'static:st', title: 'مترجم Structured Text متاح', ok: false });
      } else {
        var prep = PlcST.prepare(program.st);
        out.push({
          id: 'static:st',
          title: 'كود Structured Text بيترجم من غير أخطاء',
          ok: !!prep.ok,
          detail: (prep.errors || []).slice(0, 3).map(function (e) { return 'سطر ' + e.line + ': ' + e.msg; }).join(' · ')
        });
      }
    }

    var writesInput = false;
    (program.rungs || []).forEach(function (r) {
      var a = r.out && r.out.addr ? String(r.out.addr).toUpperCase() : '';
      if (a.indexOf('I') === 0 && ['coil', 'set', 'reset', 'ONS', 'OSF'].indexOf(r.out.kind) !== -1) writesInput = true;
    });
    out.push({
      id: 'static:no-input-write',
      title: 'مفيش كتابة على المدخلات',
      ok: !writesInput
    });
    return out;
  }

  function run(program, project, opts) {
    var results = staticChecks(program);
    (project.scenarios || []).forEach(function (sc) {
      var r = runScenario(program, sc, opts);
      r.forEach(function (x) { x.scenario = sc.title; results.push(x); });
    });
    var passed = results.filter(function (r) { return r.ok; }).length;
    return {
      project: project.id,
      total: results.length,
      passed: passed,
      failed: results.length - passed,
      ok: passed === results.length,
      checks: results
    };
  }

  /* نفس الفحص لكن سيناريو واحد كل دورة: الصفحة تفضل مستجيبة ونقدر نعرض تقدّم.
   * النتيجة متطابقة مع run() لأن نفس الدالة (runScenario) بتتنفّذ بنفس المدخلات. */
  function runAsync(program, project, opts, onProgress) {
    return new Promise(function (resolve) {
      var results = staticChecks(program);
      var scs = (project.scenarios || []).slice();
      var i = 0;
      var cancelled = false;
      function finish() {
        var passed = results.filter(function (r) { return r.ok; }).length;
        resolve({
          project: project.id,
          total: results.length,
          passed: passed,
          failed: results.length - passed,
          ok: passed === results.length,
          cancelled: cancelled,
          checks: results
        });
      }
      function next() {
        if (opts && opts.cancel && opts.cancel.cancelled) { cancelled = true; return finish(); }
        if (i >= scs.length) return finish();
        var sc = scs[i];
        if (onProgress) { try { onProgress(i, scs.length, sc.title); } catch (e) {} }
        var r = runScenario(program, sc, opts);
        r.forEach(function (x) { x.scenario = sc.title; results.push(x); });
        i++;
        setTimeout(next, 0);
      }
      next();
    });
  }

  return { run: run, runAsync: runAsync, runScenario: runScenario, staticChecks: staticChecks, STEP: STEP };
});
