/* music.js — the supplied song: on by default, playing only while the guest
 * is actually on the invitation, with one control to turn it off.
 *
 * Two things decide whether sound plays:
 *   wantOn   the guest's choice. True by default (WEDDING.music.autoplay);
 *            the top-right button flips it.
 *   present  whether the guest is on the page right now. False while the tab
 *            or app is in the background, the phone is locked, the page is
 *            being left or closed, or (on a computer) another window has
 *            focus. A tap inside the Google Map keeps focus within this page,
 *            so it does not count as leaving.
 * Sound plays only when both are true, and the button keeps showing the
 * guest's choice while the page is merely away.
 *
 * Browsers refuse sound before the guest has touched the page, so where the
 * first start is blocked it happens at the guest's first tap, click or key
 * press anywhere on the invitation. The invitation never waits on any of it.
 */

import { WEDDING } from '../config/wedding.js';

export async function probeMusic(src = WEDDING.music.src) {
  try {
    const r = await fetch(src, { method: 'HEAD', cache: 'no-store' });
    if (!r.ok) return false;
    const type = (r.headers.get('content-type') || '').toLowerCase();
    return type.startsWith('audio/') || (/\.mp3($|\?)/.test(src) && !type.includes('text/html'));
  } catch (err) {
    return false;
  }
}

/* Is the guest on the page right now? */
function isPresent() {
  if (document.visibilityState === 'hidden') return false;
  /* hasFocus() is also true while focus is inside the map's iframe */
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) return false;
  return true;
}

export function createMusic(button, src = WEDDING.music.src, { autoplay = WEDDING.music.autoplay !== false } = {}) {
  let audio = null;
  let available = false;        // the file exists
  let playing = false;          // sound is actually coming out
  let wantOn = autoplay;        // the guest's choice
  let present = isPresent();
  let armed = false;            // waiting for a first gesture to unlock sound
  button.hidden = true;

  function label() {
    button.setAttribute('aria-pressed', wantOn ? 'true' : 'false');
    button.classList.toggle('is-on', wantOn);
    button.querySelector('.label').textContent = wantOn ? 'Music on' : 'Music off';
    button.title = wantOn ? 'Turn the music off' : 'Turn the music on';
  }

  function ensure() {
    if (audio) return audio;
    audio = new Audio(src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.7;
    return audio;
  }

  /* Bring the sound in line with wantOn and present. */
  async function sync() {
    if (!available) return;
    const should = wantOn && present;
    if (should && !playing) {
      try {
        await ensure().play();
        /* the guest may have left or turned it off while play() was pending */
        if (!(wantOn && present)) { audio.pause(); playing = false; return; }
        playing = true;
        disarm();
      } catch (err) {
        playing = false;
        arm();
      }
    } else if (!should && playing) {
      audio.pause();
      playing = false;
    }
  }

  /* A first gesture anywhere unlocks sound where autoplay was refused. */
  const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  function onGesture() {
    present = isPresent();
    if (wantOn && present && !playing) sync();
  }
  function arm() {
    if (armed) return;
    armed = true;
    for (const g of GESTURES) window.addEventListener(g, onGesture, { capture: true, passive: true });
  }
  function disarm() {
    if (!armed) return;
    armed = false;
    for (const g of GESTURES) window.removeEventListener(g, onGesture, { capture: true });
  }

  /* ---- presence ---------------------------------------------------------- */

  function leave() {
    present = false;
    sync();
  }
  function arrive() {
    present = isPresent();
    sync();
  }
  /* blur fires before focus settles (for example when moving into the map's
     iframe), so check presence a moment later */
  function blurCheck() {
    setTimeout(() => { present = isPresent(); sync(); }, 0);
  }

  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? leave() : arrive()));
  window.addEventListener('pagehide', leave);          // leaving, closing, or going back
  window.addEventListener('pageshow', arrive);         // returning, including from the back-forward cache
  window.addEventListener('blur', blurCheck);          // another window or app took focus
  window.addEventListener('focus', arrive);

  /* ---- the button --------------------------------------------------------- */

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    wantOn = !wantOn;
    present = isPresent();
    label();
    sync();
  });

  probeMusic(src).then((ok) => {
    available = ok;
    button.hidden = !ok;
    if (!ok) return;
    label();
    present = isPresent();
    sync();
  });

  return {
    get playing() { return playing; },
    get wantOn() { return wantOn; },
    get present() { return present; },
    sync,
  };
}
