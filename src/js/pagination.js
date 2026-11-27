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
  // same spot. On leaving, keep those rows and the scroll position; on the way
  // back the inline script in partials/site/post-list.hbs puts them back and
  // scrolls before the first paint. Here only the pager learns about them.
  const stateKey = 'list:' + window.location.pathname
  const serverRows = Number($feedElement.dataset.serverRows) || $feedElement.querySelectorAll('.js-story').length
  let appendedPages = Number($feedElement.dataset.restoredPages) || 0
  if (appendedPages) {
    infScroll.pageIndex += appendedPages
    if ($feedElement.dataset.restoredLast) {
      infScroll.canLoad = false
      hideButton()
    }
  }
  infScroll.on('append', function () { appendedPages++ })

  window.addEventListener('pagehide', function () {
    try {
      const rows = Array.from($feedElement.querySelectorAll('.js-story')).slice(serverRows)
      window.sessionStorage.setItem(stateKey, JSON.stringify({
        pages: appendedPages,
        last: !infScroll.canLoad,
        y: window.scrollY,
        at: Date.now(),
        html: rows.map(row => row.outerHTML).join('')
      }))
    } catch (e) {}
  })

  $viewMoreButton.addEventListener('click', function () {
    infScroll.options.loadOnScroll = true
  })

  $retryButton.addEventListener('click', function (event) {
    event.preventDefault()
    infScroll.canLoad = true
    infScroll.loadNextPage()
  })
})(document)
