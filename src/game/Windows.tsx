import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronLeft, Coins, Heart, MapPin, Star, X } from 'lucide-react'
import { iconStyle, sprite, type Sheet } from './art'
import { places } from './map'
import { clockText, req, type Game } from './play'
import {
  closeFriends,
  favors,
  chapterReady,
  chapters,
  crops,
  has,
  items,
  people,
  prices,
  recipes,
  seasons,
  seasonsOf,
  skills,
  tools,
  treats,
  upgradesList,
  weather,
  type Scene,
} from './state'
import { terrain } from './terrain'

export function Art({ sheet = 'items', i, size = 32 }: { sheet?: Sheet; i: number; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="art"
      style={{ ...iconStyle(sheet, i), width: size, maxHeight: size * 1.26 }}
    />
  )
}
export function Item({ id, size = 32 }: { id: number; size?: number }) {
  const [sheet, i] = sprite(id)
  return <Art sheet={sheet} i={i} size={size} />
}
const titles: Record<Scene, string> = {
  pack: 'Backpack',
  journal: 'Quest journal',
  map: 'Valley map',
  guide: 'Field guide',
  home: 'Farmhouse',
  market: 'Bramble Market',
  bakery: 'Maple’s Bakery',
  barn: 'Clover Barn',
  brew: 'Farmhouse kitchen',
  talk: 'Neighbors',
  fish: 'Gone fishing',
  night: 'A new morning',
  mine: 'Starlit Mine',
  festival: 'The first crossing',
  craft: 'Workshop',
  seeds: 'Seed pouch',
  well: 'Well',
  tools: 'Upgrades',
  beacon: 'Ferry Beacon',
  mill: 'Windfall Mill',
  friends: 'Friendships',
  radio: 'Radio',
  pause: 'Take a break',
}
function Entry({
  icon,
  title,
  detail,
  children,
}: {
  icon: ReactNode
  title: string
  detail?: string
  children?: ReactNode
}) {
  return (
    <div className="v-entry">
      <div className="v-entry-icon">{icon}</div>
      <div className="v-grow">
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </div>
      {children}
    </div>
  )
}
export function Gold({ n }: { n: number }) {
  return (
    <span className="gold">
      <Coins size={16} />
      {n.toLocaleString()}
    </span>
  )
}
export function Meter({ value, max }: { value: number; max: number }) {
  return (
    <div className="v-meter">
      <i style={{ width: Math.min(100, (value / max) * 100) + '%' }} />
    </div>
  )
}
export function JournalPage({ g }: { g: Game }) {
  const w = g.w,
    ch = chapters[w.chapter]
  const [tab, setTab] = useState(0)
  return (
    <>
      <div className="v-tabs">
        {['Story', 'Neighbors', 'Skills', 'Diary'].map((s, i) => (
          <button key={s} className={tab === i ? 'v-picked' : ''} onClick={() => setTab(i)}>
            {s}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          {ch ? (
            <>
              <div className="chapter">
                <small>Chapter {w.chapter + 1} of 8</small>
                <h3>{ch.name}</h3>
                <p>{ch.story}</p>
              </div>
              {ch.goals.map(([id, name, n]) => {
                const done = Math.min(n, w.stats[id] || 0)
                return (
                  <Entry key={id} icon={done === n ? <Check /> : <Star />} title={name}>
                    <span>
                      {done} / {n}
                    </span>
                  </Entry>
                )
              })}
              <div className="v-actions">
                <span>
                  Reward <Gold n={ch.gold} /> + 40 XP
                </span>
                <button className="v-primary" disabled={!chapterReady(w)} onClick={() => g.claim()}>
                  Claim reward
                </button>
              </div>
            </>
          ) : (
            <div className="chapter">
              <small>Eight chapters complete</small>
              <h3>Keeper of the light</h3>
              <p>
                The ferries sail again. You can keep farming, perfect your skills and host another
                lantern night at the beacon.
              </p>
            </div>
          )}
          <div className="chapter-track">
            {chapters.map((c, i) => (
              <span
                title={c.name}
                key={i}
                className={w.chapter > i ? 'done' : w.chapter === i ? 'current' : ''}
              >
                {w.chapter > i ? <Check size={13} /> : i + 1}
              </span>
            ))}
          </div>
        </>
      )}
      {tab === 1 &&
        people.map((p, i) => {
          const [id, n] = p.orders[w.requests[i] % 3]
          return (
            <Entry
              key={p.name}
              icon={<Art sheet="people" i={12 + i} size={46} />}
              title={p.name + ' · ' + p.job}
              detail={
                'Loves ' +
                items[p.likes] +
                ' · Wants ' +
                n +
                ' ' +
                items[id] +
                ' · ' +
                w.requests[i] +
                ' delivered · ' +
                (closeFriends(w, i) ? 'Unlocked' : 'At 10 friendship') +
                ' · ' +
                favors[i]
              }
            >
              <span className="v-bond">
                <Heart size={15} fill="currentColor" />
                {w.bonds[i]}
              </span>
              {!w.room && (
                <button
                  onClick={() => {
                    const t = g.villagers[i]
                    g.show(null)
                    g.aim(g.targetAt(t.x, t.y))
                  }}
                >
                  Find
                </button>
              )}
            </Entry>
          )
        })}
      {tab === 2 && (
        <>
          {skills.map((s, i) => (
            <Entry
              key={s}
              icon={<Item id={[5, 2, 4, 17][i]} />}
              title={s + ' · Lv. ' + (1 + Math.floor(w.skills[i] / 25))}
              detail={
                [
                  '100 XP gives +1 to every harvest',
                  'Every 50 combined skill XP grants +5 max energy',
                  'Every fourth catch yields a pearl',
                  '100 XP improves selling prices by 20%',
                ][i]
              }
            >
              <b>{w.skills[i]} XP</b>
            </Entry>
          ))}
          <p>Each quest and new skill earns farm XP. Tools improve at Windfall Mill.</p>
        </>
      )}
      {tab === 3 && (
        <>
          {w.history.map((line, i) => (
            <p key={i} className="v-history">
              {line}
            </p>
          ))}
        </>
      )}
    </>
  )
}
function Market({ g }: { g: Game }) {
  const [tab, choose] = useState(0)
  const w = g.w
  return (
    <>
      <div className="v-tabs">
        {['Buy seeds', 'Sell produce', 'Supplies'].map((label, i) => (
          <button key={i} className={i === tab ? 'v-picked' : ''} onClick={() => choose(i)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 0 &&
        crops.map((crop, i) => (
          <Entry
            key={i}
            icon={<Item id={5 + i} size={38} />}
            title={crop.name + ' · ' + w.seeds[i] + ' seeds'}
            detail={
              crop.days + ' night' + (crop.days === 1 ? '' : 's') + ' · Bonus in ' + seasons[crop.season]
            }
          >
            <button onClick={() => g.purchase(i, 1)}>
              +1 <Gold n={crop.cost} />
            </button>
            <button onClick={() => g.purchase(i, 5)}>
              +5 <Gold n={5 * crop.cost} />
            </button>
          </Entry>
        ))}
      {tab === 1 && (
        <>
          {!w.bag.some((n, i) => n && prices[i]) && (
            <p>Your pack is empty. Harvest a crop or gather berries around the village.</p>
          )}
          {w.bag.map((n, i) =>
            n > 0 && prices[i] ? (
              <Entry
                key={i}
                icon={<Item id={i} />}
                title={items[i] + ' × ' + n}
                detail={g.value(i) + ' coins each'}
              >
                <button onClick={() => g.sell(i, 1)}>Sell one</button>
                <button onClick={() => g.sell(i, n)}>
                  All <Gold n={n * g.value(i)} />
                </button>
              </Entry>
            ) : null,
          )}
        </>
      )}
      {tab === 2 && (
        <>
          <p>Run low on energy? Pack a snack. Artisan goods and animal feed are always in stock.</p>
          {[8, 16, 15, 14, 25, 30].map((i) => {
            const cost = Math.ceil(prices[i] * 2.75)
            return (
              <Entry
                key={i}
                icon={<Item id={i} />}
                title={items[i]}
                detail={treats[i] ? '+' + treats[i] + ' energy' : 'Barn feed'}
              >
                <button
                  disabled={g.f.coins < cost}
                  onClick={() => {
                    g.f.coins -= cost
                    w.bag[i]++
                    g.ping('Purchased ' + items[i] + '.')
                  }}
                >
                  Buy <Gold n={cost} />
                </button>
              </Entry>
            )
          })}
        </>
      )}
    </>
  )
}
function Talk({ g }: { g: Game }) {
  const w = g.w,
    i = g.person,
    person = people[i],
    bond = w.bonds[i]
  const [id, n] = person.orders[w.requests[i] % 3]
  return (
    <>
      <div className="v-talk">
        <Art i={12 + i} sheet="people" size={90} />
        <div>
          <small>
            {person.job} · {bond} friendship
          </small>
          <h3>{person.name}</h3>
          <p>{person.lines[bond < 3 ? 0 : bond < 8 ? 1 : 2]}</p>
        </div>
      </div>
      <p>
        <b>{closeFriends(w, i) ? 'Close friends' : 'At 10 friendship'}</b> · {favors[i]}
      </p>
      <Entry
        icon={<Item id={id} />}
        title={'Request · ' + n + ' ' + items[id]}
        detail={'Carrying ' + w.bag[id] + ' · Earn ' + (prices[id] * n + 45) + ' coins and 3 friendship'}
      >
        <button disabled={w.bag[id] < n} onClick={() => g.order()}>
          Deliver
        </button>
      </Entry>
      <Entry
        icon={<Heart />}
        title={'Favorite gift · ' + items[person.likes]}
        detail="One gift per day. Favorites earn twice the friendship."
      >
        <button
          disabled={w.given[i] === w.day}
          onClick={() => {
            g.giftMode = !g.giftMode
            g.update(false)
          }}
        >
          {w.given[i] === w.day ? 'Gift given' : 'Give gift'}
        </button>
      </Entry>
      {g.giftMode && (
        <div className="v-gifts">
          {w.bag.map((n, i) =>
            n && prices[i] ? (
              <button key={i} onClick={() => g.gift(i)}>
                <Item id={i} size={22} /> {items[i]}
              </button>
            ) : null,
          )}
          {!w.bag.some((n, i) => n && prices[i]) && <p>Gather something to share first.</p>}
        </div>
      )}
    </>
  )
}
function MapPage({ g }: { g: Game }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const c = canvas.getContext('2d')!
    const surface = terrain({ ...g.w, room: 0 })
    c.drawImage(surface, 0, 0, canvas.width, canvas.height)
  }, [g])
  return (
    <>
      <p>Select a destination to walk there. Move with the arrow keys to stop.</p>
      <div className="v-map">
        <canvas width={720} height={528} ref={ref} />
        {places.map(([name, x, y], i) => (
          <button
            key={name}
            onClick={() => g.walk([x, y])}
            style={{ left: ((x + 0.5) / 60) * 100 + '%', top: ((y + 0.5) / 44) * 100 + '%' }}
          >
            {i < 6 ? (
              <Art sheet="buildings" i={[0, 1, 2, 3, 4, 5][i]} size={37} />
            ) : (
              <Item id={[29, 4, 10][i - 6]} />
            )}
            <b>{name}</b>
          </button>
        ))}
        <span
          className="v-you"
          style={{ left: ((g.w.x + 0.5) / 60) * 100 + '%', top: ((g.w.y + 0.5) / 44) * 100 + '%' }}
        >
          <MapPin fill="#ffe47c" size={21} />
        </span>
      </div>
      <div className="v-actions">
        <span>Currently in {g.title}</span>
        <button
          onClick={() => {
            g.teleport(0, 18, 18)
            g.show(null)
            g.ping('Back at Starling Farm.')
          }}
        >
          Recall home
        </button>
      </div>
    </>
  )
}
function Pack({ g }: { g: Game }) {
  const w = g.w
  return (
    <>
      <div className="v-actions">
        <b>
          Energy {w.energy} / {g.energy}
        </b>
        <button onClick={() => g.show('seeds')}>
          <Item id={18} size={20} />
          Seed pouch
        </button>
      </div>
      {!w.bag.some(Boolean) && <p>Pick a ripe vegetable or forage a berry bush to get started.</p>}
      {w.bag.map((n, i) =>
        n ? (
          <Entry
            key={i}
            icon={<Item id={i} size={35} />}
            title={items[i] + ' × ' + n}
            detail={
              prices[i]
                ? g.value(i) + ' coins each' + (treats[i] ? '   ·   +' + treats[i] + ' energy' : '')
                : i === 31
                  ? 'A missing piece of the ferry beacon.'
                  : 'Place on bare grass in the farm beds.'
            }
          >
            {treats[i] && (
              <button disabled={w.energy === g.energy} onClick={() => g.eat(i)}>
                Eat
              </button>
            )}
            {(i === 28 || i === 29) && (
              <button
                disabled={!!w.room}
                onClick={() => {
                  g.select(0)
                  g.placing = i
                  g.show(null)
                  g.ping('Select an empty square inside your farm beds.')
                }}
              >
                Place
              </button>
            )}
          </Entry>
        ) : null,
      )}
      <p>
        Sell goods at Bramble Market. Use your kitchen or workshop inside the farmhouse to make new
        items.
      </p>
    </>
  )
}
function Fish({ g }: { g: Game }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    const tick = () => {
      if (ref.current) ref.current.style.left = g.fishingPosition * 100 + '%'
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [g])
  return (
    <div className="v-fish">
      <Item id={13} size={68} />
      <h3>Reel it in!</h3>
      <p>
        Press Space or tap Reel when the marker enters the green zone. Hit it twice to land your catch.
      </p>
      <div className="catch-bar">
        <i
          style={{
            width: g.fishingWidth * 100 + '%',
            left: (g.fishCenter - g.fishingWidth / 2) * 100 + '%',
          }}
        />
        <b ref={ref} />
      </div>
      <button className="v-primary" onClick={() => g.reel()}>
        Reel · {g.fishWins} / 2
      </button>
    </div>
  )
}
function Contents({ g }: { g: Game }) {
  const w = g.w
  switch (g.scene) {
    case 'journal':
      return <JournalPage g={g} />
    case 'pack':
      return <Pack g={g} />
    case 'talk':
      return <Talk g={g} />
    case 'map':
      return w.room ? (
        <>
          <p>Step back outside to explore the valley.</p>
          <button
            className="v-primary"
            onClick={() => {
              g.teleport(0, 18, 18)
              g.show(null)
            }}
          >
            Recall home
          </button>
        </>
      ) : (
        <MapPage g={g} />
      )
    case 'market':
      return <Market g={g} />
    case 'bakery':
      return (
        <>
          <div className="v-talk">
            <Art i={13} sheet="people" size={72} />
            <div>
              <h3>Fresh from the oven</h3>
              <p>
                Stay for a bite or take something on the road. The first breakfast here each day is on
                the house.
              </p>
            </div>
          </div>
          <Entry
            icon={<Item id={16} />}
            title="Tea & toast"
            detail="Restore 20 energy here at the counter."
          >
            <button
              disabled={w.stats.breakfast === w.day || w.energy === g.energy}
              onClick={() => {
                w.stats.breakfast = w.day
                w.energy = Math.min(g.energy, w.energy + 20)
                g.ping('Enjoyed breakfast with Maple.')
              }}
            >
              {w.stats.breakfast === w.day ? 'Served today' : 'Sit down'}
            </button>
          </Entry>
          {[16, 17, 27, 34].map((i) => {
            const cost = Math.ceil(prices[i] * 2.5)
            return (
              <Entry
                key={i}
                icon={<Item id={i} />}
                title={items[i]}
                detail={'+' + treats[i] + ' energy · In your pack ' + w.bag[i]}
              >
                <button
                  disabled={g.f.coins < cost}
                  onClick={() => {
                    g.f.coins -= cost
                    w.bag[i]++
                    g.ping('Packed ' + items[i] + '.')
                  }}
                >
                  Buy <Gold n={cost} />
                </button>
              </Entry>
            )
          })}
        </>
      )
    case 'seeds':
      return (
        <>
          <p>
            Choose what to plant in tilled soil. All seeds grow year-round. Crops in their favorite
            season yield an extra item.
          </p>
          {crops.map((c, i) => (
            <Entry
              key={i}
              icon={<Item id={5 + i} size={37} />}
              title={c.name + ' × ' + w.seeds[i]}
              detail={
                c.days +
                ' watered night' +
                (c.days > 1 ? 's' : '') +
                ' · ' +
                c.sell +
                ' coins each · ' +
                seasons[c.season]
              }
            >
              <button
                disabled={!w.seeds[i]}
                onClick={() => {
                  w.seed = i
                  g.select(3)
                  g.show(null)
                  g.ping(c.name + ' seeds selected.')
                }}
              >
                {i === w.seed ? <Check size={14} /> : null}Select
              </button>
            </Entry>
          ))}
        </>
      )
    case 'fish':
      return <Fish g={g} />
    case 'mine':
      return (
        <>
          <div className="v-talk">
            <Art sheet="buildings" i={5} size={94} />
            <div>
              <h3>Five chambers below</h3>
              <p>
                Find a shard in each golden chest. Break three rocks per floor to open the ladder to the
                north. Return by the stairs to the south.
              </p>
            </div>
          </div>
          {!w.best ? (
            <Entry
              icon={<Item id={10} />}
              title="Repair the entrance"
              detail={'Timber ' + w.bag[10] + '/6 · Stone ' + w.bag[11] + '/4'}
            >
              <button onClick={() => g.enterMine(1)}>Repair & enter</button>
            </Entry>
          ) : (
            Array.from({ length: w.best }, (_, i) => (
              <Entry
                key={i}
                icon={<Item id={12} />}
                title={'Floor ' + (i + 1)}
                detail={w.stats['chest' + (i + 1)] ? 'Fragment recovered' : 'Chest waiting'}
              >
                <button onClick={() => g.enterMine(i + 1)}>Enter</button>
              </Entry>
            ))
          )}
        </>
      )
    case 'beacon':
      return (
        <>
          <div className="v-talk">
            <Art sheet="nature" i={10} size={66} />
            <div>
              <h3>{w.stats.lit ? 'The light returns' : 'A dark lantern'}</h3>
              <p>
                {w.chapter < 6
                  ? 'A broken lens hangs in the tower. Follow the story in your quest journal to restore it.'
                  : !w.stats.lit
                    ? 'Place three lamps on the farm and repair the lantern with five star fragments and three sun crystals.'
                    : 'The ferryman is ready. Return after 6 PM to celebrate with the village.'}
              </p>
            </div>
          </div>
          <div className="v-actions">
            <button onClick={() => g.show('journal')}>Quest journal</button>
            {w.chapter === 6 && !w.stats.lit && (
              <button className="v-primary" onClick={() => g.light()}>
                Restore beacon
              </button>
            )}
            {w.chapter >= 7 &&
              w.completedDay !== w.day &&
              (w.time < 1080 ? (
                <button
                  onClick={() => {
                    w.time = 1080
                    g.update(true)
                  }}
                >
                  Wait for dusk
                </button>
              ) : (
                <button className="v-primary" onClick={() => g.light()}>
                  Ring the bell
                </button>
              ))}
          </div>
          {w.stats.festival > 0 && (
            <>
              <div className="v-talk">
                <Art sheet="harbor" i={9} size={100} />
                <div>
                  <small>Ferry route · {g.freight.destination}</small>
                  <h3>{g.freight.name}</h3>
                  <p>{g.freight.story}</p>
                </div>
              </div>
              {g.freight.cost.map(([id, n]) => (
                <Entry key={id} icon={<Item id={id} />} title={items[id]}>
                  <b>
                    {w.bag[id]} / {n}
                  </b>
                </Entry>
              ))}
              <div className="v-actions">
                <span>
                  {w.stats.shipments || 0} trips · <Gold n={g.freight.gold} /> + 50 XP
                </span>
                <button
                  className="v-primary"
                  disabled={w.stats.sailed === w.day || !has(w, g.freight.cost)}
                  onClick={() => g.ship()}
                >
                  {w.stats.sailed === w.day ? 'Returns tomorrow' : 'Load ferry'}
                </button>
              </div>
            </>
          )}
        </>
      )
    case 'festival':
      return (
        <div className="v-ending">
          <div>
            {people.map((p, i) => (
              <Art key={p.name} sheet="people" i={12 + i} size={55} />
            ))}
          </div>
          <h3>Lanterns over Silver Run</h3>
          <p>
            The first ferry in years draws up to the landing. On the far bank, someone raises a lantern
            in reply. Soon the whole river glitters with little stars.
          </p>
          <p>“We kept a place for you,” says Ollie. “You gave us the way home.”</p>
          <p>
            Your ferry now carries supplies between the villages. Visit the beacon to take on a new
            shipment.
          </p>
          <button className="v-primary" onClick={() => g.show(null)}>
            Join the celebration
          </button>
        </div>
      )
    case 'barn':
      return (
        <>
          <div className="v-talk">
            <Item id={20} size={55} />
            <Item id={21} size={65} />
            <div>
              <h3>
                {w.hens} hens · {w.cows} cows
              </h3>
              <p>Feed one wheat per day. Pet your animals before collecting for a bonus egg.</p>
            </div>
          </div>
          <div className="v-tabs">
            {['Pet', 'Feed', 'Collect'].map((a, i) => (
              <button
                disabled={[w.pet, w.fed, w.collected][i] === w.day}
                key={a}
                onClick={() => g.handleBarn(a)}
              >
                {[w.pet, w.fed, w.collected][i] === w.day && <Check size={15} />}
                {a}
              </button>
            ))}
          </div>
          <Entry icon={<Item id={20} />} title="Adopt a hen" detail={w.hens + ' of 6 roosts filled'}>
            <button onClick={() => g.handleBarn('Hen')}>
              <Gold n={90} />
            </button>
          </Entry>
          <Entry icon={<Item id={21} />} title="Adopt a cow" detail={w.cows + ' of 4 stalls filled'}>
            <button onClick={() => g.handleBarn('Cow')}>
              <Gold n={200} />
            </button>
          </Entry>
        </>
      )
    case 'brew':
    case 'craft':
      return (
        <>
          <div className="v-tabs">
            {['Kitchen', 'Workshop'].map((s, i) => (
              <button
                key={i}
                className={g.scene === (i ? 'craft' : 'brew') ? 'v-picked' : ''}
                onClick={() => g.show(i ? 'craft' : 'brew')}
              >
                {s}
              </button>
            ))}
          </div>
          {recipes
            .filter((r) => r.place === (g.scene === 'craft' ? 'Workshop' : 'Kitchen'))
            .map((r) => (
              <Entry
                key={r.id}
                icon={<Item id={r.id} size={39} />}
                title={items[r.id]}
                detail={req(r.cost, w)}
              >
                <button disabled={!has(w, r.cost)} onClick={() => g.craft(r)}>
                  Make
                </button>
              </Entry>
            ))}
          <p>
            {g.scene === 'craft'
              ? 'Place your creations from the pack. Sprinklers water a 5 × 5 area each morning. Lamps glow after dusk. Use the hoe to clear unplanted soil before placing them.'
              : 'Cook to restore energy or sell your goods at the market.'}
          </p>
          <div className="v-actions">
            <button onClick={() => g.show('pack')}>Backpack</button>
            <button onClick={() => g.sleep()}>Sleep until morning</button>
          </div>
        </>
      )
    case 'mill':
      return (
        <>
          {upgradesList.map((u, i) => (
            <Entry
              key={i}
              icon={<Item id={[1, 2, 4, 19, 30, 17][i]} />}
              title={u.name}
              detail={u.effect + ' ' + req(u.cost, w)}
            >
              <button disabled={w.perks.includes(u.name)} onClick={() => g.upgrade(i)}>
                {w.perks.includes(u.name) ? 'Built' : <Gold n={u.gold} />}
              </button>
            </Entry>
          ))}
        </>
      )
    case 'night':
      return (
        <div className="v-ending">
          <Item id={24} size={69} />
          <h3>
            {seasons[seasonsOf(w.day)]} {((w.day - 1) % 7) + 1} · {weather(w.day)}
          </h3>
          <p>
            Day {w.day} on the farm. Watered plants grew overnight.{' '}
            {weather(w.day) === 'Rain'
              ? 'Today the rain is watering your crops.'
              : 'Your watering can is full.'}
          </p>
          <button className="v-primary" onClick={() => g.show(null)}>
            Start the day
          </button>
        </div>
      )
    case 'guide':
    case 'pause':
      return (
        <>
          <div className="v-talk">
            <Art sheet="people" i={0} size={65} />
            <div>
              <h3>Welcome to Starling Farm</h3>
              <p>
                Click anything to walk over and interact. Try a ripe crop, then click the same plot again
                to sow and water it. Sleep at home to grow crops.
              </p>
            </div>
          </div>
          <p>
            <b>Move</b> with WASD or arrows. Use E or Space to interact. Select tools with 1–7. The right
            tool is used automatically when you click a resource. Select the hoe on empty tilled soil to
            clear it. Select Water to refill at the river. Seeds plant up to three empty plots in a row.
            Equipping the axe or pick saves 2 energy. The rod casts up to five tiles.
          </p>
          <p>
            <b>Explore</b> with M. B opens your pack, J your quest journal. Scroll to zoom. Escape
            pauses. Tab returns to the planner.
          </p>
          <p>
            <b>Auto play</b> handles ripe crops, planting, watering, selling extras above five, visiting
            neighbors and gathering resources. Rest or eat when you run low on energy. Your calendar
            advances with sleep or at midnight.
          </p>
          <p>
            <b>Task progress</b> boosts auto speed, restores energy and clears weeds. Completed tasks add
            3 seeds and 15 coins. Pip tends planted beds even while you plan.
          </p>
          <div className="v-actions">
            <button
              onClick={() => {
                w.sound = !w.sound
                g.update(true)
              }}
            >
              Sounds {w.sound ? 'on' : 'off'}
            </button>
            <button className="v-primary" onClick={() => g.show(null)}>
              Resume <ArrowRight size={14} />
            </button>
          </div>
        </>
      )
    default:
      return (
        <p>
          {tools[g.selected]} · {clockText(w.time)}
        </p>
      )
  }
}
export function Windows({ g }: { g: Game }) {
  if (!g.scene) return null
  const name = titles[g.scene]
  return (
    <div
      className="v-shade"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) g.show(null)
      }}
    >
      <section className={'v-window ' + g.scene} role="dialog" aria-modal="true" aria-label={name}>
        <header>
          <h2>{name}</h2>
          <Gold n={g.f.coins} />
          <button aria-label="Close window" onClick={() => g.show(null)}>
            <X size={18} />
          </button>
        </header>
        <div className="v-content" key={g.scene}>
          <Contents g={g} />
        </div>
        {g.scene === 'talk' && (
          <button className="talk-finish" onClick={() => g.show(null)}>
            <ChevronLeft size={15} />
            Back to the village
          </button>
        )}
      </section>
    </div>
  )
}
