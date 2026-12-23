/**
 * Language switch: the loading ring.
 *
 * English <-> Punjabi is a full page change, so the two languages cannot cross-fade in the
 * way in-site links do. Instead, the moment the reader picks a language a forest veil grows
 * out of the middle of the screen and the Fruiticana ring starts turning. The ring keeps
 * turning across the page change (the arriving page picks the animation up at the phase the
 * leaving page left it, using a negative animation-delay), and lifts away once the new
 * language has painted.
 *
 * The arriving page can show up in two ways, and both are handled:
 *   - a normal load: the script below runs first thing in <body> and raises the ring before
 *     the first paint;
 *   - a prerendered page (Chromium prerenders the other language on hover, speculation rules
 *     in the layout): the page was built before the click, so the script waits for the
 *     prerenderingchange event and raises the ring the moment the page is shown. Only
 *     language links are prerendered, so an activated prerender is always a language switch.
 *
 * While the ring is up the browser's own cross-document transition is skipped: the veil
 * covers the whole screen, and the transition's snapshots would freeze the ring mid-turn.
 *
 * The ring itself is LanguageLoader.tsx. Nothing about it is stateful React: it is driven
 * entirely by data-lang-switch on <html> and the CSS in globals.css, which is what lets a
 * small inline script raise it before hydration.
 */
import { prefersStill } from "@/lib/a11y";
import { SWITCH_KEY, type Locale } from "./config";

/** Shortest time the loader stays up, counted from the click: one half turn of the coin
 *  (fr-coin in globals.css), so it always lands on the new language's name before lifting. */
const MIN_MS = 1500;
/** How long the loader takes to clear the screen. Matches fr-glass-out in globals.css. */
const EXIT_MS = 520;
/** Belt and braces: if the next page never arrives, hand the page back rather than leave
 *  the reader behind a veil. */
const GIVE_UP_MS = 15000;

const KEY = JSON.stringify(SWITCH_KEY);

const clearAttrs = (root: HTMLElement) => {
  delete root.dataset.langSwitch;
  delete root.dataset.langTo;
  root.style.removeProperty("--lang-el");
};

/**
 * The leaving page: raise the ring. Reduced motion skips it entirely (that setting also
 * turns off the page transition in globals.css), and so does a second click while a switch
 * is already running.
 */
export function startLangSwitch(target: Locale) {
  const root = document.documentElement;
  if (root.dataset.langSwitch) return;
  if (prefersStill()) return;
  root.style.setProperty("--lang-el", "0ms");
  root.dataset.langTo = target;
  root.dataset.langSwitch = "out";
  window.setTimeout(() => {
    if (root.dataset.langSwitch !== "out") return;
    root.dataset.langSwitch = "done";
    window.setTimeout(() => clearAttrs(root), EXIT_MS);
  }, GIVE_UP_MS);
}

/*
 * First thing in the body (the loader markup comes straight after it), so on a normal load
 * the ring is part of the new page's very first frame. <html> carries
 * suppressHydrationWarning in the layout, because the attributes are deliberately there
 * before React arrives.
 *
 *   note()   - the leaving page's note (sessionStorage), if it is for this URL; read once.
 *   arrive() - raise the ring at the phase it had reached, then take it down once the page
 *              is parsed, the fonts are in and a frame has been painted underneath, but
 *              never before MIN_MS since the click.
 *   spot()   - scroll to the section the reader was reading (text lengths differ between
 *              the two languages), behind the veil so it is never seen.
 * pageshow restores a page from the bfcache (back button) with its veil still raised:
 * clear it there.
 */
export const langSwitchBoot = `(function(){try{
var r=document.documentElement,D=document,shut=0;
var clear=function(){r.removeAttribute("data-lang-switch");r.removeAttribute("data-lang-to");r.style.removeProperty("--lang-el")};
addEventListener("pageshow",function(e){if(e.persisted)clear()});
addEventListener("pagereveal",function(e){var v=e.viewTransition;if(!v||!r.hasAttribute("data-lang-switch"))return;v.ready&&v.ready.catch(function(){});v.updateCallbackDone&&v.updateCallbackDone.catch(function(){});v.skipTransition()});
if(matchMedia("(prefers-reduced-motion: reduce)").matches||r.hasAttribute("data-a11y-motion"))return;
var note=function(){try{var s=sessionStorage.getItem(${KEY});if(!s)return null;sessionStorage.removeItem(${KEY});var d=JSON.parse(s);return d&&d.to===location.pathname+location.search?d:null}catch(e){return null}};
var spot=function(p){if(!p)return;var go=function(){var m=D.querySelector("main"),h=D.documentElement,el=m&&m.children[p.i],y;if(el){var b=el.getBoundingClientRect();y=b.top+scrollY+p.frac*b.height-80}else y=p.ratio*(h.scrollHeight-innerHeight);scrollTo({top:Math.max(0,y),behavior:"instant"})};if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go,{once:true});else go()};
var finish=function(){if(shut||r.getAttribute("data-lang-switch")!=="in")return;shut=1;r.setAttribute("data-lang-switch","done");setTimeout(clear,${EXIT_MS})};
var arrive=function(at){
r.style.setProperty("--lang-el",-Math.min(60000,Math.max(0,Date.now()-at))+"ms");
r.setAttribute("data-lang-switch","in");
var ready=function(){setTimeout(function(){requestAnimationFrame(function(){requestAnimationFrame(finish)})},Math.max(0,${MIN_MS}-(Date.now()-at)))};
var parsed=function(){D.fonts&&D.fonts.ready?D.fonts.ready.then(ready,ready):ready()};
if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",parsed,{once:true});else parsed();
setTimeout(finish,Math.max(0,${MIN_MS}-(Date.now()-at))+3000);
};
if(D.prerendering){D.addEventListener("prerenderingchange",function(){var d=note(),n=performance.getEntriesByType("navigation")[0],at=performance.timeOrigin+(n&&n.activationStart||0);arrive(d&&+d.at&&+d.at<=Date.now()?Math.min(+d.at,at):at);spot(d&&d.spot)},{once:true});return}
var d=note();if(!d)return;arrive(+d.at||Date.now());spot(d.spot);
}catch(e){}})();`;
