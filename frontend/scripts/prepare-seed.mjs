import { mkdir, readFile, writeFile } from 'node:fs/promises'

const read = async name => JSON.parse(await readFile(new URL(`../../data/course_seed/${name}.json`, import.meta.url), 'utf8'))
const { concepts } = await read('cangjie_concepts')
const { misconceptions } = await read('cangjie_misconceptions')
const approved = concepts.filter(concept => concept.review_status === 'approved')
const lesson = misconceptions.find(item => item.id === 'cj.misconception.match-non-exhaustive')
if (lesson?.review_status !== 'approved' || !approved.some(concept => concept.id === lesson.root_concept_id)) {
  throw new Error('演示课例需要已通过种子实验审核的误区和根概念。')
}
const { id, title, root_concept_id, related_concept_ids, explanation, source, verification } = lesson
const hints = lesson.hint_ladder.filter(item => [1, 2, 3].includes(item.level))
if (hints.length !== 3 || ![1, 2, 3].every(level => hints.some(item => item.level === level))) {
  throw new Error('演示课例缺少前三级提示。')
}
const data = { concepts: approved, lesson: { id, title, root_concept_id, related_concept_ids, explanation, source, verification, hints } }
const path = new URL('../src/data/generated/', import.meta.url)
await mkdir(path, { recursive: true })
await writeFile(new URL('seed.json', path), JSON.stringify(data))
