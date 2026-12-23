import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { employees } from '@electron-template/db'
import { createTestContext, type TestContext } from '../helpers.js'

describe('employee detail links', () => {
  let context: TestContext

  beforeEach(() => {
    context = createTestContext()
  })

  afterEach(() => context.cleanup())

  it('can open an archived employee without including them in the active employee list', async () => {
    const employee = context.handle.db.insert(employees).values({
      firstName: 'Camille',
      lastName: 'Demo',
      archivedAt: new Date('2026-01-15T00:00:00.000Z'),
    }).returning().get()

    await expect(context.client.listEmployees()).resolves.toEqual([])
    await expect(context.client.getEmployee({ id: employee.id })).resolves.toMatchObject({
      id: employee.id,
      firstName: employee.firstName,
      archivedAt: employee.archivedAt,
    })
    await expect(context.client.getEmployee({ id: employee.id + 1 })).resolves.toBeNull()
  })
})
