import type { Delivery } from './story'

// One round tells a small story about both shores. Each of the first six
// errands can happen independently. Nell hosts the closing supper on the pier.
// Scripts follow the cargo routes in order, inheriting their costs and stops.
type Scene = (
  subject: string,
) => [name: string, story: string, errand: string, clue: string, action: string, reply: string]
type Round = { subjects: string[]; scenes: Scene[] }

const seeds: Round = {
  subjects: [
    'Honeybell',
    'Red Kite',
    'Little Comet',
    'Grandad’s Gold',
    'Button Moon',
    'Marble',
    'Foxglove Hill',
    'Wren’s Egg',
  ],
  scenes: [
    (s) => [
      'The class garden',
      `Nell’s picnic basket has a pocket for seed packets. The class is looking for an old tomato called ${s}.`,
      'Feeling along the low branches',
      'An envelope rattles against the bark. Six seeds and a tiny map of the garden.',
      'Sowing seeds with Nell',
      `We drew ${s} on the lid of a lunch tin. That’s our seed library. You can borrow anything.`,
    ],
    (s) => [
      'A windowsill at sea',
      `Iona can spare a sunny window for ${s}. Kit has the planting notes. Pip has bread, cheese and pumpkins for soup.`,
      'Copying the planting notes',
      'Kit underlines the bit about turning the pot a quarter turn each morning.',
      'Making room in Iona’s window',
      `I’ll turn ${s} when I wind the clock. I’m glad of the company up here.`,
    ],
    (s) => [
      'A jar with a star',
      `Suri needs crystal, pearl and silver scales for an airtight seed jar. Starwatch keeps a drawing of the old ${s} label.`,
      'Tracing the seed label',
      'There is a little star where the stalk should be.',
      'Etching a mark in the glass',
      `The ${s} jar is as thick as my thumb. Even Nell’s lunch tin can’t break it.`,
    ],
    (s) => [
      'The sheltered patch',
      `Which garden is safe from salt spray? Over eggs and honey bread Iona will help pick a spot for ${s}.`,
      'Watching the wind in the grass',
      'The grass lies flat by the rocks. Inside the low wall it hardly moves.',
      'Marking out a little bed',
      `The wall will keep ${s} warm. The gulls and I have agreed to share the path.`,
    ],
    (s) => [
      'A box for the crossing',
      `Nell needs timber for a travelling seed chest and lunch for the carpenters. Its first passengers will be ${s} seedlings.`,
      'Measuring a bundle of pots',
      'Someone has tied the pots together with a very familiar blue ribbon.',
      'Fitting handles on the chest',
      `I wrote “${s}” on both sides. That way the tomatoes know their own boat.`,
    ],
    (s) => [
      'Seed post',
      `Kit is trialling a seed exchange by mail. Pip brings cake, mushrooms and honey, with a stop at the hives for wax.`,
      'Testing a little wax seal',
      `A thumbprint is just the right size for a ${s} seed.`,
      'Packing the first envelopes',
      'Leave the top flap loose. There’s room for a note about the person who saved the seeds.',
    ],
    (s) => [
      'The long garden table',
      `The seed library is open. Maple has room beside the preserves and cake for a plate of ${s} tomatoes.`,
      'Slicing the very first tomato',
      'Maple sets the seeds on a folded napkin to dry.',
      'Passing the plate round the pier',
      `Pip, the first loan came back today. Six little ${s} seeds went out and a whole plate came home.`,
    ],
  ],
}

