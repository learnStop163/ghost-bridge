import test from 'node:test'
import assert from 'node:assert/strict'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { loadEvalChain } from './helpers/load-eval-chain.js'

test('eval_script advertises an optional boolean userGesture with a false default', async () => {
  const { tools } = await loadEvalChain().listTools()
  const { inputSchema } = tools.find(tool => tool.name === 'eval_script')
  assert.equal(inputSchema.properties.userGesture.type, 'boolean')
  assert.equal(inputSchema.properties.userGesture.default, false)
  const validate = new AjvJsonSchemaValidator().getValidator(inputSchema)
  for (const args of [{}, { userGesture: false }, { userGesture: true }]) {
    assert.equal(validate({ code: '1', ...args }).valid, true)
  }
  assert.equal(validate({ code: '1', userGesture: 'true' }).valid, false)
})

for (const [label, gestureArgs, expected] of [
  ['omitted', {}, false],
  ['false', { userGesture: false }, false],
  ['true', { userGesture: true }, true],
]) {
  test(`eval_script forwards userGesture=${label} through the server and extension to CDP`, async () => {
    const env = loadEvalChain()
    await env.callTool('bind_tab', { name: 'app', tabId: 1 })
    const code = 'Boolean(window.open("https://example.com", "_blank"))'
    const result = await env.callTool('eval_script', { target: 'app', code, timeoutMs: 750, ...gestureArgs })
    assert.equal(result.content[0].text, 'true')
    const evaluations = env.calls.filter(call => call.method === 'Runtime.evaluate')
    assert.equal(evaluations.length, 1)
    const { target, params } = evaluations[0]
    assert.equal(target.tabId, 1)
    assert.equal(params.expression, code)
    assert.equal(params.userGesture, expected)
    assert.equal(params.awaitPromise, true)
    assert.equal(params.timeout, 750)
    assert.equal(params.returnByValue, true)
  })
}

test('enabling a gesture preserves awaitPromise=false and page exception reporting', async () => {
  const env = loadEvalChain({ sendCommand: async (_target, method, params) => {
    if (method !== 'Runtime.evaluate') return {}
    assert.equal(params.userGesture, true)
    assert.equal(params.awaitPromise, false)
    return { exceptionDetails: { exception: { description: 'Error: popup test failure' } } }
  } })
  const result = await env.callTool('eval_script', {
    code: 'throw new Error("popup test failure")', userGesture: true, awaitPromise: false,
  })
  assert.match(result.content[0].text, /Error: popup test failure/)
})
