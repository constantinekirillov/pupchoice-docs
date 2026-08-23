#!/usr/bin/env python3
"""Build the Shopify product import CSV.

Every value here traces to the product reference in this repo or to the live
Amazon/Chewy listings. Fields we do not have real data for are emitted blank
rather than invented -- see shopify/README.md for the fill-in list.

Taxonomy release: 2026-08. Category IDs and attribute values are from
Shopify's published Standard Product Taxonomy; multi-value cells use the
semicolon separator Shopify's CSV documentation specifies for list metafields.

Regenerate with:  python3 shopify/build_import.py
"""
import csv, os

BLANK = ""          # needs real data; documented in README
VENDOR = "Pup Choice"
MFR = "BPW Lab (GMP-compliant facility, NASC member)"
CLAIMS = ("Nutritional supplement, not a medication. Supports normal function. "
          "Does not treat, cure or prevent disease.")
CLAIMS_TREAT = "Treat, not a supplement or medication. Not a dosed source of any nutrient."
DOCS = "https://pupchoice.com/docs"

# ---------------------------------------------------------------- products
P = [
 dict(h="omega-3-skin-coat-chews", title="Omega-3 Skin & Coat Chews for Dogs",
  cat="ap-2-42-9", path="Animals & Pet Supplies > Pet Supplies > Pet Vitamins & Supplements > Skin & Coat",
  type="Dog Skin & Coat Supplement", concern="Skin & coat", count="140",
  tags="skin & coat,omega-3,salmon oil,biotin,zinc,soft chews,daily supplement,made in usa,subscribe and save",
  seo_t="Omega-3 Skin & Coat Chews for Dogs | Wild Salmon Oil | Pup Choice",
  seo_d="Daily soft chews with wild Alaskan salmon oil, biotin, zinc and vitamin E to support normal skin and coat function. 140 chews, made in the USA.",
  actives="Wild Alaskan salmon oil 700 mg; EPA + DHA omega-3 200 mg; Biotin 2,500 mcg; Zinc 15 mg; Vitamin E 30 IU",
  allergen="Contains fish (salmon). No poultry, wheat or soy.",
  unsuitable="Puppies under 12 weeks without veterinary advice. Dogs with fish allergies.",
  timing="Coat turnover takes weeks. Most owners reporting a change do so past 30 days.",
  vet="Persistent itching, hot spots, hair loss, or broken or malodorous skin.",
  serving="By weight, per the chart on the jar. 140 soft chews per jar.",
  rev_n="243", rev_a="4.4", sub="TRUE",
  mf={"pet-supply-product-form":"Soft chews",
      "pet-dietary-preferences":"Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-OMG-140", opt="Salmon", price="27.99", cap="39.99", flavor="Salmon", asin="B0FK52PTQC")]),

 dict(h="probiotic-digestive-chews", title="Probiotic Digestive Chews for Dogs",
  cat="ap-2-42-8", path="Animals & Pet Supplies > Pet Supplies > Pet Vitamins & Supplements > Probiotics",
  type="Dog Digestive Supplement", concern="Digestive health", count="140",
  tags="digestive health,probiotics,prebiotics,gut health,enzymes,soft chews,daily supplement,made in usa,subscribe and save",
  seo_t="Probiotic Digestive Chews for Dogs | 5 Strains + Prebiotics | Pup Choice",
  seo_d="Daily soft chews with multi-strain probiotics, prebiotic fiber, digestive enzymes, pumpkin and turmeric to support normal digestive function. 140 chews.",
  actives="Bacillus coagulans 1B CFU; L. acidophilus 500M CFU; L. plantarum 250M CFU; B. subtilis + E. faecium 500M CFU; FOS + GOS prebiotic blend 50 mg; digestive enzymes; pumpkin; turmeric",
  allergen="Contains pork. No wheat or soy.",
  unsuitable="Puppies under 12 weeks without veterinary advice.",
  timing="Typically 2-4 weeks. The fastest-reading category in the range.",
  vet="Sudden or persistent diarrhea, vomiting, blood in stool, distended or painful abdomen, or refusal to eat.",
  serving="By weight, per the chart on the jar. 140 soft chews per jar.",
  rev_n="277", rev_a="4.53", sub="TRUE",
  mf={"pet-supply-product-form":"Soft chews",
      "pet-dietary-preferences":"Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-PRO-140", opt="Pork & Pumpkin", price="27.99", cap="39.99", flavor="Pork", asin="B0DSBMPDS7")]),

 dict(h="hip-joint-mobility-chews", title="Hip & Joint Mobility Chews for Dogs",
  cat="ap-2-42-6", path="Animals & Pet Supplies > Pet Supplies > Pet Vitamins & Supplements > Joint Health",
  type="Dog Joint Supplement", concern="Joints & mobility", count="140",
  tags="joint health,mobility,glucosamine,chondroitin,msm,green lipped mussel,senior dogs,large breed,soft chews,made in usa,subscribe and save",
  seo_t="Hip & Joint Mobility Chews for Dogs | 500mg Glucosamine | Pup Choice",
  seo_d="Daily soft chews with 500 mg glucosamine HCl, chondroitin, MSM, collagen, green-lipped mussel and turmeric to support normal joint function. 140 chews.",
  actives="Glucosamine HCl 500 mg; Chondroitin sulfate 250 mg; MSM 100 mg; Turmeric curcumin 50 mg; Vitamin C 25 mg; collagen; green-lipped mussel; boswellia; hyaluronic acid",
  allergen="Contains beef (bovine chondroitin, collagen) and shellfish (green-lipped mussel). No wheat or soy.",
  unsuitable="Dogs with shellfish allergies. Puppies under 12 weeks without veterinary advice.",
  timing="60 days minimum for a fair trial. Early reviews and late reviews describe different experiences.",
  vet="Sudden lameness, yelping, holding a leg up, or inability to bear weight.",
  serving="By weight, per the chart on the jar. 140 soft chews per jar.",
  rev_n="171", rev_a="4.7", sub="TRUE",
  mf={"pet-supply-product-form":"Soft chews",
      "pet-dietary-preferences":"Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-HIP-140", opt="Beef", price="27.99", cap="39.99", flavor="Beef", asin="B0DS18VSHM")]),

 dict(h="24-in-1-daily-multivitamin-chews", title="24-in-1 Daily Multivitamin Chews for Dogs",
  cat="ap-2-42-7", path="Animals & Pet Supplies > Pet Supplies > Pet Vitamins & Supplements > Multi-Vitamins",
  type="Dog Multivitamin", concern="Daily nutrition", count="140",
  tags="multivitamin,daily nutrition,24-in-1,chicken free,bacon,beef,soft chews,made in usa,subscribe and save,best seller",
  seo_t="24-in-1 Daily Multivitamin Chews for Dogs | Bacon & Beef | Pup Choice",
  seo_d="Twenty-four daily essentials in one soft chew: 8 vitamins, minerals, biotin, probiotics, glucosamine and salmon oil. Bacon variant is chicken-free. 140 chews.",
  actives="8 essential vitamins; 6 minerals; biotin; probiotics and fiber; glucosamine; collagen; salmon oil (EPA + DHA)",
  allergen="Bacon variant is chicken-free and suits poultry-sensitive dogs. Beef variant contains beef. Both contain fish (salmon oil). No wheat or soy.",
  unsuitable="Puppies under 12 weeks without veterinary advice.",
  timing="Ongoing daily coverage; no discrete endpoint to evaluate.",
  vet="Coat, energy and weight declining together points to a diet or health review, not a supplement.",
  serving="By weight, per the chart on the jar. 140 soft chews per jar.",
  rev_n="288", rev_a="4.58", sub="TRUE",
  mf={"pet-supply-product-form":"Soft chews",
      "pet-dietary-preferences":"Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-MVT-140-BF", opt="Beef", price="27.99", cap="39.99", flavor="Beef", asin="B0DSBL4J1Q"),
     dict(sku="PC-MVT-140-BC", opt="Bacon (chicken-free)", price="27.99", cap="39.99", flavor="Bacon", asin="B0FB45XJ75")]),

 dict(h="cranberry-urinary-support-chews", title="Cranberry Urinary Support Chews for Dogs",
  cat="ap-2-42", path="Animals & Pet Supplies > Pet Supplies > Pet Vitamins & Supplements",
  type="Dog Urinary Supplement", concern="Urinary health", count="140",
  tags="urinary support,bladder,cranberry,d-mannose,quercetin,soft chews,daily supplement,made in usa,subscribe and save,new",
  seo_t="Cranberry Urinary Support Chews for Dogs | D-Mannose | Pup Choice",
  seo_d="Daily bacon-flavored soft chews with cranberry PAC extract, 250 mg D-mannose, marshmallow root, quercetin and probiotics for normal urinary tract function.",
  actives="Cranberry PAC extract; D-mannose 250 mg; marshmallow root; quercetin; Lactobacillus acidophilus; prebiotic fiber",
  allergen="Contains pork (bacon flavor). No artificial colors, wheat or corn.",
  unsuitable="Not for acute urinary episodes. Puppies under 12 weeks without veterinary advice.",
  timing="Daily maintenance product. Not intended for, and not effective against, an acute episode.",
  vet="Straining, blood in urine, unproductive squatting, crying while urinating, or loss of house-training. Same-day veterinary attention -- obstruction is life-threatening within a day.",
  serving="By weight, per the chart on the jar. 140 soft chews per jar.",
  rev_n="40", rev_a="4.62", sub="TRUE",
  mf={"pet-supply-product-form":"Soft chews",
      "pet-dietary-preferences":"Made in the USA; No artificial colors or flavors",
      "pet-dietary-requirements":"Urinary health"},
  v=[dict(sku="PC-CRN-140", opt="Bacon", price="27.99", cap="39.99", flavor="Bacon", asin="B0GX7SNMGV")]),

 dict(h="freeze-dried-raw-salmon-dog-treats", title="Wild Catch Freeze-Dried Raw Salmon Dog Treats",
  cat="ap-2-3-9", path="Animals & Pet Supplies > Pet Supplies > Dog Supplies > Dog Treats",
  type="Dog Treats", concern="Treats & toppers", count="",
  tags="treats,toppers,freeze-dried,raw,single protein,grain free,salmon,training treats,picky eaters,made in usa",
  seo_t="Freeze-Dried Raw Salmon Dog Treats | Single Protein, Grain-Free | Pup Choice",
  seo_d="Wild-caught salmon and sweet potato, freeze-dried raw. Single-protein and grain-free with no fillers or artificial additives. Training treat or meal topper.",
  actives="Wild-caught salmon; sweet potato",
  allergen="Contains fish (salmon). No poultry, no grain, no fillers. Single protein.",
  unsuitable="Dogs with fish allergies.",
  timing="Immediate. Palatability is judged the same day.",
  vet="Not applicable; this is a treat.",
  serving="Training reward or crumbled as a topper. Keep treats under roughly 10% of daily calories.",
  rev_n="84", rev_a="4.71", sub="FALSE",
  mf={"pet-supply-product-form":"Dry","pet-food-form":"Dry","pet-treat-texture":"Crunchy",
      "pet-treat-type":"Training","package-type":"Bag",
      "dog-age-group":"Puppy; Junior; Adult; Senior","pet-food-supplements":"Omega-3",
      "pet-dietary-requirements":"Grain-free; Allergy & food sensitivity; Sensitive stomach; Skin & coat care; High protein",
      "pet-dietary-preferences":"All natural ingredients; Grain free; Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-TRT-SAL", opt="Salmon", price="21.99", cap="24.99", flavor="Salmon", asin="B0FYQ1X77Q")]),

 dict(h="freeze-dried-raw-turkey-dog-treats", title="Wild Catch Freeze-Dried Raw Turkey Dog Treats",
  cat="ap-2-3-9", path="Animals & Pet Supplies > Pet Supplies > Dog Supplies > Dog Treats",
  type="Dog Treats", concern="Treats & toppers", count="",
  tags="treats,toppers,freeze-dried,raw,single protein,grain free,turkey,pumpkin,training treats,made in usa",
  seo_t="Freeze-Dried Raw Turkey Dog Treats | Pumpkin & Sweet Potato | Pup Choice",
  seo_d="Turkey with pumpkin, sweet potato and cranberry, freeze-dried raw. Single-protein and grain-free, no fillers. Feeding amounts by weight on the pack.",
  actives="Turkey; turkey liver; turkey heart and gizzard; pumpkin; sweet potato; cranberry",
  allergen="Contains poultry (turkey). Not suitable for poultry-sensitive dogs -- recommend the salmon treats instead. No grain, no fillers.",
  unsuitable="Dogs with chicken or poultry sensitivities.",
  timing="Immediate. Palatability is judged the same day.",
  vet="Not applicable; this is a treat.",
  serving="Up to 10 pieces/day (1-10 lb); 25 (10-30 lb); 40 (30-60 lb); 65 (60 lb+). Start lower and adjust.",
  rev_n="64", rev_a="4.89", sub="FALSE",
  mf={"pet-supply-product-form":"Dry","pet-food-form":"Dry","pet-treat-texture":"Crunchy",
      "pet-treat-type":"Training","package-type":"Bag",
      "dog-age-group":"Puppy; Junior; Adult; Senior",
      "pet-dietary-requirements":"Grain-free; Allergy & food sensitivity; Sensitive stomach; High protein",
      "pet-dietary-preferences":"All natural ingredients; Grain free; Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-TRT-TUR", opt="Turkey", price="21.99", cap="24.99", flavor="Turkey", asin="B0FYQ3T9H1")]),

 dict(h="skin-coat-routine-bundle", title="Skin & Coat Routine Bundle",
  cat="ap-2-42-9", path="Animals & Pet Supplies > Pet Supplies > Pet Vitamins & Supplements > Skin & Coat",
  type="Dog Supplement Bundle", concern="Skin & coat", count="",
  tags="bundle,skin & coat,omega-3,salmon,routine,direct exclusive,new",
  seo_t="Skin & Coat Routine Bundle | Omega-3 Chews + Salmon Treats | Pup Choice",
  seo_d="Omega-3 Skin & Coat Chews paired with Wild Catch Salmon Treats. The daily active plus the topper that keeps a reluctant dog on routine. Direct-store exclusive.",
  actives="Omega-3 Skin & Coat Chews (140 ct) + Wild Catch Salmon Treats",
  allergen="Contains fish (salmon) throughout. No poultry.",
  unsuitable="Dogs with fish allergies.",
  timing="Judged on the chew's timeline: past 30 days.",
  vet="Persistent itching, hot spots, hair loss, or broken or malodorous skin.",
  serving="Chew by weight per the jar; treats as topper or reward.",
  rev_n="", rev_a="", sub="TRUE",
  mf={"pet-supply-product-form":"Soft chews",
      "pet-dietary-preferences":"Made in the USA; No artificial colors or flavors"},
  v=[dict(sku="PC-BND-SKC", opt="Bundle", price="39.98", cap="49.98", flavor="Salmon", asin="")]),
]

