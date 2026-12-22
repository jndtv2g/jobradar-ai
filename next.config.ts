import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Resume PDFs go through a server action. Vercel's own limit is 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: '4.4mb' } },
  // The default corner covers the theme toggle.
  devIndicators: { position: 'bottom-right' },
  headers: async () => [{
    source: '/:path*',
    headers: [
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
      { key: 'Referrer-Policy', value: 'same-origin' },
      { key: 'X-Content-Type-Options', value: 'nosniff' }
    ]
  }]
};

export default nextConfig;
