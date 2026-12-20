(function(){function r(e,n,t){function o(i,f){if(!n[i]){if(!e[i]){var c="function"==typeof require&&require;if(!f&&c)return c(i,!0);if(u)return u(i,!0);var a=new Error("Cannot find module '"+i+"'");throw a.code="MODULE_NOT_FOUND",a}var p=n[i]={exports:{}};e[i][0].call(p.exports,function(r){var n=e[i][1][r];return o(n||r)},p,p.exports,r,e,n,t)}return n[i].exports}for(var u="function"==typeof require&&require,i=0;i<t.length;i++)o(t[i]);return o}return r})()({1:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.initGhostFrames = void 0;
/* Ghost frames
/* ----------------------------------------------------------
   Portal (signup, signin, account, notifications) and comments-ui render
   into same-origin iframes, out of reach of the page's CSS. This puts the
   theme's styles into them: the Golos Text font, and the built ghost-portal.css or
   ghost-comments.css as a <style> at the end of the frame's head (the URLs
   come from <link data-ghost-frame-css> in the templates). It also mirrors
   the site's .dark onto the frame's <html> as .simply-dark.

   Ghost creates these frames lazily and re-creates them (Portal mounts a new
   popup frame on every open), so a MutationObserver plus each frame's load
   event find them; a document is styled once. If anything here fails the
   frames simply keep Ghost's own look.
/* ---------------------------------------------------------- */

const FRAMES = {
  'portal-popup': 'portal',
  'portal-notification': 'portal',
  'comments-frame': 'comments',
  // comments-ui opens its dialogs in a full-screen frame titled by the popup type
  addDetailsPopup: 'comments',
  reportPopup: 'comments',
  ctaPopup: 'comments',
  deletePopup: 'comments'
};
const STYLE_ID = 'simply-frame-css';
const FONT_ID = 'simply-frame-font';
const rootEl = document.documentElement;
const cssText = {};
const isDark = () => rootEl.classList.contains('dark');
const frameKind = frame => FRAMES[frame.getAttribute('title')];
const frameDocument = frame => {
  try {
    const doc = frame.contentDocument;
    return doc && doc.head && doc.documentElement ? doc : null;
  } catch (error) {
    return null; // not same-origin after all: leave it alone
  }
};
const frameList = () => Array.from(document.querySelectorAll(Object.keys(FRAMES).map(title => `iframe[title="${title}"]`).join(',')));
const syncTheme = doc => doc.documentElement.classList.toggle('simply-dark', isDark());

// comments-ui dialogs live in a full-screen frame over the page: it must stay transparent
const POPUP_TITLES = ['addDetailsPopup', 'reportPopup', 'ctaPopup', 'deletePopup'];
const markPopup = (frame, doc) => {
  if (!POPUP_TITLES.includes(frame.getAttribute('title'))) return;
  if (doc.documentElement.classList.contains('simply-comments-popup')) return;
  doc.documentElement.classList.add('simply-comments-popup');

  // «Сохранить» in the profile dialog has no busy state of its own: show the
  // dots until the dialog closes (it closes on success). With an empty name
  // Ghost answers at once with an error, so no dots then; if the save fails
  // the dialog stays open and the button comes back after a few seconds.
  doc.addEventListener('click', event => {
    const button = event.target.closest && event.target.closest('[data-testid="save-button"]');
    if (!button) return;
    const name = doc.querySelector('[data-testid="name-input"]');
    if (name && !name.value.trim()) return;
    button.classList.add('simply-busy');
    window.setTimeout(() => button.classList.remove('simply-busy'), 8000);
  }, true);
};

// Portal and comments-ui add their own <style> to the head while mounting;
// ours has to stay after it to win at equal specificity.
const keepLast = (doc, style) => {
  if (doc.head.lastElementChild !== style) doc.head.appendChild(style);
};
const styleDocument = frame => {
  const doc = frameDocument(frame);
  const css = cssText[frameKind(frame)];
  if (!doc) return;
  syncTheme(doc);
  markPopup(frame, doc);
  if (!css) return;
  let style = doc.getElementById(STYLE_ID);
  if (style) return keepLast(doc, style);
  const font = document.querySelector('link[href*="fonts.googleapis.com"][href*="Golos"]');
  if (font && !doc.getElementById(FONT_ID)) {
    const link = doc.createElement('link');
    link.id = FONT_ID;
    link.rel = 'stylesheet';
    link.href = font.href;
    doc.head.appendChild(link);
  }
  style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  doc.head.appendChild(style);
  new window.MutationObserver(() => keepLast(doc, style)).observe(doc.head, {
    childList: true
  });
};
const watchFrame = frame => {
  if (frame.dataset.simplyFrame) return;
  frame.dataset.simplyFrame = 'true';

  // srcdoc and about:blank frames swap their document on load
  frame.addEventListener('load', () => styleDocument(frame));
  styleDocument(frame);
};
const scan = () => frameList().forEach(watchFrame);
const loadCss = () => Array.from(document.querySelectorAll('link[data-ghost-frame-css]')).map(link => {
  const kind = link.dataset.ghostFrameCss;
  return window.fetch(link.href, {
    credentials: 'same-origin'
  }).then(response => {
    if (!response.ok) throw new Error(`${link.href} responded ${response.status}`);
    return response.text();
  }).then(text => {
    cssText[kind] = text;
    frameList().filter(frame => frameKind(frame) === kind).forEach(styleDocument);
  }).catch(() => {}); // Ghost's default look stays
});
const initGhostFrames = () => {
  if (!('MutationObserver' in window) || !window.fetch) return;
  loadCss();
  scan();
  new window.MutationObserver(scan).observe(document.body, {
    childList: true,
    subtree: true
  });

  // the theme toggle and the system theme
  new window.MutationObserver(() => frameList().forEach(frame => {
    const doc = frameDocument(frame);
    if (doc) syncTheme(doc);
  })).observe(rootEl, {
    attributes: true,
    attributeFilter: ['class']
  });
};
exports.initGhostFrames = initGhostFrames;

},{}],2:[function(require,module,exports){
"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
require("./navigation");
var _documentQuerySelectorAll = _interopRequireDefault(require("./util/document-query-selector-all"));
var _shareLink = require("./util/share-link");
var _search = require("./search");
var _subscribe = require("./subscribe");
var _turnstile = require("./turnstile");
var _ghostFrames = require("./ghost-frames");
/* Site-wide behaviour of the redesign. Pages are rendered by Ghost; this only
   enhances them: the sticky post bar, theme toggle and themed images, Ghost
   comments colours, share, search and the subscribe dialog. */

const simplySetup = () => {
  const rootEl = document.documentElement;
  const documentBody = document.body;

  /* Ghost's Portal and comments frames
  /* ---------------------------------------------------------- */
  // The blog's look inside Ghost's own iframes (src/js/ghost-frames.js).
  (0, _ghostFrames.initGhostFrames)();

  /* Share / copy link
  /* ---------------------------------------------------------- */
  // Bound first: it only needs a delegated document listener, so it stays
  // working even if a later block below throws on some template.
  (0, _shareLink.initShareLink)();

  /* Post bar
  /* ---------------------------------------------------------- */
  // On a post the bar sticks: it hides while reading down, comes back on any
  // scroll up, and once the page has moved it casts a soft shadow instead of a
  // divider. On lists it simply scrolls away with the page (CSS).
  const stickyBar = () => {
    const bar = document.querySelector('[data-bar]');
    if (!bar || !documentBody.classList.contains('is-post')) return;
    let lastY = Math.max(window.scrollY, 0);
    let frame;
    const update = () => {
      frame = undefined;
      const y = Math.max(window.scrollY, 0);
      bar.classList.toggle('is-lifted', y > 8);
      if (Math.abs(y - lastY) < 6) return;
      bar.classList.toggle('is-hidden', y > lastY && y > 120 && !bar.contains(document.activeElement));
      lastY = y;
    };
    window.addEventListener('scroll', () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    }, {
      passive: true
    });
    bar.addEventListener('focusin', () => bar.classList.remove('is-hidden'));
    update();
  };
  stickyBar();

  /* Dark Mode
  /* ---------------------------------------------------------- */
  // The icon shows the theme the button switches to.
  const updateThemeIcons = () => {
    (0, _documentQuerySelectorAll.default)('.js-dark-mode').forEach(button => {
      const moonIcon = button.querySelector('.icon--moon');
      const sunnyIcon = button.querySelector('.icon--sunny');
      if (!moonIcon || !sunnyIcon) return;
      const isDark = rootEl.classList.contains('dark');
      moonIcon.classList.toggle('hidden', isDark);
      sunnyIcon.classList.toggle('hidden', !isDark);
    });
  };

  // The first comments scheme is set by the inline script next to {{comments}},
  // which runs before the deferred comments-ui bundle. This only follows later
  // toggles: the bundle watches its script tag's attributes.
  const updateCommentsTheme = () => {
    const commentsTheme = rootEl.classList.contains('dark') ? 'dark' : 'light';
    (0, _documentQuerySelectorAll.default)('script[data-ghost-comments]').forEach(script => {
      if (script.dataset.colorScheme !== commentsTheme) {
        script.dataset.colorScheme = commentsTheme;
      }
    });
  };

  // comments-ui renders into a srcdoc iframe whose document is transparent, so
  // Chrome paints the frame canvas opaque white, which shows under light text
  // in the dark theme. CSS cannot reach it; writing the panel colour into the
  // frame's document (same origin) can.
  const paintCommentsFrame = () => {
    const panel = document.querySelector('.post-comments');
    if (!panel) return;
    const frame = panel.querySelector('iframe[title="comments-frame"]');
    if (!frame || !frame.contentDocument) return;
    frame.contentDocument.documentElement.style.backgroundColor = window.getComputedStyle(documentBody).backgroundColor;
  };
  const watchCommentsFrame = () => {
    const panel = document.querySelector('.post-comments');
    if (!panel) return;

    // The widget mounts lazily and can re-create its frame on re-render.
    const frameObserver = new window.MutationObserver(() => {
      const frame = panel.querySelector('iframe[title="comments-frame"]');
      if (frame && !frame.dataset.simplyPainted) {
        frame.dataset.simplyPainted = 'true';
        frame.addEventListener('load', paintCommentsFrame);
      }
      paintCommentsFrame();
    });
    frameObserver.observe(panel, {
      childList: true,
      subtree: true
    });
    paintCommentsFrame();
  };
  const darkMode = () => {
    updateThemeIcons();
    updateCommentsTheme();
    paintCommentsFrame();
    (0, _documentQuerySelectorAll.default)('.js-dark-mode').forEach(item => item.addEventListener('click', event => {
      event.preventDefault();
      window.simplySetTheme(rootEl.classList.contains('dark') ? 'light' : 'dark');
    }));
  };

  // A picture drawn in two versions follows the theme: upload "name-light.jpg" as
  // the image and "name-dark.jpg" next to it (it needn't be in any post; Ghost makes
  // the sizes on request), and in the dark theme every src and srcset swaps the
  // suffix. With no dark version on the server the light one comes back.
  const themedImages = root => {
    const dark = rootEl.classList.contains('dark');
    const from = dark ? '-light.' : '-dark.';
    const to = dark ? '-dark.' : '-light.';
    root.querySelectorAll('img[src*="-light."], img[src*="-dark."]').forEach(img => {
      if (img.dataset.themedFailed || !img.src.includes(from)) return;
      if (dark && !img.dataset.themedWatched) {
        img.dataset.themedWatched = 'true';
        img.addEventListener('error', () => {
          if (!img.src.includes('-dark.')) return;
          img.dataset.themedFailed = 'true';
          img.srcset = img.srcset.split('-dark.').join('-light.');
          img.src = img.src.split('-dark.').join('-light.');
        });
      }
      if (img.srcset) img.srcset = img.srcset.split(from).join(to);
      img.src = img.src.split(from).join(to);
    });
  };
  darkMode();
  watchCommentsFrame();
  themedImages(document);

  // Rows that pagination and search add later
  new window.MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (node.nodeType === 1) themedImages(node.tagName === 'IMG' ? node.parentNode || node : node);
  }))).observe(document.body, {
    childList: true,
    subtree: true
  });

  // Theme changes, from the toggle or the system preference
  new window.MutationObserver(() => {
    updateThemeIcons();
    updateCommentsTheme();
    paintCommentsFrame();
    themedImages(document);
  }).observe(rootEl, {
    attributes: true,
    attributeFilter: ['class']
  });

  /* Search and subscribe
  /* ---------------------------------------------------------- */
  (0, _search.initSearch)();
  (0, _subscribe.initSubscribe)();
  (0, _turnstile.initTurnstile)(); // after initSubscribe: its address check runs first
};
document.addEventListener('DOMContentLoaded', simplySetup);

},{"./ghost-frames":1,"./navigation":3,"./search":5,"./subscribe":6,"./turnstile":7,"./util/document-query-selector-all":8,"./util/share-link":13,"@babel/runtime/helpers/interopRequireDefault":14}],3:[function(require,module,exports){
"use strict";

const loadingBar = document.querySelector('.loadingBar');
const rootElement = document.documentElement;
const pullToRefresh = document.querySelector('[data-pull-to-refresh]');
const resetScrollAfterReload = () => {
  const navigationEntry = window.performance.getEntriesByType ? window.performance.getEntriesByType('navigation')[0] : null;
  const legacyNavigation = window.performance.navigation;
  const isReload = navigationEntry ? navigationEntry.type === 'reload' : legacyNavigation && legacyNavigation.type === 1;
  if (!isReload) return;
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  const scrollToTop = () => window.scrollTo(0, 0);
  scrollToTop();
  window.addEventListener('pageshow', scrollToTop, {
    once: true
  });
};
resetScrollAfterReload();
const setLoading = isLoading => {
  rootElement.classList.toggle('is-loading', isLoading);
  if (!loadingBar) return;
  loadingBar.setAttribute('aria-hidden', String(!isLoading));
};
window.simplyStartNavigation = () => setLoading(true);

// The back arrow in a post links home. When the reader came from a list on
// this site (home, a topic, notes, a tag), go back in history instead: the
// browser then returns to the same spot in that list.
const isListPath = path => path === '/' || /^\/(life|trips|tech|notes|tag|page)\//.test(path);
const backArrow = document.querySelector('.bar .me');
if (backArrow && !document.body.classList.contains('is-list')) {
  backArrow.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    let from;
    try {
      from = new URL(document.referrer);
    } catch (e) {
      return;
    }
    if (from.origin !== window.location.origin || !isListPath(from.pathname) || window.history.length < 2) return;
    event.preventDefault();
    window.history.back();
  });
}
const shouldShowLoading = (event, link) => {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (link.target && link.target !== '_self') return false;
  if (link.hasAttribute('download')) return false;
  const url = new URL(link.href, window.location.href);
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  const currentUrl = new URL(window.location.href);
  const sameDocument = url.origin === currentUrl.origin && url.pathname === currentUrl.pathname && url.search === currentUrl.search;
  return !sameDocument;
};
document.addEventListener('click', event => {
  const link = event.target instanceof window.Element ? event.target.closest('a[href]') : null;
  if (link && shouldShowLoading(event, link)) setLoading(true);
});

// Member forms are sent in place by Portal's script; the page stays.
document.addEventListener('submit', event => {
  if (event.defaultPrevented || event.target.closest('[data-members-form]')) return;
  setLoading(true);
});
window.addEventListener('pageshow', () => setLoading(false));
const setupPullToRefresh = () => {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
  if (!pullToRefresh || !isStandalone || !isTouchDevice) return;
  const status = pullToRefresh.querySelector('[data-pull-to-refresh-status]');
  const pullThreshold = 58;
  const maxDistance = 88;
  let startX;
  let startY;
  let pullDistance = 0;
  let gestureDirection;
  let isPulling = false;
  let isRefreshing = false;
  let resetTimer;
  const isMobileMenuOpen = () => rootElement.classList.contains('has-modal') || rootElement.classList.contains('is-search-open');
  const setStatus = message => {
    if (status.textContent !== message) status.textContent = message;
  };
  const reset = () => {
    if (isRefreshing) return;
    if (resetTimer) window.clearTimeout(resetTimer);
    if (isPulling) rootElement.classList.add('is-pull-resetting');
    startX = undefined;
    startY = undefined;
    pullDistance = 0;
    gestureDirection = undefined;
    isPulling = false;
    rootElement.classList.remove('is-pull-active');
    rootElement.style.removeProperty('--pull-distance');
    pullToRefresh.classList.remove('is-pulling', 'is-armed');
    pullToRefresh.setAttribute('aria-hidden', 'true');
    resetTimer = window.setTimeout(() => {
      rootElement.classList.remove('is-pull-resetting');
    }, 220);
  };
  document.addEventListener('touchstart', event => {
    if (isRefreshing || isMobileMenuOpen() || event.touches.length !== 1 || window.scrollY > 0) return;
    if (resetTimer) window.clearTimeout(resetTimer);
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    gestureDirection = undefined;
    rootElement.classList.remove('is-pull-resetting');
  }, {
    passive: true
  });
  document.addEventListener('touchmove', event => {
    if (isMobileMenuOpen()) {
      reset();
      return;
    }
    if (startY === undefined || event.touches.length !== 1 || isRefreshing) return;
    const distanceX = event.touches[0].clientX - startX;
    const distanceY = event.touches[0].clientY - startY;
    if (!gestureDirection && Math.max(Math.abs(distanceX), Math.abs(distanceY)) >= 8) {
      gestureDirection = Math.abs(distanceX) > Math.abs(distanceY) ? 'horizontal' : 'vertical';
    }
    if (gestureDirection === 'horizontal' || distanceY <= 0 || window.scrollY > 0) {
      reset();
      return;
    }
    if (gestureDirection !== 'vertical') return;
    if (event.cancelable) event.preventDefault();
    isPulling = true;
    pullDistance = Math.min(maxDistance, distanceY * 0.62);
    const isArmed = pullDistance >= pullThreshold;
    rootElement.classList.add('is-pull-active');
    rootElement.style.setProperty('--pull-distance', `${pullDistance}px`);
    pullToRefresh.classList.add('is-pulling');
    pullToRefresh.classList.toggle('is-armed', isArmed);
    pullToRefresh.setAttribute('aria-hidden', 'false');
    setStatus(isArmed ? pullToRefresh.dataset.messageRelease : pullToRefresh.dataset.messagePull);
  }, {
    passive: false
  });
  const finish = () => {
    if (isMobileMenuOpen()) {
      reset();
      return;
    }
    if (!isPulling || pullDistance < pullThreshold) {
      reset();
      return;
    }
    isRefreshing = true;
    rootElement.classList.remove('is-pull-active', 'is-pull-resetting');
    rootElement.classList.add('is-pull-refreshing');
    rootElement.style.setProperty('--pull-distance', `${pullThreshold}px`);
    pullToRefresh.classList.add('is-refreshing');
    pullToRefresh.classList.remove('is-armed');
    setStatus(pullToRefresh.dataset.messageRefreshing);
    window.setTimeout(() => window.location.reload(), 180);
  };
  document.addEventListener('touchend', finish, {
    passive: true
  });
  document.addEventListener('touchcancel', reset, {
    passive: true
  });
};
setupPullToRefresh();

},{}],4:[function(require,module,exports){
"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
require("./main");
var _mediumZoom = _interopRequireDefault(require("medium-zoom"));
var _loadScript = _interopRequireDefault(require("./util/load-script"));
var _documentQuerySelectorAll = _interopRequireDefault(require("./util/document-query-selector-all"));
var _gallery = require("./util/gallery");
/* global prismJs */

const simplyPost = () => {
  /* «Обсудить»
  /* ---------------------------------------------------------- */
  // The Telegram bot writes the post's discussion link into its code injection
  // as [data-telegram-discussion-url]. When it is there, «Обсудить» opens that
  // discussion; otherwise it keeps the channel link from the theme settings.
  const telegramDiscussion = () => {
    const metadata = document.querySelector('[data-telegram-discussion-url]');
    const container = document.querySelector('[data-telegram-discussion]');
    const link = container && container.querySelector('[data-telegram-discussion-link]');
    if (!metadata || !container || !link) return;
    try {
      const url = new URL(metadata.getAttribute('data-telegram-discussion-url'));
      if (url.protocol !== 'https:' || url.hostname !== 't.me') return;
      link.href = url.toString();
      container.hidden = false;
    } catch {
      // Invalid metadata leaves the channel link in place.
    }
  };
  telegramDiscussion();

  /* All Video Responsive
  /* ---------------------------------------------------------- */
  const videoResponsive = () => {
    const selectors = ['iframe[src*="player.vimeo.com"]', 'iframe[src*="dailymotion.com"]', 'iframe[src*="youtube.com"]', 'iframe[src*="youtube-nocookie.com"]', 'iframe[src*="player.twitch.tv"]', 'iframe[src*="kickstarter.com"][src*="video.html"]'];
    (0, _documentQuerySelectorAll.default)(selectors.join(',')).forEach(el => {
      el.classList.add('aspect-video', 'w-full');
      el.removeAttribute('height');
      el.removeAttribute('width');
    });
  };
  videoResponsive();

  /* Gallery Card
  /* ---------------------------------------------------------- */
  // Before zoom, so pictures moved into a carousel are zoomable too.
  (0, _gallery.initGalleryCards)(document);

  /* medium-zoom
  /* ---------------------------------------------------------- */
  // The overlay colour follows the theme through --zoom-bg (content.css).
  const mediumZoomImg = () => {
    (0, _documentQuerySelectorAll.default)('.post-body img').forEach(el => !el.closest('a') && el.classList.add('simply-zoom'));
    (0, _mediumZoom.default)('.simply-zoom', {
      margin: 20
    });
  };
  mediumZoomImg();

  /* Plain videos play with the browser's own controls
  /* ---------------------------------------------------------- */
  (0, _documentQuerySelectorAll.default)('.post-body .kg-video-card video').forEach(video => {
    video.controls = true;
    video.removeAttribute('hidden');
  });

  /* highlight prismjs
  /* ---------------------------------------------------------- */
  if ((0, _documentQuerySelectorAll.default)('code[class*=language-]').length && typeof prismJs !== 'undefined') {
    (0, _loadScript.default)(prismJs);
  }
};
document.addEventListener('DOMContentLoaded', simplyPost);

},{"./main":2,"./util/document-query-selector-all":8,"./util/gallery":9,"./util/load-script":12,"@babel/runtime/helpers/interopRequireDefault":14,"medium-zoom":15}],5:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.initSearch = void 0;
var _keyboardInset = require("./util/keyboard-inset");
/* Search
/* ----------------------------------------------------------
   Replaces Ghost's sodo-search. The index is fetched lazily on first open,
   so nothing is downloaded for readers who never search. Results are drawn
   as the list rows of the home page (partials/site/row.hbs).
/* ---------------------------------------------------------- */

const INDEX_LIMIT = 'all';
const MAX_RESULTS = 20;
const MAX_RECENT = 8;
const DESKTOP = '(min-width: 641px)';
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const normalize = value => (value || '').toLowerCase().replace(/ё/g, 'е') // ё → е, so both spellings match
.replace(/\s+/g, ' ').trim();
const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

// Crude Russian stemming: "виза", "визу" and "визах" all reduce to "виз" so they
// match each other, with substring matching covering the rest. This is nowhere
// near a real morphological analyser — it just removes the endings that show up
// in ordinary search queries. Tokens are never cut below MIN_STEM characters,
// which keeps short words from collapsing into noise.
const MIN_STEM = 3;

// Longest first, so "ами" wins over "ми" and "ого" over "го".
const SUFFIXES = ['ами', 'ями', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ах', 'ях', 'ов', 'ев', 'ом', 'ем', 'ам', 'ям', 'ым', 'им', 'ый', 'ий', 'ые', 'ие', 'ых', 'их', 'ой', 'ей'];
const stem = token => {
  let result = token;
  const suffix = SUFFIXES.find(candidate => result.endsWith(candidate) && result.length - candidate.length >= MIN_STEM);
  if (suffix) result = result.slice(0, -suffix.length);
  while (result.length > MIN_STEM && /[аяоеыиуюьй]$/.test(result)) {
    result = result.slice(0, -1);
  }
  return result;
};

// The 300px size of a Ghost image, as the list rows use it.
const thumbUrl = url => /\/content\/images\/(?!size\/)/.test(url) ? url.replace('/content/images/', '/content/images/size/w300/') : url;
const NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>';

// The same markup as partials/site/row.hbs. -light/-dark covers are swapped to
// the current theme by themedImages() in main.js as the rows are added.
const rowHtml = post => {
  const art = /-(light|dark)\./.test(post.image) ? ' art' : '';
  const thumb = post.image ? `<img class="thumb${art}" src="${escapeHtml(thumbUrl(post.image))}" width="84" height="56" alt="" loading="lazy" decoding="async">` : `<span class="thumb is-empty">${NOTE_ICON}</span>`;
  const date = post.date ? new Date(post.date) : null;
  const label = date ? `${date.getDate()} ${MONTHS[date.getMonth()]}` : '';
  return `<a class="row" role="option" aria-selected="false" href="${escapeHtml(post.url)}">${thumb}` + `<span class="t">${escapeHtml(post.title)}</span><span class="d">${label}</span></a>`;
};
const scorePost = (post, tokens) => {
  let score = 0;
  tokens.forEach(token => {
    if (post.searchTitle.includes(token)) score += 10;else if (post.searchExcerpt.includes(token)) score += 4;else if (post.searchBody.includes(token)) score += 1;
  });

  // Every token has to land somewhere, otherwise a two-word query would match
  // posts containing only the more common of the two.
  const matchedAll = tokens.every(token => post.searchTitle.includes(token) || post.searchExcerpt.includes(token) || post.searchBody.includes(token));
  return matchedAll ? score : 0;
};
const initSearch = () => {
  const root = document.querySelector('[data-search]');
  if (!root) return;
  const sheet = root.querySelector('[data-search-sheet]');
  const input = root.querySelector('[data-search-input]');
  const resultsEl = root.querySelector('[data-search-results]');
  const messageEl = root.querySelector('[data-search-message]');
  const clearButton = root.querySelector('[data-search-clear]');
  const closeControls = root.querySelectorAll('[data-search-close]');
  const rootEl = document.documentElement;
  let posts = null;
  let indexRequest = null;
  let lastFocusedElement;
  let activeIndex = -1;
  let currentResults = [];
  let stopKeyboardTracking = () => {};
  const setMessage = text => {
    messageEl.removeAttribute('aria-label');
    messageEl.textContent = text || '';
    messageEl.hidden = !text;
  };

  // While the index loads: three pulsing dots instead of a word
  const setLoading = () => {
    messageEl.innerHTML = '<span class="dots-loader" aria-hidden="true"><span></span><span></span><span></span></span>';
    messageEl.setAttribute('aria-label', root.dataset.searchLoading || 'Загрузка');
    messageEl.hidden = false;
  };
  const loadIndex = () => {
    if (indexRequest) return indexRequest;
    const key = root.dataset.searchKey;
    const url = `${window.location.origin}/ghost/api/content/posts/` + `?key=${encodeURIComponent(key)}&limit=${INDEX_LIMIT}` + '&fields=id,title,url,excerpt,plaintext,feature_image,published_at&formats=plaintext&order=published_at%20desc';
    indexRequest = window.fetch(url).then(response => {
      if (!response.ok) throw new Error(`Search index responded ${response.status}`);
      return response.json();
    }).then(data => {
      posts = (data.posts || []).map(post => ({
        title: post.title || '',
        url: post.url,
        excerpt: post.excerpt || '',
        plaintext: post.plaintext || '',
        image: post.feature_image || '',
        date: post.published_at,
        searchTitle: normalize(post.title),
        searchExcerpt: normalize(post.excerpt),
        searchBody: normalize(post.plaintext)
      }));
      return posts;
    }).catch(error => {
      // Allow a retry on the next keystroke rather than caching the failure.
      indexRequest = null;
      throw error;
    });
    return indexRequest;
  };
  const setActive = index => {
    const items = Array.from(resultsEl.children);
    if (!items.length) return;
    activeIndex = (index + items.length) % items.length;
    items.forEach((item, position) => {
      const isActive = position === activeIndex;
      item.classList.toggle('is-active', isActive);
      item.setAttribute('aria-selected', String(isActive));
      if (isActive) item.scrollIntoView({
        block: 'nearest'
      });
    });
  };
  const render = results => {
    currentResults = results;
    activeIndex = -1;
    resultsEl.innerHTML = results.map(rowHtml).join('');
  };

  // The index is ordered newest first, so an empty query can offer something to
  // tap straight away instead of a blank sheet. Costs nothing extra — the index
  // is already being fetched when the sheet opens.
  const showRecent = () => {
    if (!posts || !posts.length) {
      render([]);
      return;
    }
    render(posts.slice(0, MAX_RECENT));
    setMessage('');
  };
  const runSearch = () => {
    const query = normalize(input.value);
    clearButton.hidden = !input.value;
    if (!query) {
      showRecent();
      return;
    }
    let tokens = query.split(' ').filter(Boolean).map(stem);

    // One-letter words ("в", "и") match inside nearly every post; drop them
    // when there is a real word to search by.
    if (tokens.some(token => token.length > 1)) tokens = tokens.filter(token => token.length > 1);
    const search = () => {
      const results = posts.map(post => ({
        post,
        score: scorePost(post, tokens)
      })).filter(entry => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, MAX_RESULTS).map(entry => entry.post);
      render(results);
      setMessage(results.length ? '' : root.dataset.searchEmpty || 'Ничего не найдено');
    };
    if (posts) {
      search();
      return;
    }
    setLoading();
    loadIndex().then(() => {
      // The reader may have typed on, or closed the sheet, while we waited.
      if (normalize(input.value) === query) search();else runSearch();
    }).catch(() => setMessage(root.dataset.searchError || 'Поиск временно недоступен'));
  };
  const isOpen = () => rootEl.classList.contains('is-search-open');
  const setOpen = open => {
    if (open === isOpen()) return;
    if (open) {
      root.hidden = false;
      lastFocusedElement = document.activeElement;

      // Force a reflow so the sheet animates in from its off-screen transform
      // instead of appearing in place.
      void root.offsetWidth;
    }
    rootEl.classList.toggle('is-search-open', open);
    if (open) {
      stopKeyboardTracking = (0, _keyboardInset.trackKeyboardInset)(root, 'search');

      // On a phone the sheet opens on the latest posts and leaves the keyboard
      // down until the field is tapped: raising it with the sheet made the
      // whole screen lurch. With a real keyboard the field is focused at
      // once, synchronously: from requestAnimationFrame the user-gesture chain
      // is broken and iOS Safari refuses to raise an on-screen one.
      if (window.matchMedia(DESKTOP).matches) input.focus({
        preventScroll: true
      });else sheet.focus({
        preventScroll: true
      });
      loadIndex().then(() => {
        if (isOpen() && !input.value) showRecent();
      }).catch(() => {});
      return;
    }
    stopKeyboardTracking();
    input.value = '';
    clearButton.hidden = true;
    render([]);
    setMessage('');
    if (lastFocusedElement && lastFocusedElement.isConnected) lastFocusedElement.focus({
      preventScroll: true
    });

    // Keep the node in the tree until the slide-out animation finishes.
    window.setTimeout(() => {
      if (!isOpen()) root.hidden = true;
    }, 240);
  };

  // Take over every search trigger, including links that used to hand off to
  // sodo-search.
  document.querySelectorAll('[data-ghost-search], [data-search-open]').forEach(trigger => {
    trigger.addEventListener('click', event => {
      event.preventDefault();
      setOpen(!isOpen());
    });
  });
  closeControls.forEach(control => {
    control.addEventListener('click', () => setOpen(false));
  });

  // Wide screens leave the page's scrollbar in place while search is open
  // (see search.css), so the wheel is stopped here instead: it scrolls the
  // results when they overflow and nothing at all otherwise.
  root.addEventListener('wheel', event => {
    const scrollable = event.target.closest('[data-search-results]') && resultsEl.scrollHeight > resultsEl.clientHeight;
    if (!scrollable) event.preventDefault();
  }, {
    passive: false
  });
  resultsEl.addEventListener('click', event => {
    if (!event.target.closest('a[href]')) return;
    if (window.simplyStartNavigation) window.simplyStartNavigation();
    // Back from the post, the page is shown without the sheet over it.
    window.setTimeout(() => setOpen(false), 0);
  });
  input.addEventListener('input', runSearch);
  clearButton.addEventListener('click', () => {
    input.value = '';
    runSearch();
    input.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !isOpen() && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      // Esc closes a zoomed picture first, nothing else.
      if (document.querySelector('.medium-zoom-image--opened')) return;
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(activeIndex + 1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(activeIndex - 1);
      return;
    }
    if (event.key === 'Enter') {
      const target = activeIndex >= 0 ? currentResults[activeIndex] : currentResults[0];
      if (!target) return;
      event.preventDefault();
      if (window.simplyStartNavigation) window.simplyStartNavigation();
      window.location.assign(target.url);
      return;
    }
    if (event.key !== 'Tab') return;

    // Two focusable stops only (input and cancel), so a manual wrap is enough.
    const focusable = Array.from(sheet.querySelectorAll('input, a[href], button:not([disabled]):not([hidden])'));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
};
exports.initSearch = initSearch;

},{"./util/keyboard-inset":11}],6:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.initSubscribe = void 0;
var _keyboardInset = require("./util/keyboard-inset");
/* Subscribe
/* ----------------------------------------------------------
   The «Подписаться» dialog (a bottom sheet on phones) and the same block under
   a post. The forms are real Ghost member forms: Portal's script sends them
   and marks the form .loading / .success / .error. This module adds the
   address check before sending and turns Ghost's classes into the block's
   states — dots while sending, «Осталось подтвердить» — without changing its height. */

const INVALID_EMAIL = 'Похоже, в адресе ошибка';
const SEND_FAILED = 'Не получилось отправить, ещё раз?';
const resetBox = box => {
  if (!box) return;
  box.classList.remove('is-done');
  box.querySelectorAll('[data-subscribe-form]').forEach(form => {
    form.reset();
    form.classList.remove('is-invalid', 'loading', 'success', 'error');
    const error = form.querySelector('[data-subscribe-error]');
    if (error) error.textContent = '';
  });
};
const showError = (form, message) => {
  form.classList.add('is-invalid');
  form.querySelector('[data-subscribe-error]').textContent = message;
};
const clearError = form => {
  form.classList.remove('is-invalid');
  form.querySelector('[data-subscribe-error]').textContent = '';
};

// Follows the classes Ghost puts on the form while sending it.
const watchForm = form => {
  const box = form.closest('.sub-box');
  const input = form.querySelector('[data-members-email]');
  const button = form.querySelector('[type="submit"]');
  const sync = () => {
    const sending = form.classList.contains('loading');
    button.disabled = sending;
    button.classList.toggle('is-loading', sending); // the label hides and three dots pulse over it
    button.setAttribute('aria-busy', String(sending));
    if (form.classList.contains('success')) {
      form.classList.remove('success');
      box.querySelector('[data-subscribe-email]').textContent = input.value;
      box.classList.add('is-done');
      const done = box.querySelector('[data-subscribe-close].m-close');
      // focus for keyboard and screen readers, without a ring the reader didn't ask for
      if (done) done.focus({
        preventScroll: true,
        focusVisible: false
      });
    } else if (form.classList.contains('error')) {
      form.classList.remove('error');
      showError(form, SEND_FAILED);
    }
  };
  new window.MutationObserver(sync).observe(form, {
    attributes: true,
    attributeFilter: ['class']
  });
  input.addEventListener('input', () => clearError(form));
};
const initSubscribe = () => {
  const root = document.documentElement;
  const forms = Array.from(document.querySelectorAll('[data-subscribe-form]'));
  forms.forEach(watchForm);

  // Runs in the capture phase, before Portal's own listener on the form: a
  // wrong address never leaves the page.
  document.addEventListener('submit', event => {
    const form = event.target.closest && event.target.closest('[data-subscribe-form]');
    if (!form) return;
    const input = form.querySelector('[data-members-email]');
    input.value = input.value.trim();
    if (!input.value || !input.checkValidity()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showError(form, INVALID_EMAIL);
      input.focus();
      return;
    }
    clearError(form);
  }, true);
  const modal = document.querySelector('[data-subscribe-modal]');
  if (!modal) return;
  const card = modal.querySelector('.sub-box');
  let returnFocus;
  let closeTimer;
  let stopKeyboardTracking = () => {};
  const isOpen = () => !modal.hidden && modal.classList.contains('is-open');
  const open = () => {
    if (isOpen()) return;
    returnFocus = document.activeElement;
    resetBox(card);
    window.clearTimeout(closeTimer);
    modal.hidden = false;
    root.classList.add('has-modal');
    root.style.overflow = 'hidden';
    stopKeyboardTracking = (0, _keyboardInset.trackKeyboardInset)(modal, 'subscribe');
    window.requestAnimationFrame(() => modal.classList.add('is-open'));

    // With a real keyboard the field is ready at once. On a phone the sheet
    // opens with the keyboard down, the field is one tap away.
    if (window.matchMedia('(min-width: 641px)').matches) {
      modal.querySelector('[data-members-email]').focus({
        preventScroll: true
      });
    } else {
      card.setAttribute('tabindex', '-1');
      card.focus({
        preventScroll: true
      });
    }
  };
  const close = () => {
    if (!isOpen()) return;
    modal.classList.remove('is-open');
    root.classList.remove('has-modal');
    root.style.overflow = '';
    stopKeyboardTracking();
    closeTimer = window.setTimeout(() => {
      modal.hidden = true;
    }, 180);
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({
      preventScroll: true
    });
  };
  document.addEventListener('click', event => {
    if (event.target.closest('[data-subscribe-open]')) {
      event.preventDefault();
      open();
    }
  });

  // Links that would open Portal's sign-up (a members-only notice, an old
  // newsletter link) open this dialog instead. Capture phase, so Portal's own
  // handler on the link never runs.
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-portal="signup"], a[href="#/portal/signup"], a[href="#/portal/signup/"]');
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
    open();
  }, true);
  modal.addEventListener('click', event => {
    if (event.target === modal || event.target.closest('[data-subscribe-close]')) close();
  });
  document.addEventListener('keydown', event => {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;

    // keep Tab inside the dialog
    const focusable = Array.from(modal.querySelectorAll('button, input, a[href]')).filter(element => element.getClientRects().length && !element.disabled && window.getComputedStyle(element).visibility !== 'hidden');
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
};
exports.initSubscribe = initSubscribe;

},{"./util/keyboard-inset":11}],7:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.initTurnstile = exports.ensureClearance = void 0;
/* Turnstile
/* ----------------------------------------------------------
   Bots post other people's addresses to the signup form (2026-12-14: ~80 a
   day, from rotating cloud IPs). Cloudflare answers a POST to
   /members/api/send-magic-link/ with a JS challenge, which a fetch from the
   page can't solve. An invisible Turnstile widget with pre-clearance sets the
   cf_clearance cookie beforehand, so a real reader's request goes through.
   It runs only when someone is about to sign up or sign in: focus on a
   member form, a Portal link, or #/portal in the address. */

