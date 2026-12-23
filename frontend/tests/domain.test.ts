import assert from 'node:assert/strict'
import test from 'node:test'
import { createDemo, example, approvedConcepts } from '../src/data/demo.ts'
import { resolveHint, summarizeSamples, toTeacherSummary, validateResult } from '../src/data/policy.ts'

test('seed lesson keeps provenance and excludes unreviewed concepts and level 4', async () => {
  const service = createDemo(undefined, 0)
  const result = await service.diagnose(example, 'normal', () => {})
  assert.equal(result.mode, 'demo')
  assert.equal(result.compiler.kind, 'historical')
  assert.ok(result.diagnosis.evidence.some(item => item.includes('exp:match_non_exhaustive')))
  assert.ok(approvedConcepts.every(item => item.review_status === 'approved'))
  assert.deepEqual((await service.hint(result, 1)).level, 2)
  assert.deepEqual((await service.hint(result, 2)).level, 3)
  assert.equal((await service.hint(result, 3)).level, null)
})

test('next hint must be sequential and level 4 requires explicit server grant', () => {
  assert.equal(resolveHint(1, 3, true), null)
  assert.equal(resolveHint(3, 4, false), null)
  assert.equal(resolveHint(3, 4, true), 4)
  assert.equal(resolveHint(4, 4, true), null)
})

test('editing a submission never invents fresh compiler evidence', async () => {
  const service = createDemo(undefined, 0)
  const result = await service.diagnose(example + '\n// revision', 'normal', () => {})
  assert.equal(result.compiler.kind, 'unavailable')
  assert.equal(result.diagnosis.requires_teacher_review, true)
  assert.ok(result.diagnosis.confidence <= .4)
  assert.equal((await service.hint(result, 1)).level, null)
})

test('memory must be explicitly accepted, can be corrected and can be deleted', async () => {
  const service = createDemo(undefined, 0)
  const result = await service.diagnose(example, 'normal', () => {})
  const suggestion = await service.reflect(result, '我会先枚举所有可能的构造器。')
  assert.ok(suggestion)
  assert.equal(service.learning().saved.length, 0)
  await service.updateMemory(suggestion.id, { kind: 'accept' })
  await service.updateMemory(suggestion.id, { kind: 'correct', note: '逐一核对模式覆盖' })
  assert.equal(service.learning().saved[0].note, '逐一核对模式覆盖')
  await service.updateMemory(suggestion.id, { kind: 'delete' })
  assert.deepEqual(service.learning(), { pending: [], saved: [] })
  const rejected = await service.reflect(result, '检查所有构造器')
  assert.ok(rejected)
  await service.updateMemory(rejected.id, {kind: 'reject'})
  assert.deepEqual(service.learning(), { pending: [], saved: [] })
})

test('teacher gets only official work and explicitly shared summary, with revocation', async () => {
  const service = createDemo(undefined, 0)
  const result = await service.diagnose(example, 'normal', () => {})
  await service.reflect(result, '不应分享的私人练习解释')
  assert.ok(service.teacher().records.every(item => item.kind === 'assignment'))
  await service.setSharing(result, true)
  const shared = service.teacher().records.find(item => item.kind === 'shared')
  assert.ok(shared)
  assert.deepEqual(shared, toTeacherSummary(result))
  assert.doesNotMatch(JSON.stringify(shared), /enum Color|私人练习解释/)
  await service.review(shared.id)
  assert.equal(service.teacher().records.find(item => item.id === shared.id)?.review, 'reviewed')
  await service.setSharing(result, false)
  assert.equal(service.teacher().records.some(item => item.kind === 'shared'), false)
})

test('correcting a pending suggestion keeps it pending until accepted', async () => {
  const service = createDemo(undefined, 0)
  const result = await service.diagnose(example, 'normal', () => {})
  const pending = await service.reflect(result, '先看分支。')
  assert.ok(pending)
  await service.updateMemory(pending.id, { kind: 'correct', note: '先核对全部构造器。' })
  assert.equal(service.learning().pending[0].note, '先核对全部构造器。')
  assert.equal(service.learning().saved.length, 0)
})

test('teacher small sample data is suppressed at the data boundary', () => {
  assert.deepEqual(summarizeSamples({ topic: '小样本', sample: 4, count: 3 }), { topic: '小样本', kind: 'insufficient' })
  assert.deepEqual(summarizeSamples({ topic: '可公布', sample: 5, count: 3 }), { topic: '可公布', kind: 'available', sample: 5, count: 3 })
})

test('student can revoke an earlier share after reopening the local demo', async () => {
  const records = new Map<string, string>()
  const store = { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => { records.set(key, value) } }
  const service = createDemo(store, 0)
  const result = await service.diagnose(example, 'normal', () => {})
  await service.setSharing(result, true)
  const reloaded = createDemo(store, 0)
  assert.equal(reloaded.sharedSummaries()[0].id, result.id)
  await reloaded.revokeSharing(result.id)
  assert.deepEqual(reloaded.sharedSummaries(), [])
  assert.ok(reloaded.teacher().records.every(item => item.kind === 'assignment'))
})

test('demo data cannot be presented as business API data, failures never return a result', async () => {
  const service = createDemo(undefined, 0)
  const result = await service.diagnose(example, 'normal', () => {})
  assert.equal(validateResult(result, 'demo'), result)
  assert.throws(() => validateResult(result, 'live'), /来源/)
  assert.throws(() => validateResult({ ...result, compiler: { kind: 'runner' } }, 'demo'), /来源/)
  assert.throws(() => validateResult({ ...result, diagnosis: {...result.diagnosis, recommended_hint_level: 4} }, 'demo'), /内容/)
  await assert.rejects(service.diagnose(example, 'failure', () => {}), { name: 'ServiceError' })
  await assert.rejects(service.diagnose(example, 'timeout', () => {}), { name: 'TimeoutError' })
})
