# Tonight's send — Tier 1 (18 recipients)

One email, out before tomorrow morning, to every distributor, channel partner and multi-store
buyer in the file. Purpose is to open a channel and connect the dots from the show — not to sell.

**From:** `woof@pupchoice.com` · **Method:** Brevo transactional, 1:1, 20s apart
**Body:** `bodies/T1.txt` · **List:** `data/T1_tonight.csv` (explicit allowlist, not a rule)

**Subject:** Pup Choice — following up from booth #3706

---

## Why an explicit allowlist

Rules are right for 223 leads and wrong for 18. A mis-bucketed row in a bulk nurture campaign
costs an impression; a mis-bucketed row here costs a relationship we only get to open once. Every
recipient is named in `build_tonight_list.py` with the reason they're on it, and the five held
back are named with the reason they're not.

**Held back tonight:** Gollon Brothers (aquatics, we're dog-only), Earthwise Norfolk's manager
(same store as the GM — one email per location), Calusa Veterinary (needs the channel decision
and a different email), and two aquarium retailers.

---

## What the email does

- **Opens with the show, in the first line.** Recall is the whole job of email one.
- **Refuses to pitch, out loud.** "I'm not going to pitch you in a cold email" earns the two
  minutes that follow, and it's true — there's no ask for an order anywhere in it.
- **Links the real trade brochure rather than attaching it.** It's the same asset handed out at
  booth #3706, so the email and the brochure say the same thing. A 3.5 MB attachment on cold email
  hurts deliverability and gets stripped by corporate filters; the Drive link is already shared
  publicly and needs no further setup.
- **Answers the objection before it's raised.** The MAP and wholesale-terms line is the single
  most important sentence for a distributor audience: it says we won't put their retailers in a
  fight with our own Amazon pricing. This is the sentence that earns a reply from Southeast Pet.
- **Asks an open question, not a closing one.** "How would you normally evaluate a line like
  ours" can be answered by a purchasing agent, a broker, a category manager and a franchise GM
  alike — which is what lets one email serve all 18.
- **Leaves the door open on the way out.** The last line makes "not now" a safe reply, which is
  how you get a "not now" instead of silence.

No pricing appears anywhere, per the channel rule.

---

## Before this sends — three checks

**1. `woof@pupchoice.com` must be a verified sender in Brevo,** with SPF and DKIM passing on
`pupchoice.com`. 18 messages won't trip volume filters, but an unauthenticated From on a domain
with no history will land in spam at exactly the companies we care about.

**2. `BREVO_API_KEY` is not set in this environment.** Nothing can send until it is.

**3. Read the dry run.** `send_transactional.py` without `--execute` prints all 18 merged emails.
Read Mary Pyle's and Rose Schmidt's specifically — Mary's company name is repaired by hand in the
list builder, and Rose is on a personal Gmail despite being a Category Manager.

---

## Facts in this email come from your brochure, not the docs site

The two disagree — see `BROCHURE-DISCREPANCIES.md`. The email follows the brochure it links to,
because those two cannot contradict each other in front of a buyer. One item still needs your eye:
the Dog Food Advisor Editor's Choice is stated without naming a SKU, because the brochure's layout
doesn't make it unambiguous which product carries it. Name it and the line gets stronger.

---

## To send

```bash
cd campaign/scripts

python3 build_tonight_list.py \
    --workbook /path/to/SuperZoo_2026_Lead_Intelligence.xlsx --outdir ../data

# Read all 18 merged emails first
python3 send_transactional.py --csv ../data/T1_tonight.csv \
    --body ../drafts/bodies/T1.txt \
    --subject "Pup Choice — following up from booth #3706"

# Approve in approval.json (set T1_tonight true, fill approved_by), then:
BREVO_API_KEY=xkeysib-... python3 send_transactional.py --csv ../data/T1_tonight.csv \
    --body ../drafts/bodies/T1.txt \
    --subject "Pup Choice — following up from booth #3706" --execute
```

At 20 seconds apart, 18 sends take about six minutes.

---

## What happens next

Replies split three ways, and each has a different owner:

| Reply | Next step |
|---|---|
| "Here's our vendor process" | Send exactly what they named, within 24h. Nothing else. |
| "Who do you order through?" answered | Route to that distributor, log it in the workbook. |
| Silence from Southeast Pet or CFD | They were always a phone call. See `silver-bullet-southeast-pet.md` — this email was the warm-up, not the play. |

Update Status, Owner, Date Contacted and Next Step in the workbook as replies land.
