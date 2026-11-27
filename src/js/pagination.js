import InfiniteScroll from 'infinite-scroll'

(function (document) {
  // Next link Element
  const nextElement = document.querySelector('link[rel=next]')
  if (!nextElement) return

  // Post Feed element
  const $feedElement = document.querySelector('.js-feed-entry')
  if (!$feedElement) return

  const $viewMoreButton = document.querySelector('.load-more-btn')
  const $loadingStatus = document.querySelector('.feed-loading-status')
  const $errorStatus = document.querySelector('.feed-load-error')
  const $retryButton = $errorStatus.querySelector('.feed-load-retry')

  const setButtonState = state => {
    const isLoading = state === 'loading'
    $viewMoreButton.classList.toggle('is-loading', isLoading)
    $viewMoreButton.setAttribute('aria-busy', String(isLoading))
  }

  const showButton = () => {
    setButtonState('default')
    $viewMoreButton.classList.add('flex')
    $viewMoreButton.classList.remove('hidden')
  }

  const hideButton = () => {
    $viewMoreButton.classList.add('hidden')
    $viewMoreButton.classList.remove('flex')
  }

  const finishLoading = () => {
    setButtonState('default')
    $loadingStatus.hidden = true
  }

  const infScroll = new InfiniteScroll($feedElement, {
    append: '.js-story',
    button: $viewMoreButton,
    history: false,
    debug: false,
    hideNav: '.pagination',
    path: '.pagination .older-posts'
  })

  infScroll.on('request', function () {
    $errorStatus.hidden = true

    if ($viewMoreButton.classList.contains('hidden')) {
      $loadingStatus.hidden = false
    } else {
      setButtonState('loading')
    }
  })

  infScroll.on('append', function () {
    finishLoading()

    if (!infScroll.canLoad) {
      hideButton()
    } else {
      // Every page loads on scroll: the blog has only a few pages, so the
      // footer is reached soon anyway. The button stays as a fallback.
      hideButton()
    }
  })

  infScroll.on('last', function () {
    finishLoading()
    hideButton()
  })

  infScroll.on('error', function () {
    finishLoading()
    hideButton()
    $errorStatus.hidden = false
  })

  // Coming back to the list (the back arrow or the browser's back): the rows
  // that scrolling had appended are gone, so the browser cannot return to the
  // same spot. Remember how many pages were appended and where the list was,
  // and on the way back load those pages again, then scroll there.
  const stateKey = 'list:' + window.location.pathname
  let appendedPages = 0
  infScroll.on('append', function () { appendedPages++ })

  window.addEventListener('pagehide', function () {
    try {
      window.sessionStorage.setItem(stateKey, JSON.stringify({ pages: appendedPages, y: window.scrollY }))
    } catch (e) {}
  })

  const restoreList = async () => {
    const navigation = window.performance.getEntriesByType
      ? window.performance.getEntriesByType('navigation')[0]
      : null
    if (!navigation || navigation.type !== 'back_forward') return

    let saved
    try { saved = JSON.parse(window.sessionStorage.getItem(stateKey)) } catch (e) {}
    if (!saved || !saved.pages) return

    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    // one page at a time, also when a scroll has already started loading it
    const loadOne = () => new Promise(resolve => {
      if (!infScroll.canLoad) return resolve(false)
      infScroll.once('append', () => resolve(true))
      infScroll.once('last', () => resolve(false))
      infScroll.once('error', () => resolve(false))
      if (!infScroll.isLoading) infScroll.loadNextPage()
    })
    while (appendedPages < saved.pages && await loadOne()) {}
    window.scrollTo(0, saved.y)
  }

  restoreList()

  $viewMoreButton.addEventListener('click', function () {
    infScroll.options.loadOnScroll = true
  })

  $retryButton.addEventListener('click', function (event) {
    event.preventDefault()
    infScroll.canLoad = true
    infScroll.loadNextPage()
  })
})(document)
