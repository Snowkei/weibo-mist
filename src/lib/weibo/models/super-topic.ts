export interface SuperTopicItem {
  /** 超话 page_id，例如 100808…；用于签到页状态查询与签到接口。 */
  id: string
  title: string
  intro: string
  fansText: string
  link: string
  pic: string
  oid: string
  topicName: string
  statusCount: number
  followCount: number
  checkedInToday: boolean
}

export interface SuperTopicPage {
  name: string
  items: SuperTopicItem[]
  totalNumber: number
}
