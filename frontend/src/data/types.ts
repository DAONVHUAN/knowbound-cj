export type Mode = 'demo' | 'live'
export type HintLevel = 1 | 2 | 3 | 4
export type Location = { start_line: number; end_line: number }
export type Diagnosis = {
  category: 'conceptual' | 'strategic' | 'procedural' | 'expression'
  locations: Location[]
  concept_ids: string[]
  root_cause: string
  evidence: string[]
  confidence: number
  recommended_hint_level: HintLevel
  hint_text: string
  requires_teacher_review: boolean
}
export type Compiler =
  | { kind: 'historical'; output: string; toolchain: string }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'runner'; stdout: string; stderr: string; exitCode: number | null; timedOut: boolean }
export type Result = { id: string; mode: Mode; diagnosis: Diagnosis; compiler: Compiler }
export type HintResponse = { level: HintLevel; text: string; level4Granted: boolean } | { level: null; reason: string }
export type Scenario = 'normal' | 'failure' | 'timeout'
export type Memory = { id: string; conceptId: string; note: string }
export type Learning = { pending: Memory[]; saved: Memory[] }
export type MemoryAction = { kind: 'accept' | 'reject' | 'delete' } | { kind: 'correct'; note: string }
export type TeacherRecord = {
  id: string; kind: 'assignment' | 'shared'; title: string; concept: string;
  summary: string; review: 'pending' | 'reviewed'
}
export type TeacherStat = { topic: string; kind: 'insufficient' } | { topic: string; kind: 'available'; sample: number; count: number }
export type TeacherData = { records: TeacherRecord[]; stats: TeacherStat[] }
export type Source = { kind: string; references: string[]; toolchain_version: string; verification_status: string }
export type Concept = { id: string; title: string; summary: string; topic: string; review_status: string; source: Source }
export interface LearningService {
  readonly mode: Mode
  diagnose(code: string, scenario: Scenario, onAccepted: () => void): Promise<Result>
  hint(result: Result, current: HintLevel): Promise<HintResponse>
  reflect(result: Result, note: string): Promise<Memory | null>
  learning(): Learning
  updateMemory(id: string, action: MemoryAction): Promise<void>
  isShared(id: string): boolean
  setSharing(result: Result, shared: boolean): Promise<void>
  sharedSummaries(): TeacherRecord[]
  revokeSharing(id: string): Promise<void>
  teacher(): TeacherData
  review(id: string): Promise<void>
}
