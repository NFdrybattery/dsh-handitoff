import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseInput } from '../lib/argv.js'

test('an empty line is the plain write action', () => {
  const parsed = parseInput('')
  assert.deepEqual(parsed, { subcommand: 'write', taskId: undefined, help: false })
})

test('load with an explicit task id keeps it', () => {
  const parsed = parseInput(' load 20261029-1710-keep-history')
  assert.equal(parsed.subcommand, 'load')
  assert.equal(parsed.taskId, '20261029-1710-keep-history')
  assert.equal(parsed.help, false)
})

test('list has no task id and help recognizes both forms', () => {
  assert.equal(parseInput(' list').taskId, undefined)
  assert.equal(parseInput(' help').help, true)
  assert.equal(parseInput(' --help').help, true)
})

test('the parser exposes no legacy option flags', () => {
  const parsed = parseInput(' resume --latest --wake --force --confirmed')
  assert.deepEqual(parsed, { subcommand: 'resume', taskId: undefined, help: false })
  assert.deepEqual(Object.keys(parsed).sort(), ['help', 'subcommand', 'taskId'])
})

test('the one-click client half uses only the minimal internal commands', async () => {
  const source = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.match(source, /\/handitoff finalize/, 'the one-click flow appends recent and asks for confirmation in one command')
  assert.match(source, /\/handitoff resume'/, 'the new Session resumes the newest pending task and wakes the model')
  assert.ok(!source.includes('--latest'))
  assert.ok(!source.includes('--wake'))
  assert.ok(!source.includes('--confirmed'))
  assert.ok(!source.includes('ask-supplement'))
  assert.ok(!source.includes('append-recent'))
})
