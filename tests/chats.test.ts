import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  completeTurn,
  draft,
  newChat,
  parseChat,
  recent,
  resolveReview,
  reviewCurrent,
} from '../src/chats'
import { starter, type Change } from '../src/model'

const user = { from: 'you' as const, text: 'What could I try?', at: Date.now() }

test('history includes up to twelve complete exchanges, never drafts or rollback data', () => {
  const data = starter()
  let chat = newChat()
  for (let n = 1; n <= 18; n++) {
    chat = completeTurn(
      chat,
      { ...user, text: 'question ' + n },
      { message: 'answer ' + n, creates: [], review: [] },
      data,
    )
  }
  const pending = draft(chat, 'private draft')
  const history = recent(pending)
  assert.equal(history.length, 24)
  assert.equal(history[0].text, 'question 7')
  assert.equal(history.at(-1)?.text, 'answer 18')
  assert(!JSON.stringify(history).includes('private draft'))
  assert.equal(pending.messages.length, 36)
  assert.deepEqual(recent(newChat()), [])
})

test('loaded proposals detect stale edits, missing tasks and goal changes, allowing unrelated work', () => {
  const data = starter()
  const [first, second, third] = data.tasks
  const date = '2033-11-17'
  const review: Change[] = [
    { type: 'save', task: { ...first, title: 'Revised title' } },
    { type: 'delete', id: second.id },
    { type: 'goal', date, text: 'Read' },
  ]
  const original = completeTurn(newChat(), user, { message: 'For review', creates: [], review }, data)
  const saved = parseChat(JSON.stringify(original), original.id)
  assert(reviewCurrent(saved, data))
  assert(!JSON.stringify(recent(saved)).includes('"base"'))
  third.notes = 'changed independently'
  assert(reviewCurrent(saved, data))
  assert(!reviewCurrent(saved, { ...data, goals: { ...data.goals, [date]: 'Write' } }))
  assert(!reviewCurrent(saved, { ...data, tasks: data.tasks.filter((t) => t.id !== second.id) }))
  assert(!reviewCurrent(saved, { ...data, tasks: data.tasks.filter((t) => t.id !== first.id) }))
  first.notes = 'updated on another machine'
  assert(!reviewCurrent(saved, data))
  const resolved = resolveReview(saved, 'discarded')
  assert(!resolved.pending)
  assert.equal(recent(resolved).at(-1)?.review?.status, 'discarded')
})

test('misidentified, damaged and inconsistent saved chats never load as actionable history', () => {
  const chat = newChat()
  assert.throws(() => parseChat(JSON.stringify(chat), newChat().id))
  assert.throws(() => parseChat('{', chat.id))
  assert.throws(() => parseChat(JSON.stringify({ ...chat, messages: [user] }), chat.id))
  assert.throws(() =>
    parseChat(
      JSON.stringify({ ...chat, pending: { base: '[]', changes: [{ type: 'delete', id: 't' }] } }),
      chat.id,
    ),
  )
})
