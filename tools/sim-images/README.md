# Simulated product pictures

Draws `public/sim/<reagent id>.webp`, the main picture of each reagent in the app.
The lab's own photos stay in the database and are shown as the second picture.

- `items.js`: what each box says, read from the lab's photos. Add only text that can
  be read on the real label. Never add a lot or an expiry date.
- `render.js`: the box, bottle and vial shapes (three.js, drawn in headless Chrome).
- `build.sh`: redraws all of them, or only some: `tools/sim-images/build.sh 45,10`.

After adding a reagent, also add its id and code to `src/domain/simImages.js`.
Compare the new picture with the real photo before publishing it.
