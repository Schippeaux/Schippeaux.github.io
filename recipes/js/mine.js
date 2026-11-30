// My notes and photos. Kept in this browser, and synced to the repo
// (user/notes.json + user/photos/) when the site-wide GitHub token is set.
(function(){
  "use strict";
  var REPO = "Schippeaux/Schippeaux.github.io";
  var API = "https://api.github.com/repos/" + REPO + "/contents/recipes/";
  var RAW = "https://raw.githubusercontent.com/" + REPO + "/main/recipes/";
  var KEY = "recipes:mine";
  var PHOTO = /^user\/photos\/[a-z0-9-]+\.jpg$/;
  var remote = {}, memory = null, state = "idle", message = "", queue = Promise.resolve(), listeners = [];

  function token(){ try { return (localStorage.getItem("github-token") || "").trim(); } catch(e){ return ""; } }
  function local(){
    if (memory) return memory;
    try { memory = JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ memory = {}; }
    return memory;
  }
  // Returns false if the browser refused to store it (full or blocked).
  function persist(){ try { localStorage.setItem(KEY, JSON.stringify(memory)); return true; } catch(e){ return false; } }
  function emit(){ listeners.forEach(function(f){ f(); }); }

  function get(id){
    var a = local()[id], b = remote[id];
    if (a && (!b || a.pending || a.updated >= b.updated)) return a;
    return b || {};
  }
  function photoUrl(id){
    var p = get(id).photo || "";
    return PHOTO.test(p) || p.indexOf("data:image/jpeg;") === 0 ? p : "";
  }
  // A freshly uploaded photo isn't on the website until it redeploys; fall back to GitHub.
  function showPhoto(img, path){
    img.onerror = function(){ img.onerror = null; if (PHOTO.test(path)) img.src = RAW + path; };
    img.src = path;
  }

  function api(path, options){
    options = options || {};
    return fetch(API + path + (options.method ? "" : "?ref=main"), {
      method: options.method || "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + token(), Accept: "application/vnd.github+json" },
      body: options.body ? JSON.stringify(options.body) : undefined
    }).then(function(res){
      if (res.ok) return res.json();
      var err = new Error("GitHub " + res.status); err.status = res.status; throw err;
    });
  }
  function toBase64(text){
    var bytes = new TextEncoder().encode(text), s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function fromBase64(b64){
    var s = atob(b64.replace(/\s/g, ""));
    return new TextDecoder().decode(Uint8Array.from(s, function(c){ return c.charCodeAt(0); }));
  }
  function readNotes(){
    return api("user/notes.json").then(function(f){ return { data: JSON.parse(fromBase64(f.content) || "{}"), sha: f.sha }; })
      .catch(function(e){ if (e.status === 404) return { data: {}, sha: undefined }; throw e; });
  }
  function deletePhoto(path){
    return api(path).then(function(f){
      return api(path, { method:"DELETE", body:{ message:"recipes: remove my photo", sha:f.sha, branch:"main" } });
    }).catch(function(){ /* an orphaned file is harmless */ });
  }

  function writeEntry(id, entry, attempt){
    return readNotes().then(function(file){
      var there = file.data[id];
      if (there && there.updated > entry.updated){ remote = file.data; return null; } // newer edit from another device
      var old = there && there.photo;
      file.data[id] = { note: entry.note || "", photo: entry.photo || "", updated: entry.updated };
      return api("user/notes.json", { method:"PUT", body:{
        message: "recipes: update my notes (" + id + ")", branch: "main", sha: file.sha,
        content: toBase64(JSON.stringify(file.data, null, 1) + "\n")
      }}).then(function(){
        remote = file.data;
        if (old && old !== entry.photo && PHOTO.test(old)) return deletePhoto(old);
      });
    }).catch(function(e){
      if ((e.status === 409 || e.status === 422) && attempt < 3) return writeEntry(id, entry, attempt + 1);
      throw e;
    });
  }

  function pushOne(id){
    var entry = local()[id];
    if (!entry || !entry.pending) return Promise.resolve();
    var stamp = entry.updated, upload = Promise.resolve();
    if ((entry.photo || "").indexOf("data:") === 0){
      var path = "user/photos/" + id.replace(/[^a-z0-9-]/g, "") + "-" + Date.now() + ".jpg";
      upload = api(path, { method:"PUT", body:{ message:"recipes: add my photo (" + id + ")", branch:"main", content: entry.photo.split(",")[1] } })
        .then(function(){ entry.photo = path; persist(); });
    }
    return upload.then(function(){ return writeEntry(id, entry, 1); }).then(function(){
      if (local()[id] && local()[id].updated === stamp){ local()[id].pending = false; persist(); }
    });
  }

  function sync(){
    if (!token()) return Promise.resolve();
    queue = queue.then(function(){
      var ids = Object.keys(local()).filter(function(id){ return local()[id].pending; });
      if (!ids.length) return;
      state = "saving"; emit();
      return ids.reduce(function(p, id){ return p.then(function(){ return pushOne(id); }); }, Promise.resolve())
        .then(function(){ state = "saved"; message = ""; emit(); });
    }).catch(function(e){
      state = "error";
      message = [401,403,404].indexOf(e.status) > -1
        ? "GitHub refused the token. It needs Contents read and write on " + REPO + "."
        : "Couldn't reach GitHub. Saved on this device; it will retry next time.";
      emit();
    });
    return queue;
  }

  function save(id, patch){
    var cur = get(id);
    local()[id] = { note: cur.note || "", photo: cur.photo || "", updated: new Date().toISOString(), pending: true };
    Object.assign(local()[id], patch);
    var kept = persist();
    emit();
    sync();
    return kept;
  }

  function status(id){
    var pending = local()[id] && local()[id].pending;
    if (!token()) return "Saved on this device only. Add your GitHub token on the home page to sync.";
    if (state === "error") return message;
    if (pending) return "Saving to GitHub…";
    return "Syncs to your public GitHub repo, so anyone can see notes and photos.";
  }

  // Shrinks a picked photo; re-encoding also strips location and camera metadata.
  function shrink(file){
    return new Promise(function(resolve, reject){
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function(){
        var k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error("unreadable")); };
      img.src = url;
    });
  }

  function load(){
    function published(){
      return fetch("user/notes.json", {cache:"no-cache"}).then(function(r){ return r.ok ? r.json() : {}; });
    }
    var source = token()
      ? readNotes().then(function(f){ return f.data; }).catch(published)
      : published();
    return source.then(function(data){ remote = data || {}; emit(); }).catch(function(e){ console.warn("notes", e.message); })
      .then(sync);
  }

  window.Mine = { load:load, get:get, save:save, sync:sync, status:status, shrink:shrink, photoUrl:photoUrl,
    showPhoto:showPhoto, onChange:function(f){ listeners.push(f); } };
})();
