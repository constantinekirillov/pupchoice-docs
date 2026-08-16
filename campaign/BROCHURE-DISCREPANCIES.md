# Your real brochure vs. the docs site — they disagree

Source: `PupChoice_SuperZoo2026_PRESS_CMYK.pdf` (Drive, modified Aug 5 2026)
Compared against: this repo's published docs, content-refreshed Aug 15 2026.

| Fact | Trade brochure | Docs site | Which I used tonight |
|---|---|---|---|
| SKUs shipping | **8** | 7 | Brochure |
| Review count | **1,800+**, avg 4.6★ | 1,167, avg 4.58 | Brochure |
| Multivitamin | Beef **and Bacon** variants | One SKU, no flavour split | Brochure |
| Hip & Joint | "Advanced", ten joint actives | "Mobility", 500 mg glucosamine | Brochure |
| Facility | GMP-**certified**, NASC-**member** | GMP-**compliant**, NASC-**participating** | Brochure |
| Third-party testing | Yes — **COA on request** | Not mentioned anywhere | Brochure |
| Guarantee | **90-day on every SKU** | Not mentioned anywhere | Brochure |
| Award | **Editor's Choice, Dog Food Advisor** | Not mentioned anywhere | Brochure |
| Wholesale | **Case packs & MOQ on request** | Not mentioned anywhere | Brochure |
| Booth | **#3706** | n/a | Brochure |

## What this means

**The email now follows the brochure**, because the email links to the brochure and the two cannot
contradict each other in front of a buyer.

**Your docs site is understating the brand.** It's missing a SKU, roughly 600 reviews, third-party
testing, the 90-day guarantee and a Dog Food Advisor award. That site exists specifically so AI
assistants answer questions about Pup Choice accurately — so every assistant currently answering
from it is giving buyers a weaker and slightly wrong picture of the line. Worth a separate pass.

**One wording conflict needs a decision.** `brand.mdx` deliberately says GMP-*compliant* and NASC-
*participating*, and states the credentials belong to BPW Lab rather than to Pup Choice. The
brochure says GMP-*certified*, NASC-*member*. Those are different claims. The docs phrasing looks
like it was chosen carefully. Pick one and make both say it.

## The hand-built line book has been retired

Before you sent the real brochure I built an HTML "line book" from the docs site and published it
as an artifact. It was built on the understated figures in the table above — 7 SKUs, 1,167
reviews, no guarantee, no third-party testing — so it now contradicts the brochure you actually
handed out at booth #3706.

Two brochures that disagree in front of one buyer is worse than no brochure, so it's deleted from
the repo (recoverable in git history) and the email links yours instead. The published artifact is
private and no longer referenced anywhere.

If you want a web version of the real brochure later — link instead of a 3.5 MB CMYK download,
mobile-readable, and it tells you who opened it — that's worth doing properly against the PDF's
own design rather than reviving the version built on the wrong numbers.

## Which brochure file the email links, and why

The Drive folder holds four versions. All are already shared publicly (`anyone: reader`), so no
sharing step is needed.

| File | Size | Use |
|---|---|---|
| `PupChoice_SuperZoo2026_PROOF_RGB.pdf` | 6.1 MB | **Linked in the email.** RGB is the screen colour space — correct colours on a monitor and phone. |
| `PupChoice_SuperZoo2026_PRESS_CMYK.pdf` | 3.5 MB | Print only. CMYK renders muted and slightly wrong on screen. |
| `PupChoice_SuperZoo2026_TRIMSIZE_8.5x5.5.pdf` | 757 KB | Fastest to open. Swap to this if mobile load time matters more than colour fidelity. |
| `trimmed_front.jpg` / `trimmed_back.jpg` | ~360 KB each | The two brochure faces as images. |

The first draft linked the CMYK press file. That was the wrong one to put in front of a buyer —
these are people judging product photography, and CMYK on a screen undersells it.
