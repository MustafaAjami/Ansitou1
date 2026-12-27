/* مشغّل القرآن الكريم — تلاوة متواصلة حلقية، تنزيل للعمل دون اتصال،
   تحكم عبر MediaSession (سماعة الرأس وشاشة القفل)، وتشغيل في الخلفية. */
(function () {
  "use strict";

  var D = window.QDATA;
  var Store = window.QStore;
  function $(id) { return document.getElementById(id); }
  function pad3(n) { return D.pad3(n); }
  function ar(n) { return D.toArDigits(n); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function normalizeAr(s) {
    return String(s || "")
      .replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .trim();
  }
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function fmtMB(bytes) {
    if (!bytes) return "0 MB";
    var mb = bytes / 1048576;
    return (mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : mb.toFixed(1) + " MB");
  }

  var RECITER_COLORS = [
    ["#e8c15a", "#b07d2b"], ["#7ee2a8", "#1db954"], ["#8fd0ff", "#3b82c4"],
    ["#ffb3c8", "#c44569"], ["#c3a6ff", "#7c5cbf"], ["#ffd29d", "#d98a3d"],
    ["#9be8d8", "#2a9d8f"], ["#f5e6a3", "#c9a227"]
  ];

  // ---------- عناصر الواجهة ----------
  var els = {};
  ["audioEl","reciterSel","surahSel","modeSurahBtn","modeAyahBtn","repeatSel","headsetSel","shuffleChk","autoDownloadChk","downloadAllBtn","deleteReciterSel","deleteDownloadsBtn","deleteHint","npSurahEl","npReciterEl","npAyahEl","ayahTextEl","downloadSurahBtn","deleteSurahBtn","dlBar","dlLabel","dlFill","dlPct","dlCancelBtn","netStatusEl","storageEl","shareAppBtn","pTitleEl","pSubEl","playBtn","prevSurahBtn","nextSurahBtn","prevNavLabel","nextNavLabel","seekEl","curTimeEl","durTimeEl","muteBtn","volEl","toastsEl"].forEach(function (id) { els[id] = $(id); });
  var audio = els.audioEl;
  var ARTWORK_ABS = (window.__ARTWORK_DATA__ || new URL("src/images/artwork.jpg", window.location.href).href);

  // ---------- التفضيلات المحفوظة ----------
  var PREF_KEY = "quranPlayerPrefsV1";
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(PREF_KEY) || "{}") || {}; } catch (e) { prefs = {}; }
  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  var state = {
    reciterId: D.RECITERS.some(function (r) { return r.id === prefs.reciterId; }) ? prefs.reciterId : "alafasy",
    mode: prefs.mode === "ayah" ? "ayah" : "surah",
    surah: (prefs.surah >= 1 && prefs.surah <= 114) ? prefs.surah : 1,
    ayah: 1,
    repeat: ["all", "one", "off"].indexOf(prefs.repeat) >= 0 ? prefs.repeat : "all",
    headset: ["auto", "ayah", "surah"].indexOf(prefs.headset) >= 0 ? prefs.headset : "auto",
    shuffle: !!prefs.shuffle,
    autoDownload: !!prefs.autoDownload,
    volume: (typeof prefs.volume === "number") ? prefs.volume : 1,
    speed: 1,
    downloaded: new Map(),      // key -> size|null
    textCache: new Map(),       // surah -> ayahs[]
    objectUrl: null,
    srcIsLocal: false,
    errChain: 0,
    seeking: false,
    dlCancelled: false,
    dlActive: false,
    loadToken: 0,
    destroyed: false
  };
  if (prefs.ayah >= 1) state.ayah = prefs.ayah;
  state.resumePending = !!(prefs.pos && prefs.pos.k);

  function reciter() {
    return D.RECITERS.find(function (r) { return r.id === state.reciterId; }) || D.RECITERS[0];
  }
  function syncAndroidPlaybackService(playing) {
    var plugin = window.Capacitor && window.Capacitor.isNativePlatform &&
      window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.Playback;
    if (!plugin) return;
    var details = { title: state.mode === "ayah"
      ? "سورة " + D.SURAH_NAMES[state.surah - 1] + " — الآية " + state.ayah
      : "سورة " + D.SURAH_NAMES[state.surah - 1], artist: reciter().name, playing: !!playing };
    if (state.nativePlaybackStarted) plugin.update(details).catch(function () {});
    else if (playing) { state.nativePlaybackStarted = true; plugin.start(details).catch(function () {}); }
  }
  function trackKey(rId, mode, surah, ayah) {
    return rId + "|" + mode + "|" + surah + "|" + (mode === "ayah" ? ayah : 0);
  }
  function currentKey() { return trackKey(state.reciterId, state.mode, state.surah, state.ayah); }
  function currentRemoteUrl() {
    var r = reciter();
    return state.mode === "ayah" ? D.ayahUrl(r, state.surah, state.ayah) : D.surahUrl(r, state.surah);
  }
  function persistPos() {
    prefs.reciterId = state.reciterId; prefs.mode = state.mode;
    prefs.surah = state.surah; prefs.ayah = state.ayah;
    prefs.repeat = state.repeat; prefs.headset = state.headset;
    prefs.shuffle = state.shuffle; prefs.autoDownload = state.autoDownload;
    prefs.volume = state.volume; prefs.speed = state.speed;
    savePrefs();
  }
  // حفظ موضع الاستماع بالثواني داخل المقطع الحالي لاستئنافه بعد الإغلاق
  function savePos() {
    if (!audio.src || !isFinite(audio.currentTime) || audio.currentTime <= 0) return;
    prefs.pos = { k: currentKey(), s: Math.floor(audio.currentTime) };
    savePrefs();
  }
  function surahDlState(rId, mode, surah) {
    if (mode === "surah") return state.downloaded.has(trackKey(rId, "surah", surah, 0)) ? "full" : "none";
    var total = D.AYAH_COUNTS[surah - 1], got = 0;
    for (var a = 1; a <= total; a++) if (state.downloaded.has(trackKey(rId, "ayah", surah, a))) got++;
    return got === 0 ? "none" : (got === total ? "full" : "partial");
  }
  function headsetTarget() {
    if (state.headset === "ayah" && state.mode === "ayah") return "ayah";
    if (state.headset === "surah") return "surah";
    return state.mode === "ayah" ? "ayah" : "surah";
  }

  // ---------- تنبيهات ----------
  function toast(msg, isErr) {
    var t = document.createElement("div");
    t.className = "toast" + (isErr ? " err" : "");
    t.textContent = msg;
    els.toastsEl.appendChild(t);
    setTimeout(function () { t.remove(); }, 5000);
  }

  // ---------- عرض القرّاء ----------
  function buildReciterOptions() {
    els.reciterSel.innerHTML = D.RECITERS.map(function (r) {
      return '<option value="' + r.id + '">' + esc(r.name) + " \u2014 " + esc(r.style) +
        (r.ayahFolder ? "" : " (تلاوة كاملة فقط)") + "</option>";
    }).join("");
    els.reciterSel.value = state.reciterId;
  }

  function selectReciter(id) {
    if (id === state.reciterId) return;
    var wasPlaying = !audio.paused && audio.src;
    state.reciterId = id;
    if (state.mode === "ayah" && !reciter().ayahFolder) {
      state.mode = "surah";
      toast("هذا القارئ متاح بتلاوة السورة كاملة فقط — تم الرجوع لهذا الوضع.");
    }
    persistPos();
    buildReciterOptions();
    renderSurahOptions();
    syncSettingsUI();
    loadText(state.surah);
    if (wasPlaying) loadTrack(true);
    else { updateNowPlaying(false); }
  }

  // ---------- عرض السور ----------
  function renderSurahOptions() {
    var r = reciter();
    var html = "";
    for (var s2 = 1; s2 <= 114; s2++) {
      var dl = surahDlState(r.id, state.mode, s2);
      var mark = dl === "full" ? " ✓ مُنزّلة" : (dl === "partial" ? " (تنزيل جزئي)" : "");
      html += '<option value="' + s2 + '">' + ar(s2) + " - " + esc(D.SURAH_NAMES[s2 - 1]) +
        " (" + ar(D.AYAH_COUNTS[s2 - 1]) + " آية)" + mark + "</option>";
    }
    els.surahSel.innerHTML = html;
    els.surahSel.value = String(state.surah);
    syncCurrentSurahButtons();
  }

  // ---------- نص السورة ----------
  async function fetchAyahs(surah) {
    if (state.textCache.has(surah)) return state.textCache.get(surah);
    var stored = await Store.getText(surah);
    if (stored && stored.length) { state.textCache.set(surah, stored); return stored; }
    var res;
    // CapacitorHttp is enabled for native Android so WebView requests use
    // Android's HTTP stack (the WebView fetch can fail despite working Wi-Fi).
    res = await fetch(D.textUrl(surah), { cache: "no-store" });
    if (!res.ok) throw new Error("text http " + res.status);
    var json = await res.json();
    var ayahs = (json.data && json.data.ayahs || []).map(function (a) { return String(a.text || "").replace(/^\uFEFF/, ""); });
    if (ayahs.length) {
      state.textCache.set(surah, ayahs);
      Store.putText(surah, ayahs);
    }
    return ayahs;
  }

  async function loadText(surah) {
    var mySurah = surah;
    try {
      var ayahs = await fetchAyahs(surah);
      if (mySurah !== state.surah) return; // تغيّرت السورة أثناء الجلب
      var html = "";
      ayahs.forEach(function (text, i) {
        html += '<span class="ayah" data-ayah="' + (i + 1) + '">' + esc(String(text || "").replace(/^\uFEFF/, "")) +
          ' <span class="ayahNum">' + ar(i + 1) + "</span></span> ";
      });
      els.ayahTextEl.innerHTML = html || '<span class="empty">تعذّر جلب نص هذه السورة.</span>';
      highlightAyah(false);
    } catch (e) {
      if (mySurah !== state.surah) return;
      els.ayahTextEl.innerHTML =
        '<span class="empty">نص السورة غير متاح حاليًا (لا اتصال ولا نسخة محفوظة) — ستواصل التلاوة الصوتية كالمعتاد. ' +
        "عند توفر الاتصال ستظهر الآيات مع إبراز موضعها.</span>";
    }
  }

  function highlightAyah(scroll) {
    var spans = els.ayahTextEl.querySelectorAll(".ayah[data-ayah]");
    var found = null;
    spans.forEach(function (sp) {
      var on = state.mode === "ayah" && (+sp.dataset.ayah === state.ayah);
      sp.classList.toggle("current", on);
      if (on) found = sp;
    });
    if (found && scroll) {
      try { found.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
    }
  }

  // ---------- التالي في التلاوة ----------
  function stepPos(pos, dir) {
    // خطوة واحدة في اتجاه التقديم/التأخير مع الالتفاف حول المصحف كاملًا
    var s = pos.surah, a = pos.ayah;
    if (state.mode === "ayah") {
      if (dir > 0) {
        if (a < D.AYAH_COUNTS[s - 1]) a++;
        else if (s < 114) { s++; a = 1; } else { s = 1; a = 1; }
      } else {
        if (a > 1) a--;
        else if (s > 1) { s--; a = D.AYAH_COUNTS[s - 1]; } else { s = 114; a = D.AYAH_COUNTS[113]; }
      }
    } else {
      a = 1;
      s = dir > 0 ? (s < 114 ? s + 1 : 1) : (s > 1 ? s - 1 : 114);
    }
    return { surah: s, ayah: a };
  }
  function posLabel(pos) {
    return "سورة " + D.SURAH_NAMES[pos.surah - 1] +
      (state.mode === "ayah" ? " — آية " + ar(pos.ayah) : "");
  }
  // ---------- واجهة التشغيل الآن ----------
  function syncCurrentSurahButtons() {
    var r = reciter();
    var dl = surahDlState(r.id, state.mode, state.surah);
    els.downloadSurahBtn.textContent = dl === "full" ? "✓ هذه السورة مُنزّلة" :
      (dl === "partial" ? "إكمال تنزيل هذه السورة" : "تنزيل هذه السورة للاستماع دون اتصال");
    els.deleteSurahBtn.hidden = dl === "none";
  }

  function updateNowPlaying(scrollText) {
    var r = reciter();
    var sName = D.SURAH_NAMES[state.surah - 1];
    var title = state.mode === "ayah"
      ? "سورة " + sName + " — الآية " + state.ayah
      : "سورة " + sName;
    els.npSurahEl.textContent = title;
    els.npReciterEl.textContent = r.name + " • " + r.style;
    els.npAyahEl.textContent = state.mode === "ayah"
      ? "الآية " + ar(state.ayah) + " من " + ar(D.AYAH_COUNTS[state.surah - 1]) +
        " • " + ar(D.globalAyahNumber(state.surah, state.ayah)) + " من " + ar(D.TOTAL_AYAHS) + " في المصحف"
      : ar(D.AYAH_COUNTS[state.surah - 1]) + " آية • المصحف كاملًا " + ar(114) + " سورة";
    els.pTitleEl.textContent = title;
    els.pSubEl.textContent = r.name + " — " + r.style;
    document.title = title + " | " + r.name + " — آنصتوا";
    
    syncCurrentSurahButtons();
    highlightAyah(!!scrollText);
    updateMediaSession();
    if (state.nativePlaybackStarted) syncAndroidPlaybackService(!audio.paused && !audio.ended);
    if (els.reciterSel && els.reciterSel.value !== state.reciterId) els.reciterSel.value = state.reciterId;
    if (els.surahSel && els.surahSel.value !== String(state.surah)) els.surahSel.value = String(state.surah);
    persistPos();
  }

  // ---------- Media Session: سماعة الرأس وشاشة القفل والخلفية ----------
  function updateMediaSession() {
    if (!("mediaSession" in navigator)) return;
    try {
      var sName = D.SURAH_NAMES[state.surah - 1];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: state.mode === "ayah" ? "سورة " + sName + " — الآية " + state.ayah : "سورة " + sName,
        artist: reciter().name + " • " + reciter().style,
        album: "آنصتوا — القرآن الكريم بصوت كبار القرّاء",
        artwork: [
          { src: ARTWORK_ABS, sizes: "512x512", type: "image/jpeg" },
          { src: ARTWORK_ABS, sizes: "768x768", type: "image/jpeg" }
        ]
      });
      navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing";
    } catch (e) {}
  }
  var lastPosStateAt = 0;
  function updatePositionState(force) {
    if (!("mediaSession" in navigator) || !("setPositionState" in navigator.mediaSession)) return;
    var now = Date.now();
    if (!force && now - lastPosStateAt < 1000) return;
    lastPosStateAt = now;
    try {
      if (isFinite(audio.duration) && audio.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: audio.duration, position: Math.min(audio.currentTime || 0, audio.duration),
          playbackRate: audio.playbackRate || 1
        });
      }
    } catch (e) {}
  }
  function wireMediaSession() {
    if (!("mediaSession" in navigator)) return;
    var ms = navigator.mediaSession;
    function set(action, fn) { try { ms.setActionHandler(action, fn); } catch (e) {} }
    set("play", function () { playCurrent(); });
    set("pause", function () { pauseCurrent(); });
    set("stop", function () { pauseCurrent(); try { audio.currentTime = 0; } catch (e) {} });
    set("previoustrack", function () {
      if (headsetTarget() === "ayah") prevAyah(); else prevSurah();
    });
    set("nexttrack", function () {
      if (headsetTarget() === "ayah") nextAyah(); else nextSurah();
    });
    set("seekbackward", function (d) { seekBy(-((d && d.seekOffset) || 10)); });
    set("seekforward", function (d) { seekBy((d && d.seekOffset) || 10); });
    set("seekto", function (d) {
      if (d && isFinite(d.seekTime)) { try { audio.currentTime = d.seekTime; } catch (e) {} }
    });
  }

  // ---------- محرك التشغيل ----------
  function revokeObjectUrl() {
    if (state.objectUrl) { try { URL.revokeObjectURL(state.objectUrl); } catch (e) {} state.objectUrl = null; }
  }

  async function loadTrack(autoplay) {
    var token = ++state.loadToken;
    var r = reciter();
    var key = currentKey();
    var local = state.downloaded.has(key);
    var src;
    state.srcIsLocal = false;
    if (local) {
      var blob = await Store.getAudio(key);
      if (blob) {
        revokeObjectUrl();
        state.objectUrl = URL.createObjectURL(blob);
        src = state.objectUrl;
        state.srcIsLocal = true;
      } else {
        state.downloaded.delete(key);
        src = currentRemoteUrl();
      }
    } else {
      src = currentRemoteUrl();
    }
    if (!local) revokeObjectUrl();
    audio.src = src;
    audio.playbackRate = state.speed;
    audio.volume = state.volume;
    // استئناف عند أول تشغيل بعد فتح البرنامج: آخر سورة/آية وموضعها بالثواني
    if (state.resumePending) {
      state.resumePending = false;
      if (prefs.pos && prefs.pos.k === key && prefs.pos.s > 3) {
        var resumeSec = prefs.pos.s;
        var onMeta = function () {
          audio.removeEventListener("loadedmetadata", onMeta);
          if (state.loadToken !== token) return;
          if (isFinite(audio.duration) && resumeSec < audio.duration - 3) {
            try { audio.currentTime = resumeSec; } catch (e) {}
            toast("استؤنفت التلاوة من حيث توقفت قبل إغلاق البرنامج.");
          }
        };
        audio.addEventListener("loadedmetadata", onMeta);
      }
    }
    updateNowPlaying(true);
    loadText(state.surah);
    if (autoplay) {
      var playPromise = audio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(function (e) {
          syncPlayBtn();
          if (e && e.name !== "AbortError") toast("اضغط زر التشغيل لبدء التلاوة.", false);
        });
      }
    }
    syncPlayBtn();
    // مراقب تعثّر البث: إن لم يصل أي بيانات خلال 8 ثوانٍ (شبكة جوال بطيئة مثلًا)،
    // حمّل المقطع كملف عبر fetch، احفظه للعمل دون اتصال، وشغّله من الجهاز.
    if (autoplay && !state.srcIsLocal) {
      var stallKey = key;
      setTimeout(async function () {
        if (state.loadToken !== token || state.srcIsLocal) return;
        if (audio.readyState >= 2 || audio.paused) return;
        if (!navigator.onLine) return;
        try {
          var blob = await fetchBlob(currentRemoteUrl());
          if (state.loadToken !== token || !blob || blob.size < 300) return;
          await Store.putAudio(stallKey, blob);
          state.downloaded.set(stallKey, blob.size);
          revokeObjectUrl();
          state.objectUrl = URL.createObjectURL(blob);
          state.srcIsLocal = true;
          audio.src = state.objectUrl;
          audio.playbackRate = state.speed;
          audio.volume = state.volume;
          renderSurahOptions();
          renderDeleteReciterOptions();
          if (!audio.paused) {
            var pp = audio.play();
            if (pp && pp.catch) pp.catch(function () {});
          }
        } catch (e) { /* يبقى البث كما هو؛ أخطاء التحميل يعالجها onAudioError */ }
      }, 8000);
    }
  }

  function playCurrent() {
    if (!audio.src) { loadTrack(true); return; }
    var p = audio.play();
    if (p && p.catch) p.catch(function () { syncPlayBtn(); });
  }
  function pauseCurrent() { audio.pause(); }
  function togglePlay() {
    if (!audio.src) { loadTrack(true); return; }
    if (audio.paused) playCurrent(); else pauseCurrent();
  }
  function seekBy(delta) {
    if (!audio.src || !isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration, (audio.currentTime || 0) + delta));
    updatePositionState(true);
  }
  function syncPlayBtn() {
    var playing = !audio.paused && !audio.ended;
    els.playBtn.textContent = playing ? "❚❚" : "▶";
    updateMediaSession();
  }

  function playSurah(surah) {
    state.surah = surah;
    state.ayah = 1;
    state.errChain = 0;
    loadTrack(true);
  }
  function goTo(pos, autoplay) {
    state.surah = pos.surah;
    state.ayah = pos.ayah;
    loadTrack(autoplay !== false);
  }
  function nextAyah() { goTo(stepPos(state, 1)); }
  function prevAyah() {
    // عند بداية المقطع الحالي: سلوك سبوتيفاي يعيد من البداية أولًا
    if (state.mode === "ayah" && state.ayah > 1 && (audio.currentTime || 0) > 3) {
      audio.currentTime = 0; return;
    }
    if (state.mode === "surah" && (audio.currentTime || 0) > 3) { audio.currentTime = 0; return; }
    goTo(stepPos(state, -1));
  }
  function nextSurah() {
    if (state.shuffle) {
      var s;
      do { s = 1 + Math.floor(Math.random() * 114); } while (s === state.surah);
      goTo({ surah: s, ayah: state.mode === "ayah" ? 1 + Math.floor(Math.random() * D.AYAH_COUNTS[s - 1]) : 1 });
      return;
    }
    goTo({ surah: state.surah < 114 ? state.surah + 1 : 1, ayah: 1 });
  }
  function prevSurah() {
    if (state.mode === "surah" && (audio.currentTime || 0) > 3) { audio.currentTime = 0; return; }
    var s = state.surah > 1 ? state.surah - 1 : 114;
    goTo({ surah: s, ayah: 1 });
  }

  function onTrackEnded() {
    if (state.repeat === "one") {
      try { audio.currentTime = 0; } catch (e) {}
      playCurrent();
      return;
    }
    if (state.repeat === "off" && state.surah === 114 &&
        (state.mode === "surah" || state.ayah >= D.AYAH_COUNTS[113])) {
      toast("انتهت تلاوة القرآن الكريم. فعّل «تكرار من أول القرآن» لإعادة التلاوة من البداية.");
      syncPlayBtn();
      return;
    }
    if (state.mode === "ayah") nextAyah();
    else nextSurah();
  }

  function onAudioError() {
    if (!audio.src) return;
    var code = audio.error && audio.error.code;
    if (code === 4 && !state.srcIsLocal && !navigator.onLine) {
      toast("لا يوجد اتصال بالإنترنت وهذا المقطع غير مُنزّل. نزّل السورة أولًا من زر «تنزيل» لتشتغل دون اتصال.", true);
      pauseCurrent();
      return;
    }
    if (state.errChain < 3) {
      state.errChain++;
      toast("تعذّر تشغيل المقطع الحالي — جارٍ الانتقال للتالي…", true);
      if (state.mode === "ayah") nextAyah(); else nextSurah();
    } else {
      state.errChain = 0;
      toast("توقفت التلاوة لتعذّر تحميل المقاطع. تحقق من الاتصال أو نزّل السور.", true);
      pauseCurrent();
    }
  }

  // ---------- التنزيل والعمل دون اتصال ----------
  async function fetchBlob(url) {
    var r = await fetch(url);
    if (!r.ok) throw new Error("http " + r.status);
    return await r.blob();
  }

  function surahItems(rId, mode, surah, rObj) {
    var items = [];
    if (mode === "surah") {
      items.push({ key: trackKey(rId, "surah", surah, 0), url: D.surahUrl(rObj, surah), surah: surah });
    } else {
      for (var a = 1; a <= D.AYAH_COUNTS[surah - 1]; a++) {
        items.push({ key: trackKey(rId, "ayah", surah, a), url: D.ayahUrl(rObj, surah, a), surah: surah });
      }
    }
    return items;
  }

  function showDlBar(label) {
    els.dlBar.hidden = false;
    els.dlLabel.textContent = label;
    els.dlFill.style.width = "0%";
    els.dlPct.textContent = "";
  }
  function setDlProgress(done, total, extra) {
    var pct = total ? Math.round((done / total) * 100) : 0;
    els.dlFill.style.width = pct + "%";
    els.dlPct.textContent = ar(done) + " من " + ar(total) + " ملفًا (" + pct + "٪)" + (extra || "");
  }

  async function runDownload(items, label, doneMsg) {
    if (state.dlActive) { toast("يوجد تنزيل جارٍ بالفعل — أوقفه أولًا إن أردت تغييره.", true); return; }
    var pending = items.filter(function (it) { return !state.downloaded.has(it.key); });
    if (!pending.length) { toast("هذه الملفات مُنزّلة بالفعل على جهازك."); return; }
    state.dlActive = true;
    state.dlCancelled = false;
    showDlBar(label);
    var done = items.length - pending.length;
    var lastSurah = -1;
    try {
      for (var i = 0; i < pending.length; i++) {
        if (state.dlCancelled) break;
        var it = pending[i];
        var blob = await fetchBlob(it.url);
        if (!blob || blob.size < 300) throw new Error("ملف غير صالح");
        var ok = await Store.putAudio(it.key, blob);
        if (!ok) throw new Error("مساحة التخزين ممتلئة أو التخزين غير متاح");
        state.downloaded.set(it.key, blob.size);
        done++;
        setDlProgress(done, items.length);
        if (it.surah !== lastSurah) {
          lastSurah = it.surah;
          renderSurahOptions();
        }
      }
    } catch (e) {
      if (!state.dlCancelled) toast("توقف التنزيل: " + (e.message || "خطأ في الشبكة") + " — ما تم تنزيله محفوظ، ويمكنك إكماله لاحقًا.", true);
    }
    state.dlActive = false;
    setTimeout(function () { els.dlBar.hidden = true; }, 600);
    renderSurahOptions();
    refreshStorageInfo();
    // إن كان المقطع الحالي قد اكتمل تنزيله أثناء التشغيل عن بُعد، وحّد المصدر محليًا عند الإعادة التالية
    if (!state.dlCancelled && doneMsg) toast(doneMsg);
    else if (state.dlCancelled) toast("تم إيقاف التنزيل — الملفات المكتملة بقيت على جهازك.");
    syncCurrentSurahButtons();
  }

  function downloadSurah(surah) {
    var r = reciter();
    if (state.mode === "ayah" && !r.ayahFolder) { toast("هذا القارئ لا يتوفر بتلاوة آية بآية.", true); return; }
    var items = surahItems(r.id, state.mode, surah, r);
    // حفظ نص السورة أيضًا ليساعد وضع آية بآية دون اتصال
    fetchAyahs(surah).catch(function () {});
    var modeAr = state.mode === "ayah" ? "آية آية (" + ar(items.length) + " ملفًا)" : "السورة كاملة";
    runDownload(items,
      "تنزيل سورة " + D.SURAH_NAMES[surah - 1] + " بصوت " + r.name + " — " + modeAr + "…",
      "اكتمل تنزيل سورة " + D.SURAH_NAMES[surah - 1] + " — تعمل الآن دون اتصال.");
  }

  function downloadWholeQuran() {
    var r = reciter();
    if (state.mode === "ayah" && !r.ayahFolder) { toast("هذا القارئ لا يتوفر بتلاوة آية بآية.", true); return; }
    var items = [];
    for (var s = 1; s <= 114; s++) items = items.concat(surahItems(r.id, state.mode, s, r));
    var approx = state.mode === "ayah"
      ? "نحو " + ar(items.length) + " ملف صغير (كل آية ملف) — قد يستغرق وقتًا طويلًا ومساحة كبيرة."
      : ar(114) + " ملفًا (ملف لكل سورة) — قد يستغرق وقتًا بحسب سرعتك ومساحة الجهاز.";
    if (!window.confirm("تنزيل المصحف كاملًا بصوت " + r.name + " بوضع «" + (state.mode === "ayah" ? "آية بآية" : "السورة كاملة") + "»؟\n" + approx + "\n\nيمكنك إيقاف التنزيل في أي وقت، وما اكتمل يبقى محفوظًا.")) return;
    runDownload(items,
      "جارٍ تنزيل المصحف كاملًا بصوت " + r.name + "…",
      "اكتمل تنزيل المصحف كاملًا بصوت " + r.name + " على جهازك.");
  }

  async function deleteSurahDownloads(surah) {
    var r = reciter();
    if (!window.confirm("حذف تنزيل سورة " + D.SURAH_NAMES[surah - 1] + " بصوت " + r.name + " من هذا الجهاز؟")) return;
    var items = surahItems(r.id, state.mode, surah, r);
    await Promise.all(items.map(function (it) {
      state.downloaded.delete(it.key);
      return Store.deleteAudio(it.key);
    }));
    renderSurahOptions();
    refreshStorageInfo();
    toast("حُذف تنزيل سورة " + D.SURAH_NAMES[surah - 1] + " من الجهاز.");
    // إن كان المقطع الحالي منها، أعد تحميله من الشبكة عند التشغيل التالي
    if (surah === state.surah && state.srcIsLocal) { /* سيتولى loadTrack التالي إعادة المصدر */ }
  }

  // ---------- حذف التلاوات المثبّتة حسب القارئ ----------
  function reciterDownloadStats() {
    var by = {};
    state.downloaded.forEach(function (size, key) {
      var id = key.split("|")[0];
      if (!by[id]) by[id] = { count: 0, bytes: 0 };
      by[id].count++;
      by[id].bytes += (typeof size === "number" ? size : 0);
    });
    return by;
  }
  function updateDeleteBtnLabel() {
    var v = els.deleteReciterSel ? els.deleteReciterSel.value : "";
    if (!v) { els.deleteDownloadsBtn.textContent = "حذف ملفات القارئ المحدد من الجهاز"; return; }
    if (v === "__all__") {
      els.deleteDownloadsBtn.textContent = "حذف كل الملفات المُنزّلة من الجهاز";
    } else {
      var r = D.RECITERS.find(function (x) { return x.id === v; });
      els.deleteDownloadsBtn.textContent = "حذف ملفات " + (r ? r.name : "") + " من الجهاز";
    }
  }
  function renderDeleteReciterOptions() {
    if (!els.deleteReciterSel) return;
    var stats = reciterDownloadStats();
    var totalCount = state.downloaded.size;
    var totalBytes = 0;
    Object.keys(stats).forEach(function (id) { totalBytes += stats[id].bytes; });
    if (!totalCount) {
      els.deleteReciterSel.innerHTML = '<option value="">لا توجد ملفات مُنزّلة على هذا الجهاز بعد</option>';
      els.deleteDownloadsBtn.disabled = true;
      els.deleteDownloadsBtn.textContent = "حذف ملفات القارئ المحدد من الجهاز";
      if (els.deleteHint) els.deleteHint.textContent = "لا توجد تلاوات مُثبّتة على هذا الجهاز حاليًا — نزّل أي سورة وستظهر هنا حسب قارئها.";
      return;
    }
    els.deleteDownloadsBtn.disabled = false;
    var html = '<option value="__all__">كل القرّاء — ' + ar(totalCount) + " ملفًا (" + fmtMB(totalBytes) + ")</option>";
    D.RECITERS.forEach(function (r) {
      var st = stats[r.id];
      if (st) {
        html += '<option value="' + r.id + '">' + esc(r.name) + " — " + esc(r.style) +
          " (" + ar(st.count) + " ملفًا • " + fmtMB(st.bytes) + ")</option>";
      }
    });
    var prevVal = els.deleteReciterSel.value;
    els.deleteReciterSel.innerHTML = html;
    if (prevVal && stats[prevVal]) els.deleteReciterSel.value = prevVal;
    else if (stats[state.reciterId]) els.deleteReciterSel.value = state.reciterId;
    else els.deleteReciterSel.value = "__all__";
    if (els.deleteHint) {
      els.deleteHint.textContent = "يُحذف ما نُزّل على هذا الجهاز فقط (" + ar(totalCount) + " ملفًا • " + fmtMB(totalBytes) + ")، ولا تتأثر ملفات بقية القرّاء.";
    }
    updateDeleteBtnLabel();
  }
  async function deleteDownloadsFor(target) {
    var keys = [];
    state.downloaded.forEach(function (_size, key) {
      if (target === "__all__" || key.split("|")[0] === target) keys.push(key);
    });
    if (!keys.length) { toast("لا توجد ملفات مُنزّلة لهذا الاختيار."); return 0; }
    var bytes = 0;
    keys.forEach(function (k) { var s = state.downloaded.get(k); bytes += (typeof s === "number" ? s : 0); });
    var who = target === "__all__"
      ? "جميع القرّاء"
      : ((D.RECITERS.find(function (x) { return x.id === target; }) || {}).name || target);
    if (!window.confirm("حذف " + ar(keys.length) + " ملفًا (" + fmtMB(bytes) + ") بصوت " + who +
      " من هذا الجهاز؟\nلن تتأثر ملفات القرّاء الآخرين، ويمكنك إعادة تنزيلها في أي وقت.")) return 0;
    for (var i = 0; i < keys.length; i += 100) {
      var chunk = keys.slice(i, i + 100);
      await Promise.all(chunk.map(function (k) {
        state.downloaded.delete(k);
        return Store.deleteAudio(k);
      }));
    }
    toast("تم حذف " + ar(keys.length) + " ملفًا بصوت " + who + " من الجهاز.");
    renderSurahOptions();
    await refreshStorageInfo();
    return keys.length;
  }

  async function refreshStorageInfo() {
    var stats = await Store.audioStats();
    var n = state.downloaded.size;
    els.storageEl.textContent = "المخزون المحلي: " + ar(n) + " ملفًا • " + fmtMB(stats.bytes) + " (تعمل دون اتصال)";
    renderDeleteReciterOptions();
    renderSurahOptions();
  }

  // ---------- مزامنة إعدادات الواجهة ----------
  // زرا التنقل في المشغل يتبعان طريقة التلاوة: آية/آية بآية أو سورة/سورة كاملة،
  // وتظهر وظيفتهما في التسمية الظاهرة على الزر وفي تلميح الوقوف عليه (title).
  function syncNavButtons() {
    var ayahMode = state.mode === "ayah";
    var prevLabel = ayahMode ? "آية سابقة" : "سورة سابقة";
    var nextLabel = ayahMode ? "آية تالية" : "سورة تالية";
    els.prevSurahBtn.title = prevLabel;
    els.nextSurahBtn.title = nextLabel;
    els.prevSurahBtn.setAttribute("aria-label", prevLabel);
    els.nextSurahBtn.setAttribute("aria-label", nextLabel);
    if (els.prevNavLabel) els.prevNavLabel.textContent = prevLabel;
    if (els.nextNavLabel) els.nextNavLabel.textContent = nextLabel;
  }
  function navNext() {
    if (state.mode === "ayah") nextAyah();
    else nextSurah();
  }
  function navPrev() {
    if (state.mode === "ayah") prevAyah();
    else prevSurah();
  }

  function syncSettingsUI() {
    els.modeSurahBtn.classList.toggle("active", state.mode === "surah");
    els.modeAyahBtn.classList.toggle("active", state.mode === "ayah");
    els.modeSurahBtn.setAttribute("aria-pressed", state.mode === "surah" ? "true" : "false");
    els.modeAyahBtn.setAttribute("aria-pressed", state.mode === "ayah" ? "true" : "false");
    els.repeatSel.value = state.repeat;
    els.headsetSel.value = state.headset;
    els.autoDownloadChk.checked = state.autoDownload;
    els.volEl.value = Math.round(state.volume * 100);
    els.shuffleChk.checked = state.shuffle;
    syncNavButtons();
    els.downloadAllBtn.textContent = state.mode === "ayah"
      ? "تنزيل المصحف كاملًا آيةً آية بصوت هذا القارئ"
      : "تنزيل المصحف كاملًا (سورة سورة) بصوت هذا القارئ";
  }
  function setMode(mode) {
    if (mode === state.mode) return;
    if (mode === "ayah" && !reciter().ayahFolder) {
      toast("وضع «آية بآية» غير متوفر لهذا القارئ — جرّب قارئًا آخر أو واصل بتلاوة السورة كاملة.", true);
      return;
    }
    var wasPlaying = !audio.paused && audio.src;
    state.mode = mode;
    state.ayah = 1;
    state.errChain = 0;
    persistPos();
    syncSettingsUI();
    renderSurahOptions();
    if (audio.src || wasPlaying) loadTrack(wasPlaying);
    else { updateNowPlaying(false); loadText(state.surah); }
  }
  function setRepeat(v) {
    state.repeat = v;
    persistPos();
    syncSettingsUI();
    
    toast(v === "all" ? "عند انتهاء آخر سورة ستعود التلاوة لأول القرآن." :
      v === "one" ? "سيتكرر المقطع الحالي فقط." : "ستتوقف التلاوة عند انتهاء آخر سورة.");
  }

  // ---------- ربط الأحداث ----------
  function wireEvents() {
    els.playBtn.addEventListener("click", togglePlay);
    els.reciterSel.addEventListener("change", function () { selectReciter(els.reciterSel.value); });
    els.surahSel.addEventListener("change", function () {
      var nv = parseInt(els.surahSel.value, 10);
      if (nv >= 1 && nv <= 114 && nv !== state.surah) playSurah(nv);
    });
    els.nextSurahBtn.addEventListener("click", navNext);
    els.prevSurahBtn.addEventListener("click", navPrev);
    els.shuffleChk.addEventListener("change", function () {
      state.shuffle = els.shuffleChk.checked;
      persistPos();
      toast(state.shuffle ? "التشغيل العشوائي للسور مفعّل." : "أُوقف التشغيل العشوائي — عودة للترتيب.");
    });
    els.modeSurahBtn.addEventListener("click", function () { setMode("surah"); });
    els.modeAyahBtn.addEventListener("click", function () { setMode("ayah"); });
    els.repeatSel.addEventListener("change", function () { setRepeat(els.repeatSel.value); });
    els.headsetSel.addEventListener("change", function () {
      state.headset = els.headsetSel.value;
      persistPos();
      toast("أزرار السماعة: " + (headsetTarget() === "ayah" ? "الآية التالية/السابقة" : "السورة التالية/السابقة"));
    });
    els.autoDownloadChk.addEventListener("change", function () {
      state.autoDownload = els.autoDownloadChk.checked;
      persistPos();
      if (state.autoDownload) toast("سيتم تنزيل كل مقطع تستمع له تلقائيًا ليعمل لاحقًا دون اتصال.");
    });
    els.downloadAllBtn.addEventListener("click", downloadWholeQuran);
    els.deleteDownloadsBtn.addEventListener("click", function () { deleteDownloadsFor(els.deleteReciterSel.value); });
    els.deleteReciterSel.addEventListener("change", updateDeleteBtnLabel);
    els.downloadSurahBtn.addEventListener("click", function () { downloadSurah(state.surah); });
    els.deleteSurahBtn.addEventListener("click", function () { deleteSurahDownloads(state.surah); });
    els.dlCancelBtn.addEventListener("click", function () { state.dlCancelled = true; });
    if (els.shareAppBtn) {
      els.shareAppBtn.addEventListener("click", function () {
        var shareUrl = "https://mustafaajami.github.io/Ansitou1/";
        var shareText = "تطبيق آنصتوا — القرآن الكريم بصوت كبار القرّاء (صدقة جارية لروح وحيدة عجمي)\nتحميل وتثبيت التطبيق:";
        if (navigator.share) {
          navigator.share({ title: "تطبيق آنصتوا", text: shareText, url: shareUrl }).catch(function () {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareText + "\n" + shareUrl).then(function () {
            toast("تم نسخ رابط تحميل التطبيق — يمكنك مشاركته الآن.");
          }).catch(function () { toast("رابط التحميل: " + shareUrl); });
        } else {
          toast("رابط التحميل: " + shareUrl);
        }
      });
    }

    els.volEl.addEventListener("input", function () {
      state.volume = (+els.volEl.value) / 100;
      audio.volume = state.volume;
      audio.muted = state.volume === 0;
      els.muteBtn.textContent = audio.muted ? "🔇" : "🔊";
      persistPos();
    });
    els.muteBtn.addEventListener("click", function () {
      audio.muted = !audio.muted;
      els.muteBtn.textContent = audio.muted ? "🔇" : "🔊";
      if (!audio.muted && state.volume === 0) {
        state.volume = 1; audio.volume = 1; els.volEl.value = 100; persistPos();
      }
    });

    els.seekEl.addEventListener("input", function () {
      state.seeking = true;
      if (isFinite(audio.duration) && audio.duration > 0) {
        els.curTimeEl.textContent = fmtTime((+els.seekEl.value) / 1000 * audio.duration);
      }
    });
    els.seekEl.addEventListener("change", function () {
      if (isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = ((+els.seekEl.value) / 1000) * audio.duration;
      }
      state.seeking = false;
      updatePositionState(true);
    });

    audio.addEventListener("play", syncPlayBtn);
    audio.addEventListener("pause", function () { syncPlayBtn(); savePos(); syncAndroidPlaybackService(false); });
    audio.addEventListener("playing", function () {
      state.nativePlaybackStarted = true;
      syncAndroidPlaybackService(true);
      state.errChain = 0;
      syncPlayBtn();
      // تنزيل تلقائي أثناء التشغيل (اختياري)
      if (state.autoDownload && !state.srcIsLocal && !state.dlActive && audio.src) {
        var it = { key: currentKey(), url: currentRemoteUrl(), surah: state.surah };
        if (!state.downloaded.has(it.key)) {
          runDownload([it], "تنزيل تلقائي أثناء التشغيل…", null);
        }
      }
    });
    audio.addEventListener("ended", onTrackEnded);
    audio.addEventListener("error", onAudioError);
    audio.addEventListener("loadedmetadata", function () {
      els.durTimeEl.textContent = fmtTime(audio.duration);
      audio.playbackRate = state.speed;
      updatePositionState(true);
    });
    var posTick = 0;
    audio.addEventListener("timeupdate", function () {
      if (state.seeking) return;
      if (isFinite(audio.duration) && audio.duration > 0) {
        var pct = Math.floor((audio.currentTime / audio.duration) * 1000);
        els.seekEl.value = pct;
        els.curTimeEl.textContent = fmtTime(audio.currentTime);
      }
      if (++posTick % 4 === 0) { updatePositionState(false); savePos(); }
    });

    document.addEventListener("visibilitychange", function () { if (document.hidden) savePos(); });
    window.addEventListener("pagehide", savePos);
    window.addEventListener("online", function () { updateNetStatus(); toast("عاد الاتصال بالإنترنت."); });
    window.addEventListener("offline", function () {
      updateNetStatus();
      toast("انقطع الاتصال — ستعمل المقاطع المُنزّلة فقط دون إنترنت.", true);
    });

    document.addEventListener("keydown", function (ev) {
      var tag = (ev.target && ev.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return;
      if (ev.code === "Space" || ev.key === "k") { ev.preventDefault(); togglePlay(); }
    });

    // ملحوظة مقصودة: لا نوقف الصوت عند إخفاء التبويب — التشغيل في الخلفية ميزة مطلوبة.
  }

  function updateNetStatus() {
    var on = navigator.onLine;
    els.netStatusEl.textContent = on ? "● متصل بالإنترنت" : "● غير متصل — الوضع دون اتصال";
    els.netStatusEl.classList.toggle("offline", !on);
  }

  // ---------- بدء التشغيل ----------
  async function init() {
    if (state.mode === "ayah" && !reciter().ayahFolder) state.mode = "surah";
    audio.volume = state.volume;
    audio.playbackRate = state.speed;
    els.muteBtn.textContent = "🔊";
    syncSettingsUI();
    wireEvents();
    wireMediaSession();
    updateNetStatus();
    buildReciterOptions();
    renderSurahOptions();
    updateNowPlaying(false);
    loadText(state.surah);
    syncPlayBtn();

    var meta = (typeof Store.allAudioMeta === "function") ? await Store.allAudioMeta() : [];
    meta.forEach(function (m) { state.downloaded.set(m.key, m.size); });
    await refreshStorageInfo();
    // تحقق: إن كان هناك تنزيل جزئي لوضع آية بآية فشارات السور تنعكس تلقائيًا
    renderSurahOptions();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // مكشوف للاختبار والتحكم البرمجي
  window.QuranPlayer = {
    state: state,
    playSurah: playSurah,
    loadTrack: loadTrack,
    nextAyah: nextAyah,
    prevAyah: prevAyah,
    nextSurah: nextSurah,
    prevSurah: prevSurah,
    navNext: navNext,
    navPrev: navPrev,
    savePos: savePos,
    deleteDownloadsFor: deleteDownloadsFor,
    togglePlay: togglePlay,
    handleNativeAction: function (action) {
      if (action === "previous") { if (headsetTarget() === "ayah") prevAyah(); else prevSurah(); }
      else if (action === "next") { if (headsetTarget() === "ayah") nextAyah(); else nextSurah(); }
      else if (action === "play") playCurrent();
      else if (action === "pause") pauseCurrent();
      else if (action === "toggle") togglePlay();
    },
    downloadSurah: downloadSurah,
    selectReciter: selectReciter,
    setMode: setMode,
    audio: audio,
    surahDlState: surahDlState
  };
})();
