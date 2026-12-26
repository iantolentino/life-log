import { MAX_THINGS, type Scene } from './parts.js'

type Hints<T extends string> = Partial<Record<T, string>>

// English and Tagalog words, matched as whole words. Used when there is no key, no internet, or the AI fails.
const PLACE: Hints<Scene['place']> = {
  clinic: 'doctor|doktor|hospital|ospital|clinic|dentist|checkup|check-up',
  sea: 'beach|sea|dagat|island|isla|swim|swimming|lumangoy|resort',
  hills: 'mountain|bundok|hike|hiking|forest|gubat|park|camping|garden|hardin',
  market: 'market|palengke|grocery|groceries|mall|shopping|namili|bumili|tindahan',
  cafe: 'cafe|coffee shop|kapehan|starbucks|milk tea|restaurant|date night',
  school: 'school|eskwela|class|klase|exam|teacher|guro|homework|thesis|study|studying|nag-aral',
  office: 'office|opisina|work|trabaho|meeting|boss|client|deadline|project|shift|coding|code|productive|busy|tasks|masipag',
  road: 'drive|drove|road trip|trip|biyahe|commute|bus|jeep|jeepney|traffic|travel|byahe',
  kitchen: 'cook|cooked|cooking|luto|nagluto|bake|baked|kitchen|kusina',
  bedroom: 'sleep|slept|tulog|natulog|bed|nap|dream|panaginip|insomnia|puyat',
  city: 'city|downtown|concert|cinema|movie|sine|street|siyudad',
  home: 'home|house|bahay|family|pamilya',
}

const THING: Hints<Scene['things'][number]> = {
  cat: 'cat|kitten|pusa|kuting', dog: 'dog|puppy|aso|tuta', bird: 'bird|birds|ibon',
  cake: 'cake|birthday|kaarawan|bday', cup: 'coffee|kape|tea|tsaa|milk tea',
  meal: 'eat|ate|kumain|lunch|dinner|breakfast|tanghalian|hapunan|almusal|food|pagkain|rice|kanin|ulam',
  friends: 'friend|friends|kaibigan|barkada|family|pamilya|cousins|mama|papa|nanay|tatay|kapatid|reunion',
  person: 'girlfriend|boyfriend|wife|husband|asawa|jowa|alone|mag-isa',
  laptop: 'laptop|computer|coding|code|work|trabaho|program', phone: 'phone|call|called|tawag|text|chat|video call',
  book: 'book|read|reading|libro|nagbasa|study|class|klase', plant: 'plant|plants|halaman|garden|hardin',
  flowers: 'flower|flowers|bulaklak', car: 'car|kotse|drive|drove|grab|taxi', bike: 'bike|bicycle|bisikleta|cycling',
  boat: 'boat|bangka|ferry|barko', plane: 'plane|flight|airport|eroplano|abroad', gift: 'gift|regalo|present',
  ball: 'football|soccer|volleyball|tennis|badminton|pickleball|sports|bola', guitar: 'guitar|gitara|music|musika|song|kanta|concert|band',
  camera: 'photo|photos|picture|camera|litrato', umbrella: 'umbrella|payong|rain|ulan|umuulan',
  bag: 'bag|trip|travel|biyahe|shopping|mall', letter: 'letter|email|liham|mail', money: 'money|pera|salary|sweldo|bills|bayad|paid|bank',
  medicine: 'medicine|gamot|sick|sakit|may sakit|fever|lagnat|headache', dumbbell: 'gym|workout|exercise|lift|ehersisyo',
  candle: 'pray|prayer|dasal|church|simbahan|misa|mass|candle',
  scissors: 'haircut|hair cut|barber|barbero|salon|parlor|gupit|nagpagupit|nagpa-gupit|magpagupit',
  laundry: 'laundry|labada|naglaba|maglaba|nilabhan|washing machine|sampay|nagsampay',
  broom: 'clean|cleaned|cleaning|linis|naglinis|maglinis|nilinis|walis|nagwalis|sweep|swept|mop|mopped|vacuumed|tidied|chores',
  bath: 'shower|bath|bathtub|ligo|naligo|maligo', dishes: 'dishes|hugas|naghugas|nag hugas|hugasin',
  clothes: 'clothes|damit|dress|shoes|sapatos|outfit|ukay|ukay-ukay', tools: 'fixed|fixing|repair|repaired|repairs|inayos|kinumpuni|tools|karpintero',
  boxes: 'moving out|moving in|moved out|moved in|new apartment|new house|lumipat|naglipat|lipat bahay|unpacked|unpacking|parcel|shopee|lazada',
  meeting: 'meeting|meetings|presentation|presented|interview|pulong|miting|seminar', exam: 'exam|exams|quiz|midterms|finals|pagsusulit',
  diploma: 'graduate|graduated|graduation|nagtapos|nakapagtapos|diploma',
  grill: 'bbq|barbecue|barbeque|grill|grilled|ihaw|inihaw|ihaw-ihaw|nag-ihaw|samgyup|samgyupsal', icecream: 'ice cream|sorbetes|gelato|halo-halo|halo halo',
  drinks: 'beer|wine|drinks|cocktail|cocktails|inuman|nag-inuman|nag inuman|tagay|alak', baby: 'baby|babies|sanggol|newborn|pregnant|buntis|anak',
  wedding: 'wedding|kasal|ikinasal|got married|got engaged', bus: 'bus|jeep|jeepney|commute|commuted|nag-commute|nag commute|nagcommute',
  train: 'train|tren|mrt|lrt|subway', motorbike: 'motorbike|motorcycle|motor|scooter|angkas|joyride',
  swim: 'swim|swam|swimming|pool|langoy|lumangoy|nag-swimming|nagswimming', fishing: 'fishing|mangisda|nangisda|pangingisda|namingwit',
  campfire: 'camping|campfire|bonfire|tent', kite: 'kite|kites|saranggola', stars: 'stars|stargazing|bituin|mga bituin|full moon|eclipse|meteor shower',
  game: 'game|games|gaming|video game|video games|laro|naglaro|naglalaro|mobile legends|ml|valorant|roblox|minecraft|playstation|nintendo|xbox|dota',
  movie: 'movie|movies|cinema|sine|nanood|netflix|k-drama|kdrama|tv|film|anime', cards: 'cards|card game|board game|board games|baraha|monopoly|chess|mahjong|tongits|scrabble|puzzle',
  karaoke: 'karaoke|videoke|sang|singing|kumanta|kantahan', dance: 'dance|danced|dancing|sayaw|sumayaw|sayawan|clubbing|disco|zumba',
  paint: 'paint|painted|painting|draw|drawing|drew|sketch|nagpinta|gumuhit|nag-drawing|nagdrawing|crafts', basketball: 'basketball|nba',
  run: 'running(?! late| out| low| errands)|jog|jogged|jogging|marathon|fun run|went for a run|takbo|tumakbo', yoga: 'yoga|pilates|stretching|meditate|meditated|meditation|nag-yoga',
  fair: 'fun fair|funfair|carnival|amusement park|theme park|enchanted kingdom|perya|fiesta|disneyland|ferris wheel',
  christmas: 'christmas|xmas|pasko|noche buena|simbang gabi', fireworks: 'fireworks|paputok|new year|bagong taon|media noche',
  memorial: 'funeral|cemetery|sementeryo|libing|burol|lamay|undas|passed away|namatay|pumanaw|(?<!(?:phone|battery|laptop) )died',
  heartbreak: 'heartbroken|heartbreak|broke up|breakup|break up|break-up|naghiwalay|hiwalayan',
  argument: 'argue|argued|argument|fight|fought|quarrel|nag-away|nagaway|nag away|inaway|nagtalo', tooth: 'dentist|dentista|tooth|teeth|toothache|ngipin|braces',
}

