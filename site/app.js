/* Mist · 雾微博 — official site interactions. No dependencies. */
;(function () {
  'use strict'

  var root = document.documentElement
  var header = document.getElementById('site-header')
  var themeToggle = document.getElementById('theme-toggle')
  var menuToggle = document.getElementById('menu-toggle')
  var mainNav = document.getElementById('main-nav')
  var progressBar = document.querySelector('.scroll-progress span')
  var reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  var metaTheme = document.querySelector('meta[name="theme-color"]')

  function safeStore(key, value) {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* Preferences are a convenience; never block interactions when storage is disabled. */
    }
  }

  /* ------------------------------------------------------------------ theme */
  function syncThemeButton() {
    if (!themeToggle) return
    var isDark = root.dataset.theme === 'dark'
    var label = isDark ? '切换到浅色模式' : '切换到深色模式'
    themeToggle.setAttribute('aria-label', label)
    themeToggle.setAttribute('title', label)
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#09090c' : '#f5f5f7')
  }

  syncThemeButton()
  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark'
      root.dataset.theme = next
      safeStore('mist-site-theme', next)
      syncThemeButton()
    })
  }

  /* ------------------------------------------------------------ mobile menu */
  function setMenu(open) {
    if (!header || !menuToggle) return
    header.classList.toggle('nav-open', open)
    document.body.classList.toggle('nav-open', open)
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    menuToggle.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单')
  }

  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', function () {
      setMenu(!header.classList.contains('nav-open'))
    })
    mainNav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false)
    })
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && header.classList.contains('nav-open')) {
        setMenu(false)
        menuToggle.focus()
      }
    })
    document.addEventListener('click', function (event) {
      if (!header.classList.contains('nav-open')) return
      if (!header.contains(event.target)) setMenu(false)
    })
    window.addEventListener('resize', function () {
      if (window.innerWidth > 820) setMenu(false)
    })
  }

  /* --------------------------------------------- scroll progress + header */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-link'))
  var navSections = navLinks
    .map(function (link) {
      var id = link.getAttribute('href').slice(1)
      return { link: link, section: document.getElementById(id) }
    })
    .filter(function (item) {
      return item.section
    })

  var ticking = false

  function updateScrollState() {
    ticking = false
    var y = window.scrollY || window.pageYOffset || 0
    if (header) header.classList.toggle('scrolled', y > 14)
    if (progressBar) {
      var max = document.documentElement.scrollHeight - window.innerHeight
      var ratio = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0
      progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')'
    }
    var marker = y + window.innerHeight * 0.36
    var current = null
    navSections.forEach(function (item) {
      var top = item.section.getBoundingClientRect().top + y
      if (marker >= top) current = item
    })
    navLinks.forEach(function (link) {
      link.classList.toggle('is-active', !!current && link === current.link)
    })
  }

  function requestScrollUpdate() {
    if (ticking) return
    ticking = true
    window.requestAnimationFrame(updateScrollState)
  }

  updateScrollState()
  window.addEventListener('scroll', requestScrollUpdate, { passive: true })
  window.addEventListener('resize', requestScrollUpdate)

  /* ------------------------------------------------------- reveal on scroll */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'))
  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) {
      el.classList.add('is-visible')
    })
  } else {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-visible')
          revealObserver.unobserve(entry.target)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -7% 0px' },
    )
    reveals.forEach(function (el) {
      // Anything already in the first viewport is revealed immediately to keep first paint calm.
      var rect = el.getBoundingClientRect()
      if (rect.top < window.innerHeight * 0.9) {
        el.classList.add('is-visible')
      } else {
        revealObserver.observe(el)
      }
    })
  }

  /* ----------------------------------------------------- hero pointer tilt */
  var tiltTarget = document.querySelector('[data-tilt]')
  var finePointer =
    window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  if (tiltTarget && finePointer && !reduceMotion) {
    var tiltFrame = null
    var latestPoint = null
    var applyTilt = function () {
      tiltFrame = null
      if (!latestPoint) return
      var rect = tiltTarget.getBoundingClientRect()
      var nx = Math.max(-0.5, Math.min(0.5, (latestPoint.x - rect.left) / rect.width - 0.5))
      var ny = Math.max(-0.5, Math.min(0.5, (latestPoint.y - rect.top) / rect.height - 0.5))
      tiltTarget.style.setProperty('--tilt-y', (nx * 11).toFixed(2) + 'deg')
      tiltTarget.style.setProperty('--tilt-x', (-ny * 9).toFixed(2) + 'deg')
    }
    tiltTarget.addEventListener('pointermove', function (event) {
      if (event.pointerType && event.pointerType !== 'mouse') return
      tiltTarget.classList.add('is-tilting')
      latestPoint = { x: event.clientX, y: event.clientY }
      if (!tiltFrame) tiltFrame = window.requestAnimationFrame(applyTilt)
    })
    tiltTarget.addEventListener('pointerleave', function () {
      tiltTarget.classList.remove('is-tilting')
      latestPoint = null
      tiltTarget.style.removeProperty('--tilt-x')
      tiltTarget.style.removeProperty('--tilt-y')
    })
  }

  /* ------------------------------------------------------ ambience swatches */
  var ambienceLabels = {
    dawn: '晨雾 · 清透系统蓝',
    rose: '破晓 · 温柔玫瑰粉',
    aurora: '极光 · 清透薄荷绿',
    sunset: '余晖 · 日落暖橙',
    coast: '海岸 · 清澈海蓝',
    sakura: '夜樱 · 柔光紫罗兰',
    pure: '纯净 · 克制石墨灰',
  }
  var swatches = Array.prototype.slice.call(document.querySelectorAll('.swatch[data-ambience]'))
  var ambienceName = document.querySelector('[data-ambience-name]')

  function setAmbience(value, persist) {
    if (!ambienceLabels[value]) return
    root.dataset.ambience = value
    swatches.forEach(function (button) {
      var active = button.dataset.ambience === value
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', active ? 'true' : 'false')
    })
    if (ambienceName) ambienceName.textContent = ambienceLabels[value]
    if (persist) safeStore('mist-site-ambience', value)
  }

  setAmbience(root.dataset.ambience || 'dawn', false)
  swatches.forEach(function (button) {
    button.addEventListener('click', function () {
      setAmbience(button.dataset.ambience, true)
    })
  })

  /* ---------------------------------------------------- notification preview */
  var notifyButtons = Array.prototype.slice.call(document.querySelectorAll('[data-notify-tab]'))
  var notifyPanels = Array.prototype.slice.call(document.querySelectorAll('[data-notify-panel]'))
  function selectNotification(name) {
    notifyButtons.forEach(function (button) {
      var active = button.dataset.notifyTab === name
      button.setAttribute('aria-selected', active ? 'true' : 'false')
      button.tabIndex = active ? 0 : -1
    })
    notifyPanels.forEach(function (panel) {
      panel.hidden = panel.dataset.notifyPanel !== name
    })
  }
  notifyButtons.forEach(function (button, index) {
    button.addEventListener('click', function () {
      selectNotification(button.dataset.notifyTab)
    })
    button.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      event.preventDefault()
      var offset = event.key === 'ArrowRight' ? 1 : -1
      var next = notifyButtons[(index + offset + notifyButtons.length) % notifyButtons.length]
      next.focus()
      selectNotification(next.dataset.notifyTab)
    })
  })
  if (notifyButtons.length) selectNotification('dm')

  /* ---------------------------------------------------------- FAQ accordion */
  var faqItems = Array.prototype.slice.call(document.querySelectorAll('.faq-list details'))
  faqItems.forEach(function (item) {
    item.addEventListener('toggle', function () {
      if (!item.open) return
      faqItems.forEach(function (other) {
        if (other !== item) other.open = false
      })
    })
  })
})()
