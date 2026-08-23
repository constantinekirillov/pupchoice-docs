# Shopify product data

`products-import.csv` — 9 variant rows across 8 products, 65 columns. Same intent as the Amazon backend flat file: populate the structured fields so the catalog is machine-readable, rather than leaving everything buried in a description blob.

Regenerate with `python3 shopify/build_import.py`. The builder is the source of truth; edit it rather than the CSV so changes survive.

Taxonomy release: **2026-08**. Category IDs and every permitted attribute value were pulled from Shopify's published Standard Product Taxonomy, so no value in the CSV is free text. Multi-value cells use **semicolons**, which is the separator [Shopify's CSV documentation](https://help.shopify.com/en/manual/products/import-export/using-csv) specifies for list metafields.

## Column coverage

| Block | Count | Notes |
|---|---:|---|
| Core product + variant | 27 | Title, body, vendor, pricing, inventory, SEO |
| Google Shopping | 11 | Condition, MPN, custom product, 5 custom labels |
| Taxonomy metafields (`shopify.*`) | 10 | Every attribute Shopify exposes for these categories |
| Custom metafields (`custom.*`) | 17 | Ingredients, allergens, timing, claims scope, review data |

## Category assignments

| SKU | Category ID | Attributes exposed |
|---|---|---:|
| Omega-3 Skin & Coat | `ap-2-42-9` Skin & Coat | 3 |
| Probiotic Digestive | `ap-2-42-8` Probiotics | 3 |
| Hip & Joint Mobility | `ap-2-42-6` Joint Health | 3 |
| 24-in-1 Multivitamin | `ap-2-42-7` Multi-Vitamins | 3 |
| Cranberry Urinary Support | `ap-2-42` Pet Vitamins & Supplements *(parent)* | 4 |
| Salmon Treats | `ap-2-3-9` Dog Treats | 9 |
| Turkey Treats | `ap-2-3-9` Dog Treats | 9 |
| Skin & Coat Bundle | `ap-2-42-9` Skin & Coat | 3 |

Blank taxonomy cells on the supplement rows are not gaps. Shopify exposes only three attributes at those leaf nodes — form, flavor and dietary preferences. There is nothing further to fill.

### The one real decision here

Shopify's taxonomy has **no Urinary subcategory** under Pet Vitamins & Supplements. The children are Calcium, Dental Health, Fish Oil, Immune Support, Joint Health, Multi-Vitamins, Probiotics, Skin & Coat, Weight Control and CBD.

So the cranberry SKU sits on the parent node — and that turns out to be better, not worse. The parent carries `pet-dietary-requirements`, which the leaves don't, and that attribute contains a **Urinary health** value. Assigning the parent is the only way this product can be tagged for urinary health in structured data.

**The same trade is available for the other four supplements**, and I did not take it. Filing them at `ap-2-42` instead of their leaves would let each carry a dietary requirement — Skin & coat care, Digestive health, Joint & mobility care — at the cost of a less specific category feeding the Google product category. I kept the leaves because category specificity drives feed matching, and the concern is already captured in `custom.primary_concern`, tags, and Custom Label 0. Worth revisiting if you find shoppers filtering on dietary requirements in the Shop app.

Treats get the richest set — nine attributes — because `ap-2-3-9` adds food form, treat texture, treat type, package type, age group and supplements on top of the shared three.

## Metafield definitions to create first

The `shopify.*` taxonomy metafields appear automatically once a category is assigned. The 17 `custom.*` ones must be defined in **Settings → Custom data → Products** before import, or those columns are silently dropped.

| Key | Type | Key | Type |
|---|---|---|---|
| `active_ingredients` | Multi-line text | `vet_advice_trigger` | Multi-line text |
| `serving_guide` | Multi-line text | `manufacturer` | Single line text |
| `chew_count` | Single line text | `country_of_origin` | Single line text |
| `primary_concern` | Single line text | `third_party_tested` | True/false |
| `allergen_info` | Multi-line text | `amazon_asin` | Single line text |
| `not_suitable_for` | Multi-line text | `review_count` | Integer |
| `time_to_effect` | Multi-line text | `review_average` | Decimal |
| `claims_scope` | Multi-line text | `subscription_eligible` | True/false |
| `reference_url` | URL | | |

Four of these are deliberate rather than routine:

- **`allergen_info`** carries the facts that are easy to get wrong and expensive when you do. The hip and joint chew contains green-lipped mussel — a shellfish — and bovine chondroitin. The bacon multivitamin is the chicken-free option. Turkey treats are poultry and the wrong recommendation for a poultry-sensitive dog.
- **`claims_scope`** states on every product that it is a supplement rather than a medication.
- **`vet_advice_trigger`** names the symptoms that need a vet instead of a purchase.
- **`time_to_effect`** sets the evaluation window. Joint support is a 60-day proposition and the review data shows people rating it at three weeks.

The store exposes a UCP/MCP endpoint, so an agent reading this catalog gets the allergens, the boundary and the timeline alongside the product instead of inferring them.

## Deliberate omissions

**Gender and Age Group are blank.** Both are Google apparel attributes. Sending values for a pet supplement is noise at best and a mismatch at worst.

**Google Product Category has no column.** Shopify now derives it from the Standard Product Taxonomy category, so the old column is gone. Getting `Product Category` right *is* getting the Google category right.

**No image columns.** `Image Src`, `Image Position` and `Variant Image` are omitted so the import cannot disturb the existing image set — a blank image column on an overwrite import is a good way to lose product photos. Alt text is supplied separately in `image-alt-text.csv`, keyed by handle, to apply through the admin or the API.

**"Veterinarian recommended" not selected**, though it is a valid value under `pet-dietary-preferences`. It is the same claim class stripped from the docs copy and is not substantiated.

## You need to fill in five things

| Column | Why it matters |
|---|---|
| `Variant Barcode` | **Highest priority.** A missing GTIN is a leading cause of Google Shopping disapproval, and it suppresses listings quietly rather than erroring. The values are in the Amazon flat file's `external_product_id` column. |
| `Variant Grams` | Shipping rate calculation at checkout. |
| `Variant Inventory Qty` | Left blank so the import does not overwrite live stock levels. |
| `Cost per item` | Margin reporting and profit analytics. |
| `Variant Tax Code` | Only needed if you use Avalara. |

## Three values to check before importing

**SKUs are placeholders.** `PC-OMG-140`, `PC-HIP-140` and the rest follow a consistent scheme but they are my invention — I had no access to your real SKU list. If the store already has SKUs, replace the column wholesale or the import overwrites them. They also feed `Google Shopping / MPN`.

**Two flavors are ambiguous in the source material.** The probiotic chew is pumpkin-and-pork on the current storefront but beef-flavored in the older listing copy; I used `Pork`. The hip and joint chew is beef in the listing copy and unstated elsewhere; I used `Beef`. Single-value fields feeding filters and the Google feed, so a wrong one is worth catching now.

## Applying it

Import at **Products → Import** with *Overwrite products with matching handles* checked. Handles match the existing storefront URLs, so this updates in place. Test on one product first.

The multivitamin is two rows sharing the `24-in-1-daily-multivitamin-chews` handle, one per flavor; the second row carries only variant-level fields, which is the format Shopify expects.

`Body (HTML)` is rewritten to corrected copy — no efficacy claims, no "GMP-certified", credentials attributed to BPW Lab, allergens and vet triggers stated. Importing replaces the current descriptions. That is intended, and it is the change to review before committing.

## What this does not cover

Product data is half the storefront job. The theme still carries the claims flagged in `brand.mdx`: "PhD-endorsed" and "vet-formulated" in the meta description, a homepage trust badge, a comparison-table row and an FAQ answer. Those live in theme files and section settings. No CSV import touches them, and neither does the product API — they need a theme edit.
