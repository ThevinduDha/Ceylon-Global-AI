# Multiple primary crafts and category-aware product entry

Implemented on `feature/multi-craft-product-forms`, preserving the previous
authentication, PDF, category, separator, payment simulation and Gemini work.

## Business onboarding and settings

The **Primary craft/s** dropdown contains labelled checkboxes for all fourteen
requested choices. At least one choice is required. Selecting **Other** reveals
an optional description, limited to 100 Unicode characters. English, Sinhala and
Tamil labels use the existing message catalogues. Saved settings and the business
overview retain/display the whole selection.

The existing business request/response adds:

```json
{
  "primary_craft": "batik",
  "primary_crafts": ["batik", "wood_carving"],
  "other_craft_detail": null
}
```

The array is unique, bounded to fourteen choices, and sorted canonically. The
backend derives the compatibility scalar `primary_craft` from the first sorted
choice; this does not express a preference ranking. Older requests containing
only the scalar remain valid and normalize to a one-element array. Other details
are accepted only when Other is selected. Names, district/province mapping,
optimistic revisions, owner access and onboarding replay checks remain in place.

## Product category and inferred craft

The server reads the authenticated business selection before rendering the
editor. New products for a single-craft business have no Category control: the
category is automatically applied. Multi-craft businesses see only their selected
crafts in the Category dropdown. Craft type is no longer an editable form field;
the existing internal code is inferred and included in the normal API contract.

| Onboarding choice | Existing/internal product category | Inferred craft code |
| --- | --- | --- |
| Batik | `textile_fabric` | `batik` |
| Handloom / textiles | `other_textile` | `handloom` |
| Wood carving | `woodcraft` | `wood_carving` |
| Pottery / clay | `ceramics_pottery` | `pottery` |
| Brass / metalwork | `brass_metalwork` | `metalworking` |
| Lacework | `lacework` | `lace_making` |
| Mask making | `mask_making` | `mask_making` |
| Basketry / weaving | `basketry` | `basket_weaving` |
| Gem and Jewellery | `jewellery` | `jewellery_making` |
| Spices | `spices` | `spice_processing` |
| Tea | `tea` | `tea_processing` |
| Herbal / Ayurvedic products | `herbal_ayurvedic` | `herbal_preparation` |
| Reed / rattan / bamboo products | `reed_rattan_bamboo` | `reed_weaving` |
| Other | `other_handmade` | `other_handmade` |

Dropdown labels show the onboarding craft names rather than internal codes.
Existing products keep their stored category/craft and optional metadata. When a
saved category is outside the business's current choices, it remains available
while editing that product. No existing product is reclassified automatically.

## Contextual sections

- Textiles use fibre choices and relevant dyeing/weaving/embroidery/lace methods,
  length/width, optional weight, and metre/piece/set selling units.
- Solid crafts use their actual materials and making methods, finished dimensions,
  weight and piece/set units. Jewellery adds metals, gemstones and pair units.
- Tea and spices use ingredients and processing methods, net weight, pack or
  weight-based selling units, and preparation/packing availability and lead time.
- Herbal products use ingredients/preparation methods, optional net weight or
  liquid volume, bottle/pack/piece units, and preparation/packing labels.

Changing category deliberately clears category-specific unsaved entries, prices
and production details while keeping the product name and description. The form
explains this next to the Category control. Hidden legacy values remain available
when editing until the user chooses a different category. Validation focuses a
visible field rather than the hidden inferred craft input.

New optional product properties:

```json
{
  "volume": "100.00",
  "volume_unit": "ml",
  "selling_unit": "bottle"
}
```

Volume and its unit must be supplied together. Volume uses the existing physical
measurement bounds, 0.01–100000 with at most two decimal places. Units are `ml`
and `l`. Selling units are `piece`, `pair`, `set`, `metre`, `pack`, `bottle`,
`gram`, and `kilogram`. Existing unitless records remain valid. Optional fields
that are unset do not change historical product-create fingerprints.

Selling units accompany prices in marketplace offer details, buyer cards,
checkout, order views and order PDFs. Newly placed orders snapshot the unit and
volume; historical orders are unchanged. Quantities remain integer counts of the
selected selling unit, and monetary calculations/payment simulation are unchanged.

## Migration and boundaries

`20261231120000_add_multi_craft_product_forms.sql` adds the business array/detail
and nullable product unit/volume fields, extends the supported manual vocabulary,
and appends optional metadata to the existing marketplace views. It backfills
each existing single craft without changing business revisions. It retains the
owner policies, restricted runtime roles, existing product update guard and
historical migrations. It does not reset or delete records.

The migration was rehearsed with rollback and applied only to the separate local
`Ceylon-Password-Demo` database. Its post-apply checks verified unchanged existing
record counts and business revisions, valid legacy backfills and the necessary
restricted column access. Both tables retain their original **ENABLE RLS**
configuration; FORCE RLS was not part of their baseline and was not introduced or
removed by this migration. Original local and cloud databases are untouched.

Manual catalogue expansion does not qualify new products for the textile-only
automatic vision/export pilot. The existing scope checks and fixed local-model
protocol remain in force. Grounded portfolio wording covers the new manually
confirmed categories/materials without adding certification or health claims.

## Verification status — January 1, 2027

- Full backend suite: **1,845 passed**, with the two existing dependency
  deprecation warnings.
- Full frontend unit/component suite with two workers: **417 passed**, one
  intentional hosted-only test skip.
- Frontend production build, including strict TypeScript: **passed** after
  correcting a test mock's required `uncertain` field.
- Backend Ruff lint/format and frontend ESLint: **passed**.
- Local migration rollback/application checks: **passed** against the separate
  demo database, as described above.

Developer B Phase 2 subsequently verified the real authenticated local workflow
against `Ceylon-Password-Demo`: single-craft category inference, multiple selected
categories, Other text, saved Batik/tea/herbal/wood products, contextual units and
measurements, reload persistence, 375/768/1440 px layouts and a denied cross-owner
read. The repeatable opt-in harness is documented in
[`frontend/tests/live/README.md`](../../frontend/tests/live/README.md).
Synthetic records are retained only in the separate demo. No cloud rollout was
performed; hosted acceptance remains separate.
