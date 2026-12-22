const assert = require('assert')
const fs = require('fs')
const onig = require('vscode-oniguruma')
const { INITIAL, Registry } = require('vscode-textmate')
const wxml = require('../../syntaxes/wxml.tmLanguage.json')

describe('WXML template data', () => {
  let grammar

  before(async () => {
    await onig.loadWASM(fs.readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')))
    const javascript = process.env.JS_GRAMMAR
      ? JSON.parse(fs.readFileSync(process.env.JS_GRAMMAR, 'utf8'))
      : {
          scopeName: 'source.js',
          patterns: [],
          repository: {
            expression: {
              patterns: [{ name: 'type.flowtype', begin: '(?<=^|,)\\s*\\w+\\s*:', end: '(?=,|\\))' }],
            },
          },
        }
    const grammars = { 'text.html.wxml': wxml, 'source.js': javascript }
    const registry = new Registry({
      onigLib: Promise.resolve(onig),
      loadGrammar: async scope => grammars[scope] || null,
    })
    grammar = await registry.loadGrammar(wxml.scopeName)
  })

  function tokenize(text) {
    let state = INITIAL
    return text.split('\n').flatMap(line => {
      const result = grammar.tokenizeLine(line, state)
      state = result.ruleStack
      return result.tokens.map(token => ({
        text: line.slice(token.startIndex, token.endIndex),
        scopes: token.scopes,
      }))
    })
  }

  it('closes multiline data before the following comment and template', () => {
    const tokens = tokenize(`<template
  is="card"
  data="{{
    id: 'card-' + item.id,
    title: item.title,
    active: false
  }}"
></template>
<!-- next -->
<template is="next"></template>`)
    assert(tokens.some(token => token.text === '}}' && token.scopes.includes('support.constant.handlebars.wxml')))
    assert(tokens.some(token => token.text === ' next ' && token.scopes.includes('comment.block.html')))
    assert(tokens.some(token => token.text === 'next' && token.scopes.includes('string.quoted.double.html')))
  })

  it('recognizes inline fields without treating the ternary separator as a field', () => {
    const tokens = tokenize(`<template is="card" data='{{id: item.id, ...item, title: ok ? foo : bar}}'></template>`)
    const keys = tokens.filter(token => token.scopes.includes('meta.object-literal.key.js'))
    assert.deepStrictEqual(keys.map(token => token.text), ['id', 'title'])
  })
})
