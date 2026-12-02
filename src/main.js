import './style.css';
import { registerSW } from 'virtual:pwa-register';

const countOutput = document.querySelector('#count');
const resetButton = document.querySelector('#reset');
let count = 0;

function renderCount() {
  countOutput.textContent = String(count);
  resetButton.disabled = count === 0;
}

document.querySelector('#increment').addEventListener('click', () => {
  count += 1;
  renderCount();
});

resetButton.addEventListener('click', () => {
  count = 0;
  renderCount();
});

function renderConnection() {
  // navigator.onLine describes the browser's connection state, not server reachability.
  document.querySelector('#connection').textContent = navigator.onLine ? 'Sieť dostupná' : 'Bez siete';
}
window.addEventListener('online', renderConnection);
window.addEventListener('offline', renderConnection);
renderConnection();

const standalone = window.matchMedia('(display-mode: standalone)');
function renderDisplayMode() {
  const installed = standalone.matches || navigator.standalone === true;
  document.querySelector('#display-mode').textContent = installed ? 'Z plochy' : 'V prehliadači';
  document.querySelector('#install-guide').hidden = installed;
}
standalone.addEventListener('change', renderDisplayMode);
renderDisplayMode();

const offlineStatus = document.querySelector('#offline-status');
const statusNote = document.querySelector('#status-note');
function offlineReady() {
  offlineStatus.textContent = 'Pripravené';
  statusNote.textContent = 'Aplikáciu môžeš znova otvoriť aj bez pripojenia.';
}

if (import.meta.env.DEV) {
  offlineStatus.textContent = 'Vývojový náhľad';
  statusNote.textContent = 'Režim bez internetu sa pripravuje v zostavenej verzii aplikácie.';
} else if (!('serviceWorker' in navigator) || !window.isSecureContext) {
  offlineStatus.textContent = 'Nedostupné';
  statusNote.textContent = 'Pre režim bez internetu otvor aplikáciu cez zabezpečenú adresu HTTPS.';
} else {
  const updateBanner = document.querySelector('#update-banner');
  const updateButton = document.querySelector('#update');
  const updateSW = registerSW({
    immediate: true,
    onOfflineReady: offlineReady,
    onNeedRefresh() {
      updateBanner.hidden = false;
    },
    onRegisteredSW(_url, registration) {
      // On later visits the installed worker already has the application cached.
      if (registration?.active?.state === 'activated') offlineReady();
    },
    onRegisterError(error) {
      offlineStatus.textContent = 'Príprava zlyhala';
      statusNote.textContent = 'Skús stránku znova načítať, keď bude dostupné pripojenie.';
      console.error('Registrácia service worker zlyhala:', error);
    },
  });

  updateButton.addEventListener('click', async () => {
    updateButton.disabled = true;
    try {
      await updateSW(true);
    } catch (error) {
      updateButton.disabled = false;
      document.querySelector('#update-message').textContent = 'Aktualizácia sa nepodarila. Skús ju načítať znova.';
      console.error('Aktualizácia zlyhala:', error);
    }
  });
}
