import { setup } from './fixture'
import { execFileSync } from 'node:child_process'
const f = await setup()
const serial = process.argv[2]
if (!/^emulator-\d+$/.test(serial)) throw Error('Test on a dedicated emulator only')
const adb = (...args: string[]) => execFileSync('adb', ['-s', serial, ...args])
adb('reverse', 'tcp:' + f.port, 'tcp:' + f.port)
adb('push', f.file, '/sdcard/Download/phone.daybloom')
adb(
  'shell',
  'am',
  'broadcast',
  '-a',
  'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
  '-d',
  'file:///sdcard/Download/phone.daybloom',
)
async function cleanup() {
  adb('shell', 'rm', '-f', '/sdcard/Download/phone.daybloom')
  adb('reverse', '--remove', 'tcp:' + f.port)
  await f.close()
  process.exit()
}
process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)
console.log('Isolated gateway ready.')
let last = ''
setInterval(async () => {
  const head = await f.sync.request('read', {})
  if (head.head !== last) {
    last = head.head
    console.log('Tasks on isolated Rust server:', head.doc.tasks.length)
  }
}, 2000)
