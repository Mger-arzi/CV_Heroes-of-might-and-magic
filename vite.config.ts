import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { portfolioData } from './src/config/portfolioData.ts'

const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)

/**
 * Дописывает в index.html то, что читают соцсети и поисковики: они не запускают трёхмерный мир.
 * Тексты берутся из portfolioData.ts, поэтому править их второй раз не нужно.
 */
function pageMeta(siteUrl: string): Plugin {
  const { site, profile, projects, experience, skills } = portfolioData
  const origin = siteUrl.replace(/\/$/, '')
  const title = `${profile.name.ru} — ${profile.role.ru}`
  const tags: [string, string][] = [
    ['og:type', 'website'],
    ['og:title', title],
    ['og:description', profile.description.ru],
    ['og:site_name', site.title.ru],
    ['og:image', `${origin}/og.jpg`],
    ['og:image:width', '1200'],
    ['og:image:height', '630'],
  ]
  if (origin) tags.push(['og:url', `${origin}/`])
  const text = [
    `<h1>${escape(title)}</h1><p>${escape(profile.description.ru)}</p>`,
    ...projects.map((item) => `<h2>${escape(item.title)}</h2><p>${escape(item.description.ru)} ${escape(item.technologies.join(', '))}</p>`),
    ...experience.map((item) => `<h2>${escape(item.role.ru)}, ${escape(item.company.ru)}</h2><p>${escape(item.period.ru)}. ${escape(item.description.ru)}</p>`),
    `<p>${escape(skills.flatMap((group) => group.items).join(', '))}</p>`,
  ].join('')
  return {
    name: 'page-meta',
    transformIndexHtml: () => [
      ...tags.map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' as const })),
      { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' },
      { tag: 'noscript', children: `<style>body{overflow:auto;padding:24px}</style>${text}`, injectTo: 'body' },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // Адрес сайта нужен картинке для соцсетей: VITE_SITE_URL в файле .env.
  plugins: [react(), pageMeta(loadEnv(mode, process.cwd()).VITE_SITE_URL ?? '')],
  build: {
    // Сам three занимает около 700 кБ, меньше его кусок не сделать.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // Библиотеки меняются редко: отдельные файлы остаются в кэше браузера после обновления сайта.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 3 },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/, priority: 2 },
            { name: 'scene', test: /node_modules[\\/](@react-three|postprocessing|three-stdlib|n8ao|maath|troika.*)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
}))
