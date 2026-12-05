'use client'

import { useRef, useState } from 'react'
import { ACCEPT_ATTRIBUTE, MAX_ATTACHMENTS_PER_SUBMIT } from '@/lib/ticket-attachments'

// Lets the user pick files to attach. The parent reads them from the form on submit via the `name="files"` input.
export function AttachmentPicker({ disabled }: { disabled?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [names, setNames] = useState<string[]>([])

  return (
    <div className="attachment-picker">
      <input
        ref={inputRef}
        type="file"
        name="files"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        disabled={disabled}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length > MAX_ATTACHMENTS_PER_SUBMIT) {
            e.target.value = ''
            setNames([])
            alert(`You can attach up to ${MAX_ATTACHMENTS_PER_SUBMIT} files at a time.`)
            return
          }
          setNames(files.map((f) => f.name))
        }}
      />
      <small className="settings-section-hint">
        Screenshots, project .zip files, configs (.yml, .json, .txt), logs or PDFs. Up to {MAX_ATTACHMENTS_PER_SUBMIT} files, 15 MB each.
      </small>
      {names.length > 0 && <small className="attachment-names">Attaching: {names.join(', ')}</small>}
    </div>
  )
}
