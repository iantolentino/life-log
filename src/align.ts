import type { Word } from './types.js'

const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export type Token = { text: string; at: number | null }

/** Matches the written text to the spoken times. Still works after small edits, since unmatched words are just skipped. */
export function align(text: string, words: Word[]): Token[] {
  let next = 0
  return text.split(/(\s+)/).filter(Boolean).map((piece) => {
    const want = plain(piece)
    if (want) {
      for (let i = next; i < Math.min(words.length, next + 6); i++) {
        if (plain(words[i].w) === want) {
          next = i + 1
          return { text: piece, at: words[i].s }
        }
      }
    }
    return { text: piece, at: null }
  })
}
