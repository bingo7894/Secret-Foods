// Things a phone needs: the whole screen, lying on its side, awake.
const inApp = matchMedia('(display-mode: standalone),(display-mode: fullscreen)');
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let armed = true;
/** Whoever leaves the full screen wants it that way, so it only comes by itself once. */
export function armFull() { armed = true; }
/** Call from a tap. Android turns the picture sideways with it, an iPhone has neither. */
export async function goFull() {
  if (!armed || document.fullscreenElement || !document.fullscreenEnabled) return;
  armed = false;
  try {
    if (!inApp.matches) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch { /* not on this device */ }
}

let lock = null, wanted = false;
/** Keep the screen from going dark during a shift. */
export async function stayAwake(on) {
  wanted = on;
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock || document.hidden || !navigator.wakeLock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { /* battery saver */ }
}
document.addEventListener('visibilitychange', () => { if (wanted && !document.hidden) stayAwake(true); }); // the system takes it away with every switch to another app

/** One line below the menu: how to get a bigger picture. */
export function phoneTip(el, touch) {
  const upright = matchMedia('(orientation: portrait)'), show = () => {
    const text = !touch ? '' : upright.matches ? 'Turn your phone sideways for a bigger kitchen.' : apple && !inApp.matches && Math.min(innerWidth, innerHeight) < 500 ? 'Full screen on an iPhone: tap Share, then "Add to Home Screen".' : '';
    el.hidden = !text;
    el.textContent = text;
  };
  upright.addEventListener('change', show);
  show();
}
