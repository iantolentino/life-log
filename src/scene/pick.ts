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
  book: 'book|read|reading|libro|nagbasa|study|exam|class|klase', plant: 'plant|plants|halaman|garden|hardin',
  flowers: 'flower|flowers|bulaklak|wedding|kasal', car: 'car|kotse|drive|drove|grab|taxi', bike: 'bike|bicycle|bisikleta|cycling',
  boat: 'boat|bangka|ferry|barko', plane: 'plane|flight|airport|eroplano|abroad', gift: 'gift|regalo|present|christmas|pasko',
  ball: 'basketball|football|volleyball|game|laro|naglaro|sports', guitar: 'guitar|gitara|music|musika|song|kanta|concert|band',
  camera: 'photo|photos|picture|camera|litrato', umbrella: 'umbrella|payong|rain|ulan|umuulan',
  bag: 'bag|trip|travel|biyahe|shopping|mall', letter: 'letter|email|liham|mail', money: 'money|pera|salary|sweldo|bills|bayad|paid|bank',
  medicine: 'medicine|gamot|sick|sakit|may sakit|fever|lagnat|headache', dumbbell: 'gym|workout|exercise|lift|run|running|jog|ehersisyo',
  candle: 'pray|prayer|dasal|church|simbahan|misa|mass|candle',
}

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
  return {
    sky: first(SKY, t, skyAt(when)),
    weather: first(WEATHER, t, 'clear'),
    place: first(PLACE, t, 'home'),
    things: matches(THING, t).sort((a, b) => a.at - b.at).slice(0, MAX_THINGS).map((m) => m.name),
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
