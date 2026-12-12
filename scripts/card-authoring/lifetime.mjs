// The lifetime model behind the Durability house rule (docs/durability-house-rule-plan.md, section 2.3; rulings R45
// and R46 in docs/card-writing-guidelines.md). A Weapon or Armor that never breaks is used more often than one that
// can, so its permanent price charges for those extra uses. Everything here is derived from one measured table: how
// many qualifying uses an equipped item gets from equip to match end when Durability is off (`G`), per coverage.
// balance-probe.mjs --lifetime measures the table and writes lifetime-model.json; this module turns its histograms
// into prices, so a test can recompute every derived number. No card is named here.
import {analyzeDurability} from '../../engine/durability.mjs';

export const COVERAGES=['weapon','oneZone','twoZones','anyZone'];
/** Today's per-point prices and rider factor that the permanent prices are anchored to (R22, R27). */
export const ANCHORS=Object.freeze({weaponPoint:2,armorPoint:1,riderFactor:1.5,riderFactorCap:3});
const ANCHOR_QUALITY='OfficeGrade';

/** Which lifetime row prices an item: a Weapon, or Armor by how many zones it covers. Reads authoring and engine zones. */
export function coverageOf(card){
 if(card.subtype==='Weapon')return 'weapon';
 if(String(card.zone).trim()==='Any')return 'anyZone';
 return String(card.zone).split(/\s*[/,]\s*/).filter(Boolean).length>=2?'twoZones':'oneZone';
}

/** Round to the nearest quarter Focus. */
export const quarter=x=>Math.round(x*4)/4;

/** E[G]: the mean qualifying uses of an item that never breaks. `histogram[g]` counts items that got g uses. */
export function meanUses(histogram){
 const items=histogram.reduce((n,count)=>n+count,0);
 return histogram.reduce((n,count,uses)=>n+count*uses,0)/items;
}

/** E[min(T, G)]: the mean uses the same items get when they can break, T being the item's lifetime at this Quality. */
export function meanUsesWithWear(histogram,quality=ANCHOR_QUALITY){
 const reaches=analyzeDurability(quality).distribution.map(row=>row.reachesUseProbability);
 const usesUpTo=g=>reaches.slice(0,g).reduce((n,p)=>n+p,0); // E[min(T,g)] = sum over k<=g of P(T>=k)
 const items=histogram.reduce((n,count)=>n+count,0);
 return histogram.reduce((n,count,uses)=>n+count*usesUpTo(uses),0)/items;
}

/**
 * The permanent rates from the measured histograms:
 *  - stat price per point: a Weapon is anchored on its own Office Grade use, Armor on one-zone Office Grade use (today
 *    1 Focus per point), so the every-zone premium is not compounded with the lifetime ratio;
 *  - rider factor (onHit, onBlock and the Reimburse keyword): today's x1.5 times the coverage's lifetime ratio,
 *    capped at Gear's lasting x3 (R33).
 */
export function deriveRates(histograms){
 const expected=Object.fromEntries(COVERAGES.map(c=>[c,meanUses(histograms[c])]));
 const withWear=Object.fromEntries(COVERAGES.map(c=>[c,meanUsesWithWear(histograms[c])]));
 const statPerPoint=Object.fromEntries(COVERAGES.map(c=>[c,c==='weapon'
  ?quarter(ANCHORS.weaponPoint*expected.weapon/withWear.weapon)
  :quarter(ANCHORS.armorPoint*expected[c]/withWear.oneZone)]));
 const riderFactor=Object.fromEntries(COVERAGES.map(c=>[c,Math.min(ANCHORS.riderFactorCap,quarter(ANCHORS.riderFactor*expected[c]/withWear[c]))]));
 const round3=x=>Math.round(x*1000)/1000;
 return {expectedUses:mapValues(expected,round3),expectedUsesOfficeGrade:mapValues(withWear,round3),statPerPoint,riderFactor};
}
const mapValues=(object,f)=>Object.fromEntries(Object.entries(object).map(([k,v])=>[k,f(v)]));
