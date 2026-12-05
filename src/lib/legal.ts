// Legal text shown to users. Items in [BRACKETS] are company details to fill in. Items marked [DECISION] are
// business choices that must be made before launch. This is a starting draft, not legal advice: have a lawyer
// in your jurisdiction review it before taking real payments.

// Bump this whenever any document below changes. Every owner must accept the current version again.
export const LEGAL_VERSION = '2026-12-05'

// Shown on every legal page until a lawyer has reviewed it. Remove this flag after review.
export const LEGAL_IS_DRAFT = true

export const COMPANY = {
  name: '[LEGAL ENTITY NAME]',
  brand: 'LumenBuild',
  address: '[BUSINESS ADDRESS]',
  email: '[CONTACT EMAIL]',
  governingLaw: '[STATE OR COUNTRY]',
}

export interface LegalSection {
  heading: string
  paragraphs: string[]
}

export interface LegalDocument {
  slug: 'terms' | 'refund-policy' | 'privacy' | 'owner-agreement'
  title: string
  summary: string
  sections: LegalSection[]
}

export const LEGAL_DOCUMENTS: Record<LegalDocument['slug'], LegalDocument> = {
  terms: {
    slug: 'terms',
    title: 'Terms of Service',
    summary: 'The rules for using LumenBuild, including accounts, subscriptions, and acceptable use.',
    sections: [
      {
        heading: '1. Who we are',
        paragraphs: [
          `${COMPANY.brand} is operated by ${COMPANY.name}, ${COMPANY.address}. You can contact us at ${COMPANY.email}.`,
          'These Terms form a contract between you and us. By creating an account or using LumenBuild, you agree to them, along with the Privacy Policy, the Refund Policy, and, if you sell in a store, the Store Owner Agreement.',
        ],
      },
      {
        heading: '2. Eligibility',
        paragraphs: [
          'You must be at least 18 years old, or the age of majority where you live, to create an account, own a store, or buy a subscription. [DECISION: confirm the minimum age.]',
          'Players under 13 must not give us personal information. If you know a child has provided us information, tell us and we will remove it.',
        ],
      },
      {
        heading: '3. Your account',
        paragraphs: [
          'You sign in with a third-party account such as Google. You are responsible for keeping that account secure and for everything done through your LumenBuild account.',
          'Give accurate information. One person should use one account. We may disable accounts that break these Terms.',
        ],
      },
      {
        heading: '4. What LumenBuild provides',
        paragraphs: [
          'LumenBuild provides AI-assisted website building, hosted sites, storefront and payment tools for Minecraft servers, and a plugin that delivers purchases to your server.',
          'LumenBuild is not affiliated with, endorsed by, or sponsored by Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Studios.',
          'AI-generated content may be inaccurate, incomplete, or unsuitable. You are responsible for reviewing and editing anything you publish.',
        ],
      },
      {
        heading: '5. Subscriptions and billing',
        paragraphs: [
          'Paid plans are billed in advance on a monthly or quarterly basis and renew automatically at the end of each period until you cancel. The plan name, price, billing period, and renewal date are shown before you pay.',
          'You can cancel at any time from your subscription page or Stripe billing portal. Cancellation takes effect at the end of the current period. You keep your plan until then.',
          'We may change prices with at least [DECISION: 30] days notice. A price change applies from your next renewal.',
          'Taxes are added where required by law. Refunds for subscriptions follow the Refund Policy.',
        ],
      },
      {
        heading: '6. Store payments',
        paragraphs: [
          'Stores accept payments through Stripe Connect. When a buyer pays a store, the store owner is the seller and merchant for that sale. LumenBuild is a platform that connects the payment and takes a platform fee.',
          'Our platform fee is [DECISION: 0.5% for Ultimate and Ultra, 3% for Pro and Free] of each sale. Stripe also charges its card processing fee, which is paid from the store owner\'s balance. Both fees are shown before a store owner accepts a sale.',
          'Payouts are made by Stripe under Stripe\'s terms. We may hold, delay, or reverse a payout while we investigate fraud, chargebacks, or a violation of these Terms.',
        ],
      },
      {
        heading: '7. Acceptable use',
        paragraphs: [
          'Do not use LumenBuild to sell or promote anything illegal; stolen accounts or property; hacks, cheats, or malware; or content that harasses people or promotes hate or violence.',
          'Do not sell loot boxes, gambling, or random-reward items unless the law allows it where your buyers live and you comply with the rules of the server and the Minecraft Commercial Usage Guidelines.',
          'Do not scrape, reverse-engineer, attack, or overload the service, or try to access another person\'s account or data.',
        ],
      },
      {
        heading: '8. Your content',
        paragraphs: [
          'You keep the rights to content you create or upload. You give us a license to host, store, process, and display it so the service works.',
          'You confirm you have the rights to anything you upload, including images and text. If you believe content on LumenBuild infringes your rights, contact us at the address above with enough detail for us to act.',
        ],
      },
      {
        heading: '9. The server plugin',
        paragraphs: [
          'The LumenBuild plugin runs commands on your server when a purchase is delivered. You install and configure it at your own risk. Review the commands you set up and test them on a non-production server first.',
          'We are not responsible for changes to your server, lost data, bans, or player disputes that result from the commands you configure or from how your server is run.',
        ],
      },
      {
        heading: '10. Suspension and termination',
        paragraphs: [
          'We may suspend or end your account if you break these Terms, if we are required to by law, or if your activity puts the service, other users, or buyers at risk.',
          'When your account ends, you stop using the service. Sections on payments, refunds, content licenses, disclaimers, and liability continue to apply.',
        ],
      },
      {
        heading: '11. Disclaimers',
        paragraphs: [
          'The service is provided as is and as available. To the fullest extent the law allows, we disclaim warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not guarantee uptime, results, or sales.',
        ],
      },
      {
        heading: '12. Limit of liability',
        paragraphs: [
          'To the fullest extent the law allows, our total liability for any claim is limited to the fees you paid us for the service in the 12 months before the claim, or [DECISION: $100] if you paid nothing.',
          'We are not liable for indirect, incidental, special, or consequential damages, including lost profits, lost player data, or lost sales.',
          'Nothing in these Terms limits a liability that cannot be limited by law.',
        ],
      },
      {
        heading: '13. Indemnity',
        paragraphs: [
          'You will defend and indemnify us against claims arising from your content, your store, your sales, your server, or your breach of these Terms.',
        ],
      },
      {
        heading: '14. Disputes',
        paragraphs: [
          `These Terms are governed by the laws of ${COMPANY.governingLaw}, without regard to conflict-of-law rules. [DECISION: choose binding arbitration or courts, and whether to include a class-action waiver.]`,
          'If you live in a country whose consumer law gives you rights that cannot be waived, those rights still apply.',
        ],
      },
      {
        heading: '15. Changes and contact',
        paragraphs: [
          'We may change these Terms. We will post the new version here and update the date. If a change materially affects you, we will tell you before it takes effect. Continued use after that means you accept it.',
          `Questions about these Terms: ${COMPANY.email}.`,
        ],
      },
    ],
  },

  'refund-policy': {
    slug: 'refund-policy',
    title: 'Refund Policy',
    summary: 'When refunds are given. Sales are final unless a listed error happened.',
    sections: [
      {
        heading: '1. The short version',
        paragraphs: [
          'Sales are final. We do not give refunds for change of mind, for a purchase that was made correctly, or for items that have already been delivered and used.',
          'A refund is given only when one of the errors listed below actually happened. If you believe one did, follow the steps in section 4.',
        ],
      },
      {
        heading: '2. Store purchases',
        paragraphs: [
          'Each store is run by its owner, who is the seller for that store. The owner decides what is sold, and handles refunds for their store under this policy and their own store policy. [DECISION: confirm the platform fee is returned on refunds for listed errors.]',
          'Store owners must honor a refund for any listed error below. A store cannot refuse a refund for a listed error by pointing to its own policy.',
        ],
      },
      {
        heading: '3. Errors that qualify for a refund',
        paragraphs: [
          'A refund is given when one of these happened:',
          'You were charged more than once for the same single purchase.',
          'You were charged a different amount from the price shown at checkout.',
          'You were charged for an item that was sold out or no longer available, and it was not delivered.',
          'You paid, and the item was not delivered within [DECISION: 48 hours] because of a fault in the LumenBuild plugin or delivery system. Delivery problems caused by the server being offline, the server owner\'s configuration, or your Minecraft name being wrong do not qualify on their own. We may redeliver once at no cost if the name was wrong.',
          'The item delivered was materially different from what the listing described.',
          'Your card was charged for a purchase you did not make. Contact us before filing a card dispute so we can help resolve it.',
          'A subscription renewed after you cancelled it, or after a duplicate subscription was created by a fault in LumenBuild.',
        ],
      },
      {
        heading: '4. How to request a refund',
        paragraphs: [
          'Contact us at [CONTACT EMAIL] within [DECISION: 14] days of the charge. Include the date, the store or plan name, the amount, and what went wrong. Attach a screenshot if you have one.',
          'We will confirm receipt and tell you the outcome within [DECISION: 7] business days. Approved refunds go back to the original payment method and may take 5 to 10 business days to appear.',
        ],
      },
      {
        heading: '5. Things that are not refunded',
        paragraphs: [
          'Change of mind, buyer\'s remorse, or buying the wrong package.',
          'A typo in your Minecraft name where delivery was successful to the name you entered.',
          'Items that have been used or consumed in game, or that were delivered and then lost, traded, or removed by a server owner or an admin action.',
          'Bans, mutes, or punishments under the rules of a server.',
          'A server closing or changing its features after you bought, unless the listing promised something specific that was not delivered.',
          'Charges for a period that has already been used on a subscription, except for an error listed above.',
        ],
      },
      {
        heading: '6. Subscriptions',
        paragraphs: [
          'Subscriptions renew automatically until cancelled. You can cancel at any time. Cancellation stops the next renewal and your plan continues until the end of the period you have paid for.',
          'We do not refund part of a period you have already used, except for an error listed in section 3 or where the law requires a refund. [DECISION: confirm whether a first-period refund is offered within a set number of days.]',
        ],
      },
      {
        heading: '7. Your legal rights',
        paragraphs: [
          'Nothing in this policy takes away rights you have under consumer law that cannot be waived. Some countries give customers a right to withdraw from a digital purchase, usually within 14 days, unless they agree to start the service straight away. Where that applies, we will follow the law.',
        ],
      },
      {
        heading: '8. Chargebacks',
        paragraphs: [
          'If you file a chargeback with your bank for a purchase that qualifies under this policy, we ask you to contact us first so we can resolve it. Filing a chargeback for a purchase that does not qualify may lead to suspension of the store or account while the dispute is reviewed.',
        ],
      },
    ],
  },

  privacy: {
    slug: 'privacy',
    title: 'Privacy Policy',
    summary: 'What personal data we collect, how we use it, who we share it with, and your rights.',
    sections: [
      {
        heading: '1. Who we are',
        paragraphs: [
          `${COMPANY.name} operates ${COMPANY.brand}. You can contact us at ${COMPANY.email}.`,
        ],
      },
      {
        heading: '2. What we collect',
        paragraphs: [
          'Account information from your sign-in provider, such as your name, email address, and profile picture.',
          'Store and website content you create, including text, images, prompts you send to our AI tools, and the generated output.',
          'Purchase records for store sales, including the package, amount, date, and the Minecraft name the buyer entered so the item can be delivered.',
          'Billing records for subscriptions. We do not store full card numbers. Stripe processes payments under its own privacy policy.',
          'Technical data such as IP address, device and browser type, and log entries for security and debugging.',
        ],
      },
      {
        heading: '3. How we use it',
        paragraphs: [
          'To provide and run the service, deliver store purchases to servers, process payments and payouts, prevent fraud, answer support requests, meet legal obligations, and improve the product.',
        ],
      },
      {
        heading: '4. Who we share it with',
        paragraphs: [
          'Service providers who help us run LumenBuild, including hosting, the database, payment processing (Stripe), sign-in providers, and the AI model providers that generate content from your prompts.',
          'Store owners receive the purchase details for their own store, including the buyer\'s Minecraft name, package, and amount.',
          'Authorities, where we are required to by law.',
          'We do not sell personal information.',
        ],
      },
      {
        heading: '5. Keeping your data',
        paragraphs: [
          'We keep account and purchase records for as long as your account is active and for [DECISION: retention period] after, or as long as the law requires. Logs are kept for [DECISION: retention period].',
        ],
      },
      {
        heading: '6. Your rights',
        paragraphs: [
          `Depending on where you live, you may ask to access, correct, export, or delete your personal data, or object to some processing. Contact ${COMPANY.email}. We will respond within the time the law requires.`,
        ],
      },
      {
        heading: '7. Children',
        paragraphs: [
          'LumenBuild is not for anyone under 18. We do not knowingly collect personal information from children under 13. If you believe we have, contact us and we will delete it.',
        ],
      },
      {
        heading: '8. Security',
        paragraphs: [
          'We use reasonable technical and organizational measures to protect your data. No system is completely secure, so we cannot guarantee absolute security.',
        ],
      },
      {
        heading: '9. Changes',
        paragraphs: [
          'We will update this page and the date above when this policy changes. If a change is material, we will tell you before it takes effect.',
        ],
      },
    ],
  },

  'owner-agreement': {
    slug: 'owner-agreement',
    title: 'Store Owner Agreement',
    summary: 'The extra terms for anyone who sells items through a LumenBuild store.',
    sections: [
      {
        heading: '1. You are the seller',
        paragraphs: [
          'If you sell through a store, you are the seller and merchant for every sale. You set the products and prices, describe them accurately, deliver what you sell, and handle customer questions about your store.',
          'LumenBuild is a platform and payment connector. We do not sell your items and are not a party to your sales.',
        ],
      },
      {
        heading: '2. Your store policy',
        paragraphs: [
          'Publish a clear refund policy and terms for your store, and link to them from the storefront. Your policy must be at least as generous as the listed errors in the LumenBuild Refund Policy.',
        ],
      },
      {
        heading: '3. Compliance',
        paragraphs: [
          'You must follow the law where you and your buyers live, the Minecraft Commercial Usage Guidelines, the Minecraft End User License Agreement, and the rules of your own server.',
          'Do not sell loot boxes, gambling, or random-reward items unless the law allows it and you disclose the odds where required. Do not sell pay-to-win items where your server rules prohibit them.',
          'Do not sell to anyone under 13. If you sell to players between 13 and the age of majority, you must have their parent or guardian\'s consent where the law requires it.',
        ],
      },
      {
        heading: '4. Taxes',
        paragraphs: [
          'You are responsible for collecting, reporting, and paying all taxes that apply to your sales.',
        ],
      },
      {
        heading: '5. Refunds and chargebacks',
        paragraphs: [
          'You are responsible for refunds you issue and for chargebacks on your sales, including the fees Stripe charges for them. If your account balance goes negative, Stripe may deduct it from future payouts.',
          'LumenBuild may hold or reverse payouts while we investigate complaints, fraud, or chargebacks.',
        ],
      },
      {
        heading: '6. Fees',
        paragraphs: [
          'Each sale is subject to our platform fee, shown in your dashboard, and Stripe\'s card processing fee, which is paid from your balance. We may change fees with notice under the Terms of Service.',
        ],
      },
      {
        heading: '7. Delivery',
        paragraphs: [
          'You are responsible for keeping your server online and for the commands you configure to deliver purchases. If delivery fails, you must fix it or refund the buyer under the Refund Policy.',
        ],
      },
      {
        heading: '8. Closing your store',
        paragraphs: [
          'If you close your store, you must still honor purchases already made. Refund any purchase you cannot deliver.',
        ],
      },
      {
        heading: '9. Suspension',
        paragraphs: [
          'We may hide or suspend your store, and hold payouts, if we believe your store breaks this agreement, the Terms of Service, or the law.',
        ],
      },
      {
        heading: '10. Indemnity',
        paragraphs: [
          'You will defend and indemnify LumenBuild against claims arising from your store, your products, your sales, your server, or your breach of this agreement.',
        ],
      },
    ],
  },
}

