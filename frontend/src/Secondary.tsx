import { useEffect, useId, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Concept, Learning, LearningService, Memory as MemoryItem, MemoryAction, TeacherRecord, TeacherStat } from './data/types'
import { lessonConcepts, lessonTitle } from './data/demo.ts'
import './secondary.css'

const TOPIC_LABELS: Record<string, string> = {
  basics_control_flow: '基础与控制流',
  functions_lambdas_closures: '函数、Lambda 与闭包',
  class_struct_semantics: '类与结构体语义',
  interface_extension: '接口与扩展',
  enum_match: '枚举与模式匹配',
  option_exceptions: 'Option 与异常',
  generics_where: '泛型与 where 约束',
  concurrency_spawn_future: '并发与 Future',
  packages_build_tools: '包与构建工具',
}

const DEFAULT_SUGGESTION = '先列出该主题涉及的全部情形与构造器，再对比默认行为与显式写法，最后逐一校验全部输入与边界值。'

const TOPIC_SUGGESTIONS: Record<string, string> = {
  basics_control_flow: '先校验全部输入与边界值，再对比 let 与 var 的默认选择，用最小示例说明条件必须是 Bool。',
  functions_lambdas_closures: '先对比默认捕获方式与显式参数写法，再演示 Lambda 与命名参数的默认行为，并逐一校验空输入。',
  class_struct_semantics: '先对比 struct 与 class 的默认复制与引用行为，再用 mut 与 let 的反例检查可变性边界。',
  interface_extension: '先列出接口的全部抽象成员并逐项核对实现，再对比直接扩展与接口扩展的适用边界。',
  enum_match: '从列出 enum 的全部构造器开始，逐个核对 match 分支与通配符兜底，再对比默认分支与显式分支的差别。',
  option_exceptions: '先列出可能失败的输入并逐一校验，再对比 Option 返回值与 try/catch 的默认处理路径。',
  generics_where: '先写出泛型参数的调用示例，再对比有约束与无约束时的默认可用操作，逐项校验类型参数。',
  concurrency_spawn_future: '先列出共享状态与阻塞点，再对比串行与并发取结果的默认差异，检查异常是否经 get 传播。',
  packages_build_tools: '先核对包声明与目录路径，再对比 cjc 单文件编译与 cjpm 项目构建的默认产物，逐项校验命令参数。',
}

function topicLabel(topic: string): string {
  return TOPIC_LABELS[topic] ?? topic
}

function suggestionFor(topic: string): string {
  if (topic === lessonTitle) return TOPIC_SUGGESTIONS.enum_match
  if (topic.includes('通配')) return '用同一组枚举输入比较显式分支和通配分支，讨论哪种写法能让遗漏的分支更容易被发现。'
  return TOPIC_SUGGESTIONS[topic] ?? DEFAULT_SUGGESTION
}

function readLearning(service: LearningService): Learning {
  const current = service.learning()
  return { pending: [...current.pending], saved: [...current.saved] }
}

function readTeacher(service: LearningService) {
  const current = service.teacher()
  return { records: [...current.records], stats: [...current.stats] }
}

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message ? `${fallback} ${caught.message}` : fallback
}

function recordKindLabel(record: TeacherRecord): string {
  return record.kind === 'shared' ? '学生授权摘要' : '正式作业'
}

