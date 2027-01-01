/* Page transition: the old page breaks up into square cells that vanish and uncover the new one.
   Runs in the head, before the first paint, because pagereveal fires only once and early.
   GSAP owns the clock. Without View Transitions or with reduced motion, links just navigate. */
(() => {
  const ERODE = 1.35; // seconds for the old page to go
  const CLEAR = 0.55; // seconds for the grey to lift, overlapping the end of ERODE
  const SHADE = 0.84; // how lit the new page is while it is being uncovered; 1 is plain white

  const gsapReady = () => new Promise((done) => {
    if (window.gsap || document.readyState === 'complete') return done();
    // load covers the case where DOMContentLoaded has already passed and GSAP failed.
    document.addEventListener('DOMContentLoaded', () => done(), { once: true });
    addEventListener('load', () => done(), { once: true });
  });

  addEventListener('pagereveal', async (e) => {
    const vt = e.viewTransition;
    if (!vt) return;
    const root = document.documentElement;
    root.classList.add('crumbling');

    // The browser swallows clicks while a transition runs, so end it and pass the click on.
    const passClick = async (ev) => {
      if (ev.target !== root) return;
      vt.skipTransition();
      await vt.finished;
      document.elementFromPoint(ev.clientX, ev.clientY)?.closest('a, button')?.click();
    };
    addEventListener('click', passClick);

    let timeline;
    vt.finished.finally(() => {
      removeEventListener('click', passClick);
      timeline?.kill();
      root.classList.remove('crumbling');
      root.style.removeProperty('--crumble');
      root.style.removeProperty('--lit');
    });

    try { await Promise.all([vt.ready, gsapReady()]); } catch { return; }
    if (!window.gsap) return vt.skipTransition();

    // When each cell goes, from 0 to 1: a diagonal front from the lower-left corner to the upper-right.
    // GRAIN scatters single cells. DRIFT is a soft random field, new on every run, that lets some
    // patches go slightly early or late, so no two runs match. Keep it small or the front turns ragged.
    const GRAIN = 0.2, DRIFT = 0.22;
    const s = innerWidth < 720 ? 5 : 8;
    const cols = Math.ceil(innerWidth / s), rows = Math.ceil(innerHeight / s);
    const patch = 18, across = Math.ceil(cols / patch) + 1; // patches are 18 cells wide
    const field = Array.from({ length: across * (Math.ceil(rows / patch) + 1) }, () => Math.random());
    const ease = (v) => v * v * (3 - 2 * v);
    const gone = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      const fy = y / patch | 0, v = ease(y / patch - fy);
      for (let x = 0; x < cols; x++) {
        const fx = x / patch | 0, u = ease(x / patch - fx), n = fy * across + fx;
        const drift = (field[n] * (1 - u) + field[n + 1] * u) * (1 - v)
          + (field[n + across] * (1 - u) + field[n + across + 1] * u) * v;
        gone[y * cols + x] = (x / cols + 1 - y / rows) / 2 * (1 - GRAIN - DRIFT) + Math.random() * GRAIN + drift * DRIFT;
      }
    }

    // The cells still standing, merged into runs along each row, become the old page's clip path.
    const clock = { t: 0, lit: SHADE };
    const draw = () => {
      let d = '';
      for (let y = 0; y < rows; y++) {
        let from = -1;
        for (let x = 0; x <= cols; x++) {
          const held = x < cols && gone[y * cols + x] > clock.t;
          if (held && from < 0) from = x;
          else if (!held && from >= 0) { d += `M${from * s} ${y * s}H${x * s}v${s}H${from * s}z`; from = -1; }
        }
      }
      root.style.setProperty('--crumble', `path("${d || 'M0 0z'}")`);
      root.style.setProperty('--lit', clock.lit);
    };

    draw();
    timeline = gsap.timeline({ onUpdate: draw, onComplete: () => vt.skipTransition() })
      .to(clock, { t: 1, duration: ERODE, ease: 'power1.in' }, 0)
      .to(clock, { lit: 1, duration: CLEAR, ease: 'sine.inOut' }, ERODE - 0.1);
  });
})();
