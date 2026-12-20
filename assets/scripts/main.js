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

},{"./ghost-frames":1,"./navigation":3,"./search":4,"./subscribe":5,"./turnstile":6,"./util/document-query-selector-all":7,"./util/share-link":9,"@babel/runtime/helpers/interopRequireDefault":10}],3:[function(require,module,exports){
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

},{"./util/keyboard-inset":8}],5:[function(require,module,exports){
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

},{"./util/keyboard-inset":8}],6:[function(require,module,exports){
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

},{}],7:[function(require,module,exports){
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.default = void 0;
var _default = (selector, parent = document) => Array.prototype.slice.call(parent.querySelectorAll(selector), 0);
exports.default = _default;

},{}],8:[function(require,module,exports){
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

},{}],9:[function(require,module,exports){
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

},{}],10:[function(require,module,exports){
function _interopRequireDefault(e) {
  return e && e.__esModule ? e : {
    "default": e
  };
}
module.exports = _interopRequireDefault, module.exports.__esModule = true, module.exports["default"] = module.exports;
},{}]},{},[2])
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uL3NpbXBseS9ub2RlX21vZHVsZXMvYnJvd3Nlci1wYWNrL19wcmVsdWRlLmpzIiwic3JjL2pzL2dob3N0LWZyYW1lcy5qcyIsInNyYy9qcy9tYWluLmpzIiwic3JjL2pzL25hdmlnYXRpb24uanMiLCJzcmMvanMvc2VhcmNoLmpzIiwic3JjL2pzL3N1YnNjcmliZS5qcyIsInNyYy9qcy90dXJuc3RpbGUuanMiLCJzcmMvanMvdXRpbC9kb2N1bWVudC1xdWVyeS1zZWxlY3Rvci1hbGwuanMiLCJzcmMvanMvdXRpbC9rZXlib2FyZC1pbnNldC5qcyIsInNyYy9qcy91dGlsL3NoYXJlLWxpbmsuanMiLCIuLi9zaW1wbHkvbm9kZV9tb2R1bGVzL0BiYWJlbC9ydW50aW1lL2hlbHBlcnMvaW50ZXJvcFJlcXVpcmVEZWZhdWx0LmpzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiJBQUFBOzs7Ozs7O0FDQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQSxNQUFNLE1BQU0sR0FBRztFQUNiLGNBQWMsRUFBRSxRQUFRO0VBQ3hCLHFCQUFxQixFQUFFLFFBQVE7RUFDL0IsZ0JBQWdCLEVBQUUsVUFBVTtFQUM1QjtFQUNBLGVBQWUsRUFBRSxVQUFVO0VBQzNCLFdBQVcsRUFBRSxVQUFVO0VBQ3ZCLFFBQVEsRUFBRSxVQUFVO0VBQ3BCLFdBQVcsRUFBRTtBQUNmLENBQUM7QUFFRCxNQUFNLFFBQVEsR0FBRyxrQkFBa0I7QUFDbkMsTUFBTSxPQUFPLEdBQUcsbUJBQW1CO0FBRW5DLE1BQU0sTUFBTSxHQUFHLFFBQVEsQ0FBQyxlQUFlO0FBQ3ZDLE1BQU0sT0FBTyxHQUFHLENBQUMsQ0FBQztBQUVsQixNQUFNLE1BQU0sR0FBRyxDQUFBLEtBQU0sTUFBTSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsTUFBTSxDQUFDO0FBRXRELE1BQU0sU0FBUyxHQUFHLEtBQUssSUFBSSxNQUFNLENBQUMsS0FBSyxDQUFDLFlBQVksQ0FBQyxPQUFPLENBQUMsQ0FBQztBQUU5RCxNQUFNLGFBQWEsR0FBRyxLQUFLLElBQUk7RUFDN0IsSUFBSTtJQUNGLE1BQU0sR0FBRyxHQUFHLEtBQUssQ0FBQyxlQUFlO0lBQ2pDLE9BQU8sR0FBRyxJQUFJLEdBQUcsQ0FBQyxJQUFJLElBQUksR0FBRyxDQUFDLGVBQWUsR0FBRyxHQUFHLEdBQUcsSUFBSTtFQUM1RCxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7SUFDZCxPQUFPLElBQUksRUFBQztFQUNkO0FBQ0YsQ0FBQztBQUVELE1BQU0sU0FBUyxHQUFHLENBQUEsS0FBTSxLQUFLLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FDMUQsTUFBTSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsQ0FBQyxHQUFHLENBQUMsS0FBSyxJQUFJLGlCQUFpQixLQUFLLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQ3ZFLENBQUMsQ0FBQztBQUVGLE1BQU0sU0FBUyxHQUFHLEdBQUcsSUFBSSxHQUFHLENBQUMsZUFBZSxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsYUFBYSxFQUFFLE1BQU0sQ0FBQyxDQUFDLENBQUM7O0FBRXRGO0FBQ0EsTUFBTSxZQUFZLEdBQUcsQ0FBQyxpQkFBaUIsRUFBRSxhQUFhLEVBQUUsVUFBVSxFQUFFLGFBQWEsQ0FBQztBQUNsRixNQUFNLFNBQVMsR0FBRyxDQUFDLEtBQUssRUFBRSxHQUFHLEtBQUs7RUFDaEMsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsS0FBSyxDQUFDLFlBQVksQ0FBQyxPQUFPLENBQUMsQ0FBQyxFQUFFO0VBQ3pELElBQUksR0FBRyxDQUFDLGVBQWUsQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLHVCQUF1QixDQUFDLEVBQUU7RUFDckUsR0FBRyxDQUFDLGVBQWUsQ0FBQyxTQUFTLENBQUMsR0FBRyxDQUFDLHVCQUF1QixDQUFDOztFQUUxRDtFQUNBO0VBQ0E7RUFDQTtFQUNBLEdBQUcsQ0FBQyxnQkFBZ0IsQ0FBQyxPQUFPLEVBQUUsS0FBSyxJQUFJO0lBQ3JDLE1BQU0sTUFBTSxHQUFHLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxJQUFJLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLDZCQUE2QixDQUFDO0lBQzFGLElBQUksQ0FBQyxNQUFNLEVBQUU7SUFDYixNQUFNLElBQUksR0FBRyxHQUFHLENBQUMsYUFBYSxDQUFDLDRCQUE0QixDQUFDO0lBQzVELElBQUksSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxJQUFJLENBQUMsQ0FBQyxFQUFFO0lBQ2hDLE1BQU0sQ0FBQyxTQUFTLENBQUMsR0FBRyxDQUFDLGFBQWEsQ0FBQztJQUNuQyxNQUFNLENBQUMsVUFBVSxDQUFDLE1BQU0sTUFBTSxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsYUFBYSxDQUFDLEVBQUUsSUFBSSxDQUFDO0VBQ3ZFLENBQUMsRUFBRSxJQUFJLENBQUM7QUFDVixDQUFDOztBQUVEO0FBQ0E7QUFDQSxNQUFNLFFBQVEsR0FBRyxDQUFDLEdBQUcsRUFBRSxLQUFLLEtBQUs7RUFDL0IsSUFBSSxHQUFHLENBQUMsSUFBSSxDQUFDLGdCQUFnQixLQUFLLEtBQUssRUFBRSxHQUFHLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxLQUFLLENBQUM7QUFDdEUsQ0FBQztBQUVELE1BQU0sYUFBYSxHQUFHLEtBQUssSUFBSTtFQUM3QixNQUFNLEdBQUcsR0FBRyxhQUFhLENBQUMsS0FBSyxDQUFDO0VBQ2hDLE1BQU0sR0FBRyxHQUFHLE9BQU8sQ0FBQyxTQUFTLENBQUMsS0FBSyxDQUFDLENBQUM7RUFDckMsSUFBSSxDQUFDLEdBQUcsRUFBRTtFQUVWLFNBQVMsQ0FBQyxHQUFHLENBQUM7RUFDZCxTQUFTLENBQUMsS0FBSyxFQUFFLEdBQUcsQ0FBQztFQUNyQixJQUFJLENBQUMsR0FBRyxFQUFFO0VBRVYsSUFBSSxLQUFLLEdBQUcsR0FBRyxDQUFDLGNBQWMsQ0FBQyxRQUFRLENBQUM7RUFDeEMsSUFBSSxLQUFLLEVBQUUsT0FBTyxRQUFRLENBQUMsR0FBRyxFQUFFLEtBQUssQ0FBQztFQUV0QyxNQUFNLElBQUksR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLG1EQUFtRCxDQUFDO0VBQ3hGLElBQUksSUFBSSxJQUFJLENBQUMsR0FBRyxDQUFDLGNBQWMsQ0FBQyxPQUFPLENBQUMsRUFBRTtJQUN4QyxNQUFNLElBQUksR0FBRyxHQUFHLENBQUMsYUFBYSxDQUFDLE1BQU0sQ0FBQztJQUN0QyxJQUFJLENBQUMsRUFBRSxHQUFHLE9BQU87SUFDakIsSUFBSSxDQUFDLEdBQUcsR0FBRyxZQUFZO0lBQ3ZCLElBQUksQ0FBQyxJQUFJLEdBQUcsSUFBSSxDQUFDLElBQUk7SUFDckIsR0FBRyxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsSUFBSSxDQUFDO0VBQzVCO0VBRUEsS0FBSyxHQUFHLEdBQUcsQ0FBQyxhQUFhLENBQUMsT0FBTyxDQUFDO0VBQ2xDLEtBQUssQ0FBQyxFQUFFLEdBQUcsUUFBUTtFQUNuQixLQUFLLENBQUMsV0FBVyxHQUFHLEdBQUc7RUFDdkIsR0FBRyxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsS0FBSyxDQUFDO0VBRTNCLElBQUksTUFBTSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sUUFBUSxDQUFDLEdBQUcsRUFBRSxLQUFLLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFO0lBQUUsU0FBUyxFQUFFO0VBQUssQ0FBQyxDQUFDO0FBQ2hHLENBQUM7QUFFRCxNQUFNLFVBQVUsR0FBRyxLQUFLLElBQUk7RUFDMUIsSUFBSSxLQUFLLENBQUMsT0FBTyxDQUFDLFdBQVcsRUFBRTtFQUMvQixLQUFLLENBQUMsT0FBTyxDQUFDLFdBQVcsR0FBRyxNQUFNOztFQUVsQztFQUNBLEtBQUssQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLEVBQUUsTUFBTSxhQUFhLENBQUMsS0FBSyxDQUFDLENBQUM7RUFDMUQsYUFBYSxDQUFDLEtBQUssQ0FBQztBQUN0QixDQUFDO0FBRUQsTUFBTSxJQUFJLEdBQUcsQ0FBQSxLQUFNLFNBQVMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLFVBQVUsQ0FBQztBQUVsRCxNQUFNLE9BQU8sR0FBRyxDQUFBLEtBQU0sS0FBSyxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUMsZ0JBQWdCLENBQUMsNEJBQTRCLENBQUMsQ0FBQyxDQUFDLEdBQUcsQ0FBQyxJQUFJLElBQUk7RUFDcEcsTUFBTSxJQUFJLEdBQUcsSUFBSSxDQUFDLE9BQU8sQ0FBQyxhQUFhO0VBRXZDLE9BQU8sTUFBTSxDQUFDLEtBQUssQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFO0lBQUUsV0FBVyxFQUFFO0VBQWMsQ0FBQyxDQUFDLENBQzNELElBQUksQ0FBQyxRQUFRLElBQUk7SUFDaEIsSUFBSSxDQUFDLFFBQVEsQ0FBQyxFQUFFLEVBQUUsTUFBTSxJQUFJLEtBQUssQ0FBQyxHQUFHLElBQUksQ0FBQyxJQUFJLGNBQWMsUUFBUSxDQUFDLE1BQU0sRUFBRSxDQUFDO0lBQzlFLE9BQU8sUUFBUSxDQUFDLElBQUksQ0FBQyxDQUFDO0VBQ3hCLENBQUMsQ0FBQyxDQUNELElBQUksQ0FBQyxJQUFJLElBQUk7SUFDWixPQUFPLENBQUMsSUFBSSxDQUFDLEdBQUcsSUFBSTtJQUNwQixTQUFTLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLElBQUksU0FBUyxDQUFDLEtBQUssQ0FBQyxLQUFLLElBQUksQ0FBQyxDQUFDLE9BQU8sQ0FBQyxhQUFhLENBQUM7RUFDL0UsQ0FBQyxDQUFDLENBQ0QsS0FBSyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBQztBQUNyQixDQUFDLENBQUM7QUFFSyxNQUFNLGVBQWUsR0FBRyxDQUFBLEtBQU07RUFDbkMsSUFBSSxFQUFFLGtCQUFrQixJQUFJLE1BQU0sQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLEtBQUssRUFBRTtFQUV0RCxPQUFPLENBQUMsQ0FBQztFQUNULElBQUksQ0FBQyxDQUFDO0VBRU4sSUFBSSxNQUFNLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxDQUFDLENBQUMsT0FBTyxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUU7SUFBRSxTQUFTLEVBQUUsSUFBSTtJQUFFLE9BQU8sRUFBRTtFQUFLLENBQUMsQ0FBQzs7RUFFNUY7RUFDQSxJQUFJLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLFNBQVMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLEtBQUssSUFBSTtJQUM3RCxNQUFNLEdBQUcsR0FBRyxhQUFhLENBQUMsS0FBSyxDQUFDO0lBQ2hDLElBQUksR0FBRyxFQUFFLFNBQVMsQ0FBQyxHQUFHLENBQUM7RUFDekIsQ0FBQyxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsTUFBTSxFQUFFO0lBQUUsVUFBVSxFQUFFLElBQUk7SUFBRSxlQUFlLEVBQUUsQ0FBQyxPQUFPO0VBQUUsQ0FBQyxDQUFDO0FBQ3ZFLENBQUM7QUFBQSxPQUFBLENBQUEsZUFBQSxHQUFBLGVBQUE7Ozs7OztBQzlJRCxPQUFBO0FBRUEsSUFBQSx5QkFBQSxHQUFBLHNCQUFBLENBQUEsT0FBQTtBQUNBLElBQUEsVUFBQSxHQUFBLE9BQUE7QUFDQSxJQUFBLE9BQUEsR0FBQSxPQUFBO0FBQ0EsSUFBQSxVQUFBLEdBQUEsT0FBQTtBQUNBLElBQUEsVUFBQSxHQUFBLE9BQUE7QUFDQSxJQUFBLFlBQUEsR0FBQSxPQUFBO0FBWEE7QUFDQTtBQUNBOztBQVdBLE1BQU0sV0FBVyxHQUFHLENBQUEsS0FBTTtFQUN4QixNQUFNLE1BQU0sR0FBRyxRQUFRLENBQUMsZUFBZTtFQUN2QyxNQUFNLFlBQVksR0FBRyxRQUFRLENBQUMsSUFBSTs7RUFFbEM7QUFDRjtFQUNFO0VBQ0EsSUFBQSw0QkFBZSxFQUFDLENBQUM7O0VBRWpCO0FBQ0Y7RUFDRTtFQUNBO0VBQ0EsSUFBQSx3QkFBYSxFQUFDLENBQUM7O0VBRWY7QUFDRjtFQUNFO0VBQ0E7RUFDQTtFQUNBLE1BQU0sU0FBUyxHQUFHLENBQUEsS0FBTTtJQUN0QixNQUFNLEdBQUcsR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLFlBQVksQ0FBQztJQUNoRCxJQUFJLENBQUMsR0FBRyxJQUFJLENBQUMsWUFBWSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsU0FBUyxDQUFDLEVBQUU7SUFFekQsSUFBSSxLQUFLLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztJQUN2QyxJQUFJLEtBQUs7SUFFVCxNQUFNLE1BQU0sR0FBRyxDQUFBLEtBQU07TUFDbkIsS0FBSyxHQUFHLFNBQVM7TUFDakIsTUFBTSxDQUFDLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztNQUVyQyxHQUFHLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxXQUFXLEVBQUUsQ0FBQyxHQUFHLENBQUMsQ0FBQztNQUN4QyxJQUFJLElBQUksQ0FBQyxHQUFHLENBQUMsQ0FBQyxHQUFHLEtBQUssQ0FBQyxHQUFHLENBQUMsRUFBRTtNQUU3QixHQUFHLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxXQUFXLEVBQUUsQ0FBQyxHQUFHLEtBQUssSUFBSSxDQUFDLEdBQUcsR0FBRyxJQUFJLENBQUMsR0FBRyxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUMsYUFBYSxDQUFDLENBQUM7TUFDaEcsS0FBSyxHQUFHLENBQUM7SUFDWCxDQUFDO0lBRUQsTUFBTSxDQUFDLGdCQUFnQixDQUFDLFFBQVEsRUFBRSxNQUFNO01BQ3RDLElBQUksQ0FBQyxLQUFLLEVBQUUsS0FBSyxHQUFHLE1BQU0sQ0FBQyxxQkFBcUIsQ0FBQyxNQUFNLENBQUM7SUFDMUQsQ0FBQyxFQUFFO01BQUUsT0FBTyxFQUFFO0lBQUssQ0FBQyxDQUFDO0lBRXJCLEdBQUcsQ0FBQyxnQkFBZ0IsQ0FBQyxTQUFTLEVBQUUsTUFBTSxHQUFHLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxXQUFXLENBQUMsQ0FBQztJQUN4RSxNQUFNLENBQUMsQ0FBQztFQUNWLENBQUM7RUFFRCxTQUFTLENBQUMsQ0FBQzs7RUFFWDtBQUNGO0VBQ0U7RUFDQSxNQUFNLGdCQUFnQixHQUFHLENBQUEsS0FBTTtJQUM3QixJQUFBLGlDQUFjLEVBQUMsZUFBZSxDQUFDLENBQUMsT0FBTyxDQUFDLE1BQU0sSUFBSTtNQUNoRCxNQUFNLFFBQVEsR0FBRyxNQUFNLENBQUMsYUFBYSxDQUFDLGFBQWEsQ0FBQztNQUNwRCxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsYUFBYSxDQUFDLGNBQWMsQ0FBQztNQUV0RCxJQUFJLENBQUMsUUFBUSxJQUFJLENBQUMsU0FBUyxFQUFFO01BRTdCLE1BQU0sTUFBTSxHQUFHLE1BQU0sQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQztNQUNoRCxRQUFRLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxRQUFRLEVBQUUsTUFBTSxDQUFDO01BQzNDLFNBQVMsQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLFFBQVEsRUFBRSxDQUFDLE1BQU0sQ0FBQztJQUMvQyxDQUFDLENBQUM7RUFDSixDQUFDOztFQUVEO0VBQ0E7RUFDQTtFQUNBLE1BQU0sbUJBQW1CLEdBQUcsQ0FBQSxLQUFNO0lBQ2hDLE1BQU0sYUFBYSxHQUFHLE1BQU0sQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxHQUFHLE1BQU0sR0FBRyxPQUFPO0lBRTFFLElBQUEsaUNBQWMsRUFBQyw2QkFBNkIsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxNQUFNLElBQUk7TUFDOUQsSUFBSSxNQUFNLENBQUMsT0FBTyxDQUFDLFdBQVcsS0FBSyxhQUFhLEVBQUU7UUFDaEQsTUFBTSxDQUFDLE9BQU8sQ0FBQyxXQUFXLEdBQUcsYUFBYTtNQUM1QztJQUNGLENBQUMsQ0FBQztFQUNKLENBQUM7O0VBRUQ7RUFDQTtFQUNBO0VBQ0E7RUFDQSxNQUFNLGtCQUFrQixHQUFHLENBQUEsS0FBTTtJQUMvQixNQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLGdCQUFnQixDQUFDO0lBQ3RELElBQUksQ0FBQyxLQUFLLEVBQUU7SUFFWixNQUFNLEtBQUssR0FBRyxLQUFLLENBQUMsYUFBYSxDQUFDLGdDQUFnQyxDQUFDO0lBQ25FLElBQUksQ0FBQyxLQUFLLElBQUksQ0FBQyxLQUFLLENBQUMsZUFBZSxFQUFFO0lBRXRDLEtBQUssQ0FBQyxlQUFlLENBQUMsZUFBZSxDQUFDLEtBQUssQ0FBQyxlQUFlLEdBQ3pELE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxZQUFZLENBQUMsQ0FBQyxlQUFlO0VBQ3pELENBQUM7RUFFRCxNQUFNLGtCQUFrQixHQUFHLENBQUEsS0FBTTtJQUMvQixNQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLGdCQUFnQixDQUFDO0lBQ3RELElBQUksQ0FBQyxLQUFLLEVBQUU7O0lBRVo7SUFDQSxNQUFNLGFBQWEsR0FBRyxJQUFJLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNO01BQ3RELE1BQU0sS0FBSyxHQUFHLEtBQUssQ0FBQyxhQUFhLENBQUMsZ0NBQWdDLENBQUM7TUFFbkUsSUFBSSxLQUFLLElBQUksQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLGFBQWEsRUFBRTtRQUN6QyxLQUFLLENBQUMsT0FBTyxDQUFDLGFBQWEsR0FBRyxNQUFNO1FBQ3BDLEtBQUssQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLEVBQUUsa0JBQWtCLENBQUM7TUFDcEQ7TUFFQSxrQkFBa0IsQ0FBQyxDQUFDO0lBQ3RCLENBQUMsQ0FBQztJQUVGLGFBQWEsQ0FBQyxPQUFPLENBQUMsS0FBSyxFQUFFO01BQUUsU0FBUyxFQUFFLElBQUk7TUFBRSxPQUFPLEVBQUU7SUFBSyxDQUFDLENBQUM7SUFDaEUsa0JBQWtCLENBQUMsQ0FBQztFQUN0QixDQUFDO0VBRUQsTUFBTSxRQUFRLEdBQUcsQ0FBQSxLQUFNO0lBQ3JCLGdCQUFnQixDQUFDLENBQUM7SUFDbEIsbUJBQW1CLENBQUMsQ0FBQztJQUNyQixrQkFBa0IsQ0FBQyxDQUFDO0lBRXBCLElBQUEsaUNBQWMsRUFBQyxlQUFlLENBQUMsQ0FBQyxPQUFPLENBQUMsSUFBSSxJQUFJLElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyxPQUFPLEVBQUUsS0FBSyxJQUFJO01BQ3RGLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztNQUN0QixNQUFNLENBQUMsY0FBYyxDQUFDLE1BQU0sQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxHQUFHLE9BQU8sR0FBRyxNQUFNLENBQUM7SUFDN0UsQ0FBQyxDQUFDLENBQUM7RUFDTCxDQUFDOztFQUVEO0VBQ0E7RUFDQTtFQUNBO0VBQ0EsTUFBTSxZQUFZLEdBQUcsSUFBSSxJQUFJO0lBQzNCLE1BQU0sSUFBSSxHQUFHLE1BQU0sQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQztJQUM5QyxNQUFNLElBQUksR0FBRyxJQUFJLEdBQUcsU0FBUyxHQUFHLFFBQVE7SUFDeEMsTUFBTSxFQUFFLEdBQUcsSUFBSSxHQUFHLFFBQVEsR0FBRyxTQUFTO0lBRXRDLElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyx5Q0FBeUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxHQUFHLElBQUk7TUFDOUUsSUFBSSxHQUFHLENBQUMsT0FBTyxDQUFDLFlBQVksSUFBSSxDQUFDLEdBQUcsQ0FBQyxHQUFHLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQyxFQUFFO01BRXpELElBQUksSUFBSSxJQUFJLENBQUMsR0FBRyxDQUFDLE9BQU8sQ0FBQyxhQUFhLEVBQUU7UUFDdEMsR0FBRyxDQUFDLE9BQU8sQ0FBQyxhQUFhLEdBQUcsTUFBTTtRQUNsQyxHQUFHLENBQUMsZ0JBQWdCLENBQUMsT0FBTyxFQUFFLE1BQU07VUFDbEMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxHQUFHLENBQUMsUUFBUSxDQUFDLFFBQVEsQ0FBQyxFQUFFO1VBQ2pDLEdBQUcsQ0FBQyxPQUFPLENBQUMsWUFBWSxHQUFHLE1BQU07VUFDakMsR0FBRyxDQUFDLE1BQU0sR0FBRyxHQUFHLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQyxRQUFRLENBQUMsQ0FBQyxJQUFJLENBQUMsU0FBUyxDQUFDO1VBQ3ZELEdBQUcsQ0FBQyxHQUFHLEdBQUcsR0FBRyxDQUFDLEdBQUcsQ0FBQyxLQUFLLENBQUMsUUFBUSxDQUFDLENBQUMsSUFBSSxDQUFDLFNBQVMsQ0FBQztRQUNuRCxDQUFDLENBQUM7TUFDSjtNQUVBLElBQUksR0FBRyxDQUFDLE1BQU0sRUFBRSxHQUFHLENBQUMsTUFBTSxHQUFHLEdBQUcsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUM7TUFDNUQsR0FBRyxDQUFDLEdBQUcsR0FBRyxHQUFHLENBQUMsR0FBRyxDQUFDLEtBQUssQ0FBQyxJQUFJLENBQUMsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDO0lBQ3hDLENBQUMsQ0FBQztFQUNKLENBQUM7RUFFRCxRQUFRLENBQUMsQ0FBQztFQUNWLGtCQUFrQixDQUFDLENBQUM7RUFDcEIsWUFBWSxDQUFDLFFBQVEsQ0FBQzs7RUFFdEI7RUFDQSxJQUFJLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxPQUFPLElBQUksT0FBTyxDQUFDLE9BQU8sQ0FBQyxNQUFNLElBQUksTUFBTSxDQUFDLFVBQVUsQ0FBQyxPQUFPLENBQUMsSUFBSSxJQUFJO0lBQ2pHLElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxDQUFDLEVBQUUsWUFBWSxDQUFDLElBQUksQ0FBQyxPQUFPLEtBQUssS0FBSyxHQUFHLElBQUksQ0FBQyxVQUFVLElBQUksSUFBSSxHQUFHLElBQUksQ0FBQztFQUNoRyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUU7SUFBRSxTQUFTLEVBQUUsSUFBSTtJQUFFLE9BQU8sRUFBRTtFQUFLLENBQUMsQ0FBQzs7RUFFL0Q7RUFDQSxJQUFJLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNO0lBQ2hDLGdCQUFnQixDQUFDLENBQUM7SUFDbEIsbUJBQW1CLENBQUMsQ0FBQztJQUNyQixrQkFBa0IsQ0FBQyxDQUFDO0lBQ3BCLFlBQVksQ0FBQyxRQUFRLENBQUM7RUFDeEIsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLE1BQU0sRUFBRTtJQUFFLFVBQVUsRUFBRSxJQUFJO0lBQUUsZUFBZSxFQUFFLENBQUMsT0FBTztFQUFFLENBQUMsQ0FBQzs7RUFFcEU7QUFDRjtFQUNFLElBQUEsa0JBQVUsRUFBQyxDQUFDO0VBQ1osSUFBQSx3QkFBYSxFQUFDLENBQUM7RUFDZixJQUFBLHdCQUFhLEVBQUMsQ0FBQyxFQUFDO0FBQ2xCLENBQUM7QUFFRCxRQUFRLENBQUMsZ0JBQWdCLENBQUMsa0JBQWtCLEVBQUUsV0FBVyxDQUFDOzs7OztBQzNMMUQsTUFBTSxVQUFVLEdBQUcsUUFBUSxDQUFDLGFBQWEsQ0FBQyxhQUFhLENBQUM7QUFDeEQsTUFBTSxXQUFXLEdBQUcsUUFBUSxDQUFDLGVBQWU7QUFDNUMsTUFBTSxhQUFhLEdBQUcsUUFBUSxDQUFDLGFBQWEsQ0FBQyx3QkFBd0IsQ0FBQztBQUV0RSxNQUFNLHNCQUFzQixHQUFHLENBQUEsS0FBTTtFQUNuQyxNQUFNLGVBQWUsR0FBRyxNQUFNLENBQUMsV0FBVyxDQUFDLGdCQUFnQixHQUN2RCxNQUFNLENBQUMsV0FBVyxDQUFDLGdCQUFnQixDQUFDLFlBQVksQ0FBQyxDQUFDLENBQUMsQ0FBQyxHQUNwRCxJQUFJO0VBQ1IsTUFBTSxnQkFBZ0IsR0FBRyxNQUFNLENBQUMsV0FBVyxDQUFDLFVBQVU7RUFDdEQsTUFBTSxRQUFRLEdBQUcsZUFBZSxHQUM1QixlQUFlLENBQUMsSUFBSSxLQUFLLFFBQVEsR0FDakMsZ0JBQWdCLElBQUksZ0JBQWdCLENBQUMsSUFBSSxLQUFLLENBQUM7RUFFbkQsSUFBSSxDQUFDLFFBQVEsRUFBRTtFQUVmLElBQUksbUJBQW1CLElBQUksTUFBTSxDQUFDLE9BQU8sRUFBRTtJQUN6QyxNQUFNLENBQUMsT0FBTyxDQUFDLGlCQUFpQixHQUFHLFFBQVE7RUFDN0M7RUFFQSxNQUFNLFdBQVcsR0FBRyxDQUFBLEtBQU0sTUFBTSxDQUFDLFFBQVEsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDO0VBQy9DLFdBQVcsQ0FBQyxDQUFDO0VBQ2IsTUFBTSxDQUFDLGdCQUFnQixDQUFDLFVBQVUsRUFBRSxXQUFXLEVBQUU7SUFBRSxJQUFJLEVBQUU7RUFBSyxDQUFDLENBQUM7QUFDbEUsQ0FBQztBQUVELHNCQUFzQixDQUFDLENBQUM7QUFFeEIsTUFBTSxVQUFVLEdBQUcsU0FBUyxJQUFJO0VBQzlCLFdBQVcsQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLFlBQVksRUFBRSxTQUFTLENBQUM7RUFFckQsSUFBSSxDQUFDLFVBQVUsRUFBRTtFQUNqQixVQUFVLENBQUMsWUFBWSxDQUFDLGFBQWEsRUFBRSxNQUFNLENBQUMsQ0FBQyxTQUFTLENBQUMsQ0FBQztBQUM1RCxDQUFDO0FBRUQsTUFBTSxDQUFDLHFCQUFxQixHQUFHLE1BQU0sVUFBVSxDQUFDLElBQUksQ0FBQzs7QUFFckQ7QUFDQTtBQUNBO0FBQ0EsTUFBTSxVQUFVLEdBQUcsSUFBSSxJQUFJLElBQUksS0FBSyxHQUFHLElBQUksdUNBQXVDLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQztBQUM3RixNQUFNLFNBQVMsR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLFVBQVUsQ0FBQztBQUNwRCxJQUFJLFNBQVMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsU0FBUyxDQUFDLFFBQVEsQ0FBQyxTQUFTLENBQUMsRUFBRTtFQUM3RCxTQUFTLENBQUMsZ0JBQWdCLENBQUMsT0FBTyxFQUFFLEtBQUssSUFBSTtJQUMzQyxJQUFJLEtBQUssQ0FBQyxNQUFNLEtBQUssQ0FBQyxJQUFJLEtBQUssQ0FBQyxPQUFPLElBQUksS0FBSyxDQUFDLE9BQU8sSUFBSSxLQUFLLENBQUMsUUFBUSxJQUFJLEtBQUssQ0FBQyxNQUFNLEVBQUU7SUFDNUYsSUFBSSxJQUFJO0lBQ1IsSUFBSTtNQUFFLElBQUksR0FBRyxJQUFJLEdBQUcsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDO0lBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxFQUFFO01BQUU7SUFBTztJQUM3RCxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssTUFBTSxDQUFDLFFBQVEsQ0FBQyxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLE1BQU0sQ0FBQyxPQUFPLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRTtJQUN2RyxLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7SUFDdEIsTUFBTSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQztFQUN2QixDQUFDLENBQUM7QUFDSjtBQUVBLE1BQU0saUJBQWlCLEdBQUcsQ0FBQyxLQUFLLEVBQUUsSUFBSSxLQUFLO0VBQ3pDLElBQUksS0FBSyxDQUFDLGdCQUFnQixJQUFJLEtBQUssQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLE9BQU8sS0FBSztFQUM5RCxJQUFJLEtBQUssQ0FBQyxPQUFPLElBQUksS0FBSyxDQUFDLE9BQU8sSUFBSSxLQUFLLENBQUMsUUFBUSxJQUFJLEtBQUssQ0FBQyxNQUFNLEVBQUUsT0FBTyxLQUFLO0VBQ2xGLElBQUksSUFBSSxDQUFDLE1BQU0sSUFBSSxJQUFJLENBQUMsTUFBTSxLQUFLLE9BQU8sRUFBRSxPQUFPLEtBQUs7RUFDeEQsSUFBSSxJQUFJLENBQUMsWUFBWSxDQUFDLFVBQVUsQ0FBQyxFQUFFLE9BQU8sS0FBSztFQUUvQyxNQUFNLEdBQUcsR0FBRyxJQUFJLEdBQUcsQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLE1BQU0sQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDO0VBQ3BELElBQUksQ0FBQyxDQUFDLE9BQU8sRUFBRSxRQUFRLENBQUMsQ0FBQyxRQUFRLENBQUMsR0FBRyxDQUFDLFFBQVEsQ0FBQyxFQUFFLE9BQU8sS0FBSztFQUU3RCxNQUFNLFVBQVUsR0FBRyxJQUFJLEdBQUcsQ0FBQyxNQUFNLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQztFQUNoRCxNQUFNLFlBQVksR0FBRyxHQUFHLENBQUMsTUFBTSxLQUFLLFVBQVUsQ0FBQyxNQUFNLElBQ25ELEdBQUcsQ0FBQyxRQUFRLEtBQUssVUFBVSxDQUFDLFFBQVEsSUFDcEMsR0FBRyxDQUFDLE1BQU0sS0FBSyxVQUFVLENBQUMsTUFBTTtFQUVsQyxPQUFPLENBQUMsWUFBWTtBQUN0QixDQUFDO0FBRUQsUUFBUSxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxLQUFLLElBQUk7RUFDMUMsTUFBTSxJQUFJLEdBQUcsS0FBSyxDQUFDLE1BQU0sWUFBWSxNQUFNLENBQUMsT0FBTyxHQUMvQyxLQUFLLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxTQUFTLENBQUMsR0FDL0IsSUFBSTtFQUNSLElBQUksSUFBSSxJQUFJLGlCQUFpQixDQUFDLEtBQUssRUFBRSxJQUFJLENBQUMsRUFBRSxVQUFVLENBQUMsSUFBSSxDQUFDO0FBQzlELENBQUMsQ0FBQzs7QUFFRjtBQUNBLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLEVBQUUsS0FBSyxJQUFJO0VBQzNDLElBQUksS0FBSyxDQUFDLGdCQUFnQixJQUFJLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLHFCQUFxQixDQUFDLEVBQUU7RUFDM0UsVUFBVSxDQUFDLElBQUksQ0FBQztBQUNsQixDQUFDLENBQUM7QUFDRixNQUFNLENBQUMsZ0JBQWdCLENBQUMsVUFBVSxFQUFFLE1BQU0sVUFBVSxDQUFDLEtBQUssQ0FBQyxDQUFDO0FBRTVELE1BQU0sa0JBQWtCLEdBQUcsQ0FBQSxLQUFNO0VBQy9CLE1BQU0sWUFBWSxHQUFHLE1BQU0sQ0FBQyxVQUFVLENBQUMsNEJBQTRCLENBQUMsQ0FBQyxPQUFPLElBQzFFLE1BQU0sQ0FBQyxTQUFTLENBQUMsVUFBVSxLQUFLLElBQUk7RUFDdEMsTUFBTSxhQUFhLEdBQUcsTUFBTSxDQUFDLFVBQVUsQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDLE9BQU87RUFFcEUsSUFBSSxDQUFDLGFBQWEsSUFBSSxDQUFDLFlBQVksSUFBSSxDQUFDLGFBQWEsRUFBRTtFQUV2RCxNQUFNLE1BQU0sR0FBRyxhQUFhLENBQUMsYUFBYSxDQUFDLCtCQUErQixDQUFDO0VBQzNFLE1BQU0sYUFBYSxHQUFHLEVBQUU7RUFDeEIsTUFBTSxXQUFXLEdBQUcsRUFBRTtFQUN0QixJQUFJLE1BQU07RUFDVixJQUFJLE1BQU07RUFDVixJQUFJLFlBQVksR0FBRyxDQUFDO0VBQ3BCLElBQUksZ0JBQWdCO0VBQ3BCLElBQUksU0FBUyxHQUFHLEtBQUs7RUFDckIsSUFBSSxZQUFZLEdBQUcsS0FBSztFQUN4QixJQUFJLFVBQVU7RUFFZCxNQUFNLGdCQUFnQixHQUFHLENBQUEsS0FBTSxXQUFXLENBQUMsU0FBUyxDQUFDLFFBQVEsQ0FBQyxXQUFXLENBQUMsSUFDeEUsV0FBVyxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsZ0JBQWdCLENBQUM7RUFFbEQsTUFBTSxTQUFTLEdBQUcsT0FBTyxJQUFJO0lBQzNCLElBQUksTUFBTSxDQUFDLFdBQVcsS0FBSyxPQUFPLEVBQUUsTUFBTSxDQUFDLFdBQVcsR0FBRyxPQUFPO0VBQ2xFLENBQUM7RUFFRCxNQUFNLEtBQUssR0FBRyxDQUFBLEtBQU07SUFDbEIsSUFBSSxZQUFZLEVBQUU7SUFFbEIsSUFBSSxVQUFVLEVBQUUsTUFBTSxDQUFDLFlBQVksQ0FBQyxVQUFVLENBQUM7SUFDL0MsSUFBSSxTQUFTLEVBQUUsV0FBVyxDQUFDLFNBQVMsQ0FBQyxHQUFHLENBQUMsbUJBQW1CLENBQUM7SUFFN0QsTUFBTSxHQUFHLFNBQVM7SUFDbEIsTUFBTSxHQUFHLFNBQVM7SUFDbEIsWUFBWSxHQUFHLENBQUM7SUFDaEIsZ0JBQWdCLEdBQUcsU0FBUztJQUM1QixTQUFTLEdBQUcsS0FBSztJQUNqQixXQUFXLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQztJQUM5QyxXQUFXLENBQUMsS0FBSyxDQUFDLGNBQWMsQ0FBQyxpQkFBaUIsQ0FBQztJQUNuRCxhQUFhLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxZQUFZLEVBQUUsVUFBVSxDQUFDO0lBQ3hELGFBQWEsQ0FBQyxZQUFZLENBQUMsYUFBYSxFQUFFLE1BQU0sQ0FBQztJQUVqRCxVQUFVLEdBQUcsTUFBTSxDQUFDLFVBQVUsQ0FBQyxNQUFNO01BQ25DLFdBQVcsQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLG1CQUFtQixDQUFDO0lBQ25ELENBQUMsRUFBRSxHQUFHLENBQUM7RUFDVCxDQUFDO0VBRUQsUUFBUSxDQUFDLGdCQUFnQixDQUFDLFlBQVksRUFBRSxLQUFLLElBQUk7SUFDL0MsSUFDRSxZQUFZLElBQ1osZ0JBQWdCLENBQUMsQ0FBQyxJQUNsQixLQUFLLENBQUMsT0FBTyxDQUFDLE1BQU0sS0FBSyxDQUFDLElBQzFCLE1BQU0sQ0FBQyxPQUFPLEdBQUcsQ0FBQyxFQUNsQjtJQUVGLElBQUksVUFBVSxFQUFFLE1BQU0sQ0FBQyxZQUFZLENBQUMsVUFBVSxDQUFDO0lBQy9DLE1BQU0sR0FBRyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU87SUFDakMsTUFBTSxHQUFHLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTztJQUNqQyxnQkFBZ0IsR0FBRyxTQUFTO0lBQzVCLFdBQVcsQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLG1CQUFtQixDQUFDO0VBQ25ELENBQUMsRUFBRTtJQUFFLE9BQU8sRUFBRTtFQUFLLENBQUMsQ0FBQztFQUVyQixRQUFRLENBQUMsZ0JBQWdCLENBQUMsV0FBVyxFQUFFLEtBQUssSUFBSTtJQUM5QyxJQUFJLGdCQUFnQixDQUFDLENBQUMsRUFBRTtNQUN0QixLQUFLLENBQUMsQ0FBQztNQUNQO0lBQ0Y7SUFFQSxJQUFJLE1BQU0sS0FBSyxTQUFTLElBQUksS0FBSyxDQUFDLE9BQU8sQ0FBQyxNQUFNLEtBQUssQ0FBQyxJQUFJLFlBQVksRUFBRTtJQUV4RSxNQUFNLFNBQVMsR0FBRyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU8sR0FBRyxNQUFNO0lBQ25ELE1BQU0sU0FBUyxHQUFHLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTyxHQUFHLE1BQU07SUFFbkQsSUFBSSxDQUFDLGdCQUFnQixJQUFJLElBQUksQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxTQUFTLENBQUMsRUFBRSxJQUFJLENBQUMsR0FBRyxDQUFDLFNBQVMsQ0FBQyxDQUFDLElBQUksQ0FBQyxFQUFFO01BQ2hGLGdCQUFnQixHQUFHLElBQUksQ0FBQyxHQUFHLENBQUMsU0FBUyxDQUFDLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxTQUFTLENBQUMsR0FBRyxZQUFZLEdBQUcsVUFBVTtJQUMxRjtJQUVBLElBQUksZ0JBQWdCLEtBQUssWUFBWSxJQUFJLFNBQVMsSUFBSSxDQUFDLElBQUksTUFBTSxDQUFDLE9BQU8sR0FBRyxDQUFDLEVBQUU7TUFDN0UsS0FBSyxDQUFDLENBQUM7TUFDUDtJQUNGO0lBRUEsSUFBSSxnQkFBZ0IsS0FBSyxVQUFVLEVBQUU7SUFDckMsSUFBSSxLQUFLLENBQUMsVUFBVSxFQUFFLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztJQUU1QyxTQUFTLEdBQUcsSUFBSTtJQUNoQixZQUFZLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxXQUFXLEVBQUUsU0FBUyxHQUFHLElBQUksQ0FBQztJQUN0RCxNQUFNLE9BQU8sR0FBRyxZQUFZLElBQUksYUFBYTtJQUU3QyxXQUFXLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxnQkFBZ0IsQ0FBQztJQUMzQyxXQUFXLENBQUMsS0FBSyxDQUFDLFdBQVcsQ0FBQyxpQkFBaUIsRUFBRSxHQUFHLFlBQVksSUFBSSxDQUFDO0lBQ3JFLGFBQWEsQ0FBQyxTQUFTLENBQUMsR0FBRyxDQUFDLFlBQVksQ0FBQztJQUN6QyxhQUFhLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxVQUFVLEVBQUUsT0FBTyxDQUFDO0lBQ25ELGFBQWEsQ0FBQyxZQUFZLENBQUMsYUFBYSxFQUFFLE9BQU8sQ0FBQztJQUNsRCxTQUFTLENBQUMsT0FBTyxHQUNiLGFBQWEsQ0FBQyxPQUFPLENBQUMsY0FBYyxHQUNwQyxhQUFhLENBQUMsT0FBTyxDQUFDLFdBQVcsQ0FBQztFQUN4QyxDQUFDLEVBQUU7SUFBRSxPQUFPLEVBQUU7RUFBTSxDQUFDLENBQUM7RUFFdEIsTUFBTSxNQUFNLEdBQUcsQ0FBQSxLQUFNO0lBQ25CLElBQUksZ0JBQWdCLENBQUMsQ0FBQyxFQUFFO01BQ3RCLEtBQUssQ0FBQyxDQUFDO01BQ1A7SUFDRjtJQUVBLElBQUksQ0FBQyxTQUFTLElBQUksWUFBWSxHQUFHLGFBQWEsRUFBRTtNQUM5QyxLQUFLLENBQUMsQ0FBQztNQUNQO0lBQ0Y7SUFFQSxZQUFZLEdBQUcsSUFBSTtJQUNuQixXQUFXLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsRUFBRSxtQkFBbUIsQ0FBQztJQUNuRSxXQUFXLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxvQkFBb0IsQ0FBQztJQUMvQyxXQUFXLENBQUMsS0FBSyxDQUFDLFdBQVcsQ0FBQyxpQkFBaUIsRUFBRSxHQUFHLGFBQWEsSUFBSSxDQUFDO0lBQ3RFLGFBQWEsQ0FBQyxTQUFTLENBQUMsR0FBRyxDQUFDLGVBQWUsQ0FBQztJQUM1QyxhQUFhLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxVQUFVLENBQUM7SUFDMUMsU0FBUyxDQUFDLGFBQWEsQ0FBQyxPQUFPLENBQUMsaUJBQWlCLENBQUM7SUFDbEQsTUFBTSxDQUFDLFVBQVUsQ0FBQyxNQUFNLE1BQU0sQ0FBQyxRQUFRLENBQUMsTUFBTSxDQUFDLENBQUMsRUFBRSxHQUFHLENBQUM7RUFDeEQsQ0FBQztFQUVELFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxVQUFVLEVBQUUsTUFBTSxFQUFFO0lBQUUsT0FBTyxFQUFFO0VBQUssQ0FBQyxDQUFDO0VBQ2hFLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxhQUFhLEVBQUUsS0FBSyxFQUFFO0lBQUUsT0FBTyxFQUFFO0VBQUssQ0FBQyxDQUFDO0FBQ3BFLENBQUM7QUFFRCxrQkFBa0IsQ0FBQyxDQUFDOzs7Ozs7Ozs7QUN0TXBCLElBQUEsY0FBQSxHQUFBLE9BQUE7QUFQQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBSUEsTUFBTSxXQUFXLEdBQUcsS0FBSztBQUN6QixNQUFNLFdBQVcsR0FBRyxFQUFFO0FBQ3RCLE1BQU0sVUFBVSxHQUFHLENBQUM7QUFDcEIsTUFBTSxPQUFPLEdBQUcsb0JBQW9CO0FBQ3BDLE1BQU0sTUFBTSxHQUFHLENBQUMsS0FBSyxFQUFFLEtBQUssRUFBRSxLQUFLLEVBQUUsS0FBSyxFQUFFLEtBQUssRUFBRSxLQUFLLEVBQUUsS0FBSyxFQUFFLEtBQUssRUFBRSxLQUFLLEVBQUUsS0FBSyxFQUFFLEtBQUssRUFBRSxLQUFLLENBQUM7QUFFbkcsTUFBTSxTQUFTLEdBQUcsS0FBSyxJQUFJLENBQUMsS0FBSyxJQUFJLEVBQUUsRUFDcEMsV0FBVyxDQUFDLENBQUMsQ0FDYixPQUFPLENBQUMsSUFBSSxFQUFFLEdBQUcsQ0FBQyxDQUFDO0FBQUEsQ0FDbkIsT0FBTyxDQUFDLE1BQU0sRUFBRSxHQUFHLENBQUMsQ0FDcEIsSUFBSSxDQUFDLENBQUM7QUFFVCxNQUFNLFVBQVUsR0FBRyxLQUFLLElBQUksS0FBSyxDQUFDLE9BQU8sQ0FBQyxVQUFVLEVBQUUsU0FBUyxJQUFLO0VBQ2xFLEdBQUcsRUFBRSxPQUFPO0VBQ1osR0FBRyxFQUFFLE1BQU07RUFDWCxHQUFHLEVBQUUsTUFBTTtFQUNYLEdBQUcsRUFBRSxRQUFRO0VBQ2IsR0FBRyxFQUFFO0FBQ1AsQ0FBQyxFQUFDLFNBQVMsQ0FBRSxDQUFDOztBQUVkO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLFFBQVEsR0FBRyxDQUFDOztBQUVsQjtBQUNBLE1BQU0sUUFBUSxHQUFHLENBQ2YsS0FBSyxFQUFFLEtBQUssRUFBRSxLQUFLLEVBQUUsS0FBSyxFQUFFLEtBQUssRUFBRSxLQUFLLEVBQUUsS0FBSyxFQUFFLEtBQUssRUFDdEQsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUMxRCxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsSUFBSSxDQUMvQztBQUVELE1BQU0sSUFBSSxHQUFHLEtBQUssSUFBSTtFQUNwQixJQUFJLE1BQU0sR0FBRyxLQUFLO0VBRWxCLE1BQU0sTUFBTSxHQUFHLFFBQVEsQ0FBQyxJQUFJLENBQUMsU0FBUyxJQUNwQyxNQUFNLENBQUMsUUFBUSxDQUFDLFNBQVMsQ0FBQyxJQUFJLE1BQU0sQ0FBQyxNQUFNLEdBQUcsU0FBUyxDQUFDLE1BQU0sSUFBSSxRQUNwRSxDQUFDO0VBRUQsSUFBSSxNQUFNLEVBQUUsTUFBTSxHQUFHLE1BQU0sQ0FBQyxLQUFLLENBQUMsQ0FBQyxFQUFFLENBQUMsTUFBTSxDQUFDLE1BQU0sQ0FBQztFQUVwRCxPQUFPLE1BQU0sQ0FBQyxNQUFNLEdBQUcsUUFBUSxJQUFJLGVBQWUsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLEVBQUU7SUFDL0QsTUFBTSxHQUFHLE1BQU0sQ0FBQyxLQUFLLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDO0VBQzlCO0VBRUEsT0FBTyxNQUFNO0FBQ2YsQ0FBQzs7QUFFRDtBQUNBLE1BQU0sUUFBUSxHQUFHLEdBQUcsSUFBSSwrQkFBK0IsQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLEdBQzdELEdBQUcsQ0FBQyxPQUFPLENBQUMsa0JBQWtCLEVBQUUsNEJBQTRCLENBQUMsR0FDN0QsR0FBRztBQUVQLE1BQU0sU0FBUyxHQUFHLHlMQUF5TDs7QUFFM007QUFDQTtBQUNBLE1BQU0sT0FBTyxHQUFHLElBQUksSUFBSTtFQUN0QixNQUFNLEdBQUcsR0FBRyxpQkFBaUIsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxHQUFHLE1BQU0sR0FBRyxFQUFFO0VBQzVELE1BQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxLQUFLLEdBQ3BCLG9CQUFvQixHQUFHLFVBQVUsVUFBVSxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsa0VBQWtFLEdBQ25JLGdDQUFnQyxTQUFTLFNBQVM7RUFDdEQsTUFBTSxJQUFJLEdBQUcsSUFBSSxDQUFDLElBQUksR0FBRyxJQUFJLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLEdBQUcsSUFBSTtFQUNuRCxNQUFNLEtBQUssR0FBRyxJQUFJLEdBQUcsR0FBRyxJQUFJLENBQUMsT0FBTyxDQUFDLENBQUMsSUFBSSxNQUFNLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxDQUFDLENBQUMsRUFBRSxHQUFHLEVBQUU7RUFFeEUsT0FBTyw0REFBNEQsVUFBVSxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUMsS0FBSyxLQUFLLEVBQUUsR0FDakcsbUJBQW1CLFVBQVUsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLDBCQUEwQixLQUFLLGFBQWE7QUFDekYsQ0FBQztBQUVELE1BQU0sU0FBUyxHQUFHLENBQUMsSUFBSSxFQUFFLE1BQU0sS0FBSztFQUNsQyxJQUFJLEtBQUssR0FBRyxDQUFDO0VBRWIsTUFBTSxDQUFDLE9BQU8sQ0FBQyxLQUFLLElBQUk7SUFDdEIsSUFBSSxJQUFJLENBQUMsV0FBVyxDQUFDLFFBQVEsQ0FBQyxLQUFLLENBQUMsRUFBRSxLQUFLLElBQUksRUFBRSxNQUM1QyxJQUFJLElBQUksQ0FBQyxhQUFhLENBQUMsUUFBUSxDQUFDLEtBQUssQ0FBQyxFQUFFLEtBQUssSUFBSSxDQUFDLE1BQ2xELElBQUksSUFBSSxDQUFDLFVBQVUsQ0FBQyxRQUFRLENBQUMsS0FBSyxDQUFDLEVBQUUsS0FBSyxJQUFJLENBQUM7RUFDdEQsQ0FBQyxDQUFDOztFQUVGO0VBQ0E7RUFDQSxNQUFNLFVBQVUsR0FBRyxNQUFNLENBQUMsS0FBSyxDQUFDLEtBQUssSUFDbkMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUMsS0FBSyxDQUFDLElBQ2hDLElBQUksQ0FBQyxhQUFhLENBQUMsUUFBUSxDQUFDLEtBQUssQ0FBQyxJQUNsQyxJQUFJLENBQUMsVUFBVSxDQUFDLFFBQVEsQ0FBQyxLQUFLLENBQ2hDLENBQUM7RUFFRCxPQUFPLFVBQVUsR0FBRyxLQUFLLEdBQUcsQ0FBQztBQUMvQixDQUFDO0FBRU0sTUFBTSxVQUFVLEdBQUcsQ0FBQSxLQUFNO0VBQzlCLE1BQU0sSUFBSSxHQUFHLFFBQVEsQ0FBQyxhQUFhLENBQUMsZUFBZSxDQUFDO0VBQ3BELElBQUksQ0FBQyxJQUFJLEVBQUU7RUFFWCxNQUFNLEtBQUssR0FBRyxJQUFJLENBQUMsYUFBYSxDQUFDLHFCQUFxQixDQUFDO0VBQ3ZELE1BQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxhQUFhLENBQUMscUJBQXFCLENBQUM7RUFDdkQsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyx1QkFBdUIsQ0FBQztFQUM3RCxNQUFNLFNBQVMsR0FBRyxJQUFJLENBQUMsYUFBYSxDQUFDLHVCQUF1QixDQUFDO0VBQzdELE1BQU0sV0FBVyxHQUFHLElBQUksQ0FBQyxhQUFhLENBQUMscUJBQXFCLENBQUM7RUFDN0QsTUFBTSxhQUFhLEdBQUcsSUFBSSxDQUFDLGdCQUFnQixDQUFDLHFCQUFxQixDQUFDO0VBQ2xFLE1BQU0sTUFBTSxHQUFHLFFBQVEsQ0FBQyxlQUFlO0VBRXZDLElBQUksS0FBSyxHQUFHLElBQUk7RUFDaEIsSUFBSSxZQUFZLEdBQUcsSUFBSTtFQUN2QixJQUFJLGtCQUFrQjtFQUN0QixJQUFJLFdBQVcsR0FBRyxDQUFDLENBQUM7RUFDcEIsSUFBSSxjQUFjLEdBQUcsRUFBRTtFQUN2QixJQUFJLG9CQUFvQixHQUFHLENBQUEsS0FBTSxDQUFDLENBQUM7RUFFbkMsTUFBTSxVQUFVLEdBQUcsSUFBSSxJQUFJO0lBQ3pCLFNBQVMsQ0FBQyxlQUFlLENBQUMsWUFBWSxDQUFDO0lBQ3ZDLFNBQVMsQ0FBQyxXQUFXLEdBQUcsSUFBSSxJQUFJLEVBQUU7SUFDbEMsU0FBUyxDQUFDLE1BQU0sR0FBRyxDQUFDLElBQUk7RUFDMUIsQ0FBQzs7RUFFRDtFQUNBLE1BQU0sVUFBVSxHQUFHLENBQUEsS0FBTTtJQUN2QixTQUFTLENBQUMsU0FBUyxHQUFHLDZGQUE2RjtJQUNuSCxTQUFTLENBQUMsWUFBWSxDQUFDLFlBQVksRUFBRSxJQUFJLENBQUMsT0FBTyxDQUFDLGFBQWEsSUFBSSxVQUFVLENBQUM7SUFDOUUsU0FBUyxDQUFDLE1BQU0sR0FBRyxLQUFLO0VBQzFCLENBQUM7RUFFRCxNQUFNLFNBQVMsR0FBRyxDQUFBLEtBQU07SUFDdEIsSUFBSSxZQUFZLEVBQUUsT0FBTyxZQUFZO0lBRXJDLE1BQU0sR0FBRyxHQUFHLElBQUksQ0FBQyxPQUFPLENBQUMsU0FBUztJQUNsQyxNQUFNLEdBQUcsR0FBRyxHQUFHLE1BQU0sQ0FBQyxRQUFRLENBQUMsTUFBTSwyQkFBMkIsR0FDOUQsUUFBUSxrQkFBa0IsQ0FBQyxHQUFHLENBQUMsVUFBVSxXQUFXLEVBQUUsR0FDdEQsK0dBQStHO0lBRWpILFlBQVksR0FBRyxNQUFNLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxDQUM3QixJQUFJLENBQUMsUUFBUSxJQUFJO01BQ2hCLElBQUksQ0FBQyxRQUFRLENBQUMsRUFBRSxFQUFFLE1BQU0sSUFBSSxLQUFLLENBQUMsMEJBQTBCLFFBQVEsQ0FBQyxNQUFNLEVBQUUsQ0FBQztNQUM5RSxPQUFPLFFBQVEsQ0FBQyxJQUFJLENBQUMsQ0FBQztJQUN4QixDQUFDLENBQUMsQ0FDRCxJQUFJLENBQUMsSUFBSSxJQUFJO01BQ1osS0FBSyxHQUFHLENBQUMsSUFBSSxDQUFDLEtBQUssSUFBSSxFQUFFLEVBQUUsR0FBRyxDQUFDLElBQUksS0FBSztRQUN0QyxLQUFLLEVBQUUsSUFBSSxDQUFDLEtBQUssSUFBSSxFQUFFO1FBQ3ZCLEdBQUcsRUFBRSxJQUFJLENBQUMsR0FBRztRQUNiLE9BQU8sRUFBRSxJQUFJLENBQUMsT0FBTyxJQUFJLEVBQUU7UUFDM0IsU0FBUyxFQUFFLElBQUksQ0FBQyxTQUFTLElBQUksRUFBRTtRQUMvQixLQUFLLEVBQUUsSUFBSSxDQUFDLGFBQWEsSUFBSSxFQUFFO1FBQy9CLElBQUksRUFBRSxJQUFJLENBQUMsWUFBWTtRQUN2QixXQUFXLEVBQUUsU0FBUyxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUM7UUFDbEMsYUFBYSxFQUFFLFNBQVMsQ0FBQyxJQUFJLENBQUMsT0FBTyxDQUFDO1FBQ3RDLFVBQVUsRUFBRSxTQUFTLENBQUMsSUFBSSxDQUFDLFNBQVM7TUFDdEMsQ0FBQyxDQUFDLENBQUM7TUFFSCxPQUFPLEtBQUs7SUFDZCxDQUFDLENBQUMsQ0FDRCxLQUFLLENBQUMsS0FBSyxJQUFJO01BQ2Q7TUFDQSxZQUFZLEdBQUcsSUFBSTtNQUNuQixNQUFNLEtBQUs7SUFDYixDQUFDLENBQUM7SUFFSixPQUFPLFlBQVk7RUFDckIsQ0FBQztFQUVELE1BQU0sU0FBUyxHQUFHLEtBQUssSUFBSTtJQUN6QixNQUFNLEtBQUssR0FBRyxLQUFLLENBQUMsSUFBSSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUM7SUFDNUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxNQUFNLEVBQUU7SUFFbkIsV0FBVyxHQUFHLENBQUMsS0FBSyxHQUFHLEtBQUssQ0FBQyxNQUFNLElBQUksS0FBSyxDQUFDLE1BQU07SUFFbkQsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLElBQUksRUFBRSxRQUFRLEtBQUs7TUFDaEMsTUFBTSxRQUFRLEdBQUcsUUFBUSxLQUFLLFdBQVc7TUFDekMsSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsV0FBVyxFQUFFLFFBQVEsQ0FBQztNQUM1QyxJQUFJLENBQUMsWUFBWSxDQUFDLGVBQWUsRUFBRSxNQUFNLENBQUMsUUFBUSxDQUFDLENBQUM7TUFDcEQsSUFBSSxRQUFRLEVBQUUsSUFBSSxDQUFDLGNBQWMsQ0FBQztRQUFFLEtBQUssRUFBRTtNQUFVLENBQUMsQ0FBQztJQUN6RCxDQUFDLENBQUM7RUFDSixDQUFDO0VBRUQsTUFBTSxNQUFNLEdBQUcsT0FBTyxJQUFJO0lBQ3hCLGNBQWMsR0FBRyxPQUFPO0lBQ3hCLFdBQVcsR0FBRyxDQUFDLENBQUM7SUFDaEIsU0FBUyxDQUFDLFNBQVMsR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLE9BQU8sQ0FBQyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUM7RUFDckQsQ0FBQzs7RUFFRDtFQUNBO0VBQ0E7RUFDQSxNQUFNLFVBQVUsR0FBRyxDQUFBLEtBQU07SUFDdkIsSUFBSSxDQUFDLEtBQUssSUFBSSxDQUFDLEtBQUssQ0FBQyxNQUFNLEVBQUU7TUFDM0IsTUFBTSxDQUFDLEVBQUUsQ0FBQztNQUNWO0lBQ0Y7SUFFQSxNQUFNLENBQUMsS0FBSyxDQUFDLEtBQUssQ0FBQyxDQUFDLEVBQUUsVUFBVSxDQUFDLENBQUM7SUFDbEMsVUFBVSxDQUFDLEVBQUUsQ0FBQztFQUNoQixDQUFDO0VBRUQsTUFBTSxTQUFTLEdBQUcsQ0FBQSxLQUFNO0lBQ3RCLE1BQU0sS0FBSyxHQUFHLFNBQVMsQ0FBQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBRXBDLFdBQVcsQ0FBQyxNQUFNLEdBQUcsQ0FBQyxLQUFLLENBQUMsS0FBSztJQUVqQyxJQUFJLENBQUMsS0FBSyxFQUFFO01BQ1YsVUFBVSxDQUFDLENBQUM7TUFDWjtJQUNGO0lBRUEsSUFBSSxNQUFNLEdBQUcsS0FBSyxDQUFDLEtBQUssQ0FBQyxHQUFHLENBQUMsQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLENBQUMsR0FBRyxDQUFDLElBQUksQ0FBQzs7SUFFdkQ7SUFDQTtJQUNBLElBQUksTUFBTSxDQUFDLElBQUksQ0FBQyxLQUFLLElBQUksS0FBSyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUMsRUFBRSxNQUFNLEdBQUcsTUFBTSxDQUFDLE1BQU0sQ0FBQyxLQUFLLElBQUksS0FBSyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUM7SUFFN0YsTUFBTSxNQUFNLEdBQUcsQ0FBQSxLQUFNO01BQ25CLE1BQU0sT0FBTyxHQUFHLEtBQUssQ0FDbEIsR0FBRyxDQUFDLElBQUksS0FBSztRQUFFLElBQUk7UUFBRSxLQUFLLEVBQUUsU0FBUyxDQUFDLElBQUksRUFBRSxNQUFNO01BQUUsQ0FBQyxDQUFDLENBQUMsQ0FDdkQsTUFBTSxDQUFDLEtBQUssSUFBSSxLQUFLLENBQUMsS0FBSyxHQUFHLENBQUMsQ0FBQyxDQUNoQyxJQUFJLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxLQUFLLENBQUMsQ0FBQyxLQUFLLEdBQUcsQ0FBQyxDQUFDLEtBQUssQ0FBQyxDQUNqQyxLQUFLLENBQUMsQ0FBQyxFQUFFLFdBQVcsQ0FBQyxDQUNyQixHQUFHLENBQUMsS0FBSyxJQUFJLEtBQUssQ0FBQyxJQUFJLENBQUM7TUFFM0IsTUFBTSxDQUFDLE9BQU8sQ0FBQztNQUNmLFVBQVUsQ0FBQyxPQUFPLENBQUMsTUFBTSxHQUFHLEVBQUUsR0FBRyxJQUFJLENBQUMsT0FBTyxDQUFDLFdBQVcsSUFBSSxtQkFBbUIsQ0FBQztJQUNuRixDQUFDO0lBRUQsSUFBSSxLQUFLLEVBQUU7TUFDVCxNQUFNLENBQUMsQ0FBQztNQUNSO0lBQ0Y7SUFFQSxVQUFVLENBQUMsQ0FBQztJQUVaLFNBQVMsQ0FBQyxDQUFDLENBQ1IsSUFBSSxDQUFDLE1BQU07TUFDVjtNQUNBLElBQUksU0FBUyxDQUFDLEtBQUssQ0FBQyxLQUFLLENBQUMsS0FBSyxLQUFLLEVBQUUsTUFBTSxDQUFDLENBQUMsTUFDekMsU0FBUyxDQUFDLENBQUM7SUFDbEIsQ0FBQyxDQUFDLENBQ0QsS0FBSyxDQUFDLE1BQU0sVUFBVSxDQUFDLElBQUksQ0FBQyxPQUFPLENBQUMsV0FBVyxJQUFJLDJCQUEyQixDQUFDLENBQUM7RUFDckYsQ0FBQztFQUVELE1BQU0sTUFBTSxHQUFHLENBQUEsS0FBTSxNQUFNLENBQUMsU0FBUyxDQUFDLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQztFQUVoRSxNQUFNLE9BQU8sR0FBRyxJQUFJLElBQUk7SUFDdEIsSUFBSSxJQUFJLEtBQUssTUFBTSxDQUFDLENBQUMsRUFBRTtJQUV2QixJQUFJLElBQUksRUFBRTtNQUNSLElBQUksQ0FBQyxNQUFNLEdBQUcsS0FBSztNQUNuQixrQkFBa0IsR0FBRyxRQUFRLENBQUMsYUFBYTs7TUFFM0M7TUFDQTtNQUNBLEtBQUssSUFBSSxDQUFDLFdBQVc7SUFDdkI7SUFFQSxNQUFNLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsRUFBRSxJQUFJLENBQUM7SUFFL0MsSUFBSSxJQUFJLEVBQUU7TUFDUixvQkFBb0IsR0FBRyxJQUFBLGlDQUFrQixFQUFDLElBQUksRUFBRSxRQUFRLENBQUM7O01BRXpEO01BQ0E7TUFDQTtNQUNBO01BQ0E7TUFDQSxJQUFJLE1BQU0sQ0FBQyxVQUFVLENBQUMsT0FBTyxDQUFDLENBQUMsT0FBTyxFQUFFLEtBQUssQ0FBQyxLQUFLLENBQUM7UUFBRSxhQUFhLEVBQUU7TUFBSyxDQUFDLENBQUMsTUFDdkUsS0FBSyxDQUFDLEtBQUssQ0FBQztRQUFFLGFBQWEsRUFBRTtNQUFLLENBQUMsQ0FBQztNQUV6QyxTQUFTLENBQUMsQ0FBQyxDQUNSLElBQUksQ0FBQyxNQUFNO1FBQ1YsSUFBSSxNQUFNLENBQUMsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLEtBQUssRUFBRSxVQUFVLENBQUMsQ0FBQztNQUM1QyxDQUFDLENBQUMsQ0FDRCxLQUFLLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQztNQUVsQjtJQUNGO0lBRUEsb0JBQW9CLENBQUMsQ0FBQztJQUV0QixLQUFLLENBQUMsS0FBSyxHQUFHLEVBQUU7SUFDaEIsV0FBVyxDQUFDLE1BQU0sR0FBRyxJQUFJO0lBQ3pCLE1BQU0sQ0FBQyxFQUFFLENBQUM7SUFDVixVQUFVLENBQUMsRUFBRSxDQUFDO0lBRWQsSUFBSSxrQkFBa0IsSUFBSSxrQkFBa0IsQ0FBQyxXQUFXLEVBQUUsa0JBQWtCLENBQUMsS0FBSyxDQUFDO01BQUUsYUFBYSxFQUFFO0lBQUssQ0FBQyxDQUFDOztJQUUzRztJQUNBLE1BQU0sQ0FBQyxVQUFVLENBQUMsTUFBTTtNQUN0QixJQUFJLENBQUMsTUFBTSxDQUFDLENBQUMsRUFBRSxJQUFJLENBQUMsTUFBTSxHQUFHLElBQUk7SUFDbkMsQ0FBQyxFQUFFLEdBQUcsQ0FBQztFQUNULENBQUM7O0VBRUQ7RUFDQTtFQUNBLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyx5Q0FBeUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxPQUFPLElBQUk7SUFDdEYsT0FBTyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxLQUFLLElBQUk7TUFDekMsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLE9BQU8sQ0FBQyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUM7SUFDcEIsQ0FBQyxDQUFDO0VBQ0osQ0FBQyxDQUFDO0VBRUYsYUFBYSxDQUFDLE9BQU8sQ0FBQyxPQUFPLElBQUk7SUFDL0IsT0FBTyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxNQUFNLE9BQU8sQ0FBQyxLQUFLLENBQUMsQ0FBQztFQUN6RCxDQUFDLENBQUM7O0VBRUY7RUFDQTtFQUNBO0VBQ0EsSUFBSSxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxLQUFLLElBQUk7SUFDdEMsTUFBTSxVQUFVLEdBQUcsS0FBSyxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsdUJBQXVCLENBQUMsSUFDOUQsU0FBUyxDQUFDLFlBQVksR0FBRyxTQUFTLENBQUMsWUFBWTtJQUVqRCxJQUFJLENBQUMsVUFBVSxFQUFFLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztFQUN6QyxDQUFDLEVBQUU7SUFBRSxPQUFPLEVBQUU7RUFBTSxDQUFDLENBQUM7RUFFdEIsU0FBUyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxLQUFLLElBQUk7SUFDM0MsSUFBSSxDQUFDLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLFNBQVMsQ0FBQyxFQUFFO0lBQ3RDLElBQUksTUFBTSxDQUFDLHFCQUFxQixFQUFFLE1BQU0sQ0FBQyxxQkFBcUIsQ0FBQyxDQUFDO0lBQ2hFO0lBQ0EsTUFBTSxDQUFDLFVBQVUsQ0FBQyxNQUFNLE9BQU8sQ0FBQyxLQUFLLENBQUMsRUFBRSxDQUFDLENBQUM7RUFDNUMsQ0FBQyxDQUFDO0VBRUYsS0FBSyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxTQUFTLENBQUM7RUFFMUMsV0FBVyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxNQUFNO0lBQzFDLEtBQUssQ0FBQyxLQUFLLEdBQUcsRUFBRTtJQUNoQixTQUFTLENBQUMsQ0FBQztJQUNYLEtBQUssQ0FBQyxLQUFLLENBQUMsQ0FBQztFQUNmLENBQUMsQ0FBQztFQUVGLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxTQUFTLEVBQUUsS0FBSyxJQUFJO0lBQzVDLElBQUksS0FBSyxDQUFDLEdBQUcsS0FBSyxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsQ0FBQyxJQUFJLENBQUMsb0JBQW9CLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxhQUFhLENBQUMsT0FBTyxDQUFDLEVBQUU7TUFDaEcsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLE9BQU8sQ0FBQyxJQUFJLENBQUM7TUFDYjtJQUNGO0lBRUEsSUFBSSxDQUFDLE1BQU0sQ0FBQyxDQUFDLEVBQUU7SUFFZixJQUFJLEtBQUssQ0FBQyxHQUFHLEtBQUssUUFBUSxFQUFFO01BQzFCO01BQ0EsSUFBSSxRQUFRLENBQUMsYUFBYSxDQUFDLDRCQUE0QixDQUFDLEVBQUU7TUFDMUQsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLE9BQU8sQ0FBQyxLQUFLLENBQUM7TUFDZDtJQUNGO0lBRUEsSUFBSSxLQUFLLENBQUMsR0FBRyxLQUFLLFdBQVcsRUFBRTtNQUM3QixLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7TUFDdEIsU0FBUyxDQUFDLFdBQVcsR0FBRyxDQUFDLENBQUM7TUFDMUI7SUFDRjtJQUVBLElBQUksS0FBSyxDQUFDLEdBQUcsS0FBSyxTQUFTLEVBQUU7TUFDM0IsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLFNBQVMsQ0FBQyxXQUFXLEdBQUcsQ0FBQyxDQUFDO01BQzFCO0lBQ0Y7SUFFQSxJQUFJLEtBQUssQ0FBQyxHQUFHLEtBQUssT0FBTyxFQUFFO01BQ3pCLE1BQU0sTUFBTSxHQUFHLFdBQVcsSUFBSSxDQUFDLEdBQUcsY0FBYyxDQUFDLFdBQVcsQ0FBQyxHQUFHLGNBQWMsQ0FBQyxDQUFDLENBQUM7TUFDakYsSUFBSSxDQUFDLE1BQU0sRUFBRTtNQUViLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztNQUN0QixJQUFJLE1BQU0sQ0FBQyxxQkFBcUIsRUFBRSxNQUFNLENBQUMscUJBQXFCLENBQUMsQ0FBQztNQUNoRSxNQUFNLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsR0FBRyxDQUFDO01BQ2xDO0lBQ0Y7SUFFQSxJQUFJLEtBQUssQ0FBQyxHQUFHLEtBQUssS0FBSyxFQUFFOztJQUV6QjtJQUNBLE1BQU0sU0FBUyxHQUFHLEtBQUssQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLGdCQUFnQixDQUNqRCxzREFDRixDQUFDLENBQUM7SUFDRixJQUFJLENBQUMsU0FBUyxDQUFDLE1BQU0sRUFBRTtJQUV2QixNQUFNLEtBQUssR0FBRyxTQUFTLENBQUMsQ0FBQyxDQUFDO0lBQzFCLE1BQU0sSUFBSSxHQUFHLFNBQVMsQ0FBQyxTQUFTLENBQUMsTUFBTSxHQUFHLENBQUMsQ0FBQztJQUU1QyxJQUFJLEtBQUssQ0FBQyxRQUFRLElBQUksUUFBUSxDQUFDLGFBQWEsS0FBSyxLQUFLLEVBQUU7TUFDdEQsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQztJQUNkLENBQUMsTUFBTSxJQUFJLENBQUMsS0FBSyxDQUFDLFFBQVEsSUFBSSxRQUFRLENBQUMsYUFBYSxLQUFLLElBQUksRUFBRTtNQUM3RCxLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7TUFDdEIsS0FBSyxDQUFDLEtBQUssQ0FBQyxDQUFDO0lBQ2Y7RUFDRixDQUFDLENBQUM7QUFDSixDQUFDO0FBQUEsT0FBQSxDQUFBLFVBQUEsR0FBQSxVQUFBOzs7Ozs7Ozs7QUNqWUQsSUFBQSxjQUFBLEdBQUEsT0FBQTtBQVJBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUlBLE1BQU0sYUFBYSxHQUFHLHlCQUF5QjtBQUMvQyxNQUFNLFdBQVcsR0FBRyxtQ0FBbUM7QUFFdkQsTUFBTSxRQUFRLEdBQUcsR0FBRyxJQUFJO0VBQ3RCLElBQUksQ0FBQyxHQUFHLEVBQUU7RUFDVixHQUFHLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxTQUFTLENBQUM7RUFFL0IsR0FBRyxDQUFDLGdCQUFnQixDQUFDLHVCQUF1QixDQUFDLENBQUMsT0FBTyxDQUFDLElBQUksSUFBSTtJQUM1RCxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUM7SUFDWixJQUFJLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxZQUFZLEVBQUUsU0FBUyxFQUFFLFNBQVMsRUFBRSxPQUFPLENBQUM7SUFDbEUsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyx3QkFBd0IsQ0FBQztJQUMxRCxJQUFJLEtBQUssRUFBRSxLQUFLLENBQUMsV0FBVyxHQUFHLEVBQUU7RUFDbkMsQ0FBQyxDQUFDO0FBQ0osQ0FBQztBQUVELE1BQU0sU0FBUyxHQUFHLENBQUMsSUFBSSxFQUFFLE9BQU8sS0FBSztFQUNuQyxJQUFJLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxZQUFZLENBQUM7RUFDaEMsSUFBSSxDQUFDLGFBQWEsQ0FBQyx3QkFBd0IsQ0FBQyxDQUFDLFdBQVcsR0FBRyxPQUFPO0FBQ3BFLENBQUM7QUFFRCxNQUFNLFVBQVUsR0FBRyxJQUFJLElBQUk7RUFDekIsSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsWUFBWSxDQUFDO0VBQ25DLElBQUksQ0FBQyxhQUFhLENBQUMsd0JBQXdCLENBQUMsQ0FBQyxXQUFXLEdBQUcsRUFBRTtBQUMvRCxDQUFDOztBQUVEO0FBQ0EsTUFBTSxTQUFTLEdBQUcsSUFBSSxJQUFJO0VBQ3hCLE1BQU0sR0FBRyxHQUFHLElBQUksQ0FBQyxPQUFPLENBQUMsVUFBVSxDQUFDO0VBQ3BDLE1BQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxhQUFhLENBQUMsc0JBQXNCLENBQUM7RUFDeEQsTUFBTSxNQUFNLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxpQkFBaUIsQ0FBQztFQUVwRCxNQUFNLElBQUksR0FBRyxDQUFBLEtBQU07SUFDakIsTUFBTSxPQUFPLEdBQUcsSUFBSSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsU0FBUyxDQUFDO0lBRWxELE1BQU0sQ0FBQyxRQUFRLEdBQUcsT0FBTztJQUN6QixNQUFNLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxZQUFZLEVBQUUsT0FBTyxDQUFDLEVBQUM7SUFDL0MsTUFBTSxDQUFDLFlBQVksQ0FBQyxXQUFXLEVBQUUsTUFBTSxDQUFDLE9BQU8sQ0FBQyxDQUFDO0lBRWpELElBQUksSUFBSSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsU0FBUyxDQUFDLEVBQUU7TUFDdEMsSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsU0FBUyxDQUFDO01BQ2hDLEdBQUcsQ0FBQyxhQUFhLENBQUMsd0JBQXdCLENBQUMsQ0FBQyxXQUFXLEdBQUcsS0FBSyxDQUFDLEtBQUs7TUFDckUsR0FBRyxDQUFDLFNBQVMsQ0FBQyxHQUFHLENBQUMsU0FBUyxDQUFDO01BQzVCLE1BQU0sSUFBSSxHQUFHLEdBQUcsQ0FBQyxhQUFhLENBQUMsZ0NBQWdDLENBQUM7TUFDaEU7TUFDQSxJQUFJLElBQUksRUFBRSxJQUFJLENBQUMsS0FBSyxDQUFDO1FBQUUsYUFBYSxFQUFFLElBQUk7UUFBRSxZQUFZLEVBQUU7TUFBTSxDQUFDLENBQUM7SUFDcEUsQ0FBQyxNQUFNLElBQUksSUFBSSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLEVBQUU7TUFDM0MsSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDO01BQzlCLFNBQVMsQ0FBQyxJQUFJLEVBQUUsV0FBVyxDQUFDO0lBQzlCO0VBQ0YsQ0FBQztFQUVELElBQUksTUFBTSxDQUFDLGdCQUFnQixDQUFDLElBQUksQ0FBQyxDQUFDLE9BQU8sQ0FBQyxJQUFJLEVBQUU7SUFBRSxVQUFVLEVBQUUsSUFBSTtJQUFFLGVBQWUsRUFBRSxDQUFDLE9BQU87RUFBRSxDQUFDLENBQUM7RUFDakcsS0FBSyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxNQUFNLFVBQVUsQ0FBQyxJQUFJLENBQUMsQ0FBQztBQUN6RCxDQUFDO0FBRU0sTUFBTSxhQUFhLEdBQUcsQ0FBQSxLQUFNO0VBQ2pDLE1BQU0sSUFBSSxHQUFHLFFBQVEsQ0FBQyxlQUFlO0VBQ3JDLE1BQU0sS0FBSyxHQUFHLEtBQUssQ0FBQyxJQUFJLENBQUMsUUFBUSxDQUFDLGdCQUFnQixDQUFDLHVCQUF1QixDQUFDLENBQUM7RUFFNUUsS0FBSyxDQUFDLE9BQU8sQ0FBQyxTQUFTLENBQUM7O0VBRXhCO0VBQ0E7RUFDQSxRQUFRLENBQUMsZ0JBQWdCLENBQUMsUUFBUSxFQUFFLEtBQUssSUFBSTtJQUMzQyxNQUFNLElBQUksR0FBRyxLQUFLLENBQUMsTUFBTSxDQUFDLE9BQU8sSUFBSSxLQUFLLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyx1QkFBdUIsQ0FBQztJQUNsRixJQUFJLENBQUMsSUFBSSxFQUFFO0lBRVgsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxzQkFBc0IsQ0FBQztJQUN4RCxLQUFLLENBQUMsS0FBSyxHQUFHLEtBQUssQ0FBQyxLQUFLLENBQUMsSUFBSSxDQUFDLENBQUM7SUFFaEMsSUFBSSxDQUFDLEtBQUssQ0FBQyxLQUFLLElBQUksQ0FBQyxLQUFLLENBQUMsYUFBYSxDQUFDLENBQUMsRUFBRTtNQUMxQyxLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7TUFDdEIsS0FBSyxDQUFDLHdCQUF3QixDQUFDLENBQUM7TUFDaEMsU0FBUyxDQUFDLElBQUksRUFBRSxhQUFhLENBQUM7TUFDOUIsS0FBSyxDQUFDLEtBQUssQ0FBQyxDQUFDO01BQ2I7SUFDRjtJQUVBLFVBQVUsQ0FBQyxJQUFJLENBQUM7RUFDbEIsQ0FBQyxFQUFFLElBQUksQ0FBQztFQUVSLE1BQU0sS0FBSyxHQUFHLFFBQVEsQ0FBQyxhQUFhLENBQUMsd0JBQXdCLENBQUM7RUFDOUQsSUFBSSxDQUFDLEtBQUssRUFBRTtFQUVaLE1BQU0sSUFBSSxHQUFHLEtBQUssQ0FBQyxhQUFhLENBQUMsVUFBVSxDQUFDO0VBQzVDLElBQUksV0FBVztFQUNmLElBQUksVUFBVTtFQUNkLElBQUksb0JBQW9CLEdBQUcsQ0FBQSxLQUFNLENBQUMsQ0FBQztFQUVuQyxNQUFNLE1BQU0sR0FBRyxDQUFBLEtBQU0sQ0FBQyxLQUFLLENBQUMsTUFBTSxJQUFJLEtBQUssQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLFNBQVMsQ0FBQztFQUV6RSxNQUFNLElBQUksR0FBRyxDQUFBLEtBQU07SUFDakIsSUFBSSxNQUFNLENBQUMsQ0FBQyxFQUFFO0lBRWQsV0FBVyxHQUFHLFFBQVEsQ0FBQyxhQUFhO0lBQ3BDLFFBQVEsQ0FBQyxJQUFJLENBQUM7SUFDZCxNQUFNLENBQUMsWUFBWSxDQUFDLFVBQVUsQ0FBQztJQUMvQixLQUFLLENBQUMsTUFBTSxHQUFHLEtBQUs7SUFDcEIsSUFBSSxDQUFDLFNBQVMsQ0FBQyxHQUFHLENBQUMsV0FBVyxDQUFDO0lBQy9CLElBQUksQ0FBQyxLQUFLLENBQUMsUUFBUSxHQUFHLFFBQVE7SUFDOUIsb0JBQW9CLEdBQUcsSUFBQSxpQ0FBa0IsRUFBQyxLQUFLLEVBQUUsV0FBVyxDQUFDO0lBQzdELE1BQU0sQ0FBQyxxQkFBcUIsQ0FBQyxNQUFNLEtBQUssQ0FBQyxTQUFTLENBQUMsR0FBRyxDQUFDLFNBQVMsQ0FBQyxDQUFDOztJQUVsRTtJQUNBO0lBQ0EsSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDLG9CQUFvQixDQUFDLENBQUMsT0FBTyxFQUFFO01BQ25ELEtBQUssQ0FBQyxhQUFhLENBQUMsc0JBQXNCLENBQUMsQ0FBQyxLQUFLLENBQUM7UUFBRSxhQUFhLEVBQUU7TUFBSyxDQUFDLENBQUM7SUFDNUUsQ0FBQyxNQUFNO01BQ0wsSUFBSSxDQUFDLFlBQVksQ0FBQyxVQUFVLEVBQUUsSUFBSSxDQUFDO01BQ25DLElBQUksQ0FBQyxLQUFLLENBQUM7UUFBRSxhQUFhLEVBQUU7TUFBSyxDQUFDLENBQUM7SUFDckM7RUFDRixDQUFDO0VBRUQsTUFBTSxLQUFLLEdBQUcsQ0FBQSxLQUFNO0lBQ2xCLElBQUksQ0FBQyxNQUFNLENBQUMsQ0FBQyxFQUFFO0lBRWYsS0FBSyxDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsU0FBUyxDQUFDO0lBQ2pDLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLFdBQVcsQ0FBQztJQUNsQyxJQUFJLENBQUMsS0FBSyxDQUFDLFFBQVEsR0FBRyxFQUFFO0lBQ3hCLG9CQUFvQixDQUFDLENBQUM7SUFDdEIsVUFBVSxHQUFHLE1BQU0sQ0FBQyxVQUFVLENBQUMsTUFBTTtNQUFFLEtBQUssQ0FBQyxNQUFNLEdBQUcsSUFBSTtJQUFDLENBQUMsRUFBRSxHQUFHLENBQUM7SUFDbEUsSUFBSSxXQUFXLElBQUksV0FBVyxDQUFDLFdBQVcsRUFBRSxXQUFXLENBQUMsS0FBSyxDQUFDO01BQUUsYUFBYSxFQUFFO0lBQUssQ0FBQyxDQUFDO0VBQ3hGLENBQUM7RUFFRCxRQUFRLENBQUMsZ0JBQWdCLENBQUMsT0FBTyxFQUFFLEtBQUssSUFBSTtJQUMxQyxJQUFJLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLHVCQUF1QixDQUFDLEVBQUU7TUFDakQsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLElBQUksQ0FBQyxDQUFDO0lBQ1I7RUFDRixDQUFDLENBQUM7O0VBRUY7RUFDQTtFQUNBO0VBQ0EsUUFBUSxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxLQUFLLElBQUk7SUFDMUMsTUFBTSxJQUFJLEdBQUcsS0FBSyxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsK0VBQStFLENBQUM7SUFDbEgsSUFBSSxDQUFDLElBQUksRUFBRTtJQUVYLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztJQUN0QixLQUFLLENBQUMsZUFBZSxDQUFDLENBQUM7SUFDdkIsSUFBSSxDQUFDLENBQUM7RUFDUixDQUFDLEVBQUUsSUFBSSxDQUFDO0VBRVIsS0FBSyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxLQUFLLElBQUk7SUFDdkMsSUFBSSxLQUFLLENBQUMsTUFBTSxLQUFLLEtBQUssSUFBSSxLQUFLLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyx3QkFBd0IsQ0FBQyxFQUFFLEtBQUssQ0FBQyxDQUFDO0VBQ3ZGLENBQUMsQ0FBQztFQUVGLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxTQUFTLEVBQUUsS0FBSyxJQUFJO0lBQzVDLElBQUksQ0FBQyxNQUFNLENBQUMsQ0FBQyxFQUFFO0lBRWYsSUFBSSxLQUFLLENBQUMsR0FBRyxLQUFLLFFBQVEsRUFBRTtNQUMxQixLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7TUFDdEIsS0FBSyxDQUFDLENBQUM7TUFDUDtJQUNGO0lBRUEsSUFBSSxLQUFLLENBQUMsR0FBRyxLQUFLLEtBQUssRUFBRTs7SUFFekI7SUFDQSxNQUFNLFNBQVMsR0FBRyxLQUFLLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxnQkFBZ0IsQ0FBQyx3QkFBd0IsQ0FBQyxDQUFDLENBQzNFLE1BQU0sQ0FBQyxPQUFPLElBQUksT0FBTyxDQUFDLGNBQWMsQ0FBQyxDQUFDLENBQUMsTUFBTSxJQUFJLENBQUMsT0FBTyxDQUFDLFFBQVEsSUFDckUsTUFBTSxDQUFDLGdCQUFnQixDQUFDLE9BQU8sQ0FBQyxDQUFDLFVBQVUsS0FBSyxRQUFRLENBQUM7SUFDN0QsSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLEVBQUU7SUFFdkIsTUFBTSxLQUFLLEdBQUcsU0FBUyxDQUFDLENBQUMsQ0FBQztJQUMxQixNQUFNLElBQUksR0FBRyxTQUFTLENBQUMsU0FBUyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUM7SUFFNUMsSUFBSSxLQUFLLENBQUMsUUFBUSxLQUFLLFFBQVEsQ0FBQyxhQUFhLEtBQUssS0FBSyxJQUFJLFFBQVEsQ0FBQyxhQUFhLEtBQUssSUFBSSxDQUFDLEVBQUU7TUFDM0YsS0FBSyxDQUFDLGNBQWMsQ0FBQyxDQUFDO01BQ3RCLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQztJQUNkLENBQUMsTUFBTSxJQUFJLENBQUMsS0FBSyxDQUFDLFFBQVEsSUFBSSxRQUFRLENBQUMsYUFBYSxLQUFLLElBQUksRUFBRTtNQUM3RCxLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7TUFDdEIsS0FBSyxDQUFDLEtBQUssQ0FBQyxDQUFDO0lBQ2Y7RUFDRixDQUFDLENBQUM7QUFDSixDQUFDO0FBQUEsT0FBQSxDQUFBLGFBQUEsR0FBQSxhQUFBOzs7Ozs7Ozs7QUN6TEQ7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBLE1BQU0sUUFBUSxHQUFHLDBCQUEwQjtBQUMzQyxNQUFNLE1BQU0sR0FBRyx1RUFBdUU7QUFDdEYsTUFBTSxLQUFLLEdBQUcsaUJBQWlCO0FBQy9CLE1BQU0sUUFBUSxHQUFHLEVBQUUsR0FBRyxFQUFFLEdBQUcsRUFBRSxHQUFHLElBQUksRUFBQzs7QUFFckMsSUFBSSxPQUFPO0FBRVgsTUFBTSxPQUFPLEdBQUcsQ0FBQSxLQUFNO0VBQ3BCLElBQUk7SUFDRixPQUFPLElBQUksQ0FBQyxHQUFHLENBQUMsQ0FBQyxHQUFHLE1BQU0sQ0FBQyxNQUFNLENBQUMsWUFBWSxDQUFDLE9BQU8sQ0FBQyxLQUFLLENBQUMsSUFBSSxDQUFDLENBQUMsR0FBRyxRQUFRO0VBQ2hGLENBQUMsQ0FBQyxPQUFPLENBQUMsRUFBRTtJQUNWLE9BQU8sS0FBSztFQUNkO0FBQ0YsQ0FBQztBQUVELE1BQU0sVUFBVSxHQUFHLENBQUEsS0FBTSxJQUFJLE9BQU8sQ0FBQyxDQUFDLE9BQU8sRUFBRSxNQUFNLEtBQUs7RUFDeEQsSUFBSSxNQUFNLENBQUMsU0FBUyxFQUFFLE9BQU8sT0FBTyxDQUFDLE1BQU0sQ0FBQyxTQUFTLENBQUM7RUFDdEQsTUFBTSxNQUFNLEdBQUcsUUFBUSxDQUFDLGFBQWEsQ0FBQyxRQUFRLENBQUM7RUFDL0MsTUFBTSxDQUFDLEdBQUcsR0FBRyxNQUFNO0VBQ25CLE1BQU0sQ0FBQyxLQUFLLEdBQUcsSUFBSTtFQUNuQixNQUFNLENBQUMsTUFBTSxHQUFHLE1BQU0sT0FBTyxDQUFDLE1BQU0sQ0FBQyxTQUFTLENBQUM7RUFDL0MsTUFBTSxDQUFDLE9BQU8sR0FBRyxNQUFNO0VBQ3ZCLFFBQVEsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLE1BQU0sQ0FBQztBQUNuQyxDQUFDLENBQUM7O0FBRUY7QUFDQTtBQUNPLE1BQU0sZUFBZSxHQUFHLENBQUEsS0FBTTtFQUNuQyxJQUFJLE9BQU8sQ0FBQyxDQUFDLEVBQUUsT0FBTyxPQUFPLENBQUMsT0FBTyxDQUFDLENBQUM7RUFDdkMsSUFBSSxPQUFPLEVBQUUsT0FBTyxPQUFPO0VBRTNCLE9BQU8sR0FBRyxVQUFVLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxTQUFTLElBQUksSUFBSSxPQUFPLENBQUMsT0FBTyxJQUFJO0lBQzlELE1BQU0sR0FBRyxHQUFHLFFBQVEsQ0FBQyxhQUFhLENBQUMsS0FBSyxDQUFDO0lBQ3pDLEdBQUcsQ0FBQyxNQUFNLEdBQUcsSUFBSTtJQUNqQixRQUFRLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxHQUFHLENBQUM7SUFDOUIsTUFBTSxJQUFJLEdBQUcsRUFBRSxJQUFJO01BQ2pCLElBQUksRUFBRSxFQUFFO1FBQ04sSUFBSTtVQUFFLE1BQU0sQ0FBQyxZQUFZLENBQUMsT0FBTyxDQUFDLEtBQUssRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDLENBQUMsQ0FBQztRQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDO01BQzVFO01BQ0EsR0FBRyxDQUFDLE1BQU0sQ0FBQyxDQUFDO01BQ1osT0FBTyxHQUFHLElBQUk7TUFDZCxPQUFPLENBQUMsQ0FBQztJQUNYLENBQUM7SUFDRCxTQUFTLENBQUMsTUFBTSxDQUFDLEdBQUcsRUFBRTtNQUNwQixPQUFPLEVBQUUsUUFBUTtNQUNqQixRQUFRLEVBQUUsQ0FBQSxLQUFNLElBQUksQ0FBQyxJQUFJLENBQUM7TUFDMUIsZ0JBQWdCLEVBQUUsQ0FBQSxLQUFNLElBQUksQ0FBQyxLQUFLLENBQUM7TUFDbkMsa0JBQWtCLEVBQUUsQ0FBQSxLQUFNLElBQUksQ0FBQyxLQUFLO0lBQ3RDLENBQUMsQ0FBQztFQUNKLENBQUMsQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE1BQU07SUFBRSxPQUFPLEdBQUcsSUFBSTtFQUFDLENBQUMsQ0FBQztFQUVuQyxPQUFPLE9BQU87QUFDaEIsQ0FBQztBQUFBLE9BQUEsQ0FBQSxlQUFBLEdBQUEsZUFBQTtBQUVNLE1BQU0sYUFBYSxHQUFHLENBQUEsS0FBTTtFQUNqQyxNQUFNLElBQUksR0FBRyxDQUFBLEtBQU07SUFBRSxlQUFlLENBQUMsQ0FBQztFQUFDLENBQUM7RUFDeEMsTUFBTSxXQUFXLEdBQUcsRUFBRSxJQUFJLEVBQUUsQ0FBQyxPQUFPLElBQUksRUFBRSxDQUFDLE9BQU8sQ0FBQyx5QkFBeUIsQ0FBQztFQUU3RSxRQUFRLENBQUMsZ0JBQWdCLENBQUMsU0FBUyxFQUFFLEtBQUssSUFBSTtJQUFFLElBQUksV0FBVyxDQUFDLEtBQUssQ0FBQyxNQUFNLENBQUMsRUFBRSxJQUFJLENBQUMsQ0FBQztFQUFDLENBQUMsQ0FBQztFQUN4RixRQUFRLENBQUMsZ0JBQWdCLENBQUMsYUFBYSxFQUFFLEtBQUssSUFBSTtJQUNoRCxJQUFJLFdBQVcsQ0FBQyxLQUFLLENBQUMsTUFBTSxDQUFDLElBQUssS0FBSyxDQUFDLE1BQU0sQ0FBQyxPQUFPLElBQUksS0FBSyxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsMkRBQTJELENBQUUsRUFBRSxJQUFJLENBQUMsQ0FBQztFQUN0SixDQUFDLENBQUM7RUFDRixNQUFNLENBQUMsZ0JBQWdCLENBQUMsWUFBWSxFQUFFLE1BQU07SUFBRSxJQUFJLE1BQU0sQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQyxVQUFVLENBQUMsRUFBRSxJQUFJLENBQUMsQ0FBQztFQUFDLENBQUMsQ0FBQztFQUN4RyxJQUFJLE1BQU0sQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQyxVQUFVLENBQUMsRUFBRSxJQUFJLENBQUMsQ0FBQzs7RUFFdkQ7RUFDQTtFQUNBLE1BQU0sUUFBUSxHQUFHLElBQUksT0FBTyxDQUFDLENBQUM7RUFDOUIsUUFBUSxDQUFDLGdCQUFnQixDQUFDLFFBQVEsRUFBRSxLQUFLLElBQUk7SUFDM0MsTUFBTSxJQUFJLEdBQUcsV0FBVyxDQUFDLEtBQUssQ0FBQyxNQUFNLENBQUM7SUFDdEMsSUFBSSxDQUFDLElBQUksSUFBSSxLQUFLLENBQUMsZ0JBQWdCLElBQUksT0FBTyxDQUFDLENBQUMsRUFBRTtJQUNsRCxJQUFJLFFBQVEsQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUU7TUFDdEIsUUFBUSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUM7TUFDckI7SUFDRjtJQUNBLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQztJQUN0QixLQUFLLENBQUMsd0JBQXdCLENBQUMsQ0FBQztJQUNoQyxlQUFlLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxNQUFNO01BQzNCLFFBQVEsQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDO01BQ2xCLElBQUksQ0FBQyxhQUFhLENBQUMsQ0FBQztJQUN0QixDQUFDLENBQUM7RUFDSixDQUFDLEVBQUUsSUFBSSxDQUFDO0FBQ1YsQ0FBQztBQUFBLE9BQUEsQ0FBQSxhQUFBLEdBQUEsYUFBQTs7Ozs7Ozs7O2VDNUZjLENBQUMsUUFBUSxFQUFFLE1BQU0sR0FBRyxRQUFRLEtBQUssS0FBSyxDQUFDLFNBQVMsQ0FBQyxLQUFLLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDLENBQUM7QUFBQSxPQUFBLENBQUEsT0FBQSxHQUFBLFFBQUE7Ozs7Ozs7OztBQ0FoSDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNPLE1BQU0sa0JBQWtCLEdBQUcsQ0FBQyxPQUFPLEVBQUUsSUFBSSxLQUFLO0VBQ25ELE1BQU0sUUFBUSxHQUFHLE1BQU0sQ0FBQyxjQUFjO0VBQ3RDLElBQUksQ0FBQyxRQUFRLEVBQUUsT0FBTyxNQUFNLENBQUMsQ0FBQztFQUU5QixNQUFNLElBQUksR0FBRyxDQUFBLEtBQU07SUFDakIsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDLEVBQUUsTUFBTSxDQUFDLFdBQVcsR0FBRyxRQUFRLENBQUMsTUFBTSxHQUFHLFFBQVEsQ0FBQyxTQUFTLENBQUM7SUFFcEYsT0FBTyxDQUFDLEtBQUssQ0FBQyxXQUFXLENBQUMsS0FBSyxJQUFJLGlCQUFpQixFQUFFLEdBQUcsS0FBSyxJQUFJLENBQUM7SUFDbkUsT0FBTyxDQUFDLEtBQUssQ0FBQyxXQUFXLENBQUMsS0FBSyxJQUFJLG1CQUFtQixFQUFFLEdBQUcsUUFBUSxDQUFDLE1BQU0sR0FBRyxFQUFFLElBQUksQ0FBQztJQUNwRixPQUFPLENBQUMsS0FBSyxDQUFDLFdBQVcsQ0FBQyxLQUFLLElBQUksZUFBZSxFQUFFLEdBQUcsUUFBUSxDQUFDLFNBQVMsSUFBSSxDQUFDO0lBQzlFLE9BQU8sQ0FBQyxlQUFlLENBQUMsZUFBZSxFQUFFLEtBQUssR0FBRyxFQUFFLENBQUM7RUFDdEQsQ0FBQztFQUVELElBQUksQ0FBQyxDQUFDO0VBQ04sUUFBUSxDQUFDLGdCQUFnQixDQUFDLFFBQVEsRUFBRSxJQUFJLENBQUM7RUFDekMsUUFBUSxDQUFDLGdCQUFnQixDQUFDLFFBQVEsRUFBRSxJQUFJLENBQUM7RUFFekMsT0FBTyxNQUFNO0lBQ1gsT0FBTyxDQUFDLGVBQWUsQ0FBQyxlQUFlLENBQUM7SUFDeEMsUUFBUSxDQUFDLG1CQUFtQixDQUFDLFFBQVEsRUFBRSxJQUFJLENBQUM7SUFDNUMsUUFBUSxDQUFDLG1CQUFtQixDQUFDLFFBQVEsRUFBRSxJQUFJLENBQUM7RUFDOUMsQ0FBQztBQUNILENBQUM7QUFBQSxPQUFBLENBQUEsa0JBQUEsR0FBQSxrQkFBQTs7Ozs7Ozs7O0FDN0JELE1BQU0saUJBQWlCLEdBQUcsSUFBSTtBQUU5QixNQUFNLGNBQWMsR0FBRyxJQUFJLE9BQU8sQ0FBQyxDQUFDO0FBQ3BDLE1BQU0sWUFBWSxHQUFHLElBQUksT0FBTyxDQUFDLENBQUM7O0FBRWxDO0FBQ0EsTUFBTSxrQkFBa0IsR0FBRyxDQUFBLEtBQU0sT0FBTyxTQUFTLENBQUMsS0FBSyxLQUFLLFVBQVUsSUFDcEUsTUFBTSxDQUFDLFVBQVUsQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDLE9BQU87QUFFaEQsTUFBTSxnQkFBZ0IsR0FBRyxJQUFJLElBQUk7RUFDL0IsTUFBTSxRQUFRLEdBQUcsUUFBUSxDQUFDLGFBQWEsQ0FBQyxVQUFVLENBQUM7RUFDbkQsUUFBUSxDQUFDLEtBQUssR0FBRyxJQUFJO0VBQ3JCLFFBQVEsQ0FBQyxZQUFZLENBQUMsVUFBVSxFQUFFLEVBQUUsQ0FBQztFQUNyQyxRQUFRLENBQUMsS0FBSyxDQUFDLFFBQVEsR0FBRyxPQUFPO0VBQ2pDLFFBQVEsQ0FBQyxLQUFLLENBQUMsR0FBRyxHQUFHLEdBQUc7RUFDeEIsUUFBUSxDQUFDLEtBQUssQ0FBQyxJQUFJLEdBQUcsU0FBUztFQUMvQixRQUFRLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUM7RUFDbkMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxDQUFDO0VBRWpCLElBQUksTUFBTSxHQUFHLEtBQUs7RUFFbEIsSUFBSTtJQUNGLE1BQU0sR0FBRyxRQUFRLENBQUMsV0FBVyxDQUFDLE1BQU0sQ0FBQztFQUN2QyxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7SUFDZCxNQUFNLEdBQUcsS0FBSztFQUNoQjtFQUVBLFFBQVEsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLFFBQVEsQ0FBQztFQUNuQyxPQUFPLE1BQU07QUFDZixDQUFDOztBQUVEO0FBQ0E7QUFDQSxNQUFNLGVBQWUsR0FBRyxJQUFJLElBQUk7RUFDOUIsSUFBSSxTQUFTLENBQUMsU0FBUyxJQUFJLE1BQU0sQ0FBQyxlQUFlLEVBQUU7SUFDakQsT0FBTyxTQUFTLENBQUMsU0FBUyxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxLQUFLLENBQUMsTUFBTTtNQUNyRCxJQUFJLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxDQUFDLEVBQUUsTUFBTSxJQUFJLEtBQUssQ0FBQywwQkFBMEIsQ0FBQztJQUMxRSxDQUFDLENBQUM7RUFDSjtFQUVBLE9BQU8sZ0JBQWdCLENBQUMsSUFBSSxDQUFDLEdBQ3pCLE9BQU8sQ0FBQyxPQUFPLENBQUMsQ0FBQyxHQUNqQixPQUFPLENBQUMsTUFBTSxDQUFDLElBQUksS0FBSyxDQUFDLDBCQUEwQixDQUFDLENBQUM7QUFDM0QsQ0FBQztBQUVELE1BQU0sVUFBVSxHQUFHLE1BQU0sSUFBSTtFQUMzQixNQUFNLElBQUksR0FBRyxNQUFNLENBQUMsYUFBYSxDQUFDLGtCQUFrQixDQUFDO0VBRXJELElBQUksQ0FBQyxJQUFJLEVBQUU7RUFFWCxNQUFNLENBQUMsWUFBWSxDQUFDLGNBQWMsQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDLENBQUM7RUFFL0MsSUFBSSxDQUFDLFlBQVksQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDLEVBQUUsWUFBWSxDQUFDLEdBQUcsQ0FBQyxNQUFNLEVBQUUsSUFBSSxDQUFDLFdBQVcsQ0FBQztFQUV6RSxNQUFNLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxXQUFXLENBQUM7RUFDakM7RUFDQTtFQUNBLElBQUksQ0FBQyxXQUFXLEdBQUcsTUFBTSxDQUFDLE9BQU8sQ0FBQyxhQUFhLElBQUksWUFBWSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUM7RUFFM0UsY0FBYyxDQUFDLEdBQUcsQ0FBQyxNQUFNLEVBQUUsTUFBTSxDQUFDLFVBQVUsQ0FBQyxNQUFNO0lBQ2pELE1BQU0sQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLFdBQVcsQ0FBQztJQUNwQyxJQUFJLENBQUMsV0FBVyxHQUFHLFlBQVksQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDO0VBQzdDLENBQUMsRUFBRSxpQkFBaUIsQ0FBQyxDQUFDO0FBQ3hCLENBQUM7QUFFRCxNQUFNLGNBQWMsR0FBRyxDQUFDLE1BQU0sRUFBRSxHQUFHLEtBQUs7RUFDdEMsZUFBZSxDQUFDLEdBQUcsQ0FBQyxDQUNqQixJQUFJLENBQUMsTUFBTSxVQUFVLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FDOUIsS0FBSyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUM7QUFDcEIsQ0FBQztBQUVNLE1BQU0sYUFBYSxHQUFHLENBQUEsS0FBTTtFQUNqQztFQUNBLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxPQUFPLEVBQUUsS0FBSyxJQUFJO0lBQzFDLE1BQU0sTUFBTSxHQUFHLEtBQUssQ0FBQyxNQUFNO0lBRTNCLElBQUksQ0FBQyxNQUFNLElBQUksT0FBTyxNQUFNLENBQUMsT0FBTyxLQUFLLFVBQVUsRUFBRTtJQUVyRCxNQUFNLE1BQU0sR0FBRyxNQUFNLENBQUMsT0FBTyxDQUFDLG1CQUFtQixDQUFDO0lBRWxELElBQUksQ0FBQyxNQUFNLEVBQUU7SUFFYixLQUFLLENBQUMsY0FBYyxDQUFDLENBQUM7SUFFdEIsTUFBTSxHQUFHLEdBQUcsTUFBTSxDQUFDLE9BQU8sQ0FBQyxRQUFRLElBQUksTUFBTSxDQUFDLFFBQVEsQ0FBQyxJQUFJO0lBQzNELE1BQU0sS0FBSyxHQUFHLE1BQU0sQ0FBQyxPQUFPLENBQUMsVUFBVSxJQUFJLFFBQVEsQ0FBQyxLQUFLO0lBRXpELElBQUksa0JBQWtCLENBQUMsQ0FBQyxFQUFFO01BQ3hCLFNBQVMsQ0FBQyxLQUFLLENBQUM7UUFBRSxLQUFLO1FBQUU7TUFBSSxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsS0FBSyxJQUFJO1FBQzdDO1FBQ0EsSUFBSSxLQUFLLElBQUksS0FBSyxDQUFDLElBQUksS0FBSyxZQUFZLEVBQUU7UUFDMUMsY0FBYyxDQUFDLE1BQU0sRUFBRSxHQUFHLENBQUM7TUFDN0IsQ0FBQyxDQUFDO01BQ0Y7SUFDRjtJQUVBLGNBQWMsQ0FBQyxNQUFNLEVBQUUsR0FBRyxDQUFDO0VBQzdCLENBQUMsQ0FBQztBQUNKLENBQUM7QUFBQSxPQUFBLENBQUEsYUFBQSxHQUFBLGFBQUE7OztBQ2xHRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EiLCJmaWxlIjoiZ2VuZXJhdGVkLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXNDb250ZW50IjpbIihmdW5jdGlvbigpe2Z1bmN0aW9uIHIoZSxuLHQpe2Z1bmN0aW9uIG8oaSxmKXtpZighbltpXSl7aWYoIWVbaV0pe3ZhciBjPVwiZnVuY3Rpb25cIj09dHlwZW9mIHJlcXVpcmUmJnJlcXVpcmU7aWYoIWYmJmMpcmV0dXJuIGMoaSwhMCk7aWYodSlyZXR1cm4gdShpLCEwKTt2YXIgYT1uZXcgRXJyb3IoXCJDYW5ub3QgZmluZCBtb2R1bGUgJ1wiK2krXCInXCIpO3Rocm93IGEuY29kZT1cIk1PRFVMRV9OT1RfRk9VTkRcIixhfXZhciBwPW5baV09e2V4cG9ydHM6e319O2VbaV1bMF0uY2FsbChwLmV4cG9ydHMsZnVuY3Rpb24ocil7dmFyIG49ZVtpXVsxXVtyXTtyZXR1cm4gbyhufHxyKX0scCxwLmV4cG9ydHMscixlLG4sdCl9cmV0dXJuIG5baV0uZXhwb3J0c31mb3IodmFyIHU9XCJmdW5jdGlvblwiPT10eXBlb2YgcmVxdWlyZSYmcmVxdWlyZSxpPTA7aTx0Lmxlbmd0aDtpKyspbyh0W2ldKTtyZXR1cm4gb31yZXR1cm4gcn0pKCkiLCIvKiBHaG9zdCBmcmFtZXNcbi8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgIFBvcnRhbCAoc2lnbnVwLCBzaWduaW4sIGFjY291bnQsIG5vdGlmaWNhdGlvbnMpIGFuZCBjb21tZW50cy11aSByZW5kZXJcbiAgIGludG8gc2FtZS1vcmlnaW4gaWZyYW1lcywgb3V0IG9mIHJlYWNoIG9mIHRoZSBwYWdlJ3MgQ1NTLiBUaGlzIHB1dHMgdGhlXG4gICB0aGVtZSdzIHN0eWxlcyBpbnRvIHRoZW06IHRoZSBHb2xvcyBUZXh0IGZvbnQsIGFuZCB0aGUgYnVpbHQgZ2hvc3QtcG9ydGFsLmNzcyBvclxuICAgZ2hvc3QtY29tbWVudHMuY3NzIGFzIGEgPHN0eWxlPiBhdCB0aGUgZW5kIG9mIHRoZSBmcmFtZSdzIGhlYWQgKHRoZSBVUkxzXG4gICBjb21lIGZyb20gPGxpbmsgZGF0YS1naG9zdC1mcmFtZS1jc3M+IGluIHRoZSB0ZW1wbGF0ZXMpLiBJdCBhbHNvIG1pcnJvcnNcbiAgIHRoZSBzaXRlJ3MgLmRhcmsgb250byB0aGUgZnJhbWUncyA8aHRtbD4gYXMgLnNpbXBseS1kYXJrLlxuXG4gICBHaG9zdCBjcmVhdGVzIHRoZXNlIGZyYW1lcyBsYXppbHkgYW5kIHJlLWNyZWF0ZXMgdGhlbSAoUG9ydGFsIG1vdW50cyBhIG5ld1xuICAgcG9wdXAgZnJhbWUgb24gZXZlcnkgb3BlbiksIHNvIGEgTXV0YXRpb25PYnNlcnZlciBwbHVzIGVhY2ggZnJhbWUncyBsb2FkXG4gICBldmVudCBmaW5kIHRoZW07IGEgZG9jdW1lbnQgaXMgc3R5bGVkIG9uY2UuIElmIGFueXRoaW5nIGhlcmUgZmFpbHMgdGhlXG4gICBmcmFtZXMgc2ltcGx5IGtlZXAgR2hvc3QncyBvd24gbG9vay5cbi8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0gKi9cblxuY29uc3QgRlJBTUVTID0ge1xuICAncG9ydGFsLXBvcHVwJzogJ3BvcnRhbCcsXG4gICdwb3J0YWwtbm90aWZpY2F0aW9uJzogJ3BvcnRhbCcsXG4gICdjb21tZW50cy1mcmFtZSc6ICdjb21tZW50cycsXG4gIC8vIGNvbW1lbnRzLXVpIG9wZW5zIGl0cyBkaWFsb2dzIGluIGEgZnVsbC1zY3JlZW4gZnJhbWUgdGl0bGVkIGJ5IHRoZSBwb3B1cCB0eXBlXG4gIGFkZERldGFpbHNQb3B1cDogJ2NvbW1lbnRzJyxcbiAgcmVwb3J0UG9wdXA6ICdjb21tZW50cycsXG4gIGN0YVBvcHVwOiAnY29tbWVudHMnLFxuICBkZWxldGVQb3B1cDogJ2NvbW1lbnRzJ1xufVxuXG5jb25zdCBTVFlMRV9JRCA9ICdzaW1wbHktZnJhbWUtY3NzJ1xuY29uc3QgRk9OVF9JRCA9ICdzaW1wbHktZnJhbWUtZm9udCdcblxuY29uc3Qgcm9vdEVsID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50XG5jb25zdCBjc3NUZXh0ID0ge31cblxuY29uc3QgaXNEYXJrID0gKCkgPT4gcm9vdEVsLmNsYXNzTGlzdC5jb250YWlucygnZGFyaycpXG5cbmNvbnN0IGZyYW1lS2luZCA9IGZyYW1lID0+IEZSQU1FU1tmcmFtZS5nZXRBdHRyaWJ1dGUoJ3RpdGxlJyldXG5cbmNvbnN0IGZyYW1lRG9jdW1lbnQgPSBmcmFtZSA9PiB7XG4gIHRyeSB7XG4gICAgY29uc3QgZG9jID0gZnJhbWUuY29udGVudERvY3VtZW50XG4gICAgcmV0dXJuIGRvYyAmJiBkb2MuaGVhZCAmJiBkb2MuZG9jdW1lbnRFbGVtZW50ID8gZG9jIDogbnVsbFxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIHJldHVybiBudWxsIC8vIG5vdCBzYW1lLW9yaWdpbiBhZnRlciBhbGw6IGxlYXZlIGl0IGFsb25lXG4gIH1cbn1cblxuY29uc3QgZnJhbWVMaXN0ID0gKCkgPT4gQXJyYXkuZnJvbShkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFxuICBPYmplY3Qua2V5cyhGUkFNRVMpLm1hcCh0aXRsZSA9PiBgaWZyYW1lW3RpdGxlPVwiJHt0aXRsZX1cIl1gKS5qb2luKCcsJylcbikpXG5cbmNvbnN0IHN5bmNUaGVtZSA9IGRvYyA9PiBkb2MuZG9jdW1lbnRFbGVtZW50LmNsYXNzTGlzdC50b2dnbGUoJ3NpbXBseS1kYXJrJywgaXNEYXJrKCkpXG5cbi8vIGNvbW1lbnRzLXVpIGRpYWxvZ3MgbGl2ZSBpbiBhIGZ1bGwtc2NyZWVuIGZyYW1lIG92ZXIgdGhlIHBhZ2U6IGl0IG11c3Qgc3RheSB0cmFuc3BhcmVudFxuY29uc3QgUE9QVVBfVElUTEVTID0gWydhZGREZXRhaWxzUG9wdXAnLCAncmVwb3J0UG9wdXAnLCAnY3RhUG9wdXAnLCAnZGVsZXRlUG9wdXAnXVxuY29uc3QgbWFya1BvcHVwID0gKGZyYW1lLCBkb2MpID0+IHtcbiAgaWYgKCFQT1BVUF9USVRMRVMuaW5jbHVkZXMoZnJhbWUuZ2V0QXR0cmlidXRlKCd0aXRsZScpKSkgcmV0dXJuXG4gIGlmIChkb2MuZG9jdW1lbnRFbGVtZW50LmNsYXNzTGlzdC5jb250YWlucygnc2ltcGx5LWNvbW1lbnRzLXBvcHVwJykpIHJldHVyblxuICBkb2MuZG9jdW1lbnRFbGVtZW50LmNsYXNzTGlzdC5hZGQoJ3NpbXBseS1jb21tZW50cy1wb3B1cCcpXG5cbiAgLy8gwqvQodC+0YXRgNCw0L3QuNGC0YzCuyBpbiB0aGUgcHJvZmlsZSBkaWFsb2cgaGFzIG5vIGJ1c3kgc3RhdGUgb2YgaXRzIG93bjogc2hvdyB0aGVcbiAgLy8gZG90cyB1bnRpbCB0aGUgZGlhbG9nIGNsb3NlcyAoaXQgY2xvc2VzIG9uIHN1Y2Nlc3MpLiBXaXRoIGFuIGVtcHR5IG5hbWVcbiAgLy8gR2hvc3QgYW5zd2VycyBhdCBvbmNlIHdpdGggYW4gZXJyb3IsIHNvIG5vIGRvdHMgdGhlbjsgaWYgdGhlIHNhdmUgZmFpbHNcbiAgLy8gdGhlIGRpYWxvZyBzdGF5cyBvcGVuIGFuZCB0aGUgYnV0dG9uIGNvbWVzIGJhY2sgYWZ0ZXIgYSBmZXcgc2Vjb25kcy5cbiAgZG9jLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgIGNvbnN0IGJ1dHRvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0ICYmIGV2ZW50LnRhcmdldC5jbG9zZXN0KCdbZGF0YS10ZXN0aWQ9XCJzYXZlLWJ1dHRvblwiXScpXG4gICAgaWYgKCFidXR0b24pIHJldHVyblxuICAgIGNvbnN0IG5hbWUgPSBkb2MucXVlcnlTZWxlY3RvcignW2RhdGEtdGVzdGlkPVwibmFtZS1pbnB1dFwiXScpXG4gICAgaWYgKG5hbWUgJiYgIW5hbWUudmFsdWUudHJpbSgpKSByZXR1cm5cbiAgICBidXR0b24uY2xhc3NMaXN0LmFkZCgnc2ltcGx5LWJ1c3knKVxuICAgIHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IGJ1dHRvbi5jbGFzc0xpc3QucmVtb3ZlKCdzaW1wbHktYnVzeScpLCA4MDAwKVxuICB9LCB0cnVlKVxufVxuXG4vLyBQb3J0YWwgYW5kIGNvbW1lbnRzLXVpIGFkZCB0aGVpciBvd24gPHN0eWxlPiB0byB0aGUgaGVhZCB3aGlsZSBtb3VudGluZztcbi8vIG91cnMgaGFzIHRvIHN0YXkgYWZ0ZXIgaXQgdG8gd2luIGF0IGVxdWFsIHNwZWNpZmljaXR5LlxuY29uc3Qga2VlcExhc3QgPSAoZG9jLCBzdHlsZSkgPT4ge1xuICBpZiAoZG9jLmhlYWQubGFzdEVsZW1lbnRDaGlsZCAhPT0gc3R5bGUpIGRvYy5oZWFkLmFwcGVuZENoaWxkKHN0eWxlKVxufVxuXG5jb25zdCBzdHlsZURvY3VtZW50ID0gZnJhbWUgPT4ge1xuICBjb25zdCBkb2MgPSBmcmFtZURvY3VtZW50KGZyYW1lKVxuICBjb25zdCBjc3MgPSBjc3NUZXh0W2ZyYW1lS2luZChmcmFtZSldXG4gIGlmICghZG9jKSByZXR1cm5cblxuICBzeW5jVGhlbWUoZG9jKVxuICBtYXJrUG9wdXAoZnJhbWUsIGRvYylcbiAgaWYgKCFjc3MpIHJldHVyblxuXG4gIGxldCBzdHlsZSA9IGRvYy5nZXRFbGVtZW50QnlJZChTVFlMRV9JRClcbiAgaWYgKHN0eWxlKSByZXR1cm4ga2VlcExhc3QoZG9jLCBzdHlsZSlcblxuICBjb25zdCBmb250ID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignbGlua1tocmVmKj1cImZvbnRzLmdvb2dsZWFwaXMuY29tXCJdW2hyZWYqPVwiR29sb3NcIl0nKVxuICBpZiAoZm9udCAmJiAhZG9jLmdldEVsZW1lbnRCeUlkKEZPTlRfSUQpKSB7XG4gICAgY29uc3QgbGluayA9IGRvYy5jcmVhdGVFbGVtZW50KCdsaW5rJylcbiAgICBsaW5rLmlkID0gRk9OVF9JRFxuICAgIGxpbmsucmVsID0gJ3N0eWxlc2hlZXQnXG4gICAgbGluay5ocmVmID0gZm9udC5ocmVmXG4gICAgZG9jLmhlYWQuYXBwZW5kQ2hpbGQobGluaylcbiAgfVxuXG4gIHN0eWxlID0gZG9jLmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJylcbiAgc3R5bGUuaWQgPSBTVFlMRV9JRFxuICBzdHlsZS50ZXh0Q29udGVudCA9IGNzc1xuICBkb2MuaGVhZC5hcHBlbmRDaGlsZChzdHlsZSlcblxuICBuZXcgd2luZG93Lk11dGF0aW9uT2JzZXJ2ZXIoKCkgPT4ga2VlcExhc3QoZG9jLCBzdHlsZSkpLm9ic2VydmUoZG9jLmhlYWQsIHsgY2hpbGRMaXN0OiB0cnVlIH0pXG59XG5cbmNvbnN0IHdhdGNoRnJhbWUgPSBmcmFtZSA9PiB7XG4gIGlmIChmcmFtZS5kYXRhc2V0LnNpbXBseUZyYW1lKSByZXR1cm5cbiAgZnJhbWUuZGF0YXNldC5zaW1wbHlGcmFtZSA9ICd0cnVlJ1xuXG4gIC8vIHNyY2RvYyBhbmQgYWJvdXQ6YmxhbmsgZnJhbWVzIHN3YXAgdGhlaXIgZG9jdW1lbnQgb24gbG9hZFxuICBmcmFtZS5hZGRFdmVudExpc3RlbmVyKCdsb2FkJywgKCkgPT4gc3R5bGVEb2N1bWVudChmcmFtZSkpXG4gIHN0eWxlRG9jdW1lbnQoZnJhbWUpXG59XG5cbmNvbnN0IHNjYW4gPSAoKSA9PiBmcmFtZUxpc3QoKS5mb3JFYWNoKHdhdGNoRnJhbWUpXG5cbmNvbnN0IGxvYWRDc3MgPSAoKSA9PiBBcnJheS5mcm9tKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2xpbmtbZGF0YS1naG9zdC1mcmFtZS1jc3NdJykpLm1hcChsaW5rID0+IHtcbiAgY29uc3Qga2luZCA9IGxpbmsuZGF0YXNldC5naG9zdEZyYW1lQ3NzXG5cbiAgcmV0dXJuIHdpbmRvdy5mZXRjaChsaW5rLmhyZWYsIHsgY3JlZGVudGlhbHM6ICdzYW1lLW9yaWdpbicgfSlcbiAgICAudGhlbihyZXNwb25zZSA9PiB7XG4gICAgICBpZiAoIXJlc3BvbnNlLm9rKSB0aHJvdyBuZXcgRXJyb3IoYCR7bGluay5ocmVmfSByZXNwb25kZWQgJHtyZXNwb25zZS5zdGF0dXN9YClcbiAgICAgIHJldHVybiByZXNwb25zZS50ZXh0KClcbiAgICB9KVxuICAgIC50aGVuKHRleHQgPT4ge1xuICAgICAgY3NzVGV4dFtraW5kXSA9IHRleHRcbiAgICAgIGZyYW1lTGlzdCgpLmZpbHRlcihmcmFtZSA9PiBmcmFtZUtpbmQoZnJhbWUpID09PSBraW5kKS5mb3JFYWNoKHN0eWxlRG9jdW1lbnQpXG4gICAgfSlcbiAgICAuY2F0Y2goKCkgPT4ge30pIC8vIEdob3N0J3MgZGVmYXVsdCBsb29rIHN0YXlzXG59KVxuXG5leHBvcnQgY29uc3QgaW5pdEdob3N0RnJhbWVzID0gKCkgPT4ge1xuICBpZiAoISgnTXV0YXRpb25PYnNlcnZlcicgaW4gd2luZG93KSB8fCAhd2luZG93LmZldGNoKSByZXR1cm5cblxuICBsb2FkQ3NzKClcbiAgc2NhbigpXG5cbiAgbmV3IHdpbmRvdy5NdXRhdGlvbk9ic2VydmVyKHNjYW4pLm9ic2VydmUoZG9jdW1lbnQuYm9keSwgeyBjaGlsZExpc3Q6IHRydWUsIHN1YnRyZWU6IHRydWUgfSlcblxuICAvLyB0aGUgdGhlbWUgdG9nZ2xlIGFuZCB0aGUgc3lzdGVtIHRoZW1lXG4gIG5ldyB3aW5kb3cuTXV0YXRpb25PYnNlcnZlcigoKSA9PiBmcmFtZUxpc3QoKS5mb3JFYWNoKGZyYW1lID0+IHtcbiAgICBjb25zdCBkb2MgPSBmcmFtZURvY3VtZW50KGZyYW1lKVxuICAgIGlmIChkb2MpIHN5bmNUaGVtZShkb2MpXG4gIH0pKS5vYnNlcnZlKHJvb3RFbCwgeyBhdHRyaWJ1dGVzOiB0cnVlLCBhdHRyaWJ1dGVGaWx0ZXI6IFsnY2xhc3MnXSB9KVxufVxuIiwiLyogU2l0ZS13aWRlIGJlaGF2aW91ciBvZiB0aGUgcmVkZXNpZ24uIFBhZ2VzIGFyZSByZW5kZXJlZCBieSBHaG9zdDsgdGhpcyBvbmx5XG4gICBlbmhhbmNlcyB0aGVtOiB0aGUgc3RpY2t5IHBvc3QgYmFyLCB0aGVtZSB0b2dnbGUgYW5kIHRoZW1lZCBpbWFnZXMsIEdob3N0XG4gICBjb21tZW50cyBjb2xvdXJzLCBzaGFyZSwgc2VhcmNoIGFuZCB0aGUgc3Vic2NyaWJlIGRpYWxvZy4gKi9cblxuaW1wb3J0ICcuL25hdmlnYXRpb24nXG5cbmltcG9ydCBkb2NTZWxlY3RvckFsbCBmcm9tICcuL3V0aWwvZG9jdW1lbnQtcXVlcnktc2VsZWN0b3ItYWxsJ1xuaW1wb3J0IHsgaW5pdFNoYXJlTGluayB9IGZyb20gJy4vdXRpbC9zaGFyZS1saW5rJ1xuaW1wb3J0IHsgaW5pdFNlYXJjaCB9IGZyb20gJy4vc2VhcmNoJ1xuaW1wb3J0IHsgaW5pdFN1YnNjcmliZSB9IGZyb20gJy4vc3Vic2NyaWJlJ1xuaW1wb3J0IHsgaW5pdFR1cm5zdGlsZSB9IGZyb20gJy4vdHVybnN0aWxlJ1xuaW1wb3J0IHsgaW5pdEdob3N0RnJhbWVzIH0gZnJvbSAnLi9naG9zdC1mcmFtZXMnXG5cbmNvbnN0IHNpbXBseVNldHVwID0gKCkgPT4ge1xuICBjb25zdCByb290RWwgPSBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnRcbiAgY29uc3QgZG9jdW1lbnRCb2R5ID0gZG9jdW1lbnQuYm9keVxuXG4gIC8qIEdob3N0J3MgUG9ydGFsIGFuZCBjb21tZW50cyBmcmFtZXNcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICAvLyBUaGUgYmxvZydzIGxvb2sgaW5zaWRlIEdob3N0J3Mgb3duIGlmcmFtZXMgKHNyYy9qcy9naG9zdC1mcmFtZXMuanMpLlxuICBpbml0R2hvc3RGcmFtZXMoKVxuXG4gIC8qIFNoYXJlIC8gY29weSBsaW5rXG4gIC8qIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0gKi9cbiAgLy8gQm91bmQgZmlyc3Q6IGl0IG9ubHkgbmVlZHMgYSBkZWxlZ2F0ZWQgZG9jdW1lbnQgbGlzdGVuZXIsIHNvIGl0IHN0YXlzXG4gIC8vIHdvcmtpbmcgZXZlbiBpZiBhIGxhdGVyIGJsb2NrIGJlbG93IHRocm93cyBvbiBzb21lIHRlbXBsYXRlLlxuICBpbml0U2hhcmVMaW5rKClcblxuICAvKiBQb3N0IGJhclxuICAvKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG4gIC8vIE9uIGEgcG9zdCB0aGUgYmFyIHN0aWNrczogaXQgaGlkZXMgd2hpbGUgcmVhZGluZyBkb3duLCBjb21lcyBiYWNrIG9uIGFueVxuICAvLyBzY3JvbGwgdXAsIGFuZCBvbmNlIHRoZSBwYWdlIGhhcyBtb3ZlZCBpdCBjYXN0cyBhIHNvZnQgc2hhZG93IGluc3RlYWQgb2YgYVxuICAvLyBkaXZpZGVyLiBPbiBsaXN0cyBpdCBzaW1wbHkgc2Nyb2xscyBhd2F5IHdpdGggdGhlIHBhZ2UgKENTUykuXG4gIGNvbnN0IHN0aWNreUJhciA9ICgpID0+IHtcbiAgICBjb25zdCBiYXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1iYXJdJylcbiAgICBpZiAoIWJhciB8fCAhZG9jdW1lbnRCb2R5LmNsYXNzTGlzdC5jb250YWlucygnaXMtcG9zdCcpKSByZXR1cm5cblxuICAgIGxldCBsYXN0WSA9IE1hdGgubWF4KHdpbmRvdy5zY3JvbGxZLCAwKVxuICAgIGxldCBmcmFtZVxuXG4gICAgY29uc3QgdXBkYXRlID0gKCkgPT4ge1xuICAgICAgZnJhbWUgPSB1bmRlZmluZWRcbiAgICAgIGNvbnN0IHkgPSBNYXRoLm1heCh3aW5kb3cuc2Nyb2xsWSwgMClcblxuICAgICAgYmFyLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWxpZnRlZCcsIHkgPiA4KVxuICAgICAgaWYgKE1hdGguYWJzKHkgLSBsYXN0WSkgPCA2KSByZXR1cm5cblxuICAgICAgYmFyLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWhpZGRlbicsIHkgPiBsYXN0WSAmJiB5ID4gMTIwICYmICFiYXIuY29udGFpbnMoZG9jdW1lbnQuYWN0aXZlRWxlbWVudCkpXG4gICAgICBsYXN0WSA9IHlcbiAgICB9XG5cbiAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcignc2Nyb2xsJywgKCkgPT4ge1xuICAgICAgaWYgKCFmcmFtZSkgZnJhbWUgPSB3aW5kb3cucmVxdWVzdEFuaW1hdGlvbkZyYW1lKHVwZGF0ZSlcbiAgICB9LCB7IHBhc3NpdmU6IHRydWUgfSlcblxuICAgIGJhci5hZGRFdmVudExpc3RlbmVyKCdmb2N1c2luJywgKCkgPT4gYmFyLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLWhpZGRlbicpKVxuICAgIHVwZGF0ZSgpXG4gIH1cblxuICBzdGlja3lCYXIoKVxuXG4gIC8qIERhcmsgTW9kZVxuICAvKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG4gIC8vIFRoZSBpY29uIHNob3dzIHRoZSB0aGVtZSB0aGUgYnV0dG9uIHN3aXRjaGVzIHRvLlxuICBjb25zdCB1cGRhdGVUaGVtZUljb25zID0gKCkgPT4ge1xuICAgIGRvY1NlbGVjdG9yQWxsKCcuanMtZGFyay1tb2RlJykuZm9yRWFjaChidXR0b24gPT4ge1xuICAgICAgY29uc3QgbW9vbkljb24gPSBidXR0b24ucXVlcnlTZWxlY3RvcignLmljb24tLW1vb24nKVxuICAgICAgY29uc3Qgc3VubnlJY29uID0gYnV0dG9uLnF1ZXJ5U2VsZWN0b3IoJy5pY29uLS1zdW5ueScpXG5cbiAgICAgIGlmICghbW9vbkljb24gfHwgIXN1bm55SWNvbikgcmV0dXJuXG5cbiAgICAgIGNvbnN0IGlzRGFyayA9IHJvb3RFbC5jbGFzc0xpc3QuY29udGFpbnMoJ2RhcmsnKVxuICAgICAgbW9vbkljb24uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgaXNEYXJrKVxuICAgICAgc3VubnlJY29uLmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsICFpc0RhcmspXG4gICAgfSlcbiAgfVxuXG4gIC8vIFRoZSBmaXJzdCBjb21tZW50cyBzY2hlbWUgaXMgc2V0IGJ5IHRoZSBpbmxpbmUgc2NyaXB0IG5leHQgdG8ge3tjb21tZW50c319LFxuICAvLyB3aGljaCBydW5zIGJlZm9yZSB0aGUgZGVmZXJyZWQgY29tbWVudHMtdWkgYnVuZGxlLiBUaGlzIG9ubHkgZm9sbG93cyBsYXRlclxuICAvLyB0b2dnbGVzOiB0aGUgYnVuZGxlIHdhdGNoZXMgaXRzIHNjcmlwdCB0YWcncyBhdHRyaWJ1dGVzLlxuICBjb25zdCB1cGRhdGVDb21tZW50c1RoZW1lID0gKCkgPT4ge1xuICAgIGNvbnN0IGNvbW1lbnRzVGhlbWUgPSByb290RWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdkYXJrJykgPyAnZGFyaycgOiAnbGlnaHQnXG5cbiAgICBkb2NTZWxlY3RvckFsbCgnc2NyaXB0W2RhdGEtZ2hvc3QtY29tbWVudHNdJykuZm9yRWFjaChzY3JpcHQgPT4ge1xuICAgICAgaWYgKHNjcmlwdC5kYXRhc2V0LmNvbG9yU2NoZW1lICE9PSBjb21tZW50c1RoZW1lKSB7XG4gICAgICAgIHNjcmlwdC5kYXRhc2V0LmNvbG9yU2NoZW1lID0gY29tbWVudHNUaGVtZVxuICAgICAgfVxuICAgIH0pXG4gIH1cblxuICAvLyBjb21tZW50cy11aSByZW5kZXJzIGludG8gYSBzcmNkb2MgaWZyYW1lIHdob3NlIGRvY3VtZW50IGlzIHRyYW5zcGFyZW50LCBzb1xuICAvLyBDaHJvbWUgcGFpbnRzIHRoZSBmcmFtZSBjYW52YXMgb3BhcXVlIHdoaXRlLCB3aGljaCBzaG93cyB1bmRlciBsaWdodCB0ZXh0XG4gIC8vIGluIHRoZSBkYXJrIHRoZW1lLiBDU1MgY2Fubm90IHJlYWNoIGl0OyB3cml0aW5nIHRoZSBwYW5lbCBjb2xvdXIgaW50byB0aGVcbiAgLy8gZnJhbWUncyBkb2N1bWVudCAoc2FtZSBvcmlnaW4pIGNhbi5cbiAgY29uc3QgcGFpbnRDb21tZW50c0ZyYW1lID0gKCkgPT4ge1xuICAgIGNvbnN0IHBhbmVsID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLnBvc3QtY29tbWVudHMnKVxuICAgIGlmICghcGFuZWwpIHJldHVyblxuXG4gICAgY29uc3QgZnJhbWUgPSBwYW5lbC5xdWVyeVNlbGVjdG9yKCdpZnJhbWVbdGl0bGU9XCJjb21tZW50cy1mcmFtZVwiXScpXG4gICAgaWYgKCFmcmFtZSB8fCAhZnJhbWUuY29udGVudERvY3VtZW50KSByZXR1cm5cblxuICAgIGZyYW1lLmNvbnRlbnREb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuYmFja2dyb3VuZENvbG9yID1cbiAgICAgIHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50Qm9keSkuYmFja2dyb3VuZENvbG9yXG4gIH1cblxuICBjb25zdCB3YXRjaENvbW1lbnRzRnJhbWUgPSAoKSA9PiB7XG4gICAgY29uc3QgcGFuZWwgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcucG9zdC1jb21tZW50cycpXG4gICAgaWYgKCFwYW5lbCkgcmV0dXJuXG5cbiAgICAvLyBUaGUgd2lkZ2V0IG1vdW50cyBsYXppbHkgYW5kIGNhbiByZS1jcmVhdGUgaXRzIGZyYW1lIG9uIHJlLXJlbmRlci5cbiAgICBjb25zdCBmcmFtZU9ic2VydmVyID0gbmV3IHdpbmRvdy5NdXRhdGlvbk9ic2VydmVyKCgpID0+IHtcbiAgICAgIGNvbnN0IGZyYW1lID0gcGFuZWwucXVlcnlTZWxlY3RvcignaWZyYW1lW3RpdGxlPVwiY29tbWVudHMtZnJhbWVcIl0nKVxuXG4gICAgICBpZiAoZnJhbWUgJiYgIWZyYW1lLmRhdGFzZXQuc2ltcGx5UGFpbnRlZCkge1xuICAgICAgICBmcmFtZS5kYXRhc2V0LnNpbXBseVBhaW50ZWQgPSAndHJ1ZSdcbiAgICAgICAgZnJhbWUuYWRkRXZlbnRMaXN0ZW5lcignbG9hZCcsIHBhaW50Q29tbWVudHNGcmFtZSlcbiAgICAgIH1cblxuICAgICAgcGFpbnRDb21tZW50c0ZyYW1lKClcbiAgICB9KVxuXG4gICAgZnJhbWVPYnNlcnZlci5vYnNlcnZlKHBhbmVsLCB7IGNoaWxkTGlzdDogdHJ1ZSwgc3VidHJlZTogdHJ1ZSB9KVxuICAgIHBhaW50Q29tbWVudHNGcmFtZSgpXG4gIH1cblxuICBjb25zdCBkYXJrTW9kZSA9ICgpID0+IHtcbiAgICB1cGRhdGVUaGVtZUljb25zKClcbiAgICB1cGRhdGVDb21tZW50c1RoZW1lKClcbiAgICBwYWludENvbW1lbnRzRnJhbWUoKVxuXG4gICAgZG9jU2VsZWN0b3JBbGwoJy5qcy1kYXJrLW1vZGUnKS5mb3JFYWNoKGl0ZW0gPT4gaXRlbS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICAgIHdpbmRvdy5zaW1wbHlTZXRUaGVtZShyb290RWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdkYXJrJykgPyAnbGlnaHQnIDogJ2RhcmsnKVxuICAgIH0pKVxuICB9XG5cbiAgLy8gQSBwaWN0dXJlIGRyYXduIGluIHR3byB2ZXJzaW9ucyBmb2xsb3dzIHRoZSB0aGVtZTogdXBsb2FkIFwibmFtZS1saWdodC5qcGdcIiBhc1xuICAvLyB0aGUgaW1hZ2UgYW5kIFwibmFtZS1kYXJrLmpwZ1wiIG5leHQgdG8gaXQgKGl0IG5lZWRuJ3QgYmUgaW4gYW55IHBvc3Q7IEdob3N0IG1ha2VzXG4gIC8vIHRoZSBzaXplcyBvbiByZXF1ZXN0KSwgYW5kIGluIHRoZSBkYXJrIHRoZW1lIGV2ZXJ5IHNyYyBhbmQgc3Jjc2V0IHN3YXBzIHRoZVxuICAvLyBzdWZmaXguIFdpdGggbm8gZGFyayB2ZXJzaW9uIG9uIHRoZSBzZXJ2ZXIgdGhlIGxpZ2h0IG9uZSBjb21lcyBiYWNrLlxuICBjb25zdCB0aGVtZWRJbWFnZXMgPSByb290ID0+IHtcbiAgICBjb25zdCBkYXJrID0gcm9vdEVsLmNsYXNzTGlzdC5jb250YWlucygnZGFyaycpXG4gICAgY29uc3QgZnJvbSA9IGRhcmsgPyAnLWxpZ2h0LicgOiAnLWRhcmsuJ1xuICAgIGNvbnN0IHRvID0gZGFyayA/ICctZGFyay4nIDogJy1saWdodC4nXG5cbiAgICByb290LnF1ZXJ5U2VsZWN0b3JBbGwoJ2ltZ1tzcmMqPVwiLWxpZ2h0LlwiXSwgaW1nW3NyYyo9XCItZGFyay5cIl0nKS5mb3JFYWNoKGltZyA9PiB7XG4gICAgICBpZiAoaW1nLmRhdGFzZXQudGhlbWVkRmFpbGVkIHx8ICFpbWcuc3JjLmluY2x1ZGVzKGZyb20pKSByZXR1cm5cblxuICAgICAgaWYgKGRhcmsgJiYgIWltZy5kYXRhc2V0LnRoZW1lZFdhdGNoZWQpIHtcbiAgICAgICAgaW1nLmRhdGFzZXQudGhlbWVkV2F0Y2hlZCA9ICd0cnVlJ1xuICAgICAgICBpbWcuYWRkRXZlbnRMaXN0ZW5lcignZXJyb3InLCAoKSA9PiB7XG4gICAgICAgICAgaWYgKCFpbWcuc3JjLmluY2x1ZGVzKCctZGFyay4nKSkgcmV0dXJuXG4gICAgICAgICAgaW1nLmRhdGFzZXQudGhlbWVkRmFpbGVkID0gJ3RydWUnXG4gICAgICAgICAgaW1nLnNyY3NldCA9IGltZy5zcmNzZXQuc3BsaXQoJy1kYXJrLicpLmpvaW4oJy1saWdodC4nKVxuICAgICAgICAgIGltZy5zcmMgPSBpbWcuc3JjLnNwbGl0KCctZGFyay4nKS5qb2luKCctbGlnaHQuJylcbiAgICAgICAgfSlcbiAgICAgIH1cblxuICAgICAgaWYgKGltZy5zcmNzZXQpIGltZy5zcmNzZXQgPSBpbWcuc3Jjc2V0LnNwbGl0KGZyb20pLmpvaW4odG8pXG4gICAgICBpbWcuc3JjID0gaW1nLnNyYy5zcGxpdChmcm9tKS5qb2luKHRvKVxuICAgIH0pXG4gIH1cblxuICBkYXJrTW9kZSgpXG4gIHdhdGNoQ29tbWVudHNGcmFtZSgpXG4gIHRoZW1lZEltYWdlcyhkb2N1bWVudClcblxuICAvLyBSb3dzIHRoYXQgcGFnaW5hdGlvbiBhbmQgc2VhcmNoIGFkZCBsYXRlclxuICBuZXcgd2luZG93Lk11dGF0aW9uT2JzZXJ2ZXIocmVjb3JkcyA9PiByZWNvcmRzLmZvckVhY2gocmVjb3JkID0+IHJlY29yZC5hZGRlZE5vZGVzLmZvckVhY2gobm9kZSA9PiB7XG4gICAgaWYgKG5vZGUubm9kZVR5cGUgPT09IDEpIHRoZW1lZEltYWdlcyhub2RlLnRhZ05hbWUgPT09ICdJTUcnID8gbm9kZS5wYXJlbnROb2RlIHx8IG5vZGUgOiBub2RlKVxuICB9KSkpLm9ic2VydmUoZG9jdW1lbnQuYm9keSwgeyBjaGlsZExpc3Q6IHRydWUsIHN1YnRyZWU6IHRydWUgfSlcblxuICAvLyBUaGVtZSBjaGFuZ2VzLCBmcm9tIHRoZSB0b2dnbGUgb3IgdGhlIHN5c3RlbSBwcmVmZXJlbmNlXG4gIG5ldyB3aW5kb3cuTXV0YXRpb25PYnNlcnZlcigoKSA9PiB7XG4gICAgdXBkYXRlVGhlbWVJY29ucygpXG4gICAgdXBkYXRlQ29tbWVudHNUaGVtZSgpXG4gICAgcGFpbnRDb21tZW50c0ZyYW1lKClcbiAgICB0aGVtZWRJbWFnZXMoZG9jdW1lbnQpXG4gIH0pLm9ic2VydmUocm9vdEVsLCB7IGF0dHJpYnV0ZXM6IHRydWUsIGF0dHJpYnV0ZUZpbHRlcjogWydjbGFzcyddIH0pXG5cbiAgLyogU2VhcmNoIGFuZCBzdWJzY3JpYmVcbiAgLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuICBpbml0U2VhcmNoKClcbiAgaW5pdFN1YnNjcmliZSgpXG4gIGluaXRUdXJuc3RpbGUoKSAvLyBhZnRlciBpbml0U3Vic2NyaWJlOiBpdHMgYWRkcmVzcyBjaGVjayBydW5zIGZpcnN0XG59XG5cbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCBzaW1wbHlTZXR1cClcbiIsImNvbnN0IGxvYWRpbmdCYXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcubG9hZGluZ0JhcicpXG5jb25zdCByb290RWxlbWVudCA9IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudFxuY29uc3QgcHVsbFRvUmVmcmVzaCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXB1bGwtdG8tcmVmcmVzaF0nKVxuXG5jb25zdCByZXNldFNjcm9sbEFmdGVyUmVsb2FkID0gKCkgPT4ge1xuICBjb25zdCBuYXZpZ2F0aW9uRW50cnkgPSB3aW5kb3cucGVyZm9ybWFuY2UuZ2V0RW50cmllc0J5VHlwZVxuICAgID8gd2luZG93LnBlcmZvcm1hbmNlLmdldEVudHJpZXNCeVR5cGUoJ25hdmlnYXRpb24nKVswXVxuICAgIDogbnVsbFxuICBjb25zdCBsZWdhY3lOYXZpZ2F0aW9uID0gd2luZG93LnBlcmZvcm1hbmNlLm5hdmlnYXRpb25cbiAgY29uc3QgaXNSZWxvYWQgPSBuYXZpZ2F0aW9uRW50cnlcbiAgICA/IG5hdmlnYXRpb25FbnRyeS50eXBlID09PSAncmVsb2FkJ1xuICAgIDogbGVnYWN5TmF2aWdhdGlvbiAmJiBsZWdhY3lOYXZpZ2F0aW9uLnR5cGUgPT09IDFcblxuICBpZiAoIWlzUmVsb2FkKSByZXR1cm5cblxuICBpZiAoJ3Njcm9sbFJlc3RvcmF0aW9uJyBpbiB3aW5kb3cuaGlzdG9yeSkge1xuICAgIHdpbmRvdy5oaXN0b3J5LnNjcm9sbFJlc3RvcmF0aW9uID0gJ21hbnVhbCdcbiAgfVxuXG4gIGNvbnN0IHNjcm9sbFRvVG9wID0gKCkgPT4gd2luZG93LnNjcm9sbFRvKDAsIDApXG4gIHNjcm9sbFRvVG9wKClcbiAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3BhZ2VzaG93Jywgc2Nyb2xsVG9Ub3AsIHsgb25jZTogdHJ1ZSB9KVxufVxuXG5yZXNldFNjcm9sbEFmdGVyUmVsb2FkKClcblxuY29uc3Qgc2V0TG9hZGluZyA9IGlzTG9hZGluZyA9PiB7XG4gIHJvb3RFbGVtZW50LmNsYXNzTGlzdC50b2dnbGUoJ2lzLWxvYWRpbmcnLCBpc0xvYWRpbmcpXG5cbiAgaWYgKCFsb2FkaW5nQmFyKSByZXR1cm5cbiAgbG9hZGluZ0Jhci5zZXRBdHRyaWJ1dGUoJ2FyaWEtaGlkZGVuJywgU3RyaW5nKCFpc0xvYWRpbmcpKVxufVxuXG53aW5kb3cuc2ltcGx5U3RhcnROYXZpZ2F0aW9uID0gKCkgPT4gc2V0TG9hZGluZyh0cnVlKVxuXG4vLyBUaGUgYmFjayBhcnJvdyBpbiBhIHBvc3QgbGlua3MgaG9tZS4gV2hlbiB0aGUgcmVhZGVyIGNhbWUgZnJvbSBhIGxpc3Qgb25cbi8vIHRoaXMgc2l0ZSAoaG9tZSwgYSB0b3BpYywgbm90ZXMsIGEgdGFnKSwgZ28gYmFjayBpbiBoaXN0b3J5IGluc3RlYWQ6IHRoZVxuLy8gYnJvd3NlciB0aGVuIHJldHVybnMgdG8gdGhlIHNhbWUgc3BvdCBpbiB0aGF0IGxpc3QuXG5jb25zdCBpc0xpc3RQYXRoID0gcGF0aCA9PiBwYXRoID09PSAnLycgfHwgL15cXC8obGlmZXx0cmlwc3x0ZWNofG5vdGVzfHRhZ3xwYWdlKVxcLy8udGVzdChwYXRoKVxuY29uc3QgYmFja0Fycm93ID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLmJhciAubWUnKVxuaWYgKGJhY2tBcnJvdyAmJiAhZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLWxpc3QnKSkge1xuICBiYWNrQXJyb3cuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBldmVudCA9PiB7XG4gICAgaWYgKGV2ZW50LmJ1dHRvbiAhPT0gMCB8fCBldmVudC5tZXRhS2V5IHx8IGV2ZW50LmN0cmxLZXkgfHwgZXZlbnQuc2hpZnRLZXkgfHwgZXZlbnQuYWx0S2V5KSByZXR1cm5cbiAgICBsZXQgZnJvbVxuICAgIHRyeSB7IGZyb20gPSBuZXcgVVJMKGRvY3VtZW50LnJlZmVycmVyKSB9IGNhdGNoIChlKSB7IHJldHVybiB9XG4gICAgaWYgKGZyb20ub3JpZ2luICE9PSB3aW5kb3cubG9jYXRpb24ub3JpZ2luIHx8ICFpc0xpc3RQYXRoKGZyb20ucGF0aG5hbWUpIHx8IHdpbmRvdy5oaXN0b3J5Lmxlbmd0aCA8IDIpIHJldHVyblxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICB3aW5kb3cuaGlzdG9yeS5iYWNrKClcbiAgfSlcbn1cblxuY29uc3Qgc2hvdWxkU2hvd0xvYWRpbmcgPSAoZXZlbnQsIGxpbmspID0+IHtcbiAgaWYgKGV2ZW50LmRlZmF1bHRQcmV2ZW50ZWQgfHwgZXZlbnQuYnV0dG9uICE9PSAwKSByZXR1cm4gZmFsc2VcbiAgaWYgKGV2ZW50Lm1ldGFLZXkgfHwgZXZlbnQuY3RybEtleSB8fCBldmVudC5zaGlmdEtleSB8fCBldmVudC5hbHRLZXkpIHJldHVybiBmYWxzZVxuICBpZiAobGluay50YXJnZXQgJiYgbGluay50YXJnZXQgIT09ICdfc2VsZicpIHJldHVybiBmYWxzZVxuICBpZiAobGluay5oYXNBdHRyaWJ1dGUoJ2Rvd25sb2FkJykpIHJldHVybiBmYWxzZVxuXG4gIGNvbnN0IHVybCA9IG5ldyBVUkwobGluay5ocmVmLCB3aW5kb3cubG9jYXRpb24uaHJlZilcbiAgaWYgKCFbJ2h0dHA6JywgJ2h0dHBzOiddLmluY2x1ZGVzKHVybC5wcm90b2NvbCkpIHJldHVybiBmYWxzZVxuXG4gIGNvbnN0IGN1cnJlbnRVcmwgPSBuZXcgVVJMKHdpbmRvdy5sb2NhdGlvbi5ocmVmKVxuICBjb25zdCBzYW1lRG9jdW1lbnQgPSB1cmwub3JpZ2luID09PSBjdXJyZW50VXJsLm9yaWdpbiAmJlxuICAgIHVybC5wYXRobmFtZSA9PT0gY3VycmVudFVybC5wYXRobmFtZSAmJlxuICAgIHVybC5zZWFyY2ggPT09IGN1cnJlbnRVcmwuc2VhcmNoXG5cbiAgcmV0dXJuICFzYW1lRG9jdW1lbnRcbn1cblxuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBldmVudCA9PiB7XG4gIGNvbnN0IGxpbmsgPSBldmVudC50YXJnZXQgaW5zdGFuY2VvZiB3aW5kb3cuRWxlbWVudFxuICAgID8gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ2FbaHJlZl0nKVxuICAgIDogbnVsbFxuICBpZiAobGluayAmJiBzaG91bGRTaG93TG9hZGluZyhldmVudCwgbGluaykpIHNldExvYWRpbmcodHJ1ZSlcbn0pXG5cbi8vIE1lbWJlciBmb3JtcyBhcmUgc2VudCBpbiBwbGFjZSBieSBQb3J0YWwncyBzY3JpcHQ7IHRoZSBwYWdlIHN0YXlzLlxuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignc3VibWl0JywgZXZlbnQgPT4ge1xuICBpZiAoZXZlbnQuZGVmYXVsdFByZXZlbnRlZCB8fCBldmVudC50YXJnZXQuY2xvc2VzdCgnW2RhdGEtbWVtYmVycy1mb3JtXScpKSByZXR1cm5cbiAgc2V0TG9hZGluZyh0cnVlKVxufSlcbndpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdwYWdlc2hvdycsICgpID0+IHNldExvYWRpbmcoZmFsc2UpKVxuXG5jb25zdCBzZXR1cFB1bGxUb1JlZnJlc2ggPSAoKSA9PiB7XG4gIGNvbnN0IGlzU3RhbmRhbG9uZSA9IHdpbmRvdy5tYXRjaE1lZGlhKCcoZGlzcGxheS1tb2RlOiBzdGFuZGFsb25lKScpLm1hdGNoZXMgfHxcbiAgICB3aW5kb3cubmF2aWdhdG9yLnN0YW5kYWxvbmUgPT09IHRydWVcbiAgY29uc3QgaXNUb3VjaERldmljZSA9IHdpbmRvdy5tYXRjaE1lZGlhKCcocG9pbnRlcjogY29hcnNlKScpLm1hdGNoZXNcblxuICBpZiAoIXB1bGxUb1JlZnJlc2ggfHwgIWlzU3RhbmRhbG9uZSB8fCAhaXNUb3VjaERldmljZSkgcmV0dXJuXG5cbiAgY29uc3Qgc3RhdHVzID0gcHVsbFRvUmVmcmVzaC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1wdWxsLXRvLXJlZnJlc2gtc3RhdHVzXScpXG4gIGNvbnN0IHB1bGxUaHJlc2hvbGQgPSA1OFxuICBjb25zdCBtYXhEaXN0YW5jZSA9IDg4XG4gIGxldCBzdGFydFhcbiAgbGV0IHN0YXJ0WVxuICBsZXQgcHVsbERpc3RhbmNlID0gMFxuICBsZXQgZ2VzdHVyZURpcmVjdGlvblxuICBsZXQgaXNQdWxsaW5nID0gZmFsc2VcbiAgbGV0IGlzUmVmcmVzaGluZyA9IGZhbHNlXG4gIGxldCByZXNldFRpbWVyXG5cbiAgY29uc3QgaXNNb2JpbGVNZW51T3BlbiA9ICgpID0+IHJvb3RFbGVtZW50LmNsYXNzTGlzdC5jb250YWlucygnaGFzLW1vZGFsJykgfHxcbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLXNlYXJjaC1vcGVuJylcblxuICBjb25zdCBzZXRTdGF0dXMgPSBtZXNzYWdlID0+IHtcbiAgICBpZiAoc3RhdHVzLnRleHRDb250ZW50ICE9PSBtZXNzYWdlKSBzdGF0dXMudGV4dENvbnRlbnQgPSBtZXNzYWdlXG4gIH1cblxuICBjb25zdCByZXNldCA9ICgpID0+IHtcbiAgICBpZiAoaXNSZWZyZXNoaW5nKSByZXR1cm5cblxuICAgIGlmIChyZXNldFRpbWVyKSB3aW5kb3cuY2xlYXJUaW1lb3V0KHJlc2V0VGltZXIpXG4gICAgaWYgKGlzUHVsbGluZykgcm9vdEVsZW1lbnQuY2xhc3NMaXN0LmFkZCgnaXMtcHVsbC1yZXNldHRpbmcnKVxuXG4gICAgc3RhcnRYID0gdW5kZWZpbmVkXG4gICAgc3RhcnRZID0gdW5kZWZpbmVkXG4gICAgcHVsbERpc3RhbmNlID0gMFxuICAgIGdlc3R1cmVEaXJlY3Rpb24gPSB1bmRlZmluZWRcbiAgICBpc1B1bGxpbmcgPSBmYWxzZVxuICAgIHJvb3RFbGVtZW50LmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXB1bGwtYWN0aXZlJylcbiAgICByb290RWxlbWVudC5zdHlsZS5yZW1vdmVQcm9wZXJ0eSgnLS1wdWxsLWRpc3RhbmNlJylcbiAgICBwdWxsVG9SZWZyZXNoLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXB1bGxpbmcnLCAnaXMtYXJtZWQnKVxuICAgIHB1bGxUb1JlZnJlc2guc2V0QXR0cmlidXRlKCdhcmlhLWhpZGRlbicsICd0cnVlJylcblxuICAgIHJlc2V0VGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICByb290RWxlbWVudC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1wdWxsLXJlc2V0dGluZycpXG4gICAgfSwgMjIwKVxuICB9XG5cbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigndG91Y2hzdGFydCcsIGV2ZW50ID0+IHtcbiAgICBpZiAoXG4gICAgICBpc1JlZnJlc2hpbmcgfHxcbiAgICAgIGlzTW9iaWxlTWVudU9wZW4oKSB8fFxuICAgICAgZXZlbnQudG91Y2hlcy5sZW5ndGggIT09IDEgfHxcbiAgICAgIHdpbmRvdy5zY3JvbGxZID4gMFxuICAgICkgcmV0dXJuXG5cbiAgICBpZiAocmVzZXRUaW1lcikgd2luZG93LmNsZWFyVGltZW91dChyZXNldFRpbWVyKVxuICAgIHN0YXJ0WCA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WFxuICAgIHN0YXJ0WSA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WVxuICAgIGdlc3R1cmVEaXJlY3Rpb24gPSB1bmRlZmluZWRcbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1wdWxsLXJlc2V0dGluZycpXG4gIH0sIHsgcGFzc2l2ZTogdHJ1ZSB9KVxuXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RvdWNobW92ZScsIGV2ZW50ID0+IHtcbiAgICBpZiAoaXNNb2JpbGVNZW51T3BlbigpKSB7XG4gICAgICByZXNldCgpXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBpZiAoc3RhcnRZID09PSB1bmRlZmluZWQgfHwgZXZlbnQudG91Y2hlcy5sZW5ndGggIT09IDEgfHwgaXNSZWZyZXNoaW5nKSByZXR1cm5cblxuICAgIGNvbnN0IGRpc3RhbmNlWCA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WCAtIHN0YXJ0WFxuICAgIGNvbnN0IGRpc3RhbmNlWSA9IGV2ZW50LnRvdWNoZXNbMF0uY2xpZW50WSAtIHN0YXJ0WVxuXG4gICAgaWYgKCFnZXN0dXJlRGlyZWN0aW9uICYmIE1hdGgubWF4KE1hdGguYWJzKGRpc3RhbmNlWCksIE1hdGguYWJzKGRpc3RhbmNlWSkpID49IDgpIHtcbiAgICAgIGdlc3R1cmVEaXJlY3Rpb24gPSBNYXRoLmFicyhkaXN0YW5jZVgpID4gTWF0aC5hYnMoZGlzdGFuY2VZKSA/ICdob3Jpem9udGFsJyA6ICd2ZXJ0aWNhbCdcbiAgICB9XG5cbiAgICBpZiAoZ2VzdHVyZURpcmVjdGlvbiA9PT0gJ2hvcml6b250YWwnIHx8IGRpc3RhbmNlWSA8PSAwIHx8IHdpbmRvdy5zY3JvbGxZID4gMCkge1xuICAgICAgcmVzZXQoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGdlc3R1cmVEaXJlY3Rpb24gIT09ICd2ZXJ0aWNhbCcpIHJldHVyblxuICAgIGlmIChldmVudC5jYW5jZWxhYmxlKSBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG5cbiAgICBpc1B1bGxpbmcgPSB0cnVlXG4gICAgcHVsbERpc3RhbmNlID0gTWF0aC5taW4obWF4RGlzdGFuY2UsIGRpc3RhbmNlWSAqIDAuNjIpXG4gICAgY29uc3QgaXNBcm1lZCA9IHB1bGxEaXN0YW5jZSA+PSBwdWxsVGhyZXNob2xkXG5cbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QuYWRkKCdpcy1wdWxsLWFjdGl2ZScpXG4gICAgcm9vdEVsZW1lbnQuc3R5bGUuc2V0UHJvcGVydHkoJy0tcHVsbC1kaXN0YW5jZScsIGAke3B1bGxEaXN0YW5jZX1weGApXG4gICAgcHVsbFRvUmVmcmVzaC5jbGFzc0xpc3QuYWRkKCdpcy1wdWxsaW5nJylcbiAgICBwdWxsVG9SZWZyZXNoLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWFybWVkJywgaXNBcm1lZClcbiAgICBwdWxsVG9SZWZyZXNoLnNldEF0dHJpYnV0ZSgnYXJpYS1oaWRkZW4nLCAnZmFsc2UnKVxuICAgIHNldFN0YXR1cyhpc0FybWVkXG4gICAgICA/IHB1bGxUb1JlZnJlc2guZGF0YXNldC5tZXNzYWdlUmVsZWFzZVxuICAgICAgOiBwdWxsVG9SZWZyZXNoLmRhdGFzZXQubWVzc2FnZVB1bGwpXG4gIH0sIHsgcGFzc2l2ZTogZmFsc2UgfSlcblxuICBjb25zdCBmaW5pc2ggPSAoKSA9PiB7XG4gICAgaWYgKGlzTW9iaWxlTWVudU9wZW4oKSkge1xuICAgICAgcmVzZXQoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKCFpc1B1bGxpbmcgfHwgcHVsbERpc3RhbmNlIDwgcHVsbFRocmVzaG9sZCkge1xuICAgICAgcmVzZXQoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaXNSZWZyZXNoaW5nID0gdHJ1ZVxuICAgIHJvb3RFbGVtZW50LmNsYXNzTGlzdC5yZW1vdmUoJ2lzLXB1bGwtYWN0aXZlJywgJ2lzLXB1bGwtcmVzZXR0aW5nJylcbiAgICByb290RWxlbWVudC5jbGFzc0xpc3QuYWRkKCdpcy1wdWxsLXJlZnJlc2hpbmcnKVxuICAgIHJvb3RFbGVtZW50LnN0eWxlLnNldFByb3BlcnR5KCctLXB1bGwtZGlzdGFuY2UnLCBgJHtwdWxsVGhyZXNob2xkfXB4YClcbiAgICBwdWxsVG9SZWZyZXNoLmNsYXNzTGlzdC5hZGQoJ2lzLXJlZnJlc2hpbmcnKVxuICAgIHB1bGxUb1JlZnJlc2guY2xhc3NMaXN0LnJlbW92ZSgnaXMtYXJtZWQnKVxuICAgIHNldFN0YXR1cyhwdWxsVG9SZWZyZXNoLmRhdGFzZXQubWVzc2FnZVJlZnJlc2hpbmcpXG4gICAgd2luZG93LnNldFRpbWVvdXQoKCkgPT4gd2luZG93LmxvY2F0aW9uLnJlbG9hZCgpLCAxODApXG4gIH1cblxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCd0b3VjaGVuZCcsIGZpbmlzaCwgeyBwYXNzaXZlOiB0cnVlIH0pXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RvdWNoY2FuY2VsJywgcmVzZXQsIHsgcGFzc2l2ZTogdHJ1ZSB9KVxufVxuXG5zZXR1cFB1bGxUb1JlZnJlc2goKVxuIiwiLyogU2VhcmNoXG4vKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICBSZXBsYWNlcyBHaG9zdCdzIHNvZG8tc2VhcmNoLiBUaGUgaW5kZXggaXMgZmV0Y2hlZCBsYXppbHkgb24gZmlyc3Qgb3BlbixcbiAgIHNvIG5vdGhpbmcgaXMgZG93bmxvYWRlZCBmb3IgcmVhZGVycyB3aG8gbmV2ZXIgc2VhcmNoLiBSZXN1bHRzIGFyZSBkcmF3blxuICAgYXMgdGhlIGxpc3Qgcm93cyBvZiB0aGUgaG9tZSBwYWdlIChwYXJ0aWFscy9zaXRlL3Jvdy5oYnMpLlxuLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuXG5pbXBvcnQgeyB0cmFja0tleWJvYXJkSW5zZXQgfSBmcm9tICcuL3V0aWwva2V5Ym9hcmQtaW5zZXQnXG5cbmNvbnN0IElOREVYX0xJTUlUID0gJ2FsbCdcbmNvbnN0IE1BWF9SRVNVTFRTID0gMjBcbmNvbnN0IE1BWF9SRUNFTlQgPSA4XG5jb25zdCBERVNLVE9QID0gJyhtaW4td2lkdGg6IDY0MXB4KSdcbmNvbnN0IE1PTlRIUyA9IFsn0Y/QvdCyJywgJ9GE0LXQsicsICfQvNCw0YAnLCAn0LDQv9GAJywgJ9C80LDRjycsICfQuNGO0L0nLCAn0LjRjtC7JywgJ9Cw0LLQsycsICfRgdC10L0nLCAn0L7QutGCJywgJ9C90L7RjycsICfQtNC10LonXVxuXG5jb25zdCBub3JtYWxpemUgPSB2YWx1ZSA9PiAodmFsdWUgfHwgJycpXG4gIC50b0xvd2VyQ2FzZSgpXG4gIC5yZXBsYWNlKC/RkS9nLCAn0LUnKSAvLyDRkSDihpIg0LUsIHNvIGJvdGggc3BlbGxpbmdzIG1hdGNoXG4gIC5yZXBsYWNlKC9cXHMrL2csICcgJylcbiAgLnRyaW0oKVxuXG5jb25zdCBlc2NhcGVIdG1sID0gdmFsdWUgPT4gdmFsdWUucmVwbGFjZSgvWyY8PlwiJ10vZywgY2hhcmFjdGVyID0+ICh7XG4gICcmJzogJyZhbXA7JyxcbiAgJzwnOiAnJmx0OycsXG4gICc+JzogJyZndDsnLFxuICAnXCInOiAnJnF1b3Q7JyxcbiAgXCInXCI6ICcmIzM5Oydcbn1bY2hhcmFjdGVyXSkpXG5cbi8vIENydWRlIFJ1c3NpYW4gc3RlbW1pbmc6IFwi0LLQuNC30LBcIiwgXCLQstC40LfRg1wiIGFuZCBcItCy0LjQt9Cw0YVcIiBhbGwgcmVkdWNlIHRvIFwi0LLQuNC3XCIgc28gdGhleVxuLy8gbWF0Y2ggZWFjaCBvdGhlciwgd2l0aCBzdWJzdHJpbmcgbWF0Y2hpbmcgY292ZXJpbmcgdGhlIHJlc3QuIFRoaXMgaXMgbm93aGVyZVxuLy8gbmVhciBhIHJlYWwgbW9ycGhvbG9naWNhbCBhbmFseXNlciDigJQgaXQganVzdCByZW1vdmVzIHRoZSBlbmRpbmdzIHRoYXQgc2hvdyB1cFxuLy8gaW4gb3JkaW5hcnkgc2VhcmNoIHF1ZXJpZXMuIFRva2VucyBhcmUgbmV2ZXIgY3V0IGJlbG93IE1JTl9TVEVNIGNoYXJhY3RlcnMsXG4vLyB3aGljaCBrZWVwcyBzaG9ydCB3b3JkcyBmcm9tIGNvbGxhcHNpbmcgaW50byBub2lzZS5cbmNvbnN0IE1JTl9TVEVNID0gM1xuXG4vLyBMb25nZXN0IGZpcnN0LCBzbyBcItCw0LzQuFwiIHdpbnMgb3ZlciBcItC80LhcIiBhbmQgXCLQvtCz0L5cIiBvdmVyIFwi0LPQvlwiLlxuY29uc3QgU1VGRklYRVMgPSBbXG4gICfQsNC80LgnLCAn0Y/QvNC4JywgJ9C+0LPQvicsICfQtdCz0L4nLCAn0L7QvNGDJywgJ9C10LzRgycsICfRi9C80LgnLCAn0LjQvNC4JyxcbiAgJ9Cw0YUnLCAn0Y/RhScsICfQvtCyJywgJ9C10LInLCAn0L7QvCcsICfQtdC8JywgJ9Cw0LwnLCAn0Y/QvCcsICfRi9C8JywgJ9C40LwnLFxuICAn0YvQuScsICfQuNC5JywgJ9GL0LUnLCAn0LjQtScsICfRi9GFJywgJ9C40YUnLCAn0L7QuScsICfQtdC5J1xuXVxuXG5jb25zdCBzdGVtID0gdG9rZW4gPT4ge1xuICBsZXQgcmVzdWx0ID0gdG9rZW5cblxuICBjb25zdCBzdWZmaXggPSBTVUZGSVhFUy5maW5kKGNhbmRpZGF0ZSA9PlxuICAgIHJlc3VsdC5lbmRzV2l0aChjYW5kaWRhdGUpICYmIHJlc3VsdC5sZW5ndGggLSBjYW5kaWRhdGUubGVuZ3RoID49IE1JTl9TVEVNXG4gIClcblxuICBpZiAoc3VmZml4KSByZXN1bHQgPSByZXN1bHQuc2xpY2UoMCwgLXN1ZmZpeC5sZW5ndGgpXG5cbiAgd2hpbGUgKHJlc3VsdC5sZW5ndGggPiBNSU5fU1RFTSAmJiAvW9Cw0Y/QvtC10YvQuNGD0Y7RjNC5XSQvLnRlc3QocmVzdWx0KSkge1xuICAgIHJlc3VsdCA9IHJlc3VsdC5zbGljZSgwLCAtMSlcbiAgfVxuXG4gIHJldHVybiByZXN1bHRcbn1cblxuLy8gVGhlIDMwMHB4IHNpemUgb2YgYSBHaG9zdCBpbWFnZSwgYXMgdGhlIGxpc3Qgcm93cyB1c2UgaXQuXG5jb25zdCB0aHVtYlVybCA9IHVybCA9PiAvXFwvY29udGVudFxcL2ltYWdlc1xcLyg/IXNpemVcXC8pLy50ZXN0KHVybClcbiAgPyB1cmwucmVwbGFjZSgnL2NvbnRlbnQvaW1hZ2VzLycsICcvY29udGVudC9pbWFnZXMvc2l6ZS93MzAwLycpXG4gIDogdXJsXG5cbmNvbnN0IE5PVEVfSUNPTiA9ICc8c3ZnIHZpZXdCb3g9XCIwIDAgMjQgMjRcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjJcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIiBhcmlhLWhpZGRlbj1cInRydWVcIj48cGF0aCBkPVwiTTQgNmgxNk00IDEyaDE2TTQgMThoMTBcIi8+PC9zdmc+J1xuXG4vLyBUaGUgc2FtZSBtYXJrdXAgYXMgcGFydGlhbHMvc2l0ZS9yb3cuaGJzLiAtbGlnaHQvLWRhcmsgY292ZXJzIGFyZSBzd2FwcGVkIHRvXG4vLyB0aGUgY3VycmVudCB0aGVtZSBieSB0aGVtZWRJbWFnZXMoKSBpbiBtYWluLmpzIGFzIHRoZSByb3dzIGFyZSBhZGRlZC5cbmNvbnN0IHJvd0h0bWwgPSBwb3N0ID0+IHtcbiAgY29uc3QgYXJ0ID0gLy0obGlnaHR8ZGFyaylcXC4vLnRlc3QocG9zdC5pbWFnZSkgPyAnIGFydCcgOiAnJ1xuICBjb25zdCB0aHVtYiA9IHBvc3QuaW1hZ2VcbiAgICA/IGA8aW1nIGNsYXNzPVwidGh1bWIke2FydH1cIiBzcmM9XCIke2VzY2FwZUh0bWwodGh1bWJVcmwocG9zdC5pbWFnZSkpfVwiIHdpZHRoPVwiODRcIiBoZWlnaHQ9XCI1NlwiIGFsdD1cIlwiIGxvYWRpbmc9XCJsYXp5XCIgZGVjb2Rpbmc9XCJhc3luY1wiPmBcbiAgICA6IGA8c3BhbiBjbGFzcz1cInRodW1iIGlzLWVtcHR5XCI+JHtOT1RFX0lDT059PC9zcGFuPmBcbiAgY29uc3QgZGF0ZSA9IHBvc3QuZGF0ZSA/IG5ldyBEYXRlKHBvc3QuZGF0ZSkgOiBudWxsXG4gIGNvbnN0IGxhYmVsID0gZGF0ZSA/IGAke2RhdGUuZ2V0RGF0ZSgpfSAke01PTlRIU1tkYXRlLmdldE1vbnRoKCldfWAgOiAnJ1xuXG4gIHJldHVybiBgPGEgY2xhc3M9XCJyb3dcIiByb2xlPVwib3B0aW9uXCIgYXJpYS1zZWxlY3RlZD1cImZhbHNlXCIgaHJlZj1cIiR7ZXNjYXBlSHRtbChwb3N0LnVybCl9XCI+JHt0aHVtYn1gICtcbiAgICBgPHNwYW4gY2xhc3M9XCJ0XCI+JHtlc2NhcGVIdG1sKHBvc3QudGl0bGUpfTwvc3Bhbj48c3BhbiBjbGFzcz1cImRcIj4ke2xhYmVsfTwvc3Bhbj48L2E+YFxufVxuXG5jb25zdCBzY29yZVBvc3QgPSAocG9zdCwgdG9rZW5zKSA9PiB7XG4gIGxldCBzY29yZSA9IDBcblxuICB0b2tlbnMuZm9yRWFjaCh0b2tlbiA9PiB7XG4gICAgaWYgKHBvc3Quc2VhcmNoVGl0bGUuaW5jbHVkZXModG9rZW4pKSBzY29yZSArPSAxMFxuICAgIGVsc2UgaWYgKHBvc3Quc2VhcmNoRXhjZXJwdC5pbmNsdWRlcyh0b2tlbikpIHNjb3JlICs9IDRcbiAgICBlbHNlIGlmIChwb3N0LnNlYXJjaEJvZHkuaW5jbHVkZXModG9rZW4pKSBzY29yZSArPSAxXG4gIH0pXG5cbiAgLy8gRXZlcnkgdG9rZW4gaGFzIHRvIGxhbmQgc29tZXdoZXJlLCBvdGhlcndpc2UgYSB0d28td29yZCBxdWVyeSB3b3VsZCBtYXRjaFxuICAvLyBwb3N0cyBjb250YWluaW5nIG9ubHkgdGhlIG1vcmUgY29tbW9uIG9mIHRoZSB0d28uXG4gIGNvbnN0IG1hdGNoZWRBbGwgPSB0b2tlbnMuZXZlcnkodG9rZW4gPT5cbiAgICBwb3N0LnNlYXJjaFRpdGxlLmluY2x1ZGVzKHRva2VuKSB8fFxuICAgIHBvc3Quc2VhcmNoRXhjZXJwdC5pbmNsdWRlcyh0b2tlbikgfHxcbiAgICBwb3N0LnNlYXJjaEJvZHkuaW5jbHVkZXModG9rZW4pXG4gIClcblxuICByZXR1cm4gbWF0Y2hlZEFsbCA/IHNjb3JlIDogMFxufVxuXG5leHBvcnQgY29uc3QgaW5pdFNlYXJjaCA9ICgpID0+IHtcbiAgY29uc3Qgcm9vdCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaF0nKVxuICBpZiAoIXJvb3QpIHJldHVyblxuXG4gIGNvbnN0IHNoZWV0ID0gcm9vdC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1zZWFyY2gtc2hlZXRdJylcbiAgY29uc3QgaW5wdXQgPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaC1pbnB1dF0nKVxuICBjb25zdCByZXN1bHRzRWwgPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaC1yZXN1bHRzXScpXG4gIGNvbnN0IG1lc3NhZ2VFbCA9IHJvb3QucXVlcnlTZWxlY3RvcignW2RhdGEtc2VhcmNoLW1lc3NhZ2VdJylcbiAgY29uc3QgY2xlYXJCdXR0b24gPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNlYXJjaC1jbGVhcl0nKVxuICBjb25zdCBjbG9zZUNvbnRyb2xzID0gcm9vdC5xdWVyeVNlbGVjdG9yQWxsKCdbZGF0YS1zZWFyY2gtY2xvc2VdJylcbiAgY29uc3Qgcm9vdEVsID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50XG5cbiAgbGV0IHBvc3RzID0gbnVsbFxuICBsZXQgaW5kZXhSZXF1ZXN0ID0gbnVsbFxuICBsZXQgbGFzdEZvY3VzZWRFbGVtZW50XG4gIGxldCBhY3RpdmVJbmRleCA9IC0xXG4gIGxldCBjdXJyZW50UmVzdWx0cyA9IFtdXG4gIGxldCBzdG9wS2V5Ym9hcmRUcmFja2luZyA9ICgpID0+IHt9XG5cbiAgY29uc3Qgc2V0TWVzc2FnZSA9IHRleHQgPT4ge1xuICAgIG1lc3NhZ2VFbC5yZW1vdmVBdHRyaWJ1dGUoJ2FyaWEtbGFiZWwnKVxuICAgIG1lc3NhZ2VFbC50ZXh0Q29udGVudCA9IHRleHQgfHwgJydcbiAgICBtZXNzYWdlRWwuaGlkZGVuID0gIXRleHRcbiAgfVxuXG4gIC8vIFdoaWxlIHRoZSBpbmRleCBsb2FkczogdGhyZWUgcHVsc2luZyBkb3RzIGluc3RlYWQgb2YgYSB3b3JkXG4gIGNvbnN0IHNldExvYWRpbmcgPSAoKSA9PiB7XG4gICAgbWVzc2FnZUVsLmlubmVySFRNTCA9ICc8c3BhbiBjbGFzcz1cImRvdHMtbG9hZGVyXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+PHNwYW4+PC9zcGFuPjxzcGFuPjwvc3Bhbj48c3Bhbj48L3NwYW4+PC9zcGFuPidcbiAgICBtZXNzYWdlRWwuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgcm9vdC5kYXRhc2V0LnNlYXJjaExvYWRpbmcgfHwgJ9CX0LDQs9GA0YPQt9C60LAnKVxuICAgIG1lc3NhZ2VFbC5oaWRkZW4gPSBmYWxzZVxuICB9XG5cbiAgY29uc3QgbG9hZEluZGV4ID0gKCkgPT4ge1xuICAgIGlmIChpbmRleFJlcXVlc3QpIHJldHVybiBpbmRleFJlcXVlc3RcblxuICAgIGNvbnN0IGtleSA9IHJvb3QuZGF0YXNldC5zZWFyY2hLZXlcbiAgICBjb25zdCB1cmwgPSBgJHt3aW5kb3cubG9jYXRpb24ub3JpZ2lufS9naG9zdC9hcGkvY29udGVudC9wb3N0cy9gICtcbiAgICAgIGA/a2V5PSR7ZW5jb2RlVVJJQ29tcG9uZW50KGtleSl9JmxpbWl0PSR7SU5ERVhfTElNSVR9YCArXG4gICAgICAnJmZpZWxkcz1pZCx0aXRsZSx1cmwsZXhjZXJwdCxwbGFpbnRleHQsZmVhdHVyZV9pbWFnZSxwdWJsaXNoZWRfYXQmZm9ybWF0cz1wbGFpbnRleHQmb3JkZXI9cHVibGlzaGVkX2F0JTIwZGVzYydcblxuICAgIGluZGV4UmVxdWVzdCA9IHdpbmRvdy5mZXRjaCh1cmwpXG4gICAgICAudGhlbihyZXNwb25zZSA9PiB7XG4gICAgICAgIGlmICghcmVzcG9uc2Uub2spIHRocm93IG5ldyBFcnJvcihgU2VhcmNoIGluZGV4IHJlc3BvbmRlZCAke3Jlc3BvbnNlLnN0YXR1c31gKVxuICAgICAgICByZXR1cm4gcmVzcG9uc2UuanNvbigpXG4gICAgICB9KVxuICAgICAgLnRoZW4oZGF0YSA9PiB7XG4gICAgICAgIHBvc3RzID0gKGRhdGEucG9zdHMgfHwgW10pLm1hcChwb3N0ID0+ICh7XG4gICAgICAgICAgdGl0bGU6IHBvc3QudGl0bGUgfHwgJycsXG4gICAgICAgICAgdXJsOiBwb3N0LnVybCxcbiAgICAgICAgICBleGNlcnB0OiBwb3N0LmV4Y2VycHQgfHwgJycsXG4gICAgICAgICAgcGxhaW50ZXh0OiBwb3N0LnBsYWludGV4dCB8fCAnJyxcbiAgICAgICAgICBpbWFnZTogcG9zdC5mZWF0dXJlX2ltYWdlIHx8ICcnLFxuICAgICAgICAgIGRhdGU6IHBvc3QucHVibGlzaGVkX2F0LFxuICAgICAgICAgIHNlYXJjaFRpdGxlOiBub3JtYWxpemUocG9zdC50aXRsZSksXG4gICAgICAgICAgc2VhcmNoRXhjZXJwdDogbm9ybWFsaXplKHBvc3QuZXhjZXJwdCksXG4gICAgICAgICAgc2VhcmNoQm9keTogbm9ybWFsaXplKHBvc3QucGxhaW50ZXh0KVxuICAgICAgICB9KSlcblxuICAgICAgICByZXR1cm4gcG9zdHNcbiAgICAgIH0pXG4gICAgICAuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICAvLyBBbGxvdyBhIHJldHJ5IG9uIHRoZSBuZXh0IGtleXN0cm9rZSByYXRoZXIgdGhhbiBjYWNoaW5nIHRoZSBmYWlsdXJlLlxuICAgICAgICBpbmRleFJlcXVlc3QgPSBudWxsXG4gICAgICAgIHRocm93IGVycm9yXG4gICAgICB9KVxuXG4gICAgcmV0dXJuIGluZGV4UmVxdWVzdFxuICB9XG5cbiAgY29uc3Qgc2V0QWN0aXZlID0gaW5kZXggPT4ge1xuICAgIGNvbnN0IGl0ZW1zID0gQXJyYXkuZnJvbShyZXN1bHRzRWwuY2hpbGRyZW4pXG4gICAgaWYgKCFpdGVtcy5sZW5ndGgpIHJldHVyblxuXG4gICAgYWN0aXZlSW5kZXggPSAoaW5kZXggKyBpdGVtcy5sZW5ndGgpICUgaXRlbXMubGVuZ3RoXG5cbiAgICBpdGVtcy5mb3JFYWNoKChpdGVtLCBwb3NpdGlvbikgPT4ge1xuICAgICAgY29uc3QgaXNBY3RpdmUgPSBwb3NpdGlvbiA9PT0gYWN0aXZlSW5kZXhcbiAgICAgIGl0ZW0uY2xhc3NMaXN0LnRvZ2dsZSgnaXMtYWN0aXZlJywgaXNBY3RpdmUpXG4gICAgICBpdGVtLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyhpc0FjdGl2ZSkpXG4gICAgICBpZiAoaXNBY3RpdmUpIGl0ZW0uc2Nyb2xsSW50b1ZpZXcoeyBibG9jazogJ25lYXJlc3QnIH0pXG4gICAgfSlcbiAgfVxuXG4gIGNvbnN0IHJlbmRlciA9IHJlc3VsdHMgPT4ge1xuICAgIGN1cnJlbnRSZXN1bHRzID0gcmVzdWx0c1xuICAgIGFjdGl2ZUluZGV4ID0gLTFcbiAgICByZXN1bHRzRWwuaW5uZXJIVE1MID0gcmVzdWx0cy5tYXAocm93SHRtbCkuam9pbignJylcbiAgfVxuXG4gIC8vIFRoZSBpbmRleCBpcyBvcmRlcmVkIG5ld2VzdCBmaXJzdCwgc28gYW4gZW1wdHkgcXVlcnkgY2FuIG9mZmVyIHNvbWV0aGluZyB0b1xuICAvLyB0YXAgc3RyYWlnaHQgYXdheSBpbnN0ZWFkIG9mIGEgYmxhbmsgc2hlZXQuIENvc3RzIG5vdGhpbmcgZXh0cmEg4oCUIHRoZSBpbmRleFxuICAvLyBpcyBhbHJlYWR5IGJlaW5nIGZldGNoZWQgd2hlbiB0aGUgc2hlZXQgb3BlbnMuXG4gIGNvbnN0IHNob3dSZWNlbnQgPSAoKSA9PiB7XG4gICAgaWYgKCFwb3N0cyB8fCAhcG9zdHMubGVuZ3RoKSB7XG4gICAgICByZW5kZXIoW10pXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICByZW5kZXIocG9zdHMuc2xpY2UoMCwgTUFYX1JFQ0VOVCkpXG4gICAgc2V0TWVzc2FnZSgnJylcbiAgfVxuXG4gIGNvbnN0IHJ1blNlYXJjaCA9ICgpID0+IHtcbiAgICBjb25zdCBxdWVyeSA9IG5vcm1hbGl6ZShpbnB1dC52YWx1ZSlcblxuICAgIGNsZWFyQnV0dG9uLmhpZGRlbiA9ICFpbnB1dC52YWx1ZVxuXG4gICAgaWYgKCFxdWVyeSkge1xuICAgICAgc2hvd1JlY2VudCgpXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBsZXQgdG9rZW5zID0gcXVlcnkuc3BsaXQoJyAnKS5maWx0ZXIoQm9vbGVhbikubWFwKHN0ZW0pXG5cbiAgICAvLyBPbmUtbGV0dGVyIHdvcmRzIChcItCyXCIsIFwi0LhcIikgbWF0Y2ggaW5zaWRlIG5lYXJseSBldmVyeSBwb3N0OyBkcm9wIHRoZW1cbiAgICAvLyB3aGVuIHRoZXJlIGlzIGEgcmVhbCB3b3JkIHRvIHNlYXJjaCBieS5cbiAgICBpZiAodG9rZW5zLnNvbWUodG9rZW4gPT4gdG9rZW4ubGVuZ3RoID4gMSkpIHRva2VucyA9IHRva2Vucy5maWx0ZXIodG9rZW4gPT4gdG9rZW4ubGVuZ3RoID4gMSlcblxuICAgIGNvbnN0IHNlYXJjaCA9ICgpID0+IHtcbiAgICAgIGNvbnN0IHJlc3VsdHMgPSBwb3N0c1xuICAgICAgICAubWFwKHBvc3QgPT4gKHsgcG9zdCwgc2NvcmU6IHNjb3JlUG9zdChwb3N0LCB0b2tlbnMpIH0pKVxuICAgICAgICAuZmlsdGVyKGVudHJ5ID0+IGVudHJ5LnNjb3JlID4gMClcbiAgICAgICAgLnNvcnQoKGEsIGIpID0+IGIuc2NvcmUgLSBhLnNjb3JlKVxuICAgICAgICAuc2xpY2UoMCwgTUFYX1JFU1VMVFMpXG4gICAgICAgIC5tYXAoZW50cnkgPT4gZW50cnkucG9zdClcblxuICAgICAgcmVuZGVyKHJlc3VsdHMpXG4gICAgICBzZXRNZXNzYWdlKHJlc3VsdHMubGVuZ3RoID8gJycgOiByb290LmRhdGFzZXQuc2VhcmNoRW1wdHkgfHwgJ9Cd0LjRh9C10LPQviDQvdC1INC90LDQudC00LXQvdC+JylcbiAgICB9XG5cbiAgICBpZiAocG9zdHMpIHtcbiAgICAgIHNlYXJjaCgpXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBzZXRMb2FkaW5nKClcblxuICAgIGxvYWRJbmRleCgpXG4gICAgICAudGhlbigoKSA9PiB7XG4gICAgICAgIC8vIFRoZSByZWFkZXIgbWF5IGhhdmUgdHlwZWQgb24sIG9yIGNsb3NlZCB0aGUgc2hlZXQsIHdoaWxlIHdlIHdhaXRlZC5cbiAgICAgICAgaWYgKG5vcm1hbGl6ZShpbnB1dC52YWx1ZSkgPT09IHF1ZXJ5KSBzZWFyY2goKVxuICAgICAgICBlbHNlIHJ1blNlYXJjaCgpXG4gICAgICB9KVxuICAgICAgLmNhdGNoKCgpID0+IHNldE1lc3NhZ2Uocm9vdC5kYXRhc2V0LnNlYXJjaEVycm9yIHx8ICfQn9C+0LjRgdC6INCy0YDQtdC80LXQvdC90L4g0L3QtdC00L7RgdGC0YPQv9C10L0nKSlcbiAgfVxuXG4gIGNvbnN0IGlzT3BlbiA9ICgpID0+IHJvb3RFbC5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLXNlYXJjaC1vcGVuJylcblxuICBjb25zdCBzZXRPcGVuID0gb3BlbiA9PiB7XG4gICAgaWYgKG9wZW4gPT09IGlzT3BlbigpKSByZXR1cm5cblxuICAgIGlmIChvcGVuKSB7XG4gICAgICByb290LmhpZGRlbiA9IGZhbHNlXG4gICAgICBsYXN0Rm9jdXNlZEVsZW1lbnQgPSBkb2N1bWVudC5hY3RpdmVFbGVtZW50XG5cbiAgICAgIC8vIEZvcmNlIGEgcmVmbG93IHNvIHRoZSBzaGVldCBhbmltYXRlcyBpbiBmcm9tIGl0cyBvZmYtc2NyZWVuIHRyYW5zZm9ybVxuICAgICAgLy8gaW5zdGVhZCBvZiBhcHBlYXJpbmcgaW4gcGxhY2UuXG4gICAgICB2b2lkIHJvb3Qub2Zmc2V0V2lkdGhcbiAgICB9XG5cbiAgICByb290RWwuY2xhc3NMaXN0LnRvZ2dsZSgnaXMtc2VhcmNoLW9wZW4nLCBvcGVuKVxuXG4gICAgaWYgKG9wZW4pIHtcbiAgICAgIHN0b3BLZXlib2FyZFRyYWNraW5nID0gdHJhY2tLZXlib2FyZEluc2V0KHJvb3QsICdzZWFyY2gnKVxuXG4gICAgICAvLyBPbiBhIHBob25lIHRoZSBzaGVldCBvcGVucyBvbiB0aGUgbGF0ZXN0IHBvc3RzIGFuZCBsZWF2ZXMgdGhlIGtleWJvYXJkXG4gICAgICAvLyBkb3duIHVudGlsIHRoZSBmaWVsZCBpcyB0YXBwZWQ6IHJhaXNpbmcgaXQgd2l0aCB0aGUgc2hlZXQgbWFkZSB0aGVcbiAgICAgIC8vIHdob2xlIHNjcmVlbiBsdXJjaC4gV2l0aCBhIHJlYWwga2V5Ym9hcmQgdGhlIGZpZWxkIGlzIGZvY3VzZWQgYXRcbiAgICAgIC8vIG9uY2UsIHN5bmNocm9ub3VzbHk6IGZyb20gcmVxdWVzdEFuaW1hdGlvbkZyYW1lIHRoZSB1c2VyLWdlc3R1cmUgY2hhaW5cbiAgICAgIC8vIGlzIGJyb2tlbiBhbmQgaU9TIFNhZmFyaSByZWZ1c2VzIHRvIHJhaXNlIGFuIG9uLXNjcmVlbiBvbmUuXG4gICAgICBpZiAod2luZG93Lm1hdGNoTWVkaWEoREVTS1RPUCkubWF0Y2hlcykgaW5wdXQuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG4gICAgICBlbHNlIHNoZWV0LmZvY3VzKHsgcHJldmVudFNjcm9sbDogdHJ1ZSB9KVxuXG4gICAgICBsb2FkSW5kZXgoKVxuICAgICAgICAudGhlbigoKSA9PiB7XG4gICAgICAgICAgaWYgKGlzT3BlbigpICYmICFpbnB1dC52YWx1ZSkgc2hvd1JlY2VudCgpXG4gICAgICAgIH0pXG4gICAgICAgIC5jYXRjaCgoKSA9PiB7fSlcblxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgc3RvcEtleWJvYXJkVHJhY2tpbmcoKVxuXG4gICAgaW5wdXQudmFsdWUgPSAnJ1xuICAgIGNsZWFyQnV0dG9uLmhpZGRlbiA9IHRydWVcbiAgICByZW5kZXIoW10pXG4gICAgc2V0TWVzc2FnZSgnJylcblxuICAgIGlmIChsYXN0Rm9jdXNlZEVsZW1lbnQgJiYgbGFzdEZvY3VzZWRFbGVtZW50LmlzQ29ubmVjdGVkKSBsYXN0Rm9jdXNlZEVsZW1lbnQuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG5cbiAgICAvLyBLZWVwIHRoZSBub2RlIGluIHRoZSB0cmVlIHVudGlsIHRoZSBzbGlkZS1vdXQgYW5pbWF0aW9uIGZpbmlzaGVzLlxuICAgIHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIGlmICghaXNPcGVuKCkpIHJvb3QuaGlkZGVuID0gdHJ1ZVxuICAgIH0sIDI0MClcbiAgfVxuXG4gIC8vIFRha2Ugb3ZlciBldmVyeSBzZWFyY2ggdHJpZ2dlciwgaW5jbHVkaW5nIGxpbmtzIHRoYXQgdXNlZCB0byBoYW5kIG9mZiB0b1xuICAvLyBzb2RvLXNlYXJjaC5cbiAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnW2RhdGEtZ2hvc3Qtc2VhcmNoXSwgW2RhdGEtc2VhcmNoLW9wZW5dJykuZm9yRWFjaCh0cmlnZ2VyID0+IHtcbiAgICB0cmlnZ2VyLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgc2V0T3BlbighaXNPcGVuKCkpXG4gICAgfSlcbiAgfSlcblxuICBjbG9zZUNvbnRyb2xzLmZvckVhY2goY29udHJvbCA9PiB7XG4gICAgY29udHJvbC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHNldE9wZW4oZmFsc2UpKVxuICB9KVxuXG4gIC8vIFdpZGUgc2NyZWVucyBsZWF2ZSB0aGUgcGFnZSdzIHNjcm9sbGJhciBpbiBwbGFjZSB3aGlsZSBzZWFyY2ggaXMgb3BlblxuICAvLyAoc2VlIHNlYXJjaC5jc3MpLCBzbyB0aGUgd2hlZWwgaXMgc3RvcHBlZCBoZXJlIGluc3RlYWQ6IGl0IHNjcm9sbHMgdGhlXG4gIC8vIHJlc3VsdHMgd2hlbiB0aGV5IG92ZXJmbG93IGFuZCBub3RoaW5nIGF0IGFsbCBvdGhlcndpc2UuXG4gIHJvb3QuYWRkRXZlbnRMaXN0ZW5lcignd2hlZWwnLCBldmVudCA9PiB7XG4gICAgY29uc3Qgc2Nyb2xsYWJsZSA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KCdbZGF0YS1zZWFyY2gtcmVzdWx0c10nKSAmJlxuICAgICAgcmVzdWx0c0VsLnNjcm9sbEhlaWdodCA+IHJlc3VsdHNFbC5jbGllbnRIZWlnaHRcblxuICAgIGlmICghc2Nyb2xsYWJsZSkgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICB9LCB7IHBhc3NpdmU6IGZhbHNlIH0pXG5cbiAgcmVzdWx0c0VsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZXZlbnQgPT4ge1xuICAgIGlmICghZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ2FbaHJlZl0nKSkgcmV0dXJuXG4gICAgaWYgKHdpbmRvdy5zaW1wbHlTdGFydE5hdmlnYXRpb24pIHdpbmRvdy5zaW1wbHlTdGFydE5hdmlnYXRpb24oKVxuICAgIC8vIEJhY2sgZnJvbSB0aGUgcG9zdCwgdGhlIHBhZ2UgaXMgc2hvd24gd2l0aG91dCB0aGUgc2hlZXQgb3ZlciBpdC5cbiAgICB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiBzZXRPcGVuKGZhbHNlKSwgMClcbiAgfSlcblxuICBpbnB1dC5hZGRFdmVudExpc3RlbmVyKCdpbnB1dCcsIHJ1blNlYXJjaClcblxuICBjbGVhckJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICBpbnB1dC52YWx1ZSA9ICcnXG4gICAgcnVuU2VhcmNoKClcbiAgICBpbnB1dC5mb2N1cygpXG4gIH0pXG5cbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIGV2ZW50ID0+IHtcbiAgICBpZiAoZXZlbnQua2V5ID09PSAnLycgJiYgIWlzT3BlbigpICYmICEvXihJTlBVVHxURVhUQVJFQSkkLy50ZXN0KGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQudGFnTmFtZSkpIHtcbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICAgIHNldE9wZW4odHJ1ZSlcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGlmICghaXNPcGVuKCkpIHJldHVyblxuXG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0VzY2FwZScpIHtcbiAgICAgIC8vIEVzYyBjbG9zZXMgYSB6b29tZWQgcGljdHVyZSBmaXJzdCwgbm90aGluZyBlbHNlLlxuICAgICAgaWYgKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJy5tZWRpdW0tem9vbS1pbWFnZS0tb3BlbmVkJykpIHJldHVyblxuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgc2V0T3BlbihmYWxzZSlcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGlmIChldmVudC5rZXkgPT09ICdBcnJvd0Rvd24nKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBzZXRBY3RpdmUoYWN0aXZlSW5kZXggKyAxKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0Fycm93VXAnKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBzZXRBY3RpdmUoYWN0aXZlSW5kZXggLSAxKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0VudGVyJykge1xuICAgICAgY29uc3QgdGFyZ2V0ID0gYWN0aXZlSW5kZXggPj0gMCA/IGN1cnJlbnRSZXN1bHRzW2FjdGl2ZUluZGV4XSA6IGN1cnJlbnRSZXN1bHRzWzBdXG4gICAgICBpZiAoIXRhcmdldCkgcmV0dXJuXG5cbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KClcbiAgICAgIGlmICh3aW5kb3cuc2ltcGx5U3RhcnROYXZpZ2F0aW9uKSB3aW5kb3cuc2ltcGx5U3RhcnROYXZpZ2F0aW9uKClcbiAgICAgIHdpbmRvdy5sb2NhdGlvbi5hc3NpZ24odGFyZ2V0LnVybClcbiAgICAgIHJldHVyblxuICAgIH1cblxuICAgIGlmIChldmVudC5rZXkgIT09ICdUYWInKSByZXR1cm5cblxuICAgIC8vIFR3byBmb2N1c2FibGUgc3RvcHMgb25seSAoaW5wdXQgYW5kIGNhbmNlbCksIHNvIGEgbWFudWFsIHdyYXAgaXMgZW5vdWdoLlxuICAgIGNvbnN0IGZvY3VzYWJsZSA9IEFycmF5LmZyb20oc2hlZXQucXVlcnlTZWxlY3RvckFsbChcbiAgICAgICdpbnB1dCwgYVtocmVmXSwgYnV0dG9uOm5vdChbZGlzYWJsZWRdKTpub3QoW2hpZGRlbl0pJ1xuICAgICkpXG4gICAgaWYgKCFmb2N1c2FibGUubGVuZ3RoKSByZXR1cm5cblxuICAgIGNvbnN0IGZpcnN0ID0gZm9jdXNhYmxlWzBdXG4gICAgY29uc3QgbGFzdCA9IGZvY3VzYWJsZVtmb2N1c2FibGUubGVuZ3RoIC0gMV1cblxuICAgIGlmIChldmVudC5zaGlmdEtleSAmJiBkb2N1bWVudC5hY3RpdmVFbGVtZW50ID09PSBmaXJzdCkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgbGFzdC5mb2N1cygpXG4gICAgfSBlbHNlIGlmICghZXZlbnQuc2hpZnRLZXkgJiYgZG9jdW1lbnQuYWN0aXZlRWxlbWVudCA9PT0gbGFzdCkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgZmlyc3QuZm9jdXMoKVxuICAgIH1cbiAgfSlcbn1cbiIsIi8qIFN1YnNjcmliZVxuLyogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICAgVGhlIMKr0J/QvtC00L/QuNGB0LDRgtGM0YHRj8K7IGRpYWxvZyAoYSBib3R0b20gc2hlZXQgb24gcGhvbmVzKSBhbmQgdGhlIHNhbWUgYmxvY2sgdW5kZXJcbiAgIGEgcG9zdC4gVGhlIGZvcm1zIGFyZSByZWFsIEdob3N0IG1lbWJlciBmb3JtczogUG9ydGFsJ3Mgc2NyaXB0IHNlbmRzIHRoZW1cbiAgIGFuZCBtYXJrcyB0aGUgZm9ybSAubG9hZGluZyAvIC5zdWNjZXNzIC8gLmVycm9yLiBUaGlzIG1vZHVsZSBhZGRzIHRoZVxuICAgYWRkcmVzcyBjaGVjayBiZWZvcmUgc2VuZGluZyBhbmQgdHVybnMgR2hvc3QncyBjbGFzc2VzIGludG8gdGhlIGJsb2NrJ3NcbiAgIHN0YXRlcyDigJQgZG90cyB3aGlsZSBzZW5kaW5nLCDCq9Ce0YHRgtCw0LvQvtGB0Ywg0L/QvtC00YLQstC10YDQtNC40YLRjMK7IOKAlCB3aXRob3V0IGNoYW5naW5nIGl0cyBoZWlnaHQuICovXG5cbmltcG9ydCB7IHRyYWNrS2V5Ym9hcmRJbnNldCB9IGZyb20gJy4vdXRpbC9rZXlib2FyZC1pbnNldCdcblxuY29uc3QgSU5WQUxJRF9FTUFJTCA9ICfQn9C+0YXQvtC20LUsINCyINCw0LTRgNC10YHQtSDQvtGI0LjQsdC60LAnXG5jb25zdCBTRU5EX0ZBSUxFRCA9ICfQndC1INC/0L7Qu9GD0YfQuNC70L7RgdGMINC+0YLQv9GA0LDQstC40YLRjCwg0LXRidGRINGA0LDQtz8nXG5cbmNvbnN0IHJlc2V0Qm94ID0gYm94ID0+IHtcbiAgaWYgKCFib3gpIHJldHVyblxuICBib3guY2xhc3NMaXN0LnJlbW92ZSgnaXMtZG9uZScpXG5cbiAgYm94LnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkYXRhLXN1YnNjcmliZS1mb3JtXScpLmZvckVhY2goZm9ybSA9PiB7XG4gICAgZm9ybS5yZXNldCgpXG4gICAgZm9ybS5jbGFzc0xpc3QucmVtb3ZlKCdpcy1pbnZhbGlkJywgJ2xvYWRpbmcnLCAnc3VjY2VzcycsICdlcnJvcicpXG4gICAgY29uc3QgZXJyb3IgPSBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lcnJvcl0nKVxuICAgIGlmIChlcnJvcikgZXJyb3IudGV4dENvbnRlbnQgPSAnJ1xuICB9KVxufVxuXG5jb25zdCBzaG93RXJyb3IgPSAoZm9ybSwgbWVzc2FnZSkgPT4ge1xuICBmb3JtLmNsYXNzTGlzdC5hZGQoJ2lzLWludmFsaWQnKVxuICBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lcnJvcl0nKS50ZXh0Q29udGVudCA9IG1lc3NhZ2Vcbn1cblxuY29uc3QgY2xlYXJFcnJvciA9IGZvcm0gPT4ge1xuICBmb3JtLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLWludmFsaWQnKVxuICBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lcnJvcl0nKS50ZXh0Q29udGVudCA9ICcnXG59XG5cbi8vIEZvbGxvd3MgdGhlIGNsYXNzZXMgR2hvc3QgcHV0cyBvbiB0aGUgZm9ybSB3aGlsZSBzZW5kaW5nIGl0LlxuY29uc3Qgd2F0Y2hGb3JtID0gZm9ybSA9PiB7XG4gIGNvbnN0IGJveCA9IGZvcm0uY2xvc2VzdCgnLnN1Yi1ib3gnKVxuICBjb25zdCBpbnB1dCA9IGZvcm0ucXVlcnlTZWxlY3RvcignW2RhdGEtbWVtYmVycy1lbWFpbF0nKVxuICBjb25zdCBidXR0b24gPSBmb3JtLnF1ZXJ5U2VsZWN0b3IoJ1t0eXBlPVwic3VibWl0XCJdJylcblxuICBjb25zdCBzeW5jID0gKCkgPT4ge1xuICAgIGNvbnN0IHNlbmRpbmcgPSBmb3JtLmNsYXNzTGlzdC5jb250YWlucygnbG9hZGluZycpXG5cbiAgICBidXR0b24uZGlzYWJsZWQgPSBzZW5kaW5nXG4gICAgYnV0dG9uLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWxvYWRpbmcnLCBzZW5kaW5nKSAvLyB0aGUgbGFiZWwgaGlkZXMgYW5kIHRocmVlIGRvdHMgcHVsc2Ugb3ZlciBpdFxuICAgIGJ1dHRvbi5zZXRBdHRyaWJ1dGUoJ2FyaWEtYnVzeScsIFN0cmluZyhzZW5kaW5nKSlcblxuICAgIGlmIChmb3JtLmNsYXNzTGlzdC5jb250YWlucygnc3VjY2VzcycpKSB7XG4gICAgICBmb3JtLmNsYXNzTGlzdC5yZW1vdmUoJ3N1Y2Nlc3MnKVxuICAgICAgYm94LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1lbWFpbF0nKS50ZXh0Q29udGVudCA9IGlucHV0LnZhbHVlXG4gICAgICBib3guY2xhc3NMaXN0LmFkZCgnaXMtZG9uZScpXG4gICAgICBjb25zdCBkb25lID0gYm94LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXN1YnNjcmliZS1jbG9zZV0ubS1jbG9zZScpXG4gICAgICAvLyBmb2N1cyBmb3Iga2V5Ym9hcmQgYW5kIHNjcmVlbiByZWFkZXJzLCB3aXRob3V0IGEgcmluZyB0aGUgcmVhZGVyIGRpZG4ndCBhc2sgZm9yXG4gICAgICBpZiAoZG9uZSkgZG9uZS5mb2N1cyh7IHByZXZlbnRTY3JvbGw6IHRydWUsIGZvY3VzVmlzaWJsZTogZmFsc2UgfSlcbiAgICB9IGVsc2UgaWYgKGZvcm0uY2xhc3NMaXN0LmNvbnRhaW5zKCdlcnJvcicpKSB7XG4gICAgICBmb3JtLmNsYXNzTGlzdC5yZW1vdmUoJ2Vycm9yJylcbiAgICAgIHNob3dFcnJvcihmb3JtLCBTRU5EX0ZBSUxFRClcbiAgICB9XG4gIH1cblxuICBuZXcgd2luZG93Lk11dGF0aW9uT2JzZXJ2ZXIoc3luYykub2JzZXJ2ZShmb3JtLCB7IGF0dHJpYnV0ZXM6IHRydWUsIGF0dHJpYnV0ZUZpbHRlcjogWydjbGFzcyddIH0pXG4gIGlucHV0LmFkZEV2ZW50TGlzdGVuZXIoJ2lucHV0JywgKCkgPT4gY2xlYXJFcnJvcihmb3JtKSlcbn1cblxuZXhwb3J0IGNvbnN0IGluaXRTdWJzY3JpYmUgPSAoKSA9PiB7XG4gIGNvbnN0IHJvb3QgPSBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnRcbiAgY29uc3QgZm9ybXMgPSBBcnJheS5mcm9tKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkYXRhLXN1YnNjcmliZS1mb3JtXScpKVxuXG4gIGZvcm1zLmZvckVhY2god2F0Y2hGb3JtKVxuXG4gIC8vIFJ1bnMgaW4gdGhlIGNhcHR1cmUgcGhhc2UsIGJlZm9yZSBQb3J0YWwncyBvd24gbGlzdGVuZXIgb24gdGhlIGZvcm06IGFcbiAgLy8gd3JvbmcgYWRkcmVzcyBuZXZlciBsZWF2ZXMgdGhlIHBhZ2UuXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3N1Ym1pdCcsIGV2ZW50ID0+IHtcbiAgICBjb25zdCBmb3JtID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QgJiYgZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXN1YnNjcmliZS1mb3JtXScpXG4gICAgaWYgKCFmb3JtKSByZXR1cm5cblxuICAgIGNvbnN0IGlucHV0ID0gZm9ybS5xdWVyeVNlbGVjdG9yKCdbZGF0YS1tZW1iZXJzLWVtYWlsXScpXG4gICAgaW5wdXQudmFsdWUgPSBpbnB1dC52YWx1ZS50cmltKClcblxuICAgIGlmICghaW5wdXQudmFsdWUgfHwgIWlucHV0LmNoZWNrVmFsaWRpdHkoKSkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgZXZlbnQuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKClcbiAgICAgIHNob3dFcnJvcihmb3JtLCBJTlZBTElEX0VNQUlMKVxuICAgICAgaW5wdXQuZm9jdXMoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgY2xlYXJFcnJvcihmb3JtKVxuICB9LCB0cnVlKVxuXG4gIGNvbnN0IG1vZGFsID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignW2RhdGEtc3Vic2NyaWJlLW1vZGFsXScpXG4gIGlmICghbW9kYWwpIHJldHVyblxuXG4gIGNvbnN0IGNhcmQgPSBtb2RhbC5xdWVyeVNlbGVjdG9yKCcuc3ViLWJveCcpXG4gIGxldCByZXR1cm5Gb2N1c1xuICBsZXQgY2xvc2VUaW1lclxuICBsZXQgc3RvcEtleWJvYXJkVHJhY2tpbmcgPSAoKSA9PiB7fVxuXG4gIGNvbnN0IGlzT3BlbiA9ICgpID0+ICFtb2RhbC5oaWRkZW4gJiYgbW9kYWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1vcGVuJylcblxuICBjb25zdCBvcGVuID0gKCkgPT4ge1xuICAgIGlmIChpc09wZW4oKSkgcmV0dXJuXG5cbiAgICByZXR1cm5Gb2N1cyA9IGRvY3VtZW50LmFjdGl2ZUVsZW1lbnRcbiAgICByZXNldEJveChjYXJkKVxuICAgIHdpbmRvdy5jbGVhclRpbWVvdXQoY2xvc2VUaW1lcilcbiAgICBtb2RhbC5oaWRkZW4gPSBmYWxzZVxuICAgIHJvb3QuY2xhc3NMaXN0LmFkZCgnaGFzLW1vZGFsJylcbiAgICByb290LnN0eWxlLm92ZXJmbG93ID0gJ2hpZGRlbidcbiAgICBzdG9wS2V5Ym9hcmRUcmFja2luZyA9IHRyYWNrS2V5Ym9hcmRJbnNldChtb2RhbCwgJ3N1YnNjcmliZScpXG4gICAgd2luZG93LnJlcXVlc3RBbmltYXRpb25GcmFtZSgoKSA9PiBtb2RhbC5jbGFzc0xpc3QuYWRkKCdpcy1vcGVuJykpXG5cbiAgICAvLyBXaXRoIGEgcmVhbCBrZXlib2FyZCB0aGUgZmllbGQgaXMgcmVhZHkgYXQgb25jZS4gT24gYSBwaG9uZSB0aGUgc2hlZXRcbiAgICAvLyBvcGVucyB3aXRoIHRoZSBrZXlib2FyZCBkb3duLCB0aGUgZmllbGQgaXMgb25lIHRhcCBhd2F5LlxuICAgIGlmICh3aW5kb3cubWF0Y2hNZWRpYSgnKG1pbi13aWR0aDogNjQxcHgpJykubWF0Y2hlcykge1xuICAgICAgbW9kYWwucXVlcnlTZWxlY3RvcignW2RhdGEtbWVtYmVycy1lbWFpbF0nKS5mb2N1cyh7IHByZXZlbnRTY3JvbGw6IHRydWUgfSlcbiAgICB9IGVsc2Uge1xuICAgICAgY2FyZC5zZXRBdHRyaWJ1dGUoJ3RhYmluZGV4JywgJy0xJylcbiAgICAgIGNhcmQuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG4gICAgfVxuICB9XG5cbiAgY29uc3QgY2xvc2UgPSAoKSA9PiB7XG4gICAgaWYgKCFpc09wZW4oKSkgcmV0dXJuXG5cbiAgICBtb2RhbC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1vcGVuJylcbiAgICByb290LmNsYXNzTGlzdC5yZW1vdmUoJ2hhcy1tb2RhbCcpXG4gICAgcm9vdC5zdHlsZS5vdmVyZmxvdyA9ICcnXG4gICAgc3RvcEtleWJvYXJkVHJhY2tpbmcoKVxuICAgIGNsb3NlVGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7IG1vZGFsLmhpZGRlbiA9IHRydWUgfSwgMTgwKVxuICAgIGlmIChyZXR1cm5Gb2N1cyAmJiByZXR1cm5Gb2N1cy5pc0Nvbm5lY3RlZCkgcmV0dXJuRm9jdXMuZm9jdXMoeyBwcmV2ZW50U2Nyb2xsOiB0cnVlIH0pXG4gIH1cblxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICBpZiAoZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXN1YnNjcmliZS1vcGVuXScpKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBvcGVuKClcbiAgICB9XG4gIH0pXG5cbiAgLy8gTGlua3MgdGhhdCB3b3VsZCBvcGVuIFBvcnRhbCdzIHNpZ24tdXAgKGEgbWVtYmVycy1vbmx5IG5vdGljZSwgYW4gb2xkXG4gIC8vIG5ld3NsZXR0ZXIgbGluaykgb3BlbiB0aGlzIGRpYWxvZyBpbnN0ZWFkLiBDYXB0dXJlIHBoYXNlLCBzbyBQb3J0YWwncyBvd25cbiAgLy8gaGFuZGxlciBvbiB0aGUgbGluayBuZXZlciBydW5zLlxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICBjb25zdCBsaW5rID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXBvcnRhbD1cInNpZ251cFwiXSwgYVtocmVmPVwiIy9wb3J0YWwvc2lnbnVwXCJdLCBhW2hyZWY9XCIjL3BvcnRhbC9zaWdudXAvXCJdJylcbiAgICBpZiAoIWxpbmspIHJldHVyblxuXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgIGV2ZW50LnN0b3BQcm9wYWdhdGlvbigpXG4gICAgb3BlbigpXG4gIH0sIHRydWUpXG5cbiAgbW9kYWwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBldmVudCA9PiB7XG4gICAgaWYgKGV2ZW50LnRhcmdldCA9PT0gbW9kYWwgfHwgZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXN1YnNjcmliZS1jbG9zZV0nKSkgY2xvc2UoKVxuICB9KVxuXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCBldmVudCA9PiB7XG4gICAgaWYgKCFpc09wZW4oKSkgcmV0dXJuXG5cbiAgICBpZiAoZXZlbnQua2V5ID09PSAnRXNjYXBlJykge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgICAgY2xvc2UoKVxuICAgICAgcmV0dXJuXG4gICAgfVxuXG4gICAgaWYgKGV2ZW50LmtleSAhPT0gJ1RhYicpIHJldHVyblxuXG4gICAgLy8ga2VlcCBUYWIgaW5zaWRlIHRoZSBkaWFsb2dcbiAgICBjb25zdCBmb2N1c2FibGUgPSBBcnJheS5mcm9tKG1vZGFsLnF1ZXJ5U2VsZWN0b3JBbGwoJ2J1dHRvbiwgaW5wdXQsIGFbaHJlZl0nKSlcbiAgICAgIC5maWx0ZXIoZWxlbWVudCA9PiBlbGVtZW50LmdldENsaWVudFJlY3RzKCkubGVuZ3RoICYmICFlbGVtZW50LmRpc2FibGVkICYmXG4gICAgICAgIHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGVsZW1lbnQpLnZpc2liaWxpdHkgIT09ICdoaWRkZW4nKVxuICAgIGlmICghZm9jdXNhYmxlLmxlbmd0aCkgcmV0dXJuXG5cbiAgICBjb25zdCBmaXJzdCA9IGZvY3VzYWJsZVswXVxuICAgIGNvbnN0IGxhc3QgPSBmb2N1c2FibGVbZm9jdXNhYmxlLmxlbmd0aCAtIDFdXG5cbiAgICBpZiAoZXZlbnQuc2hpZnRLZXkgJiYgKGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgPT09IGZpcnN0IHx8IGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgPT09IGNhcmQpKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBsYXN0LmZvY3VzKClcbiAgICB9IGVsc2UgaWYgKCFldmVudC5zaGlmdEtleSAmJiBkb2N1bWVudC5hY3RpdmVFbGVtZW50ID09PSBsYXN0KSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpXG4gICAgICBmaXJzdC5mb2N1cygpXG4gICAgfVxuICB9KVxufVxuIiwiLyogVHVybnN0aWxlXG4vKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICBCb3RzIHBvc3Qgb3RoZXIgcGVvcGxlJ3MgYWRkcmVzc2VzIHRvIHRoZSBzaWdudXAgZm9ybSAoMjAyNi0xMi0xNDogfjgwIGFcbiAgIGRheSwgZnJvbSByb3RhdGluZyBjbG91ZCBJUHMpLiBDbG91ZGZsYXJlIGFuc3dlcnMgYSBQT1NUIHRvXG4gICAvbWVtYmVycy9hcGkvc2VuZC1tYWdpYy1saW5rLyB3aXRoIGEgSlMgY2hhbGxlbmdlLCB3aGljaCBhIGZldGNoIGZyb20gdGhlXG4gICBwYWdlIGNhbid0IHNvbHZlLiBBbiBpbnZpc2libGUgVHVybnN0aWxlIHdpZGdldCB3aXRoIHByZS1jbGVhcmFuY2Ugc2V0cyB0aGVcbiAgIGNmX2NsZWFyYW5jZSBjb29raWUgYmVmb3JlaGFuZCwgc28gYSByZWFsIHJlYWRlcidzIHJlcXVlc3QgZ29lcyB0aHJvdWdoLlxuICAgSXQgcnVucyBvbmx5IHdoZW4gc29tZW9uZSBpcyBhYm91dCB0byBzaWduIHVwIG9yIHNpZ24gaW46IGZvY3VzIG9uIGFcbiAgIG1lbWJlciBmb3JtLCBhIFBvcnRhbCBsaW5rLCBvciAjL3BvcnRhbCBpbiB0aGUgYWRkcmVzcy4gKi9cblxuY29uc3QgU0lURV9LRVkgPSAnMHg0QUFBQUFBR3ZrUkdLNkNHZzNnQzFUJ1xuY29uc3QgU0NSSVBUID0gJ2h0dHBzOi8vY2hhbGxlbmdlcy5jbG91ZGZsYXJlLmNvbS90dXJuc3RpbGUvdjAvYXBpLmpzP3JlbmRlcj1leHBsaWNpdCdcbmNvbnN0IFNUT1JFID0gJ2NmLWNsZWFyYW5jZS1hdCdcbmNvbnN0IEZSRVNIX01TID0gMjAgKiA2MCAqIDYwICogMTAwMCAvLyB0aGUgem9uZSBrZWVwcyBjbGVhcmFuY2UgZm9yIDI0IGhcblxubGV0IHBlbmRpbmdcblxuY29uc3QgaXNGcmVzaCA9ICgpID0+IHtcbiAgdHJ5IHtcbiAgICByZXR1cm4gRGF0ZS5ub3coKSAtIE51bWJlcih3aW5kb3cubG9jYWxTdG9yYWdlLmdldEl0ZW0oU1RPUkUpIHx8IDApIDwgRlJFU0hfTVNcbiAgfSBjYXRjaCAoZSkge1xuICAgIHJldHVybiBmYWxzZVxuICB9XG59XG5cbmNvbnN0IGxvYWRTY3JpcHQgPSAoKSA9PiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gIGlmICh3aW5kb3cudHVybnN0aWxlKSByZXR1cm4gcmVzb2x2ZSh3aW5kb3cudHVybnN0aWxlKVxuICBjb25zdCBzY3JpcHQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzY3JpcHQnKVxuICBzY3JpcHQuc3JjID0gU0NSSVBUXG4gIHNjcmlwdC5hc3luYyA9IHRydWVcbiAgc2NyaXB0Lm9ubG9hZCA9ICgpID0+IHJlc29sdmUod2luZG93LnR1cm5zdGlsZSlcbiAgc2NyaXB0Lm9uZXJyb3IgPSByZWplY3RcbiAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzY3JpcHQpXG59KVxuXG4vLyBSZXNvbHZlcyB3aGVuIHRoZSBjbGVhcmFuY2UgY29va2llIGlzIHNldCAob3IgcmlnaHQgYXdheSBpZiBpdCdzIGZyZXNoKS5cbi8vIE5ldmVyIHJlamVjdHM6IGlmIFR1cm5zdGlsZSBjYW4ndCBsb2FkLCB0aGUgZm9ybSBzdGlsbCB0cmllcyB0byBzZW5kLlxuZXhwb3J0IGNvbnN0IGVuc3VyZUNsZWFyYW5jZSA9ICgpID0+IHtcbiAgaWYgKGlzRnJlc2goKSkgcmV0dXJuIFByb21pc2UucmVzb2x2ZSgpXG4gIGlmIChwZW5kaW5nKSByZXR1cm4gcGVuZGluZ1xuXG4gIHBlbmRpbmcgPSBsb2FkU2NyaXB0KCkudGhlbih0dXJuc3RpbGUgPT4gbmV3IFByb21pc2UocmVzb2x2ZSA9PiB7XG4gICAgY29uc3QgYm94ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2JylcbiAgICBib3guaGlkZGVuID0gdHJ1ZVxuICAgIGRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQoYm94KVxuICAgIGNvbnN0IGRvbmUgPSBvayA9PiB7XG4gICAgICBpZiAob2spIHtcbiAgICAgICAgdHJ5IHsgd2luZG93LmxvY2FsU3RvcmFnZS5zZXRJdGVtKFNUT1JFLCBTdHJpbmcoRGF0ZS5ub3coKSkpIH0gY2F0Y2ggKGUpIHt9XG4gICAgICB9XG4gICAgICBib3gucmVtb3ZlKClcbiAgICAgIHBlbmRpbmcgPSBudWxsXG4gICAgICByZXNvbHZlKClcbiAgICB9XG4gICAgdHVybnN0aWxlLnJlbmRlcihib3gsIHtcbiAgICAgIHNpdGVrZXk6IFNJVEVfS0VZLFxuICAgICAgY2FsbGJhY2s6ICgpID0+IGRvbmUodHJ1ZSksXG4gICAgICAnZXJyb3ItY2FsbGJhY2snOiAoKSA9PiBkb25lKGZhbHNlKSxcbiAgICAgICd0aW1lb3V0LWNhbGxiYWNrJzogKCkgPT4gZG9uZShmYWxzZSlcbiAgICB9KVxuICB9KSkuY2F0Y2goKCkgPT4geyBwZW5kaW5nID0gbnVsbCB9KVxuXG4gIHJldHVybiBwZW5kaW5nXG59XG5cbmV4cG9ydCBjb25zdCBpbml0VHVybnN0aWxlID0gKCkgPT4ge1xuICBjb25zdCB3YXJtID0gKCkgPT4geyBlbnN1cmVDbGVhcmFuY2UoKSB9XG4gIGNvbnN0IG1lbWJlckZpZWxkID0gZWwgPT4gZWwuY2xvc2VzdCAmJiBlbC5jbG9zZXN0KCdmb3JtW2RhdGEtbWVtYmVycy1mb3JtXScpXG5cbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignZm9jdXNpbicsIGV2ZW50ID0+IHsgaWYgKG1lbWJlckZpZWxkKGV2ZW50LnRhcmdldCkpIHdhcm0oKSB9KVxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIGV2ZW50ID0+IHtcbiAgICBpZiAobWVtYmVyRmllbGQoZXZlbnQudGFyZ2V0KSB8fCAoZXZlbnQudGFyZ2V0LmNsb3Nlc3QgJiYgZXZlbnQudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXBvcnRhbF0sIFtkYXRhLXN1YnNjcmliZS1vcGVuXSwgYVtocmVmKj1cIiMvcG9ydGFsXCJdJykpKSB3YXJtKClcbiAgfSlcbiAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2hhc2hjaGFuZ2UnLCAoKSA9PiB7IGlmICh3aW5kb3cubG9jYXRpb24uaGFzaC5zdGFydHNXaXRoKCcjL3BvcnRhbCcpKSB3YXJtKCkgfSlcbiAgaWYgKHdpbmRvdy5sb2NhdGlvbi5oYXNoLnN0YXJ0c1dpdGgoJyMvcG9ydGFsJykpIHdhcm0oKVxuXG4gIC8vIEEgZm9ybSBzZW50IGJlZm9yZSB0aGUgY29va2llIGlzIHJlYWR5IHdhaXRzIGZvciBpdCwgdGhlbiBnb2VzIGFnYWluLlxuICAvLyBSZWdpc3RlcmVkIGFmdGVyIHRoZSBzdWJzY3JpYmUgY2hlY2ssIHNvIGEgd3JvbmcgYWRkcmVzcyBzdG9wcyBmaXJzdC5cbiAgY29uc3QgcmVsZWFzZWQgPSBuZXcgV2Vha1NldCgpXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3N1Ym1pdCcsIGV2ZW50ID0+IHtcbiAgICBjb25zdCBmb3JtID0gbWVtYmVyRmllbGQoZXZlbnQudGFyZ2V0KVxuICAgIGlmICghZm9ybSB8fCBldmVudC5kZWZhdWx0UHJldmVudGVkIHx8IGlzRnJlc2goKSkgcmV0dXJuXG4gICAgaWYgKHJlbGVhc2VkLmhhcyhmb3JtKSkge1xuICAgICAgcmVsZWFzZWQuZGVsZXRlKGZvcm0pXG4gICAgICByZXR1cm5cbiAgICB9XG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuICAgIGV2ZW50LnN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbigpXG4gICAgZW5zdXJlQ2xlYXJhbmNlKCkudGhlbigoKSA9PiB7XG4gICAgICByZWxlYXNlZC5hZGQoZm9ybSlcbiAgICAgIGZvcm0ucmVxdWVzdFN1Ym1pdCgpXG4gICAgfSlcbiAgfSwgdHJ1ZSlcbn1cbiIsImV4cG9ydCBkZWZhdWx0IChzZWxlY3RvciwgcGFyZW50ID0gZG9jdW1lbnQpID0+IEFycmF5LnByb3RvdHlwZS5zbGljZS5jYWxsKHBhcmVudC5xdWVyeVNlbGVjdG9yQWxsKHNlbGVjdG9yKSwgMClcbiIsIi8vIGlPUyBrZWVwcyBwb3NpdGlvbjpmaXhlZCBhbmNob3JlZCB0byB0aGUgbGF5b3V0IHZpZXdwb3J0LCBzbyBhbiBvcGVuXG4vLyBrZXlib2FyZCB3b3VsZCBvdGhlcndpc2Ugc2l0IG9uIHRvcCBvZiBhIGJvdHRvbSBzaGVldC4gV2hpbGUgdGhlIHNoZWV0IGlzXG4vLyBvcGVuIHRoaXMgaGFuZHMgaXQgdGhlIGtleWJvYXJkJ3MgaGVpZ2h0IGFuZCB0aGUgcm9vbSBsZWZ0IGFib3ZlIGl0LCBhc1xuLy8gLS08bmFtZT4ta2V5Ym9hcmQtaW5zZXQgYW5kIC0tPG5hbWU+LWF2YWlsYWJsZS1oZWlnaHQgb24gYGVsZW1lbnRgLCBwbHVzXG4vLyAtLTxuYW1lPi12aWV3cG9ydC10b3A6IGhvdyBmYXIgdGhlIHZpc2libGUgYXJlYSBoYXMgYmVlbiBwYW5uZWQgZG93bi5cbi8vIFdoaWxlIGEga2V5Ym9hcmQgaXMgdXAgYGVsZW1lbnRgIGFsc28gZ2V0cyBbZGF0YS1rZXlib2FyZF0uXG4vLyBSZXR1cm5zIGEgZnVuY3Rpb24gdGhhdCBzdG9wcyB0aGUgdHJhY2tpbmcuXG5leHBvcnQgY29uc3QgdHJhY2tLZXlib2FyZEluc2V0ID0gKGVsZW1lbnQsIG5hbWUpID0+IHtcbiAgY29uc3Qgdmlld3BvcnQgPSB3aW5kb3cudmlzdWFsVmlld3BvcnRcbiAgaWYgKCF2aWV3cG9ydCkgcmV0dXJuICgpID0+IHt9XG5cbiAgY29uc3Qgc3luYyA9ICgpID0+IHtcbiAgICBjb25zdCBpbnNldCA9IE1hdGgubWF4KDAsIHdpbmRvdy5pbm5lckhlaWdodCAtIHZpZXdwb3J0LmhlaWdodCAtIHZpZXdwb3J0Lm9mZnNldFRvcClcblxuICAgIGVsZW1lbnQuc3R5bGUuc2V0UHJvcGVydHkoYC0tJHtuYW1lfS1rZXlib2FyZC1pbnNldGAsIGAke2luc2V0fXB4YClcbiAgICBlbGVtZW50LnN0eWxlLnNldFByb3BlcnR5KGAtLSR7bmFtZX0tYXZhaWxhYmxlLWhlaWdodGAsIGAke3ZpZXdwb3J0LmhlaWdodCAtIDMyfXB4YClcbiAgICBlbGVtZW50LnN0eWxlLnNldFByb3BlcnR5KGAtLSR7bmFtZX0tdmlld3BvcnQtdG9wYCwgYCR7dmlld3BvcnQub2Zmc2V0VG9wfXB4YClcbiAgICBlbGVtZW50LnRvZ2dsZUF0dHJpYnV0ZSgnZGF0YS1rZXlib2FyZCcsIGluc2V0ID4gODApXG4gIH1cblxuICBzeW5jKClcbiAgdmlld3BvcnQuYWRkRXZlbnRMaXN0ZW5lcigncmVzaXplJywgc3luYylcbiAgdmlld3BvcnQuYWRkRXZlbnRMaXN0ZW5lcignc2Nyb2xsJywgc3luYylcblxuICByZXR1cm4gKCkgPT4ge1xuICAgIGVsZW1lbnQucmVtb3ZlQXR0cmlidXRlKCdkYXRhLWtleWJvYXJkJylcbiAgICB2aWV3cG9ydC5yZW1vdmVFdmVudExpc3RlbmVyKCdyZXNpemUnLCBzeW5jKVxuICAgIHZpZXdwb3J0LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3Njcm9sbCcsIHN5bmMpXG4gIH1cbn1cbiIsImNvbnN0IEZFRURCQUNLX0RVUkFUSU9OID0gMjAwMFxuXG5jb25zdCBmZWVkYmFja1RpbWVycyA9IG5ldyBXZWFrTWFwKClcbmNvbnN0IGlkbGVDYXB0aW9ucyA9IG5ldyBXZWFrTWFwKClcblxuLy8gVG91Y2ggZGV2aWNlcyBnZXQgdGhlIE9TIHNoYXJlIHNoZWV0OyBhIGRlc2t0b3Agc2hhcmUgc2hlZXQgaXMgcmFyZWx5IHVzZWZ1bC5cbmNvbnN0IHByZWZlcnNOYXRpdmVTaGFyZSA9ICgpID0+IHR5cGVvZiBuYXZpZ2F0b3Iuc2hhcmUgPT09ICdmdW5jdGlvbicgJiZcbiAgd2luZG93Lm1hdGNoTWVkaWEoJyhwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlc1xuXG5jb25zdCBjb3B5V2l0aFRleHRhcmVhID0gdGV4dCA9PiB7XG4gIGNvbnN0IHRleHRhcmVhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgndGV4dGFyZWEnKVxuICB0ZXh0YXJlYS52YWx1ZSA9IHRleHRcbiAgdGV4dGFyZWEuc2V0QXR0cmlidXRlKCdyZWFkb25seScsICcnKVxuICB0ZXh0YXJlYS5zdHlsZS5wb3NpdGlvbiA9ICdmaXhlZCdcbiAgdGV4dGFyZWEuc3R5bGUudG9wID0gJzAnXG4gIHRleHRhcmVhLnN0eWxlLmxlZnQgPSAnLTk5OTlweCdcbiAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZCh0ZXh0YXJlYSlcbiAgdGV4dGFyZWEuc2VsZWN0KClcblxuICBsZXQgY29waWVkID0gZmFsc2VcblxuICB0cnkge1xuICAgIGNvcGllZCA9IGRvY3VtZW50LmV4ZWNDb21tYW5kKCdjb3B5JylcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb3BpZWQgPSBmYWxzZVxuICB9XG5cbiAgZG9jdW1lbnQuYm9keS5yZW1vdmVDaGlsZCh0ZXh0YXJlYSlcbiAgcmV0dXJuIGNvcGllZFxufVxuXG4vLyBTYWZhcmkgb25seSBncmFudHMgY2xpcGJvYXJkIGFjY2VzcyB3aXRoaW4gdGhlIGdlc3R1cmUgdGFzaywgc28gdGhpcyBtdXN0IHN0YXlcbi8vIHN5bmNocm9ub3VzIHVwIHRvIHRoZSB3cml0ZVRleHQoKSBjYWxsIOKAlCBuZXZlciBhd2FpdCBhbnl0aGluZyBiZWZvcmUgaXQuXG5jb25zdCBjb3B5VG9DbGlwYm9hcmQgPSB0ZXh0ID0+IHtcbiAgaWYgKG5hdmlnYXRvci5jbGlwYm9hcmQgJiYgd2luZG93LmlzU2VjdXJlQ29udGV4dCkge1xuICAgIHJldHVybiBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dCh0ZXh0KS5jYXRjaCgoKSA9PiB7XG4gICAgICBpZiAoIWNvcHlXaXRoVGV4dGFyZWEodGV4dCkpIHRocm93IG5ldyBFcnJvcignQ29weSB0byBjbGlwYm9hcmQgZmFpbGVkJylcbiAgICB9KVxuICB9XG5cbiAgcmV0dXJuIGNvcHlXaXRoVGV4dGFyZWEodGV4dClcbiAgICA/IFByb21pc2UucmVzb2x2ZSgpXG4gICAgOiBQcm9taXNlLnJlamVjdChuZXcgRXJyb3IoJ0NvcHkgdG8gY2xpcGJvYXJkIGZhaWxlZCcpKVxufVxuXG5jb25zdCBzaG93Q29waWVkID0gYnV0dG9uID0+IHtcbiAgY29uc3QgdGV4dCA9IGJ1dHRvbi5xdWVyeVNlbGVjdG9yKCcuc2hhcmUtbGluay10ZXh0JylcblxuICBpZiAoIXRleHQpIHJldHVyblxuXG4gIHdpbmRvdy5jbGVhclRpbWVvdXQoZmVlZGJhY2tUaW1lcnMuZ2V0KGJ1dHRvbikpXG5cbiAgaWYgKCFpZGxlQ2FwdGlvbnMuaGFzKGJ1dHRvbikpIGlkbGVDYXB0aW9ucy5zZXQoYnV0dG9uLCB0ZXh0LnRleHRDb250ZW50KVxuXG4gIGJ1dHRvbi5jbGFzc0xpc3QuYWRkKCdpcy1jb3BpZWQnKVxuICAvLyBUaGUgY2FwdGlvbiBpdHNlbGYgaXMgdGhlIGxpdmUgcmVnaW9uLCBzbyBzd2FwcGluZyBpdCBib3RoIHNob3dzIGFuZFxuICAvLyBhbm5vdW5jZXMgdGhlIGNvbmZpcm1hdGlvbiDigJQgbm8gc2VwYXJhdGUgdG9hc3QgdG8ga2VlcCBpbiBzeW5jLlxuICB0ZXh0LnRleHRDb250ZW50ID0gYnV0dG9uLmRhdGFzZXQubWVzc2FnZUNvcGllZCB8fCBpZGxlQ2FwdGlvbnMuZ2V0KGJ1dHRvbilcblxuICBmZWVkYmFja1RpbWVycy5zZXQoYnV0dG9uLCB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgYnV0dG9uLmNsYXNzTGlzdC5yZW1vdmUoJ2lzLWNvcGllZCcpXG4gICAgdGV4dC50ZXh0Q29udGVudCA9IGlkbGVDYXB0aW9ucy5nZXQoYnV0dG9uKVxuICB9LCBGRUVEQkFDS19EVVJBVElPTikpXG59XG5cbmNvbnN0IGNvcHlBbmRDb25maXJtID0gKGJ1dHRvbiwgdXJsKSA9PiB7XG4gIGNvcHlUb0NsaXBib2FyZCh1cmwpXG4gICAgLnRoZW4oKCkgPT4gc2hvd0NvcGllZChidXR0b24pKVxuICAgIC5jYXRjaCgoKSA9PiB7fSlcbn1cblxuZXhwb3J0IGNvbnN0IGluaXRTaGFyZUxpbmsgPSAoKSA9PiB7XG4gIC8vIERlbGVnYXRlZCBzbyBub3RlcyBhcHBlbmRlZCBieSBpbmZpbml0ZSBzY3JvbGwgYXJlIGNvdmVyZWQgdG9vLlxuICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGV2ZW50ID0+IHtcbiAgICBjb25zdCB0YXJnZXQgPSBldmVudC50YXJnZXRcblxuICAgIGlmICghdGFyZ2V0IHx8IHR5cGVvZiB0YXJnZXQuY2xvc2VzdCAhPT0gJ2Z1bmN0aW9uJykgcmV0dXJuXG5cbiAgICBjb25zdCBidXR0b24gPSB0YXJnZXQuY2xvc2VzdCgnW2RhdGEtc2hhcmUtbGlua10nKVxuXG4gICAgaWYgKCFidXR0b24pIHJldHVyblxuXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKVxuXG4gICAgY29uc3QgdXJsID0gYnV0dG9uLmRhdGFzZXQuc2hhcmVVcmwgfHwgd2luZG93LmxvY2F0aW9uLmhyZWZcbiAgICBjb25zdCB0aXRsZSA9IGJ1dHRvbi5kYXRhc2V0LnNoYXJlVGl0bGUgfHwgZG9jdW1lbnQudGl0bGVcblxuICAgIGlmIChwcmVmZXJzTmF0aXZlU2hhcmUoKSkge1xuICAgICAgbmF2aWdhdG9yLnNoYXJlKHsgdGl0bGUsIHVybCB9KS5jYXRjaChlcnJvciA9PiB7XG4gICAgICAgIC8vIERpc21pc3NpbmcgdGhlIHNoYXJlIHNoZWV0IGlzIGEgbm9ybWFsIG91dGNvbWUsIG5vdCBhIGZhaWx1cmUuXG4gICAgICAgIGlmIChlcnJvciAmJiBlcnJvci5uYW1lID09PSAnQWJvcnRFcnJvcicpIHJldHVyblxuICAgICAgICBjb3B5QW5kQ29uZmlybShidXR0b24sIHVybClcbiAgICAgIH0pXG4gICAgICByZXR1cm5cbiAgICB9XG5cbiAgICBjb3B5QW5kQ29uZmlybShidXR0b24sIHVybClcbiAgfSlcbn1cbiIsImZ1bmN0aW9uIF9pbnRlcm9wUmVxdWlyZURlZmF1bHQoZSkge1xuICByZXR1cm4gZSAmJiBlLl9fZXNNb2R1bGUgPyBlIDoge1xuICAgIFwiZGVmYXVsdFwiOiBlXG4gIH07XG59XG5tb2R1bGUuZXhwb3J0cyA9IF9pbnRlcm9wUmVxdWlyZURlZmF1bHQsIG1vZHVsZS5leHBvcnRzLl9fZXNNb2R1bGUgPSB0cnVlLCBtb2R1bGUuZXhwb3J0c1tcImRlZmF1bHRcIl0gPSBtb2R1bGUuZXhwb3J0czsiXX0=

//# sourceMappingURL=map/main.js.map
