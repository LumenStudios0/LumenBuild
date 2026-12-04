import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Lumen Build',
  description: 'AI website builder for Minecraft server owners, by Lumen Studios.',
  cleanUrls: true,
  head: [['link', { rel: 'icon', href: '/favicon.svg' }]],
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