TAXO = [("dog-age-group","Dog age group"),("package-type","Package type"),
 ("pet-dietary-preferences","Pet dietary preferences"),("pet-dietary-requirements","Pet dietary requirements"),
 ("pet-food-flavor","Pet food flavor"),("pet-food-form","Pet food form"),
 ("pet-food-supplements","Pet food supplements"),("pet-supply-product-form","Pet supply product form"),
 ("pet-treat-texture","Pet treat texture"),("pet-treat-type","Pet treat type")]

CUSTOM = [("active_ingredients","Active ingredients"),("serving_guide","Serving guide"),
 ("chew_count","Chew count"),("primary_concern","Primary concern"),
 ("allergen_info","Allergen information"),("not_suitable_for","Not suitable for"),
 ("time_to_effect","Time to effect"),("claims_scope","Claims scope"),
 ("vet_advice_trigger","When to see a vet"),("manufacturer","Manufacturer"),
 ("country_of_origin","Country of origin"),("third_party_tested","Third-party tested"),
 ("amazon_asin","Amazon ASIN"),("review_count","Review count (marketplace corpus)"),
 ("review_average","Review average (marketplace corpus)"),
 ("subscription_eligible","Subscription eligible"),("reference_url","Reference page")]

BASE = ["Handle","Title","Body (HTML)","Vendor","Product Category","Type","Tags","Published",
 "Option1 Name","Option1 Value","Variant SKU","Variant Grams","Variant Inventory Tracker",
 "Variant Inventory Qty","Variant Inventory Policy","Variant Fulfillment Service","Variant Price",
 "Variant Compare At Price","Variant Requires Shipping","Variant Taxable","Variant Barcode",
 "Variant Weight Unit","Variant Tax Code","Cost per item","Gift Card","SEO Title","SEO Description",
 "Google Shopping / Gender","Google Shopping / Age Group","Google Shopping / MPN",
 "Google Shopping / Condition","Google Shopping / Custom Product",
 "Google Shopping / Custom Label 0","Google Shopping / Custom Label 1",
 "Google Shopping / Custom Label 2","Google Shopping / Custom Label 3",
 "Google Shopping / Custom Label 4","Status"]

