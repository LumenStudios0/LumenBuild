'use client'

// The free-form canvas used by the builder's "Edit layout" mode. Elements can be dragged, resized,
// edited (double-click a text element), and deleted (Delete/Backspace). Positions are stored in px
// on a fixed-width canvas that matches the public renderer, so what you place here is what visitors see.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { CANVAS_WIDTH, type CanvasElement } from '@/lib/site-renderer'

type DragOp = {
  id: string
  mode: 'move' | 'resize'
  startX: number
  startY: number
  origX: number
  origY: number
  origW: number
  origH: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

export function CanvasEditor({
  elements,
  canvasHeight,
  background,
  primary,
  selectedId,
  onSelect,
  onChange,
}: {
  elements: CanvasElement[]
  canvasHeight: number
  background: string
  primary: string
  selectedId: string | null
  onSelect: (id: string | null) => void
  onChange: (update: (prev: CanvasElement[]) => CanvasElement[]) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const drag = useRef<DragOp | null>(null)

  // Delete / Backspace removes the selected element, unless the person is typing in a text box.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (editingId || !selectedId) return
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        onChange((prev) => prev.filter((el) => el.id !== selectedId))
        onSelect(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingId, selectedId, onChange, onSelect])

  function beginDrag(event: ReactPointerEvent<HTMLElement>, el: CanvasElement, mode: 'move' | 'resize') {
    if (el.id === editingId) return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      id: el.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    }
    onSelect(el.id)
  }

  function continueDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current) return
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    onChange((prev) =>
      prev.map((el) => {
        if (el.id !== current.id) return el
        if (current.mode === 'move') {
          return {
            ...el,
            x: clamp(current.origX + dx, 0, CANVAS_WIDTH - el.width),
            y: Math.max(0, current.origY + dy),
          }
        }
        return {
          ...el,
          width: clamp(current.origW + dx, 40, CANVAS_WIDTH - el.x),
          height: Math.max(24, current.origH + dy),
        }
      }),
    )
  }

  function endDrag() {
    drag.current = null
  }

  function commitText(id: string, text: string) {
    onChange((prev) => prev.map((el) => (el.id === id ? { ...el, text } : el)))
    setEditingId(null)
  }

  return (
    <div className="canvas-scroll" onPointerDown={() => onSelect(null)}>
      <div
        className="canvas-stage"
        style={{ width: CANVAS_WIDTH, height: canvasHeight, background }}
        onPointerMove={continueDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {elements.map((el) => {
          const selected = el.id === selectedId
          const isEditing = el.id === editingId
          return (
            <div
              key={el.id}
              className={`canvas-el canvas-el-${el.kind}${selected ? ' canvas-el-selected' : ''}`}
              style={{
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
                background: el.kind === 'button' ? primary : undefined,
              }}
              onPointerDown={(event) => beginDrag(event, el, 'move')}
              onDoubleClick={(event) => {
                event.stopPropagation()
                if (el.kind !== 'box') setEditingId(el.id)
              }}
            >
              {isEditing ? (
                <div
                  className="canvas-el-text"
                  contentEditable
                  suppressContentEditableWarning
                  autoFocus
                  onPointerDown={(event) => event.stopPropagation()}
                  onBlur={(event) => commitText(el.id, event.currentTarget.textContent ?? '')}
                >
                  {el.text}
                </div>
              ) : (
                el.kind !== 'box' && <div className="canvas-el-text">{el.text}</div>
              )}
              {selected && <div className="canvas-el-handle" onPointerDown={(event) => beginDrag(event, el, 'resize')} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
