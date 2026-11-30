# recipes

Recipes grouped by cooking style. Lives at `schippeaux.github.io/recipes/`.

## Files
- `index.html`, `css/style.css`, `js/main.js` — the page. Plain static files, no build step.
- `recipes.json` — all the content: `styles` (one tab each) and `recipes`.
- `images/` — one photo per recipe, max 960 px.
- `icons/apple-touch-icon.png` — home-screen icon.

Ingredient ticks are stored per browser (`localStorage`, key `recipes:ticks:<id>`).

## Adding a recipe
Add an object to `recipes` in `recipes.json`:

```
{
  "id": "kebab-case-slug",            // unique; used in the URL
  "style": "pressure-cooker",         // must match a styles[].id
  "title": "", "diet": "vegetarian",  // vegetarian | chicken | beef | fish
  "cuisine": "", "serves": "", "prep": "", "pressure": "", "release": "", "total": "",
  "blurb": "",
  "ingredients": [ { "group": "", "items": [""] } ],
  "steps": [""],
  "note": "",                         // optional
  "image": "images/<id>.jpg",         // or null
  "credit": { "author": "", "licence": "", "licenceUrl": "", "source": "" }  // omit for own photos
}
```

## Adding a style (tab)
Add `{ "id", "name", "note" }` to `styles`, then add recipes with that `style`.
`pressure`, `release` are required fields today; relabel them in `js/main.js`
before adding a style where they don't apply.

## Rules
- No pork and no lamb, including hidden sources (bacon, lardons, gelatine, lard,
  pork or lamb stock).
- Vegetarian recipes: no meat or fish sauces. Flag products that often contain
  animal ingredients (curry roux, hard cheese).
- Photos: own photos or openly licensed only, with credit. Look at each photo
  before using it; default library images often show pork.
