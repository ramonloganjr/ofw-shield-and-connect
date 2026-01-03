/**
 * Service Worker for PWA
 * Requirements: 15.1 - Cache static assets and API responses
 * Requirements: 15.2 - Synchronize pending data when connectivity resumes
 * Requirements: 15.3 - Queue operations and execute upon reconnection
 */

/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

// Extend the SyncEvent type for background sync
interface SyncEvent extends ExtendableEvent {
  tag: string;
}

const STATIC_CACHE = 'ofw-shield-static-v1';
const API_CACHE = 'ofw-shield-api-v1';

// Static assets to cache
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
];

// API routes to cache
const CACHEABLE_API_ROUTES = [
  '/api/resources',
  '/api/wellness',
  '/api/guides',
];

/**
 * Install event - cache static assets
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

/**
 * Activate event - clean up old caches
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== STATIC_CACHE && name !== API_CACHE)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

/**
 * Fetch event - serve from cache or network
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Handle API requests
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(handleApiRequest(request));
    return;
  }

  // Handle static assets
  event.respondWith(handleStaticRequest(request));
});

/**
 * Handle API requests with network-first strategy
 */
async function handleApiRequest(request: Request): Promise<Response> {
  const cache = await caches.open(API_CACHE);

  try {
    const response = await fetch(request);
    
    // Cache successful GET requests for cacheable routes
    if (request.method === 'GET' && response.ok) {
      const url = new URL(request.url);
      if (CACHEABLE_API_ROUTES.some((route) => url.pathname.startsWith(route))) {
        cache.put(request, response.clone());
      }
    }
    
    return response;
  } catch {
    // Return cached response if available
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return offline response
    return new Response(
      JSON.stringify({ error: 'Offline', message: 'No cached data available' }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}

/**
 * Handle static requests with cache-first strategy
 */
async function handleStaticRequest(request: Request): Promise<Response> {
  const cachedResponse = await caches.match(request);
  
  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    const response = await fetch(request);
    
    // Cache successful responses
    if (response.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, response.clone());
    }
    
    return response;
  } catch {
    // Return offline page for navigation requests
    if (request.mode === 'navigate') {
      const offlineResponse = await caches.match('/index.html');
      if (offlineResponse) {
        return offlineResponse;
      }
    }
    
    return new Response('Offline', { status: 503 });
  }
}

/**
 * Background sync for queued actions
 * Requirements: 15.3 - Execute queued actions upon reconnection
 */
self.addEventListener('sync', (event: Event) => {
  const syncEvent = event as SyncEvent;
  if (syncEvent.tag === 'sync-queued-actions') {
    syncEvent.waitUntil(syncQueuedActions());
  }
  
  if (syncEvent.tag === 'sync-sos-alerts') {
    syncEvent.waitUntil(syncSOSAlerts());
  }
});

/**
 * Sync queued actions
 */
async function syncQueuedActions(): Promise<void> {
  // This would integrate with the offline queue service
  const clients = await self.clients.matchAll();
  clients.forEach((client) => {
    client.postMessage({ type: 'SYNC_COMPLETE', tag: 'sync-queued-actions' });
  });
}

/**
 * Sync SOS alerts
 */
async function syncSOSAlerts(): Promise<void> {
  const clients = await self.clients.matchAll();
  clients.forEach((client) => {
    client.postMessage({ type: 'SYNC_SOS_ALERTS' });
  });
}

/**
 * Push notification handler
 */
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  
  const options: NotificationOptions = {
    body: data.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    data: data.data,
    tag: data.tag || 'default',
    requireInteraction: data.priority === 'high',
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

/**
 * Notification click handler
 */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data;
  let url = '/';

  if (data?.category === 'sos') {
    url = '/sos';
  } else if (data?.category === 'message') {
    url = '/chat';
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((clients) => {
      // Focus existing window or open new one
      for (const client of clients) {
        if (client.url.includes(url) && 'focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

export {};
