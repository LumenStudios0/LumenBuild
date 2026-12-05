'use client'

import { useState } from 'react'
import Link from 'next/link'
import { BrandLogo } from '@/components/brand-logo'

export interface TermsItem {
  name: string
  text: string
  link?: string
}

// The acceptance card. The button stays disabled until every box is ticked. The server checks every box
// again, so a form posted without JavaScript is still refused.
export function TermsModal({
  items,
  keyPoints,
  showError,
}: {
  items: readonly TermsItem[]
  keyPoints: readonly string[]
  showError: boolean
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const done = items.filter((item) => checked[item.name]).length
  const allDone = done === items.length

  return (
    <div className="terms-page">
      <section className="terms-modal" role="dialog" aria-modal="true" aria-labelledby="terms-title">
        <header className="terms-head">
          <BrandLogo size={36} />
          <div>
            <p className="terms-eyebrow">One step left</p>
            <h1 id="terms-title">Before you continue</h1>
          </div>
        </header>

        <p className="terms-intro">
          Read the summary, then accept each agreement. You only need to do this again when the documents change.
        </p>

        <ul className="terms-points">
          {keyPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>

        {showError && <p className="terms-error">Tick every box to continue.</p>}

        <form method="post" action="/api/legal/accept" className="terms-form">
          {items.map((item) => (
            <div key={item.name} className={`terms-row${checked[item.name] ? ' terms-row-on' : ''}`}>
              <label className="terms-check">
                <input
                  type="checkbox"
                  name={item.name}
                  value="yes"
                  checked={!!checked[item.name]}
                  onChange={(e) => setChecked((prev) => ({ ...prev, [item.name]: e.target.checked }))}
                />
                <span className="terms-box" aria-hidden="true">
                  {checked[item.name] ? '✓' : ''}
                </span>
                <span className="terms-text">{item.text}</span>
              </label>
              {item.link && (
                <Link href={item.link} target="_blank" className="terms-read">
                  Read
                </Link>
              )}
            </div>
          ))}

          <footer className="terms-footer">
            <div className="terms-progress" aria-hidden="true">
              <div className="terms-progress-fill" style={{ width: `${(done / items.length) * 100}%` }} />
            </div>
            <p className="terms-count">
              {done} of {items.length} accepted
            </p>
            <button type="submit" className="terms-accept" disabled={!allDone}>
              I agree and continue
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