const SITE_KEY = '0x4AAAAAAGvkRGK6CGg3gC1T';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const STORE = 'cf-clearance-at';
const FRESH_MS = 20 * 60 * 60 * 1000; // the zone keeps clearance for 24 h

let pending;
const isFresh = () => {
  try {
    return Date.now() - Number(window.localStorage.getItem(STORE) || 0) < FRESH_MS;
  } catch (e) {
    return false;
  }
};
const loadScript = () => new Promise((resolve, reject) => {
  if (window.turnstile) return resolve(window.turnstile);
  const script = document.createElement('script');
  script.src = SCRIPT;
  script.async = true;
  script.onload = () => resolve(window.turnstile);
  script.onerror = reject;
  document.head.appendChild(script);
});

// Resolves when the clearance cookie is set (or right away if it's fresh).
// Never rejects: if Turnstile can't load, the form still tries to send.
const ensureClearance = () => {
  if (isFresh()) return Promise.resolve();
  if (pending) return pending;
  pending = loadScript().then(turnstile => new Promise(resolve => {
    const box = document.createElement('div');
    box.hidden = true;
    document.body.appendChild(box);
    const done = ok => {
      if (ok) {
        try {
          window.localStorage.setItem(STORE, String(Date.now()));
        } catch (e) {}
      }
      box.remove();
      pending = null;
      resolve();
    };
    turnstile.render(box, {
      sitekey: SITE_KEY,
      callback: () => done(true),
      'error-callback': () => done(false),
      'timeout-callback': () => done(false)
    });
  })).catch(() => {
    pending = null;
  });
  return pending;
};
exports.ensureClearance = ensureClearance;
const initTurnstile = () => {
  const warm = () => {
    ensureClearance();
  };
  const memberField = el => el.closest && el.closest('form[data-members-form]');
  document.addEventListener('focusin', event => {
    if (memberField(event.target)) warm();
  });
  document.addEventListener('pointerdown', event => {
    if (memberField(event.target) || event.target.closest && event.target.closest('[data-portal], [data-subscribe-open], a[href*="#/portal"]')) warm();
  });
  window.addEventListener('hashchange', () => {
    if (window.location.hash.startsWith('#/portal')) warm();
  });
  if (window.location.hash.startsWith('#/portal')) warm();

  // A form sent before the cookie is ready waits for it, then goes again.
  // Registered after the subscribe check, so a wrong address stops first.
  const released = new WeakSet();
  document.addEventListener('submit', event => {
    const form = memberField(event.target);
    if (!form || event.defaultPrevented || isFresh()) return;
    if (released.has(form)) {
      released.delete(form);
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    ensureClearance().then(() => {
      released.add(form);
      form.requestSubmit();
    });
  }, true);
};
exports.initTurnstile = initTurnstile;

},{}],8:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.default = void 0;
var _default = (selector, parent = document) => Array.prototype.slice.call(parent.querySelectorAll(selector), 0);
exports.default = _default;

},{}],9:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.mergeVideosIntoGalleries = exports.initGalleryCards = void 0;
var _horizontalCarousel = require("./horizontal-carousel");
const isVideoCard = element => element && element.matches && element.matches('figure.kg-video-card');

// A gallery in Ghost holds only pictures. A video card placed right before or
// right after a gallery becomes one of its slides: the first or the last.
// The slide is a plain <video controls> rather than Ghost's player, because the
// notes feed copies galleries with cloneNode, which loses the player's script.
const createVideoSlide = card => {
  const source = card.querySelector('video');
  if (!source || !source.getAttribute('src')) return null;
  const width = Number(source.getAttribute('width')) || 16;
  const height = Number(source.getAttribute('height')) || 9;
  const poster = card.getAttribute('data-kg-custom-thumbnail') || card.getAttribute('data-kg-thumbnail');
  const slide = document.createElement('div');
  const video = document.createElement('video');
  slide.className = 'kg-gallery-image kg-gallery-video';
  slide.style.flex = `${width / height} 1 0%`;
  video.src = source.getAttribute('src');
  video.setAttribute('width', width);
  video.setAttribute('height', height);
  video.setAttribute('playsinline', '');
  video.setAttribute('preload', 'metadata');
  video.controls = true;
  if (poster) video.poster = poster;
  if (source.hasAttribute('loop')) {
    video.loop = true;
    video.muted = true;
    video.autoplay = true;
    video.setAttribute('muted', '');
    video.setAttribute('autoplay', '');
  }
  slide.appendChild(video);
  return slide;
};
const adjacentVideoCards = (gallery, direction) => {
  const cards = [];
  let sibling = gallery[direction];
  while (isVideoCard(sibling)) {
    cards.push(sibling);
    sibling = sibling[direction];
  }
  return cards;
};
const mergeVideosIntoGalleries = root => {
  root.querySelectorAll('.kg-gallery-card').forEach(gallery => {
    const rows = gallery.querySelectorAll('.kg-gallery-row');
    if (!rows.length) return;
    const firstRow = rows[0];
    const lastRow = rows[rows.length - 1];
    const videosBefore = adjacentVideoCards(gallery, 'previousElementSibling');
    videosBefore.forEach(card => {
      const slide = createVideoSlide(card);
      if (!slide) return;
      firstRow.insertBefore(slide, firstRow.firstChild);
      card.remove();
    });

    // Scroll snapping keeps the slide it last snapped to, so a slide added in
    // front would open the carousel on the second item.
    const container = gallery.querySelector('.kg-gallery-container');
    if (videosBefore.length && container) container.scrollLeft = 0;
    adjacentVideoCards(gallery, 'nextElementSibling').forEach(card => {
      const slide = createVideoSlide(card);
      if (!slide) return;
      lastRow.appendChild(slide);
      card.remove();
    });
  });
};
exports.mergeVideosIntoGalleries = mergeVideosIntoGalleries;
const setGalleryImageSizes = root => {
  root.querySelectorAll('.kg-gallery-image > img, .kg-gallery-video > video').forEach(image => {
    const container = image.closest('.kg-gallery-image');
    const width = Number(image.getAttribute('width'));
    const height = Number(image.getAttribute('height'));
    const galleryHeight = image.closest('.story-note-gallery') ? 20 : 25;
    if (!container || !width || !height) return;
    container.style.setProperty('--gallery-image-width', `${galleryHeight * width / height}rem`);
    container.style.setProperty('--gallery-image-ratio', `${width} / ${height}`);
    if (height > width) {
      container.classList.add('is-portrait');
    }
  });
  root.querySelectorAll('.kg-gallery-row').forEach(row => {
    const images = Array.from(row.querySelectorAll('.kg-gallery-image'));
    if (images.length && images.every(image => image.classList.contains('is-portrait'))) {
      row.classList.add('is-portrait-row');
    }
  });
};
const initGalleryPagination = root => {
  root.querySelectorAll('.kg-gallery-container').forEach(gallery => {
    if (gallery.dataset.horizontalCarouselInitialized === 'true') return;
    const images = Array.from(gallery.querySelectorAll('.kg-gallery-image'));
    if (images.length < 2) return;
    const pagination = document.createElement('div');
    pagination.className = 'kg-gallery-pagination';
    pagination.setAttribute('aria-live', 'polite');
    pagination.setAttribute('role', 'status');
    gallery.insertAdjacentElement('afterend', pagination);
    (0, _horizontalCarousel.initHorizontalCarousel)({
      carousel: gallery,
      items: images,
      pagination,
      dotClassName: 'kg-gallery-pagination-dot'
    });
  });
};

// A video keeps playing with its sound after it slides out of view; pause it.
const pauseHiddenVideos = root => {
  if (!('IntersectionObserver' in window)) return;
  root.querySelectorAll('.kg-gallery-video > video').forEach(video => {
    if (video.dataset.pauseWhenHidden === 'true' || video.loop) return;
    video.dataset.pauseWhenHidden = 'true';
    new window.IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting && !video.paused) video.pause();
      });
    }, {
      threshold: 0.25
    }).observe(video);
  });
};
const initGalleryCards = root => {
  mergeVideosIntoGalleries(root);
  setGalleryImageSizes(root);
  pauseHiddenVideos(root);
  initGalleryPagination(root);
};
exports.initGalleryCards = initGalleryCards;

},{"./horizontal-carousel":10}],10:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.initHorizontalCarousel = void 0;
const getVisibleItemIndex = (carousel, items) => {
  const carouselRect = carousel.getBoundingClientRect();
  let greatestVisibility = -1;
  let visibleIndex = 0;
  items.forEach((item, index) => {
    const itemRect = item.getBoundingClientRect();
    const visibleWidth = Math.max(0, Math.min(itemRect.right, carouselRect.right) - Math.max(itemRect.left, carouselRect.left));
    const visibility = visibleWidth / Math.min(itemRect.width, carouselRect.width);
    if (visibility > greatestVisibility) {
      greatestVisibility = visibility;
      visibleIndex = index;
    }
  });
  const remainingScroll = carousel.scrollWidth - carousel.clientWidth - carousel.scrollLeft;
  if (carousel.scrollLeft <= 1) return 0;
  if (remainingScroll <= 1) return items.length - 1;
  return visibleIndex;
};

// The browser's video controls sit in a strip along the bottom of the video and
// seeking there is a drag too, so a drag starting there belongs to the player.
// Anywhere else on a video the drag scrolls the carousel; a plain click (under
// the drag threshold) still reaches the video and plays or pauses it.
const MEDIA_CONTROLS_HEIGHT = 56;
const isOnMediaControls = event => {
  const target = event.target;
  if (target.closest('input, button, select')) return true;
  if (target.tagName !== 'VIDEO' || !target.controls) return false;
  return event.clientY > target.getBoundingClientRect().bottom - MEDIA_CONTROLS_HEIGHT;
};
const initCarouselDrag = carousel => {
  let pointerId;
  let startX = 0;
  let startScrollLeft = 0;
  let isDragging = false;
  let suppressClick = false;
  const finishDrag = () => {
    if (pointerId === undefined) return;
    if (carousel.hasPointerCapture(pointerId)) {
      carousel.releasePointerCapture(pointerId);
    }
    suppressClick = isDragging;
    pointerId = undefined;
    isDragging = false;
    carousel.classList.remove('is-dragging');
    window.setTimeout(() => {
      suppressClick = false;
    }, 0);
  };
  carousel.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if (isOnMediaControls(event)) return;
    if (carousel.scrollWidth <= carousel.clientWidth + 1) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startScrollLeft = carousel.scrollLeft;
  });
  carousel.addEventListener('pointermove', event => {
    if (event.pointerId !== pointerId) return;
    const distance = event.clientX - startX;
    if (!isDragging && Math.abs(distance) < 5) return;
    if (!isDragging) {
      carousel.setPointerCapture(pointerId);
    }
    isDragging = true;
    carousel.classList.add('is-dragging');
    carousel.scrollLeft = startScrollLeft - distance;
    event.preventDefault();
  });
  carousel.addEventListener('pointerup', finishDrag);
  carousel.addEventListener('pointercancel', finishDrag);
  carousel.addEventListener('dragstart', event => {
    if (pointerId !== undefined) event.preventDefault();
  });
  carousel.addEventListener('click', event => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
};
const initHorizontalCarousel = ({
  carousel,
  items,
  pagination,
  dotClassName,
  previousButton,
  nextButton
}) => {
  if (!carousel || carousel.dataset.horizontalCarouselInitialized === 'true') return;
  carousel.dataset.horizontalCarouselInitialized = 'true';
  if (items.length < 2) {
    if (pagination) pagination.hidden = true;
    if (previousButton) previousButton.hidden = true;
    if (nextButton) nextButton.hidden = true;
    return;
  }
  const dots = pagination ? items.map(() => {
    const dot = document.createElement('span');
    dot.className = dotClassName;
    dot.setAttribute('aria-hidden', 'true');
    pagination.appendChild(dot);
    return dot;
  }) : [];
  let activeIndex = -1;
  let animationFrame;
  let scrollingTimeout;
  const updateCarousel = () => {
    // Centred slides still overflow to the right once they stop fitting, so
    // the measurement holds with .is-static on.
    const hasOverflow = carousel.scrollWidth > carousel.clientWidth + 1;
    // When every slide fits there is nothing to swipe: no dots, and the slides
    // sit in the middle instead of hugging the left edge.
    carousel.classList.toggle('is-static', !hasOverflow);
    const remainingScroll = carousel.scrollWidth - carousel.clientWidth - carousel.scrollLeft;
    const visibleIndex = getVisibleItemIndex(carousel, items);
    if (visibleIndex !== activeIndex) {
      if (activeIndex >= 0 && dots.length) dots[activeIndex].classList.remove('is-active');
      activeIndex = visibleIndex;
      if (dots.length) {
        dots[activeIndex].classList.add('is-active');
        pagination.setAttribute('aria-label', `${activeIndex + 1} / ${items.length}`);
      }
    }
    if (pagination) pagination.hidden = !hasOverflow;
    if (previousButton) {
      previousButton.hidden = !hasOverflow;
      previousButton.disabled = carousel.scrollLeft <= 1;
    }
    if (nextButton) {
      nextButton.hidden = !hasOverflow;
      nextButton.disabled = remainingScroll <= 1;
    }
    animationFrame = null;
  };
  const requestUpdate = () => {
    if (animationFrame) return;
    animationFrame = window.requestAnimationFrame(updateCarousel);
  };
  const scrollByItem = direction => {
    const carouselStyles = window.getComputedStyle(carousel);
    const itemWidth = items[0].getBoundingClientRect().width;
    const gap = Number.parseFloat(carouselStyles.columnGap || carouselStyles.gap) || 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    carousel.scrollBy({
      left: direction * (itemWidth + gap),
      behavior: reducedMotion ? 'auto' : 'smooth'
    });
  };

  // Items slide under a resting pointer while the track scrolls, and their
  // hover styles would flash from one to the next: the class lets CSS hold
  // them back until the track is still.
  const markScrolling = () => {
    carousel.classList.add('is-scrolling');
    window.clearTimeout(scrollingTimeout);
    scrollingTimeout = window.setTimeout(() => carousel.classList.remove('is-scrolling'), 150);
  };
  carousel.addEventListener('scroll', () => {
    requestUpdate();
    markScrolling();
  }, {
    passive: true
  });
  window.addEventListener('resize', requestUpdate);
  if (previousButton) {
    previousButton.addEventListener('click', () => scrollByItem(-1));
  }
  if (nextButton) {
    nextButton.addEventListener('click', () => scrollByItem(1));
  }
  carousel.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    scrollByItem(event.key === 'ArrowLeft' ? -1 : 1);
  });
  initCarouselDrag(carousel);
  updateCarousel();
};
exports.initHorizontalCarousel = initHorizontalCarousel;

},{}],11:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.trackKeyboardInset = void 0;
// iOS keeps position:fixed anchored to the layout viewport, so an open
// keyboard would otherwise sit on top of a bottom sheet. While the sheet is
// open this hands it the keyboard's height and the room left above it, as
// --<name>-keyboard-inset and --<name>-available-height on `element`, plus
// --<name>-viewport-top: how far the visible area has been panned down.
// While a keyboard is up `element` also gets [data-keyboard].
// Returns a function that stops the tracking.
const trackKeyboardInset = (element, name) => {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const sync = () => {
    const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    element.style.setProperty(`--${name}-keyboard-inset`, `${inset}px`);
    element.style.setProperty(`--${name}-available-height`, `${viewport.height - 32}px`);
    element.style.setProperty(`--${name}-viewport-top`, `${viewport.offsetTop}px`);
    element.toggleAttribute('data-keyboard', inset > 80);
  };
  sync();
  viewport.addEventListener('resize', sync);
  viewport.addEventListener('scroll', sync);
  return () => {
    element.removeAttribute('data-keyboard');
    viewport.removeEventListener('resize', sync);
    viewport.removeEventListener('scroll', sync);
  };
};
exports.trackKeyboardInset = trackKeyboardInset;

},{}],12:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.default = void 0;
var _default = (src, callback) => {
  const scriptElement = document.createElement('script');
  scriptElement.src = src;
  scriptElement.defer = true;
  scriptElement.async = true;
  callback && scriptElement.addEventListener('load', callback);
  document.body.appendChild(scriptElement);
};
exports.default = _default;

},{}],13:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.initShareLink = void 0;
const FEEDBACK_DURATION = 2000;
const feedbackTimers = new WeakMap();
const idleCaptions = new WeakMap();

