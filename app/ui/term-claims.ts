// Which use of a defined term gets its ⓘ inside a <TermScope> (app/ui/term.tsx, rule T1): the first one on the page.
// A claim is made only once a use is really on the page (at commit), never while React renders: a render can be thrown
// away (a lazy <Term> suspends, a sibling suspends), and a claim made in it would stay behind with no one to release
// it, so the use that did land would read as a repeat and draw no ⓘ. Pure, so it is tested without React.
export type TermClaims = Map<string, string>;

/** At commit: `key` takes `id` if no use on the page holds it. True when `key` holds it. */
export function claimTerm(claims: TermClaims, id: string, key: string): boolean {
  if (!claims.has(id)) claims.set(id, key);
  return claims.get(id) === key;
}

/** When a use leaves the page: its claim goes with it, so another use can take the ⓘ. */
export function releaseTerm(claims: TermClaims, id: string, key: string) {
  if (claims.get(id) === key) claims.delete(id);
}
