(() => {
  'use strict';

  if (!window.isSecureContext || !['https:', 'http:'].includes(location.protocol)) return;

  const button = document.getElementById('install-app');
  const help = document.getElementById('install-app-help');
  const standalone = window.matchMedia('(display-mode: standalone)');
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(navigator.userAgent);
  let installed = standalone.matches || navigator.standalone === true;
  let installPrompt;

  if (isIOS) {
    help.textContent = 'In Safari, tap Share, then Add to Home Screen. If shown, turn on Open as Web App and tap Add.';
  } else if (isAndroid) {
    help.textContent = 'In Chrome, open the browser menu and choose Install. On some versions, this appears under Add to Home screen.';
  }

  function updateInstallButton() {
    button.hidden = installed || (!installPrompt && !help.textContent);
    if (button.hidden || installPrompt) help.hidden = true;
    if (!button.hidden && !installPrompt) {
      button.setAttribute('aria-controls', help.id);
      button.setAttribute('aria-expanded', String(!help.hidden));
    } else {
      button.removeAttribute('aria-controls');
      button.removeAttribute('aria-expanded');
    }
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    if (installed || isIOS) return;
    event.preventDefault();
    installPrompt = event;
    updateInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    installPrompt = undefined;
    updateInstallButton();
  });

  button.addEventListener('click', async () => {
    if (!installPrompt) {
      help.hidden = !help.hidden;
    } else {
      const prompt = installPrompt;
      button.disabled = true;
      try {
        const { outcome } = await prompt.prompt();
        installed = installed || outcome === 'accepted';
      } catch (error) {
        help.hidden = !help.textContent;
      } finally {
        installPrompt = undefined;
        button.disabled = false;
      }
    }
    updateInstallButton();
  });

  updateInstallButton();

  if (!('serviceWorker' in navigator)) return;

  document.addEventListener('click', async (event) => {
    const link = event.target.closest?.('a[download][href]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!navigator.serviceWorker.controller || !link.href.startsWith(new URL('assets/', document.baseURI).href)) return;

    // Some browsers bypass the service worker for a direct download link.
    event.preventDefault();
    const download = document.createElement('a');
    download.download = link.download || decodeURIComponent(new URL(link.href).pathname.split('/').pop());
    download.href = link.href;
    try {
      const response = await fetch(link.href);
      if (response.ok) download.href = URL.createObjectURL(await response.blob());
    } catch {
      // Fall back to the browser's original download when the cache is unavailable.
    }
    download.addEventListener('click', (click) => click.stopPropagation(), { once: true });
    document.body.append(download);
    download.click();
    download.remove();
    if (download.protocol === 'blob:') setTimeout(() => URL.revokeObjectURL(download.href), 30_000);
  });

  function prepareOfflineCopy(registration) {
    const worker = registration.active;
    if (!worker) return;
    const assetRoot = new URL('assets/', registration.scope).href;
    const urls = [...document.querySelectorAll('img[src], a[href]')]
      .map((element) => (element.src || element.href).split('#', 1)[0])
      .filter((url) => url.startsWith(assetRoot));
    const channel = new MessageChannel();
    channel.port1.onmessage = ({ data }) => {
      document.getElementById('offline-status').textContent = data.ready
        ? 'Résumé and downloads ready for offline viewing.'
        : 'Résumé ready for offline viewing.';
      channel.port1.close();
    };
    worker.postMessage({ type: 'CACHE_RESUME_ASSETS', urls: [...new Set(urls)] }, [channel.port2]);
  }

  navigator.serviceWorker.register('service-worker.js')
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      prepareOfflineCopy(registration);
      window.addEventListener('online', () => prepareOfflineCopy(registration));
    })
    .catch((error) => console.warn('[Portfolio] Offline setup is unavailable.', error));
})();