export function MemoryPage({ service, concepts, initialQuery = '' }: { service: LearningService; concepts: readonly Concept[]; initialQuery?: string }) {
  const [learning, setLearning] = useState<Learning>(() => readLearning(service))
  const [query, setQuery] = useState(initialQuery)
  const [editing, setEditing] = useState<{ id: string; draft: string } | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  useEffect(() => {
    setLearning(readLearning(service))
  }, [service])

  const approvedConcepts = useMemo(
    () => concepts.filter(concept => concept.review_status === 'approved'),
    [concepts],
  )

  const conceptById = useMemo(
    () => new Map(concepts.map(concept => [concept.id, concept])),
    [concepts],
  )

  const normalizedQuery = query.trim().toLowerCase()

  const visibleConcepts = useMemo(() => {
    if (!normalizedQuery) return approvedConcepts
    return approvedConcepts.filter(concept => {
      const haystack = [concept.title, concept.summary, concept.topic, topicLabel(concept.topic), concept.id]
      return haystack.some(value => value.toLowerCase().includes(normalizedQuery))
    })
  }, [approvedConcepts, normalizedQuery])

  async function runMemoryAction(id: string, action: MemoryAction, message: string) {
    setBusyId(id)
    setError('')
    setFeedback('')
    try {
      await service.updateMemory(id, action)
      setLearning(readLearning(service))
      setEditing(null)
      setConfirmDeleteId(null)
      setFeedback(message)
    } catch (caught) {
      setLearning(readLearning(service))
      setError(errorMessage(caught, '操作未完成，请稍后重试。'))
    } finally {
      setBusyId(null)
    }
  }

  function beginEdit(memory: MemoryItem) {
    setConfirmDeleteId(null)
    setError('')
    setEditing({ id: memory.id, draft: memory.note })
  }

  function submitEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const note = editing?.draft.trim() ?? ''
    if (!note) {
      setError('纠正内容不能为空，请写下一句可执行的提醒。')
      return
    }
    void runMemoryAction(id, { kind: 'correct', note }, '已保存纠正。')
  }

  function conceptTitle(conceptId: string): string {
    return conceptById.get(conceptId)?.title ?? conceptId
  }

  function renderMemoryCard(memory: MemoryItem, tone: 'pending' | 'saved') {
    const isEditing = editing?.id === memory.id
    const isConfirming = confirmDeleteId === memory.id
    const busy = busyId !== null
    const working = busyId === memory.id
    const editId = `${uid}-edit-${memory.id}`

    const editForm = (
      <form className="memory-form" onSubmit={event => submitEdit(event, memory.id)}>
        <label className="field-label" htmlFor={editId}>纠正学习记忆</label>
        <textarea
          id={editId}
          className="edit-area"
          rows={3}
          maxLength={600}
          value={editing?.draft ?? ''}
          disabled={busy}
          onChange={event => setEditing({ id: memory.id, draft: event.target.value })}
        />
        <p className="field-hint">保存后会替换原内容，确认措辞后再提交。</p>
        <div className="memory-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || !(editing?.draft.trim())}
          >
            保存纠正
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => setEditing(null)}
          >
            取消
          </button>
        </div>
      </form>
    )

    return (
      <li key={memory.id}>
        <article
          className={`memory-card memory-card--${tone}`}
          aria-busy={working}
        >
          <div className="memory-meta">
            <span className="concept-chip">{conceptTitle(memory.conceptId)}</span>
            <span className="state-pill">{tone === 'pending' ? '待确认' : '已保存'}</span>
          </div>
          {!isEditing && <p className="memory-note">{memory.note}</p>}
          {isEditing ? editForm : tone === 'pending' ? (
            <div className="memory-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void runMemoryAction(memory.id, { kind: 'accept' }, '已接受并保存为学习记忆。')}
              >
                接受并保存
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => beginEdit(memory)}
              >
                纠正
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                disabled={busy}
                onClick={() => void runMemoryAction(memory.id, { kind: 'reject' }, '已拒绝这条建议，不会保存。')}
              >
                拒绝
              </button>
              {working && <span className="working-note">处理中…</span>}
            </div>
          ) : isConfirming ? (
            <div className="confirm-box" role="group" aria-label="删除记忆确认">
              <p>确认删除这条记忆？删除后无法恢复。</p>
              <div className="memory-actions">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() => void runMemoryAction(memory.id, { kind: 'delete' }, '已删除这条记忆。')}
                >
                  确认删除
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={() => setConfirmDeleteId(null)}
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div className="memory-actions">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => beginEdit(memory)}
              >
                纠正
              </button>
              <button
                type="button"
                className="btn btn-quiet btn-danger-text"
                disabled={busy}
                onClick={() => {
                  setEditing(null)
                  setConfirmDeleteId(memory.id)
                }}
              >
                删除记忆
              </button>
              {working && <span className="working-note">处理中…</span>}
            </div>
          )}
        </article>
      </li>
    )
  }

  return (
    <section className="secondary memory-page" aria-labelledby={`${uid}-memory-heading`}>
      <header className="sec-head">
        <div>
          <p className="sec-kicker">学生端 · 学习档案</p>
          <h1 id={`${uid}-memory-heading`}>学习记忆</h1>
          <p className="sec-lede">
            回看诊断后的反思，决定哪些内容值得记住。用课程概念列表找到下一次复习的切入点。
          </p>
        </div>
        <div className="demo-card" role="note" aria-label="演示存储说明">
          <strong>本地演示存储，真实后端未接入</strong>
          <p>
            待确认建议与已保存记忆只保存在当前浏览器，不会同步到其他设备。真实账号与云端存储服务尚未接入，清除浏览器数据后无法恢复。
          </p>
        </div>
      </header>

      {error && <p className="sec-alert" role="alert">{error}</p>}
      {feedback && <p className="sec-status" role="status">{feedback}</p>}

      <div className="sec-grid">
        <div className="sec-col">
          <section className="panel" aria-labelledby={`${uid}-pending-heading`}>
            <div className="panel-head">
              <h2 id={`${uid}-pending-heading`}>待确认建议</h2>
              <span className="count-pill">{learning.pending.length} 条</span>
            </div>
            <p className="panel-desc">来自诊断后的反思。接受后才会进入已保存记忆，也可以先纠正措辞或拒绝。</p>
            {learning.pending.length === 0 ? (
              <div className="empty-wrap">
                <p className="empty-state">暂无待确认建议</p>
                <p className="empty-hint">在诊断工作台提交反思后，新的建议会出现在这里。</p>
              </div>
            ) : (
              <ul className="memory-list">
                {learning.pending.map(memory => renderMemoryCard(memory, 'pending'))}
              </ul>
            )}
          </section>

          <section className="panel" aria-labelledby={`${uid}-saved-heading`}>
            <div className="panel-head">
              <h2 id={`${uid}-saved-heading`}>已保存记忆</h2>
              <span className="count-pill">{learning.saved.length} 条</span>
            </div>
            <p className="panel-desc">这些内容由你明确保存。可以继续纠正，也可以在内联确认后删除。</p>
            {learning.saved.length === 0 ? (
              <div className="empty-wrap">
                <p className="empty-state">暂无已保存记忆</p>
                <p className="empty-hint">接受待确认建议后，学习记忆会保存在这里。</p>
              </div>
            ) : (
              <ul className="memory-list">
                {learning.saved.map(memory => renderMemoryCard(memory, 'saved'))}
              </ul>
            )}
          </section>
        </div>

        <section className="panel concepts-panel" aria-labelledby={`${uid}-concepts-heading`}>
          <div className="panel-head">
            <h2 id={`${uid}-concepts-heading`}>已审核课程概念</h2>
            <span className="count-pill">{approvedConcepts.length} 个</span>
          </div>
          <p className="panel-desc">仅列出课程种子中审核状态为 approved 的概念，支持按标题、摘要或主题检索。</p>

          <div className="concept-search">
            <label className="search-label" htmlFor={`${uid}-concept-search`}>搜索已审核概念</label>
            <input
              id={`${uid}-concept-search`}
              className="search-input"
              type="search"
              value={query}
              placeholder="输入标题、摘要或主题关键词"
              autoComplete="off"
              onChange={event => setQuery(event.target.value)}
            />
          </div>

          <p className="result-meta">显示 {visibleConcepts.length} / {approvedConcepts.length} 个概念</p>

          {visibleConcepts.length === 0 ? (
            <p className="empty-state">没有匹配的已审核概念，请换一个关键词。</p>
          ) : (
            <ul className="concept-list">
              {visibleConcepts.map(concept => (
                <li key={concept.id} className="concept-item">
                  <div className="concept-top">
                    <h3 className="concept-title">{concept.title}</h3>
                    <span className="topic-tag">{topicLabel(concept.topic)}</span>
                  </div>
                  <p className="concept-summary">{concept.summary}</p>
                  <div className="concept-foot">
                    <span className="concept-status">{concept.source.verification_status === 'experiment_verified' ? '种子实验已复现' : '课程种子'}</span>
                    <span className="topic-tag">{learning.saved.some(item => item.conceptId === concept.id) ? '有学习记忆'
                      : learning.pending.some(item => item.conceptId === concept.id) ? '有待确认建议' : '暂无学习记录'}</span>
                    {lessonConcepts.includes(concept.id) && <a
                      className="concept-link"
                      href="#lab"
                    >
                      练习 01
                    </a>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  )
}

type AvailableStat = Extract<TeacherStat, { kind: 'available' }>

export function TeacherPage({ service }: { service: LearningService }) {
  const [data, setData] = useState(() => readTeacher(service))
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  useEffect(() => {
    setData(readTeacher(service))
  }, [service])

  const publishedStats = data.stats.filter(
    (stat): stat is AvailableStat => stat.kind === 'available' && stat.sample >= 5,
  )

  const suppressedStats = data.stats.filter(
    stat => stat.kind === 'insufficient' || (stat.kind === 'available' && stat.sample < 5),
  )

  const assignments = data.records.filter(record => record.kind === 'assignment')
  const sharedRecords = data.records.filter(record => record.kind === 'shared')
  const pendingCount = data.records.filter(record => record.review === 'pending').length
  const topics = Array.from(new Set(data.stats.map(stat => stat.topic)))

  async function handleReview(id: string) {
    setBusyId(id)
    setError('')
    setFeedback('')
    try {
      await service.review(id)
      setData(readTeacher(service))
      setFeedback('已完成演示复核，状态只保存在当前浏览器。')
    } catch (caught) {
      setData(readTeacher(service))
      setError(errorMessage(caught, '复核未完成，请稍后重试。'))
    } finally {
      setBusyId(null)
    }
  }

  function renderRecordGroup(label: string, records: TeacherRecord[], emptyText: string) {
    return (
      <div className="teacher-group" key={label}>
        <div className="group-head">
          <h3>{label}</h3>
          <span className="count-pill">{records.length} 条</span>
        </div>
        {records.length === 0 ? (
          <p className="empty-state">{emptyText}</p>
        ) : (
          <ul className="record-list">
            {records.map(record => {
              const kindLabel = recordKindLabel(record)
              const showTitle = record.title.trim() !== '' && record.title !== kindLabel
              const buttonLabel = showTitle ? `复核 ${kindLabel} ${record.title}` : `复核 ${kindLabel}`
              const working = busyId === record.id
              return (
                <li key={record.id}>
                  <article
                    className={`record-row record-row--${record.review}`}
                    aria-busy={working}
                  >
                    <div className="record-head">
                      {showTitle && <h4 className="record-title">{record.title}</h4>}
                      <span className="concept-chip">{record.concept}</span>
                    </div>
                    {record.summary.trim() !== '' && (
                      <p className="record-summary">{record.summary}</p>
                    )}
                    <div className="record-foot">
                      {record.review === 'pending' ? (
                        <>
                          <span className="status-pill status-pending">待复核</span>
                          <button
                            type="button"
                            className="btn btn-primary"
                            aria-label={buttonLabel}
                            disabled={busyId !== null}
                            onClick={() => void handleReview(record.id)}
                          >
                            {working ? '复核中…' : '复核'}
                          </button>
                        </>
                      ) : (
                        <span className="status-pill status-done">已复核（演示）</span>
                      )}
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    )
  }

  return (
    <section className="secondary teacher-page" aria-labelledby={`${uid}-teacher-heading`}>
      <header className="sec-head">
        <div>
          <p className="sec-kicker">教师端 · 教学复核</p>
          <h1 id={`${uid}-teacher-heading`}>教师工作台</h1>
          <p className="sec-lede">
            查看正式作业与经学生授权的诊断摘要，完成演示复核，并参考匿名聚合统计安排课堂讲评。
          </p>
        </div>
        <div className="demo-card" role="note" aria-label="演示身份说明">
          <strong>演示身份 · 教师</strong>
          <p>
            角色切换只用于演示，未接入认证或权限控制。班级统计为虚构数据，授权与复核状态仅保存在此浏览器。
          </p>
        </div>
      </header>

      <div className="scope-strip" role="note" aria-label="可见范围与统计口径">
        <div className="scope-item">
          <h2>可见范围</h2>
          <p>只展示正式作业与经学生明确授权的诊断摘要，不包含私人练习、未授权的反思或原始代码。</p>
        </div>
        <div className="scope-item">
          <h2>统计口径</h2>
          <p>按主题匿名聚合。每个主题样本少于 5 份时统一显示“样本不足”，不展示任何计数。</p>
        </div>
      </div>

      {error && <p className="sec-alert" role="alert">{error}</p>}
      {feedback && <p className="sec-status" role="status">{feedback}</p>}

      <div className="sec-grid teacher-grid">
        <div className="teacher-main">
          <section className="panel records-panel" aria-labelledby={`${uid}-records-heading`}>
            <div className="panel-head">
              <h2 id={`${uid}-records-heading`}>复核队列</h2>
              <span className="count-pill">待复核 {pendingCount} 条</span>
            </div>
            <p className="panel-desc">从题目与概念摘要开始复核，完成后会更新记录状态。</p>
            {renderRecordGroup('正式作业', assignments, '暂无正式作业记录。')}
            {sharedRecords.length > 0 && renderRecordGroup('学生授权摘要', sharedRecords, '暂无学生授权的诊断摘要。')}
          </section>
        </div>

        <aside className="teacher-side">
          <section className="panel" aria-labelledby={`${uid}-stats-heading`}>
            <div className="panel-head">
              <h2 id={`${uid}-stats-heading`}>班级共性误区</h2>
              <span className="count-pill">{publishedStats.length} 个主题可公布</span>
            </div>
            <p className="panel-desc">匿名统计 · 以下样本为演示虚构数据，可用于理解面板读法。</p>
            {publishedStats.length > 0 ? (
              <ul className="stat-list">
                {publishedStats.map((stat, index) => (
                  <li className="stat-row" key={`${stat.topic}-${index}`}>
                    <div className="stat-topic">
                      <strong>{topicLabel(stat.topic)}</strong>
                      <span className="stat-code">{stat.topic}</span>
                    </div>
                    <dl className="stat-metrics">
                      <div className="metric">
                        <dt>样本量</dt>
                        <dd>{stat.sample}</dd>
                      </div>
                      <div className="metric">
                        <dt>误区记录</dt>
                        <dd>{stat.count}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">暂无达到样本门槛的可公布统计</p>
            )}
            {suppressedStats.length > 0 && (
              <div className="suppressed-note" role="note">
                <span className="badge-muted">样本不足</span>
                <p>以下主题的样本少于 5 份，已隐藏全部计数。{suppressedStats.map(stat => topicLabel(stat.topic)).join('、')}</p>
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby={`${uid}-recs-heading`}>
            <div className="panel-head">
              <h2 id={`${uid}-recs-heading`}>教学建议</h2>
              <span className="count-pill">{topics.length} 个主题</span>
            </div>
            <p className="panel-desc">按课程主题安排讲评。这里的建议用于演示课堂动作。</p>
            {topics.length > 0 ? (
              <>
                <ul className="rec-list">
                  {topics.map(topic => (
                    <li className="rec-item" key={topic}>
                      <p className="rec-topic">{topicLabel(topic)}</p>
                      <p className="rec-text">{suggestionFor(topic)}</p>
                    </li>
                  ))}
                </ul>
                <div className="pattern-box">
                  <h3>讲评动作参考</h3>
                  <ol>
                    <li>从列出 enum 的全部构造器或当前主题的全部情形开始。</li>
                    <li>对比默认行为与显式写法，例如默认分支、默认参数与默认处理路径。</li>
                    <li>逐一校验全部输入与边界值，再让学生改写最小示例。</li>
                  </ol>
                </div>
              </>
            ) : (
              <p className="empty-state">当前没有提供主题，暂不生成教学建议</p>
            )}
          </section>
        </aside>
      </div>
    </section>
  )
}
