import { notFound } from 'next/navigation'
import Link from 'next/link'
import { LEGAL_DOCUMENTS, LEGAL_IS_DRAFT, LEGAL_VERSION, isLegalDocumentSlug } from '@/lib/legal'

// Public legal pages: /legal/terms, /legal/refund-policy, /legal/privacy, /legal/owner-agreement.
export default function LegalPage({ params }: { params: { slug: string } }) {
  if (!isLegalDocumentSlug(params.slug)) notFound()
  const doc = LEGAL_DOCUMENTS[params.slug]

  return (
    <main className="legal-page">
      <Link href="/" className="legal-home">
        LumenBuild
      </Link>
      {LEGAL_IS_DRAFT && <p className="legal-draft">Draft: this text has not been reviewed by a lawyer yet.</p>}
      <h1>{doc.title}</h1>
      <p className="legal-summary">{doc.summary}</p>
      <p className="legal-version">Version {LEGAL_VERSION}</p>
      {doc.sections.map((section) => (
        <section key={section.heading} className="legal-section">
          <h2>{section.heading}</h2>
          {section.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </section>
      ))}
      <nav className="legal-nav">
        {Object.values(LEGAL_DOCUMENTS).map((d) => (
          <Link key={d.slug} href={`/legal/${d.slug}`}>
            {d.title}
          </Link>
        ))}
      </nav>
    </main>
  )
}
