// A day in at most three words, for the shared week.

const SMALL = new Set(('a an the i im we me my our us you your he she it its they them his her their this that these those is am are was were be been to of at in on for from by with and or but so then as ' +
  'just very really some today kanina ngayon ang ng sa na nang ay si sina ni nina kay ako ko akin siya niya kami namin tayo natin sila nila kayo ikaw ka mo ito iyon yung mga at o pero kasi din rin lang po may kasama nag').split(' '))

/** The first words that say something. When every word is a small one, they are kept as they are. */
export function threeWords(text: string, most = 3): string {
  const all = text.replace(/[^\p{L}\p{N}'’ -]/gu, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w))
  const telling = all.filter((w) => !SMALL.has(w.toLowerCase().replace(/['’]/g, '')))
  const words = (telling.length ? telling : all).slice(0, most).join(' ').slice(0, 40).trim()
  return words && words[0].toUpperCase() + words.slice(1)
}

/** Several logs without the AI: the first telling word of each. */
export const wordEach = (titles: string[]) => {
  const words = [...new Set(titles.map((t) => threeWords(t, 1)).filter(Boolean))].slice(0, 3)
  return words.map((w, i) => (i ? w.toLowerCase() : w)).join(', ')
}
