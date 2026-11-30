(function(){
  "use strict";
  var DIETS = [["all","All"],["vegetarian","Vegetarian"],["chicken","Chicken"],["beef","Beef"],["seafood","Seafood"]];
  var data = null, filter = "all", listScroll = 0, cameFromList = false;
  var current = null;      // hooks for the view on screen, called when notes/photos change
  var lastStyle = "";
  var $ = function(id){ return document.getElementById(id); };
  var Q = window.Quantities, Mine = window.Mine;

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
  function button(attrs, onClick){
    var b = el("button", Object.assign({type:"button"}, attrs));
    b.addEventListener("click", onClick);
    return b;
  }
  function label(diet){ var d = DIETS.filter(function(x){ return x[0] === diet; })[0]; return d ? d[1] : diet; }
  function byId(id){ return data.recipes.filter(function(r){ return r.id === id; })[0]; }
  function styleOf(id){ return data.styles.filter(function(s){ return s.id === id; })[0]; }

  // Per-browser state; the memory copy keeps things working if storage is blocked.
  var mem = {};
  function read(key, fallback){
    var v;
    if (key in mem) v = mem[key];
    else { try { v = JSON.parse(localStorage.getItem("recipes:" + key)); } catch(e){ v = null; } }
    return v === null || v === undefined ? fallback : v;
  }
  function write(key, value){
    mem[key] = value;
    try {
      if (value === null || (Array.isArray(value) && !value.length)) localStorage.removeItem("recipes:" + key);
      else localStorage.setItem("recipes:" + key, JSON.stringify(value));
    } catch(e){}
  }
  function servingsFor(r){ var n = read("serves:" + r.id, r.servings); return n >= 1 && n <= 24 ? n : r.servings; }
  function shopList(){ return read("list", []).filter(byId); }

  function listLink(){
    var n = shopList().length;
    return el("a", {class:"pill", href:"#/shopping", text:"Shopping list" + (n ? " (" + n + ")" : "")});
  }

  /* ---------- keep the screen awake while a recipe is open ---------- */
  var wake = (function(){
    var lock = null, wanted = false, busy = false, paint = function(){};
    var supported = "wakeLock" in navigator;
    function enabled(){ return read("wake", true) !== false; }
    function acquire(){
      if (!supported || !wanted || !enabled() || lock || busy || document.visibilityState !== "visible") return paint();
      busy = true;
      navigator.wakeLock.request("screen").then(function(l){
        busy = false; lock = l;
        l.addEventListener("release", function(){ if (lock === l) lock = null; paint(); });
        if (!wanted || !enabled()) release(); else paint();
      }).catch(function(){ busy = false; paint(); });
    }
    function release(){ var l = lock; lock = null; if (l) l.release().catch(function(){}); paint(); }
    document.addEventListener("visibilitychange", acquire);
    return {
      stop: function(){ wanted = false; paint = function(){}; release(); },
      control: function(){
        if (!supported) return null;
        var b = button({class:"pill"}, function(){
          // A tap retries if the browser refused the automatic request.
          if (enabled() && !lock){ acquire(); return; }
          write("wake", !enabled());
          if (enabled()) acquire(); else release();
        });
        paint = function(){
          b.setAttribute("aria-pressed", String(!!lock));
          b.textContent = lock ? "Screen stays on ✓" : "Keep screen on";
        };
        wanted = true; acquire();
        return b;
      }
    };
  })();

  /* ---------- list ---------- */
  function renderList(style){
    lastStyle = style.id;
    $("list-link").replaceChildren(listLink());
    var tabs = $("tabs"); tabs.replaceChildren();
    data.styles.forEach(function(s){
      tabs.append(button({role:"tab", class:"tab", "aria-selected": String(s.id === style.id), text:s.name}, function(){
        filter = "all"; listScroll = 0; location.hash = "#/" + s.id;
      }));
    });
    $("style-note").textContent = style.note || "";

    var inStyle = data.recipes.filter(function(r){ return r.style === style.id; });
    $("empty").hidden = !!inStyle.length;
    var chips = $("chips"); chips.replaceChildren();
    if (inStyle.length) DIETS.forEach(function(d){
      var n = d[0] === "all" ? inStyle.length : inStyle.filter(function(r){ return r.diet === d[0]; }).length;
      if (!n) return;
      chips.append(button({class:"chip", "aria-pressed": String(filter === d[0]), text: d[1] + " " + n}, function(){
        filter = d[0]; renderList(style);
      }));
    });

    var grid = $("grid"); grid.replaceChildren();
    inStyle.filter(function(r){ return filter === "all" || r.diet === filter; }).forEach(function(r){
      var mine = Mine.photoUrl(r.id), thumb;
      if (mine || r.image){
        thumb = el("img", {class:"thumb", alt:"", loading:"lazy"});
        if (mine) Mine.showPhoto(thumb, mine); else thumb.src = r.image;
      } else thumb = el("span", {class:"thumb"});
      var a = el("a", {class:"card", href:"#/" + style.id + "/" + r.id}, thumb,
        el("span", {class:"card-body"},
          el("span", {class:"card-title", text:r.title}),
          el("span", {class:"card-meta"},
            el("span", {class:"diet " + r.diet, text:label(r.diet)}),
            " · " + r.total)));
      a.addEventListener("click", function(){ listScroll = window.scrollY; cameFromList = true; });
      grid.append(el("li", {}, a));
    });
    current = { refresh: function(){ renderList(style); } };
  }

  /* ---------- recipe ---------- */
  function renderRecipe(r){
    var view = $("recipe-view"); view.replaceChildren();
    var style = styleOf(r.style);

    var back = button({class:"back", text:"← All recipes"}, function(){
      if (cameFromList) history.back(); else location.hash = "#/" + r.style;
    });
    var shopLink = listLink();
    view.append(el("div", {class:"bar"}, back, el("span", {class:"bar-actions"}, wake.control(), shopLink)));

    var hero = el("figure", {class:"hero"});
    view.append(hero, el("h1", {text:r.title}), el("p", {class:"blurb", text:r.blurb}));
    var facts = el("dl", {class:"facts"});
    [["Type", label(r.diet) + " · " + r.cuisine], ["Prep", r.prep], ["Pressure", r.pressure],
     ["Release", r.release], ["Cook", r.cook], ["Total", r.total]].forEach(function(f){
      if (f[1]) facts.append(el("div", {}, el("dt", {text:f[0]}), el("dd", {text:f[1]})));
    });
    view.append(facts);
    if (r.note) view.append(el("p", {class:"note", text:r.note}));

    /* servings */
    var servings = servingsFor(r);
    var amount = el("output", {class:"serves", "aria-live":"polite"});
    var less = button({class:"round", "aria-label":"Fewer serves", text:"−"}, function(){ setServings(servings - 1); });
    var more = button({class:"round", "aria-label":"More serves", text:"+"}, function(){ setServings(servings + 1); });
    var reset = button({class:"link", text:"Reset"}, function(){ setServings(r.servings); });
    var warnings = el("div", {class:"warnings", role:"status"});
    function setServings(n){
      servings = Math.min(24, Math.max(1, n));
      write("serves:" + r.id, servings === r.servings ? null : servings);
      paint();
    }

    /* ingredients */
    var count = el("span", {class:"count", "aria-live":"polite"});
    var clear = button({class:"link", text:"Clear ticks"}, function(){ write("ticks:" + r.id, []); paint(); });
    var groups = el("div", {});
    var add = button({class:"wide"}, function(){
      var list = shopList(), i = list.indexOf(r.id);
      if (i > -1) list.splice(i, 1); else list.push(r.id);
      write("list", list);
      var fresh = listLink(); shopLink.replaceWith(fresh); shopLink = fresh;
      paint();
    });
    var ing = el("section", {},
      el("div", {class:"section-head"}, el("h2", {text:"Ingredients"}), el("span", {}, count, clear)),
      el("div", {class:"scaler"}, less, amount, more, reset),
      warnings, groups, add,
      el("p", {class:"hint", text:"Ticked ingredients are left off the shopping list."}));

    /* directions */
    var restart = button({class:"link", text:"Start again"}, function(){ write("steps:" + r.id, []); paint(); });
    var ol = el("ol", {class:"steps"});
    var dir = el("section", {},
      el("div", {class:"section-head"}, el("h2", {text:"Directions"}), restart),
      el("p", {class:"hint", text:"Tap a step to mark it done."}), ol);

    function paint(){
      var factor = servings / r.servings;
      amount.textContent = "Serves " + servings;
      less.disabled = servings <= 1; more.disabled = servings >= 24;
      reset.hidden = factor === 1;
      warnings.replaceChildren();
      Q.limits(r, style, servings).forEach(function(w){ warnings.append(el("p", {class:"warn", text:w})); });
      if (factor !== 1 && r.pressure) warnings.append(el("p", {class:"hint",
        text:"Pressure time stays the same. Keep pieces the same size."}));

      var ticks = read("ticks:" + r.id, []), total = 0, on = 0;
      var focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
      groups.replaceChildren();
      r.ingredients.forEach(function(g, gi){
        var ul = el("ul", {});
        g.items.forEach(function(item){
          var key = gi + "|" + item;
          var box = el("input", {type:"checkbox"});
          box.checked = ticks.indexOf(key) > -1;
          box.dataset.key = key;
          total++; if (box.checked) on++;
          box.addEventListener("change", function(){
            var now = read("ticks:" + r.id, []).filter(function(k){ return k !== key; });
            if (box.checked) now.push(key);
            write("ticks:" + r.id, now); paint();
          });
          ul.append(el("li", {}, el("label", {}, box, el("span", {text:Q.render(item, factor)}))));
        });
        groups.append(el("div", {class:"group"}, el("h3", {text:g.group}), ul));
      });
      if (focused) Array.prototype.forEach.call(groups.querySelectorAll("input"), function(b){
        if (b.dataset.key === focused) b.focus({preventScroll:true});
      });
      count.textContent = on + " of " + total;
      clear.hidden = !on;
      var listed = shopList().indexOf(r.id) > -1;
      add.textContent = listed ? "✓ On shopping list (tap to remove)" : "Add to shopping list";
      add.setAttribute("aria-pressed", String(listed));

      var done = read("steps:" + r.id, []), next = true;
      restart.hidden = !done.length;
      var focusStep = Array.prototype.indexOf.call(ol.querySelectorAll("button"), document.activeElement);
      ol.replaceChildren();
      r.steps.forEach(function(s){
        var isDone = done.indexOf(s) > -1;
        var b = button({class:"step", "aria-pressed":String(isDone)}, function(){
          var now = read("steps:" + r.id, []).filter(function(k){ return k !== s; });
          if (!isDone) now.push(s);
          write("steps:" + r.id, now); paint();
        });
        b.append(el("span", {text:Q.render(s, factor)}));
        var li = el("li", {}, b);
        if (isDone) li.className = "done";
        else if (next && done.length){ li.className = "next"; next = false; }
        ol.append(li);
      });
      if (focusStep > -1) ol.querySelectorAll("button")[focusStep].focus({preventScroll:true});
    }
    paint();
    view.append(el("div", {class:"columns"}, ing, dir));

    /* my notes and photo */
    var area = el("textarea", {id:"my-note", rows:"4", maxlength:"4000", placeholder:"What worked, what to change next time…"});
    var draft = read("draft:" + r.id, null);
    area.value = draft !== null ? draft : (Mine.get(r.id).note || "");
    var saveNote = button({class:"wide primary", text:"Save note"}, function(){
      var kept = Mine.save(r.id, {note:area.value.trim()});
      if (kept){ write("draft:" + r.id, null); area.value = Mine.get(r.id).note || ""; }
      refresh();
      if (!kept) info.textContent = "This browser couldn't store the note. Keep a copy.";
    });
    area.addEventListener("input", function(){
      write("draft:" + r.id, area.value === (Mine.get(r.id).note || "") ? null : area.value);
      refresh();
    });
    var file = el("input", {type:"file", accept:"image/*", id:"my-photo", class:"sr-only"});
    var pick = el("label", {for:"my-photo", class:"wide"});
    var removePhoto = button({class:"link", text:"Remove my photo"}, function(){
      if (window.confirm("Remove your photo from this recipe?")) Mine.save(r.id, {photo:""});
    });
    var info = el("p", {class:"hint", role:"status"});
    file.addEventListener("change", function(){
      if (!file.files[0]) return;
      info.textContent = "Preparing photo…";
      Mine.shrink(file.files[0]).then(function(url){
        if (!Mine.save(r.id, {photo:url})) info.textContent = "Not enough browser storage to keep this photo.";
      }).catch(function(){ info.textContent = "Couldn't read that image. Try a JPEG or PNG."; });
      file.value = "";
    });
    view.append(el("section", {class:"mine"},
      el("div", {class:"section-head"}, el("h2", {text:"My notes and photo"})),
      el("label", {for:"my-note", class:"sr-only", text:"My note"}), area, saveNote,
      file, pick, removePhoto, info));

    var shown = null;
    function paintHero(){
      var mine = Mine.photoUrl(r.id), key = mine || r.image || "";
      if (key === shown) return;
      shown = key; hero.replaceChildren(); hero.hidden = !key;
      if (!key) return;
      var img = el("img", {alt:r.title});
      if (mine) Mine.showPhoto(img, mine); else img.src = r.image;
      hero.append(img);
      var c = r.credit;
      if (mine) hero.append(el("figcaption", {text:"My photo"}));
      else if (c) hero.append(el("figcaption", {},
        "Photo of the dish (not this exact recipe): ",
        el("a", {href:c.source, target:"_blank", rel:"noopener", text:c.author + " via Wikimedia Commons"}),
        ", ",
        c.licenceUrl ? el("a", {href:c.licenceUrl, target:"_blank", rel:"noopener", text:c.licence}) : c.licence,
        ", resized"));
    }
    function refresh(){
      paintHero();
      var saved = Mine.get(r.id).note || "";
      var unsaved = read("draft:" + r.id, null) !== null;
      // Pick up a synced note, but never overwrite something being typed.
      if (!unsaved && document.activeElement !== area) area.value = saved;
      saveNote.disabled = !unsaved;
      saveNote.textContent = !unsaved && saved ? "Note saved" : "Save note";
      pick.textContent = Mine.photoUrl(r.id) ? "Replace my photo" : "Add my photo";
      removePhoto.hidden = !Mine.photoUrl(r.id);
      info.textContent = Mine.status(r.id);
    }
    refresh();
    current = { refresh:refresh };
  }

  /* ---------- shopping list ---------- */
  function renderShopping(){
    var view = $("shop-view"); view.replaceChildren();
    view.append(el("a", {class:"back", href:"#/" + (lastStyle || data.styles[0].id), text:"← All recipes"}),
      el("h1", {text:"Shopping list"}));
    var ids = shopList();
    if (!ids.length){
      view.append(el("p", {class:"blurb", text:"Nothing here yet. Open a recipe and tap “Add to shopping list”."}));
      return;
    }
    var chosen = el("ul", {class:"chosen"});
    ids.forEach(function(id){
      var r = byId(id);
      chosen.append(el("li", {},
        el("a", {href:"#/" + r.style + "/" + r.id, text:r.title}),
        el("span", {class:"count", text:"serves " + servingsFor(r)}),
        button({class:"link", "aria-label":"Remove " + r.title, text:"Remove"}, function(){
          write("list", shopList().filter(function(x){ return x !== id; }));
          if (!shopList().length) write("bought", null);
          renderShopping();
        })));
    });
    var lines = Q.shopping(ids.map(function(id){
      var r = byId(id);
      return { recipe:r, factor:servingsFor(r) / r.servings, ticked:read("ticks:" + id, []) };
    }));
    // A line stays ticked only while the amount needed is unchanged.
    var bought = read("bought", {});
    var ul = el("ul", {});
    lines.forEach(function(l){
      var box = el("input", {type:"checkbox"});
      box.checked = bought[l.key] === l.amount;
      box.addEventListener("change", function(){
        var b = read("bought", {});
        if (box.checked) b[l.key] = l.amount; else delete b[l.key];
        write("bought", b);
      });
      ul.append(el("li", {}, el("label", {}, box, el("span", {},
        el("span", {class:"line", text:l.name + (l.amount ? " — " + l.amount : "")}),
        el("small", {text:l.from.join(", ")})))));
    });
    var copy = button({class:"wide primary", text:"Copy list"}, function(){
      var b = read("bought", {});
      var text = lines.filter(function(l){ return b[l.key] !== l.amount; })
        .map(function(l){ return l.name + (l.amount ? " - " + l.amount : ""); }).join("\n");
      var fail = function(){ copy.textContent = "Couldn't copy"; };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function(){ copy.textContent = "Copied"; }, fail);
      else fail();
    });
    var empty = button({class:"link", text:"Clear whole list"}, function(){
      if (!window.confirm("Clear the whole shopping list?")) return;
      write("list", []); write("bought", null); renderShopping();
    });
    view.append(chosen,
      lines.length ? el("div", {class:"group"}, ul) : el("p", {class:"blurb", text:"Everything is ticked off in your recipes."}));
    if (lines.length) view.append(copy);
    view.append(empty,
      el("p", {class:"hint", text:"Water and anything ticked on a recipe are left off."}));
  }

  /* ---------- routing ---------- */
  function route(){
    var parts = location.hash.replace(/^#\/?/, "").split("/");
    var shopping = parts[0] === "shopping";
    var style = styleOf(parts[0]) || data.styles[0];
    var recipe = !shopping && byId(parts[1]);
    $("list-view").hidden = shopping || !!recipe;
    $("recipe-view").hidden = !recipe;
    $("shop-view").hidden = !shopping;
    current = null;
    wake.stop();
    if (recipe){
      lastStyle = recipe.style;
      renderRecipe(recipe);
      document.title = recipe.title + " · Recipes";
      window.scrollTo(0, 0);
    } else if (shopping){
      renderShopping();
      document.title = "Shopping list · Recipes";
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
    .then(function(json){
      data = json;
      window.addEventListener("hashchange", route);
      Mine.onChange(function(){ if (current) current.refresh(); });
      route();
      Mine.load();
      window.addEventListener("online", Mine.sync);
    })
    .catch(function(err){ console.error(err); $("list-view").hidden = true; $("error").hidden = false; });
})();
