import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { boundedOut, clampNumber, out } from '../../src/bridge-utils.js'
import { DISPATCH_ACTION_TOOL } from '../../src/tool-schemas.js'

// Execute the real MCP handlers and extension worker, replacing only transport
// and browser APIs. This catches a parameter dropped anywhere before CDP.
export function loadEvalChain({ sendCommand, tabs } = {}) {
  const calls = []
  const responses = new Map()
  const event = { addListener() {} }
  const tab = { id: 1, url: 'https://example.com', title: 'Example', active: true, windowId: 1, index: 0 }
  const chrome = {
    debugger: {
      onEvent: event, onDetach: event,
      async attach() {},
      async detach() {},
      async sendCommand(target, method, params) {
        calls.push({ target, method, params })
        if (sendCommand) return sendCommand(target, method, params)
        return method === 'Runtime.evaluate' ? { result: { value: true } } : {}
      },
    },
    tabs: {
      onUpdated: event, onActivated: event, onRemoved: event,
      async get(id) { assert.equal(id, tab.id); return tab },
      async query() { return [tab] },
      ...tabs,
    },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    runtime: {
      onMessage: event, onStartup: event, onInstalled: event,
      async sendMessage(message) {
        if (message.type === 'send') responses.set(message.data.id, message.data)
      },
    },
    storage: { local: { async get() { return {} } } },
    alarms: { create() {}, onAlarm: event },
    idle: { onStateChanged: event },
  }
  const background = vm.createContext({ chrome, setTimeout, clearTimeout, performance, console: { log() {} } })
  background.self = background
  const runFile = name => vm.runInContext(
    fs.readFileSync(new URL(`../../extension/${name}`, import.meta.url), 'utf8'), background, { filename: name }
  )
  background.importScripts = (...names) => names.forEach(runFile)
  runFile('background.js')
  vm.runInContext('state.enabled = true', background)

  const handlers = new Map()
  let nextId = 0
  const serverContext = vm.createContext({
    server: { setRequestHandler: (schema, handler) => handlers.set(schema, handler) },
    ListToolsRequestSchema: 'list', CallToolRequestSchema: 'call',
    DISPATCH_ACTION_TOOL, boundedOut, clampNumber, out,
    async askChrome(command, params = {}) {
      const id = String(++nextId)
      await background.handleCommand({ id, command, params, clientId: 'test', token: 'ghost-bridge-local' })
      const response = responses.get(id)
      assert.ok(response, `Missing extension response for ${command}`)
      responses.delete(id)
      if (response.error) throw new Error(response.error)
      return response.result
    },
  })
  const source = fs.readFileSync(new URL('../../src/server.js', import.meta.url), 'utf8')
  const helpersStart = source.indexOf('function truncateUrl(')
  const helpersEnd = source.indexOf('const server = new Server(')
  const handlersStart = source.indexOf('server.setRequestHandler(ListToolsRequestSchema')
  const handlersEnd = source.indexOf('// stdio MCP 服务')
  assert.ok(helpersStart >= 0 && helpersEnd > helpersStart && handlersStart > helpersEnd && handlersEnd > handlersStart)
  vm.runInContext(source.slice(helpersStart, helpersEnd) + source.slice(handlersStart, handlersEnd), serverContext)

  return {
    calls,
    listTools: () => handlers.get('list')(),
    callTool: (name, args = {}) => handlers.get('call')({ params: { name, arguments: args } }),
  }
}
