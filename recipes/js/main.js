(function(){
  "use strict";
  var DIETS = [["all","All"],["vegetarian","Vegetarian"],["chicken","Chicken"],["beef","Beef"],["fish","Fish"]];
  var data = null, filter = "all", listScroll = 0, cameFromList = false;
  var $ = function(id){ return document.getElementById(id); };

  // Small DOM builder: text is always inserted as text, never as HTML.
  function el(tag, attrs){
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function(k){
      if (k === "text") node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) node.append(arguments[i]);
    return node;
  }
  function label(diet){ return DIETS.filter(function(d){ return d[0] === diet; })[0][1]; }

  // Ticked ingredients are remembered in this browser, keyed by ingredient text.
  function loadTicks(id){
    try { return JSON.parse(localStorage.getItem("recipes:ticks:" + id)) || []; } catch(e){ return []; }
  }
  function saveTicks(id, ticks){
    try {
      if (ticks.length) localStorage.setItem("recipes:ticks:" + id, JSON.stringify(ticks));
      else localStorage.removeItem("recipes:ticks:" + id);
    } catch(e){}
  }

  function renderList(style){
    var tabs = $("tabs"); tabs.replaceChildren();
    data.styles.forEach(function(s){
      var b = el("button", {type:"button", role:"tab", class:"tab", "aria-selected": String(s.id === style.id), text:s.name});
      b.addEventListener("click", function(){ filter = "all"; location.hash = "#/" + s.id; });
      tabs.append(b);
    });
    $("style-note").textContent = style.note || "";

    var inStyle = data.recipes.filter(function(r){ return r.style === style.id; });
    var chips = $("chips"); chips.replaceChildren();
    DIETS.forEach(function(d){
      var n = d[0] === "all" ? inStyle.length : inStyle.filter(function(r){ return r.diet === d[0]; }).length;
      if (!n) return;
      var b = el("button", {type:"button", class:"chip", "aria-pressed": String(filter === d[0]), text: d[1] + " " + n});
      b.addEventListener("click", function(){ filter = d[0]; renderList(style); });
      chips.append(b);
    });

    var grid = $("grid"); grid.replaceChildren();
    inStyle.filter(function(r){ return filter === "all" || r.diet === filter; }).forEach(function(r){
      var a = el("a", {class:"card", href:"#/" + style.id + "/" + r.id},
        r.image ? el("img", {class:"thumb", src:r.image, alt:"", loading:"lazy"}) : el("span", {class:"thumb"}),
        el("span", {class:"card-body"},
          el("span", {class:"card-title", text:r.title}),
          el("span", {class:"card-meta"},
            el("span", {class:"diet " + r.diet, text:label(r.diet)}),
            " · " + r.total)));
      a.addEventListener("click", function(){ listScroll = window.scrollY; cameFromList = true; });
      grid.append(el("li", {}, a));
    });
  }

  function renderRecipe(r){
    var view = $("recipe-view"); view.replaceChildren();

    var back = el("button", {type:"button", class:"back", text:"← All recipes"});
    back.addEventListener("click", function(){
      if (cameFromList) history.back(); else location.hash = "#/" + r.style;
    });
    view.append(back);

    if (r.image){
      var fig = el("figure", {class:"hero"}, el("img", {src:r.image, alt:r.title}));
      if (r.credit){
        var c = r.credit;
        fig.append(el("figcaption", {},
          "Photo of the dish (not this exact recipe): ",
          el("a", {href:c.source, target:"_blank", rel:"noopener", text:c.author + " via Wikimedia Commons"}),
          ", ",
          c.licenceUrl ? el("a", {href:c.licenceUrl, target:"_blank", rel:"noopener", text:c.licence}) : c.licence,
          ", resized"));
      }
      view.append(fig);
    }

    view.append(el("h1", {text:r.title}), el("p", {class:"blurb", text:r.blurb}));
    var facts = el("dl", {class:"facts"});
    [["Type", label(r.diet) + " · " + r.cuisine], ["Serves", r.serves], ["Prep", r.prep],
     ["Pressure", r.pressure], ["Release", r.release], ["Total", r.total]].forEach(function(f){
      facts.append(el("div", {}, el("dt", {text:f[0]}), el("dd", {text:f[1]})));
    });
    view.append(facts);
    if (r.note) view.append(el("p", {class:"note", text:r.note}));

    var ticks = loadTicks(r.id), boxes = [];
    var count = el("span", {class:"count", "aria-live":"polite"});
    var clear = el("button", {type:"button", class:"clear", text:"Clear ticks"});
    function update(){
      var on = boxes.filter(function(b){ return b.checked; }).length;
      count.textContent = on + " of " + boxes.length;
      clear.hidden = !on;
    }
    var ing = el("section", {}, el("div", {class:"section-head"}, el("h2", {text:"Ingredients"}), el("span", {}, count, clear)));
    r.ingredients.forEach(function(g, gi){
      var ul = el("ul", {});
      g.items.forEach(function(item){
        var key = gi + "|" + item;
        var box = el("input", {type:"checkbox"});
        box.checked = ticks.indexOf(key) > -1;
        box.dataset.key = key;
        box.addEventListener("change", function(){
          saveTicks(r.id, boxes.filter(function(b){ return b.checked; }).map(function(b){ return b.dataset.key; }));
          update();
        });
        boxes.push(box);
        ul.append(el("li", {}, el("label", {}, box, el("span", {text:item}))));
      });
      ing.append(el("div", {class:"group"}, el("h3", {text:g.group}), ul));
    });
    clear.addEventListener("click", function(){
      boxes.forEach(function(b){ b.checked = false; });
      saveTicks(r.id, []); update();
    });
    update();

    var ol = el("ol", {class:"steps"});
    r.steps.forEach(function(s){ ol.append(el("li", {}, el("span", {text:s}))); });
    var dir = el("section", {}, el("div", {class:"section-head"}, el("h2", {text:"Directions"})), ol);

    view.append(el("div", {class:"columns"}, ing, dir));
  }

  function route(){
    var parts = location.hash.replace(/^#\/?/, "").split("/");
    var style = data.styles.filter(function(s){ return s.id === parts[0]; })[0] || data.styles[0];
    var recipe = data.recipes.filter(function(r){ return r.id === parts[1]; })[0];
    $("list-view").hidden = !!recipe;
    $("recipe-view").hidden = !recipe;
    if (recipe){
      renderRecipe(recipe);
      document.title = recipe.title + " · Recipes";
      window.scrollTo(0, 0);
    } else {
      renderList(style);
      document.title = "Recipes";
      window.scrollTo(0, listScroll);
      cameFromList = false;
    }
  }

  fetch("recipes.json", {cache:"no-cache"})
    .then(function(res){ if (!res.ok) throw new Error(res.status); return res.json(); })
    .then(function(json){ data = json; window.addEventListener("hashchange", route); route(); })
    .catch(function(err){ console.error(err); $("list-view").hidden = true; $("error").hidden = false; });
})();
