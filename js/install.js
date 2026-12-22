// "Install app": the system prompt where the browser offers one (Android, desktop
// Chrome / Edge), and step-by-step instructions everywhere else (iPhone, iPad, Firefox…).

let deferred = null;           // the browser's saved install prompt
let onChange = () => {};

const ua = navigator.userAgent;
export const isIOS = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(ua);
const isMobile = isIOS || isAndroid || /mobile/i.test(ua);
const inAppBrowser = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|LinkedInApp|GSA\//i.test(ua);
export const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; onChange(); });
addEventListener("appinstalled", () => { deferred = null; localStorage.setItem("mt.installed", "1"); onChange("installed"); });

// should we offer it at all?
export function canOffer() {
  if (installed()) return false;
  return !!deferred || isMobile;
}
export function bannerWanted() {
  if (!canOffer() || localStorage.getItem("mt.installed")) return false;
  const until = +localStorage.getItem("mt.installHide") || 0;
  return Date.now() > until;
}
export function hideBanner(days = 30) { localStorage.setItem("mt.installHide", String(Date.now() + days * 864e5)); }
export function watch(fn) { onChange = fn; }

// returns "prompted" | "accepted" | "dismissed" | "guide"
export async function install(showGuide) {
  if (deferred) {
    const e = deferred; deferred = null;
    e.prompt();
    const { outcome } = await e.userChoice;
    onChange();
    return outcome;
  }
  showGuide(guideHTML());
  return "guide";
}

function guideHTML() {
  const step = (n, html) => `<li><span class="stepn">${n}</span><span>${html}</span></li>`;
  if (inAppBrowser) {
    return `<h2>Open it in your browser first</h2>
      <p style="margin:0">This page opened inside another app, which can't install it. Open the menu (⋯ or ⋮) and choose <b>Open in browser</b>${isIOS ? " (Safari)" : " (Chrome)"}, then tap <b>Install app</b> again.</p>`;
  }
  if (isIOS) {
    return `<h2>Add Movie night to your Home Screen</h2>
      <ol class="steps">
        ${step(1, `Tap the <b>Share</b> button <span class="key" aria-label="Share">⬆︎</span> ${/CriOS|FxiOS|EdgiOS/.test(ua) ? "at the top right" : "at the bottom of Safari (or top right on iPad)"}.`)}
        ${step(2, `Scroll down and tap <b>Add to Home Screen</b> <span class="key" aria-hidden="true">＋</span>.`)}
        ${step(3, `Tap <b>Add</b>. Movie night opens full screen from its icon, like an app.`)}
      </ol>
      <p class="small" style="margin:0">Don't see it? Update iOS, or open this page in Safari. The installed app keeps its own sign-in, so you'll type the code, your name and PIN once more inside it.</p>`;
  }
  if (isAndroid) {
    return `<h2>Install Movie night</h2>
      <ol class="steps">
        ${step(1, `Open the browser menu <span class="key" aria-label="menu">⋮</span> at the top right.`)}
        ${step(2, `Tap <b>Install app</b> or <b>Add to Home screen</b>.`)}
        ${step(3, `Confirm. Movie night gets its own icon and opens full screen.`)}
      </ol>
      <p class="small" style="margin:0">Works best in Chrome. In Firefox the option is called <b>Install</b> or <b>Add to Home screen</b>.</p>`;
  }
  return `<h2>Install Movie night</h2>
    <ol class="steps">
      ${step(1, `In Chrome or Edge, click the install icon <span class="key">⊕</span> at the right of the address bar.`)}
      ${step(2, `Or open the browser menu and choose <b>Install Movie night</b> / <b>Apps → Install this site as an app</b>.`)}
    </ol>
    <p class="small" style="margin:0">On a phone it's even better: open this page there and tap Install app.</p>`;
}
