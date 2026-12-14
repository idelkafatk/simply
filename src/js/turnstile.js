/* Turnstile
/* ----------------------------------------------------------
   Bots post other people's addresses to the signup form (2026-12-14: ~80 a
   day, from rotating cloud IPs). Cloudflare answers a POST to
   /members/api/send-magic-link/ with a JS challenge, which a fetch from the
   page can't solve. An invisible Turnstile widget with pre-clearance sets the
   cf_clearance cookie beforehand, so a real reader's request goes through.
   It runs only when someone is about to sign up or sign in: focus on a
   member form, a Portal link, or #/portal in the address. */

const SITE_KEY = '0x4AAAAAAGvkRGK6CGg3gC1T'
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const STORE = 'cf-clearance-at'
const FRESH_MS = 20 * 60 * 60 * 1000 // the zone keeps clearance for 24 h

let pending

const isFresh = () => {
  try {
    return Date.now() - Number(window.localStorage.getItem(STORE) || 0) < FRESH_MS
  } catch (e) {
    return false
  }
}

const loadScript = () => new Promise((resolve, reject) => {
  if (window.turnstile) return resolve(window.turnstile)
  const script = document.createElement('script')
  script.src = SCRIPT
  script.async = true
  script.onload = () => resolve(window.turnstile)
  script.onerror = reject
  document.head.appendChild(script)
})

// Resolves when the clearance cookie is set (or right away if it's fresh).
// Never rejects: if Turnstile can't load, the form still tries to send.
export const ensureClearance = () => {
  if (isFresh()) return Promise.resolve()
  if (pending) return pending

  pending = loadScript().then(turnstile => new Promise(resolve => {
    const box = document.createElement('div')
    box.hidden = true
    document.body.appendChild(box)
    const done = ok => {
      if (ok) {
        try { window.localStorage.setItem(STORE, String(Date.now())) } catch (e) {}
      }
      box.remove()
      pending = null
      resolve()
    }
    turnstile.render(box, {
      sitekey: SITE_KEY,
      callback: () => done(true),
      'error-callback': () => done(false),
      'timeout-callback': () => done(false)
    })
  })).catch(() => { pending = null })

  return pending
}

export const initTurnstile = () => {
  const warm = () => { ensureClearance() }
  const memberField = el => el.closest && el.closest('form[data-members-form]')

  document.addEventListener('focusin', event => { if (memberField(event.target)) warm() })
  document.addEventListener('pointerdown', event => {
    if (memberField(event.target) || (event.target.closest && event.target.closest('[data-portal], [data-subscribe-open], a[href*="#/portal"]'))) warm()
  })
  window.addEventListener('hashchange', () => { if (window.location.hash.startsWith('#/portal')) warm() })
  if (window.location.hash.startsWith('#/portal')) warm()

  // A form sent before the cookie is ready waits for it, then goes again.
  // Registered after the subscribe check, so a wrong address stops first.
  const released = new WeakSet()
  document.addEventListener('submit', event => {
    const form = memberField(event.target)
    if (!form || event.defaultPrevented || isFresh()) return
    if (released.has(form)) {
      released.delete(form)
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
    ensureClearance().then(() => {
      released.add(form)
      form.requestSubmit()
    })
  }, true)
}
