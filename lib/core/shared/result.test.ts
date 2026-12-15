import { describe, expect, expectTypeOf, it } from 'vitest'
import { err, isErr, isOk, ok, type Result } from './result'

const parsePoints = (raw: string): Result<number, 'NotANumber'> => {
  const n = Number(raw)
  return Number.isInteger(n) ? ok(n) : err('NotANumber')
}

describe('Result', () => {
  it('ok() carries the value and narrows to the success branch', () => {
    const result = parsePoints('25')

    expect(result).toEqual({ ok: true, value: 25 })
    if (!result.ok) throw new Error('expected ok')
    expectTypeOf(result.value).toEqualTypeOf<number>()
    // @ts-expect-error the success branch has no error
    void result.error
  })

  it('err() carries the error and narrows to the failure branch', () => {
    const result = parsePoints('lots')

    expect(result).toEqual({ ok: false, error: 'NotANumber' })
    if (result.ok) throw new Error('expected err')
    expectTypeOf(result.error).toEqualTypeOf<'NotANumber'>()
    // @ts-expect-error the failure branch has no value
    void result.value
  })

  it('isOk / isErr are type guards over the same discriminant', () => {
    const good = parsePoints('5')
    const bad = parsePoints('x')

    expect([isOk(good), isErr(good)]).toEqual([true, false])
    expect([isOk(bad), isErr(bad)]).toEqual([false, true])
    if (isOk(good)) expectTypeOf(good.value).toEqualTypeOf<number>()
    if (isErr(bad)) expectTypeOf(bad.error).toEqualTypeOf<'NotANumber'>()
  })
})
