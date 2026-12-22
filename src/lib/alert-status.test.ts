import { describe, expect, it } from 'vitest'
import { ALERT_STATUS, isOpenAlert } from './alert-status'

describe('isOpenAlert', () => {
  it('treats only a response as handled', () => {
    expect([ALERT_STATUS.SENT, ALERT_STATUS.SENDING, ALERT_STATUS.FAILED].every(isOpenAlert)).toBe(true)
    expect([ALERT_STATUS.RESPONDED, ALERT_STATUS.DECLINED].some(isOpenAlert)).toBe(false)
  })
})