const theatre: Round = {
  subjects: [
    'Midge the mouse',
    'Bramble the bear',
    'Pipkin the snail',
    'Tuck the tortoise',
    'Fern the fox',
    'Moss the mole',
    'Pearl the puffin',
    'Ada the ant',
    'Basil the badger',
  ],
  scenes: [
    (s) => [
      'Someone to play the sea',
      `The school play is about ${s} crossing the sound. Nell has called a picnic rehearsal, and one part is still open.`,
      'Reading the casting notice',
      '“Wanted. Someone with two arms who can wave a blue sheet.”',
      'Rehearsing the waves with Nell',
      `When ${s} fell in, you caught the whole boat. I think the sea deserves a bow.`,
    ],
    (s) => [
      'The keeper’s lines',
      `Iona has a part in the play. Pip brings supper and a copy of the script from Alder Post.`,
      'Picking up a large-print script',
      `Kit has put a star beside “Come home, ${s}!”`,
      'Running lines over supper',
      'After so many years talking to ships, you’d think I could manage one line in front of a class.',
    ],
    (s) => [
      'A moon on a string',
      `Suri is making a stage moon from crystal, pearl and carp scales. It needs to follow ${s} across the painted sky.`,
      'Checking the arc of the moon',
      'A thread pinned to the star chart makes a perfect curve.',
      'Hanging the moon for a test',
      'It squeaks on the way up. The children think that’s what the real one sounds like now.',
    ],
    (s) => [
      'A box of thunder',
      `Over breakfast Iona is teaching Pip how to make the sound of a storm. A handful of pebbles will do.`,
      'Choosing pebbles on the shore',
      'The round ones rumble. The flat ones make a very convincing clap.',
      'Turning the thunder box',
      `When ${s} gets frightened, let the last little stone roll out. That’s the rain stopping.`,
    ],
    (s) => [
      'The smallest stage',
      `Nell has lunch for the stage crew and a sketch of a folding theatre. Pip brings the boards to the orchard pier.`,
      'Finding the sketch in the grove',
      `There’s a little trapdoor just wide enough for ${s}.`,
      'Raising the painted curtain',
      'The grown-ups have to sit down to see. At last everyone is the right height.',
    ],
    (s) => [
      'Tickets for two',
      `Kit has promised a seat to everyone on the post route. Honey cake and mushrooms will keep the ticket office going.`,
      'Picking up a tiny bee stamp',
      'Each little bee admits one grown-up and a child of any age.',
      'Stamping tickets with Kit',
      `One envelope came back addressed to ${s}. It contained a fan letter, before opening night!`,
    ],
    (s) => [
      'Curtain call',
      `The stage is up on the landing. Maple has promised cheese, jam and cake for the cast of “${s} goes to sea”.`,
      'Saving a slice for the crew',
      'Maple cuts the cake in the shape of a little boat.',
      'Calling the cast back for a bow',
      `They clapped so long that ${s} had to sail home twice. We could hear Gran laughing from backstage.`,
    ],
  ],
}

const archive: Round = {
  subjects: [
    'brass button',
    'blue marble',
    'tiny silver spoon',
    'wooden whistle',
    'green glass bead',
    'painted shell',
    'copper penny',
    'bone domino',
    'little iron key',
    'porcelain fish',
  ],
  scenes: [
    (s) => [
      'Show and tell',
      `Pip is taking a picnic and a mystery to school. What can the class find out about a ${s} from Gran’s mailbag?`,
      'Reading a scrap of old paper',
      'The wrapper says “Found on the passenger deck”. There is no date.',
      'Taking questions from the class',
      `We wrote down sixteen possible owners of the ${s}. Five of them are pirates.`,
    ],
    (s) => [
      'A pocketful of crossings',
      `Kit has the old passenger lists. Iona has a pot of soup on the stove. Pip will bring bread and cheese to share.`,
      'Checking the passenger lists',
      'One little passenger made the crossing every day for a whole summer.',
      'Reading the names to Iona',
      `Oh, the ${s}! A child used to hold it tight all the way across. It made the water feel smaller.`,
    ],
    (s) => [
      'Under a lens',
      `Can Suri read the marks on Gran’s ${s}? A lens of polished crystal and a silvered backing might help.`,
      'Borrowing a reading stand',
      'The smallest stand at Starwatch fits in Pip’s pocket.',
      'Turning the lens to the light',
      'Two tiny letters, O and K. Initials? Or someone sending word that they’d arrived safely?',
    ],
    (s) => [
      'A signal for home',
      `Iona wants to show Pip how children used to signal the ferry from the rocks. Pip is bringing breakfast for two.`,
      'Looking for a painted mark',
      'Two faded letters on the shore. O and K, each taller than Pip.',
      'Comparing the two marks',
      `I remember a little hand waving a ${s}. We’d flash the lamp twice to say we’d seen it.`,
    ],
    (s) => [
      'A quiet corner',
      `The school is building a display case for a ${s} from the old ferry. Pip has planks, bread and greens for the crew.`,
      'Choosing felt for the lining',
      'Nell has left three squares in the tree. The softest is the colour of deep water.',
      'Setting the case on the pier',
      'I left the lid loose. People remember things better when they can hold them.',
    ],
    (s) => [
      'The lost property book',
      `Kit is binding the loose pages of the ferry’s old ledger. Supper and honey from the farm will see the job through.`,
      'Waxing the binding thread',
      'The thread slides through the paper without a single tear.',
      'Stitching the ledger together',
      `Here’s our ${s}. Someone crossed out “lost” in green ink and wrote “to keep for the next child”.`,
    ],
    (s) => [
      'The next crossing',
      `Maple has invited the whole valley for stories and supper. Gran’s old ${s} has a place of honour beside the cake.`,
      'Wrapping a piece for the ferry',
      'There’s a small passenger on the last boat who’s never been out on the water.',
      'Walking a new friend aboard',
      `We lent the ${s} to a little boy. He held it tight. When we got in he asked to go round again.`,
    ],
  ],
}

