import { forwardRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import type { Location } from './data/types.ts'

const tokens = /(\/\/.*$|"[^"]*"|\b(?:enum|main|let|var|match|case|println|func|return)\b|\b\d+\b|=>|\b[A-Z][A-Za-z]*\b)/gm
const color = (token: string) =>
  token.startsWith('//') ? 'comment' : token.startsWith('"') ? 'literal' : /^\d/.test(token) ? 'number' :
  /^[A-Z]/.test(token) ? 'type' : token === '=>' ? 'operator' : ['main', 'println'].includes(token) ? 'function' : 'keyword'

type Props = { code: string; onEdit: (code: string) => void; marked: Location[]; readOnly: boolean; submit: () => void }

export const Editor = forwardRef<HTMLTextAreaElement, Props>(function Editor({ code, onEdit, marked, readOnly, submit }, ref) {
  const [scroll, setScroll] = useState({ top: 0, left: 0 })
  return <div className="editor-layout">
    <div className="gutter" aria-hidden="true">
      <div style={{ transform: `translateY(${-scroll.top}px)` }}>{code.split('\n').map((_, i) => {
        const active = marked.some(loc => loc.start_line <= i + 1 && loc.end_line >= i + 1)
        return <div key={i} className={active ? 'marked' : ''}>{i + 1}</div>
      })}</div>
    </div>
    <div className="editor-body">
      <div className="editor-display" aria-hidden="true">
        <div style={{ transform: `translate(${-scroll.left}px,${-scroll.top}px)` }}>{code.split('\n').map((line, i) => {
          const active = marked.some(loc => loc.start_line <= i + 1 && loc.end_line >= i + 1)
          return <div className={active ? 'marked' : ''} key={i}>{line.split(tokens).map((token, j) =>
            j % 2 ? <span key={j} className={color(token)}>{token}</span> : token)}</div>
        })}</div>
      </div>
      <textarea aria-label="仓颉代码" ref={ref} value={code} autoCapitalize="off" autoComplete="off" autoCorrect="off"
        spellCheck={false} wrap="off" readOnly={readOnly} onChange={event => onEdit(event.target.value)}
        onScroll={event => setScroll({ top: event.currentTarget.scrollTop, left: event.currentTarget.scrollLeft })}
        onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); submit() } }} />
    </div>
    <div className="editor-status"><span><Icon name="file" size={14} /> main.cj</span><span>{code.split('\n').length} 行　·　UTF-8</span></div>
  </div>
})
