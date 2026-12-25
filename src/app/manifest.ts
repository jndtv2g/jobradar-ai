import type { MetadataRoute } from 'next';

/** Lets phones and computers install JobRadar. Every file named here must be public in proxy.ts. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', start_url: '/', scope: '/', display: 'standalone',
    name: 'JobRadar AI', short_name: 'JobRadar', description: 'Personal job discovery',
    background_color: '#f4f6fb', theme_color: '#f4f6fb',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
}
