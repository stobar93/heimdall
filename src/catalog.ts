/** Catálogo de sitios conocidos. Cada entrada agrupa los dominios que hacen falta para bloquear el servicio. */
export type Site = { name: string; domains: string[] };
export type SiteGroup = { name: string; sites: Site[] };

export const SITE_CATALOG: SiteGroup[] = [
  {
    name: 'Redes sociales',
    sites: [
      { name: 'Instagram', domains: ['instagram.com', 'cdninstagram.com'] },
      {
        name: 'Facebook',
        domains: ['facebook.com', 'fbcdn.net', 'fb.com', 'facebook.net'],
      },
      {
        name: 'TikTok',
        domains: ['tiktok.com', 'tiktokv.com', 'tiktokcdn.com'],
      },
      { name: 'X / Twitter', domains: ['x.com', 'twitter.com', 'twimg.com'] },
      { name: 'Reddit', domains: ['reddit.com', 'redd.it', 'redditmedia.com'] },
      { name: 'Threads', domains: ['threads.net', 'threads.com'] },
      { name: 'Pinterest', domains: ['pinterest.com', 'pinimg.com'] },
      { name: 'Snapchat', domains: ['snapchat.com'] },
      { name: 'LinkedIn', domains: ['linkedin.com', 'licdn.com'] },
    ],
  },
  {
    name: 'Compras',
    sites: [
      {
        name: 'Amazon',
        domains: [
          'amazon.com',
          'amazon.es',
          'amazon.com.mx',
          'media-amazon.com',
        ],
      },
      { name: 'Temu', domains: ['temu.com', 'kwcdn.com'] },
      {
        name: 'AliExpress',
        domains: ['aliexpress.com', 'aliexpress.us', 'alicdn.com'],
      },
      { name: 'Shein', domains: ['shein.com', 'ltwebstatic.com'] },
      {
        name: 'Mercado Libre',
        domains: ['mercadolibre.com', 'mercadolibre.com.co', 'mlstatic.com'],
      },
      { name: 'eBay', domains: ['ebay.com', 'ebayimg.com'] },
    ],
  },
  {
    name: 'Video',
    sites: [
      {
        name: 'YouTube',
        domains: ['youtube.com', 'youtu.be', 'googlevideo.com', 'ytimg.com'],
      },
      {
        name: 'Netflix',
        domains: ['netflix.com', 'nflxvideo.net', 'nflximg.net'],
      },
      { name: 'Twitch', domains: ['twitch.tv', 'ttvnw.net'] },
      { name: 'Prime Video', domains: ['primevideo.com'] },
      { name: 'Disney+', domains: ['disneyplus.com'] },
    ],
  },
  {
    name: 'Noticias y foros',
    sites: [
      { name: '9GAG', domains: ['9gag.com'] },
      { name: 'Hacker News', domains: ['news.ycombinator.com'] },
    ],
  },
];

/** Normaliza un dominio escrito a mano: quita esquema, ruta, "www." y espacios. Devuelve null si no es válido. */
export function normalizeDomain(input: string): string | null {
  let d = input.trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, '');
  d = d.split(/[/?#]/)[0];
  d = d.replace(/:\d+$/, '');
  d = d.replace(/^www\./, '');
  d = d.replace(/\.$/, '');
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d)) {
    return null;
  }
  return d;
}
