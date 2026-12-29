(() => {
  'use strict';
  const root = document.querySelector('[data-emily-install="tienda"]');
  if (!root) return;
  const button = root.querySelector('.emily-install-button');
  const help = root.querySelector('.emily-install-help');
  const instructions = root.querySelector('.emily-install-instructions');
  const close = root.querySelector('.emily-install-close');
  const displayMode = window.matchMedia('(display-mode: standalone)');
  const adminCatalog = location.pathname === '/admin-tienda' || new URLSearchParams(location.search).get('vista') === 'administrador';
  let installEvent = null;
  let installedInThisPage = false;
  const standalone = () => displayMode.matches || navigator.standalone === true;
  const update = () => { root.hidden = adminCatalog || standalone() || installedInThisPage; };
  const hideHelp = () => {
    help.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  };
  const showHelp = message => {
    instructions.textContent = message;
    help.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  };
  update();
  if (displayMode.addEventListener) displayMode.addEventListener('change', update);
  else if (displayMode.addListener) displayMode.addListener(update);
  window.addEventListener('beforeinstallprompt', event => {
    if (adminCatalog) return;
    event.preventDefault();
    installEvent = event;
    update();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    installedInThisPage = true;
    hideHelp();
    update();
  });
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./emily-sw.js', { updateViaCache: 'none' })
      .catch(() => { /* Browser-specific installation guidance remains available. */ });
  }
  close.addEventListener('click', () => { hideHelp(); button.focus(); });
  document.addEventListener('click', event => {
    if (!help.hidden && !root.contains(event.target)) hideHelp();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !help.hidden) { hideHelp(); button.focus(); }
  });
  button.addEventListener('click', async () => {
    if (adminCatalog || standalone()) return;
    if (!help.hidden) { hideHelp(); return; }
    if (installEvent) {
      const event = installEvent;
      installEvent = null;
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === 'accepted') { hideHelp(); return; }
        if (choice.outcome === 'dismissed') return;
      } catch (_) { /* Provide browser-specific steps if native prompt is unavailable. */ }
    }
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    if (ios) {
      showHelp('En tu iPhone o iPad, abre Emily en Safari. Toca Compartir (cuadrado con flecha hacia arriba), selecciona «Añadir a pantalla de inicio», activa «Abrir como app web» si aparece y toca «Añadir».');
    } else if (/Android/i.test(ua)) {
      showHelp('Abre Emily en Chrome, toca el menú ⋮ y elige «Instalar aplicación» o «Añadir a pantalla de inicio». Confirma para tener Emily en tu teléfono.');
    } else {
      showHelp('En Chrome o Edge, usa el icono de instalación en la barra de direcciones o la opción «Instalar aplicación» del menú del navegador. En Safari para Mac, utiliza Archivo → Añadir al Dock, si está disponible. Si ya instalaste Emily, búscala entre tus aplicaciones.');
    }
  });
})();
