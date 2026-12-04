import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Lumen Build',
  description: 'AI website builder for Minecraft server owners, by Lumen Studios.',
  // Served from https://lumenstudios0.github.io/LumenBuild/ (a project page, not a user page),
  // so asset URLs must be rooted at /LumenBuild/ or the CSS/JS 404 and the page renders unstyled.
  base: '/LumenBuild/',
  cleanUrls: true,
  appearance: 'dark',
  themeConfig: {
    nav: [
      { text: 'Overview', link: '/' },
      { text: 'Status', link: '/status' },
      { text: 'Lumen Studios', link: 'https://lumenstudio.fyi' },
    ],
    sidebar: [],
    socialLinks: [{ icon: 'github', link: 'https://github.com/LumenStudios0/LumenBuild' }],
    footer: {
      message: 'Part of Lumen Studios.',
      copyright: `© ${new Date().getFullYear()} Lumen Studios`,
    },
  },
})
