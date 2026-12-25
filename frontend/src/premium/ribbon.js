import { kindOf } from '../couple/gender.js';

// Which ribbon a premium member gets, from the gender text on their profile:
//   He/Him  -> blue bow tie
//   She/Her -> pink ribbon
//   anything else (They, LGBTQ+, other, not set) -> rainbow ribbon
const RAINBOW_WORDS = /\b(lgbt\w*|lsbtq\w*|queer|gay|lesbian|bisexual|bi|pan|trans|non[-\s]?binary|enby|other|others|they)\b/i;
export function ribbonFor(gender) {
  const text = String(gender || '');
  if (RAINBOW_WORDS.test(text)) return 'rainbow';
  const k = kindOf(text);
  if (k === 'him') return 'bowtie';
  if (k === 'her') return 'pink';
  return 'rainbow';
}
