import type { World, Cost } from './state'
import type { XY } from './map'
import { recurringLetter } from './mail'

type Chapter = {
  name: string
  story: string
  goals: [string, string, number][]
  gold: number
  ending: string
}
export const chapters: Chapter[] = [
  {
    name: 'A fresh start',
    story:
      'A brass key, a packet of carrot seeds and a note in Gran’s hand. “Give the thirsty ones a drink. Then look under the loose stone by the well.”',
    goals: [
      ['harvest', 'Harvest the first basket', 3],
      ['plant', 'Sow another row', 2],
      ['water', 'Water the seedlings', 2],
      ['tin', 'Try the key at the well', 1],
    ],
    gold: 60,
    ending:
      'The key fits a little tin. Inside is Gran’s last mailbag tag, stamped with a flying starling.',
  },
  {
    name: 'The night post',
    story:
      'Gran used to carry the evening mail. Pip takes the tag and a basket of produce across Silver Run. Someone in Bramblewick must remember her last trip.',
    goals: [
      ['introductions', 'Trace the tag through the village', 4],
      ['sale', 'Sell produce for the crew', 3],
      ['manifest', 'Open the ferry log with Ollie', 1],
    ],
    gold: 85,
    ending:
      'The last line in Ollie’s log reads “Lens cracked. Five sacks ashore. All hands safe.” He still sets a place for Gran at supper.',
  },
  {
    name: 'One boat short',
    story:
      '“I kept the boat dry,” Ollie says. “Can’t say the same for the jetty.” A patch of fresh boards and a hot lunch will get the crew back on the water.',
    goals: [
      ['crewCatch', 'Catch fish for lunch', 2],
      ['planks', 'Fit eight lengths of timber', 1],
      ['crew', 'Take lunch to the crew', 1],
    ],
    gold: 90,
    ending:
      'Behind a rotten plank Pip finds a delivery slip. Finch’s father carried five pieces of the broken lens up to the mine for safekeeping.',
  },
  {
    name: 'Five little skies',
    story:
      'Finch knows the hiding places. One strongbox per floor, each behind a fall of stone. On every piece of glass, a tiny picture catches the light.',
    goals: [
      ['item31', 'Recover the pieces of the lens', 5],
      ['tracing', 'Trace the pictures with Finch', 1],
    ],
    gold: 180,
    ending:
      'The pictures make a chart of the night crossing. There’s a sixth mark on the margin, the seal of the Tidepool glassworks.',
  },
  {
    name: 'The missing star',
    story:
      'Suri at the glassworks can mend the lens. She needs a steady hand at the telescope, and something to eat on the long watch. Pip promises bread and berry jam.',
    goals: [
      ['packed', 'Wrap a loaf and a jar of jam', 1],
      ['glass', 'Show Suri the tracing', 1],
      ['chart', 'Sight the missing star at Starwatch', 1],
      ['lens', 'Collect the new lens', 1],
    ],
    gold: 100,
    ending:
      '“That bright spot isn’t a star.” Suri tilts the glass. “It’s a lamp. Someone at Fir Hollow is still signalling.”',
  },
  {
    name: 'Three short flashes',
    story:
      'The long road south winds past Honeymead and Alder Post. Pip needs wax to seal the lens and the old signal book to answer the lighthouse keeper.',
    goals: [
      ['wax', 'Collect beeswax at Honeymead', 1],
      ['code', 'Borrow Kit’s signal book', 1],
      ['signal', 'Read the light with Iona', 1],
    ],
    gold: 120,
    ending:
      'Iona taps the page three times. “It means there’s room at the table. Your gran used to answer with three lights in the garden.”',
  },
  {
    name: 'A place at the table',
    story:
      'Pip will build three garden lamps at Gran’s workbench, then carry the lens and three sun crystals to the landing. From the south bank, Iona is watching.',
    goals: [
      ['lamp', 'Light the three garden lamps', 3],
      ['fitted', 'Set the lens in the lantern', 1],
      ['lit', 'Light the beacon at dusk', 1],
    ],
    gold: 250,
    ending: 'Three flashes cross the sound. On the opposite shore, three small lights blink back.',
  },
  {
    name: 'Lantern Night',
    story:
      'Ollie has saved the first seat for Iona. Pip will ride out to Fir Hollow, bring her back for supper and ring the bell for both shores.',
    goals: [
      ['passenger', 'Welcome Iona aboard', 1],
      ['homecoming', 'Bring the keeper home', 1],
      ['festival', 'Ring the bell for supper', 1],
    ],
    gold: 500,
    ending:
      'Iona sits in Gran’s chair. Under the plate is a new mailbag tag with Pip’s name on it. At dawn the night post sails again.',
  },
]
export const floorScenes: [string, string, number][] = [
  [
    'Following the starling marks',
    'A bird is scratched into the last rung. Its beak points to a loose stone.',
    19,
  ],
  [
    'Unblocking a little sluice',
    'Water drains from the sill. A brass corner glints through the silt.',
    1,
  ],
  [
    'Turning the crystal mirror',
    'A shaft of daylight bounces off the mirror and lands on a golden clasp.',
    12,
  ],
  [
    'Listening for the hollow step',
    'Pip hums the ferry tune. A box rattles in time behind the wall.',
    31,
  ],
  [
    'Reading the last inscription',
    '“To whoever carries the night post next, thank you for keeping the light.”',
    29,
  ],
]
export const fragments = [
  'The first shard shows a jetty. A tiny red boat is tied to the end.',
  'The second holds a tree. In its branches hang dozens of blue envelopes.',
  'A school bell glints in the third. Finch remembers the sound carrying across the water.',
  'On the fourth, a round window splits a sunbeam into seven colors.',
  'The last is almost black. Tilt it just so and a striped tower appears.',
]
export const correspondents = [
  {
    name: 'Nell',
    job: 'Rosebank pupil',
    line: 'I draw a boat in the corner of every letter. That way it can swim if it falls in.',
  },
  {
    name: 'Iona',
    job: 'Lighthouse keeper',
    line: 'I count the boats by their lanterns. I know my granddaughter by her handwriting.',
  },
  {
    name: 'Suri',
    job: 'Glassblower',
    line: 'Hold it up to the light. Even the bubbles make little moons.',
  },
  {
    name: 'Kit',
    job: 'Postmaster',
    line: 'No one writes quite as small as a child trying to fit one more thing on a postcard.',
  },
]
export type Delivery = {
  name: string
  destination: string
  cost: Cost
  gold: number
  story: string
  dock: number
  via: XY
  errand: string
  clue: string
  tile: XY
  action: string
  reply: string
  author: number
}
export const cargo: Delivery[] = [
  {
    name: 'A seat by the window',
    destination: 'Rosebank',
    gold: 600,
    cost: [
      [5, 6],
      [7, 4],
      [17, 1],
    ],
    dock: 1,
    author: 0,
    story:
      'A school picnic is short one basket. The order is signed “Nell, window seat, second row”. She asks Pip to check the old Letter Tree on the way.',
    via: [67, 25],
    errand: 'Looking for a blue envelope',
    clue: 'A blue envelope swings from the lowest branch. Inside is a drawing of a lighthouse.',
    tile: [77, 15],
    action: 'Sharing the picnic with Nell',
    reply:
      'Gran says she can see our school from her tower. Could you ask what color my ribbon is? Don’t tell her!',
  },
  {
    name: 'The ribbon test',
    destination: 'Fir Hollow',
    gold: 850,
    cost: [
      [16, 3],
      [27, 2],
      [9, 2],
    ],
    dock: 2,
    author: 1,
    story:
      'Nell slipped her drawing into the lighthouse order. Kit at Alder Post can lend Pip a waterproof mail pouch for the last stretch along the rocks.',
    via: [47, 56],
    errand: 'Sealing Nell’s drawing with Kit',
    clue: 'Kit saves a corner of the pouch for the reply. “There’s always a reply from Iona.”',
    tile: [76, 55],
    action: 'Showing Iona the drawing',
    reply:
      'Red, of course. I tied it myself last Sunday. Truth is I can’t see that far. Could Suri make a little looking glass?',
  },
  {
    name: 'A pocketful of sky',
    destination: 'Tidepool Bay',
    gold: 1200,
    cost: [
      [33, 1],
      [26, 3],
      [12, 4],
    ],
    dock: 3,
    author: 2,
    story:
      'A pearl for polish, moon carp scales for silver and four crystals for glass. Suri needs the distance from the tower to the school before she can grind a lens.',
    via: [96, 11],
    errand: 'Measuring the bay at Starwatch',
    clue: 'From the dome, Pip lines up the school bell and the light. Exactly forty boat lengths.',
    tile: [95, 30],
    action: 'Polishing the spyglass with Suri',
    reply:
      'A little brass tube, two lenses and there you are. Look through the other end and you can fit the whole valley in your pocket.',
  },
  {
    name: 'A new constellation',
    destination: 'Fir Hollow',
    gold: 900,
    cost: [
      [8, 4],
      [30, 1],
      [15, 3],
    ],
    dock: 2,
    author: 1,
    story:
      'The spyglass needs a steady mount. Pip is bringing breakfast to the keeper, with a carefully wrapped parcel from Suri tucked under one arm.',
    via: [79, 55],
    errand: 'Fitting the brass spyglass',
    clue: 'The school bell jumps into focus. Nell is waving something blue.',
    tile: [76, 55],
    action: 'Keeping watch with Iona',
    reply:
      'She changed the ribbon! Would you take her this end of the spool? We could tie a flag to every boat on the sound.',
  },
  {
    name: 'A flag for every boat',
    destination: 'Rosebank',
    gold: 1000,
    cost: [
      [10, 8],
      [6, 4],
      [16, 2],
    ],
    dock: 1,
    author: 0,
    story:
      'Nell’s class is meeting at the orchard pier to launch little wooden boats. Pip has the timber, lunch and Iona’s spool of ribbon. The Letter Tree makes a fine place to cut the streamers.',
    via: [67, 25],
    errand: 'Cutting ribbons at the Letter Tree',
    clue: 'Every branch gets a bow, even the crooked one that points toward Fir Hollow.',
    tile: [77, 35],
    action: 'Launching the school flotilla',
    reply:
      'Mine has a blue sail. The wind took it round the bend with a letter in it. I hope somebody finds it.',
  },
  {
    name: 'The smallest mail boat',
    destination: 'Alder Post',
    gold: 1400,
    cost: [
      [34, 2],
      [30, 2],
      [32, 4],
    ],
    dock: 2,
    author: 3,
    story:
      'Kit found a tiny blue sail on the southern bank. The damp letter needs drying by the hives. Pip has promised to bring supper for the sorting room.',
    via: [17, 55],
    errand: 'Drying a letter at Honeymead',
    clue: 'As the paper dries a row of names appears. Every last person in the valley is invited.',
    tile: [47, 56],
    action: 'Reading Nell’s invitation with Kit',
    reply:
      'Please come to the landing at dusk. Bring a plate, a chair and someone you miss. There’s room at the table.',
  },
  {
    name: 'Both shores, one table',
    destination: 'Lantern Landing',
    gold: 1600,
    cost: [
      [27, 3],
      [17, 2],
      [9, 3],
      [34, 1],
    ],
    dock: 0,
    author: 0,
    story:
      'A supper for both shores. Maple has the long table. The children are setting a place for everyone who helped the night post find its way home.',
    via: [50, 14],
    errand: 'Helping Maple pack the supper',
    clue: 'Maple saves the first slice of cake for the person who carried the invitations.',
    tile: [43, 31],
    action: 'Ringing the supper bell',
    reply:
      'I can see Gran from here, and she can see me. Pip, there’s a letter for you in the tree. It’s next week’s picnic order.',
  },
]
// Older saves may already have one of these orders on the boat.
const rounds: Delivery[] = [
  {
    ...cargo[0],
    name: 'The orchard exchange',
    story:
      'The pupils are trading strawberry runners for old varieties of apple. Their picnic basket goes by way of the Letter Tree.',
    errand: 'Collecting seed envelopes',
    clue: 'The lowest branch holds a packet of seeds labelled “for the bees”.',
    action: 'Trading seeds at Rosebank',
    reply: 'We put your name on a row of carrots. They’re the crooked ones by the gate.',
  },
  {
    ...cargo[1],
    name: 'The long watch',
    story:
      'A late boat is due in. Iona needs the tide tables from Kit and a pantry full of food for the watch.',
    errand: 'Picking up the tide tables',
    clue: 'Kit circles high tide in red ink.',
    action: 'Stocking the lighthouse pantry',
    reply: 'A slice of cheese, a hunk of bread and a whale off the headland. A very good shift.',
  },
  {
    ...cargo[2],
    name: 'A glass night sky',
    story:
      'Suri is making a stained glass sky for the school. She needs a chart from the observatory, scales, crystal and a pearl for the moon.',
    errand: 'Tracing constellations',
    clue: 'Pip traces seven stars in the shape of a little boat.',
    action: 'Setting stars in the window',
    reply: 'Watch what happens at sunrise. The children get a sky full of stars on their desks.',
  },
  {
    ...cargo[3],
    name: 'Visitors on the rocks',
    story:
      'There are new nests below the tower. Pip will count the chicks through the spyglass and bring breakfast to Iona.',
    errand: 'Counting gulls through the glass',
    clue: 'One, two, three … four little grey heads peep above the rocks.',
    action: 'Reporting the count to Iona',
    reply: 'By this time next year those chicks will know the crossing as well as Ollie.',
  },
  {
    ...cargo[4],
    name: 'The blue sail regatta',
    story:
      'Time for the next model boat race. Nell needs lunch, timber for new hulls and some spare ribbon from the grove.',
    errand: 'Gathering spare ribbons',
    clue: 'The blue ribbons are gone. Today’s sails will be gold.',
    action: 'Starting the school boat race',
    reply: 'I let the littlest ones start first. Next year I should give them less of a head start.',
  },
  {
    ...cargo[5],
    name: 'The sorting room',
    story:
      'It’s a busy night for the post. Kit needs a fresh block of sealing wax from the hives and a meal for the tired sorters.',
    errand: 'Collecting wax at Honeymead',
    clue: 'Warm wax smells like a field of clover.',
    action: 'Helping Kit sort the mail',
    reply: 'Forty letters and no smudges. There’s a clean corner on the desk for your plate.',
  },
  {
    ...cargo[6],
    name: 'Supper on the pier',
    story:
      'Nell put an invitation in every mailbox. Maple is counting on Pip to bring pies, preserves and enough cheese for both shores.',
    errand: 'Laying out plates with Maple',
    clue: 'Maple finds another chair. There is always one more guest.',
    action: 'Calling both shores to supper',
    reply: 'We saved you a seat between me and Gran. You can see the little boats from here.',
  },
]
// Addresses are one-based. A parcel, its reply and the journal all resolve
// the same letter even across midnight, a season change or an app restart.
export function letterFor(w: World, number: number): Delivery {
  if (number <= cargo.length) return cargo[number - 1]
  const classic = Math.max(cargo.length, w.stats.lastClassicLetter || 0)
  if (number <= classic) return rounds[(number - 1) % cargo.length]
  return recurringLetter(cargo, number - classic - 1, (classic - 1) % cargo.length)
}
export const deliveryFor = (w: World) => letterFor(w, (w.stats.letters || 0) + 1)

export const chapterReady = (w: World) =>
  !!chapters[w.chapter]?.goals.every(([k, , n]) => (w.stats[k] || 0) >= n)

export function currentStory(w: World) {
  const chapter = chapters[w.chapter]
  if (chapter) return { name: chapter.name, story: chapter.story, delivered: false }
  const n = w.stats.letters || 0
  const delivered = n > 0 && w.stats.sailed === w.day && !w.stats.parcel
  const route = delivered ? letterFor(w, n) : deliveryFor(w)
  return {
    name: route.name,
    story: delivered ? correspondents[route.author].name + ' · “' + route.reply + '”' : route.story,
    delivered,
  }
}
