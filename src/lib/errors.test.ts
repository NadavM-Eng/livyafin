import { describe, expect, it } from 'vitest'
import { errorMessage, httpStatus } from './errors'

describe('httpStatus', () => {
  it('reads the status of a response, else null', () => {
    expect(httpStatus({ response: { status: 404 } })).toBe(404)
    expect(httpStatus(null)).toBeNull()
    expect(httpStatus(new Error('x'))).toBeNull()
    expect(httpStatus({ response: { status: '404' } })).toBeNull()
  })
})

describe('errorMessage', () => {
  it('uses the message of an Error and String() of anything else', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom')
    expect(errorMessage('text')).toBe('text')
    expect(errorMessage(new Error(''))).toBe('Error')
  })
})
