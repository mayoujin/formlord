import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'FormLord',
  description: 'Headless, schema-driven forms for Vue 3',
  base: '/formlord/',
  cleanUrls: true,
  lastUpdated: true,
  markdown: {
    lineNumbers: true,
    theme: {
      light: 'github-light',
      dark: 'github-dark',
    },
  },
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/', activeMatch: '/guide/' },
      { text: 'API', link: '/guide/api' },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/mayoujin/formlord' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Introduction',
          items: [
            { text: 'Getting Started', link: '/guide/' },
            { text: 'Comparison', link: '/guide/comparison' },
          ],
        },
        {
          text: 'Core Concepts',
          items: [
            { text: 'The Schema', link: '/guide/schema' },
            { text: 'The SchemaForm Component', link: '/guide/schema-form' },
            { text: 'Slots', link: '/guide/slots' },
            { text: 'Reactivity', link: '/guide/reactivity' },
            { text: 'Type Safety', link: '/guide/type-safety' },
          ],
        },
        {
          text: 'API',
          items: [
            { text: 'Composables & Factory', link: '/guide/composables' },
            { text: 'TypeScript', link: '/guide/typescript' },
            { text: 'API Reference', link: '/guide/api' },
          ],
        },
        {
          text: 'Recipes',
          items: [
            { text: 'Advanced Schema', link: '/guide/advanced-schema' },
            { text: 'Validation', link: '/guide/validation' },
          ],
        },
      ],
    },
    outline: {
      level: [2, 3],
      label: 'On this page',
    },
    search: {
      provider: 'local',
    },
    footer: {
      message: 'Headless, schema-driven forms for Vue 3',
      copyright: 'Released under the MIT License',
    },
  },
  vite: {
    resolve: {
      alias: {
        '@schema-form': fileURLToPath(
          new URL('../../packages/schema-form/src/index.ts', import.meta.url),
        ),
      },
    },
  },
});
