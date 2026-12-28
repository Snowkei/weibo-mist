import { HotSearchCard } from '@/lib/weibo/components/hotsearch-list'
import { SearchCard } from '@/lib/weibo/components/search-card'
import { SuperTopicCard } from '@/lib/weibo/components/super-topic-card'

/**
 * X-style discovery rail, skinned as a light stack of Apple-like cards.
 * Search, trends and followed super topics all keep their existing data hooks.
 */
export function RightRail() {
  return (
    <aside
      aria-label="探索与发现"
      className="mist-rail hidden w-[350px] shrink-0 scrollbar-none flex-col gap-3.5 px-5 pt-3 pb-4 min-[1180px]:flex"
    >
      <div className="mist-rail-search">
        <SearchCard />
      </div>
      <HotSearchCard />
      <SuperTopicCard />
      <p className="text-muted-foreground/80 px-2 text-[11px] leading-relaxed tracking-wide">
        Mist 雾微博 · 让信息安静地经过
      </p>
    </aside>
  )
}
