# Shopify product data

`products-import.csv` fills every category attribute Shopify's Standard Product Taxonomy exposes for these SKUs, plus eight custom metafields. Same idea as the Amazon backend flat file: populate the structured fields so the catalog is machine-readable rather than relying on the description blob.

Taxonomy release used: **2026-08**. Attribute handles and permitted values were pulled from Shopify's published taxonomy, not guessed — every value in the CSV is a valid enum member for that attribute.

## Category assignments

| SKU | Category ID | Path |
|---|---|---|
| Omega-3 Skin & Coat Chews | `ap-2-42-9` | Pet Vitamins & Supplements > Skin & Coat |
| Probiotic Digestive Chews | `ap-2-42-8` | Pet Vitamins & Supplements > Probiotics |
| Hip & Joint Mobility Chews | `ap-2-42-6` | Pet Vitamins & Supplements > Joint Health |
| 24-in-1 Daily Multivitamin | `ap-2-42-7` | Pet Vitamins & Supplements > Multi-Vitamins |
| Cranberry Urinary Support | `ap-2-42` | Pet Vitamins & Supplements *(parent)* |
| Salmon Treats | `ap-2-3-9` | Dog Supplies > Dog Treats |
| Turkey Treats | `ap-2-3-9` | Dog Supplies > Dog Treats |
| Skin & Coat Routine Bundle | `ap-2-42-9` | Pet Vitamins & Supplements > Skin & Coat |

**The cranberry SKU is the one worth understanding.** Shopify's taxonomy has no Urinary subcategory under Pet Vitamins & Supplements — the children are Calcium, Dental Health, Fish Oil, Immune Support, Joint Health, Multi-Vitamins, Probiotics, Skin & Coat, Weight Control and CBD. So it sits on the parent node.

That turns out to be an advantage. The parent carries `pet-dietary-requirements`, which the leaf categories don't, and that attribute includes a **Urinary health** value. Assigning the parent is the only way this product can be tagged for urinary health in structured data. Filing it under a leaf category would lose that.

Treats get by far the richest attribute set — nine attributes against three for most supplements — because `ap-2-3-9` carries form, texture, treat type, package type, age group and supplements on top of the shared ones.

## Metafield definitions to create first

The taxonomy metafields under the `shopify` namespace exist automatically once a category is assigned. The eight `custom` ones need defining in **Settings → Custom data → Products** before import, or those columns are silently dropped.

| Namespace / key | Name | Type |
|---|---|---|
| `custom.active_ingredients` | Active ingredients | Multi-line text |
| `custom.chew_count` | Chew count | Single line text |
| `custom.primary_concern` | Primary concern | Single line text |
| `custom.amazon_asin` | Amazon ASIN | Single line text |
| `custom.manufacturer` | Manufacturer | Single line text |
| `custom.country_of_origin` | Country of origin | Single line text |
| `custom.claims_scope` | Claims scope | Multi-line text |
| `custom.vet_advice_trigger` | When to see a vet | Multi-line text |

The last two are deliberate. `claims_scope` states on every product that it's a supplement rather than a medication, and `vet_advice_trigger` names the symptoms that need a vet instead. Both are machine-readable, which matters given the store exposes a UCP/MCP endpoint — an agent reading this catalog gets the boundary alongside the product rather than having to infer it.

## You need to fill in two columns

`Variant Grams` and `Variant Barcode` are blank on all nine rows. I left them blank rather than inventing values.

**Barcodes are the higher priority.** A missing GTIN is one of the most common causes of Google Shopping disapprovals and it suppresses the listing rather than erroring loudly. If the SKUs have UPCs — and they will, since they're on Amazon — pull them from the Amazon flat file, where they'll be in the `external_product_id` column.

Shipping weight in grams affects rate calculation at checkout.

## Three values to check before importing

**SKUs are placeholders.** `PC-OMG-140`, `PC-HIP-140` and the rest follow a consistent scheme but they are my invention — I had no access to your real SKU list. If the store already has SKUs, replace this column wholesale or the import will overwrite them.

**Two flavors are ambiguous in the source material.** The probiotic chew is described as pumpkin-and-pork on the current storefront but beef-flavored in the older listing copy; I used `Pork`. The hip and joint chew is beef in the listing copy and unstated elsewhere; I used `Beef`. Both are single-value fields that feed filtering and the Google feed, so a wrong one is worth catching now.

## Applying it

Import at **Products → Import**, with *Overwrite products with matching handles* checked. Handles in the CSV match the existing storefront URLs, so this updates in place rather than creating duplicates — verify that on a test product first.

Two notes on the import:

- The multivitamin is two rows sharing the `24-in-1-daily-multivitamin-chews` handle, one per flavor. The second row carries only variant-level fields, which is how Shopify's CSV format expects variants.
- `Body (HTML)` is rewritten to the corrected copy — no efficacy claims, no "GMP-certified", credentials attributed to BPW Lab. Importing replaces the current descriptions. That's intended, but it's the change to review before committing.

The CSV does not touch images, inventory quantities, or pricing rules. Those stay as they are.

## What this does not cover

Product data is only half the storefront work. The theme still carries the claims flagged in `brand.mdx`: "PhD-endorsed" and "vet-formulated" in the meta description, a homepage trust badge, a comparison-table row, and an FAQ answer. Those live in theme files and section settings, not in product data, and no CSV import will touch them.
