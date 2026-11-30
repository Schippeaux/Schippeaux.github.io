// Quantity templates, serving limits and shopping-list merging.
//   "{200} g lentils"            number that scales with servings
//   "{2} bay {leaf|leaves}"      word that follows the last number (1 or less = singular)
(function(){
  "use strict";
  var FRACTIONS = [[0,""],[1/4,"1/4"],[1/3,"1/3"],[1/2,"1/2"],[2/3,"2/3"],[3/4,"3/4"],[1,""]];
  var LINES = { half: [1/2, "half-full"], twothirds: [2/3, "two-thirds"] };

  function parse(text){
    return String(text).split(" ").reduce(function(sum, part){
      var f = part.split("/");
      return sum + (f.length === 2 ? f[0] / f[1] : Number(part));
    }, 0);
  }

  // unit decides the rounding: metric gets decimals, spoons and counts get fractions.
  function format(n, unit){
    if (unit === "g" || unit === "ml") return String(n >= 50 ? Math.round(n / 5) * 5 : Math.max(1, Math.round(n)));
    if (unit === "kg" || unit === "L") return String(Math.round(n * 100) / 100);
    var whole = Math.floor(n), rest = n - whole;
    var best = FRACTIONS.reduce(function(a, b){ return Math.abs(b[0] - rest) < Math.abs(a[0] - rest) ? b : a; });
    if (best[0] === 1) whole += 1;
    if (!whole && !best[1]) return "1/4";
    return [whole || "", best[1]].filter(String).join(" ");
  }

  function render(template, factor){
    var last = 1;
    var scaled = factor === 1 ? template : template.replace(/\{([^{}|]+)\} g\b(?! tin)/g, function(m, num){
      var grams = parse(num) * factor;
      return grams >= 1000 ? "{" + (grams / 1000 / factor) + "} kg" : m;
    });
    var out = scaled.replace(/\{([^{}|]+)\}|\{([^{}|]*)\|([^{}|]*)\}/g, function(m, num, one, many, at){
      if (num !== undefined){
        if (factor === 1){ last = parse(num); return num; }
        last = parse(num) * factor;
        var unit = (scaled.slice(at + m.length).match(/^ (g|kg|ml|L)\b/) || [])[1];
        var text = format(last, unit);
        last = parse(text);
        return text;
      }
      return last > 1 ? many : one;
    });
    return factor === 1 ? out : out.replace(/ g tin /, " g tinned ");
  }

  // Warnings for the chosen number of servings.
  function limits(recipe, style, servings){
    var c = recipe.cooker, pot = style && style.cooker, out = [];
    if (!c || !pot) return out;
    var factor = servings / recipe.servings;
    if (c.maxServings && servings > c.maxServings)
      out.push(c.maxReason + " Cook the rest as a second batch.");
    if (c.fillLitres){
      var line = LINES[c.line];
      var max = Math.floor(recipe.servings * pot.litres * line[0] / c.fillLitres + 1e-9);
      if (servings > max)
        out.push("Too full for one batch: this recipe should stay under the " + line[1] + " line of your " +
          pot.litres + " L cooker, about " + max + " serves (estimate). Cook two batches.");
    }
    if (c.liquidMl && c.liquidMl * factor < pot.minLiquidMl - 0.5){
      var min = Math.ceil(recipe.servings * pot.minLiquidMl / c.liquidMl - 1e-9);
      out.push("Not enough liquid: about " + Math.round(c.liquidMl * factor) + " ml, and a " + pot.litres +
        " L cooker needs " + pot.minLiquidMl + " ml. Make at least " + min + " serves.");
    }
    return out;
  }

  var SKIP = /^(iced |boiling )?water$|of the chicken broth/i;
  var ALIAS = { "coriander leaves":"coriander", "chopped parsley":"parsley", "parsley to serve":"parsley", "steamed rice":"rice" };

  // One ingredient template -> {key, one, many, unit, amount}; amount null means "some".
  function parseItem(template, factor){
    var m = template.match(/^\{([^{}|]+)\}(?:-\{([^{}|]+)\})?(?: (g|kg|ml|L|tsp|tbsp|cm)\b)? (.*)$/);
    if (!m){
      // Unscaled "375 ml water" style lines still need to be recognised as water.
      if (SKIP.test(template.replace(/^[\d. ]+(ml|L) /, ""))) return null;
      var name = template.replace(/ to serve$/i, "").toLowerCase();
      name = ALIAS[template.toLowerCase()] || ALIAS[name] || name;
      return { key:name, one:name, many:name, unit:"", amount:null };
    }
    var rest = m[4].replace(/\([^)]*\)/g, "").split(",")[0].replace(/ mixed with .*$/, "")
      .replace(/^tin /, "tinned ").replace(/^large /, "").replace(/^brown (?=\{onion)/, "").trim();
    if (SKIP.test(rest.replace(/\{[^{}]*\}/g, ""))) return null;
    var one = rest.replace(/\{([^{}|]*)\|[^{}|]*\}/g, "$1");
    var many = rest.replace(/\{[^{}|]*\|([^{}|]*)\}/g, "$1");
    var unit = m[3] || "", amount = parse(m[2] || m[1]) * factor;
    if (unit === "kg"){ unit = "g"; amount *= 1000; }
    if (unit === "L"){ unit = "ml"; amount *= 1000; }
    var key = one.toLowerCase();
    return { key: ALIAS[key] || key, one: ALIAS[key] || one, many: ALIAS[key] || many, unit:unit, amount:amount };
  }

  // entries: [{recipe, factor, ticked:[keys]}] -> merged lines of what's still needed.
  function shopping(entries){
    var lines = {};
    entries.forEach(function(e){
      e.recipe.ingredients.forEach(function(g, gi){
        g.items.forEach(function(t){
          if (e.ticked.indexOf(gi + "|" + t) > -1) return;
          var p = parseItem(t, e.factor);
          if (!p) return;
          var l = lines[p.key] || (lines[p.key] = { key:p.key, one:p.one, many:p.many, units:{}, some:false, from:[] });
          if (p.amount === null) l.some = true; else l.units[p.unit] = (l.units[p.unit] || 0) + p.amount;
          if (l.from.indexOf(e.recipe.title) < 0) l.from.push(e.recipe.title);
        });
      });
    });
    return Object.keys(lines).sort().map(function(k){
      var l = lines[k], count = l.units[""];
      var parts = Object.keys(l.units).map(function(u){
        var n = l.units[u];
        if (u === "g" && n >= 1000) return format(n / 1000, "kg") + " kg";
        if (u === "ml" && n >= 1000) return format(n / 1000, "L") + " L";
        return format(n, u) + (u ? " " + u : "");
      });
      if (l.some && parts.length) parts.push("extra");
      var name = count > 1 ? l.many : l.one;
      return { key:k, name:name.charAt(0).toUpperCase() + name.slice(1), amount:parts.join(" + "), from:l.from };
    });
  }

  window.Quantities = { render:render, limits:limits, shopping:shopping };
})();
