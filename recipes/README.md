# recipes

Recipes grouped by cooking style. Lives at `schippeaux.github.io/recipes/`.

## Files
- `index.html`, `css/style.css` — the page. Plain static files.
- `js/main.js` — views, ticks, steps, keep-awake, shopping list page.
- `js/quantities.js` — serving scaler, cooker warnings, shopping-list merging.
- `js/mine.js` — my notes and photos, synced through the GitHub contents API.
- `recipes.json` — `styles` (one tab each) and `recipes`.
- `images/` — library photo per recipe, max 960 px.
- `user/notes.json`, `user/photos/` — written by the page. Don't hand-edit;
  `git fetch` before pushing, because the page commits to `main`. **Public.**
- `icons/apple-touch-icon.png` — home-screen icon.

Bump the `?v=` on the CSS and JS links in `index.html` when they change.

Ticks, finished steps, servings and the shopping list are per browser
(`localStorage`, keys `recipes:*`). Notes and photos sync when the site-wide
`github-token` (set on the home page, Contents read/write on this repo) exists.

## Adding a recipe
```
{
  "id": "kebab-case-slug",            // unique; used in the URL
  "style": "pressure-cooker",         // pressure-cooker | wok | stovetop | salads
  "title": "", "diet": "vegetarian",  // vegetarian | chicken | beef | seafood
  "cuisine": "", "servings": 4, "prep": "", "total": "",
  "pressure": "", "release": "",      // pressure cooker only
  "cook": "",                         // other styles
  "blurb": "",
  "ingredients": [ { "group": "", "items": ["{200} g rice", "{2} {onion|onions}"] } ],
  "steps": ["Add {450} ml stock."],
  "note": "",                         // optional
  "cooker": { "fillLitres": 2.0, "line": "half", "liquidMl": 500 },  // pressure cooker only
  "image": "images/<id>.jpg",         // or null
  "credit": { "author": "", "licence": "", "licenceUrl": "", "source": "" }
}
```
- `{number}` scales with servings. `{one|many}` follows the number before it.
  Leave a number bare if it must not scale (sizes, fixed steaming water).
- `fillLitres`: estimated volume in the pot at base servings. `line`: `half`
  (beans, grains, foaming food) or `twothirds`. `liquidMl`: the liquid that
  makes steam, at base servings; keep it at 375 or more (5.7 L cooker).
- Alternatively `"cooker": { "maxServings": 4, "maxReason": "" }`.

## Adding a style (tab)
Add `{ "id", "name", "note" }` to `styles`.

## Rules
- Seafood is fine.
- No pork and no lamb, including hidden sources (bacon, lardons, gelatine, lard,
  pork or lamb stock).
- Vegetarian recipes: no meat or fish sauces. Flag products that often contain
  animal ingredients (curry roux, hard cheese).
- Photos: own photos or openly licensed only, with credit. Look at each photo
  before using it; default library images often show pork.
