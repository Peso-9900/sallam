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

  var list = [
    {
      id: 'proj-motor',
      stage: 1,
      refProgram: 'motor-start-stop',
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
      stage: 4,
      refProgram: 'ctu-batch',
      plant: 'conveyor',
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
      refProgram: 'pump-interlock',
      plant: 'bottling',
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
            // ننزّل منسوب الخزان لتحت العوامة الواطية — المفتاح I0.6 بيشتغل من المعدة نفسها
            { at: 100, plant: { tankL: 4 } },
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
      refProgram: 'seq-fill-2s',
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
      stage: 5,
      refProgram: 'dose-3',
      name: 'مشروع ٥ — جرعة بعدّاد (٣ عبوات وبعدين وقوف)',
      brief: 'كل عبوة بتعدّي على الحساس I0.3 بتتحسب مرة واحدة. عند العبوة التالتة الصمام يقفل والسير يقف، ولمبة «الجرعة تمت» Q0.4 تنوّر لحد ما المشغّل يدوس إعادة ضبط I0.7.',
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
          duration: 16000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 15000, expect: [{ addr: 'C1', acc: 3, msg: 'العدّاد لازم يوصل ٣ (كل عبوة بتاخد وقت التعبئة)' }] },
            { at: 15000, expect: [{ addr: 'Q0.0', eq: false, msg: 'السير يقف عند اكتمال الجرعة' }] },
            { at: 15000, expect: [{ addr: 'Q0.4', eq: true, msg: 'ولمبة «الجرعة تمت» تنوّر' }] }
          ]
        },
        {
          id: 'dose-valve-reset',
          title: 'الصمام بيفتح مع السير، وزرار إعادة الضبط بيبدأ جرعة جديدة',
          duration: 18000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 3000, expect: [{ addr: 'Q0.1', eq: true, msg: 'الصمام بيفتح طول ما السير شغال والجرعة لسه مخلصتش' }] },
            { at: 15000, expect: [{ addr: 'C1', acc: 3, msg: 'الجرعة اكتملت على ٣' }] },
            { at: 15000, expect: [{ addr: 'Q0.1', eq: false, msg: 'وبعد اكتمال الجرعة الصمام يقفل' }] },
            { at: 16000, press: 'reset' },
            { at: 16200, release: 'reset' },
            { at: 16800, expect: [{ addr: 'C1', acc: 0, msg: 'زرار إعادة الضبط يصفّر العدّاد' }] },
            { at: 16800, expect: [{ addr: 'Q0.0', eq: true, msg: 'والسير يرجع يمشي لجرعة جديدة' }] },
            { at: 16800, expect: [{ addr: 'Q0.4', eq: false, msg: 'ولمبة «الجرعة تمت» تنطفي' }] }
          ]
        }
      ]
    },
    {
      id: 'proj-pid',
      stage: 6,
      refProgram: 'pid-level',
      name: 'مشروع ٦ — تحكم PID في منسوب الخزان',
      brief: 'المنسوب قياس متغير (MW10) ونقطة الضبط ثابتة (MW13). المطلوب حلقة PID بتطلع أمر للمضخة بين ٠ و١٠٠٪، وبتشتغل على نفس الماسح — لو الكسب عالي هتشوف المنسوب بيتذبذب، ولو التكامل زيادة هتتأخر.',
      steps: [
        'حط بلوك PID ومخرجه على MW12 (أمر المضخة).',
        'القياس PV = MW10، نقطة الضبط SP = MW13.',
        'ابدأ بـKP = 0.9 وKI = 0.4 وKD = 0، وحدود المخرج 0..100.',
        'شغّل وشوف المنسوب بيستقر على نقطة الضبط. جرّب ترفع KP لـ3 وشوف التذبذب.',
        'لو المضخة بتسخن، ده لأن أمرها عالي لفترة — ده سلوك حقيقي للحلقة.'
      ],
      inputs: ['I0.0', 'I0.1'],
      outputs: ['MW12'],
      scenarios: [
          {
            id: 'deviation',
            title: 'إنذار انحراف الحلقة: بيتسجل لما PV يبعد عن SP',
            duration: 6000,
            steps: [
              { at: 200, press: 'start' },
              { at: 420, release: 'start' },
              { at: 500, devAlarm: { band: 5, delayMs: 1000 } },
              { at: 3500, expect: [{ plantState: 'devAlarmCount', gt: 0, msg: 'الإنذار اتسجل في السجل' }] }
            ]
          },
          {
            id: 'pid-manual',
            title: 'وضع يدوي للـPID ورجوع بدون قفزة',
            duration: 6000,
            steps: [
              { at: 200, press: 'start' },
              { at: 420, release: 'start' },
              { at: 1500, write: { addr: 'M0.4', v: true } },
              { at: 1500, writeWord: { addr: 'MW16', v: 40 } },
              { at: 3000, expect: [{ addr: 'MW12', word: true, gte: 38, msg: 'المخرج بقى ٤٠ من الكلمة اليدوية' }] },
              { at: 3000, expect: [{ addr: 'MW12', word: true, lte: 42, msg: 'وبالظبط ٤٠' }] },
              { at: 4000, write: { addr: 'M0.4', v: false } },
              { at: 4200, expect: [{ addr: 'MW12', word: true, gte: 25, msg: 'بعد الرجوع لتلقائي مافيش قفزة لصفر' }] }
            ]
          },
        {
          id: 'tracks',
          title: 'الحلقة بترفع المنسوب لنقطة الضبط',
          duration: 13000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            // السيناريو بيرفع نقطة الضبط لـ٨٠٪ (المنسوب بيبدأ ٦٥٪) عشان الحلقة يبقى عندها شغل حقيقي
            { at: 1000, writeWord: { addr: 'MW13', v: 80 } },
            { at: 2000, expect: [{ addr: 'Q0.3', eq: true, msg: 'الحلقة لازم تشغّل مضخة التغذية لما نقطة الضبط أعلى من المنسوب' }] },
            { at: 2000, expect: [{ addr: 'MW12', word: true, gt: 5, msg: 'مخرج الحلقة (سرعة المضخة) لازم يبقى أكبر من صفر' }] },
            { at: 12000, expect: [{ addr: 'MW10', word: true, gt: 75, msg: 'المنسوب لازم يطلع ناحية نقطة الضبط ٨٠٪ (بدأ ٦٥٪)' }] }
          ]
        },
        {
          id: 'pid-line',
          title: 'الخط كامل تحت تحكم PID: تعبئة، تغطية، عدّاد، إنذار، وتصفير',
          duration: 16000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1000, expect: [{ addr: 'MW13', word: true, eq: 55, msg: 'نقطة الضبط بتتحط ٥٥٪ أول ما الخط يشتغل' }] },
            { at: 2000, expect: [{ addr: 'Q0.0', eq: true, msg: 'السير ماشي' }] },
            { at: 2000, expect: [{ addr: 'Q0.4', eq: true, msg: 'لمبة الخط نوّرة' }] },
            { at: 3600, expect: [{ addr: 'Q0.1', eq: true, msg: 'الصمام فتح لما الأزازة وصلت الفوهة' }] },
            { at: 6500, expect: [{ addr: 'M0.2', eq: true, msg: 'الأزازة اتملت — ذاكرة M0.2' }] },
            { at: 6500, expect: [{ addr: 'Q0.2', eq: true, msg: 'رأس التغطية نزل' }] },
            { at: 6500, window: [{ id: 'pl-m03', from: 6540, to: 6800, addr: 'M0.3', eq: true, msg: 'الغطا اتقفل — ذاكرة M0.3 لازم تتثبت' }] },
            { at: 9000, expect: [{ addr: 'C1', acc: 1, msg: 'عدّاد العبوات = ١' }] },
            { at: 9000, expect: [{ addr: 'M0.2', eq: false, msg: 'الذاكرة M0.2 اتنضفت بعد خروج الأزازة' }] },
            { at: 9000, expect: [{ addr: 'M0.3', eq: false, msg: 'وذاكرة التغطية M0.3 كمان' }] },
            { at: 10000, overload: true },
            { at: 10500, expect: [{ addr: 'Q0.5', eq: true, msg: 'الأوفرلود يولّع الإنذار Q0.5' }] },
            { at: 10700, overload: false },
            { at: 11200, expect: [{ addr: 'Q0.5', eq: false, msg: 'الإنذار ينطفي بعد زوال العطل' }] },
            { at: 12000, press: 'reset' },
            { at: 12200, release: 'reset' },
            { at: 12700, expect: [{ addr: 'C1', acc: 0, msg: 'زرار إعادة الضبط يصفّر العدّاد' }] }
          ]
        }
      ]
    },
    {
      id: 'proj-line',
      stage: 7,
      refProgram: 'bottling-line',
      name: 'مشروع ٧ — خط تعبئة كامل',
      brief: 'ده المشروع الجامع: خزان تغذية بمضخة، سير نقل، صمام تعبئة، رأس تغطية، وعداد عبوات، مع تشغيل/إيقاف/أوفرلود وإعادة ضبط. كل حاجة اتعلمتها في المشاريع اللي فاتت بتتجمع هنا في برنامج واحد بيشغّل خط حقيقي.',
      steps: [
        'ابدأ بقفل ذاتي للخط في M0.0 (تشغيل/إيقاف/أوفرلود).',
        'ضيف مضخة التغذية Q0.3 على M0.0، وصمام التعبئة Q0.1 على M0.0 مع شرط وجود أزازة I0.3.',
        'غطّي الأزازة: رأس التغطية Q0.2 ينزل بعد ما التعبئة تخلص (ذاكرة M0.2).',
        'عدّ العبوات بعدّاد CTU على نبضة الحساس I0.5، وصفّره بـI0.7.',
        'شغّل واختبر: الخط لازم يمشي لوحده ويعبّي ويغطّي من غير تدخل.'
      ],
      inputs: ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'I0.6', 'I0.7'],
      outputs: ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5'],
      scenarios: [
        {
          id: 'line-runs',
          title: 'الخط بيمشي ويعبّي',
          duration: 8000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 3000, expect: [{ addr: 'Q0.0', eq: true, msg: 'سير النقل لازم يمشي' }] },
            { at: 3000, expect: [{ addr: 'Q0.4', eq: true, msg: 'لمبة الخط لازم تنوّر والخط شغال' }] },
            { at: 7000, expect: [{ addr: 'C1', acc: 1, msg: 'عداد العبوات لازم يكون عدّ أزازة واحدة على الأقل' }] },
            // ننزّل منسوب خزان التغذية تحت ٣٠٪ عشان نشوف مضخة التغذية بتشتغل وترجّع المنسوب
            { at: 4200, plant: { tankL: 18 } },
            { at: 5200, expect: [{ addr: 'Q0.3', eq: true, msg: 'لما المنسوب ينزل تحت ٣٠٪ مضخة التغذية لازم تشتغل' }] },
            { at: 7500, expect: [{ addr: 'MW10', word: true, gt: 23, msg: 'المضخة لازم ترفع المنسوب تاني' }] }
          ]
        },
        {
          id: 'vfd-ramp',
          title: 'VFD: منحدر سرعة مش خطوة',
          duration: 5000,
          steps: [
            { at: 100, plant: { drive: { mode: 'vfd', rampMs: 3000, currentLimit: 1.5 } } },
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            // بعد نص ثانية الموتور لسه بيسرّع، مش واصل لسرعته
            { at: 600, expect: [{ plantState: 'motorRpm', lt: 700, msg: 'الموتور بيسرّع تدريجيًا (أقل من ٧٠٠ لفة عند ٠.٦ث)' }] },
            { at: 1500, expect: [{ plantState: 'motorRpm', gt: 400, msg: 'وبعد ١.٥ث السرعة طلعت فوق ٤٠٠' }] },
            { at: 4000, expect: [{ plantState: 'motorRpm', gt: 1300, msg: 'وبعد ٤ث وصل لسرعته الكاملة' }] }
          ]
        },
        {
          id: 'estop',
          title: 'دائرة الأمان بتقطع المخارج',
          duration: 5000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1500, expect: [{ addr: 'Q0.0', eq: true, msg: 'الخط كان شغال قبل الأمان' }] },
            // E-stop حقيقي: بيقطع الحمولة على المعدة، والبرنامج لسه بيطلب التشغيل
            { at: 2000, plant: { estop: true } },
            { at: 3000, expect: [{ addr: 'Q0.0', eq: true, msg: 'البرنامج لسه بيكتب على السير (مش هو اللي وقفه)' }] },
            { at: 3000, expect: [{ plantState: 'conveyor', eq: false, msg: 'والمعدة واقفة لأن دائرة الأمان قطعت' }] },
            { at: 3500, plant: { estop: false } },
            { at: 4500, expect: [{ plantState: 'conveyor', eq: true, msg: 'بعد فك الأمان السير رجع يشتغل' }] }
          ]
        },
        {
          id: 'valve-fault',
          title: 'صمام مقطوع: البرنامج شغال والمعدة مش بتعبّي',
          duration: 7000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1500, plant: { outOpen: ['Q0.1'] } },
            { at: 6000, expect: [{ addr: 'Q0.1', eq: true, msg: 'البرنامج لسه بيفتح الصمام' }] },
            { at: 6000, expect: [{ plantState: 'valve', eq: false, msg: 'والصمام مقطوع فعلاً — الحمولة مش بتستجيب' }] }
          ]
        },
        {
          id: 'valve-lag',
          title: 'زمن استجابة الصمام: التعبئة بتتأخر لحد ما الصمام يفتح',
          duration: 8000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 300, plant: { valveTiming: { openMs: 2000, closeMs: 400 } } },
            { at: 4000, expect: [{ plantState: 'valve', eq: true, msg: 'البرنامج فتح الصمام فعلاً' }] },
            { at: 4000, expect: [{ plantState: 'nozzle', lt: 0.6, msg: 'بس الصمام لسه بيتفتح — مش فتح فورًا' }] },
            { at: 4000, expect: [{ plantState: 'fillPct', eq: 0, msg: 'ولا نقطة تعبئة قبل ما يفتح' }] },
            { at: 7000, expect: [{ plantState: 'nozzle', gt: 0.9, msg: 'بعد ٢ث فتح خالص' }] },
            { at: 7000, expect: [{ plantState: 'fillPct', gt: 10, msg: 'والتعبئة بدأت بعدها' }] }
          ]
        },
        {
          id: 'sensor-noise',
          title: 'ضوضاء الحساس: القراءة بتتذبذب والمتوسط ثابت',
          duration: 6000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 300, plant: { noisePct: 5 } },
            { at: 2000, expect: [{ plantState: 'noisePct', eq: 5, msg: 'الضوضاء مضبوطة على ٥٪' }] },
            { at: 2000, expect: [{ plantState: 'noiseDev', gt: 0.5, msg: 'القراءة نفسها بتتذبذب (انحراف محسوب)' }] }
          ]
        },
        {
          id: 'sensor-filter',
          title: 'فلتر المدخل: الضوضاء بتقل والقراءة تهدى',
          duration: 4000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 300, plant: { noisePct: 5 } },
            { at: 300, plant: { filterTauMs: 1000 } },
            { at: 2000, expect: [{ plantState: 'filterTauMs', eq: 1000, msg: 'الفلتر مضبوط على ثانية' }] },
            { at: 2000, expect: [{ plantState: 'noiseDev', gt: 2, msg: 'القراءة الخام لسه بتتذبذب (ضوضاء ٥٪)' }] },
            { at: 2000, expect: [{ plantState: 'noiseFiltDev', lt: 0.5, msg: 'وبعد الفلتر القراءة هديت' }] }
          ]
        },
        {
          id: 'ai-scale',
          title: 'تحويل المدخل التناظري لوحدات هندسية (٤..٢٠ مللي)',
          duration: 4000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 400, plant: { scale: { lo: 0, hi: 1000 } } },
            { at: 2500, expect: [{ plantState: 'eu', gt: 400, msg: 'المنسوب ~٦٥٪ يبقى ~٦٥٠ لتر على مدى ١٠٠٠' }] },
            { at: 2500, expect: [{ plantState: 'eu', lt: 1000, msg: 'وجوه المدى' }] }
          ]
        },
        {
          id: 'alarm-log',
          title: 'سجل الأحداث: الأوفرلود بيتسجل بوقته',
          duration: 4000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 1500, overload: true },
            { at: 2500, expect: [{ plantState: 'eventCount', gt: 0, msg: 'الحدث اتسجل في السجل' }] },
            { at: 2500, expect: [{ plantState: 'overloadTrips', gt: 0, msg: 'والأوفرلود اتحسب' }] }
          ]
        },
        {
          id: 'aq-out',
          title: 'المخرج التناظري: المضخة بتدي ٢٠ مللي، وقطع السلك بيتكشف',
          duration: 6000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 2500, expect: [{ plantState: 'aqMa', gte: 19, msg: 'المضخة شغالة = ٢٠ مللي' }] },
            { at: 2500, expect: [{ plantState: 'aqOpen', eq: 0, msg: 'السلك سليم' }] },
            { at: 3000, plant: { outOpen: ['Q0.3'] } },
            { at: 4000, expect: [{ plantState: 'aqOpen', eq: 1, msg: 'قطع السلك اتكشف' }] }
          ]
        },
        {
          id: 'stops',
          title: 'الإيقاف بيوقف الخط',
          duration: 5000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 2000, press: 'stop' },
            { at: 2220, release: 'stop' },
            { at: 4000, expect: [{ addr: 'Q0.0', eq: false, msg: 'السير لازم يقف' }] },
            { at: 4000, expect: [{ addr: 'Q0.3', eq: false, msg: 'والمضخة كمان' }] }
          ]
        },
        {
          id: 'line-cycle',
          title: 'دورة كاملة: ذاكرة التعبئة والتغطية، طلب المضخة، الإنذار، وتصفير العدّاد',
          duration: 16000,
          steps: [
            { at: 200, press: 'start' },
            { at: 420, release: 'start' },
            { at: 6400, window: [{ id: 'lc-m02', from: 6400, to: 6800, addr: 'M0.2', eq: true, msg: 'بعد التعبئة ذاكرة M0.2 لازم تتثبت' }] },
            { at: 6540, window: [{ id: 'lc-m03', from: 6540, to: 6800, addr: 'M0.3', eq: true, msg: 'بعد ما الغطا ينزل ذاكرة M0.3 لازم تتثبت' }] },
            { at: 8000, expect: [{ addr: 'M0.2', eq: false, msg: 'بعد ما الأزازة تسيب المحطة الذاكرة M0.2 تتنضف' }] },
            { at: 8000, expect: [{ addr: 'M0.3', eq: false, msg: 'وذاكرة التغطية M0.3 كمان' }] },
            { at: 8500, expect: [{ addr: 'C1', acc: 1, msg: 'الغطا اللي اتقفل اتعدّ (عدّاد = ١)' }] },
            { at: 9000, plant: { tankL: 12 } },
            { at: 10000, expect: [{ addr: 'M0.4', eq: true, msg: 'منسوب تحت ٣٠٪ = طلب مضخة M0.4' }] },
            { at: 10500, plant: { tankL: 95 } },
            { at: 11500, expect: [{ addr: 'M0.4', eq: false, msg: 'ولما المنسوب يوصل فوق ٧٠٪ الطلب يتلغي' }] },
            { at: 12000, overload: true },
            { at: 12500, expect: [{ addr: 'Q0.5', eq: true, msg: 'الأوفرلود يولّع شموس الإنذار Q0.5' }] },
            { at: 12700, overload: false },
            { at: 13200, expect: [{ addr: 'Q0.5', eq: false, msg: 'وبعد ما الأوفرلود يروح الإنذار ينطفي' }] },
            { at: 13500, press: 'reset' },
            { at: 13700, release: 'reset' },
            { at: 14200, expect: [{ addr: 'C1', acc: 0, msg: 'زرار إعادة الضبط يصفّر عدّاد العبوات' }] }
          ]
        }
      ]
    }
  ];
  list.sort(function (a, b) { return (a.stage || 99) - (b.stage || 99); });
  return list;
});
