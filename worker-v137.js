/* سَلَّم — العامل (Worker)
 *
 * المحرك والماكينة بيعيشوا هنا، مش في الخيط الرئيسي. الخيط الرئيسي بيرسم بس.
 * الفايدة: الرسم والتحديث مابيأثروش على توقيت دورة المسح، والدورة مابتهزش
 * لو الصفحة اتقلت — وده أساس إن المؤقتات تفضل مضبوطة.
 */
'use strict';

importScripts('engine-v68.js?v=130', 'plant.js', 'process.js', 'line.js', 'bottling-v68.js?v=142', 'st-v68.js?v=124', 'programs-v68.js?v=124', 'sim-v87.js?v=142');

var sim = PlcSim.createSim({ stepMs: 20 });
var lastReal = now();
var lastPost = 0;
var POST_EVERY = 33;      // ٣٠ مرة في الثانية كفاية للعين، وأرخص من ٦٠
var LOOP_EVERY = 4;

function now() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

function post() {
  lastPost = now();
  var s = sim.snapshot();
  self.postMessage(s);
}

function loop() {
  var t = now();
  var dt = t - lastReal;
  lastReal = t;
  sim.tick(dt);
  if (t - lastPost >= POST_EVERY) post();
  setTimeout(loop, LOOP_EVERY);
}

self.onmessage = function (ev) {
  var m = ev.data || {};
  if (m.t === 'ping') { post(); return; }
  if (sim.command(m)) post();
};

self.postMessage({ t: 'ready', stepMs: sim.stepMs });
loop();
