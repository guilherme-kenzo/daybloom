// Each character is one pixel. The same palette draws the app mark and the farm sprites.
const palette: Record<string, string> = {
  '#': '#352036',
  k: '#241930',
  w: '#fff9df',
  c: '#ffe7ab',
  y: '#ffca49',
  g: '#ee8c2d',
  o: '#c35724',
  b: '#884028',
  d: '#612e29',
  r: '#ed5455',
  p: '#ff9c7e',
  s: '#ffca95',
  l: '#c6f365',
  a: '#80cf50',
  h: '#41904a',
  t: '#235543',
  i: '#a3f5ff',
  e: '#6fcbf4',
  u: '#477cd4',
  n: '#344581',
  m: '#cebbff',
  v: '#936dea',
  x: '#614198',
  j: '#d5c2bd',
  q: '#958396',
  z: '#54375c',
  f: '#ffffff',
}
const sprout = [
  '..............llaa..',
  '.....w......laaaaaa.',
  '....wyw....laaaaahh.',
  '.....w....laaahhhh..',
  '..llaa....aahhhhh...',
  '.laaaaaa..ahhhht....',
  '.laaahha.aht........',
  '..ahhhhhhht......y..',
  '...hhhttht......wyw.',
  '....tt..ht.......y..',
  '........ht..........',
  '.....ooohtgoo.......',
  '...oggygggoggoo.....',
  '..ogogoggobbbogo....',
  '.obodgbbbbdobbbb....',
  '..dbbbdobbbbbdd.....',
  '....dddddddd........',
]
const farmer = [
  '.......########.........',
  '......#wcccyyyy#........',
  '.....#wcyyyyyyyg#.......',
  '.....#cygyyggygg#.......',
  '....#cyyyyyyygygg#......',
  '....#ggggggggggoo#......',
  '....#brrrrrrrrrro#......',
  '..##cyyyyyyyyyyyyg##....',
  '.#wcccyyyyyyyyyyyygg#...',
  '#cyyyyyyyyyyggggggggo#..',
  '#ggggggoooooooooobbbb#..',
  '.##bbbbbbbbbdddddd###...',
  '...#dbbobbdssssssd#.....',
  '...#dbobdswssswsss#.....',
  '...#dbbbssskssskss#.....',
  '...#dbbspsskssskss#.....',
  '...#ddbsppsssssspp#.....',
  '....#ddbbssssssssd#.....',
  '.....##rrrrrrrrr##......',
  '.....#currccurrrr#......',
  '....#wcwueeeuww#r#......',
  '....#swcuyuuye##........',
  '....#pssuunnnu#.........',
  '.....##nuuuuuu#.........',
  '......#unnn#nu#.........',
  '......#bbb##bb#.........',
  '.....#goob##oog#........',
  '.....######.####........',
]
const chicken = [
  '......##.#....',
  '.....#rr#r#...',
  '....#rrrrr#...',
  '..#.##www##...',
  '.#w##wwwkw#...',
  '.#wwwwwwwwyg#.',
  '#wwwwwwww#o#..',
  '#wcwccwwww#...',
  '.#ccccccc#....',
  '..#######.....',
  '....g..g......',
  '...gg..gg.....',
]
const coin = [
  '....####....',
  '..##wwyy##..',
  '.#wyyyyyyg#.',
  '.#yyggyyyg#.',
  '#wygooyyyyg#',
  '#wygcyggyyg#',
  '#yygcyogyyg#',
  '#yyyggooygg#',
  '.#yyyyyygg#.',
  '.#gyyygggo#.',
  '..##gggo##..',
  '....####....',
]
const star = [
  '.....gg.....',
  '.....yy.....',
  '....gwwg....',
  '....ywwy....',
  'ggggwwwwgggg',
  '.yywwwwwwyy.',
  '..gyywyyyg..',
  '...gyyyyg...',
  '...yyyyyy...',
  '..gyyggyyg..',
  '..yg....gy..',
]
const flag = [
  '..gg...............',
  '.gyyg..............',
  '..gg###............',
  '..c#yyr##......##..',
  '..c#yrrpr######rr#.',
  '..c#rrrrprrrrrrr#..',
  '..c#rrrwrpprrrr#...',
  '..c#rrwwwrpprrr#...',
  '..c#rrrwrprrrrrr#..',
  '..c#ooorrprrbbrrr#.',
  '..c####orr##..###..',
  '..c#...###.........',
  '..c#...............',
  '..c#...............',
  '..c#...............',
  '..c#...............',
]
const can = [
  '...####........',
  '..#eeee#.......',
  '.#e#..#u#...##.',
  '.##iiiiii#.#ie#',
  '#ueeeeeee##eu#.',
  '#ueeeieeeeeu#..',
  '.nueeeeeuu##...',
  '..#uuuuuu#.....',
  '...######......',
]
const carrot = [
  '........h.a..',
  '......h.lal.h',
  '......aaaaahh',
  '....##hhhhh..',
  '...#cyg##ahh.',
  '..#cggyyo#...',
  '..#yggggo#...',
  '.#yggooo#....',
  '.#yggog#.....',
  '#ggooo#......',
  '#goo##.......',
  '###..........',
]
const cat = [
  '..#...#......',
  '.#g#.#g#.....',
  '.#pg#gp#.....',
  '#yggogg#....#',
  '#gkgcgk#...#g',
  '#ggwwwg##..#o',
  '.#cwwggog##g#',
  '..#wggggog##.',
  '..#cogggo#...',
  '..#g#g#gg#...',
  '..##.##.##...',
]
const weeds = [
  '.....l.........',
  '..h..la......a.',
  '..aa..h....aa..',
  '...ah.h..la...h',
  'h..ah.ah.a..ah.',
  '.ha.hhth.h.aht.',
  '..ahhhtthhht...',
  '...tthtttt.....',
]
const heart = ['.rr..rr.', 'rpprrppr', 'rprrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...']
const bee = ['..ff.ff..', '..ifif...', '.######..', '#ygygyg##', '#ygygyg#.', '.######..']
const visitor = farmer.map((row, i) =>
  i > 17
    ? row.replaceAll('u', 'h').replaceAll('r', 'v')
    : i > 10
      ? row.replaceAll('b', 'o')
      : row.replaceAll('y', 'm').replaceAll('g', 'v').replaceAll('o', 'x').replaceAll('c', 'w'),
)
const gardener = farmer.map((row, i) =>
  i < 11
    ? row.replaceAll('y', 'a').replaceAll('g', 'h').replaceAll('r', 'y').replaceAll('o', 't')
    : row.replaceAll('u', 'o').replaceAll('r', 'a').replaceAll('b', 'd'),
)
const baker = farmer.map((row, i) =>
  i < 11
    ? row.replaceAll('y', 'w').replaceAll('c', 'f').replaceAll('g', 'j').replaceAll('o', 'q')
    : row.replaceAll('u', 'w').replaceAll('n', 'j').replaceAll('s', 'p').replaceAll('b', 'k'),
)
const bud = ['.....aah', 'laa.lah.', '.aahah..', '...ah...', '...h....']
const patterns = {
  sprout,
  farmer,
  chicken,
  coin,
  star,
  flag,
  can,
  carrot,
  cat,
  weeds,
  heart,
  bee,
  visitor,
  gardener,
  baker,
  bud,
  golden: chicken.map((row) => row.replaceAll('w', 'y').replaceAll('c', 'g')),
}
export type PixelName = keyof typeof patterns
export function pixelSvg(name: PixelName) {
  const rows = patterns[name]
  const paths: Record<string, string> = {}
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (palette[ch]) paths[ch] = (paths[ch] || '') + 'M' + x + ' ' + y + 'h1v1h-1z'
    }),
  )
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    Math.max(...rows.map((r) => r.length)) +
    ' ' +
    rows.length +
    '" shape-rendering="crispEdges">' +
    Object.entries(paths)
      .map(([key, d]) => '<path fill="' + palette[key] + '" d="' + d + '"/>')
      .join('') +
    '</svg>'
  )
}
export const pixels = Object.fromEntries(Object.keys(patterns).map((k) => [k, pixelSvg(k as PixelName)]))
