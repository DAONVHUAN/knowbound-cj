import { useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { Editor } from './Editor.tsx'
import { approvedConcepts, example, lessonTitle, readDraft, saveDraft, seedReference, seedToolchain } from './data/demo.ts'
import { resolveHint, toTeacherSummary, validateResult } from './data/policy.ts'
import type { HintLevel, LearningService, Location, Result, Scenario } from './data/types.ts'

const HELPS = ['反思问题', '概念提示', '步骤提示', '完整解析']
const CATEGORIES = { conceptual: '概念诊断', strategic: '策略诊断', procedural: '步骤诊断', expression: '表达诊断' }
type Phase = 'idle' | 'submitting' | 'processing' | 'success' | 'review' | 'failure' | 'timeout'
const STATUS: Record<Phase, string> = { idle: '待提交', submitting: '正在提交', processing: '正在处理', success: '诊断已返回', review: '需要教师复核', failure: '诊断失败', timeout: '处理超时' }

export function Workbench({ service }: { service: LearningService }) {
  const demo = service.mode === 'demo'
  const [code, setCode] = useState(() => demo ? readDraft() : '')
  const [persisted, setPersisted] = useState(true)
  const [snapshot, setSnapshot] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState<Result | null>(null)
  const [scenario, setScenario] = useState<Scenario>('normal')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [pendingReset, setPendingReset] = useState<'load' | 'clear' | null>(null)
  const [hint, setHint] = useState({ level: 1 as HintLevel, text: '' })
  const [hintReason, setHintReason] = useState('')
  const [hintExpanded, setHintExpanded] = useState<HintLevel | null>(1)
  const [note, setNote] = useState('')
  const [reflectionSent, setReflectionSent] = useState(false)
  const [confirmShare, setConfirmShare] = useState(false)
  const [operation, setOperation] = useState('')
  const [, refreshShares] = useState(0)
  const editor = useRef<HTMLTextAreaElement>(null)
  const resultPanel = useRef<HTMLElement>(null)
  const requestLock = useRef(false)
  const actionLock = useRef(false)
  const busy = phase === 'submitting' || phase === 'processing'
  const current = !!result && snapshot === code
  const activeShares = service.sharedSummaries()
  const shared = !!result && activeShares.some(item => item.id === result.id)

  function edit(next: string) {
    setCode(next)
    if (demo) setPersisted(saveDraft(next))
    setConfirmShare(false)
  }

  function loadOrClear() {
    edit(pendingReset === 'load' ? example : '')
    setFeedback(pendingReset === 'load' ? '已载入课程原始示例。' : '已清空编辑区。')
    setPendingReset(null)
    setError('')
    editor.current?.focus()
  }

  async function submit() {
    if (requestLock.current || actionLock.current) return
    if (!code.trim()) { setError('请输入仓颉代码，或先载入示例。'); editor.current?.focus(); return }
    if (code.length > 20_000) { setError('演示编辑器最多接受 20,000 个字符。'); return }
    requestLock.current = true
    setError('')
    setFeedback('')
    setResult(null)
    setPendingReset(null)
    setConfirmShare(false)
    setPhase('submitting')
    setSnapshot(code)
    try {
      const response = validateResult(await service.diagnose(code, scenario, () => setPhase('processing')), service.mode)
      setHint({ level: response.diagnosis.recommended_hint_level, text: response.diagnosis.hint_text })
      setHintExpanded(1)
      setHintReason(response.diagnosis.hint_text ? '' : '当前没有可用提示。')
      setReflectionSent(false)
      setResult(response)
      setPhase(response.diagnosis.requires_teacher_review ? 'review' : 'success')
      if (matchMedia('(max-width: 1050px)').matches) requestAnimationFrame(() => resultPanel.current?.focus())
    } catch (err) {
      setPhase(err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'failure')
      setError(err instanceof Error ? err.message : '无法获取诊断，请重试。')
    } finally { requestLock.current = false }
  }

  function locate({ start_line, end_line }: Location) {
    const area = editor.current
    if (!area || !current) return
    const lines = code.split('\n')
    const start = lines.slice(0, start_line - 1).reduce((n, line) => n + line.length + 1, 0)
    const end = lines.slice(0, end_line).join('\n').length
    area.focus()
    area.setSelectionRange(start, end)
    const lh = Number.parseFloat(getComputedStyle(area).lineHeight)
    area.scrollTop = Math.max(0, start_line - 3) * lh
  }

  async function act(label: string, work: () => Promise<void>) {
    if (actionLock.current || requestLock.current) return
    actionLock.current = true
    setOperation(label)
    setError('')
    setFeedback('')
    try { await work() } catch (err) { setError(err instanceof Error ? err.message : '操作未完成，请重试。') }
    finally { actionLock.current = false; setOperation('') }
  }

  function nextHint() {
    if (!result || !current) return
    void act('hint', async () => {
      const response = await service.hint(result, hint.level)
      if (response.level === null) { setHintReason(response.reason); return }
      const next = resolveHint(hint.level, response.level, response.level4Granted)
      if (!next || !response.text.trim()) throw new Error('返回的提示顺序无效，请重试。')
      setHint({ level: next, text: response.text })
      setHintExpanded(next)
    })
  }

  function reflect() {
    if (!result || !current) return
    void act('reflect', async () => {
      const suggestion = await service.reflect(result, note)
      if (suggestion) {
        setFeedback('已生成待确认建议。接受后才会保存为学习记忆。')
        setReflectionSent(true)
        setNote('')
      } else setFeedback('证据不足，未生成或保存学习记忆。当前文字仍保留在输入框中。')
    })
  }

  function changeShare(id: string, enable: boolean) {
    void act('share', async () => {
      if (enable && result && current) await service.setSharing(result, true)
      else if (!enable) await service.revokeSharing(id)
      refreshShares(version => version + 1)
      setConfirmShare(false)
      setFeedback(enable ? '已授权教师查看这条诊断摘要。' : '已撤销授权。教师演示端已移除这条摘要。')
    })
  }

  return <>
    <section className="lab-intro" aria-labelledby="lab-title">
      <div>
        <div className="eyebrow"><span /> 课程实验 <span className="eyebrow-divider" /> LAB 01</div>
        <h1 id="lab-title">概念误区诊断工作台</h1>
        <p>从出错的代码出发，沿着证据找到概念根因，再用自己的话解释。</p>
      </div>
      <div className="learning-path" aria-label="学习路径，从代码到证据、概念和理解">
        <span>学习路径</span>
        <div><i><Icon name="lab" size={16} />代码</i><Icon name="chevron" size={13} />
          <i><Icon name="evidence" size={16} />证据</i><Icon name="chevron" size={13} />
          <i><Icon name="concept" size={16} />概念</i><Icon name="chevron" size={13} />
          <i><Icon name="pencil" size={16} />理解</i></div>
      </div>
    </section>
    {demo && <div className="demo-banner"><Icon name="info" size={17} /><span><strong>本地演示</strong> · 原始示例重放课程种子的往期实验。修改稿不会在浏览器中编译。</span></div>}
    <div className="workbench">
      <section className="panel exercise" aria-labelledby="exercise-title">
        <PanelHead icon="book" title="练习要求" id="exercise-title" />
        <div className="exercise-content">
          <div className="exercise-label">练习 01 <span>·</span> 枚举与模式匹配</div>
          <h3>补齐颜色枚举的匹配</h3>
          <p>为 <code>Color</code> 的枚举值返回整数。检查 <code>match</code> 能否处理类型允许的每种输入。</p>
          <hr />
          <h4>完成标准</h4>
          <ul className="criteria">
            <li>保留 <code>Red</code> 和 <code>Green</code> 的映射</li>
            <li>覆盖其余可能的枚举值</li>
            <li>解释分支覆盖为何影响编译</li>
          </ul>
          <div className="lesson-tag"><Icon name="concept" size={16} />{lessonTitle}</div>
          <details className="seed-details">
            <summary>课例来源</summary>
            <p><code>{seedReference}</code><br />{seedToolchain}<br />种子记录已复现实验，教师审核待安排。</p>
          </details>
          <a className="text-link" href="#memory">浏览课程概念 <Icon name="arrow" size={15} /></a>
        </div>
      </section>
      <section className="panel code-panel" aria-labelledby="code-title">
        <PanelHead icon="lab" title="代码编辑" id="code-title" end={<span className="language">CANGJIE</span>} />
        <div className="editor-toolbar">
          <span className="file-tab"><Icon name="file" size={15} />main.cj</span>
          <div>
            <button className="icon-button" disabled={busy || !!operation} onClick={() => setPendingReset('load')}><Icon name="file" size={14} />载入示例</button>
            <button className="icon-button" disabled={!code || busy || !!operation} onClick={() => setPendingReset('clear')}><Icon name="reset" size={14} />重置</button>
          </div>
        </div>
        {pendingReset && <div className="inline-confirm">
          <span>{pendingReset === 'load' ? '用课程示例替换当前草稿？' : '清空当前草稿？'}</span>
          <div><button className="button small" onClick={loadOrClear}>{pendingReset === 'load' ? '确认载入' : '确认清空'}</button>
            <button className="button small" onClick={() => setPendingReset(null)}>取消</button></div>
        </div>}
        <Editor ref={editor} code={code} onEdit={edit} marked={current ? result.diagnosis.locations : []}
          readOnly={busy || !!operation} submit={() => void submit()} />
        <div className="editor-actions">
          <div className="submission-meta">
            <span className="save-status"><Icon name={persisted && demo ? 'check' : 'info'} size={15} />
              {demo ? (persisted ? '草稿保存在此浏览器' : '无法保存草稿，请先复制代码') : '当前会话草稿'}</span>
            {demo && <label className="scenario">演示情景
              <select value={scenario} disabled={busy || !!operation} onChange={ev => setScenario(ev.currentTarget.value as Scenario)}>
                <option value="normal">标准流程</option><option value="failure">模拟失败</option><option value="timeout">模拟超时</option>
              </select>
            </label>}
          </div>
          <div className="run-control">
            <button className="button primary" disabled={busy || !!operation} onClick={() => void submit()}>
              <Icon name="play" size={15} />{busy ? STATUS[phase] : demo ? '运行模拟诊断' : '提交诊断'}
            </button>
            <span className="shortcut"><kbd>Ctrl</kbd> + <kbd>Enter</kbd></span>
          </div>
        </div>
        {error && <p className="message error" role="alert">{error}</p>}
        {feedback && <p className="message success" role="status">{feedback}</p>}
        <div className="reflection">
          <div className="subheading"><span className="mini-icon"><Icon name="pencil" size={17} /></span><div><h3>用自己的话解释</h3>
            <p>这个例子为什么需要覆盖所有分支？</p></div></div>
          {current && !busy && !reflectionSent ? <form onSubmit={event => { event.preventDefault(); reflect() }}>
            <label className="visually-hidden" htmlFor="reflection">我的理解</label>
            <textarea id="reflection" placeholder="试着把分支、输入和预期结果连在一起……" value={note}
              maxLength={600} disabled={!!operation} onChange={event => setNote(event.target.value)} required />
            <div className="reflection-foot"><small>{note.length} / 600{!note.trim() && ' · 写下理解后可提交'}</small><button className="button" disabled={!note.trim() || !!operation}>提交我的理解</button></div>
          </form> : reflectionSent && current
            ? <a className="text-link" href="#memory">查看待确认建议 <Icon name="arrow" size={15} /></a>
            : <p className="muted">当前代码返回诊断后，可以提交理解。</p>}
        </div>
      </section>
      <section className="panel result-panel" ref={resultPanel} tabIndex={-1} aria-labelledby="result-title">
        <PanelHead icon="locate" title="诊断与提示" id="result-title"
          end={<span className={`state-badge state-${phase}`} role="status"><i />{STATUS[phase]}</span>} />
        {result ? <>
          {!current && <div className="notice">下方诊断对应上次提交。重新提交后可继续提示、解释和分享。</div>}
          <div className="analysis-body">
            <div className="diagnostic-block">
              <div className="step-title"><span>01</span><h3>编译反馈</h3></div>
              {result.compiler.kind === 'historical' ? <div className="compiler-card">
                <div className="compiler-source"><Icon name="evidence" size={15} /><strong>往期实验记录</strong></div>
                <code>{result.compiler.output}</code>
                <small>{result.compiler.toolchain} · 此次未执行编译</small>
              </div> : result.compiler.kind === 'unavailable'
                ? <div className="compiler-card unavailable"><strong>未执行编译</strong><p>{result.compiler.reason}</p></div>
                : <div className="compiler-card"><strong>仓颉执行器反馈</strong>
                  <p>{result.compiler.timedOut ? '编译超时' : `退出码 ${result.compiler.exitCode ?? '未知'}`}</p>
                  <pre>{result.compiler.stderr || result.compiler.stdout || '无输出'}</pre></div>}
            </div>
            <div className="diagnostic-block">
              <div className="step-title"><span>02</span><h3>{CATEGORIES[result.diagnosis.category]}</h3>{demo && <small>模拟诊断</small>}</div>
              <div className="location-row">{result.diagnosis.locations.map(loc => <button type="button" className="location" key={`${loc.start_line}-${loc.end_line}`}
                disabled={!current} onClick={() => locate(loc)}><Icon name="locate" size={15} />定位第 {loc.start_line}–{loc.end_line} 行</button>)}</div>
              <p className="root-cause">{result.diagnosis.root_cause}</p>
              <div className="concept-chips">{result.diagnosis.concept_ids.map(id => <a href={`#memory?concept=${encodeURIComponent(id)}`} key={id} title={id}>
                {approvedConcepts.find(concept => concept.id === id)?.title ?? id}</a>)}</div>
              <div className="confidence"><span>{demo ? '示例置信度' : '置信度'}</span><meter min={0} max={1} value={result.diagnosis.confidence} aria-label="置信度" />
                <strong>{Math.round(result.diagnosis.confidence * 100)}%</strong></div>
              <p className="review-note">{result.diagnosis.requires_teacher_review ? '已标记待复核，本地演示不会发送给教师。' : (demo ? '无需复核（演示） · 种子实验已复现' : '无需复核')}</p>
              <details className="seed-details evidence-details"><summary>查看证据来源</summary><ul>
                {result.diagnosis.evidence.map((item, i) => <li key={i}>{item}</li>)}</ul></details>
            </div>
            <div className="diagnostic-block hint-block">
              <div className="step-title"><span>03</span><h3>逐级提示</h3></div>
              <div className="hint-track" aria-label={`当前提示第 ${hint.level} 级`}>
                {HELPS.map((item, i) => <span className={i + 1 === hint.level ? 'active' : i + 1 < hint.level ? 'past' : ''} key={item}>
                  <b>{i === 3 && hint.level !== 4 ? <Icon name="lock" size={12} /> : i + 1}</b>{item}</span>)}
              </div>
              {hint.text && <div className="hint-card"><button className="hint-head" aria-expanded={hintExpanded === hint.level}
                aria-controls="current-hint" onClick={() => setHintExpanded(hintExpanded === hint.level ? null : hint.level)}>
                第 {hint.level} 级 · {HELPS[hint.level - 1]}<Icon name={hintExpanded === hint.level ? 'down' : 'chevron'} size={15} />
              </button><p id="current-hint" hidden={hintExpanded !== hint.level}>{hint.text}</p></div>}
              {hintReason && <p className="muted" role="status">{hintReason}</p>}
              {demo && hint.level === 3 ? <p className="locked"><Icon name="lock" size={15} />第 4 级需由服务端策略开放</p>
                : hint.level !== 4 && !hintReason && <button className="button hint-next" disabled={!current || !!operation} onClick={nextHint}>
                  {operation === 'hint' ? '获取提示中' : `展开第 ${hint.level + 1} 级提示`}<Icon name="arrow" size={15} /></button>}
            </div>
            <div className="diagnostic-block sharing">
              {shared ? <button className="button" disabled={!!operation} onClick={() => changeShare(result.id, false)}>撤销分享</button>
                : <button className="button" disabled={!current || !!operation || confirmShare} onClick={() => setConfirmShare(true)}>分享诊断摘要</button>}
              {confirmShare && <div className="share-confirm">
                <strong>教师可见内容</strong><p>{toTeacherSummary(result).title} · {toTeacherSummary(result).concept}</p>
                <p>{toTeacherSummary(result).summary}</p><small>仅授权题目、概念、结论与复核状态。源代码、解释和学习记忆保持私有。</small>
                <div><button className="button small primary" disabled={!!operation} onClick={() => changeShare(result.id, true)}>确认分享</button>
                  <button className="button small" disabled={!!operation} onClick={() => setConfirmShare(false)}>取消</button></div>
              </div>}
            </div>
          </div>
        </> : <div className="analysis-empty">
          <div className="empty-intro">
            <span className="empty-icon"><Icon name="locate" size={26} /></span>
            <h3>{busy ? '等待诊断返回' : phase === 'failure' || phase === 'timeout' ? '本次未返回结果' : '提交代码后查看诊断'}</h3>
            <p>{busy ? (phase === 'submitting' ? '正在发送当前草稿。' : '已接收提交，正在等待结果。')
              : phase === 'failure' || phase === 'timeout' ? '草稿仍在编辑区，可以调整演示情景后重试。'
                : '先看证据，再定位根因。每次只展开一级提示。'}</p>
          </div>
          <ol className="empty-steps">
            <li><span className="mini-icon"><Icon name="evidence" size={17} /></span><div><strong>编译反馈</strong><small>查看原始证据与来源</small></div><b>01</b></li>
            <li><span className="mini-icon"><Icon name="concept" size={17} /></span><div><strong>概念诊断</strong><small>定位错误行和对应概念</small></div><b>02</b></li>
            <li><span className="mini-icon"><Icon name="hint" size={17} /></span><div><strong>逐级提示</strong><small>带着问题回到代码</small></div><b>03</b></li>
          </ol>
        </div>}
      </section>
    </div>
    <details className="shares-history">
      <summary>管理已授权的摘要 <span>{activeShares.length}</span></summary>
      {activeShares.length ? <ul>{activeShares.map(item => <li key={item.id}><div><strong>{item.title}</strong><p>{item.summary}</p></div>
        <button className="button small" disabled={busy || !!operation} onClick={() => changeShare(item.id, false)}>撤回这条授权</button></li>)}</ul>
        : <p>当前没有已授权摘要。</p>}
    </details>
  </>
}

function PanelHead({ icon, title, id, end }: { icon: string; title: string; id: string; end?: React.ReactNode }) {
  return <header className="panel-head"><div><Icon name={icon} size={18} /><h2 id={id}>{title}</h2></div>{end}</header>
}
