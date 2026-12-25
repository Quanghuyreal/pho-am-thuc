import { createHost } from './host.ts'
import type { FromHost, ToHost } from './protocol.ts'

const self_ = self as unknown as { postMessage(m: FromHost): void; onmessage: ((e: MessageEvent<ToHost>) => void) | null }
const receive = createHost((m) => self_.postMessage(m))
self_.onmessage = (e) => receive(e.data)
