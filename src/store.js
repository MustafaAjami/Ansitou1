/* تخزين محلي دائم (IndexedDB): ملفات صوتية مُنزّلة كنقاط Blob ونصوص سور.
   هذا ما يجعل التشغيل يعمل دون اتصال بعد التنزيل. */
(function () {
  "use strict";

  var dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open("quran-player", 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("audio")) db.createObjectStore("audio", { keyPath: "key" });
        if (!db.objectStoreNames.contains("texts")) db.createObjectStore("texts", { keyPath: "key" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    }).catch(function () { dbPromise = null; throw new Error("IndexedDB unavailable"); });
    return dbPromise;
  }

  function tx(storeNames, mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(storeNames, mode);
        var result;
        t.oncomplete = function () { resolve(result); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error || new Error("transaction aborted")); };
        result = fn(t);
      });
    });
  }

  function reqToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  var QStore = {
    // ---- الصوتيات ----
    getAudio: function (key) {
      return tx("audio", "readonly", function (t) {
        return reqToPromise(t.objectStore("audio").get(key));
      }).then(function (row) { return row ? row.blob : null; }).catch(function () { return null; });
    },
    putAudio: function (key, blob) {
      return tx("audio", "readwrite", function (t) {
        return t.objectStore("audio").put({ key: key, blob: blob, size: blob.size, ts: Date.now() });
      }).then(function () { return true; }).catch(function () { return false; });
    },
    deleteAudio: function (key) {
      return tx("audio", "readwrite", function (t) {
        t.objectStore("audio").delete(key);
      }).then(function () { return true; }).catch(function () { return false; });
    },
    // كل المفاتيح (لرسم شارات "مُنزّلة" عند بدء التشغيل)
    allAudioKeys: function () {
      return tx("audio", "readonly", function (t) {
        return reqToPromise(t.objectStore("audio").getAllKeys());
      }).catch(function () { return []; });
    },
    audioStats: function () {
      return tx("audio", "readonly", function (t) {
        return reqToPromise(t.objectStore("audio").getAll());
      }).then(function (rows) {
        var bytes = 0;
        (rows || []).forEach(function (r) { bytes += (r && r.size) || 0; });
        return { count: (rows || []).length, bytes: bytes };
      }).catch(function () { return { count: 0, bytes: 0 }; });
    },
    // كل المفاتيح مع أحجامها (لعرض حصيلة كل قارئ وحذفها بدقة)
    allAudioMeta: function () {
      return tx("audio", "readonly", function (t) {
        return reqToPromise(t.objectStore("audio").getAll());
      }).then(function (rows) {
        return (rows || []).map(function (r) { return { key: r.key, size: r.size || 0 }; });
      }).catch(function () { return []; });
    },
    // ---- نصوص السور ----
    getText: function (surah) {
      return tx("texts", "readonly", function (t) {
        return reqToPromise(t.objectStore("texts").get("surah:" + surah));
      }).then(function (row) { return row ? row.ayahs : null; }).catch(function () { return null; });
    },
    putText: function (surah, ayahs) {
      return tx("texts", "readwrite", function (t) {
        t.objectStore("texts").put({ key: "surah:" + surah, ayahs: ayahs, ts: Date.now() });
      }).then(function () { return true; }).catch(function () { return false; });
    }
  };

  window.QStore = QStore;
})();
