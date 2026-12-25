/* Runs before first paint: restore appearance without flashing the wrong theme. */
;(function () {
  var root = document.documentElement
  root.classList.add('js')
  var theme = 'light'
  var ambience = 'dawn'
  try {
    var saved = localStorage.getItem('mist-site-theme')
    if (saved === 'light' || saved === 'dark') {
      theme = saved
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark'
    }
    var savedAmbience = localStorage.getItem('mist-site-ambience')
    if (
      ['dawn', 'rose', 'aurora', 'sunset', 'coast', 'sakura', 'pure'].indexOf(savedAmbience) !== -1
    ) {
      ambience = savedAmbience
    }
  } catch {
    /* Storage can be unavailable in private or embed contexts — system defaults still work. */
  }
  root.dataset.theme = theme
  root.dataset.ambience = ambience
})()