cols = BASE + [f"{lbl} (product.metafields.shopify.{h})" for h,lbl in TAXO] \
            + [f"{lbl} (product.metafields.custom.{k})" for k,lbl in CUSTOM]

def body(p):
    o=[f"<p>{p['seo_d']}</p>", "<h3>What's in it</h3>",
       "<ul>"+"".join(f"<li>{x.strip()}</li>" for x in p['actives'].split(';'))+"</ul>",
       f"<h3>Serving</h3><p>{p['serving']}</p>",
       f"<h3>Allergens</h3><p>{p['allergen']}</p>"]
    if p['timing']: o.append(f"<h3>What to expect</h3><p>{p['timing']}</p>")
    scope = CLAIMS_TREAT if p['concern']=="Treats & toppers" else CLAIMS
    o.append(f"<p><em>{scope}</em></p>")
    if p['vet'] != "Not applicable; this is a treat.":
        o.append(f"<p><strong>See a veterinarian for:</strong> {p['vet']}</p>")
    return "".join(o)

def band(n):
    if not n: return "no-corpus"
    n=int(n)
    return "high-volume" if n>=200 else "mid-volume" if n>=80 else "low-volume"

rows=[]
for p in P:
    for i,v in enumerate(p["v"]):
        r={c:"" for c in cols}
        r["Handle"]=p["h"]
        r["Option1 Name"]="Flavor" if len(p["v"])>1 else "Title"
        r["Option1 Value"]=v["opt"]
        r["Variant SKU"]=v["sku"]
        r["Variant Price"]=v["price"]; r["Variant Compare At Price"]=v["cap"]
        r["Variant Inventory Tracker"]="shopify"; r["Variant Inventory Policy"]="deny"
        r["Variant Fulfillment Service"]="manual"
        r["Variant Requires Shipping"]="TRUE"; r["Variant Taxable"]="TRUE"
        r["Variant Weight Unit"]="g"
        r["Variant Grams"]=BLANK; r["Variant Barcode"]=BLANK
        r["Variant Inventory Qty"]=BLANK; r["Cost per item"]=BLANK; r["Variant Tax Code"]=BLANK
        # Google Shopping -- gender/age group are apparel attributes, left blank on purpose
        r["Google Shopping / Condition"]="new"
        r["Google Shopping / MPN"]=v["sku"]
        r["Google Shopping / Custom Product"]="FALSE"
        r["Google Shopping / Custom Label 0"]=p["concern"]
        r["Google Shopping / Custom Label 1"]=("treat" if p["concern"]=="Treats & toppers"
                                               else "bundle" if "Bundle" in p["type"] else "supplement")
        r["Google Shopping / Custom Label 2"]=f"subscription-{'yes' if p['sub']=='TRUE' else 'no'}"
        r["Google Shopping / Custom Label 3"]=band(p["rev_n"])
        r["Google Shopping / Custom Label 4"]=("direct-exclusive" if not v["asin"] else "multichannel")
        if i==0:
            r.update({"Title":p["title"],"Body (HTML)":body(p),"Vendor":VENDOR,
              "Product Category":p["path"],"Type":p["type"],"Tags":p["tags"],
              "Published":"TRUE","Gift Card":"FALSE","Status":"active",
              "SEO Title":p["seo_t"],"SEO Description":p["seo_d"]})
            for h,lbl in TAXO:
                r[f"{lbl} (product.metafields.shopify.{h})"]=p["mf"].get(h,"")
            cm={"active_ingredients":p["actives"],"serving_guide":p["serving"],
                "chew_count":p["count"],"primary_concern":p["concern"],
                "allergen_info":p["allergen"],"not_suitable_for":p["unsuitable"],
                "time_to_effect":p["timing"],
                "claims_scope":CLAIMS_TREAT if p["concern"]=="Treats & toppers" else CLAIMS,
                "vet_advice_trigger":p["vet"],"manufacturer":MFR,
                "country_of_origin":"United States","third_party_tested":"TRUE",
                "amazon_asin":v["asin"],"review_count":p["rev_n"],"review_average":p["rev_a"],
                "subscription_eligible":p["sub"],"reference_url":f"{DOCS}/products/{p['h']}"}
            for k,lbl in CUSTOM: r[f"{lbl} (product.metafields.custom.{k})"]=cm[k]
        r[f"Pet food flavor (product.metafields.shopify.pet-food-flavor)"]=v["flavor"]
        if i>0:
            r[f"Amazon ASIN (product.metafields.custom.amazon_asin)"]=v["asin"]
            r[f"Allergen information (product.metafields.custom.allergen_info)"]=(
                "Chicken-free. Suitable for dogs with poultry sensitivities. Contains fish (salmon oil)."
                if "Bacon" in v["opt"] else "")
        rows.append(r)

out=os.path.join(os.path.dirname(os.path.abspath(__file__)),"products-import.csv")
with open(out,"w",newline="",encoding="utf-8") as f:
    w=csv.DictWriter(f,fieldnames=cols); w.writeheader(); w.writerows(rows)
print(f"wrote {out}")
print(f"  {len(rows)} rows x {len(cols)} columns")
print(f"  base={len(BASE)}  taxonomy={len(TAXO)}  custom={len(CUSTOM)}")
