import { writeFileSync } from 'node:fs'
import { pixelSvg } from '../src/pixels'
writeFileSync(
  'public/art/icon.svg',
  '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect x="40" y="40" width="944" height="944" rx="224" fill="#30283f"/><g transform="translate(140 180) scale(39)">' +
    pixelSvg('sprout')
      .replace(/<svg[^>]*>/, '')
      .replace('</svg>', '') +
    '</g></svg>',
)
