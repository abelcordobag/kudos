import type { InfrastructureError, NotFoundError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { User } from '../domain/user'

/** Reads people. Soft-deleted users do not exist for any method of this port. */
export interface UserRepository {
  listActive(): Promise<Result<readonly User[], InfrastructureError>>
  findById(id: UserId): Promise<Result<User, NotFoundError | InfrastructureError>>
}
