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
    },
    {
      id: 'proj-interlock',
      stage: 2,
      name: 'مشروع ٣ — محطة ضخ بحمايتين (تشابك)',
      brief: 'مضخة تغذية بتشتغل بزرار تشغيل وتقف بزرار إيقاف، بس ممنوع تشتغل لو الأوفرلود فاصل أو لو مفتاح المنسوب الواطي (I0.6) شغال — الضرر بيحصل لو المضخة لفّت على الهوا.',
      steps: [
        'قفل ذاتي على زرار التشغيل (I0.0) زي المشروع الأول.',
        'في نفس المسار: NC للإيقاف (I0.1)، NC للأوفرلود (I0.2)، وNC لمفتاح المنسوب الواطي (I0.6).',
        'المخرج ملف على مضخة التغذية Q0.3.',
        'اختبر: شغّل، وبعدين افتح مفتاح المنسوب الواطي — المضخة لازم تقف فورًا من غير ما تدوس إيقاف.'
      ],
      inputs: ['I0.0', 'I0.1', 'I0.2', 'I0.6'],
      outputs: ['Q0.3'],
      scenarios: [
        {
          id: 'runs',
          title: 'المضخة بتشتغل',
          duration: 2000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1200, expect: [{ addr: 'Q0.3', eq: true, msg: 'المضخة لازم تشتغل بعد دوسة التشغيل' }] }
          ]
        },
        {
          id: 'overload-trips',
          title: 'الأوفرلود بيفصل المضخة',
          duration: 2600,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1000, overload: true },
            { at: 1800, expect: [{ addr: 'Q0.3', eq: false, msg: 'الأوفرلود لازم يفصل المضخة' }] }
          ]
        },
        {
          id: 'low-level-blocks',
          title: 'منسوب واطي = مفيش تشغيل',
          duration: 2000,
          steps: [
            { at: 100, force: { addr: 'I0.6', v: 1 } },
            { at: 300, press: 'start' },
            { at: 520, release: 'start' },
            { at: 1400, expect: [{ addr: 'Q0.3', eq: false, msg: 'والمفتاح شغال، المضخة ممنوعة تشتغل' }] }
          ]
        }
      ]
    },
    {
      id: 'proj-sequence',
      stage: 3,
      name: 'مشروع ٤ — تسلسل تعبئة بمؤقت',
      brief: 'زرار تشغيل بيفتح صمام التعبئة Q0.1 لمدة ثانيتين بالظبط، وبعدها الصمام يقفل والسير Q0.0 يمشي. المؤقت TON هو اللي بينقل الخطوة، مش الإحساس بالوقت.',
      steps: [
        'قفل ذاتي على I0.0 مع NC للإيقاف I0.1 والأوفرلود I0.2 — ده «الخط شغال» في ذاكرة M0.0.',
        'رنق تاني: M0.0 → مؤقت TON اسمه T1 بزمن ٢٠٠٠ مللي.',
        'رنق الصمام: M0.0 مع NC لـT1.DN → ملف على Q0.1.',
        'رنق السير: M0.0 مع تلامس مفتوح لـT1.DN → ملف على Q0.0.',
        'لاحظ إن الصمام بيفتح في أول لحظة وبيقفل لوحده لما المؤقت يخلص.'
      ],
      inputs: ['I0.0', 'I0.1', 'I0.2'],
      outputs: ['Q0.0', 'Q0.1'],
      scenarios: [
        {
          id: 'valve-first',
          title: 'الصمام بيفتح أول',
          duration: 1800,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 900, expect: [{ addr: 'Q0.1', eq: true, msg: 'الصمام لازم يفتح مع بداية التشغيل' }] },
            { at: 900, expect: [{ addr: 'Q0.0', eq: false, msg: 'والسير لسه واقف — التعبئة الأول' }] }
          ]
        },
        {
          id: 'timer-switches',
          title: 'المؤقت بيقلب الخطوة',
          duration: 4200,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 3200, expect: [{ addr: 'Q0.1', eq: false, msg: 'بعد ثانيتين الصمام لازم يقفل لوحده' }] },
            { at: 3200, expect: [{ addr: 'Q0.0', eq: true, msg: 'والسير يمشي بعد ما التعبئة تخلص' }] }
          ]
        }
      ]
    },
    {
      id: 'proj-dosing',
      stage: 4,
      name: 'مشروع ٥ — جرعة بعدّاد (٣ عبوات وبعدين وقوف)',
      brief: 'كل عبوة بتعدّي على الحساس I0.3 بتتحسب مرة واحدة. عند العبوة التالتة الصمام يقفل والسير يقف، ولمبة «الجرعة تمت» Q0.4 تنوّر لحد ما المشغّل يدوس إعادة ضبط I0.4.',
      steps: [
        'قفل ذاتي للخط في M0.0 (تشغيل/إيقاف/أوفرلود).',
        'عداد CTU على C1 بحد ٣، والعدّ من حساس العبوة I0.3.',
        'السير Q0.0 = M0.0 مع NC لـC1.DN (بيقف عند الحد).',
        'الصمام Q0.1 = M0.0 مع NC لـC1.DN كمان.',
        'اللمبة Q0.4 = تلامس مفتوح لـC1.DN، ورنق تصفير I0.4 → RES C1.'
      ],
      inputs: ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4'],
      outputs: ['Q0.0', 'Q0.1', 'Q0.4'],
      scenarios: [
        {
          id: 'starts',
          title: 'الخط بيمشي',
          duration: 2000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1200, expect: [{ addr: 'Q0.0', eq: true, msg: 'السير لازم يمشي' }] }
          ]
        },
        {
          id: 'dose-complete',
          title: 'بعد ٣ عبوات',
          duration: 9000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 8000, expect: [{ addr: 'C1', acc: 3, msg: 'العدّاد لازم يوصل ٣' }] },
            { at: 8400, expect: [{ addr: 'Q0.0', eq: false, msg: 'السير يقف عند اكتمال الجرعة' }] },
            { at: 8400, expect: [{ addr: 'Q0.4', eq: true, msg: 'ولمبة «الجرعة تمت» تنوّر' }] }
          ]
        }
      ]
    }
  ];
});
