'use strict';
/**
 * The copy deck for the SuperZoo 2026 booth loop.
 *
 * Every line here is lifted from the printed brochure or from the product pages in
 * this repo. Two deliberate edits from the brochure proof are marked EDIT: — see
 * README.md ("Copy notes") before overriding them back.
 */

const SLOGAN = { top: 'If you don’t tell them,', bottom: 'they’ll think it’s a', accent: 'treat.' };

/**
 * No booth number and no "come say hello" anywhere in here.
 * This screen plays AT booth #3706 — the viewer is already standing in front of it.
 * Screen time goes to what they can't get by looking around: the range, the proof,
 * and what to ask a rep for.
 */
const SHOW = {
  url: 'pupchoice.com',
};

/** Closing card — the one thing worth doing next while they are still standing there. */
const CLOSER = {
  eyebrow: 'Ask us about',
  lines: ['Case packs, MOQ', '& first-order terms.'],
  sub: '8 SKUs shipping now · 140-count jars · 90-day guarantee',
};

/**
 * The eight SKUs, in brochure order (page 1 then page 2).
 * `brief` is the one-liner under each jar on the printed piece.
 * `overlays` are the short lines burned over that product's UGC clips.
 */
const PRODUCTS = [
  {
    id: 'multivitamin-beef',
    name: '24-IN-1\nMULTIVITAMIN',
    flavor: 'Beef Soft Chews',
    // EDIT: brochure proof reads "a real joint doce built in" — corrected to "dose".
    brief: 'A multivitamin with a real joint dose built in.',
    icon: 'joint',
    facts: ['8 essential vitamins', 'Biotin + probiotics', 'Glucosamine included'],
    overlays: [
      'One chew. Twenty-four actives.',
      'The jar that replaced five others.',
      'He thinks he’s getting away with something.',
    ],
  },
  {
    id: 'multivitamin-bacon',
    name: '24-IN-1\nMULTIVITAMIN',
    flavor: 'Bacon Soft Chews',
    brief: 'Same 24 actives. Bacon, for the dog who’s onto you.',
    icon: 'bacon',
    facts: ['Same 24-in-1 formula', 'Bacon flavour', 'For the suspicious ones'],
    overlays: [
      'For the dog who spits out everything else.',
      'Same formula. Better disguise.',
      'Bacon beats a pill. Every time.',
    ],
  },
  {
    id: 'hip-joint',
    name: 'ADVANCED\nHIP & JOINT',
    flavor: 'Beef Soft Chews',
    brief: 'Ten joint actives in a chew he thinks is a treat.',
    icon: 'joint',
    badge: { label: 'EDITOR’S CHOICE', source: 'Dog Food Advisor' },
    facts: ['Glucosamine + chondroitin', 'Collagen & turmeric', 'Ten joint actives'],
    overlays: [
      'Ten joint actives. One treat.',
      'Stairs used to be a negotiation.',
      'Editor’s Choice — Dog Food Advisor.',
    ],
  },
  {
    id: 'skin-coat',
    name: 'OMEGA 3 & 6\nSKIN & COAT',
    flavor: 'Salmon Soft Chews',
    brief: 'Salmon oil without the greasy pump bottle.',
    icon: 'coat',
    facts: ['Wild salmon oil', 'Omega 3-6 + zinc', 'Biotin, vitamin E, EPA & DHA'],
    overlays: [
      'Salmon oil. No pump bottle.',
      'No oily bowl. No fishy carpet.',
      'The coat does the advertising.',
    ],
  },
  {
    id: 'probiotics',
    name: 'PROBIOTICS',
    flavor: 'Beef Soft Chews',
    brief: 'Probiotics wrapped in 800 mg of real pumpkin.',
    icon: 'gut',
    facts: ['Prebiotics + probiotics', 'Enzymes, turmeric, fiber', '800 mg real pumpkin'],
    overlays: [
      '800 mg of real pumpkin.',
      'Settles the part nobody photographs.',
      'Fewer bad-carpet days.',
    ],
  },
  {
    id: 'urinary',
    name: 'URINARY TRACT\nSUPPORT',
    flavor: 'Cranberry • Bacon Soft Chews',
    brief: 'Bladder control worth holding it in for.',
    icon: 'urinary',
    facts: ['Cranberry PAC extract', '250 mg D-mannose', 'Marshmallow root + quercetin'],
    overlays: [
      'Bladder control worth holding it in for.',
      'Cranberry PAC + D-mannose.',
      'Fewer 3 a.m. door scratches.',
    ],
  },
  {
    id: 'wild-catch',
    name: 'WILD CATCH\nTREATS & TOPPER',
    flavor: 'Freeze-Dried Raw Salmon',
    brief: 'Single protein. Two ingredients. No flavor dust, no fish-oil spray.',
    icon: 'fish',
    facts: ['43% protein', '3% omega-3', 'Two ingredients, total'],
    overlays: [
      'Two ingredients. That’s the whole label.',
      'No flavour dust. No fish-oil spray.',
      'Treat, topper, or bribe.',
    ],
  },
  {
    id: 'turkey-day',
    name: 'TURKEY DAY\nTREATS & TOPPER',
    flavor: 'Freeze-Dried Raw Turkey',
    brief: 'Single protein turkey, the topper that finally empties the bowl.',
    icon: 'turkey',
    facts: ['30% protein', 'Turkey + pumpkin', 'Sweet potato & cranberry'],
    overlays: [
      'The topper that finally empties the bowl.',
      'Single protein. Grain free.',
      'For the dog who studies his dinner.',
    ],
  },
];

/**
 * Brand "beats" — full-screen cards dropped between product modules so the loop
 * always re-states the pitch for someone who just walked up mid-cycle.
 */
const BEATS = [
  {
    id: 'stats',
    kind: 'stats',
    eyebrow: 'Why buyers pick it up',
    items: [
      { big: '4.6', small: 'RATING', sub: '1,800+ reviews' },
      { big: '140', small: 'DAYS', sub: 'in every chew jar' },
      { big: '8', small: 'SKUs', sub: 'shipping now' },
      { big: '90', small: 'DAY', sub: 'guarantee on every SKU' },
    ],
  },
  {
    id: 'trust',
    kind: 'stats',
    eyebrow: 'Made properly',
    items: [
      { big: 'GMP', small: 'CERTIFIED', sub: 'facility' },
      { big: 'NASC', small: 'MEMBER', sub: 'facility' },
      { big: 'USA', small: 'MADE IN THE', sub: 'every SKU we ship' },
      { big: 'COA', small: 'ON REQUEST', sub: 'third-party tested' },
    ],
  },
  {
    id: 'wholesale',
    kind: 'statement',
    eyebrow: 'Wholesale',
    lines: ['Case packs &', 'MOQ on request.'],
    sub: '140-count jars • 8 SKUs shipping now • 90-day guarantee',
  },
  {
    id: 'palatability',
    kind: 'statement',
    eyebrow: 'From the reviews',
    lines: ['Palatability is the #1 thing', 'owners mention.'],
    sub: '1,800+ reviews • 4.6 average',
  },
  {
    id: 'pickiest',
    kind: 'statement',
    eyebrow: 'Built for',
    lines: ['The pickiest', 'eaters.'],
    sub: 'Soft chews & freeze-dried raw treats',
  },
];

module.exports = { SLOGAN, SHOW, CLOSER, PRODUCTS, BEATS };
