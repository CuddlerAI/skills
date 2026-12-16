# Sizes, platform rules and the list a person checks

Read from the platforms' help pages on 2026-12-12. They change; the upload page is right when it disagrees.

## Pictures

| Where | Layer | Sizes |
|---|---|---|
| Google responsive display, Demand Gen, Performance Max | `clean/` | 1200x628 and 1200x1200 are required; 1440x1800 and 1080x1920 are optional |
| Meta feed | `copy/` | 1440x1800, 1200x1200 |
| Meta Stories and Reels | `copy/` | 1080x1920 |
| LinkedIn | `copy/` | 1200x628, 1200x1200, 1440x1800 |
| Reddit | `copy/` | 1440x1080, 1200x1200, 1440x1800 |

- **Google:** no text, logo, button, border or collage laid over a picture in a responsive ad; Google adds the words itself from the headlines and descriptions. The small AI note is the exception it allows. Use `clean/`.
- **Stories and Reels:** the app covers the top 14%, the bottom 35% and 6% on each side. The script keeps words out of there, so the empty band at the top of a 1080x1920 picture is on purpose. The product should sit in the middle third too.
- JPEG in sRGB, at most 5 MB. The script sees to it.
- Other platforms (TikTok, Pinterest, shops): not checked. Read the upload page first, then add the size to `picture_sizes`.

## Films

| Where | Sizes |
|---|---|
| Google | Through a YouTube link only: 1920x1080, 1080x1080, 1080x1920 |
| Meta feed | 1080x1350, 1080x1080 |
| Meta Stories and Reels | 1080x1920 |
| LinkedIn | 1920x1080, 1080x1080, 1080x1350, 1080x1920 |
| Reddit | 1920x1080, 1080x1080, 1080x1350; a 9:16 film gets black bars |

The script writes H.264 and AAC at 29.97 frames a second and −14 LUFS. Fifteen seconds suits all of them. Most people watch without sound, so the hook and the captions have to carry the film.

Order inside a film: the hook is up for the first 2.6 seconds, over a picture that already shows the product or the problem; captions start after it; each shot shows something new; the end card has the name, the fact and the button, for at least two seconds.

## AI labels

Every file carries a small "AI-generated" note. The platforms also have their own switch or label for AI-made ads (in the account settings at Google, on the ad at Meta and Reddit), and the law asks for a notice in some places: Google names the EU, India, New York, California, South Korea and Vietnam. The user sets that when uploading.

## A person checks

Give this list to the user with the folder. You can't do these for them.

1. **Watch every film once with the sound on, and once without.** Nobody has heard them yet. Listen for jumps between shots, noise, a voice that says something odd, and an end that stops too early.
2. **Look at every picture on a phone.** Is the product exactly yours: the shape, the colour, the label?
3. **Read every line against its proof**, in `overview.html`. Is the fact still true today, and is the price the one on the page?
4. Is there any lettering, logo or sign in a picture that isn't yours?
5. Does anybody in a picture look like a real person, or too young?
6. Does the ad promise the same as the page it leads to?
7. Is the product in a group with special rules (health, money, alcohol, housing, jobs)?

Nothing in a new batch has been tested as an ad. Which picture works is something only a small first run can tell.
