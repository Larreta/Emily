(() => {
  'use strict';
  if ('serviceWorker' in navigator && window.isSecureContext) {
    // A network-only worker; no Cache Storage, customer records, or offline mutations.
    navigator.serviceWorker.register('./emily-sw.js', { updateViaCache: 'none' })
      .catch(() => { /* Installation instructions remain usable without a worker. */ });
  }
  const root = document.querySelector('[data-emily-install]');
  if (!root) return;
  const button = root.querySelector('.emily-install-button');
  const help = root.querySelector('.emily-install-help');
  const instructions = root.querySelector('.emily-install-instructions');
  const close = root.querySelector('.emily-install-close');
  const mql = window.matchMedia('(display-mode: standalone)');
  const standalone = () => mql.matches || navigator.standalone === true;
  // The customer view never links to administration; the admin link is unchanged.
  // Users who navigate from Admin back to the catalog still keep their access.
  const adminView = root.dataset.emilyInstall === 'admin';
  const adminCatalog = !adminView && new URLSearchParams(location.search).get('vista') === 'administrador';
  if (adminCatalog) button.setAttribute('aria-label', 'Cómo instalar Emily');
  let promptEvent = null;
  const update = () => { root.hidden = standalone(); };
  update();
  if (mql.addEventListener) mql.addEventListener('change', update);
  else if (mql.addListener) mql.addListener(update);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    update();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    hideHelp();
    root.hidden = true;
  });
  function hideHelp() {
    help.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  function showHelp(message) {
    instructions.textContent = message;
    help.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  close.addEventListener('click', () => { hideHelp(); button.focus(); });
  document.addEventListener('click', event => {
    if (!help.hidden && !root.contains(event.target)) hideHelp();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !help.hidden) {
      hideHelp();
      button.focus();
    }
  });
  button.addEventListener('click', async () => {
    if (standalone()) { update(); return; }
    if (!help.hidden) { hideHelp(); return; }
    if (adminCatalog) {
      showHelp('Para instalar el acceso de administración, entra primero en Administración y pulsa «Instalar app». Si quieres instalar la tienda pública, abre el enlace de clientes.');
      return;
    }
    if (promptEvent) {
      const current = promptEvent;
      promptEvent = null;
      try {
        await current.prompt();
        const choice = await current.userChoice;
        if (choice.outcome === 'accepted') { hideHelp(); return; }
      } catch (_) { /* Use the browser instructions below. */ }
    }
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    if (ios) {
      showHelp('En iPhone o iPad, abre la página de Emily Admin en Safari. Pulsa Compartir (cuadrado con flecha hacia arriba), selecciona «Añadir a pantalla de inicio», activa «Abrir como app web» si aparece y pulsa Añadir.');
    } else if (/Android/i.test(ua)) {
      showHelp('En Chrome, desde Emily Admin abre el menú ⋮ y selecciona «Instalar aplicación» o «Añadir a pantalla de inicio». Confirma para crear el icono.');
    } else {
      showHelp('En Chrome o Edge, busca el icono de instalación en la barra de direcciones o abre el menú del navegador y selecciona Instalar esta aplicación. En Safari para Mac, usa Archivo → Añadir al Dock, si está disponible.');
    }
  });
})();
