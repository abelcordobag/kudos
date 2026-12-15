import { describe, expect, it } from 'vitest'
import { DEFAULT_RECAP_MODEL, readRecapWriterSettings } from './EnvRecapWriterSettings'

describe('readRecapWriterSettings', () => {
  it('builds no writer, silently, when no provider is set', () => {
    expect(readRecapWriterSettings({})).toEqual({ kind: 'none', reason: null })
    expect(readRecapWriterSettings({ LLM_PROVIDER: '  ', LLM_API_KEY: 'k' })).toEqual({ kind: 'none', reason: null })
  })

  it('uses Anthropic with the default model, or the one set', () => {
    expect(readRecapWriterSettings({ LLM_PROVIDER: 'Anthropic', LLM_API_KEY: ' k ' })).toEqual({ kind: 'anthropic', apiKey: 'k', model: DEFAULT_RECAP_MODEL })
    expect(readRecapWriterSettings({ LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'k', LLM_MODEL: 'claude-sonnet-5-5' })).toEqual({ kind: 'anthropic', apiKey: 'k', model: 'claude-sonnet-5-5' })
    expect(DEFAULT_RECAP_MODEL).toBe('claude-haiku-5-5')
  })

  it('names the variable, never its value, when the provider is unsupported or the key is missing', () => {
    const missing = readRecapWriterSettings({ LLM_PROVIDER: 'anthropic' })
    const other = readRecapWriterSettings({ LLM_PROVIDER: 'openai', LLM_API_KEY: 'secret-value' })
    expect(missing).toEqual({ kind: 'none', reason: 'LLM_API_KEY is not set; the recap summary is disabled' })
    expect(other.kind).toBe('none')
    expect(JSON.stringify(other)).not.toContain('secret-value')
  })

  it('selects the local fake writer, with or without a key', () => {
    expect(readRecapWriterSettings({ LLM_PROVIDER: 'fake' })).toEqual({ kind: 'fake' })
  })
})
