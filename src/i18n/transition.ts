/**
 * Language switch: the loading ring.
 *
 * English <-> Punjabi is a full page change, so the two languages cannot cross-fade in the
 * way in-site links do. Instead, the moment the reader picks a language a forest veil grows
 * out of the middle of the screen and the Fruiticana ring starts turning. The ring keeps
 * turning across the page change (the arriving page picks the animation up at exactly the
 * phase the leaving page left it, using a negative animation-delay), and clears away once
 * the new language has painted. The switch reads as one continuous move whether the next
 * page is already prerendered (instant) or the reader is on a slow connection.
 *
 * While the ring is up the browser's own cross-document transition is skipped: the veil
 * covers the whole screen, so the cross-fade would buy nothing, and its snapshots of the two
 * documents would freeze the ring mid-turn. (Skipping rejects viewTransition.ready, hence
 * the catch; every other navigation still cross-fades as before.)
 *
 * Three pieces:
 *   startLangSwitch  - the leaving page, called on click.
 *   langSwitchBoot   - the arriving page, first thing in <body>: puts the ring back up
 *                      before anything else is painted, so the new language is never seen
 *                      half-dressed.
 *   langSwitchScript - end of <body>: takes the ring down once the page is ready, and
 *                      scrolls to the section the reader was reading.
 *
 * The ring itself is LanguageLoader.tsx. Nothing about it is stateful React: it is driven
 * entirely by data-lang-switch / data-lang-to on <html> and the CSS in globals.css, which
 * is what lets a 400-byte inline script raise it before hydration.
 */
import { SWITCH_KEY, type Locale } from "./config";

/** Shortest time the ring stays up, counted from the click. Below this an instant
 *  (prerendered) switch would flash the ring rather than show it. */
const MIN_MS = 820;
/** How long the ring takes to clear the screen. Matches fr-veil-out in globals.css. */
const EXIT_MS = 600;
/** Belt and braces: if the next page never arrives, hand the page back rather than leave
 *  the reader behind a veil. */
const GIVE_UP_MS = 15000;

const KEY = JSON.stringify(SWITCH_KEY);

/**
 * The leaving page: raise the ring. Reduced motion skips it entirely (that setting also
 * turns off the page transition in globals.css), and so does a second click while a switch
 * is already running.
 */
export function startLangSwitch(target: Locale) {
  const root = document.documentElement;
  if (root.dataset.langSwitch) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.style.setProperty("--lang-el", "0ms");
  root.dataset.langTo = target;
  root.dataset.langSwitch = "out";
  window.setTimeout(() => {
    if (root.dataset.langSwitch !== "out") return;
    root.dataset.langSwitch = "done";
    window.setTimeout(() => {
      delete root.dataset.langSwitch;
      delete root.dataset.langTo;
      root.style.removeProperty("--lang-el");
    }, EXIT_MS);
  }, GIVE_UP_MS);
}

/*
 * First thing in the body, so the ring is part of the new page's very first frame. It only
 * reads (the key is cleared by the script at the end of the body) and does the least
 * possible work: set how far the animation had got, then mark <html>. <html> carries
 * suppressHydrationWarning in the layout, because these attributes are deliberately there
 * before React arrives.
 */
export const langSwitchBoot = `(function(){try{
var r=document.documentElement,s=sessionStorage.getItem(${KEY});if(!s)return;
var d=JSON.parse(s);if(d.to!==location.pathname+location.search)return;
if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
r.style.setProperty("--lang-el",-Math.max(0,Date.now()-(+d.at||Date.now()))+"ms");
if(d.lang)r.setAttribute("data-lang-to",d.lang);
r.setAttribute("data-lang-switch","in");
addEventListener("pagereveal",function(e){var v=e.viewTransition;if(!v)return;v.ready&&v.ready.catch(function(){});v.updateCallbackDone&&v.updateCallbackDone.catch(function(){});v.skipTransition()});
setTimeout(function(){if(r.getAttribute("data-lang-switch")==="in")r.removeAttribute("data-lang-switch")},${MIN_MS + 9000});
}catch(e){}})();`;

/*
 * End of the body, which still runs before the first paint (both it and the paint wait for
 * the stylesheet). Two jobs, from the one note the leaving page left:
 *   - take the ring down, once the fonts are in and a frame has been painted underneath it,
 *     but never before MIN_MS has passed since the click;
 *   - scroll the new page to the section the reader was reading (text lengths differ between
 *     the two languages, so the same section rarely sits at the same offset). The scroll
 *     happens behind the veil, so the reader never sees it.
 * pageshow/popstate clear the ring on a back/forward restore, where the leaving page can
 * come back out of the bfcache with its veil still raised.
 */
export const langSwitchScript = `(function(){try{
var r=document.documentElement,s=sessionStorage.getItem(${KEY});
try{sessionStorage.removeItem(${KEY})}catch(e){}
var clear=function(){r.removeAttribute("data-lang-switch");r.removeAttribute("data-lang-to");r.style.removeProperty("--lang-el")};
addEventListener("pageshow",function(e){if(e.persisted)clear()});
addEventListener("popstate",clear);
if(!s)return;
var d=JSON.parse(s);if(d.to!==location.pathname+location.search)return;
if(r.getAttribute("data-lang-switch")==="in"){
var at=+d.at||Date.now(),shut=0,finish=function(){if(shut)return;shut=1;r.setAttribute("data-lang-switch","done");setTimeout(clear,${EXIT_MS})};
var ready=function(){setTimeout(function(){requestAnimationFrame(function(){requestAnimationFrame(finish)})},Math.max(0,${MIN_MS}-(Date.now()-at)))};
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(ready,ready);else ready();
setTimeout(finish,${MIN_MS + 2500});
}
if(!d.spot)return;
var p=d.spot,done=false,go=function(){if(done)return;var m=document.querySelector("main"),h=document.documentElement,el=m&&m.children[p.i],y;if(el){var b=el.getBoundingClientRect();y=b.top+scrollY+p.frac*b.height-80}else y=p.ratio*(h.scrollHeight-innerHeight);scrollTo({top:Math.max(0,y),behavior:"instant"});if(document.readyState!=="loading")done=true};
addEventListener("pagereveal",go);document.addEventListener("DOMContentLoaded",go);
}catch(e){}})();`;