// The checkboxes a new owner must tick before using the dashboard. Each one is required.
export const ACCEPTANCE_ITEMS = [
  { name: 'age', text: 'I am at least 18 years old, or the age of majority where I live, and I can enter a binding contract.' },
  { name: 'terms', text: 'I have read and agree to the Terms of Service.', link: '/legal/terms' },
  { name: 'privacy', text: 'I have read and agree to the Privacy Policy.', link: '/legal/privacy' },
  {
    name: 'refunds',
    text: 'I have read the Refund Policy. Sales are final unless a listed error happened, and subscriptions renew automatically until I cancel.',
    link: '/legal/refund-policy',
  },
  {
    name: 'owner',
    text: 'If I sell through a store, I have read the Store Owner Agreement. I am the seller for my sales, and I am responsible for refunds, chargebacks, taxes, and my store\'s compliance.',
    link: '/legal/owner-agreement',
  },
  { name: 'fees', text: 'I understand LumenBuild\'s platform fee and Stripe\'s card fee, and that Stripe\'s fee is paid from my store balance.' },
] as const

export const ACCEPTANCE_NAMES = ACCEPTANCE_ITEMS.map((item) => item.name)

export function isLegalDocumentSlug(slug: string): slug is LegalDocument['slug'] {
  return slug in LEGAL_DOCUMENTS
}

// The short summary shown at the top of the acceptance screen. The full text is one click away.
export const ACCEPTANCE_KEY_POINTS = [
  'Sales are final unless a listed error happened. Refunds follow the Refund Policy.',
  'Subscriptions renew automatically each period until you cancel.',
  'If you sell in a store, you are the seller. You handle your refunds, chargebacks and taxes.',
  'LumenBuild takes a platform fee on each store sale. Stripe\'s card fee is paid from your balance.',
]
