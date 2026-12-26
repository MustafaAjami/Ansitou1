/* بيانات ثابتة: أسماء السور، عدد الآيات، والقرّاء بمصادر الصوت الموثّقة.
   - تلاوة السورة كاملة: خادم mp3quran (رابط واحد لكل سورة).
   - تلاوة آية بآية: EveryAyah (ملف لكل آية) — أسماء المجلدات مطابقة لقائمة
     everyayah.com/data/recitations.js الرسمية.
   - نص الآيات: api.alquran.cloud (مصحف عثماني). */
(function () {
  "use strict";

  var SURAH_NAMES = [
    "الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس",
    "هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه",
    "الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم",
    "لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر",
    "فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق",
    "الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة",
    "الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج",
    "نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس",
    "التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد",
    "الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات",
    "القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر",
    "المسد","الإخلاص","الفلق","الناس"
  ];

  // عدد آيات كل سورة (المجموع 6236) — مطابق لقائمة EveryAyah / المصحف المدني
  var AYAH_COUNTS = [
    7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,
    112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,
    54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,
    13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,
    46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,
    8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6
  ];

  var MP3QURAN = "https://cdn.mp3quran.net/audio/";
  var EVERYAYAH = "https://everyayah.com/data/";

  // server: مجلد تلاوة السورة كاملة على mp3quran (ينتهي بـ /)
  // ayahFolder: مجلد EveryAyah لتلاوة آية بآية، أو null إن لم يتوفر
  var RECITERS = [
    { id:"alafasy",    name:"مشاري راشد العفاسي",        style:"مرتل",    server:MP3QURAN+"mishary-alafasy/r1/",        ayahFolder:"Alafasy_128kbps" },
    { id:"husary",     name:"محمود خليل الحصري",          style:"مرتل",    server:MP3QURAN+"mahmoud-husary/r1/",         ayahFolder:"Husary_128kbps" },
    { id:"husary-muj", name:"محمود خليل الحصري",          style:"مجوّد",   server:MP3QURAN+"mahmoud-husary/r2/",         ayahFolder:"Husary_Mujawwad_64kbps" },
    { id:"abdulbasit", name:"عبد الباسط عبد الصمد",       style:"مرتل",    server:MP3QURAN+"abdulbasit-abdulsamad/r3/",  ayahFolder:"Abdul_Basit_Murattal_64kbps" },
    { id:"abdulbasit-muj", name:"عبد الباسط عبد الصمد",   style:"مجوّد",   server:MP3QURAN+"abdulbasit-abdulsamad/r1/",  ayahFolder:"Abdul_Basit_Mujawwad_128kbps" },
    { id:"minshawi",   name:"محمد صديق المنشاوي",         style:"مرتل",    server:MP3QURAN+"muhammad-minshawi/r1/",      ayahFolder:"Minshawy_Murattal_128kbps" },
    { id:"sudais",     name:"عبد الرحمن السديس",          style:"مرتل",    server:MP3QURAN+"abdulrahman-sudais/r1/",     ayahFolder:"Abdurrahmaan_As-Sudais_64kbps" },
    { id:"shuraym",    name:"سعود الشريم",                style:"مرتل",    server:MP3QURAN+"saud-shuraim/r1/",           ayahFolder:"Saood_ash-Shuraym_128kbps" },
    { id:"maher",      name:"ماهر المعيقلي",              style:"مرتل",    server:MP3QURAN+"maher-muaiqly/r1/",          ayahFolder:"MaherAlMuaiqly128kbps" },
    { id:"hudhaify",   name:"علي بن عبد الرحمن الحذيفي",  style:"مرتل",    server:MP3QURAN+"ali-hudhaifi/r1/",           ayahFolder:"Hudhaify_128kbps" },
    { id:"ghamdi",     name:"سعد الغامدي",                style:"مرتل",    server:MP3QURAN+"saad-ghamdi/r1/",            ayahFolder:"Ghamadi_40kbps" },
    { id:"jibreel",    name:"محمد جبريل",                 style:"مرتل",    server:MP3QURAN+"muhammad-jibreel/r1/",       ayahFolder:"Muhammad_Jibreel_128kbps" },
    { id:"ajamy",      name:"أحمد بن علي العجمي",         style:"مرتل",    server:MP3QURAN+"ahmad-ajmi/r1/",             ayahFolder:"ahmed_ibn_ali_al_ajamy_128kbps" },
    { id:"rifai",      name:"هاني الرفاعي",               style:"مرتل",    server:MP3QURAN+"hani-rifai/r1/",             ayahFolder:"Hani_Rifai_64kbps" },
    { id:"akhdar",     name:"إبراهيم الأخضر",             style:"مرتل",    server:MP3QURAN+"ibrahim-akhdar/r1/",         ayahFolder:"Ibrahim_Akhdar_32kbps" },
    { id:"juhany",     name:"عبد الله عواد الجهني",       style:"مرتل",    server:MP3QURAN+"abdullah-juhani/r1/",        ayahFolder:"Abdullaah_3awwaad_Al-Juhaynee_128kbps" },
    { id:"dosari",     name:"ياسر الدوسري",               style:"مرتل",    server:MP3QURAN+"yasser-dosari/r1/",          ayahFolder:"Yasser_Ad-Dussary_128kbps" },
    { id:"qatami",     name:"ناصر القطامي",               style:"مرتل",    server:MP3QURAN+"nasser-qatami/r1/",          ayahFolder:"Nasser_Alqatami_128kbps" },
    { id:"jalil",      name:"خالد الجليل",                style:"مرتل",    server:MP3QURAN+"khalid-jalil/r1/",           ayahFolder:null },
    { id:"abbad",      name:"فارس عباد",                  style:"مرتل",    server:MP3QURAN+"fares-abbad/r1/",            ayahFolder:"Fares_Abbad_64kbps" },
    { id:"shatri",     name:"أبو بكر الشاطري",            style:"مرتل",    server:MP3QURAN+"abubakr-shatri/r1/",         ayahFolder:"Abu_Bakr_Ash-Shaatree_128kbps" },
    { id:"basfar",     name:"عبد الله بصفر",              style:"مرتل",    server:MP3QURAN+"abdullah-basfar/r1/",        ayahFolder:"Abdullah_Basfar_64kbps" },
    { id:"budair",     name:"صلاح البدير",                style:"مرتل",    server:MP3QURAN+"salah-budair/r1/",           ayahFolder:"Salah_Al_Budair_128kbps" },
    { id:"bukhatir",   name:"صلاح بو خاطر",               style:"مرتل",    server:MP3QURAN+"salah-bukhatir/r1/",         ayahFolder:"Salaah_AbdulRahman_Bukhatir_128kbps" },
    { id:"ayyoub",     name:"محمد أيوب",                  style:"مرتل",    server:MP3QURAN+"muhammad-ayyub/r1/",         ayahFolder:"Muhammad_Ayyoub_128kbps" },
    { id:"jaber",      name:"علي جابر",                   style:"مرتل",    server:MP3QURAN+"ali-jaber/r1/",              ayahFolder:"Ali_Jaber_64kbps" },
    { id:"luhaidan",   name:"محمد اللحيدان",              style:"مرتل",    server:MP3QURAN+"muhammad-luhaidan/r1/",      ayahFolder:null },
    { id:"abkar",      name:"إدريس أبكر",                 style:"مرتل",    server:MP3QURAN+"idrees-abkar/r1/",           ayahFolder:null },
    { id:"yamani",     name:"وديع اليمني",                style:"مرتل",    server:MP3QURAN+"wadee-yamani/r1/",           ayahFolder:null },
    { id:"buaijan",    name:"عبد الله البعيجان",          style:"مرتل",    server:MP3QURAN+"abdullah-buaijan/r1/",       ayahFolder:null }
  ];

  // أرقام عربية مشرقية للعرض داخل النص القرآني
  function toArDigits(s) {
    return String(s).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; });
  }
  function pad3(n) { return ("00" + n).slice(-3); }
  function globalAyahNumber(surah, ayah) {
    var g = ayah;
    for (var i = 0; i < surah - 1; i++) g += AYAH_COUNTS[i];
    return g;
  }

  window.QDATA = {
    SURAH_NAMES: SURAH_NAMES,
    AYAH_COUNTS: AYAH_COUNTS,
    TOTAL_AYAHS: 6236,
    RECITERS: RECITERS,
    EVERYAYAH: EVERYAYAH,
    toArDigits: toArDigits,
    pad3: pad3,
    globalAyahNumber: globalAyahNumber,
    surahUrl: function (reciter, surah) { return reciter.server + pad3(surah) + ".mp3"; },
    ayahUrl: function (reciter, surah, ayah) {
      return EVERYAYAH + reciter.ayahFolder + "/" + pad3(surah) + pad3(ayah) + ".mp3";
    },
    textUrl: function (surah) { return "https://api.alquran.cloud/v1/surah/" + surah + "/quran-uthmani"; }
  };
})();
