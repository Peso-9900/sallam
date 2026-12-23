/* برامج تعليمية جاهزة — كل برنامج بيستخدم نفس خريطة المدخلات والمخرجات
 * عشان الماكينة الافتراضية تفضل هي هي وانت بتتنقل بين البرامج.
 *
 *   I0.0  زرار تشغيل (لمسة)        Q0.0  الموتور
 *   I0.1  زرار إيقاف (لمسة)        Q0.1  اللمبة
 *   I0.2  أوفرلود (حرارة زيادة)    Q0.2  السير
 *   I0.3  حساس القطعة              Q0.3  المروحة
 *   I0.4  زرار إعادة الضبط
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcPrograms = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var seq = 0;
  function n(addr, type) { return { id: 'c' + (++seq), kind: 'contact', addr: addr, type: type || 'NO' }; }
  function grp(branches) { return { id: 'g' + (++seq), kind: 'group', branches: branches }; }
  function rung(comment, nodes, out) { return { id: 'r' + (++seq), comment: comment, nodes: nodes, out: out }; }
  function coil(addr) { return { id: 'o' + (++seq), kind: 'coil', addr: addr }; }
  function set(addr) { return { id: 'o' + (++seq), kind: 'set', addr: addr }; }
  function rst(addr) { return { id: 'o' + (++seq), kind: 'reset', addr: addr }; }
  function ton(addr, preset) { return { id: 'o' + (++seq), kind: 'TON', addr: addr, preset: preset }; }
  function tof(addr, preset) { return { id: 'o' + (++seq), kind: 'TOF', addr: addr, preset: preset }; }
  function ctu(addr, preset) { return { id: 'o' + (++seq), kind: 'CTU', addr: addr, preset: preset }; }
  function res(addr) { return { id: 'o' + (++seq), kind: 'RES', addr: addr }; }

  // قفل ذاتي: زرار التشغيل بيفضل شادّ الكونتاكتور بعد ما تسيبه
  function startStopRungs() {
    return [
      rung('تشغيل مع قفل ذاتي: زرار التشغيل بيلف حوالين تلامس الموتور نفسه',
        [grp([[n('I0.0')], [n('Q0.0')]]), n('I0.1', 'NC'), n('I0.2', 'NC')],
        coil('Q0.0'))
    ];
  }

  return [
    {
      id: 'motor-start-stop',
      name: 'تشغيل وإيقاف — قفل ذاتي',
      short: 'قفل ذاتي',
      desc: 'أشهر دايرة في أي ورشة: زرار تشغيل، زرار إيقاف، وأوفرلود. القفل الذاتي هو تلامس الموتور اللي بيلف حوالين زرار التشغيل.',
      note: 'دوس تشغيل: الكهربا بتوصل للملف، الكونتاكتور بيشد، وتلامس Q0.0 بيقفل ويحل محل الزرار. سيبت الزرار — الموتور فاضل شغال. دوس إيقاف: التلامس NC بيفتح، الدايرة تتقطع، والموتور يقف. لو الأوفرلود فصل، الموتور مش هيدور تاني لحد ما ترجّعه.',
      uses: ['Q0.0'],
      rungs: startStopRungs()
    },
    {
      id: 'ton-delay',
      name: 'لمبة بتتأخر ٣ ثواني — TON',
      short: 'TON',
      desc: 'الموتور بيدور، وبعد ٣ ثواني بالظبط اللمبة بتنوّر. لو الموتور وقف قبل الـ ٣ ثواني، المؤقت بيصفّر من الأول.',
      note: 'المؤقت TON بيعدّ طول ما التمكين (IN) واصل. وصل للـ preset؟ المخرج .DN بيشتغل. فقد التمكين؟ بيرجع صفر في نفس الدورة. جرّب: دوس تشغيل، استنى ثانيتين، دوس إيقاف — اللمبة عمرها ما هتنوّر.',
      uses: ['Q0.0', 'Q0.1', 'T1'],
      rungs: startStopRungs().concat([
        rung('المؤقت بيعدّ طول ما الموتور شغال',
          [n('Q0.0')],
          ton('T1', 3000)),
        rung('لما المؤقت يخلص، اللمبة تنوّر',
          [n('T1')],
          coil('Q0.1'))
      ])
    },
    {
      id: 'ctu-batch',
      name: 'عدّ القطع وإيقاف السير — CTU',
      short: 'CTU',
      desc: 'السير بيمشي والقطع بتعدّي على الحساس. عند القطعة الخامسة السير بيقف واللمبة تنوّر — كرتونة اتملت. زرار إعادة الضبط بيبدأ العدّ من الأول.',
      note: 'العداد CTU بيزيد مرة واحدة بس على كل حافة صاعدة — يعني القطعة الواحدة بتتعدّ مرة، مهما فضلت تحت الحساس. لاحظ: بعد ما تدوس ريست والحساس لسه شايف قطعة، العداد مش هيعدّ تاني لحد ما القطعة تعدّي وتيجي واحدة جديدة.',
      uses: ['Q0.1', 'Q0.2', 'C1'],
      rungs: [
        rung('السير بيمشي، وبيقف لوحده لما العدّاد يخلص',
          [grp([[n('I0.0')], [n('Q0.2')]]), n('I0.1', 'NC'), n('C1', 'NC'), n('I0.2', 'NC')],
          coil('Q0.2')),
        rung('كل قطعة بتعدّي على الحساس = عدّة واحدة',
          [n('I0.3')],
          ctu('C1', 5)),
        rung('الكرتونة اتملت',
          [n('C1')],
          coil('Q0.1')),
        rung('إعادة الضبط',
          [n('I0.4')],
          res('C1'))
      ]
    },
    {
      id: 'tof-fan',
      name: 'مروحة بتفضل شغالة ٥ ثواني — TOF',
      short: 'TOF',
      desc: 'المروحة بتشتغل مع الموتور، وبتفضل شغالة ٥ ثواني بعد ما الموتور يقف — تبريد بعد التشغيل.',
      note: 'الـ TOF مقلوب عن الـ TON: التمكين بيشغّل المخرج فورًا، وأول ما التمكين يفصل يبدأ العدّ، والمخرج بيفضل شغال لحد ما العدّ يخلص. جرّب: تشغيل، استنى، إيقاف — المروحة لسه بتلف، وبعد ٥ ثواني تقف لوحدها.',
      uses: ['Q0.0', 'Q0.3', 'T2'],
      rungs: startStopRungs().concat([
        rung('مؤقت تأخير الفصل مربوط بالموتور',
          [n('Q0.0')],
          tof('T2', 5000)),
        rung('المروحة شغالة طول ما المؤقت شغال',
          [n('T2')],
          coil('Q0.3'))
      ])
    },
    {
      id: 'set-reset',
      name: 'تشغيل وإيقاف بـ SET / RESET',
      short: 'SET/RESET',
      desc: 'بدل القفل الذاتي: أمر تشغيل بيثبّت المخرج، وأمر إيقاف بيشيله. أوضح في القراءة، وأخطر لو التلامس اللي بيثبّت فضل مقفول.',
      note: 'الـ SET بيكتب ١ ويسبها مكتوبة حتى لو التمكين فصل. الـ RESET بيكتب ٠. الفرق عن القفل الذاتي إن الحالة محفوظة في المخرج نفسه مش في الدايرة — عشان كده الأوفرلود هنا مش بيفصل الموتور لوحده، ومحتاج أمر إيقاف صريح.',
      uses: ['Q0.0'],
      rungs: [
        rung('أمر تشغيل',
          [n('I0.0')],
          set('Q0.0')),
        rung('أمر إيقاف',
          [n('I0.1')],
          rst('Q0.0'))
      ]
    }
  ];
});
