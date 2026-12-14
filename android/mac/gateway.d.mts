import type { Server } from 'node:https'
import type { AddressInfo } from 'node:net'
export function gateway(config: {root:string;dir:string}):Server & { address():AddressInfo }
