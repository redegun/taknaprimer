import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import socialImages from './scripts/social-images.mjs';

// SITE_BASE=/_preview — сборка превью в подпапку на Timeweb; по умолчанию корень.
const base = process.env.SITE_BASE || '/';

// Посты, слитые в серии: старый адрес → страница серии (пишет scripts/build-lenta.mjs и крон на VPS)
let merges = {};
try { merges = JSON.parse(readFileSync(new URL('./src/data/lenta-merges.json', import.meta.url), 'utf8')); } catch {}
const redirects = Object.fromEntries(Object.entries(merges).map(([from, to]) => [`/lenta/${from}/`, `/lenta/${to}/`]));

// раздел страницы для sitemap — первый каталог адреса
const cohort = (url) => new URL(url).pathname.split('/')[1];

export default defineConfig({
  site: 'https://taknaprimer.ru',
  base,
  trailingSlash: 'always',
  build: { format: 'directory', assets: 'assets' },
  compressHTML: true,
  redirects,
  // socialImages — своя og:image 1200×630 у каждой страницы (#5106), рисуется после сборки
  integrations: [react(), sitemap({
    filter: (page) => !Object.keys(redirects).some((r) => page.endsWith(r)),
    // разделы отдельными файлами (#5693): видно, какой раздел плохо индексируется; остальное — sitemap-pages-0.xml.
    // lastmod не ставим: достоверной даты правки страницы нет
    chunks: {
      raboty: (item) => (cohort(item.url) === 'raboty' ? item : undefined),
      merch: (item) => (cohort(item.url) === 'merch' ? item : undefined),
      lenta: (item) => (cohort(item.url) === 'lenta' ? item : undefined),
    },
  }), socialImages()],
  vite: { plugins: [tailwindcss()] },
});
