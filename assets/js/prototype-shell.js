/* Prototype shell (not part of the PDF viewer component). */
(function () {
  var drawer = document.getElementById('proto-drawer');
  function openDrawer() { drawer.hidden = false; document.documentElement.style.overflow = 'hidden'; var c = drawer.querySelector('.ant-drawer-close'); c && c.focus(); }
  function closeDrawer() { drawer.hidden = true; document.documentElement.style.overflow = ''; }
  document.addEventListener('click', function (e) {
    if (e.target.closest('.mobile-burger-button')) { openDrawer(); return; }
    if (drawer && !drawer.hidden && (e.target.closest('.ant-drawer-close') || e.target.classList.contains('ant-drawer-mask'))) { closeDrawer(); return; }
    var tab = e.target.closest('.ant-tabs-tab-btn[data-href]');
    if (tab) { location.href = tab.getAttribute('data-href'); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer && !drawer.hidden) closeDrawer(); });
  var b = document.querySelector('.mobile-burger-button'); if (b) b.setAttribute('aria-label', 'Open navigation');
})();
(function () {
  function go(e) {
    var l = e.target.closest('.proto-inner-link');
    if (!l) return;
    if (e.type === 'keydown' && e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation();
    location.href = l.getAttribute('data-href');
  }
  document.addEventListener('click', go, true);
  document.addEventListener('keydown', go, true);
})();
