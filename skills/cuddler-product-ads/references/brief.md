# The brief: facts, angles, copy, batch.json

## Facts

| Good proof | Not proof |
|---|---|
| The user's own product page, price list or terms, with the address | "Everybody knows" |
| A spec sheet, test report or certificate, with the page | A model's answer, yours included |
| "Told by the founder, 3 March", for things only they know (how it is made, where it ships) | The same, for a health result, a ranking or a comparison |

Write a fact as the proof says it, limits included: "up to 40 hours at half volume" does not become "40 hours", "keeps drinks cold" does not become "still ice", "water-resistant" does not become "waterproof", and "free returns within 30 days" does not become "try it for 30 days" (a used one may not be taken back). Copy may say less than the fact, never more. `check` compares numbers and strong words only, so read each line against its fact yourself. A picture is a claim too: don't show a waterproof bag if nobody says it is waterproof.

## Angles

An angle is one fact, one buyer and one thing to show. Good ones come from:

- the thing the product does that its buyer does by hand now;
- a number from the spec sheet, shown as a moment ("still cold at sunset" for a flask that keeps drinks cold for a day);
- what is in the box, the size next to a hand, the parts up close;
- a price, a bundle, delivery or returns, as they stand on the page today;
- one use in one real place, for one kind of buyer.

If two angles would get the same picture, they are one angle. Give every angle a different look (see pictures.md), so that the set can show which idea works and not only which headline.

## Copy limits

| Field in `copy` | Where it goes | Limit |
|---|---|---|
| `headlines` (up to 5) | Google headline | 30 |
| `long_headline` | Google long headline | 90 |
| `descriptions` (up to 5) | Google description | 90 |
| `primary_text` | Meta text above the ad | 125 before it is cut off |
| `social_headline` | Meta headline | 40 before it is cut off |
| `linkedin_text`, `linkedin_headline` | LinkedIn | 150 and 70 before they are cut off |
| `reddit_title` | Reddit title | 300; about 100 reads well |

Google counts a Chinese, Japanese or Korean character as two. Checked on the platforms' help pages on 2026-12-12; the upload page is right when it disagrees.

On a picture: a title of at most six words and one line under it. The title says the fact, the line says the product or the condition. No "Shop now" on a picture: the platform draws its own button.

## batch.json

Paths are relative to the batch folder.

```json
{
  "name": "Tidemark flask, spring",
  "language": "en",
  "brand": { "name": "Tidemark", "logo": "logo.png", "panel": "#12302a", "accent": "#ffb86b" },
  "facts": [
    { "id": "F1", "text": "Keeps drinks cold for 24 hours", "proof": "Spec sheet v3, page 2" },
    { "id": "F2", "text": "Free returns within 30 days", "proof": "Returns page, read on 14 March", "until": "2027-03-31" }
  ],
  "originals": [
    { "id": "dune-wide-a", "file": "raw/dune-wide-a.webp", "aspect": "16:9", "status": "made", "focus": [0.6, 0.5],
      "model": "the modelId you used", "key": "ads-tidemark-dune-wide-a", "cuddler_id": "the id create_image returned",
      "prompt": "The flask from @Image1 standing in the sand …" },
    { "id": "dune-tall-a", "aspect": "3:4", "status": "planned", "key": "ads-tidemark-dune-tall-a", "prompt": "…" },
    { "id": "pour-tall-a", "file": "raw/pour-tall-a.mp4", "aspect": "9:16", "status": "made", "key": "ads-tidemark-pour-tall-a", "prompt": "…" },
    { "id": "hand-tall-a", "aspect": "9:16", "status": "planned", "key": "ads-tidemark-hand-tall-a", "prompt": "…" }
  ],
  "angles": [
    {
      "id": "cold",
      "facts": ["F1"],
      "copy": {
        "headlines": ["Cold for 24 hours"],
        "descriptions": ["Fill it in the morning. It keeps drinks cold for 24 hours."],
        "primary_text": "Cold in the morning, cold at sunset. Tidemark keeps drinks cold for 24 hours."
      },
      "pictures": [
        { "id": "dune", "originals": ["dune-wide-a", "dune-tall-a"], "title": "Cold for 24 hours", "line": "The Tidemark flask" }
      ],
      "films": [
        {
          "id": "cold-film", "seconds": 15, "hook": "Noon. Still cold.", "sound": "clips",
          "shots": [
            { "originals": ["pour-tall-a"], "from": 0.5, "seconds": 4 },
            { "originals": ["dune-wide-a", "dune-tall-a"], "seconds": 3.5, "move": "in", "caption": "Cold for 24 hours" },
            { "originals": ["hand-tall-a"], "seconds": 5 }
          ],
          "end": { "seconds": 2.5, "title": "Tidemark", "line": "Cold for 24 hours", "button": "See the flask" }
        }
      ]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `brand.panel`, `brand.accent` | Colours as `#rrggbb`: the plate behind the words, and the button. The script picks dark or light ink to suit |
| `brand.font` | A font installed on this computer, or a font file in the batch folder. Optional |
| `brand.logo` | PNG, with a transparent background, that reads on `panel`. Without it the name is written |
| `ai_label` | The small note on every picture and film, "AI-generated" unless you say otherwise. Translate it; use `""` only if the user asks, and tell them the platforms' own AI switches then matter more |
| `picture_sizes`, `film_sizes` | Lists such as `["1200x628", "1080x1920"]`. Unsaid: 1200x628, 1200x1200, 1440x1800 and 1080x1920 for pictures, 1080x1080 and 1080x1920 for films |
| `originals[]` | Every picture and every clip, made by Cuddler or given by the user, one entry per take |
| `originals[].status` | `planned`, `made` or `rejected` (with a `why`) |
| `originals[].focus` | Where the product is, from the left and from the top, 0 to 1. Crops keep it |
| `originals[].marked` | `true` for a clip that carries a corner mark: it is shown whole, never cropped |
| `pictures[].originals`, `shots[].originals` | Every shape of the same picture or clip. The script takes the one that loses least in each size |
| `title`, `line`, `caption` | `\n` forces a line break |
| `shots[].from`, `seconds` | Where the cut starts in the clip, and its length. All shots plus `end.seconds` must equal `seconds` |
| `shots[].move` | For pictures: `in`, `out` or `none` |
| `shots[].mute` | `true` drops that clip's sound |
| `sound` | `clips`, `none`, or a sound file the user has the rights to |
| `pictures[].status`, `films[].status` | Empty means draft. Write `approved` or `rejected` only when the user said so |

Ids are letters, digits, `-` and `_`, and each is used once in the whole file.
