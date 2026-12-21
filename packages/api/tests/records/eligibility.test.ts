import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTestContext, type TestContext } from '../helpers.js'

let ctx: TestContext
beforeEach(() => { ctx = createTestContext() })
afterEach(() => { ctx.cleanup() })

describe('driving eligibility', () => {
  it('requires all four records and respects manual suspensions', async () => {
    const employee = await ctx.client.createEmployee({ firstName: 'Amina', lastName: 'Test' })
    const references = await ctx.client.listReferenceData()
    const category = references.categories.find((item: { code: string }) => item.code === '1A')
    expect(category).toBeDefined()

    const initial = await ctx.client.listDrivingEligibility()
    expect(initial.find((item: { employeeId: number; categoryId: number }) => item.employeeId === employee.id && item.categoryId === category.id)).toMatchObject({ eligible: false, missing: ['CACES certificate', 'Online training', 'Medical fitness', 'Employer authorization'] })

    const validUntil = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10)
    await ctx.client.createCaces({ employeeId: employee.id, categoryId: category.id, validUntil })
    await ctx.client.createTraining({ employeeId: employee.id, categoryId: category.id, validUntil })
    await ctx.client.createMedicalVisit({ employeeId: employee.id, visitType: 'Fitness for work', validUntil, status: 'completed' })
    await ctx.client.createAuthorization({ employeeId: employee.id, categoryId: category.id, validUntil })

    const complete = await ctx.client.listDrivingEligibility()
    expect(complete.find((item: { employeeId: number; categoryId: number }) => item.employeeId === employee.id && item.categoryId === category.id)).toMatchObject({ eligible: true, missing: [] })

    await ctx.client.suspendDriving({ employeeId: employee.id, categoryId: category.id, reason: 'Safety review' })
    const suspended = await ctx.client.listDrivingEligibility()
    expect(suspended.find((item: { employeeId: number; categoryId: number }) => item.employeeId === employee.id && item.categoryId === category.id)).toMatchObject({ eligible: false, missing: ['Driving suspended'] })
  })
})
