import { ValidationError } from './errors'
import { err, ok, type Result } from './result'

declare const brandSymbol: unique symbol

/**
 * The brand key is a non-exported unique symbol, so a branded id cannot be
 * written as a literal: the constructors below are the only way to get one.
 */
type Brand<T, B extends string> = T & { readonly [brandSymbol]: B }

/**
 * Branded ids are created ONCE, in the entry adapter, from raw input.
 * Use-cases receive them already branded and never call these constructors.
 * Driven adapters may brand values they read back from storage.
 */
const brand =
  <B extends string>(name: B) =>
  (raw: string | null | undefined): Result<Brand<string, B>, ValidationError> =>
    typeof raw === 'string' && raw.trim().length > 0
      ? ok(raw as Brand<string, B>)
      : err(new ValidationError(`${name} is required`, name))

export type UserId = Brand<string, 'UserId'>
export const UserId = brand('UserId')

export type KudoId = Brand<string, 'KudoId'>
export const KudoId = brand('KudoId')

export type RewardId = Brand<string, 'RewardId'>
export const RewardId = brand('RewardId')

export type RedemptionId = Brand<string, 'RedemptionId'>
export const RedemptionId = brand('RedemptionId')

export type RecapId = Brand<string, 'RecapId'>
export const RecapId = brand('RecapId')

/** A calendar month, "YYYY-MM" (months are read in the company time zone). */
export type RecapMonth = Brand<string, 'RecapMonth'>
export const RecapMonth = (raw: string | null | undefined): Result<RecapMonth, ValidationError> =>
  typeof raw === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? ok(raw as RecapMonth) : err(new ValidationError('Month must look like 2026-12', 'month'))
