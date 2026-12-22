/* The menu of the pages without a picture to paint: on a phone the sections
   open from a button, as they do on the front page (site.js). */
(function () {
  var root = document.documentElement, menu = document.querySelector(".menu");
  root.classList.add("has-menu");
  function unfold(yes) {
    root.classList.toggle("menu-open", yes);
    menu.setAttribute("aria-expanded", yes);
  }
  menu.addEventListener("click", function () { unfold(!root.classList.contains("menu-open")); });
  document.addEventListener("click", function (e) { if (e.target.closest("a") || e.target.id === "sections") unfold(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && root.classList.contains("menu-open")) { unfold(false); menu.focus(); } });
  window.matchMedia("(max-width:600px)").addEventListener("change", function () { unfold(false); });
})();
