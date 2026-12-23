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
  function mov(dest, a) { return { id: 'o' + (++seq), kind: 'MOV', addr: dest, a: a }; }
  function math(kind, dest, a, b) { return { id: 'o' + (++seq), kind: kind, addr: dest, a: a, b: b }; }
  function cmp(a, op, b) { return { id: 'k' + (++seq), kind: 'compare', a: a, op: op, b: b }; }
  function rto(addr, preset) { return { id: 'o' + (++seq), kind: 'RTO', addr: addr, preset: preset }; }
  function rtr(addr) { return { id: 'o' + (++seq), kind: 'RTR', addr: addr }; }
  function ons(addr) { return { id: 'o' + (++seq), kind: 'ONS', addr: addr }; }
  function screen(id, name, els) { return { id: id, name: name, w: 920, h: 540, elements: els }; }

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
      tags: { 'I0.0': 'زرار تشغيل', 'I0.1': 'زرار إيقاف', 'I0.2': 'أوفرلود', 'Q0.0': 'موتور' },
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
    },
    {
      id: 'arith-weight',
      name: 'وزن الكرتونة — MOV و MUL و CMP',
      short: 'حساب',
      desc: 'العداد بيعدّ القطع، والبرنامج بيحسب الوزن من عدد القطع، ويقارن الوزن بحد أقصى. كل الحساب بيحصل جوه دورة المسح على كلمات MW — مش في الواجهة.',
      note: 'الرنق ٣ بينقل قيمة العدّاد C1 لكلمة MW10. الرنق ٤ بيضرب MW10 × ٢٥٠٠ جرام ويحط الناتج في MW12. الرنق ٥ مش تلامس عادي — ده مقارنة: لو MW12 ≥ ١٠٠٠٠ بيوصل الكهربا للمبة. الترتيب مهم: الرنق ٤ بيقرا MW10 اللي الرنق ٣ كتبه في نفس الدورة، لأن الحل من فوق لتحت.',
      uses: ['Q0.1', 'Q0.2', 'C1', 'MW10', 'MW12'],
      hmi: screen('arith', 'خط التعبئة — لوحة الوزن', [
        { id: 'a_t', type: 'text', x: 22, y: 26, w: 620, h: 44, text: 'خط التعبئة', size: 26, weight: 700 },
        { id: 'a_s', type: 'text', x: 22, y: 68, w: 620, h: 26, text: 'وزن الكرتونة محسوب جوه البرنامج', size: 15, color: '#7d8b9c' },
        { id: 'a_p1', type: 'panel', x: 22, y: 104, w: 420, h: 214, label: 'المعدة' },
        { id: 'a_l1', type: 'lamp', x: 42, y: 146, w: 180, h: 80, label: 'السير', bind: 'Q0.2', color: 'green' },
        { id: 'a_l2', type: 'lamp', x: 242, y: 146, w: 180, h: 80, label: 'وزن زيادة', bind: 'Q0.1', color: 'red' },
        { id: 'a_l3', type: 'lamp', x: 42, y: 232, w: 180, h: 80, label: 'العدّ خلص', bind: 'C1', color: 'amber' },
        { id: 'a_p2', type: 'panel', x: 466, y: 104, w: 432, h: 214, label: 'القياسات' },
        { id: 'a_n1', type: 'numeric', x: 486, y: 140, w: 392, h: 50, label: 'عدد القطع MW10', bind: 'MW10', digits: 2 },
        { id: 'a_n2', type: 'numeric', x: 486, y: 190, w: 392, h: 50, label: 'الوزن MW12', bind: 'MW12', unit: 'جم' },
        { id: 'a_b1', type: 'bar', x: 486, y: 244, w: 392, h: 56, label: 'الوزن / الحد ١٢٥٠٠', bind: 'MW12', min: 0, max: 12500 },
        { id: 'a_p3', type: 'panel', x: 22, y: 338, w: 876, h: 180, label: 'أزرار المشغّل' },
        { id: 'a_btn1', type: 'button', x: 44, y: 386, w: 194, h: 110, label: 'تشغيل', bind: 'I0.0', color: 'green' },
        { id: 'a_btn2', type: 'button', x: 258, y: 386, w: 194, h: 110, label: 'إيقاف', bind: 'I0.1', color: 'red' },
        { id: 'a_btn3', type: 'button', x: 472, y: 386, w: 194, h: 110, label: 'إعادة ضبط', bind: 'I0.4', color: 'amber' },
        { id: 'a_btn4', type: 'button', x: 686, y: 386, w: 194, h: 110, label: 'أوفرلود', bind: 'I0.2', color: 'white' }
      ]),
      rungs: [
        rung('السير بيمشي، وبيقف لما العدّ يخلص',
          [grp([[n('I0.0')], [n('Q0.2')]]), n('I0.1', 'NC'), n('C1', 'NC'), n('I0.2', 'NC')],
          coil('Q0.2')),
        rung('كل قطعة بتعدّي على الحساس = عدّة واحدة',
          [n('I0.3')],
          ctu('C1', 5)),
        rung('عدد القطع اللي اتعدّت ← MW10',
          [n('C1')],
          mov('MW10', 'C1')),
        rung('الوزن = العدد × ٢٥٠٠ جرام ← MW12',
          [n('C1')],
          math('MUL', 'MW12', 'MW10', 2500)),
        rung('تحذير: الوزن عدّى ١٠ كيلو',
          [cmp('MW12', '>=', 10000)],
          coil('Q0.1')),
        rung('إعادة ضبط العدّاد',
          [n('I0.4')],
          res('C1')),
        rung('تصفير العدد',
          [n('I0.4')],
          mov('MW10', 0)),
        rung('تصفير الوزن',
          [n('I0.4')],
          mov('MW12', 0))
      ]
    },
    {
      id: 'hmi-panel',
      name: 'تحكّم من الشاشة — M20 و M21',
      short: 'HMI',
      desc: 'زرار التشغيل والإيقاف على شاشة المشغّل بيكتبوا في بتات ذاكرة (M20 و M21)، والبرنامج هو اللي بيقراها. الزراير الفيزيائية على اللوحة شغالة كمان على نفس الدايرة.',
      note: 'الشاشة مابتوصّلش كهربا. لما تدوس «تشغيل» على الشاشة، بيتكتب ١ في M20 لحظة الضغط، والرنق الأول بيقرا M20 ويعمل القفل الذاتي على Q0.0. زرار الإيقاف على الشاشة بيكتب في M21، والتلامس NC بتاعه بيفتح الدايرة. جرّب تدوس تشغيل من الشاشة وتوقف من زرار اللوحة — نفس الدايرة.',
      uses: ['Q0.0', 'Q0.1', 'T1', 'M20', 'M21'],
      hmi: screen('hmi-motor', 'لوحة المشغّل — تحكّم من الشاشة', [
        { id: 'h_t', type: 'text', x: 22, y: 26, w: 620, h: 44, text: 'لوحة المشغّل', size: 26, weight: 700 },
        { id: 'h_s', type: 'text', x: 22, y: 68, w: 700, h: 26, text: 'الأزرار بتكتب في M20 و M21 — البرنامج بيقراهم', size: 15, color: '#7d8b9c' },
        { id: 'h_p1', type: 'panel', x: 22, y: 104, w: 420, h: 214, label: 'المعدة' },
        { id: 'h_l1', type: 'lamp', x: 42, y: 146, w: 180, h: 80, label: 'الموتور', bind: 'Q0.0', color: 'green' },
        { id: 'h_l2', type: 'lamp', x: 242, y: 146, w: 180, h: 80, label: 'جاهز', bind: 'Q0.1', color: 'amber' },
        { id: 'h_p2', type: 'panel', x: 466, y: 104, w: 432, h: 214, label: 'القياسات' },
        { id: 'h_n1', type: 'numeric', x: 486, y: 150, w: 392, h: 56, label: 'زمن التسخين T1', bind: 'T1', format: 'ms', unit: 'ث' },
        { id: 'h_n2', type: 'numeric', x: 486, y: 210, w: 392, h: 56, label: 'أمر التشغيل M20', bind: 'M20', digits: 1 },
        { id: 'h_p3', type: 'panel', x: 22, y: 338, w: 876, h: 180, label: 'أزرار الشاشة' },
        { id: 'h_btn1', type: 'button', x: 44, y: 386, w: 240, h: 110, label: 'تشغيل (M20)', bind: 'M20', color: 'green' },
        { id: 'h_btn2', type: 'button', x: 300, y: 386, w: 240, h: 110, label: 'إيقاف (M21)', bind: 'M21', color: 'red' },
        { id: 'h_btn3', type: 'button', x: 556, y: 386, w: 240, h: 110, label: 'أوفرفلو', bind: 'I0.2', color: 'white' }
      ]),
      rungs: [
        rung('تشغيل من الشاشة أو من اللوحة، مع قفل ذاتي',
          [grp([[n('M20')], [n('I0.0')], [n('Q0.0')]]), n('M21', 'NC'), n('I0.1', 'NC'), n('I0.2', 'NC')],
          coil('Q0.0')),
        rung('تسخين ثانيتين قبل ما المعدة تبقى جاهزة',
          [n('Q0.0')],
          ton('T1', 2000)),
        rung('لمبة جاهز',
          [n('T1')],
          coil('Q0.1'))
      ]
    },
    {
      id: 'rto-starts',
      name: 'ساعات التشغيل ومرات البدء — RTO و ONS',
      short: 'RTO',
      desc: 'المؤقت الحافظ بيكمّل من حيث وقف بعد ما الموتور يقف — عشان كده هو اللي بيتحط في عدّاد ساعات التشغيل. والنبضة ONS بتعدّ كل بدء مرة واحدة، مهما فضلت داسّ على الزرار.',
      note: 'المؤقت TON بيرجع صفر أول ما التمكين يفصل، فمينفعش يعدّ ساعات تشغيل. الـ RTO بيحتفظ بالقيمة، وبيرجع صفر بأمر RTR بس (زرار إعادة الضبط). جرّب: شغّل ٤ ثواني، وقّف، وشغّل تاني — المؤقت بيكمّل من ٤ مش من صفر. والنبضة M3 بتدّي دورة واحدة بس عند كل تشغيل، عشان كده عدّاد مرات البدء مابيزيدش غير مرة مع كل تشغيل.',
      uses: ['Q0.0', 'Q0.1', 'Q0.3', 'T3', 'C2', 'M3'],
      rungs: [
        rung('تشغيل وإيقاف بقفل ذاتي',
          [grp([[n('I0.0')], [n('Q0.0')]]), n('I0.1', 'NC'), n('I0.2', 'NC')],
          coil('Q0.0')),
        rung('ساعات التشغيل — مؤقت حافظ بيكمّل بعد الوقفة',
          [n('Q0.0')],
          rto('T3', 8000)),
        rung('لمبة الصيانة بعد ٨ ثواني تشغيل متراكمة',
          [n('T3')],
          coil('Q0.1')),
        rung('تصفير عدّاد ساعات التشغيل',
          [n('I0.4')],
          rtr('T3')),
        rung('نبضة واحدة عند كل تشغيل',
          [n('Q0.0')],
          ons('M3')),
        rung('عدّ مرات البدء',
          [n('M3')],
          ctu('C2', 3)),
        rung('تصفير عدّاد البدء',
          [n('I0.4')],
          res('C2')),
        rung('بعد ٣ مرات بدء: المروحة تفضل شغالة',
          [n('C2')],
          coil('Q0.3'))
      ]
    }
  ];
});
