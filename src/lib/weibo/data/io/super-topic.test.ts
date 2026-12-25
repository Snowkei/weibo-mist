import { beforeEach, describe, expect, it, vi } from 'vitest'

const { wbGetMock, wbPostFormMock } = vi.hoisted(() => ({
  wbGetMock: vi.fn(),
  wbPostFormMock: vi.fn(),
}))
vi.mock('@/lib/weibo/services/client', () => ({
  wbGet: wbGetMock,
  wbPostForm: wbPostFormMock,
}))
import {
  adaptSuperTopicResponse,
  checkInSuperTopicOnce,
  parseSuperTopicCheckInResponse,
  runSuperTopicCheckInBatch,
} from '@/lib/weibo/data/io/super-topic'

describe('adaptSuperTopicResponse', () => {
  beforeEach(() => {
    wbGetMock.mockReset()
    wbPostFormMock.mockReset()
  })
  it('normalizes protocol-relative super-topic links', () => {
    const result = adaptSuperTopicResponse({
      data: {
        list: [
          {
            title: '测试超话',
            link: '//weibo.com/p/100808abc',
          },
        ],
      },
    })

    expect(result.items[0]?.link).toBe('https://weibo.com/p/100808abc')
  })

  it('treats risk verification as a stop signal without classifying it as success', () => {
    expect(
      parseSuperTopicCheckInResponse({ code: '382004', msg: '今天已经签到过了' }),
    ).toMatchObject({
      kind: 'already',
    })
    expect(parseSuperTopicCheckInResponse({ code: '20034', msg: '请完成滑块验证' })).toMatchObject({
      kind: 'verify',
    })
    expect(parseSuperTopicCheckInResponse({ code: '100003', msg: '请先登录' })).toMatchObject({
      kind: 'auth',
    })
    expect(parseSuperTopicCheckInResponse({ ok: 1, msg: '签到成功' })).toMatchObject({
      kind: 'success',
    })
  })

  it('checks today state first and skips POST when already checked in', async () => {
    wbGetMock.mockResolvedValue({ data: { is_checked: 1 } })
    await expect(checkInSuperTopicOnce('100808abcdef')).resolves.toMatchObject({ kind: 'already' })
    expect(wbGetMock).toHaveBeenCalledTimes(1)
    expect(wbPostFormMock).not.toHaveBeenCalled()
  })

  it('stops the whole serial batch on verification and never retries that topic', async () => {
    wbGetMock.mockResolvedValue({ data: { is_checked: 0 } })
    wbPostFormMock.mockResolvedValue({ code: '20034', msg: '请完成验证' })
    const wait = vi.fn(async () => undefined)
    const summary = await runSuperTopicCheckInBatch(
      [
        { id: '100808aaaaaa', title: '超话甲', checkedInToday: false },
        { id: '100808bbbbbb', title: '超话乙', checkedInToday: false },
        { id: '100808cccccc', title: '超话丙', checkedInToday: true },
      ],
      { wait, delayMs: 1800, maxTopics: 30 },
    )
    expect(summary).toMatchObject({ checked: 0, failed: 0, skipped: 1, stopped: true })
    expect(summary.outcomes).toHaveLength(1)
    expect(summary.outcomes[0]?.result.kind).toBe('verify')
    expect(wbPostFormMock).toHaveBeenCalledTimes(1)
    expect(wait).not.toHaveBeenCalled()
  })

  it('drops unsafe super-topic link schemes', () => {
    const result = adaptSuperTopicResponse({
      data: {
        list: [
          {
            title: '测试超话',
            link: 'javascript:alert(1)',
          },
        ],
      },
    })

    expect(result.items[0]?.link).toBe('')
  })
})
