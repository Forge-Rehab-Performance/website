import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';
import { siteConfig } from './src/config/site';

// Astro evaluates this file before application modules. CLI-provided variables
// are available on process.env; .env files are loaded explicitly for config use.
const fileEnv = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
const site = process.env.SITE_URL || fileEnv.SITE_URL || siteConfig.url;

export default defineConfig({
  output: 'static',
  site,
  env: {
    schema: {
      PUBLIC_GA_MEASUREMENT_ID: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
      }),
    },
  },
  integrations: [
    sitemap({
      filter: (page) => new URL(page).pathname.replace(/\/$/, '') !== '/contact/thanks',
      namespaces: { news: false, xhtml: false, video: false },
    }),
  ],
});
