const CHECK_INTERVAL = 60 * 60 * 1000; // 1 hour
const BASE = self.registration.scope;
const ICON = new URL('pwa-192x192.png', BASE).href;

const TRANSLATIONS = {
  en: {
    title: 'New posts on Bluebird Social',
    body: 'Open the site to read them.'
  },
  ja: {
    title: '新しいポストがあります',
    body: 'サイトを開くと読めます。'
  },
  ko: {
    title: '새 게시물이 있습니다',
    body: '사이트를 열면 읽을 수 있습니다.'
  }
};

let lastKnownData = null;
let currentLanguage = 'en';

async function checkForUpdates() {
  try {
    const response = await fetch(new URL('tweets/months-years.json', BASE).href);
    if (!response.ok) return;

    const data = await response.json();
    console.log('Checked for updates. Items:', data.length);
    
    const currentDataStr = JSON.stringify(data);
    const lastDataStr = lastKnownData ? JSON.stringify(lastKnownData) : null;

    const clients = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .filter((client) => client.url.startsWith(BASE));
    
    // Check if app is open and visible
    const isAppVisible = clients.some(client => client.visibilityState === 'visible');

    if (lastDataStr && currentDataStr !== lastDataStr) {
        console.log('Update detected! firing notification');
        
        // Notify all clients to show Toast (they will decide if they are active)
        clients.forEach(client => {
            client.postMessage({
                type: 'SW_UPDATE_AVAILABLE',
                count: data.length
            });
        });

        // Only show system notification if app is NOT visible
        if (!isAppVisible && self.Notification.permission === 'granted') {
            const texts = TRANSLATIONS[currentLanguage] || TRANSLATIONS['en'];
            self.registration.showNotification(texts.title, {
              body: texts.body,
              icon: ICON,
              requireInteraction: true
            });
        }
    } else if (!lastKnownData) {
        console.log('Initial data loaded.');
    } else {
        console.log('No changes detected.');
    }

    lastKnownData = data;
    
  } catch (error) {
    console.error('Error checking for updates:', error);
  }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'TEST_NOTIFICATION') {
    console.log('SW: Received TEST_NOTIFICATION request');
    if (self.Notification.permission === 'granted') {
      console.log('SW: Permission granted, attempting to show notification...');
      self.registration.showNotification('Bluebird Social', {
        body: 'Notifications work.',
        icon: ICON,
        requireInteraction: true // Keep it visible
      })
      .then(() => {
        console.log('SW: Notification promise resolved.');
        event.source.postMessage({ 
            type: 'SW_UPDATE_CHECK', 
            data: { length: 'SUCCESS: Notification shown' } 
        });
      })
      .catch((err) => {
        console.error('SW: Notification failed:', err);
        event.source.postMessage({ 
            type: 'SW_UPDATE_CHECK', 
            data: { length: 'FAILED: ' + err.message } 
        });
      });
    } else {
      console.warn('SW: Notification permission is:', self.Notification.permission);
      event.source.postMessage({ 
          type: 'SW_UPDATE_CHECK', 
          data: { length: 'PERMISSION DENIED: ' + self.Notification.permission } 
      });
    }
  }
  
  if (event.data && event.data.type === 'CHECK_FOR_UPDATES') {
    console.log('Manual update check triggered');
    checkForUpdates();
  }
  
  if (event.data && event.data.type === 'SET_LANGUAGE') {
    console.log('SW: Language set to', event.data.lang);
    currentLanguage = event.data.lang;
  }
});

setInterval(checkForUpdates, CHECK_INTERVAL);

self.addEventListener('install', () => {
  self.skipWaiting();
});

async function emptyStoredPages() {
  const requests = await (await caches.open('pages')).keys();
  await caches.delete('pages');
  await clients.claim();
  return requests.map((request) => request.url);
}

async function storePagesAgain(urls) {
  const cache = await caches.open('pages');
  await Promise.allSettled(urls.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
}

self.addEventListener('activate', (event) => {
    const emptied = emptyStoredPages();
    event.waitUntil(emptied);
    emptied.then(storePagesAgain);
    checkForUpdates();
});
