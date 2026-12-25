import type { SubmitComposeInput } from '@/lib/weibo/models/compose'
import { wbPostForm } from '@/lib/weibo/services/client'
import { WEIBO_ENDPOINTS } from '@/lib/weibo/services/endpoints'

import { isWeiboMutationSuccess, type WeiboMutationResponse } from './shared'

function appendImageAttachments(
  payload: Record<string, string>,
  input: SubmitComposeInput,
): Record<string, string> {
  const images = input.images ?? []
  if (images.length > 0) {
    payload.pic_id = JSON.stringify(
      images.map((image) => ({ type: image.type || 'image/jpeg', pid: image.pid })),
    )
    payload.need_transcode = '1'
  }
  return payload
}

function buildRepostPayload(input: SubmitComposeInput): Record<string, string> {
  if (input.target.kind !== 'status') {
    throw new Error('weibo-repost-requires-status-target')
  }

  return appendImageAttachments(
    {
      id: input.target.statusId,
      comment: input.text,
      is_repost: '0',
      comment_ori: '0',
      is_comment: input.alsoSecondaryAction ? '1' : '0',
      visible: '0',
      share_id: '',
    },
    input,
  )
}

export async function setStatusLike(statusId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.setLike, {
    id: statusId,
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '点赞失败')
  }
}

export async function cancelStatusLike(statusId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.cancelLike, {
    id: statusId,
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '取消点赞失败')
  }
}

export async function setCommentLike(commentId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.setCommentLike, {
    object_id: commentId,
    object_type: 'comment',
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '评论点赞失败')
  }
}

export async function cancelCommentLike(commentId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.cancelCommentLike, {
    object_id: commentId,
    object_type: 'comment',
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '取消评论点赞失败')
  }
}

export async function deleteWeiboStatus(statusId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.statusDestroy, {
    id: statusId,
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '删除微博失败')
  }
}

export async function deleteWeiboComment(commentId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.destroyComment, {
    cid: commentId,
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '删除评论失败')
  }
}

export interface UpdateProfileBasicInput {
  screenName?: string
  description?: string
}

/**
 * 修改当前登录账号的昵称 / 个人简介（网页端真实接口）。
 * 微博可能对昵称修改频率、审核或会员身份有限制，失败时使用服务端返回的原因。
 */
export async function updateProfileBasic(
  input: UpdateProfileBasicInput,
): Promise<{ message: string }> {
  const payload: Record<string, string> = {}
  if (typeof input.screenName === 'string') {
    const screenName = input.screenName.trim()
    if (!screenName) throw new Error('昵称不能为空')
    payload.screen_name = screenName
  }
  if (typeof input.description === 'string') {
    payload.description = input.description.trim()
  }
  if (Object.keys(payload).length === 0) throw new Error('没有需要修改的资料')
  const response = await wbPostForm<WeiboMutationResponse>(
    WEIBO_ENDPOINTS.profileUpdateBasic,
    payload,
  )
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '保存资料失败')
  }
  return { message: response.msg || response.message || '资料已保存' }
}

export async function createFavorite(statusId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.createFavorites, {
    id: statusId,
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '收藏失败')
  }
}

export async function destroyFavorite(statusId: string): Promise<void> {
  const response = await wbPostForm<WeiboMutationResponse>(WEIBO_ENDPOINTS.destroyFavorites, {
    id: statusId,
  })
  if (!isWeiboMutationSuccess(response)) {
    throw new Error(response.msg || response.message || '取消收藏失败')
  }
}

function buildCommentPayload(input: SubmitComposeInput): Record<string, string> {
  const payload: Record<string, string> = {
    id: input.target.statusId,
    comment: input.text,
    is_repost: input.alsoSecondaryAction ? '1' : '0',
    comment_ori: '0',
    is_comment: '0',
    fp: '',
  }

  if (input.target.kind === 'comment') {
    payload.cid = input.target.targetCommentId
  }

  return appendImageAttachments(payload, input)
}

export async function submitComposeAction(input: SubmitComposeInput): Promise<void> {
  if (input.target.mode === 'repost') {
    const response = await wbPostForm<WeiboMutationResponse>(
      WEIBO_ENDPOINTS.normalRepost,
      buildRepostPayload(input),
    )
    if (!isWeiboMutationSuccess(response)) {
      throw new Error(response.msg || response.message || '发送微博失败')
    }

    return
  }

  const endpoint =
    input.target.kind === 'comment' ? WEIBO_ENDPOINTS.commentReply : WEIBO_ENDPOINTS.commentCreate

  const response = await wbPostForm<WeiboMutationResponse>(endpoint, buildCommentPayload(input))

  if (response.ok !== 1) {
    throw new Error(response.msg || response.message || '发送微博失败')
  }
}

interface PublishStatusResponse {
  ok?: number
  result?: boolean
  code?: string | number
  msg?: string
  message?: string
  data?: unknown
  id?: string | number
  mid?: string
}

export interface StatusImageAttachment {
  pid: string
  type?: string
}

export interface PublishStatusOptions {
  images?: StatusImageAttachment[]
}

/** Publish a status. Without text, Weibo allows an image-only post when `images` is supplied. */
export async function publishWeiboStatus(
  content: string,
  options: PublishStatusOptions = {},
): Promise<void> {
  const payload: Record<string, string> = {
    content,
    visible: '0',
    share_id: '',
    vote: '',
    media: '',
    fp: '',
  }
  const images = options.images ?? []
  if (images.length > 0) {
    // Same wire shape as weibo.com: pic_id is a JSON string, not a flat pid list.
    payload.pic_id = JSON.stringify(
      images.map((image) => ({ type: image.type || 'image/jpeg', pid: image.pid })),
    )
    payload.need_transcode = '1'
  }

  const response = await wbPostForm<PublishStatusResponse>(WEIBO_ENDPOINTS.statusUpdate, payload)
  const succeeded =
    response.ok === 1 ||
    response.result === true ||
    response.data != null ||
    Boolean(response.id || response.mid)
  if (!succeeded) {
    throw new Error(response.msg || response.message || '发布失败，请稍后再试')
  }
}
