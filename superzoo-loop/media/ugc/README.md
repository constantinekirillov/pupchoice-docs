# Drop UGC here

Two options, and you can mix them:

- `media/ugc/<product-id>/clip-01.mp4` — clips tied to one SKU. Preferred: the
  overlay lines are written per SKU, so a clip of a dog eating the turkey topper
  should live in `turkey-day/`.
- `media/ugc/anything.mp4` — a shared pool, handed out to any SKU that has no
  footage of its own.

Product IDs: `multivitamin-beef`, `multivitamin-bacon`, `hip-joint`, `skin-coat`,
`probiotics`, `urinary`, `wild-catch`, `turkey-day`.

Any of .mp4 .mov .m4v .webm .mkv .avi. Portrait or square footage is filled and
centre-cropped; landscape footage is fitted over a blurred blow-up of itself so
nobody's head gets cropped off. Clips shorter than the 7s slot are looped.
