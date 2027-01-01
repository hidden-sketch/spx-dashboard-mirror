/* Static dashboard guide; no data requests. */
(function () {
  "use strict";
  function init() {
    var open = document.getElementById("helpOpen");
    var dlg = document.getElementById("helpDlg");
    var close = document.getElementById("helpClose");
    if (!open || !dlg || !close) return;
    function hide() {
      if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
      if (open.focus) open.focus();
    }
    open.addEventListener("click", function () {
      if (dlg.showModal) {
        if (!dlg.open) dlg.showModal();
      } else dlg.setAttribute("open", "");
      if (close.focus) close.focus();
    });
    close.addEventListener("click", hide);
    dlg.addEventListener("click", function (e) {
      if (e.target === dlg) {
        var r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) hide();
      }
    });
    document.addEventListener("keydown", function (e) {
      if (dlg.open && e.key === "/") {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
