// The three storefront layouts a site owner can pick from. The key is stored on Website.storeTemplate
// and the renderer uses it to choose the markup/CSS variant - no per-template data lives here.
export const STORE_TEMPLATES = [
  {
    key: 'classic',
    name: 'Classic',
    description: 'Category sections with a card grid. Clean and familiar.',
  },
  {
    key: 'sidebar',
    name: 'Sidebar',
    description: 'Category list on the left, packages on the right. Good for big stores.',
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Simple list rows with prices. Fast to scan.',
  },
] as const

export const STORE_TEMPLATE_KEYS = ['classic', 'sidebar', 'minimal'] as const
export type StoreTemplateKey = (typeof STORE_TEMPLATE_KEYS)[number]

export function normalizeStoreTemplate(value: string | null | undefined): StoreTemplateKey {
  return (STORE_TEMPLATE_KEYS as readonly string[]).includes(value ?? '') ? (value as StoreTemplateKey) : 'classic'
}
