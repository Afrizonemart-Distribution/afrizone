// Phones: the docs list is a sideways row; bring the open document into view.
(function () {
  var cur = document.querySelector('.docnav [aria-current="page"]');
  var nav = cur && cur.parentElement;
  if (nav && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft = cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
  }
})();
