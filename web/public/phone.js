// Things a phone needs: the whole screen without the bars of the browser, lying on its side, awake.
//   Android, iPad   real full screen with the first tap on the page, and again whenever something took it away
//   iPhone          has no full screen for pages: Safari puts its bars away when a page scrolls, so we ask for one swipe
//   home screen     opened from its own icon the game never has any bars
//   other apps      a page inside LINE asks LINE to open it in the real browser
const UA = navigator.userAgent, root = document.documentElement, $ = (id) => document.getElementById(id);
const alone = matchMedia('(display-mode: standalone),(display-mode: fullscreen)'), upright = matchMedia('(orientation: portrait)');
const iPhone = /iPhone|iPod/.test(UA), inApp = /\bLine\/|FBAN|FBAV|Instagram|; wv\)/.test(UA);
const own = () => alone.matches && !document.fullscreenElement; // opened from the home screen

if (/\bLine\//.test(UA) && !new URLSearchParams(location.search).has('openExternalBrowser')) {
  const url = new URL(location.href);
  url.searchParams.set('openExternalBrowser', '1');
  location.replace(url);
}

// ------------------------------------------------------------------ real full screen
let wanted = true, asking = false, tries = 0;
/** Call from a tap, any tap. Does nothing on devices that cannot do it, or after the player left it with the button. */
export async function goFull() {
  if (!wanted || asking || tries > 4 || document.fullscreenElement || !document.fullscreenEnabled || own()) return;
  asking = true;
  try { await root.requestFullscreen({ navigationUI: 'hide' }); tries = 0; } catch { tries++; /* not from this tap */ }
  asking = false;
  if (sideways) lieDown();
}
/** The button: in, or out and it stays that way. */
export function toggleFull() {
  wanted = !document.fullscreenElement;
  tries = 0;
  if (wanted) goFull();
  else document.exitFullscreen();
}
let sideways = false;
/** A shift is played with the phone on its side. Android turns the picture by itself. */
export async function lieDown() {
  sideways = true;
  try { await screen.orientation.lock('landscape'); } catch { /* only in full screen, and not on every device */ }
}

// ------------------------------------------------------------------ iPhone: one swipe
let skipped = false, shown = false;
/** The bars take away the difference between the largest view and the one there is now. */
const bars = () => $('swipeProbe').offsetHeight - innerHeight > 12;
export const swiping = () => shown;
/** Ask for a swipe when Safari's bars are in the way. `now`: also with the phone upright. */
export function askSwipe(now = false) {
  if (!root.classList.contains('tall') || skipped) return;
  const want = bars() && (now || !upright.matches);
  if (want === shown) return;
  shown = want;
  $('swipe').hidden = !want;
  if (want) scrollTo(0, 0);
}
function initSwipe() {
  if (!iPhone || inApp || own() || navigator.standalone || !CSS.supports('height', '100lvh')) return;
  root.classList.add('tall');
  const done = () => { shown = false; $('swipe').hidden = true; };
  let timer = 0;
  addEventListener('scroll', () => { // some settings keep the bars whatever we do: a swipe is enough then
    if (!shown || scrollY < 60) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (shown && scrollY >= 60) done(); }, 350);
  }, { passive: true });
  addEventListener('resize', () => { if (shown && !bars()) done(); });
  upright.addEventListener('change', () => setTimeout(askSwipe, 400)); // the bars come back with every turn
  $('swipeSkip').onclick = () => { skipped = true; done(); };
  askSwipe();
}
initSwipe();

// ------------------------------------------------------------------ awake
let lock = null, awake = false;
/** Keep the screen from going dark during a shift. */
export async function stayAwake(on) {
  awake = on;
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock || document.hidden || !navigator.wakeLock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { /* battery saver */ }
}
document.addEventListener('visibilitychange', () => { if (awake && !document.hidden) stayAwake(true); }); // the system takes it away with every switch to another app

/** One line below the menu: how to get a bigger picture. */
export function phoneTip(el, touch) {
  const show = () => {
    const text = !touch ? '' : inApp && !document.fullscreenEnabled ? `For the full screen open this page in ${iPhone ? 'Safari' : 'Chrome'}.`
      : upright.matches ? 'Turn your phone sideways for a bigger kitchen.'
        : iPhone && !own() && !navigator.standalone ? 'Never see a browser bar again: tap Share, then "Add to Home Screen".' : '';
    el.hidden = !text;
    el.textContent = text;
  };
  upright.addEventListener('change', show);
  show();
}
