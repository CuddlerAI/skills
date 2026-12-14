# Pictures and clips: prompts, looks, what goes wrong

## A prompt that works

Five parts, in this order, in plain sentences:

1. **The product**, as it looks: material, colour, shape, size next to something known. With a reference: "the flask from @Image1, same shape, colour and lid". Never its name or the brand's (Hard rule 7).
2. **One thing happening** in one place, at one time of day.
3. **The look**: light, lens, colours (below).
4. **Room**: "the whole flask in the middle of the frame, with space on every side". Crops take the edges, so nothing that matters goes there.
5. **What must not be there**: "no other product, no text, no letters, no logo, blank surfaces".

List what may appear and stop. A model fills a vague scene with props of its own, and those carry lettering.

Write each shape for itself: in `16:9` the product sits with the place around it, in `3:4` the same scene stands closer and taller. Keep everything else in the two prompts the same.

People: say an age ("a woman of about 35"), adult face and build, ordinary features, what the hands do. No "star", "model" or "celebrity" wording, which drifts toward real faces. If a realistic person is refused, show hands only, or use an illustrated look.

## Looks

Give each angle a different one. They are ways to make pictures unlike each other; none of them is known to sell better. Describe a look by what it looks like, never by a director, a studio, a film or an artist.

| Look | Say |
|---|---|
| Studio product | seamless backdrop in one colour, large soft light from the left, gentle shadow, 85 mm lens |
| Window light | quiet room, soft daylight from one side, pale walls, natural colours |
| Golden hour | low warm sun behind, long shadows, light haze |
| Night street | wet street after rain, coloured signs out of focus and unreadable, deep shadows |
| Monumental | tiny product against a huge plain shape or landscape, hard light, still air |
| Symmetry | everything centred and flat to the camera, pastel colours, neat rows |
| Low key | black background, one narrow light along the edge |
| Colour fields | two or three flat bold colours, hard shadow, seen from above |
| Motion | powder, water or fabric frozen around the product, very short exposure |
| 3D animation | rounded shapes, soft materials, warm light |
| Painted | visible brush strokes, big sky, calm colours |
| Paper, felt or clay | hand-made miniature set, visible fibres, small depth of field |

## Look at every picture, at full size

Reject it when one of these is true:

- The product is wrong: another lid, another colour, a missing button, a part that can't exist, the wrong number of them.
- There is lettering, or something like it, anywhere: the side of a box, a lid, a dial, a label, a book spine, a sign, a jacket, a shoe.
- A person looks younger than 25, or like somebody known. Hands, fingers, teeth or reflections are off.
- Something leans, floats or is held in a way that can't be.
- It shows more than the fact says.
- The product is cut off, or so near an edge that a crop will cut it.

What helps:

- **Lettering comes back:** remove the thing that carries it. Boxes, signs, books, screens, clocks and number plates invite it; a plain cloth or a stone doesn't. "Blank sides, no printing" works better than "no text" alone.
- **The product drifts:** crop the reference to the product, on a plain background, and say "same shape, colour and proportions as @Image1". Make one picture with it before the others, to see that the model really uses it.
- **Two failures:** change the scene or the angle. A third wording of the same scene rarely helps.
- **A soft picture:** ask for a higher `resolution`. Enlarging doesn't bring detail back.

## Clips

- One action and one camera move, described in the order they happen. State the light once.
- Start from an approved picture (`first_frame`); the prompt then only says what moves.
- Say what stays still: "the flask does not move, the camera moves slowly closer".
- Ask for the sound: "wind and the clink of ice, no music, no voices". Music from three different clips can't be cut together.
- Watch the last second. Text and changed products tend to appear there; end the cut earlier with `seconds`.
- For longer prompts, use the advice in the `cuddler-generate` skill.