/** "Naglaro kami ng basketball" is about basketball. A game is drawn only when no kind of game is named. */
const PLAYED: Scene['things'][number][] = ['ball', 'basketball', 'cards']

const MOOD: Hints<Scene['mood']> = {
  sad: 'sad|malungkot|cry|cried|umiyak|miss|lonely|heartbroken|died|namatay',
  worried: 'worried|nervous|anxious|kaba|kinakabahan|stress|stressed|scared|takot',
  tired: 'tired|pagod|exhausted|sleepy|antok|puyat|drained',
  excited: 'excited|cannot wait|can\'t wait|sabik|amazing|party|concert',
  loved: 'love|mahal|girlfriend|boyfriend|asawa|jowa|hug|yakap|date night|anniversary',
  proud: 'proud|passed|pumasa|finished|natapos|promoted|won|nanalo|achieved|grateful|thankful|salamat|productive|masipag',
  happy: 'happy|masaya|fun|laugh|laughed|tawa|enjoy|enjoyed|great|good day',
}

const WEATHER: Hints<Scene['weather']> = {
  rain: 'rain|rainy|raining|ulan|umulan|umuulan|bagyo|typhoon|storm|baha',
  sunny: 'sunny|sun|sunshine|sunlight|maaraw|tirik ang araw|hot day',
  windy: 'wind|windy|hangin|mahangin',
  cloudy: 'cloudy|maulap|gloomy',
}

const SKY: Hints<Scene['sky']> = {
  morning: 'morning|umaga|breakfast|almusal|sunrise',
  sunset: 'sunset|afternoon|hapon|dusk',
  night: 'tonight|night|gabi|midnight|dinner|hapunan',
}

function matches<T extends string>(hints: Hints<T>, text: string) {
  return (Object.entries(hints) as [T, string][])
    .map(([name, words]) => ({ name, at: text.search(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'u')) }))
    .filter((m) => m.at >= 0)
}

const first = <T extends string>(hints: Hints<T>, text: string, fallback: T) => matches(hints, text)[0]?.name ?? fallback

export function skyAt(date: Date): Scene['sky'] {
  const hour = date.getHours()
  if (hour >= 5 && hour < 10) return 'morning'
  if (hour >= 10 && hour < 16) return 'day'
  if (hour >= 16 && hour < 19) return 'sunset'
  return 'night'
}

export function pickScene(text: string, when: Date): Scene {
  const t = text.toLowerCase()
  const said = matches(THING, t).sort((a, b) => a.at - b.at).map((m) => m.name)
  const things = said.some((x) => PLAYED.includes(x)) ? said.filter((x) => x !== 'game') : said
  return {
    sky: first(SKY, t, skyAt(when)),
    weather: first(WEATHER, t, 'clear'),
    place: first(PLACE, t, 'home'),
    things: things.slice(0, MAX_THINGS),
    mood: first(MOOD, t, 'calm'),
  }
}

/** A plain title from the first words, for when there is no AI to name the entry. */
export function pickTitle(text: string) {
  const sentence = text.trim().split(/[.!?\n]/)[0].trim()
  const words = sentence.split(/\s+/)
  const short = words.slice(0, 7).join(' ').slice(0, 60)
  return short ? short + (words.length > 7 ? '…' : '') : 'Untitled'
}
