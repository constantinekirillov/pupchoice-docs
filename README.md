# pupchoice-docs

Source for the Pup Choice product reference at [docs.pupchoice.com](https://pupchoice.com), built with [Mintlify](https://mintlify.com).

This is a reference site, not the storefront. It carries the things that are tedious to find on a product page: full ingredient lists with doses, per-channel review statistics, manufacturing details, and buy links for every channel we sell on. The storefront at pupchoice.com is where you actually buy.

## What lives where

| Path | Contents |
|---|---|
| `index.mdx` | Catalog table and entry points |
| `products/` | One page per SKU — key facts, ingredients, buy links |
| `guides/` | Six concern-based pages (skin, gut, joints, urinary, daily, treats) |
| `reviews/` | Per-product review statistics plus `methodology.mdx` |
| `brand.mdx` | Manufacturing, credentials, sales channels |
| `docs.json` | Navigation, theme, site config |

## Working on it

```bash
npm i -g mint
mint dev          # http://localhost:3000
```

Run `mint dev` from the repo root, where `docs.json` lives, or pages 404.

Pushing to `main` deploys. Everything else goes through a PR.

## House rules

Read `AGENTS.md` before editing — it covers terminology, the claims policy, and what not to write. The short version:

- **No disease claims.** We support normal function; we don't treat, cure, prevent, or relieve anything. This is not stylistic — unapproved animal drug claims are an FDA and ad-platform problem.
- **Credentials belong to whoever earned them.** GMP and NASC belong to the manufacturing facility, not to Pup Choice.
- **Review numbers must trace to a source.** Every count on this site is marketplace-derived and reconcilable against `reviews/methodology.mdx`. If you change a number, change the methodology page too.

## Review data

Per-product statistics come from a scheduled pull against our own Amazon and Chewy listings. The totals across `reviews/*.mdx` sum to the corpus figure quoted in `reviews/methodology.mdx` — if they stop summing, the pull broke.