// Touch devices get the OS share sheet; a desktop share sheet is rarely useful.
const prefersNativeShare = () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;
const copyWithTextarea = text => {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (error) {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
};

// Safari only grants clipboard access within the gesture task, so this must stay
// synchronous up to the writeText() call — never await anything before it.
const copyToClipboard = text => {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => {
      if (!copyWithTextarea(text)) throw new Error('Copy to clipboard failed');
    });
  }
  return copyWithTextarea(text) ? Promise.resolve() : Promise.reject(new Error('Copy to clipboard failed'));
};
const showCopied = button => {
  const text = button.querySelector('.share-link-text');
  if (!text) return;
  window.clearTimeout(feedbackTimers.get(button));
  if (!idleCaptions.has(button)) idleCaptions.set(button, text.textContent);
  button.classList.add('is-copied');
  // The caption itself is the live region, so swapping it both shows and
  // announces the confirmation — no separate toast to keep in sync.
  text.textContent = button.dataset.messageCopied || idleCaptions.get(button);
  feedbackTimers.set(button, window.setTimeout(() => {
    button.classList.remove('is-copied');
    text.textContent = idleCaptions.get(button);
  }, FEEDBACK_DURATION));
};
const copyAndConfirm = (button, url) => {
  copyToClipboard(url).then(() => showCopied(button)).catch(() => {});
};
const initShareLink = () => {
  // Delegated so notes appended by infinite scroll are covered too.
  document.addEventListener('click', event => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const button = target.closest('[data-share-link]');
    if (!button) return;
    event.preventDefault();
    const url = button.dataset.shareUrl || window.location.href;
    const title = button.dataset.shareTitle || document.title;
    if (prefersNativeShare()) {
      navigator.share({
        title,
        url
      }).catch(error => {
        // Dismissing the share sheet is a normal outcome, not a failure.
        if (error && error.name === 'AbortError') return;
        copyAndConfirm(button, url);
      });
      return;
    }
    copyAndConfirm(button, url);
  });
};
exports.initShareLink = initShareLink;

},{}],14:[function(require,module,exports){
function _interopRequireDefault(e) {
  return e && e.__esModule ? e : {
    "default": e
  };
}
module.exports = _interopRequireDefault, module.exports.__esModule = true, module.exports["default"] = module.exports;
},{}],15:[function(require,module,exports){
/*! medium-zoom 1.1.0 | MIT License | https://github.com/francoischalifour/medium-zoom */
!function(e,t){"object"==typeof exports&&"undefined"!=typeof module?module.exports=t():"function"==typeof define&&define.amd?define(t):(e=e||self).mediumZoom=t()}(this,(function(){"use strict";var e=Object.assign||function(e){for(var t=1;t<arguments.length;t++){var o=arguments[t];for(var n in o)Object.prototype.hasOwnProperty.call(o,n)&&(e[n]=o[n])}return e},t=function(e){return"IMG"===e.tagName},o=function(e){return e&&1===e.nodeType},n=function(e){return".svg"===(e.currentSrc||e.src).substr(-4).toLowerCase()},i=function(e){try{return Array.isArray(e)?e.filter(t):function(e){return NodeList.prototype.isPrototypeOf(e)}(e)?[].slice.call(e).filter(t):o(e)?[e].filter(t):"string"==typeof e?[].slice.call(document.querySelectorAll(e)).filter(t):[]}catch(e){throw new TypeError("The provided selector is invalid.\nExpects a CSS selector, a Node element, a NodeList or an array.\nSee: https://github.com/francoischalifour/medium-zoom")}},r=function(e){var t=document.createElement("div");return t.classList.add("medium-zoom-overlay"),t.style.background=e,t},d=function(e){var t=e.getBoundingClientRect(),o=t.top,n=t.left,i=t.width,r=t.height,d=e.cloneNode(),a=window.pageYOffset||document.documentElement.scrollTop||document.body.scrollTop||0,m=window.pageXOffset||document.documentElement.scrollLeft||document.body.scrollLeft||0;return d.removeAttribute("id"),d.style.position="absolute",d.style.top=o+a+"px",d.style.left=n+m+"px",d.style.width=i+"px",d.style.height=r+"px",d.style.transform="",d},a=function(t,o){var n=e({bubbles:!1,cancelable:!1,detail:void 0},o);if("function"==typeof window.CustomEvent)return new CustomEvent(t,n);var i=document.createEvent("CustomEvent");return i.initCustomEvent(t,n.bubbles,n.cancelable,n.detail),i};return function(e,t){void 0===t&&(t={});var o=t.insertAt;if(e&&"undefined"!=typeof document){var n=document.head||document.getElementsByTagName("head")[0],i=document.createElement("style");i.type="text/css","top"===o&&n.firstChild?n.insertBefore(i,n.firstChild):n.appendChild(i),i.styleSheet?i.styleSheet.cssText=e:i.appendChild(document.createTextNode(e))}}(".medium-zoom-overlay{position:fixed;top:0;right:0;bottom:0;left:0;opacity:0;transition:opacity .3s;will-change:opacity}.medium-zoom--opened .medium-zoom-overlay{cursor:pointer;cursor:zoom-out;opacity:1}.medium-zoom-image{cursor:pointer;cursor:zoom-in;transition:transform .3s cubic-bezier(.2,0,.2,1)!important}.medium-zoom-image--hidden{visibility:hidden}.medium-zoom-image--opened{position:relative;cursor:pointer;cursor:zoom-out;will-change:transform}"),function t(m){var l=arguments.length>1&&void 0!==arguments[1]?arguments[1]:{},c=window.Promise||function(e){function t(){}e(t,t)},u=function(e){var t=e.target;t!==N?-1!==x.indexOf(t)&&w({target:t}):E()},s=function(){if(!A&&k.original){var e=window.pageYOffset||document.documentElement.scrollTop||document.body.scrollTop||0;Math.abs(S-e)>T.scrollOffset&&setTimeout(E,150)}},f=function(e){var t=e.key||e.keyCode;"Escape"!==t&&"Esc"!==t&&27!==t||E()},p=function(){var t=arguments.length>0&&void 0!==arguments[0]?arguments[0]:{},n=t;if(t.background&&(N.style.background=t.background),t.container&&t.container instanceof Object&&(n.container=e({},T.container,t.container)),t.template){var i=o(t.template)?t.template:document.querySelector(t.template);n.template=i}return T=e({},T,n),x.forEach((function(e){e.dispatchEvent(a("medium-zoom:update",{detail:{zoom:j}}))})),j},g=function(){var o=arguments.length>0&&void 0!==arguments[0]?arguments[0]:{};return t(e({},T,o))},v=function(){for(var e=arguments.length,t=Array(e),o=0;o<e;o++)t[o]=arguments[o];var n=t.reduce((function(e,t){return[].concat(e,i(t))}),[]);return n.filter((function(e){return-1===x.indexOf(e)})).forEach((function(e){x.push(e),e.classList.add("medium-zoom-image")})),O.forEach((function(e){var t=e.type,o=e.listener,i=e.options;n.forEach((function(e){e.addEventListener(t,o,i)}))})),j},h=function(){for(var e=arguments.length,t=Array(e),o=0;o<e;o++)t[o]=arguments[o];k.zoomed&&E();var n=t.length>0?t.reduce((function(e,t){return[].concat(e,i(t))}),[]):x;return n.forEach((function(e){e.classList.remove("medium-zoom-image"),e.dispatchEvent(a("medium-zoom:detach",{detail:{zoom:j}}))})),x=x.filter((function(e){return-1===n.indexOf(e)})),j},z=function(e,t){var o=arguments.length>2&&void 0!==arguments[2]?arguments[2]:{};return x.forEach((function(n){n.addEventListener("medium-zoom:"+e,t,o)})),O.push({type:"medium-zoom:"+e,listener:t,options:o}),j},y=function(e,t){var o=arguments.length>2&&void 0!==arguments[2]?arguments[2]:{};return x.forEach((function(n){n.removeEventListener("medium-zoom:"+e,t,o)})),O=O.filter((function(o){return!(o.type==="medium-zoom:"+e&&o.listener.toString()===t.toString())})),j},b=function(){var t=arguments.length>0&&void 0!==arguments[0]?arguments[0]:{},i=t.target,r=function(){var t={width:document.documentElement.clientWidth,height:document.documentElement.clientHeight,left:0,top:0,right:0,bottom:0},i=void 0,r=void 0;if(T.container)if(T.container instanceof Object)i=(t=e({},t,T.container)).width-t.left-t.right-2*T.margin,r=t.height-t.top-t.bottom-2*T.margin;else{var d=(o(T.container)?T.container:document.querySelector(T.container)).getBoundingClientRect(),a=d.width,m=d.height,l=d.left,c=d.top;t=e({},t,{width:a,height:m,left:l,top:c})}i=i||t.width-2*T.margin,r=r||t.height-2*T.margin;var u=k.zoomedHd||k.original,s=n(u)?i:u.naturalWidth||i,f=n(u)?r:u.naturalHeight||r,p=u.getBoundingClientRect(),g=p.top,v=p.left,h=p.width,z=p.height,y=Math.min(Math.max(h,s),i)/h,b=Math.min(Math.max(z,f),r)/z,E=Math.min(y,b),w="scale("+E+") translate3d("+((i-h)/2-v+T.margin+t.left)/E+"px, "+((r-z)/2-g+T.margin+t.top)/E+"px, 0)";k.zoomed.style.transform=w,k.zoomedHd&&(k.zoomedHd.style.transform=w)};return new c((function(e){if(i&&-1===x.indexOf(i))e(j);else{if(k.zoomed)e(j);else{if(i)k.original=i;else{if(!(x.length>0))return void e(j);var t=x;k.original=t[0]}if(k.original.dispatchEvent(a("medium-zoom:open",{detail:{zoom:j}})),S=window.pageYOffset||document.documentElement.scrollTop||document.body.scrollTop||0,A=!0,k.zoomed=d(k.original),document.body.appendChild(N),T.template){var n=o(T.template)?T.template:document.querySelector(T.template);k.template=document.createElement("div"),k.template.appendChild(n.content.cloneNode(!0)),document.body.appendChild(k.template)}if(k.original.parentElement&&"PICTURE"===k.original.parentElement.tagName&&k.original.currentSrc&&(k.zoomed.src=k.original.currentSrc),document.body.appendChild(k.zoomed),window.requestAnimationFrame((function(){document.body.classList.add("medium-zoom--opened")})),k.original.classList.add("medium-zoom-image--hidden"),k.zoomed.classList.add("medium-zoom-image--opened"),k.zoomed.addEventListener("click",E),k.zoomed.addEventListener("transitionend",(function t(){A=!1,k.zoomed.removeEventListener("transitionend",t),k.original.dispatchEvent(a("medium-zoom:opened",{detail:{zoom:j}})),e(j)})),k.original.getAttribute("data-zoom-src")){k.zoomedHd=k.zoomed.cloneNode(),k.zoomedHd.removeAttribute("srcset"),k.zoomedHd.removeAttribute("sizes"),k.zoomedHd.removeAttribute("loading"),k.zoomedHd.src=k.zoomed.getAttribute("data-zoom-src"),k.zoomedHd.onerror=function(){clearInterval(m),console.warn("Unable to reach the zoom image target "+k.zoomedHd.src),k.zoomedHd=null,r()};var m=setInterval((function(){k.zoomedHd.complete&&(clearInterval(m),k.zoomedHd.classList.add("medium-zoom-image--opened"),k.zoomedHd.addEventListener("click",E),document.body.appendChild(k.zoomedHd),r())}),10)}else if(k.original.hasAttribute("srcset")){k.zoomedHd=k.zoomed.cloneNode(),k.zoomedHd.removeAttribute("sizes"),k.zoomedHd.removeAttribute("loading");var l=k.zoomedHd.addEventListener("load",(function(){k.zoomedHd.removeEventListener("load",l),k.zoomedHd.classList.add("medium-zoom-image--opened"),k.zoomedHd.addEventListener("click",E),document.body.appendChild(k.zoomedHd),r()}))}else r()}}}))},E=function(){return new c((function(e){if(!A&&k.original){A=!0,document.body.classList.remove("medium-zoom--opened"),k.zoomed.style.transform="",k.zoomedHd&&(k.zoomedHd.style.transform=""),k.template&&(k.template.style.transition="opacity 150ms",k.template.style.opacity=0),k.original.dispatchEvent(a("medium-zoom:close",{detail:{zoom:j}})),k.zoomed.addEventListener("transitionend",(function t(){k.original.classList.remove("medium-zoom-image--hidden"),document.body.removeChild(k.zoomed),k.zoomedHd&&document.body.removeChild(k.zoomedHd),document.body.removeChild(N),k.zoomed.classList.remove("medium-zoom-image--opened"),k.template&&document.body.removeChild(k.template),A=!1,k.zoomed.removeEventListener("transitionend",t),k.original.dispatchEvent(a("medium-zoom:closed",{detail:{zoom:j}})),k.original=null,k.zoomed=null,k.zoomedHd=null,k.template=null,e(j)}))}else e(j)}))},w=function(){var e=arguments.length>0&&void 0!==arguments[0]?arguments[0]:{},t=e.target;return k.original?E():b({target:t})},L=function(){return T},H=function(){return x},C=function(){return k.original},x=[],O=[],A=!1,S=0,T=l,k={original:null,zoomed:null,zoomedHd:null,template:null};"[object Object]"===Object.prototype.toString.call(m)?T=m:(m||"string"==typeof m)&&v(m),T=e({margin:0,background:"#fff",scrollOffset:40,container:null,template:null},T);var N=r(T.background);document.addEventListener("click",u),document.addEventListener("keyup",f),document.addEventListener("scroll",s),window.addEventListener("resize",E);var j={open:b,close:E,toggle:w,update:p,clone:g,attach:v,detach:h,on:z,off:y,getOptions:L,getImages:H,getZoomedImage:C};return j}}));

},{}]},{},[4])
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uL3NpbXBseS9ub2RlX21vZHVsZXMvYnJvd3Nlci1wYWNrL19wcmVsdWRlLmpzIiwic3JjL2pzL2dob3N0LWZyYW1lcy5qcyIsInNyYy9qcy9tYWluLmpzIiwic3JjL2pzL25hdmlnYXRpb24uanMiLCJzcmMvanMvcG9zdC5qcyIsInNyYy9qcy9zZWFyY2guanMiLCJzcmMvanMvc3Vic2NyaWJlLmpzIiwic3JjL2pzL3R1cm5zdGlsZS5qcyIsInNyYy9qcy91dGlsL2RvY3VtZW50LXF1ZXJ5LXNlbGVjdG9yLWFsbC5qcyIsInNyYy9qcy91dGlsL2dhbGxlcnkuanMiLCJzcmMvanMvdXRpbC9ob3Jpem9udGFsLWNhcm91c2VsLmpzIiwic3JjL2pzL3V0aWwva2V5Ym9hcmQtaW5zZXQuanMiLCJzcmMvanMvdXRpbC9sb2FkLXNjcmlwdC5qcyIsInNyYy9qcy91dGlsL3NoYXJlLWxpbmsuanMiLCIuLi9zaW1wbHkvbm9kZV9tb2R1bGVzL0BiYWJlbC9ydW50aW1lL2hlbHBlcnMvaW50ZXJvcFJlcXVpcmVEZWZhdWx0LmpzIiwiLi4vc2ltcGx5L25vZGVfbW9kdWxlcy9tZWRpdW0tem9vbS9kaXN0L21lZGl1bS16b29tLm1pbi5qcyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQTs7Ozs7OztBQ0FBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUEsTUFBTSxNQUFNLEdBQUc7RUFDYixjQUFjLEVBQUUsUUFBUTtFQUN4QixxQkFBcUIsRUFBRSxRQUFRO0VBQy9CLGdCQUFnQixFQUFFLFVBQVU7RUFDNUI7RUFDQSxlQUFlLEVBQUUsVUFBVTtFQUMzQixXQUFXLEVBQUUsVUFBVTtFQUN2QixRQUFRLEVBQUUsVUFBVTtFQUNwQixXQUFXLEVBQUU7QUFDZixDQUFDO0FBRUQsTUFBTSxRQUFRLEdBQUcsa0JBQWtCO0FBQ25DLE1BQU0sT0FBTyxHQUFHLG1CQUFtQjtBQUVuQyxNQUFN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LEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztJQUV0QixNQUFNLEdBQUcsR0FBRyxNQUFNLENBQUMsT0FBTyxDQUFDLFFBQVEsSUFBSSxNQUFNLENBQUMsUUFBUSxDQUFDLElBQUk7SUFDM0QsTUFBTSxLQUFLLEdBQUcsTUFBTSxDQUFDLE9BQU8sQ0FBQyxVQUFVLElBQUksUUFBUSxDQUFDLEtBQUs7SUFFekQsSUFBSSxrQkFBa0IsQ0FBQyxDQUFDLEVBQUU7TUFDeEIsU0FBUyxDQUFDLEtBQUssQ0FBQztRQUFFLEtBQUs7UUFBRTtNQUFJLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxLQUFLLElBQUk7UUFDN0M7UUFDQSxJQUFJLEtBQUssSUFBSSxLQUFLLENBQUMsSUFBSSxLQUFLLFlBQVksRUFBRTtRQUMxQyxjQUFjLENBQUMsTUFBTSxFQUFFLEdBQUcsQ0FBQztNQUM3QixDQUFDLENBQUM7TUFDRjtJQUNGO0lBRUEsY0FBYyxDQUFDLE1BQU0sRUFBRSxHQUFHLENBQUM7RUFDN0IsQ0FBQyxDQUFDO0FBQ0osQ0FBQztBQUFBLE9BQUEsQ0FBQSxhQUFBLEdBQUEsYUFBQTs7O0FDbEdEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUNMQTtBQUNBO0FBQ0EiLCJmaWxlIjoiZ2VuZXJhdGVkLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXNDb250ZW50IjpbIihmdW5jdGlvbigpe2Z1bmN0aW9uIHIoZSxuLHQpe2Z1bmN0aW9uIG8oaSxmKXtpZighbltpXSl7aWYoIWVbaV0pe3ZhciBjPVwiZnVuY3Rpb25cIj09dHlwZW9mIHJlcXVpcmUmJnJlcXVpcmU7aWYoIWYmJmMpcmV0dXJuIGMoaSwhMCk7aWYodSlyZXR1cm4gdShpLCEwKTt2YXIgYT1uZXcgRXJyb3IoXCJDYW5ub3QgZmluZCBtb2R1bGUgJ1wiK2krXCInXCIpO3Rocm93IGEuY29kZT1cIk1PRFVMRV9OT1RfRk9VTkRcIixhfXZhciBwPW5baV09e2V4cG9ydHM6e319O2VbaV1bMF0uY2FsbChwLmV4cG9ydHMsZnVuY3Rpb24ocil7dmFyIG49ZVtpXVsxXVtyXTtyZXR1cm4gbyhufHxyKX0scCxwLmV4cG9ydHMscixlLG4sdCl9cmV0dXJuIG5baV0uZXhwb3J0c31mb3IodmFyIHU9XCJmdW5jdGlvblwiPT10eXBlb2YgcmVxdWlyZSYmcmVxdWlyZSxpPTA7aTx0Lmxlbmd0aDtpKyspbyh0W2ldKTtyZXR1cm4gb31yZXR1cm4gcn0pKCkiLCIvKiBHaG9zdCBmcmFtZXNcbi8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgIFBvcnRhbCAoc2lnbnVwLCBzaWduaW4sIGFjY291bnQsIG5vdGlmaWNhdGlvbnMpIGFuZCBjb21tZW50cy11aSByZW5kZXJcbiAgIGludG8gc2FtZS1vcmlnaW4gaWZyYW1lcywgb3V0IG9mIHJlYWNoIG9mIHRoZSBwYWdlJ3MgQ1NTLiBUaGlzIHB1dHMgdGhlXG4gICB0aGVtZSdzIHN0eWxlcyBpbnRvIHRoZW06IHRoZSBHb2xvcyBUZXh0IGZvbnQsIGFuZCB0aGUgYnVpbHQgZ2hvc3QtcG9ydGFsLmNzcyBvclxuICAgZ2hvc3QtY29tbWVudHMuY3NzIGFzIGEgPHN0eWxlPiBhdCB0aGUgZW5kIG9mIHRoZSBmcmFtZSdzIGhlYWQgKHRoZSBVUkxzXG4gICBjb21lIGZyb20gPGxpbmsgZGF0YS1naG9zdC1mcmFtZS1jc3M+IGluIHRoZSB0ZW1wbGF0ZXMpLiBJdCBhbHNvIG1pcnJvcnNcbiAgIHRoZSBzaXRlJ3MgLmRhcmsgb250byB0aGUgZnJhbWUncyA8aHRtbD4gYXMgLnNpbXBseS1kYXJrLlxuXG4gICBHaG9zdCBjcmVhdGVzIHRoZXNlIGZyYW1lcyBsYXppbHkgYW5kIHJlLWNyZWF0ZXMgdGhlbSAoUG9ydGFsIG1vdW50cyBhIG5ld1xuICAgcG9wdXAgZnJhbWUgb24gZXZlcnkgb3BlbiksIHNvIGEgTXV0YXRpb25PYnNlcnZlciBwbHVzIGVhY2ggZnJhbWUncyBsb2FkXG4gICBldmVudCBmaW5kIHRoZW07IGEgZG9jdW1lbnQgaXMgc3R5bGVkIG9uY2UuIElmIGFueXRoaW5nIGhlcmUgZmFpbHMgdGhlXG4gICBmcmFtZXMgc2ltcGx5IGtlZXAgR2hvc3QncyBvd24gbG9vay5cbi8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0gKi9cblxuY29uc3QgRlJBTUVTID0ge1xuICAncG9ydGFsLXBvcHVwJzogJ3BvcnRhbCcsXG4gICdwb3J0YWwtbm90aWZpY2F0aW9uJzogJ3BvcnRhbCcsXG4gICdjb21tZW50cy1mcmFtZSc6ICdjb21tZW50cycsXG4gIC8vIGNvbW1lbnRzLXVpIG9wZW5zIGl0cyBkaWFsb2dzIGluIGEgZnVsbC1zY3JlZW4gZnJhbWUgdGl0bGVkIGJ5IHRoZSBwb3B1cCB0eXBlXG4gIGFkZERldGFpbHNQb3B1cDogJ2NvbW1lbnRzJyxcbiAgcmVwb3J0UG9wdXA6ICdjb21tZW50cycsXG4gIGN0YVBvcHVwOiAnY29tbWVudHMnLFxuICBkZWxldGVQb3B1cDogJ2NvbW1lbnRzJ1xufVxuXG5jb25zdCBTVFlMRV9JRCA9ICdzaW1wbHktZnJhbWUtY3NzJ1xuY29uc3QgRk9OVF9JRCA9ICdzaW1wbHktZnJhbWUtZm9udCdcblxuY29uc3Qgcm9vdEVsID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50XG5jb25zdCBjc3NUZXh0ID0ge31cblxuY29uc3QgaXNEYXJrID0gKCkgPT4gcm9vdEVsLmNsYXNzTGlzdC5jb250YWlucygnZGFyaycpXG5cbmNvbnN0IGZyYW1lS2luZCA9IGZyYW1lID0+IEZSQU1FU1tmcmFtZS5nZXRBdHRyaWJ1dGUoJ3RpdGxlJyldXG5cbmNvbnN0IGZyYW1lRG9jdW1lbnQgPSBmcmFtZSA9PiB7XG4gIHRyeSB7XG4gICAgY29uc3QgZG9jID0gZnJhbWUuY29udGVudERvY3VtZW50XG4gICAgcmV0dXJuIGRvYyAmJiBkb2MuaGVhZCAmJiBkb2MuZG9jdW1lbnRFbGVtZW50ID8gZG9jIDogbnVsbFxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIHJldHVybiBudWxsIC8vIG5vdCBzYW1lLW9yaWdpbiBhZnRlciBhbGw6IGxlYXZlIGl0IGFsb25lXG4gIH1cbn1cblxuY29uc3QgZnJhbWVMaXN0ID0gKCkgPT4gQXJyYXkuZnJvbShkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFxuICBPYmplY3Qua2V5cyhGUkFNRVMpLm1hcCh0aXRsZSA9PiBgaWZyYW1lW3RpdGxlPVwiJHt0aXRsZX1cIl1gKS5qb2luKCcsJylcbikpXG5cbmNvbnN0IHN5bmNUaGVtZSA9IGRvYyA9PiBkb2MuZG9jdW1lbnRFbGVtZW50LmNsYXNzTGlzdC50b2dnbGUoJ3NpbXBseS1kYXJrJywgaXNEYXJrKCkpXG5cbi8vIGNvbW1lbnRzLXVpIGRpYWxvZ3MgbGl2ZSBpbiBhIGZ1bGwtc2NyZWVuIGZyYW1lIG92ZXIgdGhlIHBhZ2U6IGl0IG11c3Qgc3RheSB0cmFuc3BhcmVudFxuY29uc3QgUE9QVVBfVElUTEVTID0gWydhZGREZXRhaWxzUG9wdXAnLCAncmVwb3J0UG9wdXAnLCAnY3RhUG9wdXAnLCAnZGVsZXRlUG9wdXAnXVxuY29uc3QgbWFya1BvcHVwID0gKGZyYW1lLCBkb2MpID0+IHtcbiAgaWYgKCFQT1BVUF9USVRMRVMuaW5jbHVkZXMoZnJhbWUuZ2V0QXR0cmlidXRlKCd0aXRsZScpKSkgcmV0dXJuXG4gIGlmIChkb2MuZG9jdW1lbnRFbGVtZW50LmNsYXNzTGlzdC5jb250YWlucygnc2ltcGx5LWNvbW1lbnRzLXBvcHVwJykpIHJldHVyblxuICBkb2MuZG9jdW1lbnRFbGVtZW50LmNsYXNzTGlzdC5hZGQoJ3NpbXBseS1jb21tZW50cy1wb3B1cCcpXG5cbiAgLy8gwqvQodC+0YXRgNCw0L3QuNGC0YzCuyBpbiB0aGUgcHJvZmlsZSBkaWFsb2cgaGFzIG5vIGJ1c3kgc3RhdGUgb2YgaXRzIG93bjogc2hvdyB0aGVcbiAgLy8gZG90cyB1bnRpbCB0aGUgZGlhbG9nIGNsb3NlcyAoaXQgY2xvc2VzIG9uIHN1Y2Nlc3MpLiBXaXRoIGFuIGVtcHR5IG5hbWVcbiAgLy8gR2hvc3QgYW5zd2VycyBhdCBvbmNlIHdpdGggYW4gZXJyb3IsIHNvIG5vIGRvdHMgdGhlbjsgaWYgdGhlIHNhdmUgZmFpbHNcbiAgLy8gdGhlIGRpYWxvZyBzdGF5cyBvcGVuIGFuZCB0aGUgYnV0dG9uIGNvbWVzIGJhY2sgYWZ0ZXIgYSBmZXcgc2Vjb25kcy5cbiAgZG9jLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgIGNvbnN0IGJ1dHRvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0ICYmIGV2ZW50LnRhcmdldC5jbG9zZXN0KCdbZGF0YS10ZXN0aWQ9XCJzYXZlLWJ1dHRvblwiXScpXG4gICAgaWYgKCFidXR0b24pIHJldHVyblxuICAgIGNvbnN0IG5hbWUgPSBkb2MucXVlcnlTZWxlY3RvcignW2RhdGEtdGVzdGlkPVwibmFtZS1pbnB1dFwiXScpXG4gICAgaWYgKG5hbWUgJiYgIW5hbWUudmFsdWUudHJpbSgpKSByZXR1cm5cbiAgICBidXR0b24uY2xhc3NMaXN0LmFkZCgnc2ltcGx5LWJ1c3knKVxuICAgIHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IGJ1dHRvbi5jbGFzc0xpc3QucmVtb3ZlKCdzaW1wbHktYnVzeScpLCA4MDAwKVxuICB9LCB0cnVlKVxufVxuXG4vLyBQb3J0YWwgYW5kIGNvbW1lbnRzLXVpIGFkZCB0aGVpciBvd24gPHN0eWxlPiB0byB0aGUgaGVhZCB3aGlsZSBtb3VudGluZztcbi8vIG91cnMgaGFzIHRvIHN0YXkgYWZ0ZXIgaXQgdG8gd2luIGF0IGVxdWFsIHNwZWNpZmljaXR5LlxuY29uc3Qga2VlcExhc3QgPSAoZG9jLCBzdHlsZSkgPT4ge1xuICBpZiAoZG9jLmhlYWQubGFzdEVsZW1lbnRDaGlsZCAhPT0gc3R5bGUpIGRvYy5oZWFkLmFwcGVuZENoaWxkKHN0eWxlKVxufVxuXG5jb25zdCBzdHlsZURvY3VtZW50ID0gZnJhbWUgPT4ge1xuICBjb25zdCBkb2MgPSBmcmFtZURvY3VtZW50KGZyYW1lKVxuICBjb25zdCBjc3MgPSBjc3NUZXh0W2ZyYW1lS2luZChmcmFtZSldXG4gIGlmICghZG9jKSByZXR1cm5cblxuICBzeW5jVGhlbWUoZG9jKVxuICBtYXJrUG9wdXAoZnJhbWUsIGRvYylcbiAgaWYgKCFjc3MpIHJldHVyblxuXG4gIGxldCBzdHlsZSA9IGRvYy5nZXRFbGVtZW50QnlJZChTVFlMRV9JRClcbiAgaWYgKHN0eWxlKSByZXR1cm4ga2VlcExhc3QoZG9jLCBzdHlsZSlcblxuICBjb25zdCBmb250ID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignbGlua1tocmVmKj1cImZvbnRzLmdvb2dsZWFwaXMuY29tXCJdW2hyZWYqPVwiR29sb3NcIl0nKVxuICBpZiAoZm9udCAmJiAhZG9jLmdldEVsZW1lbnRCeUlkKEZPTlRfSUQpKSB7XG4gICAgY29uc3QgbGluayA9IGRvYy5jcmVhdGVFbGVtZW50KCdsaW5rJylcbiAgICBsaW5rLmlkID0gRk9OVF9JRFxuICAgIGxpbmsucmVsID0gJ3N0eWxlc2hlZXQnXG4gICAgbGluay5ocmVmID0gZm9udC5ocmVmXG4gICAgZG9jLmhlYWQuYXBwZW5kQ2hpbGQobGluaylcbiAgfVxuXG4gIHN0eWxlID0gZG9jLmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJylcbiAgc3R5bGUuaWQgPSBTVFlMRV9JRFxuICBzdHlsZS50ZXh0Q29udGVudCA9IGNzc1xuICBkb2MuaGVhZC5hcHBlbmRDaGlsZChzdHlsZSlcblxuICBuZXcgd2luZG93Lk11dGF0aW9uT2JzZXJ2ZXIoKCkgPT4ga2VlcExhc3QoZG9jLCBzdHlsZSkpLm9ic2VydmUoZG9jLmhlYWQsIHsgY2hpbGRMaXN0OiB0cnVlIH0pXG59XG5cbmNvbnN0IHdhdGNoRnJhbWUgPSBmcmFtZSA9PiB7XG4gIGlmIChmcmFtZS5kYXRhc2V0LnNpbXBseUZyYW1lKSByZXR1cm5cbiAgZnJhbWUuZGF0YXNldC5zaW1wbHlGcmFtZSA9ICd0cnVlJ1xuXG4gIC8vIHNyY2RvYyBhbmQgYWJvdXQ6YmxhbmsgZnJhbWVzIHN3YXAgdGhlaXIgZG9jdW1lbnQgb24gbG9hZFxuICBmcmFtZS5hZGRFdmVudExpc3RlbmVyKCdsb2FkJywgKCkgPT4gc3R5bGVEb2N1bWVudChmcmFtZSkpXG4gIHN0eWxlRG9jdW1lbnQoZnJhbWUpXG59XG5cbmNvbnN0IHNjYW4gPSAoKSA9PiBmcmFtZUxpc3QoKS5mb3JFYWNoKHdhdGNoRnJhbWUpXG5cbmNvbnN0IGxvYWRDc3MgPSAoKSA9PiBBcnJheS5mcm9tKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2xpbmtbZGF0YS1naG9zdC1mcmFtZS1jc3NdJykpLm1hcChsaW5rID0+IHtcbiAgY29uc3Qga2luZCA9IGxpbmsuZGF0YXNldC5naG9zdEZyYW1lQ3NzXG5cbiAgcmV0dXJuIHdpbmRvdy5mZXRjaChsaW5rLmhyZWYsIHsgY3JlZGVudGlhbHM6ICdzYW1lLW9yaWdpbicgfSlcbiAgICAudGhlbihyZXNwb25zZSA9PiB7XG4gICAgICBpZiAoIXJlc3BvbnNlLm9rKSB0aHJvdyBuZXcgRXJyb3IoYCR7bGluay5ocmVmfSByZXNwb25kZWQgJHtyZXNwb25zZS5zdGF0dXN9YClcbiAgICAgIHJldHVybiByZXNwb25zZS50ZXh0KClcbiAgICB9KVxuICAgIC50aGVuKHRleHQgPT4ge1xuICAgICAgY3NzVGV4dFtraW5kXSA9IHRleHRcbiAgICAgIGZyYW1lTGlzdCgpLmZpbHRlcihmcmFtZSA9PiBmcmFtZUtpbmQoZnJhbWUpID09PSBraW5kKS5mb3JFYWNoKHN0eWxlRG9jdW1lbnQpXG4gICAgfSlcbiAgICAuY2F0Y2goKCkgPT4ge30pIC8vIEdob3N0J3MgZGVmYXVsdCBsb29rIHN0YXlzXG59KVxuXG5leHBvcnQgY29uc3QgaW5pdEdob3N0RnJhbWVzID0gKCkgPT4ge1xuICBpZiAoISgnTXV0YXRpb25PYnNlcnZlcicgaW4gd2luZG93KSB8fCAhd2luZG93LmZldGNoKSByZXR1cm5cblxuICBsb2FkQ3NzKClcbiAgc2NhbigpXG5cbiAgbmV3IHdpbmRvdy5NdXRhdGlvbk9ic2VydmVyKHNjYW4pLm9ic2VydmUoZG9jdW1lbnQuYm9keSwgeyBjaGlsZExpc3Q6IHRydWUsIHN1YnRyZWU6IHRydWUgfSlcblxuICAvLyB0aGUgdGhlbWUgdG9nZ2xlIGFuZCB0aGUgc3lzdGVtIHRoZW1lXG4gIG5ldyB3aW5kb3cuTXV0YXRpb25PYnNlcnZlcigoKSA9PiBmcmFtZUxpc3QoKS5mb3JFYWNoKGZyYW1lID0+IHtcbiAgICBjb25zdCBkb2MgPSBmcmFtZURvY3VtZW50KGZyYW1lKVxuICAgIGlmIChkb2MpIHN5bmNUaGVtZShkb2MpXG4gIH0pKS5vYnNlcnZlKHJvb3RFbCwgeyBhdHRyaWJ1dGVzOiB0cnVlLCBhdHRyaWJ1dGVGaWx0ZXI6IFsnY2xhc3MnXSB9KVxufVxuIiwiLyogU2l0ZS13aWRlIGJlaGF2aW91ciBvZiB0aGUgcmVkZXNpZ24uIFBhZ2VzIGFyZSByZW5kZXJlZCBieSBHaG9zdDsgdGhpcyBvbmx5XG4gICBlbmhhbmNlcyB0aGVtOiB0aGUgc3RpY2t5IHBvc3QgYmFyLCB0aGVtZSB0b2dnbGUgYW5kIHRoZW1lZCBpbWFnZXMsIEdob3N0XG4gICBjb21tZW50cyBjb2xvdXJzLCBzaGFyZSwgc2VhcmNoIGFuZCB0aGUgc3Vic2NyaWJlIGRpYWxvZy4gKi9cblxuaW1wb3J0ICcuL25hdmlnYXRpb24nXG5cbmltcG9ydCBkb2NTZWxlY3RvckFsbCBmcm9tICcuL3V0aWwvZG9jdW1lbnQtcXVlcnktc2VsZWN0b3ItYWxsJ1xuaW1wb3J0IHsgaW5pdFNoYXJlTGluayB9IGZyb20gJy4vdXRpbC9zaGFyZS1saW5rJ1xuaW1wb3J0IHsgaW5pdFNlYXJjaCB9IGZyb20gJy4vc2VhcmNoJ1xuaW1wb3J0IHsgaW5pdFN1YnNjcmliZSB9IGZyb20gJy4vc3Vic2NyaWJlJ1xuaW1wb3J0IHsgaW5pdFR1cm5zdGlsZSB9IGZyb20gJy4vdHVybnN0aWxlJ1xuaW1wb3J0IHsgaW5pdEdob3N0RnJhbWVzIH0gZnJvbSAnLi9naG9zdC1mcmFtZXMnXG5cbmNvbnN0IHNpbXBseVNldHVwID0gKCkgPT4ge1xuICBjb25zdCByb290RWwgPSBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnRcbiAgY29uc3QgZG9jdW1lbnRCb2R5ID0gZG9jdW1lbnQuYm9keVxuXG4gIC8qIEdob3N0J3MgUG9ydGFsIGFuZCBjb21tZW50cyBmcmFtZXNcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICAvLyBUaGUgYmxvZydzIGxvb2sgaW5zaWRlIEdob3N0J3Mgb3duIGlmcmFtZXMgKHNyYy9qcy9naG9zdC1mcmFtZXMuanMpLlxuICBpbml0R2hvc3RGcmFtZXMoKVxuXG4gIC8qIFNoYXJlIC8gY29weSBsaW5rXG4gIC8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0gKi9cbiAgLy8gQm91bmQgZmlyc3Q6IGl0IG9ubHkgbmVlZHMgYSBkZWxlZ2F0ZWQgZG9jdW1lbnQgbGlzdGVuZXIsIHNvIGl0IHN0YXlzXG4gIC8vIHdvcmtpbmcgZXZlbiBpZiBhIGxhdGVyIGJsb2NrIGJlbG93IHRocm93cyBvbiBzb21lIHRlbXBsYXRlLlxuICBpbml0U2hhcmVMaW5rKClcblxuICAvKiBQb3N0IGJhclxuICAvKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG4gIC8vIE9uIGEgcG9zdCB0aGUgYmFyIHN0aWNrczogaXQgaGlkZXMgd2hpbGUgcmVhZGluZyBkb3duLCBjb21lcyBiYWNrIG9uIGFueVxuICAvLyBzY3JvbGwgdXAsIGFuZCBvbmNlIHRoZSBwYWdlIGhhcyBtb3ZlZCBpdCBjYXN0cyBhIHNvZnQgc2hhZG93IGluc3RlYWQgb2YgYVxuICAvLyBkaXZpZGVyLiBPbiBsaXN0cyBpdCBzaW1wbHkgc2Nyb2xscyBhd2F5IHdpdGggdGhlIHBhZ2UgKENTUykuXG4gIGNvbnN0IHN0aWNreUJhciA9ICgpID0+IHtcbiAgICBjb25zdCBiYXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1iYXJdJylcbiAgICBpZiAoIWJhciB8fCAhZG9jdW1lbnRCb2R5LmNsYXNzTGlzdC5jb250YWlucygnaXMtcG9zdCcpKSByZXR1cm5cblxuICAgIGxldCBsYXN0WSA9IE1hdGgubWF4KHdpbmRvdy5zY3JvbGxZLCAwKVxuICAgIGxldCBmcmFtZVxuXG4gICAgY29uc3QgdXBkYXRlID0gKCkgPT4ge1xuICAgICAgZnJhbWUgPSB1bmRlZmluZWRcbiAgICAgIGNvbnN0IHkgPSBNYXRoLm1heCh3aW5kb3cuc2Nyb2xsWSwgMClcblxuICAgICAgYmFyLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWxpZnRlZCcsIHkgPiA4KVxuICAgICAgaWYgKE1hdGguYWJzKHkgLSBsYXN0WSkgPCA2KSByZXR1cm5cblxuICAgICAgYmFyLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWhpZGRlbicsIHkgPiBsYXN0WSAmJiB5ID4gMTIwICYmICFiYXIuY29udGFpbnMoZG9jdW1lbnQuYWN0aXZlRWxlbWVudCkpXG4gICAgICBsYXN0WSA9IHlcbiAgICB9XG5cbiAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcignc2Nyb2xsJywgKCkgPT4ge1xuICAgICAgaWYgKCFmcmFtZSkgZnJhbWUgPSB3aW5kb3cucmVxdWVzdEFuaW1hdGlvbkZyYW1lKHVwZGF0ZSlcbiAgICB9LCB7IHBhc3NpdmU6IHRydWUgfSlcblxuICAgIGJhci5hZGRFdmVudExpc3RlbmVyKCdmb2N1c2luJywgKCkgPT4gYmFyLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLWhpZGRlbicpKVxuICAgIHVwZGF0ZSgpXG4gIH1cblxuICBzdGlja3lCYXIoKVxuXG4gIC8qIERhcmsgTW9kZVxuICAvKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG4gIC8vIFRoZSBpY29uIHNob3dzIHRoZSB0aGVtZSB0aGUgYnV0dG9uIHN3aXRjaGVzIHRvLlxuICBjb25zdCB1cGRhdGVUaGVtZUljb25zID0gKCkgPT4ge1xuICAgIGRvY1NlbGVjdG9yQWxsKCcuanMtZGFyay1tb2RlJykuZm9yRWFjaChidXR0b24gPT4ge1xuICAgICAgY29uc3QgbW9vbkljb24gPSBidXR0b24ucXVlcnlTZWxlY3RvcignLmljb24tLW1vb24nKVxuICAgICAgY29uc3Qgc3VubnlJY29uID0gYnV0dG9uLnF1ZXJ5U2VsZWN0b3IoJy5pY29uLS1zdW5ueScpXG5cbiAgICAgIGlmICghbW9vbkljb24gfHwgIXN1bm55SWNvbikgcmV0dXJuXG5cbiAgICAgIGNvbnN0IGlzRGFyayA9IHJvb3RFbC5jbGFzc0xpc3QuY29udGFpbnMoJ2RhcmsnKVxuICAgICAgbW9vbkljb24uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgaXNEYXJrKVxuICAgICAgc3VubnlJY29uLmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsICFpc0RhcmspXG4gICAgfSlcbiAgfVxuXG4gIC8vIFRoZSBmaXJzdCBjb21tZW50cyBzY2hlbWUgaXMgc2V0IGJ5IHRoZSBpbmxpbmUgc2NyaXB0IG5leHQgdG8ge3tjb21tZW50c319LFxuICAvLyB3aGljaCBydW5zIGJlZm9yZSB0aGUgZGVmZXJyZWQgY29tbWVudHMtdWkgYnVuZGxlLiBUaGlzIG9ubHkgZm9sbG93cyBsYXRlclxuICAvLyB0b2dnbGVzOiB0aGUgYnVuZGxlIHdhdGNoZXMgaXRzIHNjcmlwdCB0YWcncyBhdHRyaWJ1dGVzLlxuICBjb25zdCB1cGRhdGVDb21tZW50c1RoZW1lID0gKCkgPT4ge1xuICAgIGNvbnN0IGNvbW1lbnRzVGhlbWUgPSByb290RWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdkYXJrJykgPyAnZGFyaycgOiAnbGlnaHQnXG5cbiAgICBkb2NTZWxlY3RvckFsbCgnc2NyaXB0W2RhdGEtZ2hvc3QtY29tbWVudHNdJykuZm9yRWFjaChzY3JpcHQgPT4ge1xuICAgICAgaWYgKHNjcmlwdC5kYXRhc2V0LmNvbG9yU2NoZW1lICE9PSBjb21tZW50c1RoZW1lKSB7XG4gICAgICAgIHNjcmlwdC5kYXRhc2V0LmNvbG9yU2NoZW1lID0gY29tbWVudHNUaGVtZVxuICAgICAgfVxuICAgIH0pXG4gIH1cblxuICAvLyBjb21tZW50cy11aSByZW5kZXJzIGludG8gYSBzcmNkb2MgaWZyYW1lIHdob3NlIGRvY3VtZW50IGlzIHRyYW5zcGFyZW50LCBzb1xuICAvLyBDaHJvbWUgcGFpbnRzIHRoZSBmcmFtZSBjYW52YXMgb3BhcXVlIHdoaXRlLCB3aGljaCBzaG93cyB1bmRlciBsaWdodCB0ZXh0XG4gIC8vIGluIHRoZSBkYXJrIHRoZW1lLiBDU1MgY2Fubm90IHJlYWNoIGl0OyB3cml0aW5nIHRoZSBwYW5lbCBjb2xvdXIgaW50byB0aGVcbiAgLy8gZnJhbWUncyBkb2N1bWVudCAoc2FtZSBvcmlnaW4pIGNhbi5cbiAgY29uc3QgcGFpbnRDb21tZW50c0ZyYW1lID0gKCkgPT4ge1xuICAgIGNvbnN0IHBhbmVsID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLnBvc3QtY29tbWVudHMnKVxuICAgIGlmICghcGFuZWwpIHJldHVyblxuXG4gICAgY29uc3QgZnJhbWUgPSBwYW5lbC5xdWVyeVNlbGVjdG9yKCdpZnJhbWVbdGl0bGU9XCJjb21tZW50cy1mcmFtZVwiXScpXG4gICAgaWYgKCFmcmFtZSB8fCAhZnJhbWUuY29udGVudERvY3VtZW50KSByZXR1cm5cblxuICAgIGZyYW1lLmNvbnRlbnREb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuYmFja2dyb3VuZENvbG9yID1cbiAgICAgIHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50Qm9keSkuYmFja2dyb3VuZENvbG9yXG4gIH1cblxuICBjb25zdCB3YXRjaENvbW1lbnRzRnJhbWUgPSAoKSA9PiB7XG4gICAgY29uc3QgcGFuZWwgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcucG9zdC1jb21tZW50cycpXG4gICAgaWYgKCFwYW5lbCkgcmV0dXJuXG5cbiAgICAvLyBUaGUgd2lkZ2V0IG1vdW50cyBsYXppbHkgYW5kIGNhbiByZS1jcmVhdGUgaXRzIGZyYW1lIG9uIHJlLXJlbmRlci5cbiAgICBjb25zdCBmcmFtZU9ic2VydmVyID0gbmV3IHdpbmRvdy5NdXRhdGlvbk9ic2VydmVyKCgpID0+IHtcbiAgICAgIGNvbnN0IGZyYW1lID0gcGFuZWwucXVlcnlTZWxlY3RvcignaWZyYW1lW3RpdGxlPVwiY29tbWVudHMtZnJhbWVcIl0nKVxuXG4gICAgICBpZiAoZnJhbWUgJiYgIWZyYW1lLmRhdGFzZXQuc2ltcGx5UGFpbnRlZCkge1xuICAgICAgICBmcmFtZS5kYXRhc2V0LnNpbXBseVBhaW50ZWQgPSAndHJ1ZSdcbiAgICAgICAgZnJhbWUuYWRkRXZlbnRMaXN0ZW5lcignbG9hZCcsIHBhaW50Q29tbWVudHNGcmFtZSlcbiAgICAgIH1cblxuICAgICAgcGFpbnRDb21tZW50c0ZyYW1lKClcbiAgICB9KVxuXG4gICAgZnJhbWVPYnNlcnZlci5vYnNlcnZlKHBhbmVsLCB7IGNoaWxkTGlzdDogdHJ1ZSwgc3VidHJlZTogdHJ1ZSB9KVxuICAgIHBhaW50Q29tbWVudHNGcmFtZSgpXG4gIH1cblxuICBjb25zdCBkYXJrTW9kZSA9ICgpID0+IHtcbiAgICB1cGRhdGVUaGVtZUljb25zKClcbiAgICB1cGRhdGVDb21tZW50c1RoZW1lKClcbiAgICBwYWludENvbW1lbnRzRnJhbWUoKVxuXG4gICAgZG9jU2VsZWN0b3JBbGwoJy5qcy1kYXJrLW1vZGUnKS5mb3JFYWNoKGl0ZW0gPT4gaXRlbS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICAgIHdpbmRvdy5zaW1wbHlTZXRUaGVtZShyb290RWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdkYXJrJykgPyAnbGlnaHQnIDogJ2RhcmsnKVxuICAgIH0pKVxuICB9XG5cbiAgLy8gQSBwaWN0dXJlIGRyYXduIGluIHR3byB2ZXJzaW9ucyBmb2xsb3dzIHRoZSB0aGVtZTogdXBsb2FkIFwibmFtZS1saWdodC5qcGdcIiBhc1xuICAvLyB0aGUgaW1hZ2UgYW5kIFwibmFtZS1kYXJrLmpwZ1wiIG5leHQgdG8gaXQgKGl0IG5lZWRuJ3QgYmUgaW4gYW55IHBvc3Q7IEdob3N0IG1ha2VzXG4gIC8vIHRoZSBzaXplcyBvbiByZXF1ZXN0KSwgYW5kIGluIHRoZSBkYXJrIHRoZW1lIGV2ZXJ5IHNyYyBhbmQgc3Jjc2V0IHN3YXBzIHRoZVxuICAvLyBzdWZmaXguIFdpdGggbm8gZGFyayB2ZXJzaW9uIG9uIHRoZSBzZXJ2ZXIgdGhlIGxpZ2h0IG9uZSBjb21lcyBiYWNrLlxuICBjb25zdCB0aGVtZWRJbWFnZXMgPSByb290ID0+IHtcbiAgICBjb25zdCBkYXJrID0gcm9vdEVsLmNsYXNzTGlzdC5jb250YWlucygnZGFyaycpXG4gICAgY29uc3QgZnJvbSA9IGRhcmsgPyAnLWxpZ2h0LicgOiAnLWRhcmsuJ1xuICAgIGNvbnN0IHRvID0gZGFyayA/ICctZGFyay4nIDogJy1saWdodC4nXG5cbiAgICByb290LnF1ZXJ5U2VsZWN0b3JBbGwoJ2ltZ1tzcmMqPVwiLWxpZ2h0LlwiXSwgaW1nW3NyYyo9XCItZGFyay5cIl0nKS5mb3JFYWNoKGltZyA9PiB7XG4gICAgICBpZiAoaW1nLmRhdGFzZXQudGhlbWVkRmFpbGVkIHx8ICFpbWcuc3JjLmluY2x1ZGVzKGZyb20pKSByZXR1cm5cblxuICAgICAgaWYgKGRhcmsgJiYgIWltZy5kYXRhc2V0LnRoZW1lZFdhdGNoZWQpIHtcbiAgICAgICAgaW1nLmRhdGFzZXQudGhlbWVkV2F0Y2hlZCA9ICd0cnVlJ1xuICAgICAgICBpbWcuYWRkRXZlbnRMaXN0ZW5lcignZXJyb3InLCAoKSA9PiB7XG4gICAgICAgICAgaWYgKCFpbWcuc3JjLmluY2x1ZGVzKCctZGFyay4nKSkgcmV0dXJuXG4gICAgICAgICAgaW1nLmRhdGFzZXQudGhlbWVkRmFpbGVkID0gJ3RydWUnXG4gICAgICAgICAgaW1nLnNyY3NldCA9IGltZy5zcmNzZXQuc3BsaXQoJy1kYXJrLicpLmpvaW4oJy1saWdodC4nKVxuICAgICAgICAgIGltZy5zcmMgPSBpbWcuc3JjLnNwbGl0KCctZGFyay4nKS5qb2luKCctbGlnaHQuJylcbiAgICAgICAgfSlcbiAgICAgIH1cblxuICAgICAgaWYgKGltZy5zcmNzZXQpIGltZy5zcmNzZXQgPSBpbWcuc3Jjc2V0LnNwbGl0KGZyb20pLmpvaW4odG8pXG4gICAgICBpbWcuc3JjID0gaW1nLnNyYy5zcGxpdChmcm9tKS5qb2luKHRvKVxuICAgIH0pXG4gIH1cblxuICBkYXJrTW9kZSgpXG4gIHdhdGNoQ29tbWVudHNGcmFtZSgpXG4gIHRoZW1lZEltYWdlcyhkb2N1bWVudClcblxuICAvLyBSb3dzIHRoYXQgcGFnaW5hdGlvbiBhbmQgc2VhcmNoIGFkZCBsYXRlclxuICBuZXcgd2luZG93Lk11dGF0aW9uT2JzZXJ2ZXIocmVjb3JkcyA9PiByZWNvcmRzLmZvckVhY2gocmVjb3JkID0+IHJlY29yZC5hZGRlZE5vZGVzLmZvckVhY2gobm9kZSA9PiB7XG4gICAgaWYgKG5vZGUubm9kZVR5cGUgPT09IDEpIHRoZW1lZEltYWdlcyhub2RlLnRhZ05hbWUgPT09ICdJTUcnID8gbm9kZS5wYXJlbnROb2RlIHx8IG5vZGUgOiBub2RlKVxuICB9KSkpLm9ic2VydmUoZG9jdW1lbnQuYm9keSwgeyBjaGlsZExpc3Q6IHRydWUsIHN1YnRyZWU6IHRydWUgfSlcblxuICAvLyBUaGVtZSBjaGFuZ2VzLCBmcm9tIHRoZSB0b2dnbGUgb3IgdGhlIHN5c3RlbSBwcmVmZXJlbmNlXG4gIG5ldyB3aW5kb3cuTXV0YXRpb25PYnNlcnZlcigoKSA9PiB7XG4gICAgdXBkYXRlVGhlbWVJY29ucygpXG4gICAgdXBkYXRlQ29tbWVudHNUaGVtZSgpXG4gICAgcGFpbnRDb21tZW50c0ZyYW1lKClcbiAgICB0aGVtZWRJbWFnZXMoZG9jdW1lbnQpXG4gIH0pLm9ic2VydmUocm9vdEVsLCB7IGF0dHJpYnV0ZXM6IHRydWUsIGF0dHJpYnV0ZUZpbHRlcjogWydjbGFzcyddIH0pXG5cbiAgLyogU2VhcmNoIGFuZCBzdWJzY3JpYmVcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICBpbml0U2VhcmNoKClcbiAgaW5pdFN1YnNjcmliZSgpXG4gIGluaXRUdXJuc3RpbGUoKSAvLyBhZnRlciBpbml0U3Vic2NyaWJlOiBpdHMgYWRkcmVzcyBjaGVjayBydW5zIGZpcnN0XG59XG5cbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCBzaW1wbHlTZXR1cClcbiIsImNvbnN0IGxvYWRpbmdCYXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcubG9hZGluZ0JhcicpXG5jb25zdCByb290RWxlbWVudCA9IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudFxuY29uc3QgcHVsbFRvUmVmcmVzaCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXB1bGwtdG8tcmVmcmVzaF0nKVxuXG5jb25zdCByZXNldFNjcm9sbEFmdGVyUmVsb2FkID0gKCkgPT4ge1xuICBjb25zdCBuYXZpZ2F0aW9uRW50cnkgPSB3aW5kb3cucGVyZm9ybWFuY2UuZ2V0RW50cmllc0J5VHlwZVxuICAgID8gd2luZG93LnBlcmZvcm1hbmNlLmdldEVudHJpZXNCeVR5cGUoJ25hdmlnYXRpb24nKVswXVxuICAgIDogbnVsbFxuICBjb25zdCBsZWdhY3lOYXZpZ2F0aW9uID0gd2luZG93LnBlcmZvcm1hbmNlLm5hdmlnYXRpb25cbiAgY29uc3QgaXNSZWxvYWQgPSBuYXZpZ2F0aW9uRW50cnlcbiAgICA/IG5hdmlnYXRpb25FbnRyeS50eXBlID09PSAncmVsb2FkJ1xuICAgIDogbGVnYWN5TmF2aWdhdGlvbiAmJiBsZWdhY3lOYXZpZ2F0aW9uLnR5cGUgPT09IDFcblxuICBpZiAoIWlzUmVsb2FkKSByZXR1cm5cblxuICBpZiAoJ3Njcm9sbFJlc3RvcmF0aW9uJyBpbiB3aW5kb3cuaGlzdG9yeSkge1xuICAgIHdpbmRvdy5oaXN0b3J5LnNjcm9sbFJlc3RvcmF0aW9uID0gJ21hbnVhbCdcbiAgfVxuXG4gIGNvbnN0IHNjcm9sbFRvVG9wID0gKCkgPT4gd2luZG93LnNjcm9sbFRvKDAsIDApXG4gIHNjcm9sbFRvVG9wKClcbiAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3BhZ2VzaG93Jywgc2Nyb2xsVG9Ub3AsIHsgb25jZTogdHJ1ZSB9KVxufVxuXG5yZXNldFNjcm9sbEFmdGVyUmVsb2FkKClcblxuY29uc3Qgc2V0TG9hZGluZyA9IGlzTG9hZGluZyA9PiB7XG4gIHJvb3RFbGVtZW50LmNsYXNzTGlzdC50b2dnbGUoJ2lzLWxvYWRpbmcnLCBpc0xvYWRpbmcpXG5cbiAgaWYgKCFsb2FkaW5nQmFyKSByZXR1cm5cbiAgbG9hZGluZ0Jhci5zZXRBdHRyaWJ1dGUoJ2FyaWEtaGlkZGVuJywgU3RyaW5nKCFpc0xvYWRpbmcpKVxufVxuXG53aW5kb3cuc2ltcGx5U3RhcnROYXZpZ2F0aW9uID0gKCkgPT4gc2V0TG9hZGluZyh0cnVlKVxuXG4vLyBUaGUgYmFjayBhcnJvdyBpbiBhIHBvc3QgbGlua3MgaG9tZS4gV2hlbiB0aGUgcmVhZGVyIGNhbWUgZnJvbSBhIGxpc3Qgb25cbi8vIHRoaXMgc2l0ZSAoaG9tZSwgYSB0b3BpYywgbm90ZXMsIGEgdGFnKSwgZ28gYmFjayBpbiBoaXN0b3J5IGluc3RlYWQ6IHRoZVxuLy8gYnJvd3NlciB0aGVuIHJldHVybnMgdG8gdGhlIHNhbWUgc3BvdCBpbiB0aGF0IGxpc3QuXG5jb25zdCBpc0xpc3RQYXRoID0gcGF0aCA9PiBwYXRoID09PSAnLycgfHwgL15cXC8obGlmZXx0cmlwc3x0ZWNofG5vdGVzfHRhZ3xwYWdlKVxcLy8udGVzdChwYXRoKVxuY29uc3QgYmFja0Fycm93ID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLmJhciAubWUnKVxuaWYgKGJhY2tBcnJvdyAmJiAhZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLWxpc3QnKSkge1xuICBiYWNrQXJyb3cuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBldmVudCA9PiB7XG4gICAgaWYgKGV2ZW50LmJ1dHRvbiAhPT0gMCB8fCBldmVudC5tZXRhS2V5IHx8IGV2ZW50LmN0cmxLZXkgfHwgZXZlbnQuc2hpZnRLZXkgfHwgZXZlbnQuYWx0S2V5KSByZXR1cm5cbiAgICBsZXQgZnJvbVxuICAgIHRyeSB7IGZyb20gPSBuZXcgVVJMKGRvY3VtZW50LnJlZmVycmVyKSB9IGNhdGNoIChlKSB7IHJldHVybiB9XG4gICAgaWYgKGZyb20ub3JpZ2luICE9PSB3aW5kb3cubG9jYXRpb24ub3JpZ2luIHx8ICFpc0xpc3RQYXRoKGZyb20ucGF0aG5hbWUpIHx8IHdpbmRvdy5oaXN0b3J5Lmxlbmd0aCA8IDIpIHJldHVyblxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICB3aW5kb3cuaGlzdG9yeS5iYWNrKClcbiAgfSlcbn1cblxuY29uc3Qgc2hvdWxkU2hvd0xvYWRpbmcgPSAoZXZlbnQsIGxpbmspID0+IHtcbiAgaWYgKGV2ZW50LmRlZmF1bHRQcmV2ZW50ZWQgfHwgZXZlbnQuYnV0dG9uICE9PSAwKSByZXR1cm4gZmFsc2VcbiAgaWYgKGV2ZW50Lm1ldGFLZXkgfHwgZXZlbnQuY3RybEtleSB8fCBldmVudC5zaGlmdEtleSB8fCBldmVudC5hbHRLZXkpIHJldHVybiBmYWxzZVxuICBpZiAobGluay50YXJnZXQgJiYgbGluay50YXJnZXQgIT09ICdfc2VsZicpIHJldHVybiBmYWxzZVxuICBpZiAobGluay5oYXNBdHRyaWJ1dGUoJ2Rvd25sb2FkJykpIHJldHVybiBmYWxzZVxuXG4gIGNvbnN0IHVybCA9IG5ldyBVUkwobGluay5ocmVmLCB3aW5kb3cubG9jYXRpb24uaHJlZilcbiAgaWYgKCFbJ2h0dHA6JywgJ2h0dHBzOiddLmluY2x1ZGVzKHVybC5wcm90b2NvbCkpIHJldHVybiBmYWxzZVxuXG4gIGNvbnN0IGN1cnJlbnRVcmwgPSBuZXcgVVJMKHdpbmRvdy5sb2NhdGlvbi5ocmVmKVxuICBjb25zdCBzYW1lRG9jdW1lbnQgPSB1cmwub3JpZ2luID09PSBjdXJyZW50VXJsLm9yaWdpbiAmJlxuICAgIHVybC5wYXRobmFtZSA9PT0gY3VycmVudFVybC5wYXRobmFtZSAmJlxuICAgIHVybC5zZWFyY2ggPT09IGN1cnJlbnRVcmwuc2VhcmNoXG5cbiAgcmV0dXJuICFzYW1lRG9jdW1lbnRcbn1cblxuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBldmVudCA9PiB7XG4gIGNvbnN0IGxpbmsgPSBldmVudC50YXJnZXQgaW5zdGFuY2VvZiB3aW5kb3cuRWxlbWVudFxuICAgID8gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ2FbaHJlZl0nKVxuICAgIDogbnVsbFxuICBpZiAobGluayAmJiBzaG91bGRTaG93TG9hZGluZyhldmVudCwgbGluaykpIHNldExvYWRpbmcodHJ1ZSlcbn0pXG5cbi8vIE1lbWJlciBmb3JtcyBhcmUgc2VudCBpbiBwbGFjZSBieSBQb3J0YWwncyBzY3JpcHQ7IHRoZSBwYWdlIHN0YXlzLlxuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignc3VibWl0JywgZXZlbnQgPT4ge1xuICBpZiAoZXZlbnQuZGVmYXVsdFByZXZlbnRlZCB8fCBldmVudC50YXJnZXQuY2xvc2VzdCgnW2RhdGEtbWVtYmVycy1mb3JtXScpKSByZXR1cm5cbiAgc2V0TG9hZGluZyh0cnVlKVxufSlcbndpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdwYWdlc2hvdycsICgpID0+IHNldExvYWRpbmcoZmFsc2UpKVxuXG5jb25zdCBzZXR1cFB1bGxUb1JlZnJlc2ggPSAoKSA9PiB7XG4gIGNvbnN0IGlzU3RhbmRhbG9uZSA9IHdpbmRvdy5tYXRjaE1lZGlhKCcoZGlzcGxheS1tb2RlOiBzdGFuZGFsb25lKScpLm1hdGNoZXMgfHxcbiAgICB3aW5kb3cubmF2aWdhdG9yLnN0YW5kYWxvbmUgPT09IHRydWVcbiAgY29uc3QgaXNUb3VjaERldmljZSA9IHdpbmRvdy5tYXRjaE1lZGlhKCcocG9pbnRlcjogY29hcnNlKScpLm1hdGNoZXNcblxuICBpZiAoIXB1bGxUb1JlZnJlc2ggfHwgIWlzU3RhbmRhbG9uZSB8fCAhaXNUb3VjaERldmljZSkgcmV0dXJuXG5cbiAgY29uc3Qgc3RhdHVzID0gcHVsbFRvUmVmcmVzaC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1wdWxsLXRvLXJlZnJlc2gtc3RhdHVzXScpXG4gIGNvbnN0IHB1bGxUaHJlc2hvbGQgPSA1OFxuICBjb25zdCBtYXhEaXN0YW5jZSA9IDg4XG4gIGxldCBzdGFydFhcbiAgbGV0IHN0YXJ0WVxuICBsZXQgcHVsbERpc3RhbmNlID0gMFxuICBsZXQgZ2VzdHVyZURpcmVjdGlvblxuICBsZXQgaXNQdWxsaW5nID0gZmFsc2VcbiAgbGV0IGlzUmVmcmVzaGluZyA9IGZhbHNlXG4gIGxldCByZXNldFRpbWVyXG5cbiAgY29uc3QgaXNNb2JpbGVNZW51T3BlbiA9ICgpID0+IHJvb3RFbGVtZW50LmNsYXNzTGlzdC5jb250YWlucygnaGFzLW1vZGFsJykgfHxcbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLXNlYXJjaC1vcGVuJylcblxuICBjb25zdCBzZXRTdGF0dXMgPSBtZXNzYWdlID0+IHtcbiAgICBpZiAoc3RhdHVzLnRleHRDb250ZW50ICE9PSBtZXNzYWdlKSBzdGF0dXMudGV4dENvbnRlbnQgPSBtZXNzYWdlXG4gIH1cblxuICBjb25zdCByZXNldCA9ICgpID0+IHtcbiAgICBpZiAoaXNSZWZyZXNoaW5nKSByZXR1cm5cblxuICAgIGlmIChyZXNldFRpbWVyKSB3aW5kb3cuY2xlYXJUaW1lb3V0KHJlc2V0VGltZXIpXG4gICAgaWYgKGlzUHVsbGluZykgcm9vdEVsZW1lbnQuY2xhc3NMaXN0LmFkZCgnaXMtcHVsbC1yZXNldHRpbmcnKVxuXG4gICAgc3RhcnRYID0gdW5kZWZpbmVkXG4gICAgc3RhcnRZID0gdW5kZWZpbmVkXG4gICAgcHVsbERpc3RhbmNlID0gMFxuICAgIGdlc3R1cmVEaXJlY3Rpb24gPSB1bmRlZmluZWRcbiAgICBpc1B1bGxpbmcgPSBmYWxzZVxuICAgIHJvb3RFbGVtZW50LmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXB1bGwtYWN0aXZlJylcbiAgICByb290RWxlbWVudC5zdHlsZS5yZW1vdmVQcm9wZXJ0eSgnLS1wdWxsLWRpc3RhbmNlJylcbiAgICBwdWxsVG9SZWZyZXNoLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXB1bGxpbmcnLCAnaXMtYXJtZWQnKVxuICAgIHB1bGxUb1JlZnJlc2guc2V0QXR0cmlidXRlKCdhcmlhLWhpZGRlbicsICd0cnVlJylcblxuICAgIHJlc2V0VGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICByb290RWxlbWVudC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1wdWxsLXJlc2V0dGluZycpXG4gICAgfSwgMjIwKVxuICB9XG5cbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigndG91Y2hzdGFydCcsIGV2ZW50ID0+IHtcbiAgICBpZiAoXG4gICAgICBpc1JlZnJlc2hpbmcgfHxcbiAgICAgIGlzTW9iaWxlTWVudU9wZW4oKSB8fFxuICAgICAgZXZlbnQudG91Y2hlcy5sZW5ndGggIT09IDEgfHxcbiAgICAgIHdpbmRvdy5zY3JvbGxZID4gMFxuICAgICkgcmV0dXJuXG5cbiAgICBpZiAocmVzZXRUaW1lcikgd2luZG93LmNsZWFyVGltZW91dChyZXNldFRpbWVyKVxuICAgIHN0YXJ0WCA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WFxuICAgIHN0YXJ0WSA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WVxuICAgIGdlc3R1cmVEaXJlY3Rpb24gPSB1bmRlZmluZWRcbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1wdWxsLXJlc2V0dGluZycpXG4gIH0sIHsgcGFzc2l2ZTogdHJ1ZSB9KVxuXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RvdWNobW92ZScsIGV2ZW50ID0+IHtcbiAgICBpZiAoaXNNb2JpbGVNZW51T3BlbigpKSB7XG4gICAgICByZXNldCgpXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBpZiAoc3RhcnRZID09PSB1bmRlZmluZWQgfHwgZXZlbnQudG91Y2hlcy5sZW5ndGggIT09IDEgfHwgaXNSZWZyZXNoaW5nKSByZXR1cm5cblxuICAgIGNvbnN0IGRpc3RhbmNlWCA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WCAtIHN0YXJ0WFxuICAgIGNvbnN0IGRpc3RhbmNlWSA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WSAtIHN0YXJ0WVxuXG4gICAgaWYgKCFnZXN0dXJlRGlyZWN0aW9uICYmIE1hdGgubWF4KE1hdGguYWJzKGRpc3RhbmNlWCksIE1hdGguYWJzKGRpc3RhbmNlWSkpID49IDgpIHtcbiAgICAgIGdlc3R1cmVEaXJlY3Rpb24gPSBNYXRoLmFicyhkaXN0YW5jZVgpID4gTWF0aC5hYnMoZGlzdGFuY2VZKSA/ICdob3Jpem9udGFsJyA6ICd2ZXJ0aWNhbCdcbiAgICB9XG5cbiAgICBpZiAoZ2VzdHVyZURpcmVjdGlvbiA9PT0gJ2hvcml6b250YWwnIHx8IGRpc3RhbmNlWSA8PSAwIHx8IHdpbmRvdy5zY3JvbGxZID4gMCkge1xuICAgICAgcmVzZXQoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGdlc3R1cmVEaXJlY3Rpb24gIT09ICd2ZXJ0aWNhbCcpIHJldHVyblxuICAgIGlmIChldmVudC5jYW5jZWxhYmxlKSBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG5cbiAgICBpc1B1bGxpbmcgPSB0cnVlXG4gICAgcHVsbERpc3RhbmNlID0gTWF0aC5taW4obWF4RGlzdGFuY2UsIGRpc3RhbmNlWSAqIDAuNjIpXG4gICAgY29uc3QgaXNBcm1lZCA9IHB1bGxEaXN0YW5jZSA+PSBwdWxsVGhyZXNob2xkXG5cbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QuYWRkKCdpcy1wdWxsLWFjdGl2ZScpXG4gICAgcm9vdEVsZW1lbnQuc3R5bGUuc2V0UHJvcGVydHkoJy0tcHVsbC1kaXN0YW5jZScsIGAke3B1bGxEaXN0YW5jZX1weGApXG4gICAgcHVsbFRvUmVmcmVzaC5jbGFzc0xpc3QuYWRkKCdpcy1wdWxsaW5nJylcbiAgICBwdWxsVG9SZWZyZXNoLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWFybWVkJywgaXNBcm1lZClcbiAgICBwdWxsVG9SZWZyZXNoLnNldEF0dHJpYnV0ZSgnYXJpYS1oaWRkZW4nLCAnZmFsc2UnKVxuICAgIHNldFN0YXR1cyhpc0FybWVkXG4gICAgICA/IHB1bGxUb1JlZnJlc2guZGF0YXNldC5tZXNzYWdlUmVsZWFzZVxuICAgICAgOiBwdWxsVG9SZWZyZXNoLmRhdGFzZXQubWVzc2FnZVB1bGwpXG4gIH0sIHsgcGFzc2l2ZTogZmFsc2UgfSlcblxuICBjb25zdCBmaW5pc2ggPSAoKSA9PiB7XG4gICAgaWYgKGlzTW9iaWxlTWVudU9wZW4oKSkge1xuICAgICAgcmVzZXQoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKCFpc1B1bGxpbmcgfHwgcHVsbERpc3RhbmNlIDwgcHVsbFRocmVzaG9sZCkge1xuICAgICAgcmVzZXQoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaXNSZWZyZXNoaW5nID0gdHJ1ZVxuICAgIHJvb3RFbGVtZW50LmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXB1bGwtYWN0aXZlJywgJ2lzLXB1bGwtcmVzZXR0aW5nJylcbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QuYWRkKCdpcy1wdWxsLXJlZnJlc2hpbmcnKVxuICAgIHJvb3RFbGVtZW50LnN0eWxlLnNldFByb3BlcnR5KCctLXB1bGwtZGlzdGFuY2UnLCBgJHtwdWxsVGhyZXNob2xkfXB4YClcbiAgICBwdWxsVG9SZWZyZXNoLmNsYXNzTGlzdC5hZGQoJ2lzLXJlZnJlc2hpbmcnKVxuICAgIHB1bGxUb1JlZnJlc2guY2xhc3NMaXN0LnJlbW92ZSgnaXMtYXJtZWQnKVxuICAgIHNldFN0YXR1cyhwdWxsVG9SZWZyZXNoLmRhdGFzZXQubWVzc2FnZVJlZnJlc2hpbmcpXG4gICAgd2luZG93LnNldFRpbWVvdXQoKCkgPT4gd2luZG93LmxvY2F0aW9uLnJlbG9hZCgpLCAxODApXG4gIH1cblxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCd0b3VjaGVuZCcsIGZpbmlzaCwgeyBwYXNzaXZlOiB0cnVlIH0pXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RvdWNoY2FuY2VsJywgcmVzZXQsIHsgcGFzc2l2ZTogdHJ1ZSB9KVxufVxuXG5zZXR1cFB1bGxUb1JlZnJlc2goKVxuIiwiLyogZ2xvYmFsIHByaXNtSnMgKi9cblxuaW1wb3J0ICcuL21haW4nXG5cbmltcG9ydCBtZWRpdW1ab29tIGZyb20gJ21lZGl1bS16b29tJ1xuXG5pbXBvcnQgbG9hZFNjcmlwdCBmcm9tICcuL3V0aWwvbG9hZC1zY3JpcHQnXG5pbXBvcnQgZG9jU2VsZWN0b3JBbGwgZnJvbSAnLi91dGlsL2RvY3VtZW50LXF1ZXJ5LXNlbGVjdG9yLWFsbCdcbmltcG9ydCB7IGluaXRHYWxsZXJ5Q2FyZHMgfSBmcm9tICcuL3V0aWwvZ2FsbGVyeSdcblxuY29uc3Qgc2ltcGx5UG9zdCA9ICgpID0+IHtcbiAgLyogwqvQntCx0YHRg9C00LjRgtGMwrtcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICAvLyBUaGUgVGVsZWdyYW0gYm90IHdyaXRlcyB0aGUgcG9zdCdzIGRpc2N1c3Npb24gbGluayBpbnRvIGl0cyBjb2RlIGluamVjdGlvblxuICAvLyBhcyBbZGF0YS10ZWxlZ3JhbS1kaXNjdXNzaW9uLXVybF0uIFdoZW4gaXQgaXMgdGhlcmUsIMKr0J7QsdGB0YPQtNC40YLRjMK7IG9wZW5zIHRoYXRcbiAgLy8gZGlzY3Vzc2lvbjsgb3RoZXJ3aXNlIGl0IGtlZXBzIHRoZSBjaGFubmVsIGxpbmsgZnJvbSB0aGUgdGhlbWUgc2V0dGluZ3MuXG4gIGNvbnN0IHRlbGVncmFtRGlzY3Vzc2lvbiA9ICgpID0+IHtcbiAgICBjb25zdCBtZXRhZGF0YSA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXRlbGVncmFtLWRpc2N1c3Npb24tdXJsXScpXG4gICAgY29uc3QgY29udGFpbmVyID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignW2RhdGEtdGVsZWdyYW0tZGlzY3Vzc2lvbl0nKVxuICAgIGNvbnN0IGxpbmsgPSBjb250YWluZXIgJiYgY29udGFpbmVyLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXRlbGVncmFtLWRpc2N1c3Npb24tbGlua10nKVxuXG4gICAgaWYgKCFtZXRhZGF0YSB8fCAhY29udGFpbmVyIHx8ICFsaW5rKSByZXR1cm5cblxuICAgIHRyeSB7XG4gICAgICBjb25zdCB1cmwgPSBuZXcgVVJMKG1ldGFkYXRhLmdldEF0dHJpYnV0ZSgnZGF0YS10ZWxlZ3JhbS1kaXNjdXNzaW9uLXVybCcpKVxuICAgICAgaWYgKHVybC5wcm90b2NvbCAhPT0gJ2h0dHBzOicgfHwgdXJsLmhvc3RuYW1lICE9PSAndC5tZScpIHJldHVyblxuXG4gICAgICBsaW5rLmhyZWYgPSB1cmwudG9TdHJpbmcoKVxuICAgICAgY29udGFpbmVyLmhpZGRlbiA9IGZhbHNlXG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBJbnZhbGlkIG1ldGFkYXRhIGxlYXZlcyB0aGUgY2hhbm5lbCBsaW5rIGluIHBsYWNlLlxuICAgIH1cbiAgfVxuXG4gIHRlbGVncmFtRGlzY3Vzc2lvbigpXG5cbiAgLyogQWxsIFZpZGVvIFJlc3BvbnNpdmVcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICBjb25zdCB2aWRlb1Jlc3BvbnNpdmUgPSAoKSA9PiB7XG4gICAgY29uc3Qgc2VsZWN0b3JzID0gW1xuICAgICAgJ2lmcmFtZVtzcmMqPVwicGxheWVyLnZpbWVvLmNvbVwiXScsXG4gICAgICAnaWZyYW1lW3NyYyo9XCJkYWlseW1vdGlvbi5jb21cIl0nLFxuICAgICAgJ2lmcmFtZVtzcmMqPVwieW91dHViZS5jb21cIl0nLFxuICAgICAgJ2lmcmFtZVtzcmMqPVwieW91dHViZS1ub2Nvb2tpZS5jb21cIl0nLFxuICAgICAgJ2lmcmFtZVtzcmMqPVwicGxheWVyLnR3aXRjaC50dlwiXScsXG4gICAgICAnaWZyYW1lW3NyYyo9XCJraWNrc3RhcnRlci5jb21cIl1bc3JjKj1cInZpZGVvLmh0bWxcIl0nXG4gICAgXVxuXG4gICAgZG9jU2VsZWN0b3JBbGwoc2VsZWN0b3JzLmpvaW4oJywnKSkuZm9yRWFjaChlbCA9PiB7XG4gICAgICBlbC5jbGFzc0xpc3QuYWRkKCdhc3BlY3QtdmlkZW8nLCAndy1mdWxsJylcbiAgICAgIGVsLnJlbW92ZUF0dHJpYnV0ZSgnaGVpZ2h0JylcbiAgICAgIGVsLnJlbW92ZUF0dHJpYnV0ZSgnd2lkdGgnKVxuICAgIH0pXG4gIH1cblxuICB2aWRlb1Jlc3BvbnNpdmUoKVxuXG4gIC8qIEdhbGxlcnkgQ2FyZFxuICAvKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG4gIC8vIEJlZm9yZSB6b29tLCBzbyBwaWN0dXJlcyBtb3ZlZCBpbnRvIGEgY2Fyb3VzZWwgYXJlIHpvb21hYmxlIHRvby5cbiAgaW5pdEdhbGxlcnlDYXJkcyhkb2N1bWVudClcblxuICAvKiBtZWRpdW0tem9vbVxuICAvKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG4gIC8vIFRoZSBvdmVybGF5IGNvbG91ciBmb2xsb3dzIHRoZSB0aGVtZSB0aHJvdWdoIC0tem9vbS1iZyAoY29udGVudC5jc3MpLlxuICBjb25zdCBtZWRpdW1ab29tSW1nID0gKCkgPT4ge1xuICAgIGRvY1NlbGVjdG9yQWxsKCcucG9zdC1ib2R5IGltZycpLmZvckVhY2goZWwgPT4gIWVsLmNsb3Nlc3QoJ2EnKSAmJiBlbC5jbGFzc0xpc3QuYWRkKCdzaW1wbHktem9vbScpKVxuXG4gICAgbWVkaXVtWm9vbSgnLnNpbXBseS16b29tJywgeyBtYXJnaW46IDIwIH0pXG4gIH1cblxuICBtZWRpdW1ab29tSW1nKClcblxuICAvKiBQbGFpbiB2aWRlb3MgcGxheSB3aXRoIHRoZSBicm93c2VyJ3Mgb3duIGNvbnRyb2xzXG4gIC8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0gKi9cbiAgZG9jU2VsZWN0b3JBbGwoJy5wb3N0LWJvZHkgLmtnLXZpZGVvLWNhcmQgdmlkZW8nKS5mb3JFYWNoKHZpZGVvID0+IHtcbiAgICB2aWRlby5jb250cm9scyA9IHRydWVcbiAgICB2aWRlby5yZW1vdmVBdHRyaWJ1dGUoJ2hpZGRlbicpXG4gIH0pXG5cbiAgLyogaGlnaGxpZ2h0IHByaXNtanNcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICBpZiAoZG9jU2VsZWN0b3JBbGwoJ2NvZGVbY2xhc3MqPWxhbmd1YWdlLV0nKS5sZW5ndGggJiYgdHlwZW9mIHByaXNtSnMgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgbG9hZFNjcmlwdChwcmlzbUpzKVxuICB9XG59XG5cbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCBzaW1wbHlQb3N0KVxuIiwiLyogU2VhcmNoXG4vKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICBSZXBsYWNlcyBHaG9zdCdzIHNvZG8tc2VhcmNoLiBUaGUgaW5kZXggaXMgZmV0Y2hlZCBsYXppbHkgb24gZmlyc3Qgb3BlbixcbiAgIHNvIG5vdGhpbmcgaXMgZG93bmxvYWRlZCBmb3IgcmVhZGVycyB3aG8gbmV2ZXIgc2VhcmNoLiBSZXN1bHRzIGFyZSBkcmF3blxuICAgYXMgdGhlIGxpc3Qgcm93cyBvZiB0aGUgaG9tZSBwYWdlIChwYXJ0aWFscy9zaXRlL3Jvdy5oYnMpLlxuLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuXG5pbXBvcnQgeyB0cmFja0tleWJvYXJkSW5zZXQgfSBmcm9tICcuL3V0aWwva2V5Ym9hcmQtaW5zZXQnXG5cbmNvbnN0IElOREVYX0xJTUlUID0gJ2FsbCdcbmNvbnN0IE1BWF9SRVNVTFRTID0gMjBcbmNvbnN0IE1BWF9SRUNFTlQgPSA4XG5jb25zdCBERVNLVE9QID0gJyhtaW4td2lkdGg6IDY0MXB4KSdcbmNvbnN0IE1PTlRIUyA9IFsn0Y/QvdCyJywgJ9GE0LXQsicsICfQvNCw0YAnLCAn0LDQv9GAJywgJ9C80LDRjycsICfQuNGO0L0nLCAn0LjRjtC7JywgJ9Cw0LLQsycsICfRgdC10L0nLCAn0L7QutGCJywgJ9C90L7RjycsICfQtNC10LonXVxuXG5jb25zdCBub3JtYWxpemUgPSB2YWx1ZSA9PiAodmFsdWUgfHwgJycpXG4gIC50b0xvd2VyQ2FzZSgpXG4gIC5yZXBsYWNlKC/RkS9nLCAn0LUnKSAvLyDRkSDihpIg0LUsIHNvIGJvdGggc3BlbGxpbmdzIG1hdGNoXG4gIC5yZXBsYWNlKC9cXHMrL2csICcgJylcbiAgLnRyaW0oKVxuXG5jb25zdCBlc2NhcGVIdG1sID0gdmFsdWUgPT4gdmFsdWUucmVwbGFjZSgvWyY8PlwiJ10vZywgY2hhcmFjdGVyID0+ICh7XG4gICcmJzogJyZhbXA7JyxcbiAgJzwnOiAnJmx0OycsXG4gICc+JzogJyZndDsnLFxuICAnXCInOiAnJnF1b3Q7JyxcbiAgXCInXCI6ICcmIzM5Oydcbn1bY2hhcmFjdGVyXSkpXG5cbi8vIENydWRlIFJ1c3NpYW4gc3RlbW1pbmc6IFwi0LLQuNC30LBcIiwgXCLQstC40LfRg1wiIGFuZCBcItCy0LjQt9Cw0YVcIiBhbGwgcmVkdWNlIHRvIFwi0LLQuNC3XCIgc28gdGhleVxuLy8gbWF0Y2ggZWFjaCBvdGhlciwgd2l0aCBzdWJzdHJpbmcgbWF0Y2hpbmcgY292ZXJpbmcgdGhlIHJlc3QuIFRoaXMgaXMgbm93aGVyZVxuLy8gbmVhciBhIHJlYWwgbW9ycGhvbG9naWNhbCBhbmFseXNlciDigJQgaXQganVzdCByZW1vdmVzIHRoZSBlbmRpbmdzIHRoYXQgc2hvdyB1cFxuLy8gaW4gb3JkaW5hcnkgc2VhcmNoIHF1ZXJpZXMuIFRva2VucyBhcmUgbmV2ZXIgY3V0IGJlbG93IE1JTl9TVEVNIGNoYXJhY3RlcnMsXG4vLyB3aGljaCBrZWVwcyBzaG9ydCB3b3JkcyBmcm9tIGNvbGxhcHNpbmcgaW50byBub2lzZS5cbmNvbnN0IE1JTl9TVEVNID0gM1xuXG4vLyBMb25nZXN0IGZpcnN0LCBzbyBcItCw0LzQuFwiIHdpbnMgb3ZlciBcItC80LhcIiBhbmQgXCLQvtCz0L5cIiBvdmVyIFwi0LPQvlwiLlxuY29uc3QgU1VGRklYRVMgPSBbXG4gICfQsNC80LgnLCAn0Y/QvNC4JywgJ9C+0LPQvicsICfQtdCz0L4nLCAn0L7QvNGDJywgJ9C10LzRgycsICfRi9C80LgnLCAn0LjQvNC4JyxcbiAgJ9Cw0YUnLCAn0Y/RhScsICfQvtCyJywgJ9C10LInLCAn0L7QvCcsICfQtdC8JywgJ9Cw0LwnLCAn0Y/QvCcsICfRi9C8JywgJ9C40LwnLFxuICAn0YvQuScsICfQuNC5JywgJ9GL0LUnLCAn0LjQtScsICfRi9GFJywgJ9C40YUnLCAn0L7QuScsICfQtdC5J1xuXVxuXG5jb25zdCBzdGVtID0gdG9rZW4gPT4ge1xuICBsZXQgcmVzdWx0ID0gdG9rZW5cblxuICBjb25zdCBzdWZmaXggPSBTVUZGSVhFUy5maW5kKGNhbmRpZGF0ZSA9PlxuICAgIHJlc3VsdC5lbmRzV2l0aChjYW5kaWRhdGUpICYmIHJlc3VsdC5sZW5ndGggLSBjYW5kaWRhdGUubGVuZ3RoID49IE1JTl9TVEVNXG4gIClcblxuICBpZiAoc3VmZml4KSByZXN1bHQgPSByZXN1bHQuc2xpY2UoMCwgLXN1ZmZpeC5sZW5ndGgpXG5cbiAgd2hpbGUgKHJlc3VsdC5sZW5ndGggPiBNSU5fU1RFTSAmJiAvW9Cw0Y/QvtC10YvQuNGD0Y7RjNC5XSQvLnRlc3QocmVzdWx0KSkge1xuICAgIHJlc3VsdCA9IHJlc3VsdC5zbGljZSgwLCAtMSlcbiAgfVxuXG4gIHJldHVybiByZXN1bHRcbn1cblxuLy8gVGhlIDMwMHB4IHNpemUgb2YgYSBHaG9zdCBpbWFnZSwgYXMgdGhlIGxpc3Qgcm93cyB1c2UgaXQuXG5jb25zdCB0aHVtYlVybCA9IHVybCA9PiAvXFwvY29udGVudFxcL2ltYWdlc1xcLyg/IXNpemVcXC8pLy50ZXN0KHVybClcbiAgPyB1cmwucmVwbGFjZSgnL2NvbnRlbnQvaW1hZ2VzLycsICcvY29udGVudC9pbWFnZXMvc2l6ZS93MzAwLycpXG4gIDogdXJsXG5cbmNvbnN0IE5PVEVfSUNPTiA9ICc8c3ZnIHZpZXdCb3g9XCIwIDAgMjQgMjRcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjJcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIiBhcmlhLWhpZGRlbj1cInRydWVcIj48cGF0aCBkPVwiTTQgNmgxNk00IDEyaDE2TTQgMThoMTBcIi8+PC9zdmc+J1xuXG4vLyBUaGUgc2FtZSBtYXJrdXAgYXMgcGFydGlhbHMvc2l0ZS9yb3cuaGJzLiAtbGlnaHQvLWRhcmsgY292ZXJzIGFyZSBzd2FwcGVkIHRvXG4vLyB0aGUgY3VycmVudCB0aGVtZSBieSB0aGVtZWRJbWFnZXMoKSBpbiBtYWluLmpzIGFzIHRoZSByb3dzIGFyZSBhZGRlZC5cbmNvbnN0IHJvd0h0bWwgPSBwb3N0ID0+IHtcbiAgY29uc3QgYXJ0ID0gLy0obGlnaHR8ZGFyaylcXC4vLnRlc3QocG9zdC5pbWFnZSkgPyAnIGFydCcgOiAnJ1xuICBjb25zdCB0aHVtYiA9IHBvc3QuaW1hZ2VcbiAgICA/IGA8aW1nIGNsYXNzPVwidGh1bWIke2FydH1cIiBzcmM9XCIke2VzY2FwZUh0bWwodGh1bWJVcmwocG9zdC5pbWFnZSkpfVwiIHdpZHRoPVwiODRcIiBoZWlnaHQ9XCI1NlwiIGFsdD1cIlwiIGxvYWRpbmc9XCJsYXp5XCIgZGVjb2Rpbmc9XCJhc3luY1wiPmBcbiAgICA6IGA8c3BhbiBjbGFzcz1cInRodW1iIGlzLWVtcHR5XCI+JHtOT1RFX0lDT059PC9zcGFuPmBcbiAgY29uc3QgZGF0ZSA9IHBvc3QuZGF0ZSA/IG5ldyBEYXRlKHBvc3QuZGF0ZSkgOiBudWxsXG4gIGNvbnN0IGxhYmVsID0gZGF0ZSA/IGAke2RhdGUuZ2V0RGF0ZSgpfSAke01PTlRIU1tkYXRlLmdldE1vbnRoKCldfWAgOiAnJ1xuXG4gIHJldHVybiBgPGEgY2xhc3M9XCJyb3dcIiByb2xlPVwib3B0aW9uXCIgYXJpYS1zZWxlY3RlZD1cImZhbHNlXCIgaHJlZj1cIiR7ZXNjYXBlSHRtbChwb3N0LnVybCl9XCI+JHt0aHVtYn1gICtcbiAgICBgPHNwYW4gY2xhc3M9XCJ0XCI+JHtlc2NhcGVIdG1sKHBvc3QudGl0bGUpfTwvc3Bhbj48c3BhbiBjbGFzcz1cImRcIj4ke2xhYmVsfTwvc3Bhbj48L2E+YFxufVxuXG5jb25zdCBzY29yZVBvc3QgPSAocG9zdCwgdG9rZW5zKSA9PiB7XG4gIGxldCBzY29yZSA9IDBcblxuICB0b2tlbnMuZm9yRWFjaCh0b2tlbiA9PiB7XG4gICAgaWYgKHBvc3Quc2VhcmNoVGl0bGUuaW5jbHVkZXModG9rZW4pKSBzY29yZSArPSAxMFxuICAgIGVsc2UgaWYgKHBvc3Quc2VhcmNoRXhjZXJwdC5pbmNsdWRlcyh0b2tlbikpIHNjb3JlICs9IDRcbiAgICBlbHNlIGlmIChwb3N0LnNlYXJjaEJvZHkuaW5jbHVkZXModG9rZW4pKSBzY29yZSArPSAxXG4gIH0pXG5cbiAgLy8gRXZlcnkgdG9rZW4gaGFzIHRvIGxhbmQgc29tZXdoZXJlLCBvdGhlcndpc2UgYSB0d28td29yZCBxdWVyeSB3b3VsZCBtYXRjaFxuICAvLyBwb3N0cyBjb250YWluaW5nIG9ubHkgdGhlIG1vcmUgY29tbW9uIG9mIHRoZSB0d28uXG4gIGNvbnN0IG1hdGNoZWRBbGwgPSB0b2tlbnMuZXZlcnkodG9rZW4gPT5cbiAgICBwb3N0LnNlYXJjaFRpdGxlLmluY2x1ZGVzKHRva2VuKSB8fFxuICAgIHBvc3Quc2VhcmNoRXhjZXJwdC5pbmNsdWRlcyh0b2tlbikgfHxcbiAgICBwb3N0LnNlYXJjaEJvZHkuaW5jbHVkZXModG9rZW4pXG4gIClcblxuICByZXR1cm4gbWF0Y2hlZEFsbCA/IHNjb3JlIDogMFxufVxuXG5leHBvcnQgY29uc3QgaW5pdFNlYXJjaCA9ICgpID0+IHtcbiAgY29uc3Qgcm9vdCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaF0nKVxuICBpZiAoIXJvb3QpIHJldHVyblxuXG4gIGNvbnN0IHNoZWV0ID0gcm9vdC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1zZWFyY2gtc2hlZXRdJylcbiAgY29uc3QgaW5wdXQgPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaC1pbnB1dF0nKVxuICBjb25zdCByZXN1bHRzRWwgPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaC1yZXN1bHRzXScpXG4gIGNvbnN0IG1lc3NhZ2VFbCA9IHJvb3QucXVlcnlTZWxlY3RvcignW2RhdGEtc2VhcmNoLW1lc3NhZ2VdJylcbiAgY29uc3QgY2xlYXJCdXR0b24gPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaC1jbGVhcl0nKVxuICBjb25zdCBjbG9zZUNvbnRyb2xzID0gcm9vdC5xdWVyeVNlbGVjdG9yQWxsKCdbZGF0YS1zZWFyY2gtY2xvc2VdJylcbiAgY29uc3Qgcm9vdEVsID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50XG5cbiAgbGV0IHBvc3RzID0gbnVsbFxuICBsZXQgaW5kZXhSZXF1ZXN0ID0gbnVsbFxuICBsZXQgbGFzdEZvY3VzZWRFbGVtZW50XG4gIGxldCBhY3RpdmVJbmRleCA9IC0xXG4gIGxldCBjdXJyZW50UmVzdWx0cyA9IFtdXG4gIGxldCBzdG9wS2V5Ym9hcmRUcmFja2luZyA9ICgpID0+IHt9XG5cbiAgY29uc3Qgc2V0TWVzc2FnZSA9IHRleHQgPT4ge1xuICAgIG1lc3NhZ2VFbC5yZW1vdmVBdHRyaWJ1dGUoJ2FyaWEtbGFiZWwnKVxuICAgIG1lc3NhZ2VFbC50ZXh0Q29udGVudCA9IHRleHQgfHwgJydcbiAgICBtZXNzYWdlRWwuaGlkZGVuID0gIXRleHRcbiAgfVxuXG4gIC8vIFdoaWxlIHRoZSBpbmRleCBsb2FkczogdGhyZWUgcHVsc2luZyBkb3RzIGluc3RlYWQgb2YgYSB3b3JkXG4gIGNvbnN0IHNldExvYWRpbmcgPSAoKSA9PiB7XG4gICAgbWVzc2FnZUVsLmlubmVySFRNTCA9ICc8c3BhbiBjbGFzcz1cImRvdHMtbG9hZGVyXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+PHNwYW4+PC9zcGFuPjxzcGFuPjwvc3Bhbj48c3Bhbj48L3NwYW4+PC9zcGFuPidcbiAgICBtZXNzYWdlRWwuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgcm9vdC5kYXRhc2V0LnNlYXJjaExvYWRpbmcgfHwgJ9CX0LDQs9GA0YPQt9C60LAnKVxuICAgIG1lc3NhZ2VFbC5oaWRkZW4gPSBmYWxzZVxuICB9XG5cbiAgY29uc3QgbG9hZEluZGV4ID0gKCkgPT4ge1xuICAgIGlmIChpbmRleFJlcXVlc3QpIHJldHVybiBpbmRleFJlcXVlc3RcblxuICAgIGNvbnN0IGtleSA9IHJvb3QuZGF0YXNldC5zZWFyY2hLZXlcbiAgICBjb25zdCB1cmwgPSBgJHt3aW5kb3cubG9jYXRpb24ub3JpZ2lufS9naG9zdC9hcGkvY29udGVudC9wb3N0cy9gICtcbiAgICAgIGA/a2V5PSR7ZW5jb2RlVVJJQ29tcG9uZW50KGtleSl9JmxpbWl0PSR7SU5ERVhfTElNSVR9YCArXG4gICAgICAnJmZpZWxkcz1pZCx0aXRsZSx1cmwsZXhjZXJwdCxwbGFpbnRleHQsZmVhdHVyZV9pbWFnZSxwdWJsaXNoZWRfYXQmZm9ybWF0cz1wbGFpbnRleHQmb3JkZXI9cHVibGlzaGVkX2F0JTIwZGVzYydcblxuICAgIGluZGV4UmVxdWVzdCA9IHdpbmRvdy5mZXRjaCh1cmwpXG4gICAgICAudGhlbihyZXNwb25zZSA9PiB7XG4gICAgICAgIGlmICghcmVzcG9uc2Uub2spIHRocm93IG5ldyBFcnJvcihgU2VhcmNoIGluZGV4IHJlc3BvbmRlZCAke3Jlc3BvbnNlLnN0YXR1c31gKVxuICAgICAgICByZXR1cm4gcmVzcG9uc2UuanNvbigpXG4gICAgICB9KVxuICAgICAgLnRoZW4oZGF0YSA9PiB7XG4gICAgICAgIHBvc3RzID0gKGRhdGEucG9zdHMgfHwgW10pLm1hcChwb3N0ID0+ICh7XG4gICAgICAgICAgdGl0bGU6IHBvc3QudGl0bGUgfHwgJycsXG4gICAgICAgICAgdXJsOiBwb3N0LnVybCxcbiAgICAgICAgICBleGNlcnB0OiBwb3N0LmV4Y2VycHQgfHwgJycsXG4gICAgICAgICAgcGxhaW50ZXh0OiBwb3N0LnBsYWludGV4dCB8fCAnJyxcbiAgICAgICAgICBpbWFnZTogcG9zdC5mZWF0dXJlX2ltYWdlIHx8ICcnLFxuICAgICAgICAgIGRhdGU6IHBvc3QucHVibGlzaGVkX2F0LFxuICAgICAgICAgIHNlYXJjaFRpdGxlOiBub3JtYWxpemUocG9zdC50aXRsZSksXG4gICAgICAgICAgc2VhcmNoRXhjZXJwdDogbm9ybWFsaXplKHBvc3QuZXhjZXJwdCksXG4gICAgICAgICAgc2VhcmNoQm9keTogbm9ybWFsaXplKHBvc3QucGxhaW50ZXh0KVxuICAgICAgICB9KSlcblxuICAgICAgICByZXR1cm4gcG9zdHNcbiAgICAgIH0pXG4gICAgICAuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICAvLyBBbGxvdyBhIHJldHJ5IG9uIHRoZSBuZXh0IGtleXN0cm9rZSByYXRoZXIgdGhhbiBjYWNoaW5nIHRoZSBmYWlsdXJlLlxuICAgICAgICBpbmRleFJlcXVlc3QgPSBudWxsXG4gICAgICAgIHRocm93IGVycm9yXG4gICAgICB9KVxuXG4gICAgcmV0dXJuIGluZGV4UmVxdWVzdFxuICB9XG5cbiAgY29uc3Qgc2V0QWN0aXZlID0gaW5kZXggPT4ge1xuICAgIGNvbnN0IGl0ZW1zID0gQXJyYXkuZnJvbShyZXN1bHRzRWwuY2hpbGRyZW4pXG4gICAgaWYgKCFpdGVtcy5sZW5ndGgpIHJldHVyblxuXG4gICAgYWN0aXZlSW5kZXggPSAoaW5kZXggKyBpdGVtcy5sZW5ndGgpICUgaXRlbXMubGVuZ3RoXG5cbiAgICBpdGVtcy5mb3JFYWNoKChpdGVtLCBwb3NpdGlvbikgPT4ge1xuICAgICAgY29uc3QgaXNBY3RpdmUgPSBwb3NpdGlvbiA9PT0gYWN0aXZlSW5kZXhcbiAgICAgIGl0ZW0uY2xhc3NMaXN0LnRvZ2dsZSgnaXMtYWN0aXZlJywgaXNBY3RpdmUpXG4gICAgICBpdGVtLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyhpc0FjdGl2ZSkpXG4gICAgICBpZiAoaXNBY3RpdmUpIGl0ZW0uc2Nyb2xsSW50b1ZpZXcoeyBibG9jazogJ25lYXJlc3QnIH0pXG4gICAgfSlcbiAgfVxuXG4gIGNvbnN0IHJlbmRlciA9IHJlc3VsdHMgPT4ge1xuICAgIGN1cnJlbnRSZXN1bHRzID0gcmVzdWx0c1xuICAgIGFjdGl2ZUluZGV4ID0gLTFcbiAgICByZXN1bHRzRWwuaW5uZXJIVE1MID0gcmVzdWx0cy5tYXAocm93SHRtbCkuam9pbignJylcbiAgfVxuXG4gIC8vIFRoZSBpbmRleCBpcyBvcmRlcmVkIG5ld2VzdCBmaXJzdCwgc28gYW4gZW1wdHkgcXVlcnkgY2FuIG9mZmVyIHNvbWV0aGluZyB0b1xuICAvLyB0YXAgc3RyYWlnaHQgYXdheSBpbnN0ZWFkIG9mIGEgYmxhbmsgc2hlZXQuIENvc3RzIG5vdGhpbmcgZXh0cmEg4oCUIHRoZSBpbmRleFxuICAvLyBpcyBhbHJlYWR5IGJlaW5nIGZldGNoZWQgd2hlbiB0aGUgc2hlZXQgb3BlbnMuXG4gIGNvbnN0IHNob3dSZWNlbnQgPSAoKSA9PiB7XG4gICAgaWYgKCFwb3N0cyB8fCAhcG9zdHMubGVuZ3RoKSB7XG4gICAgICByZW5kZXIoW10pXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICByZW5kZXIocG9zdHMuc2xpY2UoMCwgTUFYX1JFQ0VOVCkpXG4gICAgc2V0TWVzc2FnZSgnJylcbiAgfVxuXG4gIGNvbnN0IHJ1blNlYXJjaCA9ICgpID0+IHtcbiAgICBjb25zdCBxdWVyeSA9IG5vcm1hbGl6ZShpbnB1dC52YWx1ZSlcblxuICAgIGNsZWFyQnV0dG9uLmhpZGRlbiA9ICFpbnB1dC52YWx1ZVxuXG4gICAgaWYgKCFxdWVyeSkge1xuICAgICAgc2hvd1JlY2VudCgpXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBsZXQgdG9rZW5zID0gcXVlcnkuc3BsaXQoJyAnKS5maWx0ZXIoQm9vbGVhbikubWFwKHN0ZW0pXG5cbiAgICAvLyBPbmUtbGV0dGVyIHdvcmRzIChcItCyXCIsIFwi0LhcIikgbWF0Y2ggaW5zaWRlIG5lYXJseSBldmVyeSBwb3N0OyBkcm9wIHRoZW1cbiAgICAvLyB3aGVuIHRoZXJlIGlzIGEgcmVhbCB3b3JkIHRvIHNlYXJjaCBieS5cbiAgICBpZiAodG9rZW5zLnNvbWUodG9rZW4gPT4gdG9rZW4ubGVuZ3RoID4gMSkpIHRva2VucyA9IHRva2Vucy5maWx0ZXIodG9rZW4gPT4gdG9rZW4ubGVuZ3RoID4gMSlcblxuICAgIGNvbnN0IHNlYXJjaCA9ICgpID0+IHtcbiAgICAgIGNvbnN0IHJlc3VsdHMgPSBwb3N0c1xuICAgICAgICAubWFwKHBvc3QgPT4gKHsgcG9zdCwgc2NvcmU6IHNjb3JlUG9zdChwb3N0LCB0b2tlbnMpIH0pKVxuICAgICAgICAuZmlsdGVyKGVudHJ5ID0+IGVudHJ5LnNjb3JlID4gMClcbiAgICAgICAgLnNvcnQoKGEsIGIpID0+IGIuc2NvcmUgLSBhLnNjb3JlKVxuICAgICAgICAuc2xpY2UoMCwgTUFYX1JFU1VMVFMpXG4gICAgICAgIC5tYXAoZW50cnkgPT4gZW50cnkucG9zdClcblxuICAgICAgcmVuZGVyKHJlc3VsdHMpXG4gICAgICBzZXRNZXNzYWdlKHJlc3VsdHMubGVuZ3RoID8gJycgOiByb290LmRhdGFzZXQuc2VhcmNoRW1wdHkgfHwgJ9Cd0LjRh9C10LPQviDQvdC1INC90LDQudC00LXQvdC+JylcbiAgICB9XG5cbiAgICBpZiAocG9zdHMpIHtcbiAgICAgIHNlYXJjaCgpXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBzZXRMb2FkaW5nKClcblxuICAgIGxvYWRJbmRleCgpXG4gICAgICAudGhlbigoKSA9PiB7XG4gICAgICAgIC8vIFRoZSByZWFkZXIgbWF5IGhhdmUgdHlwZWQgb24sIG9yIGNsb3NlZCB0aGUgc2hlZXQsIHdoaWxlIHdlIHdhaXRlZC5cbiAgICAgICAgaWYgKG5vcm1hbGl6ZShpbnB1dC52YWx1ZSkgPT09IHF1ZXJ5KSBzZWFyY2goKVxuICAgICAgICBlbHNlIHJ1blNlYXJjaCgpXG4gICAgICB9KVxuICAgICAgLmNhdGNoKCgpID0+IHNldE1lc3NhZ2Uocm9vdC5kYXRhc2V0LnNlYXJjaEVycm9yIHx8ICfQn9C+0LjRgdC6INCy0YDQtdC80LXQvdC90L4g0L3QtdC00L7RgdGC0YPQv9C10L0nKSlcbiAgfVxuXG4gIGNvbnN0IGlzT3BlbiA9ICgpID0+IHJvb3RFbC5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLXNlYXJjaC1vcGVuJylcblxuICBjb25zdCBzZXRPcGVuID0gb3BlbiA9PiB7XG4gICAgaWYgKG9wZW4gPT09IGlzT3BlbigpKSByZXR1cm5cblxuICAgIGlmIChvcGVuKSB7XG4gICAgICByb290LmhpZGRlbiA9IGZhbHNlXG4gICAgICBsYXN0Rm9jdXNlZEVsZW1lbnQgPSBkb2N1bWVudC5hY3RpdmVFbGVtZW50XG5cbiAgICAgIC8vIEZvcmNlIGEgcmVmbG93IHNvIHRoZSBzaGVldCBhbmltYXRlcyBpbiBmcm9tIGl0cyBvZmYtc2NyZWVuIHRyYW5zZm9ybVxuICAgICAgLy8gaW5zdGVhZCBvZiBhcHBlYXJpbmcgaW4gcGxhY2UuXG4gICAgICB2b2lkIHJvb3Qub2Zmc2V0V2lkdGhcbiAgICB9XG5cbiAgICByb290RWwuY2xhc3NMaXN0LnRvZ2dsZSgnaXMtc2VhcmNoLW9wZW4nLCBvcGVuKVxuXG4gICAgaWYgKG9wZW4pIHtcbiAgICAgIHN0b3BLZXlib2FyZFRyYWNraW5nID0gdHJhY2tLZXlib2FyZEluc2V0KHJvb3QsICdzZWFyY2gnKVxuXG4gICAgICAvLyBPbiBhIHBob25lIHRoZSBzaGVldCBvcGVucyBvbiB0aGUgbGF0ZXN0IHBvc3RzIGFuZCBsZWF2ZXMgdGhlIGtleWJvYXJkXG4gICAgICAvLyBkb3duIHVudGlsIHRoZSBmaWVsZCBpcyB0YXBwZWQ6IHJhaXNpbmcgaXQgd2l0aCB0aGUgc2hlZXQgbWFkZSB0aGVcbiAgICAgIC8vIHdob2xlIHNjcmVlbiBsdXJjaC4gV2l0aCBhIHJlYWwga2V5Ym9hcmQgdGhlIGZpZWxkIGlzIGZvY3VzZWQgYXRcbiAgICAgIC8vIG9uY2UsIHN5bmNocm9ub3VzbHk6IGZyb20gcmVxdWVzdEFuaW1hdGlvbkZyYW1lIHRoZSB1c2VyLWdlc3R1cmUgY2hhaW5cbiAgICAgIC8vIGlzIGJyb2tlbiBhbmQgaU9TIFNhZmFyaSByZWZ1c2VzIHRvIHJhaXNlIGFuIG9uLXNjcmVlbiBvbmUuXG4gICAgICBpZiAod2luZG93Lm1hdGNoTWVkaWEoREVTS1RPUCkubWF0Y2hlcykgaW5wdXQuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG4gICAgICBlbHNlIHNoZWV0LmZvY3VzKHsgcHJldmVudFNjcm9sbDogdHJ1ZSB9KVxuXG4gICAgICBsb2FkSW5kZXgoKVxuICAgICAgICAudGhlbigoKSA9PiB7XG4gICAgICAgICAgaWYgKGlzT3BlbigpICYmICFpbnB1dC52YWx1ZSkgc2hvd1JlY2VudCgpXG4gICAgICAgIH0pXG4gICAgICAgIC5jYXRjaCgoKSA9PiB7fSlcblxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgc3RvcEtleWJvYXJkVHJhY2tpbmcoKVxuXG4gICAgaW5wdXQudmFsdWUgPSAnJ1xuICAgIGNsZWFyQnV0dG9uLmhpZGRlbiA9IHRydWVcbiAgICByZW5kZXIoW10pXG4gICAgc2V0TWVzc2FnZSgnJylcblxuICAgIGlmIChsYXN0Rm9jdXNlZEVsZW1lbnQgJiYgbGFzdEZvY3VzZWRFbGVtZW50LmlzQ29ubmVjdGVkKSBsYXN0Rm9jdXNlZEVsZW1lbnQuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG5cbiAgICAvLyBLZWVwIHRoZSBub2RlIGluIHRoZSB0cmVlIHVudGlsIHRoZSBzbGlkZS1vdXQgYW5pbWF0aW9uIGZpbmlzaGVzLlxuICAgIHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIGlmICghaXNPcGVuKCkpIHJvb3QuaGlkZGVuID0gdHJ1ZVxuICAgIH0sIDI0MClcbiAgfVxuXG4gIC8vIFRha2Ugb3ZlciBldmVyeSBzZWFyY2ggdHJpZ2dlciwgaW5jbHVkaW5nIGxpbmtzIHRoYXQgdXNlZCB0byBoYW5kIG9mZiB0b1xuICAvLyBzb2RvLXNlYXJjaC5cbiAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnW2RhdGEtZ2hvc3Qtc2VhcmNoXSwgW2RhdGEtc2VhcmNoLW9wZW5dJykuZm9yRWFjaCh0cmlnZ2VyID0+IHtcbiAgICB0cmlnZ2VyLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgc2V0T3BlbighaXNPcGVuKCkpXG4gICAgfSlcbiAgfSlcblxuICBjbG9zZUNvbnRyb2xzLmZvckVhY2goY29udHJvbCA9PiB7XG4gICAgY29udHJvbC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHNldE9wZW4oZmFsc2UpKVxuICB9KVxuXG4gIC8vIFdpZGUgc2NyZWVucyBsZWF2ZSB0aGUgcGFnZSdzIHNjcm9sbGJhciBpbiBwbGFjZSB3aGlsZSBzZWFyY2ggaXMgb3BlblxuICAvLyAoc2VlIHNlYXJjaC5jc3MpLCBzbyB0aGUgd2hlZWwgaXMgc3RvcHBlZCBoZXJlIGluc3RlYWQ6IGl0IHNjcm9sbHMgdGhlXG4gIC8vIHJlc3VsdHMgd2hlbiB0aGV5IG92ZXJmbG93IGFuZCBub3RoaW5nIGF0IGFsbCBvdGhlcndpc2UuXG4gIHJvb3QuYWRkRXZlbnRMaXN0ZW5lcignd2hlZWwnLCBldmVudCA9PiB7XG4gICAgY29uc3Qgc2Nyb2xsYWJsZSA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KCdbZGF0YS1zZWFyY2gtcmVzdWx0c10nKSAmJlxuICAgICAgcmVzdWx0c0VsLnNjcm9sbEhlaWdodCA+IHJlc3VsdHNFbC5jbGllbnRIZWlnaHRcblxuICAgIGlmICghc2Nyb2xsYWJsZSkgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICB9LCB7IHBhc3NpdmU6IGZhbHNlIH0pXG5cbiAgcmVzdWx0c0VsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgIGlmICghZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ2FbaHJlZl0nKSkgcmV0dXJuXG4gICAgaWYgKHdpbmRvdy5zaW1wbHlTdGFydE5hdmlnYXRpb24pIHdpbmRvdy5zaW1wbHlTdGFydE5hdmlnYXRpb24oKVxuICAgIC8vIEJhY2sgZnJvbSB0aGUgcG9zdCwgdGhlIHBhZ2UgaXMgc2hvd24gd2l0aG91dCB0aGUgc2hlZXQgb3ZlciBpdC5cbiAgICB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiBzZXRPcGVuKGZhbHNlKSwgMClcbiAgfSlcblxuICBpbnB1dC5hZGRFdmVudExpc3RlbmVyKCdpbnB1dCcsIHJ1blNlYXJjaClcblxuICBjbGVhckJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICBpbnB1dC52YWx1ZSA9ICcnXG4gICAgcnVuU2VhcmNoKClcbiAgICBpbnB1dC5mb2N1cygpXG4gIH0pXG5cbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIGV2ZW50ID0+IHtcbiAgICBpZiAoZXZlbnQua2V5ID09PSAnLycgJiYgIWlzT3BlbigpICYmICEvXihJTlBVVHxURVhUQVJFQSkkLy50ZXN0KGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQudGFnTmFtZSkpIHtcbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICAgIHNldE9wZW4odHJ1ZSlcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGlmICghaXNPcGVuKCkpIHJldHVyblxuXG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0VzY2FwZScpIHtcbiAgICAgIC8vIEVzYyBjbG9zZXMgYSB6b29tZWQgcGljdHVyZSBmaXJzdCwgbm90aGluZyBlbHNlLlxuICAgICAgaWYgKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJy5tZWRpdW0tem9vbS1pbWFnZS0tb3BlbmVkJykpIHJldHVyblxuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgc2V0T3BlbihmYWxzZSlcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGlmIChldmVudC5rZXkgPT09ICdBcnJvd0Rvd24nKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBzZXRBY3RpdmUoYWN0aXZlSW5kZXggKyAxKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0Fycm93VXAnKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBzZXRBY3RpdmUoYWN0aXZlSW5kZXggLSAxKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0VudGVyJykge1xuICAgICAgY29uc3QgdGFyZ2V0ID0gYWN0aXZlSW5kZXggPj0gMCA/IGN1cnJlbnRSZXN1bHRzW2FjdGl2ZUluZGV4XSA6IGN1cnJlbnRSZXN1bHRzWzBdXG4gICAgICBpZiAoIXRhcmdldCkgcmV0dXJuXG5cbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICAgIGlmICh3aW5kb3cuc2ltcGx5U3RhcnROYXZpZ2F0aW9uKSB3aW5kb3cuc2ltcGx5U3RhcnROYXZpZ2F0aW9uKClcbiAgICAgIHdpbmRvdy5sb2NhdGlvbi5hc3NpZ24odGFyZ2V0LnVybClcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGlmIChldmVudC5rZXkgIT09ICdUYWInKSByZXR1cm5cblxuICAgIC8vIFR3byBmb2N1c2FibGUgc3RvcHMgb25seSAoaW5wdXQgYW5kIGNhbmNlbCksIHNvIGEgbWFudWFsIHdyYXAgaXMgZW5vdWdoLlxuICAgIGNvbnN0IGZvY3VzYWJsZSA9IEFycmF5LmZyb20oc2hlZXQucXVlcnlTZWxlY3RvckFsbChcbiAgICAgICdpbnB1dCwgYVtocmVmXSwgYnV0dG9uOm5vdChbZGlzYWJsZWRdKTpub3QoW2hpZGRlbl0pJ1xuICAgICkpXG4gICAgaWYgKCFmb2N1c2FibGUubGVuZ3RoKSByZXR1cm5cblxuICAgIGNvbnN0IGZpcnN0ID0gZm9jdXNhYmxlWzBdXG4gICAgY29uc3QgbGFzdCA9IGZvY3VzYWJsZVtmb2N1c2FibGUubGVuZ3RoIC0gMV1cblxuICAgIGlmIChldmVudC5zaGlmdEtleSAmJiBkb2N1bWVudC5hY3RpdmVFbGVtZW50ID09PSBmaXJzdCkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgbGFzdC5mb2N1cygpXG4gICAgfSBlbHNlIGlmICghZXZlbnQuc2hpZnRLZXkgJiYgZG9jdW1lbnQuYWN0aXZlRWxlbWVudCA9PT0gbGFzdCkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgZmlyc3QuZm9jdXMoKVxuICAgIH1cbiAgfSlcbn1cbiIsIi8qIFN1YnNjcmliZVxuLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICAgVGhlIMKr0J/QvtC00L/QuNGB0LDRgtGM0YHRj8K7IGRpYWxvZyAoYSBib3R0b20gc2hlZXQgb24gcGhvbmVzKSBhbmQgdGhlIHNhbWUgYmxvY2sgdW5kZXJcbiAgIGEgcG9zdC4gVGhlIGZvcm1zIGFyZSByZWFsIEdob3N0IG1lbWJlciBmb3JtczogUG9ydGFsJ3Mgc2NyaXB0IHNlbmRzIHRoZW1cbiAgIGFuZCBtYXJrcyB0aGUgZm9ybSAubG9hZGluZyAvIC5zdWNjZXNzIC8gLmVycm9yLiBUaGlzIG1vZHVsZSBhZGRzIHRoZVxuICAgYWRkcmVzcyBjaGVjayBiZWZvcmUgc2VuZGluZyBhbmQgdHVybnMgR2hvc3QncyBjbGFzc2VzIGludG8gdGhlIGJsb2NrJ3NcbiAgIHN0YXRlcyDigJQgZG90cyB3aGlsZSBzZW5kaW5nLCDCq9Ce0YHRgtCw0LvQvtGB0Ywg0L/QvtC00YLQstC10YDQtNC40YLRjMK7IOKAlCB3aXRob3V0IGNoYW5naW5nIGl0cyBoZWlnaHQuICovXG5cbmltcG9ydCB7IHRyYWNrS2V5Ym9hcmRJbnNldCB9IGZyb20gJy4vdXRpbC9rZXlib2FyZC1pbnNldCdcblxuY29uc3QgSU5WQUxJRF9FTUFJTCA9ICfQn9C+0YXQvtC20LUsINCyINCw0LTRgNC10YHQtSDQvtGI0LjQsdC60LAnXG5jb25zdCBTRU5EX0ZBSUxFRCA9ICfQndC1INC/0L7Qu9GD0YfQuNC70L7RgdGMINC+0YLQv9GA0LDQstC40YLRjCwg0LXRidGRINGA0LDQtz8nXG5cbmNvbnN0IHJlc2V0Qm94ID0gYm94ID0+IHtcbiAgaWYgKCFib3gpIHJldHVyblxuICBib3guY2xhc3NMaXN0LnJlbW92ZSgnaXMtZG9uZScpXG5cbiAgYm94LnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkYXRhLXN1YnNjcmliZS1mb3JtXScpLmZvckVhY2goZm9ybSA9PiB7XG4gICAgZm9ybS5yZXNldCgpXG4gICAgZm9ybS5jbGFzc0xpc3QucmVtb3ZlKCdpcy1pbnZhbGlkJywgJ2xvYWRpbmcnLCAnc3VjY2VzcycsICdlcnJvcicpXG4gICAgY29uc3QgZXJyb3IgPSBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lcnJvcl0nKVxuICAgIGlmIChlcnJvcikgZXJyb3IudGV4dENvbnRlbnQgPSAnJ1xuICB9KVxufVxuXG5jb25zdCBzaG93RXJyb3IgPSAoZm9ybSwgbWVzc2FnZSkgPT4ge1xuICBmb3JtLmNsYXNzTGlzdC5hZGQoJ2lzLWludmFsaWQnKVxuICBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lcnJvcl0nKS50ZXh0Q29udGVudCA9IG1lc3NhZ2Vcbn1cblxuY29uc3QgY2xlYXJFcnJvciA9IGZvcm0gPT4ge1xuICBmb3JtLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLWludmFsaWQnKVxuICBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lcnJvcl0nKS50ZXh0Q29udGVudCA9ICcnXG59XG5cbi8vIEZvbGxvd3MgdGhlIGNsYXNzZXMgR2hvc3QgcHV0cyBvbiB0aGUgZm9ybSB3aGlsZSBzZW5kaW5nIGl0LlxuY29uc3Qgd2F0Y2hGb3JtID0gZm9ybSA9PiB7XG4gIGNvbnN0IGJveCA9IGZvcm0uY2xvc2VzdCgnLnN1Yi1ib3gnKVxuICBjb25zdCBpbnB1dCA9IGZvcm0ucXVlcnlTZWxlY3RvcignW2RhdGEtbWVtYmVycy1lbWFpbF0nKVxuICBjb25zdCBidXR0b24gPSBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1t0eXBlPVwic3VibWl0XCJdJylcblxuICBjb25zdCBzeW5jID0gKCkgPT4ge1xuICAgIGNvbnN0IHNlbmRpbmcgPSBmb3JtLmNsYXNzTGlzdC5jb250YWlucygnbG9hZGluZycpXG5cbiAgICBidXR0b24uZGlzYWJsZWQgPSBzZW5kaW5nXG4gICAgYnV0dG9uLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWxvYWRpbmcnLCBzZW5kaW5nKSAvLyB0aGUgbGFiZWwgaGlkZXMgYW5kIHRocmVlIGRvdHMgcHVsc2Ugb3ZlciBpdFxuICAgIGJ1dHRvbi5zZXRBdHRyaWJ1dGUoJ2FyaWEtYnVzeScsIFN0cmluZyhzZW5kaW5nKSlcblxuICAgIGlmIChmb3JtLmNsYXNzTGlzdC5jb250YWlucygnc3VjY2VzcycpKSB7XG4gICAgICBmb3JtLmNsYXNzTGlzdC5yZW1vdmUoJ3N1Y2Nlc3MnKVxuICAgICAgYm94LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lbWFpbF0nKS50ZXh0Q29udGVudCA9IGlucHV0LnZhbHVlXG4gICAgICBib3guY2xhc3NMaXN0LmFkZCgnaXMtZG9uZScpXG4gICAgICBjb25zdCBkb25lID0gYm94LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1jbG9zZV0ubS1jbG9zZScpXG4gICAgICAvLyBmb2N1cyBmb3Iga2V5Ym9hcmQgYW5kIHNjcmVlbiByZWFkZXJzLCB3aXRob3V0IGEgcmluZyB0aGUgcmVhZGVyIGRpZG4ndCBhc2sgZm9yXG4gICAgICBpZiAoZG9uZSkgZG9uZS5mb2N1cyh7IHByZXZlbnRTY3JvbGw6IHRydWUsIGZvY3VzVmlzaWJsZTogZmFsc2UgfSlcbiAgICB9IGVsc2UgaWYgKGZvcm0uY2xhc3NMaXN0LmNvbnRhaW5zKCdlcnJvcicpKSB7XG4gICAgICBmb3JtLmNsYXNzTGlzdC5yZW1vdmUoJ2Vycm9yJylcbiAgICAgIHNob3dFcnJvcihmb3JtLCBTRU5EX0ZBSUxFRClcbiAgICB9XG4gIH1cblxuICBuZXcgd2luZG93Lk11dGF0aW9uT2JzZXJ2ZXIoc3luYykub2JzZXJ2ZShmb3JtLCB7IGF0dHJpYnV0ZXM6IHRydWUsIGF0dHJpYnV0ZUZpbHRlcjogWydjbGFzcyddIH0pXG4gIGlucHV0LmFkZEV2ZW50TGlzdGVuZXIoJ2lucHV0JywgKCkgPT4gY2xlYXJFcnJvcihmb3JtKSlcbn1cblxuZXhwb3J0IGNvbnN0IGluaXRTdWJzY3JpYmUgPSAoKSA9PiB7XG4gIGNvbnN0IHJvb3QgPSBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnRcbiAgY29uc3QgZm9ybXMgPSBBcnJheS5mcm9tKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkYXRhLXN1YnNjcmliZS1mb3JtXScpKVxuXG4gIGZvcm1zLmZvckVhY2god2F0Y2hGb3JtKVxuXG4gIC8vIFJ1bnMgaW4gdGhlIGNhcHR1cmUgcGhhc2UsIGJlZm9yZSBQb3J0YWwncyBvd24gbGlzdGVuZXIgb24gdGhlIGZvcm06IGFcbiAgLy8gd3JvbmcgYWRkcmVzcyBuZXZlciBsZWF2ZXMgdGhlIHBhZ2UuXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3N1Ym1pdCcsIGV2ZW50ID0+IHtcbiAgICBjb25zdCBmb3JtID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QgJiYgZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXN1YnNjcmliZS1mb3JtXScpXG4gICAgaWYgKCFmb3JtKSByZXR1cm5cblxuICAgIGNvbnN0IGlucHV0ID0gZm9ybS5xdWVyeVNlbGVjdG9yKCdbZGF0YS1tZW1iZXJzLWVtYWlsXScpXG4gICAgaW5wdXQudmFsdWUgPSBpbnB1dC52YWx1ZS50cmltKClcblxuICAgIGlmICghaW5wdXQudmFsdWUgfHwgIWlucHV0LmNoZWNrVmFsaWRpdHkoKSkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgZXZlbnQuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKClcbiAgICAgIHNob3dFcnJvcihmb3JtLCBJTlZBTElEX0VNQUlMKVxuICAgICAgaW5wdXQuZm9jdXMoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgY2xlYXJFcnJvcihmb3JtKVxuICB9LCB0cnVlKVxuXG4gIGNvbnN0IG1vZGFsID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignW2RhdGEtc3Vic2NyaWJlLW1vZGFsXScpXG4gIGlmICghbW9kYWwpIHJldHVyblxuXG4gIGNvbnN0IGNhcmQgPSBtb2RhbC5xdWVyeVNlbGVjdG9yKCcuc3ViLWJveCcpXG4gIGxldCByZXR1cm5Gb2N1c1xuICBsZXQgY2xvc2VUaW1lclxuICBsZXQgc3RvcEtleWJvYXJkVHJhY2tpbmcgPSAoKSA9PiB7fVxuXG4gIGNvbnN0IGlzT3BlbiA9ICgpID0+ICFtb2RhbC5oaWRkZW4gJiYgbW9kYWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1vcGVuJylcblxuICBjb25zdCBvcGVuID0gKCkgPT4ge1xuICAgIGlmIChpc09wZW4oKSkgcmV0dXJuXG5cbiAgICByZXR1cm5Gb2N1cyA9IGRvY3VtZW50LmFjdGl2ZUVsZW1lbnRcbiAgICByZXNldEJveChjYXJkKVxuICAgIHdpbmRvdy5jbGVhclRpbWVvdXQoY2xvc2VUaW1lcilcbiAgICBtb2RhbC5oaWRkZW4gPSBmYWxzZVxuICAgIHJvb3QuY2xhc3NMaXN0LmFkZCgnaGFzLW1vZGFsJylcbiAgICByb290LnN0eWxlLm92ZXJmbG93ID0gJ2hpZGRlbidcbiAgICBzdG9wS2V5Ym9hcmRUcmFja2luZyA9IHRyYWNrS2V5Ym9hcmRJbnNldChtb2RhbCwgJ3N1YnNjcmliZScpXG4gICAgd2luZG93LnJlcXVlc3RBbmltYXRpb25GcmFtZSgoKSA9PiBtb2RhbC5jbGFzc0xpc3QuYWRkKCdpcy1vcGVuJykpXG5cbiAgICAvLyBXaXRoIGEgcmVhbCBrZXlib2FyZCB0aGUgZmllbGQgaXMgcmVhZHkgYXQgb25jZS4gT24gYSBwaG9uZSB0aGUgc2hlZXRcbiAgICAvLyBvcGVucyB3aXRoIHRoZSBrZXlib2FyZCBkb3duLCB0aGUgZmllbGQgaXMgb25lIHRhcCBhd2F5LlxuICAgIGlmICh3aW5kb3cubWF0Y2hNZWRpYSgnKG1pbi13aWR0aDogNjQxcHgpJykubWF0Y2hlcykge1xuICAgICAgbW9kYWwucXVlcnlTZWxlY3RvcignW2RhdGEtbWVtYmVycy1lbWFpbF0nKS5mb2N1cyh7IHByZXZlbnRTY3JvbGw6IHRydWUgfSlcbiAgICB9IGVsc2Uge1xuICAgICAgY2FyZC5zZXRBdHRyaWJ1dGUoJ3RhYmluZGV4JywgJy0xJylcbiAgICAgIGNhcmQuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG4gICAgfVxuICB9XG5cbiAgY29uc3QgY2xvc2UgPSAoKSA9PiB7XG4gICAgaWYgKCFpc09wZW4oKSkgcmV0dXJuXG5cbiAgICBtb2RhbC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1vcGVuJylcbiAgICByb290LmNsYXNzTGlzdC5yZW1vdmUoJ2hhcy1tb2RhbCcpXG4gICAgcm9vdC5zdHlsZS5vdmVyZmxvdyA9ICcnXG4gICAgc3RvcEtleWJvYXJkVHJhY2tpbmcoKVxuICAgIGNsb3NlVGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7IG1vZGFsLmhpZGRlbiA9IHRydWUgfSwgMTgwKVxuICAgIGlmIChyZXR1cm5Gb2N1cyAmJiByZXR1cm5Gb2N1cy5pc0Nvbm5lY3RlZCkgcmV0dXJuRm9jdXMuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG4gIH1cblxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICBpZiAoZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXN1YnNjcmliZS1vcGVuXScpKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBvcGVuKClcbiAgICB9XG4gIH0pXG5cbiAgLy8gTGlua3MgdGhhdCB3b3VsZCBvcGVuIFBvcnRhbCdzIHNpZ24tdXAgKGEgbWVtYmVycy1vbmx5IG5vdGljZSwgYW4gb2xkXG4gIC8vIG5ld3NsZXR0ZXIgbGluaykgb3BlbiB0aGlzIGRpYWxvZyBpbnN0ZWFkLiBDYXB0dXJlIHBoYXNlLCBzbyBQb3J0YWwncyBvd25cbiAgLy8gaGFuZGxlciBvbiB0aGUgbGluayBuZXZlciBydW5zLlxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICBjb25zdCBsaW5rID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXBvcnRhbD1cInNpZ251cFwiXSwgYVtocmVmPVwiIy9wb3J0YWwvc2lnbnVwXCJdLCBhW2hyZWY9XCIjL3BvcnRhbC9zaWdudXAvXCJdJylcbiAgICBpZiAoIWxpbmspIHJldHVyblxuXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgIGV2ZW50LnN0b3BQcm9wYWdhdGlvbigpXG4gICAgb3BlbigpXG4gIH0sIHRydWUpXG5cbiAgbW9kYWwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBldmVudCA9PiB7XG4gICAgaWYgKGV2ZW50LnRhcmdldCA9PT0gbW9kYWwgfHwgZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXN1YnNjcmliZS1jbG9zZV0nKSkgY2xvc2UoKVxuICB9KVxuXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCBldmVudCA9PiB7XG4gICAgaWYgKCFpc09wZW4oKSkgcmV0dXJuXG5cbiAgICBpZiAoZXZlbnQua2V5ID09PSAnRXNjYXBlJykge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgY2xvc2UoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGV2ZW50LmtleSAhPT0gJ1RhYicpIHJldHVyblxuXG4gICAgLy8ga2VlcCBUYWIgaW5zaWRlIHRoZSBkaWFsb2dcbiAgICBjb25zdCBmb2N1c2FibGUgPSBBcnJheS5mcm9tKG1vZGFsLnF1ZXJ5U2VsZWN0b3JBbGwoJ2J1dHRvbiwgaW5wdXQsIGFbaHJlZl0nKSlcbiAgICAgIC5maWx0ZXIoZWxlbWVudCA9PiBlbGVtZW50LmdldENsaWVudFJlY3RzKCkubGVuZ3RoICYmICFlbGVtZW50LmRpc2FibGVkICYmXG4gICAgICAgIHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGVsZW1lbnQpLnZpc2liaWxpdHkgIT09ICdoaWRkZW4nKVxuICAgIGlmICghZm9jdXNhYmxlLmxlbmd0aCkgcmV0dXJuXG5cbiAgICBjb25zdCBmaXJzdCA9IGZvY3VzYWJsZVswXVxuICAgIGNvbnN0IGxhc3QgPSBmb2N1c2FibGVbZm9jdXNhYmxlLmxlbmd0aCAtIDFdXG5cbiAgICBpZiAoZXZlbnQuc2hpZnRLZXkgJiYgKGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgPT09IGZpcnN0IHx8IGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgPT09IGNhcmQpKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBsYXN0LmZvY3VzKClcbiAgICB9IGVsc2UgaWYgKCFldmVudC5zaGlmdEtleSAmJiBkb2N1bWVudC5hY3RpdmVFbGVtZW50ID09PSBsYXN0KSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBmaXJzdC5mb2N1cygpXG4gICAgfVxuICB9KVxufVxuIiwiLyogVHVybnN0aWxlXG4vKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICBCb3RzIHBvc3Qgb3RoZXIgcGVvcGxlJ3MgYWRkcmVzc2VzIHRvIHRoZSBzaWdudXAgZm9ybSAoMjAyNi0xMi0xNDogfjgwIGFcbiAgIGRheSwgZnJvbSByb3RhdGluZyBjbG91ZCBJUHMpLiBDbG91ZGZsYXJlIGFuc3dlcnMgYSBQT1NUIHRvXG4gICAvbWVtYmVycy9hcGkvc2VuZC1tYWdpYy1saW5rLyB3aXRoIGEgSlMgY2hhbGxlbmdlLCB3aGljaCBhIGZldGNoIGZyb20gdGhlXG4gICBwYWdlIGNhbid0IHNvbHZlLiBBbiBpbnZpc2libGUgVHVybnN0aWxlIHdpZGdldCB3aXRoIHByZS1jbGVhcmFuY2Ugc2V0cyB0aGVcbiAgIGNmX2NsZWFyYW5jZSBjb29raWUgYmVmb3JlaGFuZCwgc28gYSByZWFsIHJlYWRlcidzIHJlcXVlc3QgZ29lcyB0aHJvdWdoLlxuICAgSXQgcnVucyBvbmx5IHdoZW4gc29tZW9uZSBpcyBhYm91dCB0byBzaWduIHVwIG9yIHNpZ24gaW46IGZvY3VzIG9uIGFcbiAgIG1lbWJlciBmb3JtLCBhIFBvcnRhbCBsaW5rLCBvciAjL3BvcnRhbCBpbiB0aGUgYWRkcmVzcy4gKi9cblxuY29uc3QgU0lURV9LRVkgPSAnMHg0QUFBQUFBR3ZrUkdLNkNHZzNnQzFUJ1xuY29uc3QgU0NSSVBUID0gJ2h0dHBzOi8vY2hhbGxlbmdlcy5jbG91ZGZsYXJlLmNvbS90dXJuc3RpbGUvdjAvYXBpLmpzP3JlbmRlcj1leHBsaWNpdCdcbmNvbnN0IFNUT1JFID0gJ2NmLWNsZWFyYW5jZS1hdCdcbmNvbnN0IEZSRVNIX01TID0gMjAgKiA2MCAqIDYwICogMTAwMCAvLyB0aGUgem9uZSBrZWVwcyBjbGVhcmFuY2UgZm9yIDI0IGhcblxubGV0IHBlbmRpbmdcblxuY29uc3QgaXNGcmVzaCA9ICgpID0+IHtcbiAgdHJ5IHtcbiAgICByZXR1cm4gRGF0ZS5ub3coKSAtIE51bWJlcih3aW5kb3cubG9jYWxTdG9yYWdlLmdldEl0ZW0oU1RPUkUpIHx8IDApIDwgRlJFU0hfTVNcbiAgfSBjYXRjaCAoZSkge1xuICAgIHJldHVybiBmYWxzZVxuICB9XG59XG5cbmNvbnN0IGxvYWRTY3JpcHQgPSAoKSA9PiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gIGlmICh3aW5kb3cudHVybnN0aWxlKSByZXR1cm4gcmVzb2x2ZSh3aW5kb3cudHVybnN0aWxlKVxuICBjb25zdCBzY3JpcHQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzY3JpcHQnKVxuICBzY3JpcHQuc3JjID0gU0NSSVBUXG4gIHNjcmlwdC5hc3luYyA9IHRydWVcbiAgc2NyaXB0Lm9ubG9hZCA9ICgpID0+IHJlc29sdmUod2luZG93LnR1cm5zdGlsZSlcbiAgc2NyaXB0Lm9uZXJyb3IgPSByZWplY3RcbiAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzY3JpcHQpXG59KVxuXG4vLyBSZXNvbHZlcyB3aGVuIHRoZSBjbGVhcmFuY2UgY29va2llIGlzIHNldCAob3IgcmlnaHQgYXdheSBpZiBpdCdzIGZyZXNoKS5cbi8vIE5ldmVyIHJlamVjdHM6IGlmIFR1cm5zdGlsZSBjYW4ndCBsb2FkLCB0aGUgZm9ybSBzdGlsbCB0cmllcyB0byBzZW5kLlxuZXhwb3J0IGNvbnN0IGVuc3VyZUNsZWFyYW5jZSA9ICgpID0+IHtcbiAgaWYgKGlzRnJlc2goKSkgcmV0dXJuIFByb21pc2UucmVzb2x2ZSgpXG4gIGlmIChwZW5kaW5nKSByZXR1cm4gcGVuZGluZ1xuXG4gIHBlbmRpbmcgPSBsb2FkU2NyaXB0KCkudGhlbih0dXJuc3RpbGUgPT4gbmV3IFByb21pc2UocmVzb2x2ZSA9PiB7XG4gICAgY29uc3QgYm94ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2JylcbiAgICBib3guaGlkZGVuID0gdHJ1ZVxuICAgIGRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQoYm94KVxuICAgIGNvbnN0IGRvbmUgPSBvayA9PiB7XG4gICAgICBpZiAob2spIHtcbiAgICAgICAgdHJ5IHsgd2luZG93LmxvY2FsU3RvcmFnZS5zZXRJdGVtKFNUT1JFLCBTdHJpbmcoRGF0ZS5ub3coKSkpIH0gY2F0Y2ggKGUpIHt9XG4gICAgICB9XG4gICAgICBib3gucmVtb3ZlKClcbiAgICAgIHBlbmRpbmcgPSBudWxsXG4gICAgICByZXNvbHZlKClcbiAgICB9XG4gICAgdHVybnN0aWxlLnJlbmRlcihib3gsIHtcbiAgICAgIHNpdGVrZXk6IFNJVEVfS0VZLFxuICAgICAgY2FsbGJhY2s6ICgpID0+IGRvbmUodHJ1ZSksXG4gICAgICAnZXJyb3ItY2FsbGJhY2snOiAoKSA9PiBkb25lKGZhbHNlKSxcbiAgICAgICd0aW1lb3V0LWNhbGxiYWNrJzogKCkgPT4gZG9uZShmYWxzZSlcbiAgICB9KVxuICB9KSkuY2F0Y2goKCkgPT4geyBwZW5kaW5nID0gbnVsbCB9KVxuXG4gIHJldHVybiBwZW5kaW5nXG59XG5cbmV4cG9ydCBjb25zdCBpbml0VHVybnN0aWxlID0gKCkgPT4ge1xuICBjb25zdCB3YXJtID0gKCkgPT4geyBlbnN1cmVDbGVhcmFuY2UoKSB9XG4gIGNvbnN0IG1lbWJlckZpZWxkID0gZWwgPT4gZWwuY2xvc2VzdCAmJiBlbC5jbG9zZXN0KCdmb3JtW2RhdGEtbWVtYmVycy1mb3JtXScpXG5cbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignZm9jdXNpbicsIGV2ZW50ID0+IHsgaWYgKG1lbWJlckZpZWxkKGV2ZW50LnRhcmdldCkpIHdhcm0oKSB9KVxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIGV2ZW50ID0+IHtcbiAgICBpZiAobWVtYmVyRmllbGQoZXZlbnQudGFyZ2V0KSB8fCAoZXZlbnQudGFyZ2V0LmNsb3Nlc3QgJiYgZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXBvcnRhbF0sIFtkYXRhLXN1YnNjcmliZS1vcGVuXSwgYVtocmVmKj1cIiMvcG9ydGFsXCJdJykpKSB3YXJtKClcbiAgfSlcbiAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2hhc2hjaGFuZ2UnLCAoKSA9PiB7IGlmICh3aW5kb3cubG9jYXRpb24uaGFzaC5zdGFydHNXaXRoKCcjL3BvcnRhbCcpKSB3YXJtKCkgfSlcbiAgaWYgKHdpbmRvdy5sb2NhdGlvbi5oYXNoLnN0YXJ0c1dpdGgoJyMvcG9ydGFsJykpIHdhcm0oKVxuXG4gIC8vIEEgZm9ybSBzZW50IGJlZm9yZSB0aGUgY29va2llIGlzIHJlYWR5IHdhaXRzIGZvciBpdCwgdGhlbiBnb2VzIGFnYWluLlxuICAvLyBSZWdpc3RlcmVkIGFmdGVyIHRoZSBzdWJzY3JpYmUgY2hlY2ssIHNvIGEgd3JvbmcgYWRkcmVzcyBzdG9wcyBmaXJzdC5cbiAgY29uc3QgcmVsZWFzZWQgPSBuZXcgV2Vha1NldCgpXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3N1Ym1pdCcsIGV2ZW50ID0+IHtcbiAgICBjb25zdCBmb3JtID0gbWVtYmVyRmllbGQoZXZlbnQudGFyZ2V0KVxuICAgIGlmICghZm9ybSB8fCBldmVudC5kZWZhdWx0UHJldmVudGVkIHx8IGlzRnJlc2goKSkgcmV0dXJuXG4gICAgaWYgKHJlbGVhc2VkLmhhcyhmb3JtKSkge1xuICAgICAgcmVsZWFzZWQuZGVsZXRlKGZvcm0pXG4gICAgICByZXR1cm5cbiAgICB9XG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgIGV2ZW50LnN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbigpXG4gICAgZW5zdXJlQ2xlYXJhbmNlKCkudGhlbigoKSA9PiB7XG4gICAgICByZWxlYXNlZC5hZGQoZm9ybSlcbiAgICAgIGZvcm0ucmVxdWVzdFN1Ym1pdCgpXG4gICAgfSlcbiAgfSwgdHJ1ZSlcbn1cbiIsImV4cG9ydCBkZWZhdWx0IChzZWxlY3RvciwgcGFyZW50ID0gZG9jdW1lbnQpID0+IEFycmF5LnByb3RvdHlwZS5zbGljZS5jYWxsKHBhcmVudC5xdWVyeVNlbGVjdG9yQWxsKHNlbGVjdG9yKSwgMClcbiIsImltcG9ydCB7IGluaXRIb3Jpem9udGFsQ2Fyb3VzZWwgfSBmcm9tICcuL2hvcml6b250YWwtY2Fyb3VzZWwnXG5cbmNvbnN0IGlzVmlkZW9DYXJkID0gZWxlbWVudCA9PiBlbGVtZW50ICYmIGVsZW1lbnQubWF0Y2hlcyAmJiBlbGVtZW50Lm1hdGNoZXMoJ2ZpZ3VyZS5rZy12aWRlby1jYXJkJylcblxuLy8gQSBnYWxsZXJ5IGluIEdob3N0IGhvbGRzIG9ubHkgcGljdHVyZXMuIEEgdmlkZW8gY2FyZCBwbGFjZWQgcmlnaHQgYmVmb3JlIG9yXG4vLyByaWdodCBhZnRlciBhIGdhbGxlcnkgYmVjb21lcyBvbmUgb2YgaXRzIHNsaWRlczogdGhlIGZpcnN0IG9yIHRoZSBsYXN0LlxuLy8gVGhlIHNsaWRlIGlzIGEgcGxhaW4gPHZpZGVvIGNvbnRyb2xzPiByYXRoZXIgdGhhbiBHaG9zdCdzIHBsYXllciwgYmVjYXVzZSB0aGVcbi8vIG5vdGVzIGZlZWQgY29waWVzIGdhbGxlcmllcyB3aXRoIGNsb25lTm9kZSwgd2hpY2ggbG9zZXMgdGhlIHBsYXllcidzIHNjcmlwdC5cbmNvbnN0IGNyZWF0ZVZpZGVvU2xpZGUgPSBjYXJkID0+IHtcbiAgY29uc3Qgc291cmNlID0gY2FyZC5xdWVyeVNlbGVjdG9yKCd2aWRlbycpXG4gIGlmICghc291cmNlIHx8ICFzb3VyY2UuZ2V0QXR0cmlidXRlKCdzcmMnKSkgcmV0dXJuIG51bGxcblxuICBjb25zdCB3aWR0aCA9IE51bWJlcihzb3VyY2UuZ2V0QXR0cmlidXRlKCd3aWR0aCcpKSB8fCAxNlxuICBjb25zdCBoZWlnaHQgPSBOdW1iZXIoc291cmNlLmdldEF0dHJpYnV0ZSgnaGVpZ2h0JykpIHx8IDlcbiAgY29uc3QgcG9zdGVyID0gY2FyZC5nZXRBdHRyaWJ1dGUoJ2RhdGEta2ctY3VzdG9tLXRodW1ibmFpbCcpIHx8IGNhcmQuZ2V0QXR0cmlidXRlKCdkYXRhLWtnLXRodW1ibmFpbCcpXG4gIGNvbnN0IHNsaWRlID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2JylcbiAgY29uc3QgdmlkZW8gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd2aWRlbycpXG5cbiAgc2xpZGUuY2xhc3NOYW1lID0gJ2tnLWdhbGxlcnktaW1hZ2Uga2ctZ2FsbGVyeS12aWRlbydcbiAgc2xpZGUuc3R5bGUuZmxleCA9IGAke3dpZHRoIC8gaGVpZ2h0fSAxIDAlYFxuXG4gIHZpZGVvLnNyYyA9IHNvdXJjZS5nZXRBdHRyaWJ1dGUoJ3NyYycpXG4gIHZpZGVvLnNldEF0dHJpYnV0ZSgnd2lkdGgnLCB3aWR0aClcbiAgdmlkZW8uc2V0QXR0cmlidXRlKCdoZWlnaHQnLCBoZWlnaHQpXG4gIHZpZGVvLnNldEF0dHJpYnV0ZSgncGxheXNpbmxpbmUnLCAnJylcbiAgdmlkZW8uc2V0QXR0cmlidXRlKCdwcmVsb2FkJywgJ21ldGFkYXRhJylcbiAgdmlkZW8uY29udHJvbHMgPSB0cnVlXG4gIGlmIChwb3N0ZXIpIHZpZGVvLnBvc3RlciA9IHBvc3RlclxuICBpZiAoc291cmNlLmhhc0F0dHJpYnV0ZSgnbG9vcCcpKSB7XG4gICAgdmlkZW8ubG9vcCA9IHRydWVcbiAgICB2aWRlby5tdXRlZCA9IHRydWVcbiAgICB2aWRlby5hdXRvcGxheSA9IHRydWVcbiAgICB2aWRlby5zZXRBdHRyaWJ1dGUoJ211dGVkJywgJycpXG4gICAgdmlkZW8uc2V0QXR0cmlidXRlKCdhdXRvcGxheScsICcnKVxuICB9XG5cbiAgc2xpZGUuYXBwZW5kQ2hpbGQodmlkZW8pXG4gIHJldHVybiBzbGlkZVxufVxuXG5jb25zdCBhZGphY2VudFZpZGVvQ2FyZHMgPSAoZ2FsbGVyeSwgZGlyZWN0aW9uKSA9PiB7XG4gIGNvbnN0IGNhcmRzID0gW11cbiAgbGV0IHNpYmxpbmcgPSBnYWxsZXJ5W2RpcmVjdGlvbl1cblxuICB3aGlsZSAoaXNWaWRlb0NhcmQoc2libGluZykpIHtcbiAgICBjYXJkcy5wdXNoKHNpYmxpbmcpXG4gICAgc2libGluZyA9IHNpYmxpbmdbZGlyZWN0aW9uXVxuICB9XG5cbiAgcmV0dXJuIGNhcmRzXG59XG5cbmV4cG9ydCBjb25zdCBtZXJnZVZpZGVvc0ludG9HYWxsZXJpZXMgPSByb290ID0+IHtcbiAgcm9vdC5xdWVyeVNlbGVjdG9yQWxsKCcua2ctZ2FsbGVyeS1jYXJkJykuZm9yRWFjaChnYWxsZXJ5ID0+IHtcbiAgICBjb25zdCByb3dzID0gZ2FsbGVyeS5xdWVyeVNlbGVjdG9yQWxsKCcua2ctZ2FsbGVyeS1yb3cnKVxuICAgIGlmICghcm93cy5sZW5ndGgpIHJldHVyblxuXG4gICAgY29uc3QgZmlyc3RSb3cgPSByb3dzWzBdXG4gICAgY29uc3QgbGFzdFJvdyA9IHJvd3Nbcm93cy5sZW5ndGggLSAxXVxuXG4gICAgY29uc3QgdmlkZW9zQmVmb3JlID0gYWRqYWNlbnRWaWRlb0NhcmRzKGdhbGxlcnksICdwcmV2aW91c0VsZW1lbnRTaWJsaW5nJylcblxuICAgIHZpZGVvc0JlZm9yZS5mb3JFYWNoKGNhcmQgPT4ge1xuICAgICAgY29uc3Qgc2xpZGUgPSBjcmVhdGVWaWRlb1NsaWRlKGNhcmQpXG4gICAgICBpZiAoIXNsaWRlKSByZXR1cm5cbiAgICAgIGZpcnN0Um93Lmluc2VydEJlZm9yZShzbGlkZSwgZmlyc3RSb3cuZmlyc3RDaGlsZClcbiAgICAgIGNhcmQucmVtb3ZlKClcbiAgICB9KVxuXG4gICAgLy8gU2Nyb2xsIHNuYXBwaW5nIGtlZXBzIHRoZSBzbGlkZSBpdCBsYXN0IHNuYXBwZWQgdG8sIHNvIGEgc2xpZGUgYWRkZWQgaW5cbiAgICAvLyBmcm9udCB3b3VsZCBvcGVuIHRoZSBjYXJvdXNlbCBvbiB0aGUgc2Vjb25kIGl0ZW0uXG4gICAgY29uc3QgY29udGFpbmVyID0gZ2FsbGVyeS5xdWVyeVNlbGVjdG9yKCcua2ctZ2FsbGVyeS1jb250YWluZXInKVxuICAgIGlmICh2aWRlb3NCZWZvcmUubGVuZ3RoICYmIGNvbnRhaW5lcikgY29udGFpbmVyLnNjcm9sbExlZnQgPSAwXG5cbiAgICBhZGphY2VudFZpZGVvQ2FyZHMoZ2FsbGVyeSwgJ25leHRFbGVtZW50U2libGluZycpLmZvckVhY2goY2FyZCA9PiB7XG4gICAgICBjb25zdCBzbGlkZSA9IGNyZWF0ZVZpZGVvU2xpZGUoY2FyZClcbiAgICAgIGlmICghc2xpZGUpIHJldHVyblxuICAgICAgbGFzdFJvdy5hcHBlbmRDaGlsZChzbGlkZSlcbiAgICAgIGNhcmQucmVtb3ZlKClcbiAgICB9KVxuICB9KVxufVxuXG5jb25zdCBzZXRHYWxsZXJ5SW1hZ2VTaXplcyA9IHJvb3QgPT4ge1xuICByb290LnF1ZXJ5U2VsZWN0b3JBbGwoJy5rZy1nYWxsZXJ5LWltYWdlID4gaW1nLCAua2ctZ2FsbGVyeS12aWRlbyA+IHZpZGVvJykuZm9yRWFjaChpbWFnZSA9PiB7XG4gICAgY29uc3QgY29udGFpbmVyID0gaW1hZ2UuY2xvc2VzdCgnLmtnLWdhbGxlcnktaW1hZ2UnKVxuICAgIGNvbnN0IHdpZHRoID0gTnVtYmVyKGltYWdlLmdldEF0dHJpYnV0ZSgnd2lkdGgnKSlcbiAgICBjb25zdCBoZWlnaHQgPSBOdW1iZXIoaW1hZ2UuZ2V0QXR0cmlidXRlKCdoZWlnaHQnKSlcbiAgICBjb25zdCBnYWxsZXJ5SGVpZ2h0ID0gaW1hZ2UuY2xvc2VzdCgnLnN0b3J5LW5vdGUtZ2FsbGVyeScpID8gMjAgOiAyNVxuXG4gICAgaWYgKCFjb250YWluZXIgfHwgIXdpZHRoIHx8ICFoZWlnaHQpIHJldHVyblxuXG4gICAgY29udGFpbmVyLnN0eWxlLnNldFByb3BlcnR5KCctLWdhbGxlcnktaW1hZ2Utd2lkdGgnLCBgJHtnYWxsZXJ5SGVpZ2h0ICogd2lkdGggLyBoZWlnaHR9cmVtYClcbiAgICBjb250YWluZXIuc3R5bGUuc2V0UHJvcGVydHkoJy0tZ2FsbGVyeS1pbWFnZS1yYXRpbycsIGAke3dpZHRofSAvICR7aGVpZ2h0fWApXG5cbiAgICBpZiAoaGVpZ2h0ID4gd2lkdGgpIHtcbiAgICAgIGNvbnRhaW5lci5jbGFzc0xpc3QuYWRkKCdpcy1wb3J0cmFpdCcpXG4gICAgfVxuICB9KVxuXG4gIHJvb3QucXVlcnlTZWxlY3RvckFsbCgnLmtnLWdhbGxlcnktcm93JykuZm9yRWFjaChyb3cgPT4ge1xuICAgIGNvbnN0IGltYWdlcyA9IEFycmF5LmZyb20ocm93LnF1ZXJ5U2VsZWN0b3JBbGwoJy5rZy1nYWxsZXJ5LWltYWdlJykpXG5cbiAgICBpZiAoaW1hZ2VzLmxlbmd0aCAmJiBpbWFnZXMuZXZlcnkoaW1hZ2UgPT4gaW1hZ2UuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1wb3J0cmFpdCcpKSkge1xuICAgICAgcm93LmNsYXNzTGlzdC5hZGQoJ2lzLXBvcnRyYWl0LXJvdycpXG4gICAgfVxuICB9KVxufVxuXG5jb25zdCBpbml0R2FsbGVyeVBhZ2luYXRpb24gPSByb290ID0+IHtcbiAgcm9vdC5xdWVyeVNlbGVjdG9yQWxsKCcua2ctZ2FsbGVyeS1jb250YWluZXInKS5mb3JFYWNoKGdhbGxlcnkgPT4ge1xuICAgIGlmIChnYWxsZXJ5LmRhdGFzZXQuaG9yaXpvbnRhbENhcm91c2VsSW5pdGlhbGl6ZWQgPT09ICd0cnVlJykgcmV0dXJuXG5cbiAgICBjb25zdCBpbWFnZXMgPSBBcnJheS5mcm9tKGdhbGxlcnkucXVlcnlTZWxlY3RvckFsbCgnLmtnLWdhbGxlcnktaW1hZ2UnKSlcbiAgICBpZiAoaW1hZ2VzLmxlbmd0aCA8IDIpIHJldHVyblxuXG4gICAgY29uc3QgcGFnaW5hdGlvbiA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpXG5cbiAgICBwYWdpbmF0aW9uLmNsYXNzTmFtZSA9ICdrZy1nYWxsZXJ5LXBhZ2luYXRpb24nXG4gICAgcGFnaW5hdGlvbi5zZXRBdHRyaWJ1dGUoJ2FyaWEtbGl2ZScsICdwb2xpdGUnKVxuICAgIHBhZ2luYXRpb24uc2V0QXR0cmlidXRlKCdyb2xlJywgJ3N0YXR1cycpXG4gICAgZ2FsbGVyeS5pbnNlcnRBZGphY2VudEVsZW1lbnQoJ2FmdGVyZW5kJywgcGFnaW5hdGlvbilcblxuICAgIGluaXRIb3Jpem9udGFsQ2Fyb3VzZWwoe1xuICAgICAgY2Fyb3VzZWw6IGdhbGxlcnksXG4gICAgICBpdGVtczogaW1hZ2VzLFxuICAgICAgcGFnaW5hdGlvbixcbiAgICAgIGRvdENsYXNzTmFtZTogJ2tnLWdhbGxlcnktcGFnaW5hdGlvbi1kb3QnXG4gICAgfSlcbiAgfSlcbn1cblxuLy8gQSB2aWRlbyBrZWVwcyBwbGF5aW5nIHdpdGggaXRzIHNvdW5kIGFmdGVyIGl0IHNsaWRlcyBvdXQgb2YgdmlldzsgcGF1c2UgaXQuXG5jb25zdCBwYXVzZUhpZGRlblZpZGVvcyA9IHJvb3QgPT4ge1xuICBpZiAoISgnSW50ZXJzZWN0aW9uT2JzZXJ2ZXInIGluIHdpbmRvdykpIHJldHVyblxuXG4gIHJvb3QucXVlcnlTZWxlY3RvckFsbCgnLmtnLWdhbGxlcnktdmlkZW8gPiB2aWRlbycpLmZvckVhY2godmlkZW8gPT4ge1xuICAgIGlmICh2aWRlby5kYXRhc2V0LnBhdXNlV2hlbkhpZGRlbiA9PT0gJ3RydWUnIHx8IHZpZGVvLmxvb3ApIHJldHVyblxuICAgIHZpZGVvLmRhdGFzZXQucGF1c2VXaGVuSGlkZGVuID0gJ3RydWUnXG5cbiAgICBuZXcgd2luZG93LkludGVyc2VjdGlvbk9ic2VydmVyKGVudHJpZXMgPT4ge1xuICAgICAgZW50cmllcy5mb3JFYWNoKGVudHJ5ID0+IHtcbiAgICAgICAgaWYgKCFlbnRyeS5pc0ludGVyc2VjdGluZyAmJiAhdmlkZW8ucGF1c2VkKSB2aWRlby5wYXVzZSgpXG4gICAgICB9KVxuICAgIH0sIHsgdGhyZXNob2xkOiAwLjI1IH0pLm9ic2VydmUodmlkZW8pXG4gIH0pXG59XG5cbmV4cG9ydCBjb25zdCBpbml0R2FsbGVyeUNhcmRzID0gcm9vdCA9PiB7XG4gIG1lcmdlVmlkZW9zSW50b0dhbGxlcmllcyhyb290KVxuICBzZXRHYWxsZXJ5SW1hZ2VTaXplcyhyb290KVxuICBwYXVzZUhpZGRlblZpZGVvcyhyb290KVxuICBpbml0R2FsbGVyeVBhZ2luYXRpb24ocm9vdClcbn1cbiIsImNvbnN0IGdldFZpc2libGVJdGVtSW5kZXggPSAoY2Fyb3VzZWwsIGl0ZW1zKSA9PiB7XG4gIGNvbnN0IGNhcm91c2VsUmVjdCA9IGNhcm91c2VsLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpXG4gIGxldCBncmVhdGVzdFZpc2liaWxpdHkgPSAtMVxuICBsZXQgdmlzaWJsZUluZGV4ID0gMFxuXG4gIGl0ZW1zLmZvckVhY2goKGl0ZW0sIGluZGV4KSA9PiB7XG4gICAgY29uc3QgaXRlbVJlY3QgPSBpdGVtLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpXG4gICAgY29uc3QgdmlzaWJsZVdpZHRoID0gTWF0aC5tYXgoXG4gICAgICAwLFxuICAgICAgTWF0aC5taW4oaXRlbVJlY3QucmlnaHQsIGNhcm91c2VsUmVjdC5yaWdodCkgLVxuICAgICAgICBNYXRoLm1heChpdGVtUmVjdC5sZWZ0LCBjYXJvdXNlbFJlY3QubGVmdClcbiAgICApXG4gICAgY29uc3QgdmlzaWJpbGl0eSA9IHZpc2libGVXaWR0aCAvIE1hdGgubWluKGl0ZW1SZWN0LndpZHRoLCBjYXJvdXNlbFJlY3Qud2lkdGgpXG5cbiAgICBpZiAodmlzaWJpbGl0eSA+IGdyZWF0ZXN0VmlzaWJpbGl0eSkge1xuICAgICAgZ3JlYXRlc3RWaXNpYmlsaXR5ID0gdmlzaWJpbGl0eVxuICAgICAgdmlzaWJsZUluZGV4ID0gaW5kZXhcbiAgICB9XG4gIH0pXG5cbiAgY29uc3QgcmVtYWluaW5nU2Nyb2xsID0gY2Fyb3VzZWwuc2Nyb2xsV2lkdGggLSBjYXJvdXNlbC5jbGllbnRXaWR0aCAtIGNhcm91c2VsLnNjcm9sbExlZnRcblxuICBpZiAoY2Fyb3VzZWwuc2Nyb2xsTGVmdCA8PSAxKSByZXR1cm4gMFxuICBpZiAocmVtYWluaW5nU2Nyb2xsIDw9IDEpIHJldHVybiBpdGVtcy5sZW5ndGggLSAxXG5cbiAgcmV0dXJuIHZpc2libGVJbmRleFxufVxuXG4vLyBUaGUgYnJvd3NlcidzIHZpZGVvIGNvbnRyb2xzIHNpdCBpbiBhIHN0cmlwIGFsb25nIHRoZSBib3R0b20gb2YgdGhlIHZpZGVvIGFuZFxuLy8gc2Vla2luZyB0aGVyZSBpcyBhIGRyYWcgdG9vLCBzbyBhIGRyYWcgc3RhcnRpbmcgdGhlcmUgYmVsb25ncyB0byB0aGUgcGxheWVyLlxuLy8gQW55d2hlcmUgZWxzZSBvbiBhIHZpZGVvIHRoZSBkcmFnIHNjcm9sbHMgdGhlIGNhcm91c2VsOyBhIHBsYWluIGNsaWNrICh1bmRlclxuLy8gdGhlIGRyYWcgdGhyZXNob2xkKSBzdGlsbCByZWFjaGVzIHRoZSB2aWRlbyBhbmQgcGxheXMgb3IgcGF1c2VzIGl0LlxuY29uc3QgTUVESUFfQ09OVFJPTFNfSEVJR0hUID0gNTZcblxuY29uc3QgaXNPbk1lZGlhQ29udHJvbHMgPSBldmVudCA9PiB7XG4gIGNvbnN0IHRhcmdldCA9IGV2ZW50LnRhcmdldFxuICBpZiAodGFyZ2V0LmNsb3Nlc3QoJ2lucHV0LCBidXR0b24sIHNlbGVjdCcpKSByZXR1cm4gdHJ1ZVxuICBpZiAodGFyZ2V0LnRhZ05hbWUgIT09ICdWSURFTycgfHwgIXRhcmdldC5jb250cm9scykgcmV0dXJuIGZhbHNlXG5cbiAgcmV0dXJuIGV2ZW50LmNsaWVudFkgPiB0YXJnZXQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCkuYm90dG9tIC0gTUVESUFfQ09OVFJPTFNfSEVJR0hUXG59XG5cbmNvbnN0IGluaXRDYXJvdXNlbERyYWcgPSBjYXJvdXNlbCA9PiB7XG4gIGxldCBwb2ludGVySWRcbiAgbGV0IHN0YXJ0WCA9IDBcbiAgbGV0IHN0YXJ0U2Nyb2xsTGVmdCA9IDBcbiAgbGV0IGlzRHJhZ2dpbmcgPSBmYWxzZVxuICBsZXQgc3VwcHJlc3NDbGljayA9IGZhbHNlXG5cbiAgY29uc3QgZmluaXNoRHJhZyA9ICgpID0+IHtcbiAgICBpZiAocG9pbnRlcklkID09PSB1bmRlZmluZWQpIHJldHVyblxuXG4gICAgaWYgKGNhcm91c2VsLmhhc1BvaW50ZXJDYXB0dXJlKHBvaW50ZXJJZCkpIHtcbiAgICAgIGNhcm91c2VsLnJlbGVhc2VQb2ludGVyQ2FwdHVyZShwb2ludGVySWQpXG4gICAgfVxuXG4gICAgc3VwcHJlc3NDbGljayA9IGlzRHJhZ2dpbmdcbiAgICBwb2ludGVySWQgPSB1bmRlZmluZWRcbiAgICBpc0RyYWdnaW5nID0gZmFsc2VcbiAgICBjYXJvdXNlbC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1kcmFnZ2luZycpXG5cbiAgICB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBzdXBwcmVzc0NsaWNrID0gZmFsc2VcbiAgICB9LCAwKVxuICB9XG5cbiAgY2Fyb3VzZWwuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmRvd24nLCBldmVudCA9PiB7XG4gICAgaWYgKGV2ZW50LnBvaW50ZXJUeXBlICE9PSAnbW91c2UnIHx8IGV2ZW50LmJ1dHRvbiAhPT0gMCkgcmV0dXJuXG4gICAgaWYgKGlzT25NZWRpYUNvbnRyb2xzKGV2ZW50KSkgcmV0dXJuXG4gICAgaWYgKGNhcm91c2VsLnNjcm9sbFdpZHRoIDw9IGNhcm91c2VsLmNsaWVudFdpZHRoICsgMSkgcmV0dXJuXG5cbiAgICBwb2ludGVySWQgPSBldmVudC5wb2ludGVySWRcbiAgICBzdGFydFggPSBldmVudC5jbGllbnRYXG4gICAgc3RhcnRTY3JvbGxMZWZ0ID0gY2Fyb3VzZWwuc2Nyb2xsTGVmdFxuICB9KVxuXG4gIGNhcm91c2VsLmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJtb3ZlJywgZXZlbnQgPT4ge1xuICAgIGlmIChldmVudC5wb2ludGVySWQgIT09IHBvaW50ZXJJZCkgcmV0dXJuXG5cbiAgICBjb25zdCBkaXN0YW5jZSA9IGV2ZW50LmNsaWVudFggLSBzdGFydFhcblxuICAgIGlmICghaXNEcmFnZ2luZyAmJiBNYXRoLmFicyhkaXN0YW5jZSkgPCA1KSByZXR1cm5cblxuICAgIGlmICghaXNEcmFnZ2luZykge1xuICAgICAgY2Fyb3VzZWwuc2V0UG9pbnRlckNhcHR1cmUocG9pbnRlcklkKVxuICAgIH1cblxuICAgIGlzRHJhZ2dpbmcgPSB0cnVlXG4gICAgY2Fyb3VzZWwuY2xhc3NMaXN0LmFkZCgnaXMtZHJhZ2dpbmcnKVxuICAgIGNhcm91c2VsLnNjcm9sbExlZnQgPSBzdGFydFNjcm9sbExlZnQgLSBkaXN0YW5jZVxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgfSlcblxuICBjYXJvdXNlbC5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVydXAnLCBmaW5pc2hEcmFnKVxuICBjYXJvdXNlbC5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyY2FuY2VsJywgZmluaXNoRHJhZylcbiAgY2Fyb3VzZWwuYWRkRXZlbnRMaXN0ZW5lcignZHJhZ3N0YXJ0JywgZXZlbnQgPT4ge1xuICAgIGlmIChwb2ludGVySWQgIT09IHVuZGVmaW5lZCkgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICB9KVxuICBjYXJvdXNlbC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICBpZiAoIXN1cHByZXNzQ2xpY2spIHJldHVyblxuXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgIGV2ZW50LnN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbigpXG4gIH0sIHRydWUpXG59XG5cbmV4cG9ydCBjb25zdCBpbml0SG9yaXpvbnRhbENhcm91c2VsID0gKHtcbiAgY2Fyb3VzZWwsXG4gIGl0ZW1zLFxuICBwYWdpbmF0aW9uLFxuICBkb3RDbGFzc05hbWUsXG4gIHByZXZpb3VzQnV0dG9uLFxuICBuZXh0QnV0dG9uXG59KSA9PiB7XG4gIGlmICghY2Fyb3VzZWwgfHwgY2Fyb3VzZWwuZGF0YXNldC5ob3Jpem9udGFsQ2Fyb3VzZWxJbml0aWFsaXplZCA9PT0gJ3RydWUnKSByZXR1cm5cblxuICBjYXJvdXNlbC5kYXRhc2V0Lmhvcml6b250YWxDYXJvdXNlbEluaXRpYWxpemVkID0gJ3RydWUnXG5cbiAgaWYgKGl0ZW1zLmxlbmd0aCA8IDIpIHtcbiAgICBpZiAocGFnaW5hdGlvbikgcGFnaW5hdGlvbi5oaWRkZW4gPSB0cnVlXG4gICAgaWYgKHByZXZpb3VzQnV0dG9uKSBwcmV2aW91c0J1dHRvbi5oaWRkZW4gPSB0cnVlXG4gICAgaWYgKG5leHRCdXR0b24pIG5leHRCdXR0b24uaGlkZGVuID0gdHJ1ZVxuICAgIHJldHVyblxuICB9XG5cbiAgY29uc3QgZG90cyA9IHBhZ2luYXRpb25cbiAgICA/IGl0ZW1zLm1hcCgoKSA9PiB7XG4gICAgICBjb25zdCBkb3QgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJylcblxuICAgICAgZG90LmNsYXNzTmFtZSA9IGRvdENsYXNzTmFtZVxuICAgICAgZG90LnNldEF0dHJpYnV0ZSgnYXJpYS1oaWRkZW4nLCAndHJ1ZScpXG4gICAgICBwYWdpbmF0aW9uLmFwcGVuZENoaWxkKGRvdClcblxuICAgICAgcmV0dXJuIGRvdFxuICAgIH0pXG4gICAgOiBbXVxuICBsZXQgYWN0aXZlSW5kZXggPSAtMVxuICBsZXQgYW5pbWF0aW9uRnJhbWVcbiAgbGV0IHNjcm9sbGluZ1RpbWVvdXRcblxuICBjb25zdCB1cGRhdGVDYXJvdXNlbCA9ICgpID0+IHtcbiAgICAvLyBDZW50cmVkIHNsaWRlcyBzdGlsbCBvdmVyZmxvdyB0byB0aGUgcmlnaHQgb25jZSB0aGV5IHN0b3AgZml0dGluZywgc29cbiAgICAvLyB0aGUgbWVhc3VyZW1lbnQgaG9sZHMgd2l0aCAuaXMtc3RhdGljIG9uLlxuICAgIGNvbnN0IGhhc092ZXJmbG93ID0gY2Fyb3VzZWwuc2Nyb2xsV2lkdGggPiBjYXJvdXNlbC5jbGllbnRXaWR0aCArIDFcbiAgICAvLyBXaGVuIGV2ZXJ5IHNsaWRlIGZpdHMgdGhlcmUgaXMgbm90aGluZyB0byBzd2lwZTogbm8gZG90cywgYW5kIHRoZSBzbGlkZXNcbiAgICAvLyBzaXQgaW4gdGhlIG1pZGRsZSBpbnN0ZWFkIG9mIGh1Z2dpbmcgdGhlIGxlZnQgZWRnZS5cbiAgICBjYXJvdXNlbC5jbGFzc0xpc3QudG9nZ2xlKCdpcy1zdGF0aWMnLCAhaGFzT3ZlcmZsb3cpXG4gICAgY29uc3QgcmVtYWluaW5nU2Nyb2xsID0gY2Fyb3VzZWwuc2Nyb2xsV2lkdGggLSBjYXJvdXNlbC5jbGllbnRXaWR0aCAtIGNhcm91c2VsLnNjcm9sbExlZnRcbiAgICBjb25zdCB2aXNpYmxlSW5kZXggPSBnZXRWaXNpYmxlSXRlbUluZGV4KGNhcm91c2VsLCBpdGVtcylcblxuICAgIGlmICh2aXNpYmxlSW5kZXggIT09IGFjdGl2ZUluZGV4KSB7XG4gICAgICBpZiAoYWN0aXZlSW5kZXggPj0gMCAmJiBkb3RzLmxlbmd0aCkgZG90c1thY3RpdmVJbmRleF0uY2xhc3NMaXN0LnJlbW92ZSgnaXMtYWN0aXZlJylcblxuICAgICAgYWN0aXZlSW5kZXggPSB2aXNpYmxlSW5kZXhcblxuICAgICAgaWYgKGRvdHMubGVuZ3RoKSB7XG4gICAgICAgIGRvdHNbYWN0aXZlSW5kZXhdLmNsYXNzTGlzdC5hZGQoJ2lzLWFjdGl2ZScpXG4gICAgICAgIHBhZ2luYXRpb24uc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgYCR7YWN0aXZlSW5kZXggKyAxfSAvICR7aXRlbXMubGVuZ3RofWApXG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHBhZ2luYXRpb24pIHBhZ2luYXRpb24uaGlkZGVuID0gIWhhc092ZXJmbG93XG5cbiAgICBpZiAocHJldmlvdXNCdXR0b24pIHtcbiAgICAgIHByZXZpb3VzQnV0dG9uLmhpZGRlbiA9ICFoYXNPdmVyZmxvd1xuICAgICAgcHJldmlvdXNCdXR0b24uZGlzYWJsZWQgPSBjYXJvdXNlbC5zY3JvbGxMZWZ0IDw9IDFcbiAgICB9XG5cbiAgICBpZiAobmV4dEJ1dHRvbikge1xuICAgICAgbmV4dEJ1dHRvbi5oaWRkZW4gPSAhaGFzT3ZlcmZsb3dcbiAgICAgIG5leHRCdXR0b24uZGlzYWJsZWQgPSByZW1haW5pbmdTY3JvbGwgPD0gMVxuICAgIH1cblxuICAgIGFuaW1hdGlvbkZyYW1lID0gbnVsbFxuICB9XG5cbiAgY29uc3QgcmVxdWVzdFVwZGF0ZSA9ICgpID0+IHtcbiAgICBpZiAoYW5pbWF0aW9uRnJhbWUpIHJldHVyblxuXG4gICAgYW5pbWF0aW9uRnJhbWUgPSB3aW5kb3cucmVxdWVzdEFuaW1hdGlvbkZyYW1lKHVwZGF0ZUNhcm91c2VsKVxuICB9XG5cbiAgY29uc3Qgc2Nyb2xsQnlJdGVtID0gZGlyZWN0aW9uID0+IHtcbiAgICBjb25zdCBjYXJvdXNlbFN0eWxlcyA9IHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGNhcm91c2VsKVxuICAgIGNvbnN0IGl0ZW1XaWR0aCA9IGl0ZW1zWzBdLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpLndpZHRoXG4gICAgY29uc3QgZ2FwID0gTnVtYmVyLnBhcnNlRmxvYXQoY2Fyb3VzZWxTdHlsZXMuY29sdW1uR2FwIHx8IGNhcm91c2VsU3R5bGVzLmdhcCkgfHwgMFxuICAgIGNvbnN0IHJlZHVjZWRNb3Rpb24gPSB3aW5kb3cubWF0Y2hNZWRpYSgnKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246IHJlZHVjZSknKS5tYXRjaGVzXG5cbiAgICBjYXJvdXNlbC5zY3JvbGxCeSh7XG4gICAgICBsZWZ0OiBkaXJlY3Rpb24gKiAoaXRlbVdpZHRoICsgZ2FwKSxcbiAgICAgIGJlaGF2aW9yOiByZWR1Y2VkTW90aW9uID8gJ2F1dG8nIDogJ3Ntb290aCdcbiAgICB9KVxuICB9XG5cbiAgLy8gSXRlbXMgc2xpZGUgdW5kZXIgYSByZXN0aW5nIHBvaW50ZXIgd2hpbGUgdGhlIHRyYWNrIHNjcm9sbHMsIGFuZCB0aGVpclxuICAvLyBob3ZlciBzdHlsZXMgd291bGQgZmxhc2ggZnJvbSBvbmUgdG8gdGhlIG5leHQ6IHRoZSBjbGFzcyBsZXRzIENTUyBob2xkXG4gIC8vIHRoZW0gYmFjayB1bnRpbCB0aGUgdHJhY2sgaXMgc3RpbGwuXG4gIGNvbnN0IG1hcmtTY3JvbGxpbmcgPSAoKSA9PiB7XG4gICAgY2Fyb3VzZWwuY2xhc3NMaXN0LmFkZCgnaXMtc2Nyb2xsaW5nJylcbiAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHNjcm9sbGluZ1RpbWVvdXQpXG4gICAgc2Nyb2xsaW5nVGltZW91dCA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IGNhcm91c2VsLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXNjcm9sbGluZycpLCAxNTApXG4gIH1cblxuICBjYXJvdXNlbC5hZGRFdmVudExpc3RlbmVyKCdzY3JvbGwnLCAoKSA9PiB7XG4gICAgcmVxdWVzdFVwZGF0ZSgpXG4gICAgbWFya1Njcm9sbGluZygpXG4gIH0sIHsgcGFzc2l2ZTogdHJ1ZSB9KVxuICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigncmVzaXplJywgcmVxdWVzdFVwZGF0ZSlcblxuICBpZiAocHJldmlvdXNCdXR0b24pIHtcbiAgICBwcmV2aW91c0J1dHRvbi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHNjcm9sbEJ5SXRlbSgtMSkpXG4gIH1cblxuICBpZiAobmV4dEJ1dHRvbikge1xuICAgIG5leHRCdXR0b24uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiBzY3JvbGxCeUl0ZW0oMSkpXG4gIH1cblxuICBjYXJvdXNlbC5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgZXZlbnQgPT4ge1xuICAgIGlmIChldmVudC5rZXkgIT09ICdBcnJvd0xlZnQnICYmIGV2ZW50LmtleSAhPT0gJ0Fycm93UmlnaHQnKSByZXR1cm5cblxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICBzY3JvbGxCeUl0ZW0oZXZlbnQua2V5ID09PSAnQXJyb3dMZWZ0JyA/IC0xIDogMSlcbiAgfSlcblxuICBpbml0Q2Fyb3VzZWxEcmFnKGNhcm91c2VsKVxuICB1cGRhdGVDYXJvdXNlbCgpXG59XG4iLCIvLyBpT1Mga2VlcHMgcG9zaXRpb246Zml4ZWQgYW5jaG9yZWQgdG8gdGhlIGxheW91dCB2aWV3cG9ydCwgc28gYW4gb3BlblxuLy8ga2V5Ym9hcmQgd291bGQgb3RoZXJ3aXNlIHNpdCBvbiB0b3Agb2YgYSBib3R0b20gc2hlZXQuIFdoaWxlIHRoZSBzaGVldCBpc1xuLy8gb3BlbiB0aGlzIGhhbmRzIGl0IHRoZSBrZXlib2FyZCdzIGhlaWdodCBhbmQgdGhlIHJvb20gbGVmdCBhYm92ZSBpdCwgYXNcbi8vIC0tPG5hbWU+LWtleWJvYXJkLWluc2V0IGFuZCAtLTxuYW1lPi1hdmFpbGFibGUtaGVpZ2h0IG9uIGBlbGVtZW50YCwgcGx1c1xuLy8gLS08bmFtZT4tdmlld3BvcnQtdG9wOiBob3cgZmFyIHRoZSB2aXNpYmxlIGFyZWEgaGFzIGJlZW4gcGFubmVkIGRvd24uXG4vLyBXaGlsZSBhIGtleWJvYXJkIGlzIHVwIGBlbGVtZW50YCBhbHNvIGdldHMgW2RhdGEta2V5Ym9hcmRdLlxuLy8gUmV0dXJucyBhIGZ1bmN0aW9uIHRoYXQgc3RvcHMgdGhlIHRyYWNraW5nLlxuZXhwb3J0IGNvbnN0IHRyYWNrS2V5Ym9hcmRJbnNldCA9IChlbGVtZW50LCBuYW1lKSA9PiB7XG4gIGNvbnN0IHZpZXdwb3J0ID0gd2luZG93LnZpc3VhbFZpZXdwb3J0XG4gIGlmICghdmlld3BvcnQpIHJldHVybiAoKSA9PiB7fVxuXG4gIGNvbnN0IHN5bmMgPSAoKSA9PiB7XG4gICAgY29uc3QgaW5zZXQgPSBNYXRoLm1heCgwLCB3aW5kb3cuaW5uZXJIZWlnaHQgLSB2aWV3cG9ydC5oZWlnaHQgLSB2aWV3cG9ydC5vZmZzZXRUb3ApXG5cbiAgICBlbGVtZW50LnN0eWxlLnNldFByb3BlcnR5KGAtLSR7bmFtZX0ta2V5Ym9hcmQtaW5zZXRgLCBgJHtpbnNldH1weGApXG4gICAgZWxlbWVudC5zdHlsZS5zZXRQcm9wZXJ0eShgLS0ke25hbWV9LWF2YWlsYWJsZS1oZWlnaHRgLCBgJHt2aWV3cG9ydC5oZWlnaHQgLSAzMn1weGApXG4gICAgZWxlbWVudC5zdHlsZS5zZXRQcm9wZXJ0eShgLS0ke25hbWV9LXZpZXdwb3J0LXRvcGAsIGAke3ZpZXdwb3J0Lm9mZnNldFRvcH1weGApXG4gICAgZWxlbWVudC50b2dnbGVBdHRyaWJ1dGUoJ2RhdGEta2V5Ym9hcmQnLCBpbnNldCA+IDgwKVxuICB9XG5cbiAgc3luYygpXG4gIHZpZXdwb3J0LmFkZEV2ZW50TGlzdGVuZXIoJ3Jlc2l6ZScsIHN5bmMpXG4gIHZpZXdwb3J0LmFkZEV2ZW50TGlzdGVuZXIoJ3Njcm9sbCcsIHN5bmMpXG5cbiAgcmV0dXJuICgpID0+IHtcbiAgICBlbGVtZW50LnJlbW92ZUF0dHJpYnV0ZSgnZGF0YS1rZXlib2FyZCcpXG4gICAgdmlld3BvcnQucmVtb3ZlRXZlbnRMaXN0ZW5lcigncmVzaXplJywgc3luYylcbiAgICB2aWV3cG9ydC5yZW1vdmVFdmVudExpc3RlbmVyKCdzY3JvbGwnLCBzeW5jKVxuICB9XG59XG4iLCJleHBvcnQgZGVmYXVsdCAoc3JjLCBjYWxsYmFjaykgPT4ge1xuICBjb25zdCBzY3JpcHRFbGVtZW50ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnc2NyaXB0JylcbiAgc2NyaXB0RWxlbWVudC5zcmMgPSBzcmNcbiAgc2NyaXB0RWxlbWVudC5kZWZlciA9IHRydWVcbiAgc2NyaXB0RWxlbWVudC5hc3luYyA9IHRydWVcblxuICBjYWxsYmFjayAmJiBzY3JpcHRFbGVtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2xvYWQnLCBjYWxsYmFjaylcbiAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChzY3JpcHRFbGVtZW50KVxufVxuIiwiY29uc3QgRkVFREJBQ0tfRFVSQVRJT04gPSAyMDAwXG5cbmNvbnN0IGZlZWRiYWNrVGltZXJzID0gbmV3IFdlYWtNYXAoKVxuY29uc3QgaWRsZUNhcHRpb25zID0gbmV3IFdlYWtNYXAoKVxuXG4vLyBUb3VjaCBkZXZpY2VzIGdldCB0aGUgT1Mgc2hhcmUgc2hlZXQ7IGEgZGVza3RvcCBzaGFyZSBzaGVldCBpcyByYXJlbHkgdXNlZnVsLlxuY29uc3QgcHJlZmVyc05hdGl2ZVNoYXJlID0gKCkgPT4gdHlwZW9mIG5hdmlnYXRvci5zaGFyZSA9PT0gJ2Z1bmN0aW9uJyAmJlxuICB3aW5kb3cubWF0Y2hNZWRpYSgnKHBvaW50ZXI6IGNvYXJzZSknKS5tYXRjaGVzXG5cbmNvbnN0IGNvcHlXaXRoVGV4dGFyZWEgPSB0ZXh0ID0+IHtcbiAgY29uc3QgdGV4dGFyZWEgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0ZXh0YXJlYScpXG4gIHRleHRhcmVhLnZhbHVlID0gdGV4dFxuICB0ZXh0YXJlYS5zZXRBdHRyaWJ1dGUoJ3JlYWRvbmx5JywgJycpXG4gIHRleHRhcmVhLnN0eWxlLnBvc2l0aW9uID0gJ2ZpeGVkJ1xuICB0ZXh0YXJlYS5zdHlsZS50b3AgPSAnMCdcbiAgdGV4dGFyZWEuc3R5bGUubGVmdCA9ICctOTk5OXB4J1xuICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHRleHRhcmVhKVxuICB0ZXh0YXJlYS5zZWxlY3QoKVxuXG4gIGxldCBjb3BpZWQgPSBmYWxzZVxuXG4gIHRyeSB7XG4gICAgY29waWVkID0gZG9jdW1lbnQuZXhlY0NvbW1hbmQoJ2NvcHknKVxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGNvcGllZCA9IGZhbHNlXG4gIH1cblxuICBkb2N1bWVudC5ib2R5LnJlbW92ZUNoaWxkKHRleHRhcmVhKVxuICByZXR1cm4gY29waWVkXG59XG5cbi8vIFNhZmFyaSBvbmx5IGdyYW50cyBjbGlwYm9hcmQgYWNjZXNzIHdpdGhpbiB0aGUgZ2VzdHVyZSB0YXNrLCBzbyB0aGlzIG11c3Qgc3RheVxuLy8gc3luY2hyb25vdXMgdXAgdG8gdGhlIHdyaXRlVGV4dCgpIGNhbGwg4oCUIG5ldmVyIGF3YWl0IGFueXRoaW5nIGJlZm9yZSBpdC5cbmNvbnN0IGNvcHlUb0NsaXBib2FyZCA9IHRleHQgPT4ge1xuICBpZiAobmF2aWdhdG9yLmNsaXBib2FyZCAmJiB3aW5kb3cuaXNTZWN1cmVDb250ZXh0KSB7XG4gICAgcmV0dXJuIG5hdmlnYXRvci5jbGlwYm9hcmQud3JpdGVUZXh0KHRleHQpLmNhdGNoKCgpID0+IHtcbiAgICAgIGlmICghY29weVdpdGhUZXh0YXJlYSh0ZXh0KSkgdGhyb3cgbmV3IEVycm9yKCdDb3B5IHRvIGNsaXBib2FyZCBmYWlsZWQnKVxuICAgIH0pXG4gIH1cblxuICByZXR1cm4gY29weVdpdGhUZXh0YXJlYSh0ZXh0KVxuICAgID8gUHJvbWlzZS5yZXNvbHZlKClcbiAgICA6IFByb21pc2UucmVqZWN0KG5ldyBFcnJvcignQ29weSB0byBjbGlwYm9hcmQgZmFpbGVkJykpXG59XG5cbmNvbnN0IHNob3dDb3BpZWQgPSBidXR0b24gPT4ge1xuICBjb25zdCB0ZXh0ID0gYnV0dG9uLnF1ZXJ5U2VsZWN0b3IoJy5zaGFyZS1saW5rLXRleHQnKVxuXG4gIGlmICghdGV4dCkgcmV0dXJuXG5cbiAgd2luZG93LmNsZWFyVGltZW91dChmZWVkYmFja1RpbWVycy5nZXQoYnV0dG9uKSlcblxuICBpZiAoIWlkbGVDYXB0aW9ucy5oYXMoYnV0dG9uKSkgaWRsZUNhcHRpb25zLnNldChidXR0b24sIHRleHQudGV4dENvbnRlbnQpXG5cbiAgYnV0dG9uLmNsYXNzTGlzdC5hZGQoJ2lzLWNvcGllZCcpXG4gIC8vIFRoZSBjYXB0aW9uIGl0c2VsZiBpcyB0aGUgbGl2ZSByZWdpb24sIHNvIHN3YXBwaW5nIGl0IGJvdGggc2hvd3MgYW5kXG4gIC8vIGFubm91bmNlcyB0aGUgY29uZmlybWF0aW9uIOKAlCBubyBzZXBhcmF0ZSB0b2FzdCB0byBrZWVwIGluIHN5bmMuXG4gIHRleHQudGV4dENvbnRlbnQgPSBidXR0b24uZGF0YXNldC5tZXNzYWdlQ29waWVkIHx8IGlkbGVDYXB0aW9ucy5nZXQoYnV0dG9uKVxuXG4gIGZlZWRiYWNrVGltZXJzLnNldChidXR0b24sIHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICBidXR0b24uY2xhc3NMaXN0LnJlbW92ZSgnaXMtY29waWVkJylcbiAgICB0ZXh0LnRleHRDb250ZW50ID0gaWRsZUNhcHRpb25zLmdldChidXR0b24pXG4gIH0sIEZFRURCQUNLX0RVUkFUSU9OKSlcbn1cblxuY29uc3QgY29weUFuZENvbmZpcm0gPSAoYnV0dG9uLCB1cmwpID0+IHtcbiAgY29weVRvQ2xpcGJvYXJkKHVybClcbiAgICAudGhlbigoKSA9PiBzaG93Q29waWVkKGJ1dHRvbikpXG4gICAgLmNhdGNoKCgpID0+IHt9KVxufVxuXG5leHBvcnQgY29uc3QgaW5pdFNoYXJlTGluayA9ICgpID0+IHtcbiAgLy8gRGVsZWdhdGVkIHNvIG5vdGVzIGFwcGVuZGVkIGJ5IGluZmluaXRlIHNjcm9sbCBhcmUgY292ZXJlZCB0b28uXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgIGNvbnN0IHRhcmdldCA9IGV2ZW50LnRhcmdldFxuXG4gICAgaWYgKCF0YXJnZXQgfHwgdHlwZW9mIHRhcmdldC5jbG9zZXN0ICE9PSAnZnVuY3Rpb24nKSByZXR1cm5cblxuICAgIGNvbnN0IGJ1dHRvbiA9IHRhcmdldC5jbG9zZXN0KCdbZGF0YS1zaGFyZS1saW5rXScpXG5cbiAgICBpZiAoIWJ1dHRvbikgcmV0dXJuXG5cbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG5cbiAgICBjb25zdCB1cmwgPSBidXR0b24uZGF0YXNldC5zaGFyZVVybCB8fCB3aW5kb3cubG9jYXRpb24uaHJlZlxuICAgIGNvbnN0IHRpdGxlID0gYnV0dG9uLmRhdGFzZXQuc2hhcmVUaXRsZSB8fCBkb2N1bWVudC50aXRsZVxuXG4gICAgaWYgKHByZWZlcnNOYXRpdmVTaGFyZSgpKSB7XG4gICAgICBuYXZpZ2F0b3Iuc2hhcmUoeyB0aXRsZSwgdXJsIH0pLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgLy8gRGlzbWlzc2luZyB0aGUgc2hhcmUgc2hlZXQgaXMgYSBub3JtYWwgb3V0Y29tZSwgbm90IGEgZmFpbHVyZS5cbiAgICAgICAgaWYgKGVycm9yICYmIGVycm9yLm5hbWUgPT09ICdBYm9ydEVycm9yJykgcmV0dXJuXG4gICAgICAgIGNvcHlBbmRDb25maXJtKGJ1dHRvbiwgdXJsKVxuICAgICAgfSlcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGNvcHlBbmRDb25maXJtKGJ1dHRvbiwgdXJsKVxuICB9KVxufVxuIiwiZnVuY3Rpb24gX2ludGVyb3BSZXF1aXJlRGVmYXVsdChlKSB7XG4gIHJldHVybiBlICYmIGUuX19lc01vZHVsZSA/IGUgOiB7XG4gICAgXCJkZWZhdWx0XCI6IGVcbiAgfTtcbn1cbm1vZHVsZS5leHBvcnRzID0gX2ludGVyb3BSZXF1aXJlRGVmYXVsdCwgbW9kdWxlLmV4cG9ydHMuX19lc01vZHVsZSA9IHRydWUsIG1vZHVsZS5leHBvcnRzW1wiZGVmYXVsdFwiXSA9IG1vZHVsZS5leHBvcnRzOyIsIi8qISBtZWRpdW0tem9vbSAxLjEuMCB8IE1JVCBMaWNlbnNlIHwgaHR0cHM6Ly9naXRodWIuY29tL2ZyYW5jb2lzY2hhbGlmb3VyL21lZGl1bS16b29tICovXG4hZnVuY3Rpb24oZSx0KXtcIm9iamVjdFwiPT10eXBlb2YgZXhwb3J0cyYmXCJ1bmRlZmluZWRcIiE9dHlwZW9mIG1vZHVsZT9tb2R1bGUuZXhwb3J0cz10KCk6XCJmdW5jdGlvblwiPT10eXBlb2YgZGVmaW5lJiZkZWZpbmUuYW1kP2RlZmluZSh0KTooZT1lfHxzZWxmKS5tZWRpdW1ab29tPXQoKX0odGhpcywoZnVuY3Rpb24oKXtcInVzZSBzdHJpY3RcIjt2YXIgZT1PYmplY3QuYXNzaWdufHxmdW5jdGlvbihlKXtmb3IodmFyIHQ9MTt0PGFyZ3VtZW50cy5sZW5ndGg7dCsrKXt2YXIgbz1hcmd1bWVudHNbdF07Zm9yKHZhciBuIGluIG8pT2JqZWN0LnByb3RvdHlwZS5oYXNPd25Qcm9wZXJ0eS5jYWxsKG8sbikmJihlW25dPW9bbl0pfXJldHVybiBlfSx0PWZ1bmN0aW9uKGUpe3JldHVyblwiSU1HXCI9PT1lLnRhZ05hbWV9LG89ZnVuY3Rpb24oZSl7cmV0dXJuIGUmJjE9PT1lLm5vZGVUeXBlfSxuPWZ1bmN0aW9uKGUpe3JldHVyblwiLnN2Z1wiPT09KGUuY3VycmVudFNyY3x8ZS5zcmMpLnN1YnN0cigtNCkudG9Mb3dlckNhc2UoKX0saT1mdW5jdGlvbihlKXt0cnl7cmV0dXJuIEFycmF5LmlzQXJyYXkoZSk/ZS5maWx0ZXIodCk6ZnVuY3Rpb24oZSl7cmV0dXJuIE5vZGVMaXN0LnByb3RvdHlwZS5pc1Byb3RvdHlwZU9mKGUpfShlKT9bXS5zbGljZS5jYWxsKGUpLmZpbHRlcih0KTpvKGUpP1tlXS5maWx0ZXIodCk6XCJzdHJpbmdcIj09dHlwZW9mIGU/W10uc2xpY2UuY2FsbChkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKGUpKS5maWx0ZXIodCk6W119Y2F0Y2goZSl7dGhyb3cgbmV3IFR5cGVFcnJvcihcIlRoZSBwcm92aWRlZCBzZWxlY3RvciBpcyBpbnZhbGlkLlxcbkV4cGVjdHMgYSBDU1Mgc2VsZWN0b3IsIGEgTm9kZSBlbGVtZW50LCBhIE5vZGVMaXN0IG9yIGFuIGFycmF5LlxcblNlZTogaHR0cHM6Ly9naXRodWIuY29tL2ZyYW5jb2lzY2hhbGlmb3VyL21lZGl1bS16b29tXCIpfX0scj1mdW5jdGlvbihlKXt2YXIgdD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiZGl2XCIpO3JldHVybiB0LmNsYXNzTGlzdC5hZGQoXCJtZWRpdW0tem9vbS1vdmVybGF5XCIpLHQuc3R5bGUuYmFja2dyb3VuZD1lLHR9LGQ9ZnVuY3Rpb24oZSl7dmFyIHQ9ZS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKSxvPXQudG9wLG49dC5sZWZ0LGk9dC53aWR0aCxyPXQuaGVpZ2h0LGQ9ZS5jbG9uZU5vZGUoKSxhPXdpbmRvdy5wYWdlWU9mZnNldHx8ZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFRvcHx8ZG9jdW1lbnQuYm9keS5zY3JvbGxUb3B8fDAsbT13aW5kb3cucGFnZVhPZmZzZXR8fGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxMZWZ0fHxkb2N1bWVudC5ib2R5LnNjcm9sbExlZnR8fDA7cmV0dXJuIGQucmVtb3ZlQXR0cmlidXRlKFwiaWRcIiksZC5zdHlsZS5wb3NpdGlvbj1cImFic29sdXRlXCIsZC5zdHlsZS50b3A9bythK1wicHhcIixkLnN0eWxlLmxlZnQ9bittK1wicHhcIixkLnN0eWxlLndpZHRoPWkrXCJweFwiLGQuc3R5bGUuaGVpZ2h0PXIrXCJweFwiLGQuc3R5bGUudHJhbnNmb3JtPVwiXCIsZH0sYT1mdW5jdGlvbih0LG8pe3ZhciBuPWUoe2J1YmJsZXM6ITEsY2FuY2VsYWJsZTohMSxkZXRhaWw6dm9pZCAwfSxvKTtpZihcImZ1bmN0aW9uXCI9PXR5cGVvZiB3aW5kb3cuQ3VzdG9tRXZlbnQpcmV0dXJuIG5ldyBDdXN0b21FdmVudCh0LG4pO3ZhciBpPWRvY3VtZW50LmNyZWF0ZUV2ZW50KFwiQ3VzdG9tRXZlbnRcIik7cmV0dXJuIGkuaW5pdEN1c3RvbUV2ZW50KHQsbi5idWJibGVzLG4uY2FuY2VsYWJsZSxuLmRldGFpbCksaX07cmV0dXJuIGZ1bmN0aW9uKGUsdCl7dm9pZCAwPT09dCYmKHQ9e30pO3ZhciBvPXQuaW5zZXJ0QXQ7aWYoZSYmXCJ1bmRlZmluZWRcIiE9dHlwZW9mIGRvY3VtZW50KXt2YXIgbj1kb2N1bWVudC5oZWFkfHxkb2N1bWVudC5nZXRFbGVtZW50c0J5VGFnTmFtZShcImhlYWRcIilbMF0saT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KFwic3R5bGVcIik7aS50eXBlPVwidGV4dC9jc3NcIixcInRvcFwiPT09byYmbi5maXJzdENoaWxkP24uaW5zZXJ0QmVmb3JlKGksbi5maXJzdENoaWxkKTpuLmFwcGVuZENoaWxkKGkpLGkuc3R5bGVTaGVldD9pLnN0eWxlU2hlZXQuY3NzVGV4dD1lOmkuYXBwZW5kQ2hpbGQoZG9jdW1lbnQuY3JlYXRlVGV4dE5vZGUoZSkpfX0oXCIubWVkaXVtLXpvb20tb3ZlcmxheXtwb3NpdGlvbjpmaXhlZDt0b3A6MDtyaWdodDowO2JvdHRvbTowO2xlZnQ6MDtvcGFjaXR5OjA7dHJhbnNpdGlvbjpvcGFjaXR5IC4zczt3aWxsLWNoYW5nZTpvcGFjaXR5fS5tZWRpdW0tem9vbS0tb3BlbmVkIC5tZWRpdW0tem9vbS1vdmVybGF5e2N1cnNvcjpwb2ludGVyO2N1cnNvcjp6b29tLW91dDtvcGFjaXR5OjF9Lm1lZGl1bS16b29tLWltYWdle2N1cnNvcjpwb2ludGVyO2N1cnNvcjp6b29tLWluO3RyYW5zaXRpb246dHJhbnNmb3JtIC4zcyBjdWJpYy1iZXppZXIoLjIsMCwuMiwxKSFpbXBvcnRhbnR9Lm1lZGl1bS16b29tLWltYWdlLS1oaWRkZW57dmlzaWJpbGl0eTpoaWRkZW59Lm1lZGl1bS16b29tLWltYWdlLS1vcGVuZWR7cG9zaXRpb246cmVsYXRpdmU7Y3Vyc29yOnBvaW50ZXI7Y3Vyc29yOnpvb20tb3V0O3dpbGwtY2hhbmdlOnRyYW5zZm9ybX1cIiksZnVuY3Rpb24gdChtKXt2YXIgbD1hcmd1bWVudHMubGVuZ3RoPjEmJnZvaWQgMCE9PWFyZ3VtZW50c1sxXT9hcmd1bWVudHNbMV06e30sYz13aW5kb3cuUHJvbWlzZXx8ZnVuY3Rpb24oZSl7ZnVuY3Rpb24gdCgpe31lKHQsdCl9LHU9ZnVuY3Rpb24oZSl7dmFyIHQ9ZS50YXJnZXQ7dCE9PU4/LTEhPT14LmluZGV4T2YodCkmJncoe3RhcmdldDp0fSk6RSgpfSxzPWZ1bmN0aW9uKCl7aWYoIUEmJmsub3JpZ2luYWwpe3ZhciBlPXdpbmRvdy5wYWdlWU9mZnNldHx8ZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFRvcHx8ZG9jdW1lbnQuYm9keS5zY3JvbGxUb3B8fDA7TWF0aC5hYnMoUy1lKT5ULnNjcm9sbE9mZnNldCYmc2V0VGltZW91dChFLDE1MCl9fSxmPWZ1bmN0aW9uKGUpe3ZhciB0PWUua2V5fHxlLmtleUNvZGU7XCJFc2NhcGVcIiE9PXQmJlwiRXNjXCIhPT10JiYyNyE9PXR8fEUoKX0scD1mdW5jdGlvbigpe3ZhciB0PWFyZ3VtZW50cy5sZW5ndGg+MCYmdm9pZCAwIT09YXJndW1lbnRzWzBdP2FyZ3VtZW50c1swXTp7fSxuPXQ7aWYodC5iYWNrZ3JvdW5kJiYoTi5zdHlsZS5iYWNrZ3JvdW5kPXQuYmFja2dyb3VuZCksdC5jb250YWluZXImJnQuY29udGFpbmVyIGluc3RhbmNlb2YgT2JqZWN0JiYobi5jb250YWluZXI9ZSh7fSxULmNvbnRhaW5lcix0LmNvbnRhaW5lcikpLHQudGVtcGxhdGUpe3ZhciBpPW8odC50ZW1wbGF0ZSk/dC50ZW1wbGF0ZTpkb2N1bWVudC5xdWVyeVNlbGVjdG9yKHQudGVtcGxhdGUpO24udGVtcGxhdGU9aX1yZXR1cm4gVD1lKHt9LFQsbikseC5mb3JFYWNoKChmdW5jdGlvbihlKXtlLmRpc3BhdGNoRXZlbnQoYShcIm1lZGl1bS16b29tOnVwZGF0ZVwiLHtkZXRhaWw6e3pvb206an19KSl9KSksan0sZz1mdW5jdGlvbigpe3ZhciBvPWFyZ3VtZW50cy5sZW5ndGg+MCYmdm9pZCAwIT09YXJndW1lbnRzWzBdP2FyZ3VtZW50c1swXTp7fTtyZXR1cm4gdChlKHt9LFQsbykpfSx2PWZ1bmN0aW9uKCl7Zm9yKHZhciBlPWFyZ3VtZW50cy5sZW5ndGgsdD1BcnJheShlKSxvPTA7bzxlO28rKyl0W29dPWFyZ3VtZW50c1tvXTt2YXIgbj10LnJlZHVjZSgoZnVuY3Rpb24oZSx0KXtyZXR1cm5bXS5jb25jYXQoZSxpKHQpKX0pLFtdKTtyZXR1cm4gbi5maWx0ZXIoKGZ1bmN0aW9uKGUpe3JldHVybi0xPT09eC5pbmRleE9mKGUpfSkpLmZvckVhY2goKGZ1bmN0aW9uKGUpe3gucHVzaChlKSxlLmNsYXNzTGlzdC5hZGQoXCJtZWRpdW0tem9vbS1pbWFnZVwiKX0pKSxPLmZvckVhY2goKGZ1bmN0aW9uKGUpe3ZhciB0PWUudHlwZSxvPWUubGlzdGVuZXIsaT1lLm9wdGlvbnM7bi5mb3JFYWNoKChmdW5jdGlvbihlKXtlLmFkZEV2ZW50TGlzdGVuZXIodCxvLGkpfSkpfSkpLGp9LGg9ZnVuY3Rpb24oKXtmb3IodmFyIGU9YXJndW1lbnRzLmxlbmd0aCx0PUFycmF5KGUpLG89MDtvPGU7bysrKXRbb109YXJndW1lbnRzW29dO2suem9vbWVkJiZFKCk7dmFyIG49dC5sZW5ndGg+MD90LnJlZHVjZSgoZnVuY3Rpb24oZSx0KXtyZXR1cm5bXS5jb25jYXQoZSxpKHQpKX0pLFtdKTp4O3JldHVybiBuLmZvckVhY2goKGZ1bmN0aW9uKGUpe2UuY2xhc3NMaXN0LnJlbW92ZShcIm1lZGl1bS16b29tLWltYWdlXCIpLGUuZGlzcGF0Y2hFdmVudChhKFwibWVkaXVtLXpvb206ZGV0YWNoXCIse2RldGFpbDp7em9vbTpqfX0pKX0pKSx4PXguZmlsdGVyKChmdW5jdGlvbihlKXtyZXR1cm4tMT09PW4uaW5kZXhPZihlKX0pKSxqfSx6PWZ1bmN0aW9uKGUsdCl7dmFyIG89YXJndW1lbnRzLmxlbmd0aD4yJiZ2b2lkIDAhPT1hcmd1bWVudHNbMl0/YXJndW1lbnRzWzJdOnt9O3JldHVybiB4LmZvckVhY2goKGZ1bmN0aW9uKG4pe24uYWRkRXZlbnRMaXN0ZW5lcihcIm1lZGl1bS16b29tOlwiK2UsdCxvKX0pKSxPLnB1c2goe3R5cGU6XCJtZWRpdW0tem9vbTpcIitlLGxpc3RlbmVyOnQsb3B0aW9uczpvfSksan0seT1mdW5jdGlvbihlLHQpe3ZhciBvPWFyZ3VtZW50cy5sZW5ndGg+MiYmdm9pZCAwIT09YXJndW1lbnRzWzJdP2FyZ3VtZW50c1syXTp7fTtyZXR1cm4geC5mb3JFYWNoKChmdW5jdGlvbihuKXtuLnJlbW92ZUV2ZW50TGlzdGVuZXIoXCJtZWRpdW0tem9vbTpcIitlLHQsbyl9KSksTz1PLmZpbHRlcigoZnVuY3Rpb24obyl7cmV0dXJuIShvLnR5cGU9PT1cIm1lZGl1bS16b29tOlwiK2UmJm8ubGlzdGVuZXIudG9TdHJpbmcoKT09PXQudG9TdHJpbmcoKSl9KSksan0sYj1mdW5jdGlvbigpe3ZhciB0PWFyZ3VtZW50cy5sZW5ndGg+MCYmdm9pZCAwIT09YXJndW1lbnRzWzBdP2FyZ3VtZW50c1swXTp7fSxpPXQudGFyZ2V0LHI9ZnVuY3Rpb24oKXt2YXIgdD17d2lkdGg6ZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmNsaWVudFdpZHRoLGhlaWdodDpkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuY2xpZW50SGVpZ2h0LGxlZnQ6MCx0b3A6MCxyaWdodDowLGJvdHRvbTowfSxpPXZvaWQgMCxyPXZvaWQgMDtpZihULmNvbnRhaW5lcilpZihULmNvbnRhaW5lciBpbnN0YW5jZW9mIE9iamVjdClpPSh0PWUoe30sdCxULmNvbnRhaW5lcikpLndpZHRoLXQubGVmdC10LnJpZ2h0LTIqVC5tYXJnaW4scj10LmhlaWdodC10LnRvcC10LmJvdHRvbS0yKlQubWFyZ2luO2Vsc2V7dmFyIGQ9KG8oVC5jb250YWluZXIpP1QuY29udGFpbmVyOmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoVC5jb250YWluZXIpKS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKSxhPWQud2lkdGgsbT1kLmhlaWdodCxsPWQubGVmdCxjPWQudG9wO3Q9ZSh7fSx0LHt3aWR0aDphLGhlaWdodDptLGxlZnQ6bCx0b3A6Y30pfWk9aXx8dC53aWR0aC0yKlQubWFyZ2luLHI9cnx8dC5oZWlnaHQtMipULm1hcmdpbjt2YXIgdT1rLnpvb21lZEhkfHxrLm9yaWdpbmFsLHM9bih1KT9pOnUubmF0dXJhbFdpZHRofHxpLGY9bih1KT9yOnUubmF0dXJhbEhlaWdodHx8cixwPXUuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCksZz1wLnRvcCx2PXAubGVmdCxoPXAud2lkdGgsej1wLmhlaWdodCx5PU1hdGgubWluKE1hdGgubWF4KGgscyksaSkvaCxiPU1hdGgubWluKE1hdGgubWF4KHosZikscikveixFPU1hdGgubWluKHksYiksdz1cInNjYWxlKFwiK0UrXCIpIHRyYW5zbGF0ZTNkKFwiKygoaS1oKS8yLXYrVC5tYXJnaW4rdC5sZWZ0KS9FK1wicHgsIFwiKygoci16KS8yLWcrVC5tYXJnaW4rdC50b3ApL0UrXCJweCwgMClcIjtrLnpvb21lZC5zdHlsZS50cmFuc2Zvcm09dyxrLnpvb21lZEhkJiYoay56b29tZWRIZC5zdHlsZS50cmFuc2Zvcm09dyl9O3JldHVybiBuZXcgYygoZnVuY3Rpb24oZSl7aWYoaSYmLTE9PT14LmluZGV4T2YoaSkpZShqKTtlbHNle2lmKGsuem9vbWVkKWUoaik7ZWxzZXtpZihpKWsub3JpZ2luYWw9aTtlbHNle2lmKCEoeC5sZW5ndGg+MCkpcmV0dXJuIHZvaWQgZShqKTt2YXIgdD14O2sub3JpZ2luYWw9dFswXX1pZihrLm9yaWdpbmFsLmRpc3BhdGNoRXZlbnQoYShcIm1lZGl1bS16b29tOm9wZW5cIix7ZGV0YWlsOnt6b29tOmp9fSkpLFM9d2luZG93LnBhZ2VZT2Zmc2V0fHxkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsVG9wfHxkb2N1bWVudC5ib2R5LnNjcm9sbFRvcHx8MCxBPSEwLGsuem9vbWVkPWQoay5vcmlnaW5hbCksZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChOKSxULnRlbXBsYXRlKXt2YXIgbj1vKFQudGVtcGxhdGUpP1QudGVtcGxhdGU6ZG9jdW1lbnQucXVlcnlTZWxlY3RvcihULnRlbXBsYXRlKTtrLnRlbXBsYXRlPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJkaXZcIiksay50ZW1wbGF0ZS5hcHBlbmRDaGlsZChuLmNvbnRlbnQuY2xvbmVOb2RlKCEwKSksZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChrLnRlbXBsYXRlKX1pZihrLm9yaWdpbmFsLnBhcmVudEVsZW1lbnQmJlwiUElDVFVSRVwiPT09ay5vcmlnaW5hbC5wYXJlbnRFbGVtZW50LnRhZ05hbWUmJmsub3JpZ2luYWwuY3VycmVudFNyYyYmKGsuem9vbWVkLnNyYz1rLm9yaWdpbmFsLmN1cnJlbnRTcmMpLGRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQoay56b29tZWQpLHdpbmRvdy5yZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKGZ1bmN0aW9uKCl7ZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QuYWRkKFwibWVkaXVtLXpvb20tLW9wZW5lZFwiKX0pKSxrLm9yaWdpbmFsLmNsYXNzTGlzdC5hZGQoXCJtZWRpdW0tem9vbS1pbWFnZS0taGlkZGVuXCIpLGsuem9vbWVkLmNsYXNzTGlzdC5hZGQoXCJtZWRpdW0tem9vbS1pbWFnZS0tb3BlbmVkXCIpLGsuem9vbWVkLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLEUpLGsuem9vbWVkLmFkZEV2ZW50TGlzdGVuZXIoXCJ0cmFuc2l0aW9uZW5kXCIsKGZ1bmN0aW9uIHQoKXtBPSExLGsuem9vbWVkLnJlbW92ZUV2ZW50TGlzdGVuZXIoXCJ0cmFuc2l0aW9uZW5kXCIsdCksay5vcmlnaW5hbC5kaXNwYXRjaEV2ZW50KGEoXCJtZWRpdW0tem9vbTpvcGVuZWRcIix7ZGV0YWlsOnt6b29tOmp9fSkpLGUoail9KSksay5vcmlnaW5hbC5nZXRBdHRyaWJ1dGUoXCJkYXRhLXpvb20tc3JjXCIpKXtrLnpvb21lZEhkPWsuem9vbWVkLmNsb25lTm9kZSgpLGsuem9vbWVkSGQucmVtb3ZlQXR0cmlidXRlKFwic3Jjc2V0XCIpLGsuem9vbWVkSGQucmVtb3ZlQXR0cmlidXRlKFwic2l6ZXNcIiksay56b29tZWRIZC5yZW1vdmVBdHRyaWJ1dGUoXCJsb2FkaW5nXCIpLGsuem9vbWVkSGQuc3JjPWsuem9vbWVkLmdldEF0dHJpYnV0ZShcImRhdGEtem9vbS1zcmNcIiksay56b29tZWRIZC5vbmVycm9yPWZ1bmN0aW9uKCl7Y2xlYXJJbnRlcnZhbChtKSxjb25zb2xlLndhcm4oXCJVbmFibGUgdG8gcmVhY2ggdGhlIHpvb20gaW1hZ2UgdGFyZ2V0IFwiK2suem9vbWVkSGQuc3JjKSxrLnpvb21lZEhkPW51bGwscigpfTt2YXIgbT1zZXRJbnRlcnZhbCgoZnVuY3Rpb24oKXtrLnpvb21lZEhkLmNvbXBsZXRlJiYoY2xlYXJJbnRlcnZhbChtKSxrLnpvb21lZEhkLmNsYXNzTGlzdC5hZGQoXCJtZWRpdW0tem9vbS1pbWFnZS0tb3BlbmVkXCIpLGsuem9vbWVkSGQuYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsRSksZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChrLnpvb21lZEhkKSxyKCkpfSksMTApfWVsc2UgaWYoay5vcmlnaW5hbC5oYXNBdHRyaWJ1dGUoXCJzcmNzZXRcIikpe2suem9vbWVkSGQ9ay56b29tZWQuY2xvbmVOb2RlKCksay56b29tZWRIZC5yZW1vdmVBdHRyaWJ1dGUoXCJzaXplc1wiKSxrLnpvb21lZEhkLnJlbW92ZUF0dHJpYnV0ZShcImxvYWRpbmdcIik7dmFyIGw9ay56b29tZWRIZC5hZGRFdmVudExpc3RlbmVyKFwibG9hZFwiLChmdW5jdGlvbigpe2suem9vbWVkSGQucmVtb3ZlRXZlbnRMaXN0ZW5lcihcImxvYWRcIixsKSxrLnpvb21lZEhkLmNsYXNzTGlzdC5hZGQoXCJtZWRpdW0tem9vbS1pbWFnZS0tb3BlbmVkXCIpLGsuem9vbWVkSGQuYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsRSksZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChrLnpvb21lZEhkKSxyKCl9KSl9ZWxzZSByKCl9fX0pKX0sRT1mdW5jdGlvbigpe3JldHVybiBuZXcgYygoZnVuY3Rpb24oZSl7aWYoIUEmJmsub3JpZ2luYWwpe0E9ITAsZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QucmVtb3ZlKFwibWVkaXVtLXpvb20tLW9wZW5lZFwiKSxrLnpvb21lZC5zdHlsZS50cmFuc2Zvcm09XCJcIixrLnpvb21lZEhkJiYoay56b29tZWRIZC5zdHlsZS50cmFuc2Zvcm09XCJcIiksay50ZW1wbGF0ZSYmKGsudGVtcGxhdGUuc3R5bGUudHJhbnNpdGlvbj1cIm9wYWNpdHkgMTUwbXNcIixrLnRlbXBsYXRlLnN0eWxlLm9wYWNpdHk9MCksay5vcmlnaW5hbC5kaXNwYXRjaEV2ZW50KGEoXCJtZWRpdW0tem9vbTpjbG9zZVwiLHtkZXRhaWw6e3pvb206an19KSksay56b29tZWQuYWRkRXZlbnRMaXN0ZW5lcihcInRyYW5zaXRpb25lbmRcIiwoZnVuY3Rpb24gdCgpe2sub3JpZ2luYWwuY2xhc3NMaXN0LnJlbW92ZShcIm1lZGl1bS16b29tLWltYWdlLS1oaWRkZW5cIiksZG9jdW1lbnQuYm9keS5yZW1vdmVDaGlsZChrLnpvb21lZCksay56b29tZWRIZCYmZG9jdW1lbnQuYm9keS5yZW1vdmVDaGlsZChrLnpvb21lZEhkKSxkb2N1bWVudC5ib2R5LnJlbW92ZUNoaWxkKE4pLGsuem9vbWVkLmNsYXNzTGlzdC5yZW1vdmUoXCJtZWRpdW0tem9vbS1pbWFnZS0tb3BlbmVkXCIpLGsudGVtcGxhdGUmJmRvY3VtZW50LmJvZHkucmVtb3ZlQ2hpbGQoay50ZW1wbGF0ZSksQT0hMSxrLnpvb21lZC5yZW1vdmVFdmVudExpc3RlbmVyKFwidHJhbnNpdGlvbmVuZFwiLHQpLGsub3JpZ2luYWwuZGlzcGF0Y2hFdmVudChhKFwibWVkaXVtLXpvb206Y2xvc2VkXCIse2RldGFpbDp7em9vbTpqfX0pKSxrLm9yaWdpbmFsPW51bGwsay56b29tZWQ9bnVsbCxrLnpvb21lZEhkPW51bGwsay50ZW1wbGF0ZT1udWxsLGUoail9KSl9ZWxzZSBlKGopfSkpfSx3PWZ1bmN0aW9uKCl7dmFyIGU9YXJndW1lbnRzLmxlbmd0aD4wJiZ2b2lkIDAhPT1hcmd1bWVudHNbMF0/YXJndW1lbnRzWzBdOnt9LHQ9ZS50YXJnZXQ7cmV0dXJuIGsub3JpZ2luYWw/RSgpOmIoe3RhcmdldDp0fSl9LEw9ZnVuY3Rpb24oKXtyZXR1cm4gVH0sSD1mdW5jdGlvbigpe3JldHVybiB4fSxDPWZ1bmN0aW9uKCl7cmV0dXJuIGsub3JpZ2luYWx9LHg9W10sTz1bXSxBPSExLFM9MCxUPWwsaz17b3JpZ2luYWw6bnVsbCx6b29tZWQ6bnVsbCx6b29tZWRIZDpudWxsLHRlbXBsYXRlOm51bGx9O1wiW29iamVjdCBPYmplY3RdXCI9PT1PYmplY3QucHJvdG90eXBlLnRvU3RyaW5nLmNhbGwobSk/VD1tOihtfHxcInN0cmluZ1wiPT10eXBlb2YgbSkmJnYobSksVD1lKHttYXJnaW46MCxiYWNrZ3JvdW5kOlwiI2ZmZlwiLHNjcm9sbE9mZnNldDo0MCxjb250YWluZXI6bnVsbCx0ZW1wbGF0ZTpudWxsfSxUKTt2YXIgTj1yKFQuYmFja2dyb3VuZCk7ZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsdSksZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcImtleXVwXCIsZiksZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcInNjcm9sbFwiLHMpLHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKFwicmVzaXplXCIsRSk7dmFyIGo9e29wZW46YixjbG9zZTpFLHRvZ2dsZTp3LHVwZGF0ZTpwLGNsb25lOmcsYXR0YWNoOnYsZGV0YWNoOmgsb246eixvZmY6eSxnZXRPcHRpb25zOkwsZ2V0SW1hZ2VzOkgsZ2V0Wm9vbWVkSW1hZ2U6Q307cmV0dXJuIGp9fSkpO1xuIl19

//# sourceMappingURL=map/post.js.map