const stars: Round = {
  subjects: [
    'whale',
    'swallow',
    'teapot',
    'sailboat',
    'hare',
    'kite',
    'turtle',
    'pear tree',
    'seahorse',
    'fiddle',
    'heron',
  ],
  scenes: [
    (s) => [
      'Stars in a lunchbox',
      `Nell needs fruit, carrots and jam for a picnic after dark. The class is looking for a ${s} in the stars.`,
      'Collecting a folded star chart',
      'Pinholes in the paper let the light through.',
      'Joining the dots at school',
      `If you hold it one way it’s a ${s}. Turn it over and it’s a map of the crumbs on my desk.`,
    ],
    (s) => [
      'The keeper’s almanac',
      `When will the ${s} rise over the bay? Kit has an old almanac for Iona. Pip has supper for the watch.`,
      'Finding the page with the ribbon',
      'In the margin someone has written “Just after the last ferry”.',
      'Setting the clock with Iona',
      'For once the little hand points to the sky instead of the timetable.',
    ],
    (s) => [
      'The sky in a bottle',
      `Suri wants to make a ${s} from four sun crystals, a pearl and a few bright scales. Starwatch has the pattern.`,
      'Copying the pattern from the dome',
      'Four bright points and a fifth so faint it only shows up in the corner of your eye.',
      'Lighting a lantern with Suri',
      'I left the smallest star clear. You can see your own eye looking back at you.',
    ],
    (s) => [
      'Light on the water',
      `Pip is fetching eggs, wheat and honey for Iona’s breakfast. There’s time to check the angle of the spyglass.`,
      'Turning the glass towards the bay',
      'The water below the tower is as still as a sheet of blue glass.',
      'Sharing the view with Iona',
      `If the tide holds still, we’ll have a ${s} above us and another one below.`,
    ],
    (s) => [
      'Room for a telescope',
      `Nell needs boards for a viewing platform at the pier. The builders have asked for bread and cabbage soup.`,
      'Fetching a length of knotted cord',
      'One knot for each pair of feet. Small feet count just as much as big ones.',
      'Testing the new platform',
      `Now even the smallest person in Rosebank will get to see the ${s}.`,
    ],
    (s) => [
      'An envelope of wishes',
      `The post is collecting wishes for the night of the ${s}. Kit has asked for cake, honey and mushrooms for the volunteers.`,
      'Bringing back beeswax candles',
      'The beekeeper sends a wish folded into the shape of a flower.',
      'Hanging wishes by the windows',
      'All those envelopes against the candlelight. It looks as if the whole sky wrote to us.',
    ],
    (s) => [
      'The lights go down',
      `Everyone is bringing something to the landing to watch the ${s} rise. Maple needs the last few things for supper.`,
      'Packing lanterns with Maple',
      'Maple shows Pip how to turn a bowl upside down over a candle.',
      'Dimming the lights on the pier',
      `There it was, the ${s}! Nobody said anything for a whole minute. Even the spoons went quiet.`,
    ],
  ],
}

const projects = [seeds, theatre, archive, stars]
export function recurringLetter(routes: Delivery[], index: number, previous: number): Delivery {
  const round = Math.floor(index / routes.length)
  const year = Math.floor(round / projects.length)
  const project = projects[round % projects.length]
  const subject = project.subjects[year % project.subjects.length]

  // Deal each crossing once per project. Walk the permutations of the first
  // six stops with a stride coprime to 6!, retaining the supper as a finale.
  const stops = [0, 3, 5, 4, 1, 2]
  let permutation = (round * 137) % 720
  for (let i = 0; i < stops.length - 1; i++) {
    const size = stops.length - i
    const j = i + (permutation % size)
    ;[stops[i], stops[j]] = [stops[j], stops[i]]
    permutation = Math.floor(permutation / size)
  }
  if (round === 0 && previous === stops[0]) {
    ;[stops[0], stops[1]] = [stops[1], stops[0]]
  }
  const route = stops[index % routes.length] ?? 6
  const [name, story, errand, clue, action, reply] = project.scenes[route](subject)
  return { ...routes[route], name, story, errand, clue, action, reply }
}
