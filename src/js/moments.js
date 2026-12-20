// Моменты: slides from each tile's <template>, the story viewer, the row arrows.
// Markup: partials/site/moments.hbs, moments-tile.hbs, moments-viewer.hbs, moments.hbs.
export function initMoments () {
  const row = document.querySelector('[data-moments]'); const mv = document.querySelector('[data-mv]')
  if (!row || !mv) return
  const card = mv.firstElementChild; const KEY = 'moments-seen'; const DUR = 5000; const MAXV = 30000
  let seen = {}; try { seen = JSON.parse(window.localStorage.getItem(KEY)) || {} } catch (e) {}
  const avatar = (document.querySelector('.bar img') || {}).src || ''
  let muted = true
  const svg = function (d, w) { return '<svg width="' + (w || 22) + '" height="' + (w || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>' }
  const X = svg('M18 6L6 18M6 6l12 12')
  const MUTE = svg('M11 5 6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6')
  const SOUND = svg('M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14')
  const SHARE = svg('M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13')
  const CHECK = svg('M20 6 9 17l-5-5')
  const A = function (r) { return svg(r ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6', 20) }

  // Slides of every tile, read from the post content in its <template>
  const groups = [].map.call(row.querySelectorAll('button.mo'), function (b) {
    const doc = b.querySelector('template').content; const slides = []; const capped = []
    doc.querySelectorAll('img, video').forEach(function (m) {
      const video = m.tagName === 'VIDEO'
      let src = m.getAttribute('src') || (m.querySelector('source') || {}).src
      // Photos in the viewer come in Ghost's 1000px copy (theme image size l), not the original
      if (!video && src && src.indexOf('/content/images/') > -1 && src.indexOf('/content/images/size/') < 0) src = src.replace('/content/images/', '/content/images/size/w1000/')
      if (!src) return
      const fig = m.closest('figure'); const cap = fig && fig.querySelector('figcaption')
      // a gallery has one caption for all its images: show it on the first only
      // A caption is text, plus a link to the post the slide came from (the bot adds it)
      let text = ''; let link = ''
      if (cap && capped.indexOf(fig) < 0) {
        const a = cap.querySelector('a')
        if (a) { link = a.getAttribute('href'); a.remove() }
        text = cap.textContent.trim()
      }
      if (text || link) capped.push(fig)
      // Ghost puts the real thumbnail on the figure; the video's own poster is a 1px gif
      const poster = video ? (fig && fig.getAttribute('data-kg-thumbnail')) || (/^data:/.test(m.getAttribute('poster') || 'data:') ? '' : m.getAttribute('poster')) : ''
      slides.push({ video, src, poster, cap: text, link })
    })
    const tile = b.querySelector('.mo-tile'); const first = slides[0]
    if (!tile.querySelector('img') && first && (first.poster || !first.video)) tile.innerHTML = '<img src="' + (first.poster || first.src) + '" alt="" loading="lazy">'
    if (seen[b.dataset.id] !== b.dataset.upd) b.classList.add('is-new')
    if (slides.some(function (s) { return s.video })) b.classList.add('has-video')
    // On the /moments/ grid each tile shows its date
    if (b.closest('.mo-page')) { const dt = document.createElement('span'); dt.className = 'mo-date'; dt.textContent = new Date(b.dataset.date).toLocaleDateString('ru', { day: 'numeric', month: 'short' }).replace('.', ''); b.appendChild(dt) }
    return { el: b, slug: b.dataset.slug, slides, month: new Date(b.dataset.date).toLocaleDateString('ru', { month: 'long' }) }
  }).filter(function (g) { return g.slides.length })

  let gi = 0; let si = 0; let timer; let last; let token = 0; const cache = {}; let run = null; let paused = false
  function preload (s) {
    if (!s || cache[s.src]) return
    if (s.video) { const v = document.createElement('video'); v.preload = 'auto'; v.muted = true; v.src = s.src; cache[s.src] = v } else { const i = new window.Image(); i.src = s.src; cache[s.src] = i }
  }
  function nextSlide () { const g = groups[gi]; return si < g.slides.length - 1 ? g.slides[si + 1] : groups[gi + 1] && groups[gi + 1].slides[0] }
  function markSeen (g) { seen[g.el.dataset.id] = g.el.dataset.upd; g.el.classList.remove('is-new'); try { window.localStorage.setItem(KEY, JSON.stringify(seen)) } catch (e) {} }

  function render () {
    const g = groups[gi]; const s = g.slides[si]; const my = ++token
    clearTimeout(timer); run = null; paused = false
    card.classList.remove('ready')
    card.style.background = s.video && s.poster ? '#1c1f23 url("' + s.poster + '")' : (s.video ? '' : '#1c1f23 url("' + s.src + '")')
    card.innerHTML = (s.video
      ? '<video class="mv-media" src="' + s.src + '"' + (s.poster ? ' poster="' + s.poster + '"' : '') + ' playsinline preload="auto"></video>'
      : '<img class="mv-media" src="' + s.src + '" alt="">') +
      '<span class="dots-loader" aria-hidden="true"><span></span><span></span><span></span></span>' +
      '<div class="mv-bars">' + g.slides.map(function (_, i) { return '<i class="' + (i < si ? 'done' : '') + '"><b></b></i>' }).join('') + '</div>' +
      '<div class="mv-head"><img src="' + avatar + '" alt=""><b>idel</b><em>' + g.month + '</em>' +
      '<button class="btn btn-sm mv-sub" type="button" data-subscribe-open aria-haspopup="dialog">Подписаться</button>' +
      '<button class="mv-ibtn mv-snd" type="button" aria-label="Звук"' + (s.video ? '' : ' style="visibility:hidden"') + '>' + (muted ? MUTE : SOUND) + '</button>' +
      '<button class="mv-ibtn mv-share" type="button" aria-label="Поделиться">' + SHARE + '</button>' +
      '<button class="mv-ibtn mv-x" type="button" aria-label="Закрыть">' + X + '</button></div>' +
      '<div class="mv-tap l"></div><div class="mv-tap r"></div>' +
      (s.cap || s.link ? '<div class="mv-cap">' + (s.cap ? '<span></span>' : '') + (s.link ? '<a class="mv-post" href="' + s.link + '">Пост целиком' + A(1) + '</a>' : '') + '</div>' : '') +
      '<button class="mv-nav mv-prev" type="button" aria-label="Назад">' + A(0) + '</button><button class="mv-nav mv-next" type="button" aria-label="Дальше">' + A(1) + '</button>'
    if (s.cap) card.querySelector('.mv-cap span').textContent = s.cap
    const media = card.querySelector('.mv-media'); const bar = card.querySelector('.mv-bars i:nth-child(' + (si + 1) + ') b')
    card.querySelector('.mv-x').onclick = close
    card.querySelector('.mv-sub').onclick = function () { close() } // the theme opens the subscribe window from data-subscribe-open
    card.querySelector('.mv-share').onclick = function () { share(g, this) }
    card.querySelector('.l').onclick = back
    card.querySelector('.r').onclick = fwd
    card.querySelector('.mv-prev').onclick = back
    card.querySelector('.mv-next').onclick = fwd
    card.querySelector('.mv-snd').onclick = function () { muted = !muted; media.muted = muted; this.innerHTML = muted ? MUTE : SOUND }
    function start (dur) {
      if (my !== token) return
      card.classList.add('ready'); media.classList.add('ready')
      bar.style.transition = 'width ' + dur + 'ms linear'
      window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { bar.style.width = '100%' }) })
      timer = setTimeout(fwd, dur); run = { bar, dur, at: Date.now(), media: s.video ? media : null }
      preload(nextSlide())
    }
    if (s.video) {
      media.muted = muted
      media.addEventListener('canplay', function () { media.play().catch(function () { media.muted = muted = true; media.play() }); start(Math.min((media.duration || 5) * 1000, MAXV)) }, { once: true })
      media.addEventListener('error', function () { start(1500) }, { once: true })
    } else if (media.complete && media.naturalWidth) start(DUR)
    else { media.onload = function () { start(DUR) }; media.onerror = function () { start(1500) } }
  }
  function open (g, s, kb) {
    gi = g; si = s || 0; markSeen(groups[gi])
    if (mv.hidden) { last = kb ? document.activeElement : null; if (!kb && document.activeElement) document.activeElement.blur(); mv.hidden = false; document.documentElement.style.overflow = 'hidden'; mv.classList.add('is-opening') }
    render()
  }
  function close () { token++; clearTimeout(timer); mv.hidden = true; card.innerHTML = ''; if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search); if (/^\/moments\/[^/]+\/$/.test(window.location.pathname)) window.history.replaceState(null, '', '/moments/'); document.documentElement.style.overflow = ''; if (last) last.focus() }
  function fwd () { if (si < groups[gi].slides.length - 1) { si++; render() } else if (gi < groups.length - 1) open(gi + 1); else close() }
  function back () { if (si > 0) { si--; render() } else if (gi > 0) open(gi - 1) }
  // On a computer a tile whose moment opens with a video plays it silently under the mouse
  const hoverOk = window.matchMedia('(hover: hover) and (pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  groups.forEach(function (g, i) {
    g.el.onclick = function (e) { open(i, 0, e.detail === 0) }
    const first = g.slides[0]; const tile = g.el.querySelector('.mo-tile'); let pv
    g.el.addEventListener('pointerenter', function (e) {
      preload(first)
      if (!hoverOk || e.pointerType !== 'mouse' || !first.video) return
      pv = document.createElement('video'); pv.muted = true; pv.loop = true; pv.playsInline = true; pv.src = first.src
      pv.addEventListener('playing', function () { pv && pv.classList.add('on') }, { once: true })
      tile.appendChild(pv); pv.play().catch(function () {})
    })
    g.el.addEventListener('pointerleave', function () { if (pv) { pv.pause(); pv.remove(); pv = null } })
  })
  mv.addEventListener('click', function (e) { if (e.target === mv) close() })
  card.addEventListener('animationend', function (e) { if (e.target === card) mv.classList.remove('is-opening') })
  document.addEventListener('keydown', function (e) { if (mv.hidden) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') fwd(); if (e.key === 'ArrowLeft') back() })

  // A moment has its own link: /moments/#slug opens it (home shows only 8, the grid has all)
  function link (g) { return window.location.origin + '/moments/' + g.slug + '/' }
  function share (g, btn) {
    const url = link(g)
    pause()
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) return navigator.share({ url }).catch(function () {}).then(resume)
    const done = function () { btn.innerHTML = CHECK; btn.classList.add('is-done'); setTimeout(function () { if (btn.isConnected) { btn.innerHTML = SHARE; btn.classList.remove('is-done') } }, 1500); resume() }
    ;(navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(url) : Promise.reject(new Error())).then(done, function () {
      const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.left = '-9999px'; document.body.appendChild(t); t.select()
      try { document.execCommand('copy') } catch (e) {} t.remove(); done()
    })
  }
  function fromHash () {
    const slug = decodeURIComponent(window.location.hash.slice(1))
    for (let i = 0; i < groups.length; i++) if (groups[i].slug === slug) return open(i)
  }
  // /moments/{slug}/ opens its moment; old /moments/#slug links still work
  const openSlug = (document.querySelector('[data-open-moment]') || {}).dataset
  if (openSlug && openSlug.openMoment) groups.forEach(function (g, i) { if (g.slug === openSlug.openMoment) open(i) })
  else if (window.location.hash) fromHash()
  window.addEventListener('hashchange', fromHash)

  // Mouse wheel and the up and down keys move between moments, as in a video feed
  let wheelAt = 0
  mv.addEventListener('wheel', function (e) {
    e.preventDefault()
    if (Math.abs(e.deltaY) < 20 || Date.now() - wheelAt < 600) return
    wheelAt = Date.now()
    if (e.deltaY > 0) gi < groups.length - 1 ? open(gi + 1) : close(); else if (gi > 0) open(gi - 1)
  }, { passive: false })
  document.addEventListener('keydown', function (e) {
    if (mv.hidden) return
    if (e.key === 'ArrowDown') { e.preventDefault(); gi < groups.length - 1 ? open(gi + 1) : close() }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (gi > 0) open(gi - 1) }
  })

  // Hold to pause; on a phone swipe sideways for the next or previous moment, down to close
  function pause () {
    if (!run || paused) return
    paused = true; clearTimeout(timer)
    run.left = run.dur - (Date.now() - run.at)
    run.bar.style.transition = 'none'; run.bar.style.width = window.getComputedStyle(run.bar).width
    if (run.media) run.media.pause()
  }
  function resume () {
    if (!run || !paused) return
    paused = false; run.at = Date.now() - (run.dur - run.left)
    run.bar.style.transition = 'width ' + run.left + 'ms linear'
    window.requestAnimationFrame(function () { run && (run.bar.style.width = '100%') })
    timer = setTimeout(fwd, run.left)
    if (run.media) run.media.play().catch(function () {})
  }
  let t0 = null; let moved = false; let holdT
  card.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return
    t0 = { x: e.clientX, y: e.clientY, at: Date.now() }; moved = false
    holdT = setTimeout(pause, 180)
  })
  card.addEventListener('pointermove', function (e) {
    if (!t0) return
    const dx = e.clientX - t0.x; const dy = e.clientY - t0.y
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { moved = true; clearTimeout(holdT) }
    if (e.pointerType !== 'mouse' && moved) card.style.transform = Math.abs(dy) > Math.abs(dx) && dy > 0 ? 'translateY(' + dy + 'px)' : 'translateX(' + dx * 0.4 + 'px)'
  })
  function endGesture (e) {
    if (!t0) return
    clearTimeout(holdT)
    const dx = e.clientX - t0.x; const dy = e.clientY - t0.y; const long = Date.now() - t0.at > 250
    t0 = null; card.style.transform = ''
    if (moved && e.pointerType !== 'mouse') {
      if (dy > 90 && dy > Math.abs(dx)) return close()
      if (dx < -50 && Math.abs(dx) > Math.abs(dy)) return gi < groups.length - 1 ? open(gi + 1) : close()
      if (dx > 50 && Math.abs(dx) > Math.abs(dy)) return gi > 0 ? open(gi - 1) : resume()
      return resume()
    }
    if (paused) { resume(); if (long) suppress = true }
  }
  let suppress = false
  card.addEventListener('pointerup', endGesture)
  card.addEventListener('pointercancel', endGesture)
  // a hold or a swipe is not a tap
  card.addEventListener('click', function (e) { if (suppress || moved) { suppress = false; moved = false; e.stopPropagation() } }, true)

  // Row on a computer: fade the edge that has more tiles behind it, arrows scroll by a screen
  const wrap = row.closest('.mo-wrap')
  if (wrap) {
    const edges = function () {
      wrap.classList.toggle('fade-l', row.scrollLeft > 4)
      wrap.classList.toggle('fade-r', row.scrollLeft + row.clientWidth < row.scrollWidth - 4)
    }
    row.addEventListener('scroll', edges, { passive: true }); window.addEventListener('resize', edges); edges()
    wrap.querySelector('.mo-arrow-l').onclick = function () { row.scrollBy({ left: -row.clientWidth * 0.8 }) }
    wrap.querySelector('.mo-arrow-r').onclick = function () { row.scrollBy({ left: row.clientWidth * 0.8 }) }
  }
}
