# texture

Generates the board textures, `apps/web/public/texture/*.webp`, from seeded noise. The same code
always gives the same picture.

The app paints these same textures with WebGL 2, a new picture for every seed, and only shows the
WebP where that fails. The shaders in `apps/web/src/app/definition/shader/` are a port of
`textures.mjs`: change both, or the fallback will look like another material.

The generated files are artifacts: change the definition and regenerate, never edit the WebP.

## Running it

```sh
pnpm texture:generate                  # every texture
pnpm texture:generate granite          # only these
pnpm texture:generate --out=/some/dir  # written somewhere else, to compare before replacing
```

## Files

- `textures.mjs` — the definitions. `TEXTURES` maps each file name to its side in pixels, its WebP
  quality and a `create()` that returns the colour of any point.
- `noise.mjs` — seeded value noise and the helpers to mix colours.
- `index.mjs` — paints the pixels and encodes them with sharp.

## How a texture is used

Each one is a slab 10×10 squares wide, and coordinates are given in squares. The board cuts a
window out of it for every square, so it never repeats and its edges need not match.

It is laid over the squares with `multiply`: white leaves the square's colour alone, anything else
darkens it. Keep it close to white and neutral, or it will tint every colour the board can have.

Light and dark squares can use different textures, as wood does: maple and sapele.

## Adding a texture

1. Write its `create…()` in `textures.mjs` and register it in `TEXTURES`.
2. `pnpm texture:generate <name>`.
3. Port it to `apps/web/src/app/definition/shader/` and register it in
   `apps/web/src/app/util/board-shader.ts`.
4. Add the material to `apps/web/src/app/definition/board-material.constant.ts` and its colours to
   `apps/web/src/scss/board-material.scss`.
