/** The moments of each clip that its effect is built on, in seconds: the cues of scripts/logan and scripts/troupe. */
export type Cues = Readonly<Record<string, number>> & { readonly blade?: readonly [number, number] };
const cues = (list: Record<string, Record<string, number | readonly [number, number]>>): Record<string, Cues> => list as unknown as Record<string, Cues>;

export const LOGAN_CUES = cues({
  Arcane_Bolt: { release: .44 }, Snowball_Effect: { hush: .42, release: 1.28, returns: 1.84 }, Mana_Blast: { release: .7 }, Mana_Barrage: { release: .42, second: .72, third: 1.02, bonus: 1.32 }, Grimoire_Cleanse: { summon: .4, burst: 1.06, release: 1.38 },
  Spellblock: { release: .36, hold: 1.2 }, Mana_Shield: { release: .24, impact: .46, open: .74 }, Arcane_Barrier: { stamp: .42, release: .42, push: .6 }, Counterspell: { catch: .42, release: 1.06 }, Blink: { vanish: .62, appear: .94 },
  Preparation: { release: 1.24, card: 1.56 }, Arcane_Missile: { release: .4 }, Chain_Lightning: { release: .66, jump: .9, last: 1.14 }, Magic_Hand: { raised: .35, grip: .58, release: 1.5 }, Shizzle: { dash: .34, land: 1.08 },
});
export const POPE_CUES = cues({
  Blessed_Light: { release: .46 }, Cleanse: { circle: .4, release: .74, burn: 1 }, Repent: { strike: .38, second: .68, release: .96 }, Enforce: { release: .52, crown: .92 }, Blessed_Might: { raised: .48, release: .7 },
  Blessed_Block: { release: .34, hold: 1.2 }, Feed_The_Spirit: { catch: .4, release: .86, heal: 1.16 }, Thorns: { release: .4, full: .54 }, Blessed_Swiftness: { turn: .18, release: .72 }, Resurrection: { struck: .14, light: .8, rise: 1.22, vanish: 1.56, appear: 1.82 },
  Blessed_Prayer: { kneel: .86, release: 1.5 }, Fear_The_Justice: { release: .98, fear: 1.58 }, Inner_Peace: { gather: .5, release: 1.24, calm: 1.6 }, Mind_Blast: { gather: .34, release: .68 }, Spirit_Guardian: { call: .4, release: .7, risen: 1.5 },
});
export const FREMEN_CUES = cues({
  Light_The_Saber: { blade: [.44, 1.84], release: .84 }, Dance_Through: { blade: [.4, 1.96], release: .84, dance: 1.5 }, Force_Disarm: { grip: .54, release: .72 }, Cut_Them_Legs: { sweep: .34, release: .48 }, Hello_There: { blade: [1.02, 1.72], greet: .34, release: 1.14 },
  Block: { release: .3 }, Flurry: { parry: .26, release: .54, last: .98 }, Calmness: { release: .5, hold: 1.3 }, Not_A_Shinobi: { release: .66, clean: 1.24 }, Double_Jump: { release: .24, second: .66, land: 1.12 },
  Higround_Advantage: { blade: [.44, 1.74], release: .6 }, Force_Throw: { gather: .32, release: .62 }, Force_Pull: { grip: .5, release: .74 }, Swiftform: { gather: .4, release: .92 }, Mind_Tricks: { gather: .36, release: .84, sweep: 1.14 },
});
