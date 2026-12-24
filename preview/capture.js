/* وضع التصوير: يشيل كل حاجة ما عدا الكانفس ويملا الشاشة بيه */
(function () {
  'use strict';
  function apply(on) {
    var cv = document.querySelector('.plant3d-canvas');
    if (!cv) { document.body.classList.toggle('capture', !!on); return !!on; }
    if (on) {
      document.body.classList.add('capture');
      var el = cv;
      while (el && el.parentElement && el !== document.body) {
        var parent = el.parentElement;
        Array.prototype.forEach.call(parent.children, function (sib) {
          if (sib !== el) { sib.setAttribute('data-cap-hidden', '1'); sib.style.setProperty('display', 'none', 'important'); }
        });
        el = parent;
      }
      var stage = cv.parentElement;
      if (stage) {
        stage.style.setProperty('position', 'fixed', 'important');
        stage.style.setProperty('inset', '0', 'important');
        stage.style.setProperty('width', '100vw', 'important');
        stage.style.setProperty('height', '100vh', 'important');
      }
    } else {
      document.body.classList.remove('capture');
      Array.prototype.forEach.call(document.querySelectorAll('[data-cap-hidden]'), function (n) {
        n.style.removeProperty('display'); n.removeAttribute('data-cap-hidden');
      });
      var st = cv.parentElement;
      if (st) { st.style.removeProperty('position'); st.style.removeProperty('inset');
        st.style.removeProperty('width'); st.style.removeProperty('height'); }
    }
    window.dispatchEvent(new Event('resize'));
    return !!on;
  }
  window.__capture = apply;
  window.addEventListener('load', function () {
    if (/[?&#]capture(=1)?\b/.test(location.href)) setTimeout(function () { apply(true); }, 400);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'c' && e.altKey) apply(!document.body.classList.contains('capture'));
  });
  var api = (window.__sallam = window.__sallam || {});
  api.captureMode = apply;
})();
