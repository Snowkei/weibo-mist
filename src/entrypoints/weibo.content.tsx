import '../assets/global.css'
import {
  installExtensionContextGuard,
  isExtensionContextInvalidated,
} from '@/lib/extension-runtime'
import { mountWeiboHostShell } from '@/lib/weibo/content/host-shell-lifecycle'

import sonnerStyles from 'sonner/dist/styles.css?raw'

export let ui: Awaited<ReturnType<typeof mountWeiboHostShell>>

export default defineContentScript({
  matches: ['https://weibo.com/*', 'https://www.weibo.com/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',
  async main(ctx) {
    installExtensionContextGuard()
    try {
      ui = await mountWeiboHostShell({ ctx, sonnerStyles })
    } catch (error) {
      // Reloading the extension leaves this content script without a runtime.
      if (!isExtensionContextInvalidated(error)) throw error
    }
  },
})
