// Our Space reads the gender each person typed on their profile and turns it into one of three looks:
//   him -> blue,  her -> orange,  they -> teal.  Anything it cannot read falls back to the saved Him/Her swap.
export const kindOf = (text) => {
  const s = String(text || '').toLowerCase().trim();
  if (!s) return '';
  if (/\b(they|them|non[-\s]?binary|enby|other)\b/.test(s)) return 'they';
  if (/\b(her|she|female|woman|girl|lady)\b/.test(s)) return 'her';
  if (/\b(him|he|male|man|boy|guy)\b/.test(s)) return 'him';
  return '';
};
export const opposite = (k) => (k === 'him' ? 'her' : k === 'her' ? 'him' : 'they');
export const ROW_LABEL = { him: 'HIM', her: 'HER', they: 'THEY' };
export const PLAN_LABEL = { him: 'HIM', her: 'HER', they: 'THEM' };

/** Who is who in the calendar. Mine always comes first. */
export function pairKinds(myGender, partnerGender, iAmHim = true) {
  const mine = kindOf(myGender), theirs = kindOf(partnerGender);
  const me = mine || (theirs ? opposite(theirs) : iAmHim ? 'him' : 'her');
  return { me, partner: theirs || opposite(me), known: !!mine };
}
