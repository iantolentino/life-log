/** Only checks that it is complete. The real test is logging in. */
export const isEmail = (email: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(email) && !email.includes('..')

const SLIPS: Record<string, string> = {}
for (const [right, wrong] of Object.entries({
  'gmail.com': 'gmial.com gmai.com gmal.com gamil.com gnail.com gmaill.com gmail.co gmail.con gmail.cm gmail.om gmail.cmo',
  'yahoo.com': 'yaho.com yahooo.com yahoo.con yahoo.cmo yhoo.com',
  'icloud.com': 'iclod.com icoud.com icloud.con icloud.co',
  'outlook.com': 'outlok.com outlook.con',
  'hotmail.com': 'hotmial.com hotmai.com hotmal.com hotmail.con',
})) for (const slip of wrong.split(' ')) SLIPS[slip] = right

/** The email the user most likely meant, or null when it looks right. */
export function betterEmail(email: string): string | null {
  const [name, domain = ''] = email.split('@')
  const right = SLIPS[domain.toLowerCase()]
  return name && right ? `${name}@${right}` : null
}
