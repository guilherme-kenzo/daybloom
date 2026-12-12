import type { XY } from './map'
import { seasonsOf, type World } from './state'

// Each season brings different visitors. A field trip is a real visit
// followed by a sketch. Its date and location can be reconstructed from
// the farm day, without saving a growing list of repeated sightings.
type Bird = [name: string, crown: string, breast: string, note: string]
export const birds: Bird[] = [
  [
    'Swallow',
    '#365783',
    '#fff3ce',
    'It drew a whole circle in the air before the first drop hit the ground.',
  ],
  [
    'Goldfinch',
    '#e4b022',
    '#ffeb69',
    'A little yellow head. Then a second one, exactly where the first one had been.',
  ],
  ['Robin', '#86634b', '#ea724a', 'It listened so closely I put my ear to the ground too.'],
  ['Bluebird', '#407bc9', '#f1a066', 'A scrap of blue sky dropped out of a tree and sang.'],
  ['Wren', '#9c5d40', '#e4bc8a', 'How does a bird that small have a voice that big?'],
  ['Warbler', '#86a657', '#fff58e', 'I tried whistling the last three notes. It taught me the fourth.'],
  [
    'Kingfisher',
    '#128da3',
    '#f08b45',
    'A wink of copper and turquoise. My pencil was still in my pocket.',
  ],
  ['Bunting', '#4667b4', '#ee8664', 'I found a feather the exact colour of the evening ferry.'],
  ['Oriole', '#302c40', '#ffbb37', 'It was singing from somewhere just beyond the edge of my drawing.'],
  [
    'Waxwing',
    '#ba875e',
    '#ffde92',
    'It offered its berry to the bird next door. The berry came right back.',
  ],
  ['Grosbeak', '#474464', '#f17575', 'One neat crack and out came the heart of the seed.'],
  ['Redstart', '#484866', '#f58958', 'A tail like a match flame, flicking in and out of the shade.'],
  ['Starling', '#373351', '#6ab3ad', 'It knows the ferry whistle. Ollie answered twice.'],
  ['Thrush', '#a87347', '#f6dfa4', 'I counted five little speckles and then it turned round.'],
  [
    'Chaffinch',
    '#56888e',
    '#f69379',
    'It picked a little path between the leaves without disturbing a single one.',
  ],
  [
    'Jay',
    '#5271af',
    '#f4effb',
    'It looked left and right before hiding its prize. I won’t draw the spot.',
  ],
  ['Sparrow', '#91553b', '#dec29e', 'The whole family was having a bath in one small puddle.'],
  ['Blackbird', '#302942', '#564d68', 'A long pause between songs. Just enough time to turn the page.'],
  ['Snow bunting', '#b2adbd', '#fff8e8', 'It left a line of tiny arrows pointing back towards home.'],
  [
    'Chickadee',
    '#353046',
    '#eee6cf',
    'It tucked one foot into its feathers and stood there like a little pear.',
  ],
  [
    'Cardinal',
    '#c73b47',
    '#ff7962',
    'A bright red smudge across the top of the page. That’s all it needed.',
  ],
  ['Nuthatch', '#627fa9', '#fbd8ab', 'It came down head first. I turned the sketchbook upside down.'],
  ['Bullfinch', '#403858', '#f8797b', 'Two pink cheeks, and a very serious face between them.'],
  ['Junco', '#585573', '#f3f2fa', 'It hopped into my footprints all the way back to the path.'],
]
const walks: [string, XY][] = [
  ['Honey Lake', [16, 32]],
  ['the old bridge', [31, 17]],
  ['the orchard', [24, 16]],
  ['Lantern Landing', [46, 33]],
  ['Wildwood', [8, 18]],
  ['the mill', [50, 25]],
  ['the schoolyard', [74, 16]],
  ['the Letter Tree', [67, 25]],
  ['Starwatch Hill', [95, 12]],
  ['the old post office', [47, 56]],
  ['Honeymead', [17, 55]],
  ['Tidepool Bay', [96, 29]],
]
export function sighting(day: number, distant: boolean) {
  const year = Math.floor((day - 1) / 28)
  const index = seasonsOf(day) * 6 + ((((day - 1) % 7) * 5 + year * 3 + Math.floor(year / 3)) % 6)
  const [place, tile] = walks[(day * 5 + year + Math.floor(day / 7)) % (distant ? walks.length : 6)]
  const [name, crown, breast, note] = birds[index]
  return { index, place, tile, name, crown, breast, note }
}
export const betweenTrips = (w: World) =>
  w.stats.nextTrip > w.day && w.stats.sailed !== w.day && !w.stats.parcel && !w.stats.returnDock
export const farmYear = (day: number) => 1 + Math.floor((day - 1) / 28)
