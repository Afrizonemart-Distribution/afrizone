// AZM Part Time landing page. Everything here is an extra: the page reads and
// works the same with this file switched off or failed to load.

// Kill-switch for animation. Set to false and redeploy to stop every
// animation on the page (the blobs, phone float, marquee, phone-dock slide).
// Visitors who ask their device for reduced motion never get them anyway.
const MOTION = true;

(() => {
  const root = document.documentElement;
  if (!MOTION) root.classList.add('no-motion');

  const yr = document.getElementById('yr');
  if (yr) yr.textContent = String(new Date().getFullYear());

  // Nav: a hairline once the page has moved.
  const nav = document.getElementById('nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', window.scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Phone menu: close after a tap on a link, a tap outside, or Escape.
  const menu = document.getElementById('menu');
  if (menu) {
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false; });
    document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
    });
  }

  // Phone dock: slides up once the hero's store buttons are off screen, and
  // steps aside while the closing call to action (which has its own buttons)
  // or the footer is in view.
  const dock = document.getElementById('dock');
  const heroStores = document.getElementById('get');
  const cta = document.getElementById('cta');
  const foot = document.querySelector('footer');
  if (dock && heroStores && 'IntersectionObserver' in window) {
    const seen = new Set();
    const link = dock.querySelector('a');
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) en.isIntersecting ? seen.add(en.target) : seen.delete(en.target);
      const pastHero = heroStores.getBoundingClientRect().bottom < 0;
      const show = pastHero && seen.size === 0;
      dock.classList.toggle('show', show);
      dock.setAttribute('aria-hidden', show ? 'false' : 'true');
      if (link) link.tabIndex = show ? 0 : -1;
    });
    [heroStores, cta, foot].forEach((el) => el && io.observe(el));
  }
})();
