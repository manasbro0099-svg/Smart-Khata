// Firebase Cloud Messaging Service Worker placeholder.
// To enable background push notifications, configure VITE_FIREBASE_VAPID_KEY
// and register Firebase Messaging SDK with your project's sender ID in Firebase Console.
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    const title = payload?.notification?.title || 'Smart Khata';
    const options = {
      body: payload?.notification?.body || 'You have a new update in Smart Khata.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: payload?.data || {},
    };
    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    // Non-JSON push ignored
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/'));
});
