import type { HintLevel, Mode, Result, TeacherRecord, TeacherStat } from './types.ts'

export function resolveHint(current: HintLevel, returned: HintLevel, level4Granted: boolean): HintLevel | null {
  return returned === current + 1 && returned >= 2 && returned <= 4 && (returned !== 4 || level4Granted) ? returned : null
}

export function summarizeSamples({ topic, sample, count }: { topic: string; sample: number; count: number }): TeacherStat {
  return sample < 5 ? { topic, kind: 'insufficient' } : { topic, kind: 'available', sample, count }
}

export function toTeacherSummary(result: Result): TeacherRecord {
  const { diagnosis } = result
  return {
    id: result.id, kind: 'shared', title: '练习 01 · 枚举与模式匹配',
    concept: diagnosis.concept_ids.includes('cj.pattern-match.exhaustiveness') ? 'match 穷举性' : '概念待确认',
    summary: diagnosis.root_cause, review: 'pending',
  }
}

/** Validate initial results at the adapter boundary. Subsequent hints use resolveHint. */
export function validateResult(input: unknown, mode: Mode): Result {
  if (!input || typeof input !== 'object') throw new Error('诊断内容不完整')
  const r = input as Partial<Result>
  const c = r.compiler
  if (r.mode !== mode || !c || !['historical', 'unavailable', 'runner'].includes(c.kind) ||
    (mode === 'demo' && c.kind === 'runner') || (mode === 'live' && c.kind === 'historical')) {
    throw new Error('诊断或编译反馈来源不符')
  }
  if ((c.kind === 'unavailable' && typeof c.reason !== 'string') ||
      (c.kind === 'historical' && (typeof c.output !== 'string' || typeof c.toolchain !== 'string')) ||
      (c.kind === 'runner' && (typeof c.stdout !== 'string' || typeof c.stderr !== 'string' ||
        typeof c.timedOut !== 'boolean' || (c.exitCode !== null && !Number.isInteger(c.exitCode))))) {
    throw new Error('编译反馈内容不完整')
  }
  const d = r.diagnosis
  if (typeof r.id !== 'string' || !r.id || !d || !['conceptual', 'strategic', 'procedural', 'expression'].includes(d.category) ||
    !Array.isArray(d.locations) || !d.locations.every(l => l && Number.isInteger(l.start_line) && Number.isInteger(l.end_line) && l.start_line >= 1 && l.end_line >= l.start_line) ||
    !Array.isArray(d.concept_ids) || !d.concept_ids.every(id => typeof id === 'string' && id.startsWith('cj.')) ||
    typeof d.root_cause !== 'string' || !Array.isArray(d.evidence) || !d.evidence.length ||
    !d.evidence.every(e => typeof e === 'string' && e.trim()) || !Number.isFinite(d.confidence) ||
    d.confidence < 0 || d.confidence > 1 || d.recommended_hint_level !== 1 ||
    typeof d.hint_text !== 'string' || typeof d.requires_teacher_review !== 'boolean') {
    throw new Error('初始诊断内容不完整或提示顺序不符')
  }
  return r as Result
}
