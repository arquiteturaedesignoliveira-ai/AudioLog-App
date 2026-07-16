// Service worker: permite usar o app OFFLINE como PWA.
// Estratégia:
//   - Navegação/HTML: NETWORK-FIRST (pega atualizações quando há internet;
//     cai para o cache quando offline). Evita ficar preso em versão antiga.
//   - Demais arquivos locais (js/css/ícones com hash no nome): cache-first.
//   - Supabase (outra origem): passa direto, nunca é cacheado.
const CACHE = 'audiolog-v2'
const CORE = ['./', './index.html', './manifest.webmanifest']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // Supabase etc. passam direto

  // HTML/navegação: network-first (atualiza sempre que possível)
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(req, copy))
          return res
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    )
    return
  }

  // Assets locais: cache-first (os nomes têm hash, então nunca ficam obsoletos)
  e.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached
      return fetch(req).then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
        return res
      })
    })
  )
})
