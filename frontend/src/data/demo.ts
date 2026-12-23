import seed from './generated/seed.json' with { type: 'json' }
import { resolveHint, summarizeSamples, toTeacherSummary, validateResult } from './policy.ts'
import type { Concept, Learning, LearningService, TeacherRecord } from './types.ts'

const lesson = seed.lesson
export const example = lesson.verification.snippet
export const approvedConcepts: readonly Concept[] = seed.concepts
export const lessonTitle = approvedConcepts.find(item => item.id === lesson.root_concept_id)!.title
export const lessonConcepts = [lesson.root_concept_id, ...lesson.related_concept_ids]
export const seedReference = lesson.source.references[0]
export const seedToolchain = lesson.verification.toolchain_version

type Store = Pick<Storage, 'getItem' | 'setItem'>
type DemoState = Learning & { shared: TeacherRecord[]; reviewed: string[] }
const stateKey = 'knowbound.demo.learning.v1'
export const draftKey = 'knowbound.demo.draft.v1'
const fresh = (): DemoState => ({ pending: [], saved: [], shared: [], reviewed: [] })

export function browserStore(): Store | undefined {
  try { return globalThis.localStorage } catch { return undefined }
}

export function readDraft(store = browserStore()) {
  try { return store?.getItem(draftKey) ?? example } catch { return example }
}

export function saveDraft(code: string, store = browserStore()): boolean {
  try {
    if (!store) return false
    store.setItem(draftKey, code)
    return true
  } catch { return false }
}

export function createDemo(store?: Store, delay = 420): LearningService {
  let state = fresh()
  try {
    const raw = JSON.parse(store?.getItem(stateKey) ?? 'null') as DemoState | null
    if (raw && [raw.pending, raw.saved, raw.shared, raw.reviewed].every(Array.isArray)) state = raw
  } catch { /* An unreadable local record does not prevent the demo from starting. */ }
  function persist(next: DemoState) {
    store?.setItem(stateKey, JSON.stringify(next))
    state = next
  }
  const wait = (ms: number) => ms ? new Promise<void>(done => setTimeout(done, ms)) : Promise.resolve()
  const id = () => globalThis.crypto.randomUUID()
  const unavailable = '本地只能重放原始种子课例。修改后的代码需由仓颉执行器验证。'
  const baseline = (source: string) => source.replace(/\r\n/g, '\n').trimEnd()
  const assignment: TeacherRecord = {
    id: 'example-assignment', kind: 'assignment', title: '作业 02 · 模式匹配',
    concept: lessonTitle, summary: lesson.explanation, review: 'pending',
  }
  function revokeSharing(id: string) {
    persist({ ...state, shared: state.shared.filter(item => item.id !== id), reviewed: state.reviewed.filter(item => item !== id) })
  }
  return {
    mode: 'demo',
    async diagnose(code, scenario, onAccepted) {
      if (!code.trim()) throw new Error('请输入仓颉代码。')
      await wait(delay / 3)
      onAccepted()
      await wait(delay)
      if (scenario === 'failure') throw Object.assign(new Error('模拟诊断失败。草稿已保留，请重试。'), { name: 'ServiceError' })
      if (scenario === 'timeout') {
        await wait(delay)
        throw Object.assign(new Error('模拟诊断超时。草稿已保留，请重试。'), { name: 'TimeoutError' })
      }
      const exact = baseline(code) === baseline(example)
      return validateResult({
        id: id(), mode: 'demo',
        compiler: exact ? { kind: 'historical', output: lesson.verification.observed, toolchain: seedToolchain }
          : { kind: 'unavailable', reason: unavailable },
        diagnosis: {
          category: 'conceptual',
          locations: exact ? [{ start_line: 4, end_line: 7 }] : [],
          concept_ids: exact ? lessonConcepts.filter(id => approvedConcepts.some(c => c.id === id)) : [],
          root_cause: exact ? lesson.explanation : '修改稿缺少执行证据，目前无法判断是否仍有概念误区。',
          evidence: exact ? [`课程种子 · ${lesson.id}`, `往期实验 · ${seedReference}`] : ['修改稿 · 未执行编译'],
          confidence: exact ? .82 : 0,
          recommended_hint_level: 1,
          hint_text: exact ? lesson.hints.find(hint => hint.level === 1)!.outline : '先核对 enum 的构造器与每个 case 的覆盖范围，等待实际编译证据。',
          requires_teacher_review: !exact,
        },
      }, 'demo')
    },
    async hint(result, current) {
      if (result.compiler.kind !== 'historical') return { level: null, reason: '目前没有足够证据提供下一级提示。' }
      if (current >= 3) return { level: null, reason: '第 4 级需由服务端策略开放' }
      const next = (current === 1 ? 2 : 3)
      if (!resolveHint(current, next, false)) throw new Error('提示顺序无效')
      return { level: next, text: lesson.hints.find(h => h.level === next)!.outline, level4Granted: false }
    },
    async reflect(result, note) {
      const text = note.trim()
      if (!text || text.length > 600) throw new Error('请输入 1 到 600 字的理解。')
      if (result.compiler.kind !== 'historical' || result.diagnosis.requires_teacher_review) return null
      const entry = { id: id(), conceptId: lesson.root_concept_id, note: text }
      persist({ ...state, pending: [entry, ...state.pending] })
      return entry
    },
    learning: () => structuredClone({ pending: state.pending, saved: state.saved }),
    async updateMemory(id, action) {
      const pending = state.pending.find(item => item.id === id)
      const saved = state.saved.find(item => item.id === id)
      if (action.kind === 'accept' && pending) {
        persist({ ...state, pending: state.pending.filter(item => item.id !== id), saved: [pending, ...state.saved] })
      } else if (action.kind === 'reject' && pending) {
        persist({ ...state, pending: state.pending.filter(item => item.id !== id) })
      } else if (action.kind === 'delete' && saved) {
        persist({ ...state, saved: state.saved.filter(item => item.id !== id) })
      } else if (action.kind === 'correct' && (pending || saved)) {
        const note = action.note.trim()
        if (!note || note.length > 600) throw new Error('请输入 1 到 600 字的纠正内容。')
        const field = pending ? 'pending' : 'saved'
        persist({ ...state, [field]: state[field].map(item => item.id === id ? { ...item, note } : item) })
      } else throw new Error('这条记录已变更，请重新打开学习记忆。')
    },
    isShared: id => state.shared.some(item => item.id === id),
    async setSharing(result, shared) {
      if (!shared) return revokeSharing(result.id)
      const remaining = state.shared.filter(item => item.id !== result.id)
      persist({
        ...state,
        shared: [state.shared.find(item => item.id === result.id) ?? toTeacherSummary(result), ...remaining],
      })
    },
    sharedSummaries: () => structuredClone(state.shared),
    async revokeSharing(id) { revokeSharing(id) },
    teacher: () => ({
      records: [assignment, ...state.shared].map(item => ({ ...item, review: state.reviewed.includes(item.id) ? 'reviewed' : 'pending' })),
      stats: [
        summarizeSamples({ topic: lessonTitle, sample: 12, count: 7 }),
        summarizeSamples({ topic: approvedConcepts.find(item => item.id === 'cj.pattern-match.wildcard')!.title, sample: 4, count: 2 }),
      ],
    }),
    async review(recordId) {
      if (recordId !== assignment.id && !state.shared.some(item => item.id === recordId)) throw new Error('这条摘要已不可访问。')
      persist({ ...state, reviewed: [...new Set([...state.reviewed, recordId])] })
    },
  }
}
