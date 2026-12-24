/* سَلَّم — المشاريع الموجّهة
 *
 * كل مشروع: وصف، الخطوات اللي الطالب بيعملها، والسيناريوهات اللي المحقق بيشغّلها
 * على برنامجه. السيناريو بيتكتب مرة واحدة وبيتحكم في أي برنامج — الطالب حر
 * يكتب أي شكل، المهم السلوك.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcProjects = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  return [
    {
      id: 'proj-motor',
      name: 'مشروع ١ — تشغيل وإيقاف موتور بقفل ذاتي',
      brief: 'موتور بيشتغل بزرار تشغيل ويفضل شادّ بعد ما تسيبه، وبيقف بزرار إيقاف، والأوفرلود بيمنعه من إنه يشتغل.',
      steps: [
        'حط زرار التشغيل (I0.0) في المسار، وبعده زرار الإيقاف (I0.1) بتلامس مقفول (NC).',
        'حط الأوفرلود (I0.2) بتلامس مقفول (NC) كمان في نفس المسار.',
        'ضيف تفريع متوازي حوالين زرار التشغيل فيه تلامس مفتوح على الموتور نفسه (Q0.0) — ده القفل الذاتي.',
        'خلّي المخرج ملف عادي على Q0.0 (مش SET).'
      ],
      inputs: ['I0.0', 'I0.1', 'I0.2'],
      outputs: ['Q0.0'],
      scenarios: [
        {
          id: 'start-seal',
          title: 'التشغيل والقفل الذاتي',
          duration: 2200,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 700, expect: [{ addr: 'Q0.0', eq: true, msg: 'دوسة التشغيل لازم تشدّ الموتور' }] },
            { at: 1600, expect: [{ addr: 'Q0.0', eq: true, msg: 'الموتور لازم يفضل شادّ بعد ما تسيب زرار التشغيل (قفل ذاتي)' }] }
          ]
        },
        {
          id: 'stop',
          title: 'الإيقاف',
          duration: 2600,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1200, press: 'stop' },
            { at: 1420, release: 'stop' },
            { at: 1900, expect: [{ addr: 'Q0.0', eq: false, msg: 'زرار الإيقاف لازم يفصل الموتور' }] },
            { at: 2300, expect: [{ addr: 'Q0.0', eq: false, msg: 'والموتور يفضل واقف بعد ما تسيب زرار الإيقاف' }] }
          ]
        },
        {
          id: 'overload-blocks',
          title: 'الأوفرلود بيمنع التشغيل',
          duration: 2000,
          steps: [
            { at: 100, overload: true },
            { at: 400, press: 'start' },
            { at: 620, release: 'start' },
            { at: 900, expect: [{ addr: 'Q0.0', eq: false, msg: 'والأوفرلود فاصل، دوسة التشغيل مالهاش لازمة' }] },
            {
              at: 1500,
              window: [{ addr: 'Q0.0', eq: false, from: 400, to: 1500, msg: 'الموتور عمره ما شدّ طول ما الأوفرلود فاصل' }]
            }
          ]
        },
        {
          id: 'overload-trips',
          title: 'الأوفرلود أثناء التشغيل بيفصل',
          duration: 3200,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1400, overload: true },
            { at: 1900, expect: [{ addr: 'Q0.0', eq: false, msg: 'لو الأوفرلود فصل والموتور شغال، الموتور لازم يقف' }] }
          ]
        }
      ]
    },

    {
      id: 'proj-counter',
      name: 'مشروع ٢ — عدّ ٥ قطع وإيقاف السير',
      brief: 'السير بيمشي بزرار تشغيل، وكل قطعة بتعدّي على الحساس (I0.3) بتتعدّ مرة واحدة. عند القطعة الخامسة السير يقف لوحده واللمبة تنوّر، وزرار إعادة الضبط (I0.4) بيبدأ العدّ من الأول.',
      steps: [
        'السير (Q0.2) بقفل ذاتي على زرار التشغيل، ومتسلسل مع NC للإيقاف والأوفرلود.',
        'حط تلامس مقفول للعدّاد (C1) في مسار السير عشان يقف عند الحد.',
        'عداد CTU على I0.3 بحد ٥.',
        'لمبة (Q0.1) على تلامس مفتوح للعدّاد C1 (بيبقى ١ لما يوصل الحد).',
        'رنق تصفير: I0.4 → RES C1.'
      ],
      inputs: ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4'],
      outputs: ['Q0.1', 'Q0.2'],
      scenarios: [
        {
          id: 'conveyor-runs',
          title: 'السير بيمشي',
          duration: 1800,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 900, expect: [{ addr: 'Q0.2', eq: true, msg: 'السير لازم يمشي بعد دوسة التشغيل' }] }
          ]
        },
        {
          id: 'count-five',
          title: 'خمس قطع وبعدين وقوف',
          duration: 9000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 6500, expect: [{ addr: 'C1', acc: 5, msg: 'العدّاد لازم يوصل ٥ بعد خمس قطع' }] },
            { at: 7200, expect: [{ addr: 'Q0.2', eq: false, msg: 'السير لازم يقف لوحده عند الحد' }] },
            { at: 7200, expect: [{ addr: 'Q0.1', eq: true, msg: 'لمبة «امتلت» لازم تنوّر' }] }
          ]
        },
        {
          id: 'reset',
          title: 'إعادة الضبط',
          duration: 9000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 7000, press: 'reset' },
            { at: 7220, release: 'reset' },
            { at: 7600, expect: [{ addr: 'C1', acc: 0, msg: 'زرار إعادة الضبط لازم يصفّر العدّاد' }] },
            { at: 7600, expect: [{ addr: 'Q0.1', eq: false, msg: 'ولمبة «امتلت» تطفي' }] }
          ]
        }
      ]
    }
  ];
});
