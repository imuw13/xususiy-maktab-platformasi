'use strict';
/* Xorazm viloyati Hazorasp tumani 48-son xususiy maktabi
   1-B, 2-B, 3-B: taqvim-mavzu rejasi (Oktyabr–May, 31 hafta) va haftalik dars jadvali.
   Manba: taqvim_rejasi_va_dars_jadvallari_yangi.pdf */

const MONTHS = ['Oktyabr', 'Noyabr', 'Dekabr', 'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May'];

const SUBJECTS = {
  ona: 'Ona tili', mat: 'Matematika', oqish: 'O\u2018qish', tab: 'Tabiiy fan', ing: 'Ingliz tili',
  rus: 'Rus tili', tex: 'Texnologiya', tas: 'Tasviriy san\u2019at', mus: 'Musiqa',
  jis: 'Jismoniy tarbiya', atl: 'Atletik klub'
};

const CLASSES = ['1-B', '2-B', '3-B'];

/* Haftalik jadval: 6 qator (soat) x 5 ustun (Dushanba–Juma); '' = dars yo'q */
const SCHEDULE = {
  '1-B': [
    ['ona', 'mat', 'ona', 'mat', 'ona'],
    ['mat', 'ona', 'mat', 'ona', 'mat'],
    ['oqish', 'oqish', 'oqish', 'oqish', 'tab'],
    ['tab', 'ing', 'tab', 'ing', 'rus'],
    ['tex', 'mus', 'tex', 'tas', 'jis'],
    ['', '', '', '', 'atl']
  ],
  '2-B': [
    ['mat', 'ona', 'mat', 'ona', 'mat'],
    ['ona', 'mat', 'ona', 'mat', 'ona'],
    ['oqish', 'oqish', 'oqish', 'oqish', 'tab'],
    ['ing', 'tab', 'ing', 'tab', 'rus'],
    ['mus', 'tex', 'tas', 'tex', 'atl'],
    ['', '', '', '', 'jis']
  ],
  '3-B': [
    ['ona', 'mat', 'ona', 'mat', 'ona'],
    ['mat', 'ona', 'mat', 'ona', 'mat'],
    ['oqish', 'tab', 'oqish', 'tab', 'oqish'],
    ['tab', 'ing', 'tas', 'ing', 'rus'],
    ['tex', 'tas', 'tex', 'mus', 'jis'],
    ['', '', '', '', 'atl']
  ]
};

/* Oylik mavzular: har fan uchun 8 ta matn (Oktyabr … May) */
const PLAN = {
  '1-B': {
    ona: [
      `Unli tovushlar va harflar (A, O, U, I, E). Undosh tovushlar (M, N, L, B). So'zlarni bo'g'inga ajratish va talaffuz qilish.`,
      `Undosh harflar davomi (T, K, R, S, D, G, P). So'z va gap tushunchasi. Katta harflar imlosi.`,
      `Undosh harflar (Z, X, Yo, Yu, Ya, Sh, Ch). Elementar yozuv mashqlari va diktant tayyorgarligi.`,
      `Tutuq belgisi (') va uning vazifasi. Harf birikmalari hamda ularning imlosi. Sodda gaplar tuzish.`,
      `Kim? Nima? so'roqlariga javob bo'lgan so'zlar (Ot). Katta harflar bilan kishilar ismi va shahar nomlarini yozish.`,
      `Qanday? Qanaqa? so'roqlariga javob bo'lgan so'zlar (Sifat). Gap oxiridagi tinish belgilari (.?!).`,
      `Nima qildi? Nima qilyapti? so'roqlariga javob bo'lgan so'zlar (Fe'l). Sodda matnlarni ko'chirish mashqlari.`,
      `Nechta? Qancha? so'roqlariga javob bo'lgan so'zlar (Son). Yillik o'tilgan harflar va imlo qoidalarini takrorlash.`
    ],
    mat: [
      `1 dan 10 gacha bo'lgan sonlar sanoqlari va yozilishi. Narsa va buyumlarni taqqoslash (Katta-kichik, uzun-qisqa).`,
      `10 ichida qo'shish va ayirish amallari. "+" va "-" ishoralari bilan ishlash.`,
      `0 soni va uning xossasi. 10 ichida sodda matnli masalalar yechish.`,
      `11 dan 20 gacha bo'lgan sonlar: o'nliklar va birliklar tarkibi.`,
      `20 ichida xonadan o'tmasdan qo'shish va ayirish mashqlari (12+3, 15-2).`,
      `Geometrik shakllar (Kesma, burchak, uchburchak, kvadrat, to'g'ri to'rtburchak). O'lchov birligi: Santimetr (sm).`,
      `100 ichida o'nliklar bo'yicha sanoq (10, 20, 30... 100). O'nliklarni qo'shish va ayirish.`,
      `20 ichida xonadan o'tib qo'shish va ayirish elementlari. Yillik takrorlash va nazorat ishlari.`
    ],
    oqish: [
      `Alifbe davri: Bo'g'inlab o'qish ko'nikmalarini shakllantirish. Odob-ahloqqa oid sodda matnlar.`,
      `Bo'g'inli o'qishdan to'liq so'zlar bilan o'qishga o'tish. "Kuz ne'matlari" va tabiat haqida she'rlar.`,
      `"Qish quvonchlari" bo'limi. Ertaklar: "O'rmon jonajon uyimiz", "Bo'g'irsoq".`,
      `"Kattalarga hurmat, kichiklarga izzat" bo'limi. Mehnat va kasb-hunar haqida hikoyalar.`,
      `"Vatanim oltin beshigim" mavzusidagi she'r va rivoyatlar. To'g'ri va ravon o'qish sur'ati ustida ishlash.`,
      `"Bahor keldi" bo'limi. Navro'z bayrami, tabiatning uyg'onishi haqida o'qish matnlari.`,
      `Hayvonot va o'simliklar olamiga bag'ishlangan hikoyalar. Ertaklar tahlili va qayta hikoyalash.`,
      `Yillik o'qilgan asarlar va ertaklarni mustahkamlash. Tez va tushunib o'qish ko'nikmasini baholash.`
    ],
    tab: [
      `Men va mening maktabim. Insonning sezgi organlari (Ko'z, quloq, burun, til, terining ahamiyati).`,
      `Atrofimizdagi olam: Jonli va jonsiz tabiat obyektlarini ajratish.`,
      `Yil fasllari: Qish hodisalari. Suvning muzga aylanishi va qor qoplamasi.`,
      `Uy hayvonlari va yirtqich hayvonlar. Ularning yashash tarzi hamda oziqlanishi.`,
      `O'simliklarning tuzilishi: Tomir, poya, barg, gul va meva.`,
      `Bahor fasli va tabiatdagi o'zgarishlar. O'simliklarning o'sishi uchun zarur omillar (Suv, havo, yorug'lik).`,
      `Suv va havo – hayot manbai. Ularni ifloslanishdan saqlash va tejash odoblari.`,
      `Quyosh va uning yerga ta'siri. Yillik tabiat kuzatuvlarini yakunlash.`
    ],
    ing: [
      `Greetings (Salomlashuv) & Alphabet: A-E harflari va talaffuzi.`,
      `Numbers (1-10) va Colors (Ranglar). Alphabet: F-J harflari.`,
      `Family members (Oila a'zolari). Alphabet: K-O harflari va sodda so'zlar.`,
      `School items (O'quv qurollari). Alphabet: P-T harflari.`,
      `Animals (Hayvonlar). Alphabet: U-Z harflarini yakunlash.`,
      `Parts of the body (Tana a'zolari) va "I have got..." qurilmasi.`,
      `Fruits and Vegetables (Meva va sabzavotlar). "I like / I don't like" iboralari.`,
      `Revision (Yillik takrorlash), qo'shiqlar va lug'at boyligini tekshirish.`
    ],
    rus: [
      `Salomlashuv va rus alifbosi bilan tanishuv (Приветствие, Знакомство).`,
      `Unli va undosh tovushlar, sodda so'zlar (Звуки и буквы).`,
      `Oila va uning a'zolari (Моя семья).`,
      `O'quv qurollari va maktab hayoti (Школа и школьные принадлежности).`,
      `Hayvonlar va ularning nomlari (Животные).`,
      `Ranglar va sonlar 1–10 (Цвета и цифры).`,
      `Mevalar va sabzavotlar (Фрукты и овощи).`,
      `Yillik takrorlash va sodda muloqot mashqlari (Повторение).`
    ],
    tex: [
      `Qog'oz va karton bilan ishlash xavfsizlik qoidalari. Qirqish va yelimlash.`,
      `Plastilin bilan ishlash: Sodda meva va sabzavotlar shaklini yasash.`,
      `Qog'ozdan archa bezaklari va bayram taklifnomalarini tayyorlash.`,
      `Tabiiy materiallar (Daraxt barglari, urug'lar) bilan ilova (applikatsiya) qilish.`,
      `Qog'ozni buklash va bukish usullari (Origami sodda shakllari).`,
      `Matolar bilan ishlash elementlari: Ip, igna va tugmalarni o'rganish.`,
      `Maishiy buyumlar hamda o'yinchoqlar maketlarini plastilindan yasash.`,
      `Amaliy ishlar ko'rgazmasi va yillik bajarilgan ishlarni baholash.`
    ]
  },
  '2-B': {
    ona: [
      `Nutq va gap. Unli harflar va ularning imlosi. Jarangli va jarangsiz undoshlar.`,
      `So'zning shakli va ma'nosi. O'zaro ma'nodosh (sinonim) va qarama-qarshi (antonim) so'zlar.`,
      `So'z tarkibi: O'zak va qo'shimcha. So'z yasovchi va lug'aviy shakl yasovchi qo'shimchalar.`,
      `Ot – narsa va buyum otlari. Tushuncha va kishilar ismlari imlosi (Darak, so'roq gaplar).`,
      `Sifat - narsalarning belgisini bildiruvchi so'zlar. Rang-baranglik va shakl-shamol alomatlari.`,
      `Son – narsalarning sanog'i va tartibini bildiruvchi so'zlar. Sanoq va tartib sonlar.`,
      `Fe'l – harakatni bildiruvchi so'zlar. O'tgan, hozirgi va kelasi zamon fe'llari.`,
      `Gapning bosh a'zolari: Ega va kesim. Yillik o'tilgan qoidalarni takrorlash hamda nazorat diktanti.`
    ],
    mat: [
      `100 ichida xonadan o'tmasdan va xonadan o'tib qo'shish hamda ayirish (36+24, 50-18).`,
      `Qavsli ifodalar va amallar tartibi. Uzunlik o'lchovlari (Metr, desimetr, santimetr).`,
      `Ko'paytirish va bo'lish amallarining ma'nosi. 2, 3 va 4 sonlariga ko'paytirish jadvali.`,
      `5, 6 va 7 sonlariga ko'paytirish va bo'lish jadvali. Noma'lum komponentni topish (Tenglamalar).`,
      `8 va 9 sonlariga ko'paytirish va bo'lish jadvali. Ko'paytirishning o'rin almashtirish xossasi.`,
      `Geometrik shakllar perimetri (Kvadrat va to'g'ri to'rtburchak perimetrini hisoblash).`,
      `Massa (Kg) va sig'im (Litr) o'lchov birliklari. Ikki amalli matnli masalalar yechish.`,
      `100 ichida ko'paytirish va bo'lish mashqlari. Yillik takrorlash va yakuniy nazorat ishlari.`
    ],
    oqish: [
      `"Kitob bilim bulog'i" bo'limi. Maktab, ustoz va bilim olish haqida hikoyalar.`,
      `"Oila va burch" bo'limi. Ota-onani hurmat qilish, mehnatsevarlik haqida asarlar.`,
      `Halollik va to'g'rilik haqida maqollar va masallar. "G'oz va o'rdak", "Yolg'onchi aldoqchi" ertaklari.`,
      `"Qish manzaralari". Qishki sport turlari hamda qushlarga g'amxo'rlik haqida o'qish matnlari.`,
      `O'zbek xalq ertaklari va miflari. Asar qahramonlarining fe'l-atvorini tahlil qilish.`,
      `"Bahor va gulxan". Milliy bayramlarimiz va qadriyatlarimizga oid matnlar.`,
      `"Koinot sirlari". Birinchi kosmonavtlar va Yer shariga bag'ishlangan o'quv hikoyalari.`,
      `Badiiy asarlardan parchalar o'qish va tahlil qilish. Yillik o'qilgan kitoblar bo'yicha suhbat.`
    ],
    tab: [
      `Tirik organizmlarning yashash muhiti (Suvda, quruda, tuproqda yashovchilar).`,
      `O'simliklarning xilma-xilligi: Daraxtlar, bo'talar va o'tlar.`,
      `Moddalarning uch holati: Qattiq, suyuq va gazsimon (Suvning bug'lanishi hamda muzlashi).`,
      `Inson organizmi va uning tuzilishi (Suyak, mushak va ovqat hazm qilish tizimi).`,
      `Shaxsiy gigiyena va to'g'ri ovqatlanish qoidalari. Vitaminga boy mahsulotlar.`,
      `Yer resurslari: Tuproq, foydali qazilmalar va ularning ahamiyati.`,
      `Ob-havo hodisalari: Shamol, yomg'ir, do'l, qor va shamol kuchi.`,
      `Inson va tabiat o'rtasidagi muvozanat. Tabiatni muhofaza qilish tadbirlari.`
    ],
    ing: [
      `Revision of Year 1. "My Classroom" (Sinf xonam) va predmetlar.`,
      `Days of the week (Hafta kunlari) hamda "What day is it today?" savol-javobi.`,
      `Clothes (Kiyim-kechaklar) va "I am wearing..." iborasi.`,
      `"My Home" (Mening uyim): Xonalar va mebellar nomi.`,
      `Action verbs (Harakat fe'llari: run, jump, swim) & "I can / I can't".`,
      `Food and Drinks (Taomlar va ichimliklar).`,
      `Weather (Ob-havo) va "It's sunny / raining" iboralari.`,
      `Yillik takrorlash hamda dialogik nutqni baholash.`
    ],
    rus: [
      `Takrorlash va sinf xonasi buyumlari (Мой класс).`,
      `Hafta kunlari va kun tartibi (Дни недели).`,
      `Kiyim-kechaklar va qishki tushunchalar (Одежда, Зима).`,
      `Mening uyim, xonalar va mebellar (Мой дом).`,
      `Harakat fe'llari va sodda birikmalar (Что я делаю?).`,
      `Taomlar va ichimliklar (Еда и напитки).`,
      `Ob-havo va yil fasllari (Погода и времена года).`,
      `Yillik takrorlash hamda og'zaki dialoglar (Диалоги).`
    ],
    tex: [
      `Qog'oz va kartondan murakkab shakllar qirqish, applikatsiya mashqlari.`,
      `Plastilindan va simlardan hayvonlar karkasini yasash.`,
      `Mahsulot qadoqlaridan va ikkilamchi xomashyodan maishiy buyumlar tayyorlash.`,
      `Yog'och va uning xossalari to'g'risida elementar tushuncha.`,
      `Papye-mashe texnikasida idishlar va o'yinchoqlar tayyorlash.`,
      `Gazlama turlari, choklar va tikuvchilik qurollari bilan ishlash.`,
      `Konstruktor to'plamlari bilan ishlash va bino modelini yasash.`,
      `Bajarilgan ishlar ko'rgazmasi hamda baholash.`
    ]
  },
  '3-B': {
    ona: [
      `Gapning ifoda maqsadiga ko'ra turlari (Darak, so'roq, buyruq, his-hayajon gaplar).`,
      `Gapning bosh bo'laklari (Ega va kesim) hamda ikkinchi darajali bo'laklari (To'ldiruvchi, aniqlovchi, hol).`,
      `Otning kelishik shakllari: Bosh, Qaratqich, Tushum kelishiklari va ularning qo'shimchalari.`,
      `Jo'nalish, O'rin-payt va Chiqish kelishiklari hamda ularning gapdagi vazifasi.`,
      `Uyushiq bo'lakli gaplar hamda uning tinish belgilari (Vergulning qo'llanilishi).`,
      `Sifatlarning darajalari va uning imlosi. O'zlashma va ko'chirma gaplar haqida tushuncha.`,
      `Fe'l nisbatlari va zamonlari (O'tgan, hozirgi va kelasi zamonda fe'llarning turlanishi).`,
      `Murakkab gap tuzilishi. Yillik o'tilgan so'z turkumlari va sinov diktanti.`
    ],
    mat: [
      `1000 ichida sonlarning hosil bo'lishi, o'qilishi va yozilishi. Xona qo'shiluvchilari yig'indisi.`,
      `1000 ichida xonadan o'tmasdan va xonadan o'tib qo'shish hamda ayirish (245+138, 500-243).`,
      `Bir xonali songa ko'paytirish va bo'lish (124×3, 484:4). Qoldiqli bo'lish amali.`,
      `Murakkab tenglamalar va qavsli tengliklarni yechish usullari.`,
      `Yuzasi va perimetri. Kvadrat va to'g'ri to'rtburchak yuzini hisoblash formulasi (S=a·b).`,
      `Vaqt o'lchov birliklari (Asr, yil, oy, hafta, sutka, soat, minut, sekund). Ularni bir-biriga o'tkazish.`,
      `Ikki xonali songa ko'paytirish va bo'lish elementlari. Ko'p amalli matnli masalalar.`,
      `Geometrik shakllar hajmi haqida tushuncha. Yillik takrorlash hamda bosqichli nazorat ishi.`
    ],
    oqish: [
      `"Vatan – ajdodlar merosi" bo'limi. Tarixiy shaxslar (Amir Temur, Alisher Navoiy) haqida rivoyatlar.`,
      `Do'stlik va ahillik haqida qissalardan parchalar. Asar mazmuniga reja tuzish.`,
      `"Elga xizmat – oliy himmat". Milliy qahramonlar va ularning ko'rsatgan jasorati.`,
      `Jahon bolalar adabiyoti vakillari asarlaridan namunalar o'qish va tahlil qilish.`,
      `Sahna ko'rinishlari va dialoqlar bilan ishlash. Asardagi bosh va ikkinchi darajali qahramonlar.`,
      `"Tabiat va biz". Atrof-muhit muammolari va ekologiyaga bag'ishlangan ilmiy-ommabop matnlar.`,
      `Maqol, matal va topishmoqlar tahlili. Xalq og'zaki ijodi namunalarini yod olish.`,
      `Mustaqil o'qilgan kitoblar taqdimoti va yillik o'qish texnikasini yakuniy baholash.`
    ],
    tab: [
      `Yer va koinot: Quyosh tizimi sayyoralari va Quyoshning o'rni.`,
      `Yerning o'z o'qi va Quyosh atrofida aylanishi. Yil fasllari hamda kun-tun almashinuvi.`,
      `Atmosfera – Yerning havo qobig'i. Havo bosimi, shamol yo'nalishi va namlik.`,
      `Gidrosfera - Yerning suv qobig'i. Okean, dengiz, daryo va ko'llarning shakllanishi.`,
      `Litosfera va tuproq tarkibi. Minerallar va tog' jinslarining xususiyatlari.`,
      `Ekosistema va oziq-ovqat zanjiri. O'simlik, hayvon hamda mikroorganizmlarning o'zaro bog'liqligi.`,
      `Energiya turlari (Issiqlik, yorug'lik va elektr energiyasi) va ularning tabiatdagi roli.`,
      `Tabiiy boyliklarni tejash va "Qizil kitob"ga kiritilgan o'simlik va hayvonlarni muhofaza qilish.`
    ],
    ing: [
      `"My Daily Routine" (Kun tartibim) & Present Simple tense.`,
      `Hobbies and Interests (Qiziqishlar va mashg'ulotlar) & "I like / enjoy...".`,
      `Places in town (Shahardagi joylar: School, park, hospital, shop).`,
      `Jobs and Professions (Kasblar) & "What do you want to be?".`,
      `Seasons and Weather (Fasllar va ob-havo) & Clothes for seasons.`,
      `Transport and Travel (Transport va sayohat) & Prepositions of place.`,
      `Health and Illnesses (Salomatlik va kasalliklar) & "I have got a headache...".`,
      `Yillik takrorlash hamda yozma va og'zaki imtihon sinovlari.`
    ],
    rus: [
      `Kun tartibi va vaqtni aytish (Мой рабочий день).`,
      `Qiziqishlar va sevimli mashg'ulotlar (Мои хобби).`,
      `Shahar va jamoat joylari (Мой город).`,
      `Kasblar va kelajak orzulari (Профессии).`,
      `Transport turlari va sayohat (Транспорт).`,
      `Salomatlik va sport mashg'ulotlari (Здоровье и спорт).`,
      `Badiiy sodda matnlarni o'qish va tahlil qilish (Чтение сказок).`,
      `Yillik takrorlash hamda og'zaki/yozma nazorat (Итоговое повторение).`
    ],
    tex: [
      `Maishiy va texnik buyumlar modellarini yaratish texnikasi.`,
      `Qog'oz va kartondan hajm berilgan 3D maketlar va bino modellari.`,
      `Yog'och va plastik bilan ishlash elementlari. Oddiy konstruksiyalar.`,
      `Badiiy xalq hunarmandchiligi to'g'risida tushuncha. Tikuvchilik mashqlari.`,
      `Murakkab origamilarni buklash va dizayn ishlanmalari.`,
      `Turli xil maishiy chiqindi materiallaridan foydali buyumlar yasash.`,
      `Texnik loyihalash va interyer bezaklarini tayyorlash.`,
      `Yillik amaliy loyihalar ko'rgazmasi va yakuniy baholash.`
    ],
    /* PDF da ikki oylik bloklar: Okt–Noy, Dek–Yan, Fev–Mart, Aprel–May */
    tas: [
      `Rangshunoslik asoslari: Kolorit, ton va kontrast. Perspektiva qoidalari bo'yicha manzara.`,
      `Rangshunoslik asoslari: Kolorit, ton va kontrast. Perspektiva qoidalari bo'yicha manzara.`,
      `Murakkab natyurmortlar. Inson qiyofasi (Portret) proportsiyalari va anatomiya.`,
      `Murakkab natyurmortlar. Inson qiyofasi (Portret) proportsiyalari va anatomiya.`,
      `Amaliy san'at: Kulolchilik va naqqoshlik. Badiiy illyustratsiya: Tarixiy va afsonaviy.`,
      `Amaliy san'at: Kulolchilik va naqqoshlik. Badiiy illyustratsiya: Tarixiy va afsonaviy.`,
      `Haykaltaroshlik va plastik shakllar yaratish. Yillik badiiy asarlar tanlovi.`,
      `Haykaltaroshlik va plastik shakllar yaratish. Yillik badiiy asarlar tanlovi.`
    ]
  }
};

/* Butun yil uchun umumiy mavzular (oylarga bo'linmagan fanlar) */
const YEAR = {
  '1-B': {
    mus: `Musiqa tovushlari, ritm va sur'at, cholg'ular, xalq kuylari va bayram qo'shiqlari.`,
    tas: `Asosiy ranglar, geometrik shakllar, fasl manzaralari, ertak qahramonlari.`,
    jis: `Saf mashqlari, yurish va yugurish, gimnastika, harakatli o'yinlar va estafetalar.`,
    atl: `Yengil atletika elementlari, chaqqonlik, kuch va chidamlilik mashqlari.`
  },
  '2-B': {
    mus: `Nota savodi, Forte/Piano, xor kuylash, O'zbek milliy va jahon mumtoz cholg'ulari.`,
    tas: `Rangtasvir, grafika, issiq/sovuq ranglar, natyurmort, portret, naqshlar.`,
    jis: `Saf mashqlari, yugurish, akrobatika, to'p bilan ishlash (basketbol/futbol).`,
    atl: `Qadd-qomat, nafas olish, mushaklarni mustahkamlash, chidamlilik va sakrash.`
  },
  '3-B': {
    mus: `Muzey va teatr musiqasi, vokal mashqlari, O'zbekistonda xizmat ko'rsatgan kompozitorlar.`,
    jis: `Saf tayyorgarligi, yengil atletika, turnik va muvozanat taxtasi, voleybol/basketbol.`,
    atl: `Masofaga yugurish, mushak kuchini oshirish, akrobatika, tezkorlik va chaqqonlik.`
  }
};

/* 2026/2027 o'quv yili kalendari (choraklar va ta'tillar) */
const QUARTERS = [
  { n: 1, from: '2026-09-02', to: '2026-11-03' }, { n: 2, from: '2026-11-10', to: '2026-12-27' },
  { n: 3, from: '2027-01-11', to: '2027-03-20' }, { n: 4, from: '2027-03-28', to: '2027-05-25' }
];
const HOLIDAYS = [
  { id: 'hq1', name: 'Kuzgi ta\u2019til', from: '2026-11-04', to: '2026-11-09' },
  { id: 'hq2', name: 'Qishki ta\u2019til', from: '2026-12-28', to: '2027-01-10' },
  { id: 'hq3', name: 'Bahorgi ta\u2019til', from: '2027-03-21', to: '2027-03-27' },
  { id: 'hq4', name: 'Yozgi ta\u2019til', from: '2027-05-26', to: '2027-09-01' }
];

module.exports = { QUARTERS, HOLIDAYS, MONTHS, SUBJECTS, CLASSES, SCHEDULE, PLAN, YEAR };

/* 2-chorak (Noyabr-Dekabr) tartib bilan dars mavzulari va uy vazifalari — Excel fayllaridan */
module.exports.SUBJECTS.inf = 'Informatika';
module.exports.SUBJECTS.tar = 'Tarbiya';
module.exports.LESSONS = { q: 1, '1-B': {"oqish": [["Z tovush va Z z harflari", "Z tovush va Z z harflari"], ["Z tovush va Z z harflarini mustahkamlash.", "Takrorlash"], ["V tovush va Vv harflari", "V tovush va Vv harflari"], ["V tovush va Vv harflarini mustahkamlash.", "Takrorlash"], ["P tovush va P p harflari STO‘- 20 min", "P tovush va P p harflari"], ["P tovush va Pp harflarini mustahkamlash.", "Takrorlash"], ["G tovush va G g harflari.", "G tovush va G g harflari."], ["G tovush va G g harflarini mustahkamlash STO‘- 20 min", "Takrorlash"], ["G‘ tovush va G‘g‘ harflari", "G‘ tovush va G‘g‘ harflari"], ["G‘ tovush va G‘g‘ harflarini mustahkamlash.", "Takrorlash"], ["H tovush va H h harflari", "H tovush va H h harflari"], ["H tovush va H h harflarini mustahkamlash. . STO‘- 20 min", "Takrorlash"], ["Sh tovush va Sh sh harflari", "Sh tovush va Sh sh harflari"], ["Sh tovush va Sh sh harflarini mustahkamlash.", "Takrorlash"], ["F tovush va Ff harflari", "F tovush va Ff harflari"], ["F tovush va Ff harflarini mustahkamlash. STO‘- 20 min", "Takrorlash"], ["Ch tovush va Ch ch harflari", "Ch tovush va Ch ch harflari"], ["Ch tovush va Ch ch harflarini mustahkamlash", "Takrorlash"], ["J tovush va J j harflari. STO‘- 20 min", "J tovush va J j harflari."], ["J tovush va J j harflarini mustahkamlash.", "Takrorlash"], ["X tovush va X x harflari", "X tovush va X x harflari"], ["X tovush va X x harflarini mustahkamlash.", "Takrorlash"], ["ng tovush va ng harflari", "ng tovush va ng harflari"], ["ng tovush va ng harflarini mustahkamlash.", "Takrorlash"], ["Tutuq belgisi", "Tutuq belgisi"], ["Alifbo", "Alifbo tartibini o’rganish"], ["Mittivoylarga Shohruxning topishmoqlari", "topishmoqlar"], ["“O‘lkamizda qish” STO‘- 20 min", "Takrorlash"]], "ona": [["Kichik z harfi", "Kichik z harfi Yozishni mustahkamlash"], ["Bosh Z harfi", "Bosh Z harfi yozishni mustahkamlash"], ["Kichik v harfi", "Kichik v harfi"], ["Bosh V harfi", "Bosh V harfi yozishni mustahkamlash"], ["Kichik p harfi", "Kichik p harfi yozishni mustahkamlash"], ["Bosh P harfi", "Bosh P harfi yozishni mustahkamlash"], ["Kichik g harfi", "Kichik g harfi yozishni mustahkamlash"], ["Bosh G harfi", "Bosh G harfi yozishni mustahkamlash"], ["Kichik g‘ harfi", "Kichik g‘ harfi yozishni mustahkamlash"], ["Bosh G‘ harfi", "Bosh G‘ harfi yozishni mustahkamlash"], ["Kichik h harfi", "Kichik h harfi yozishni mustahkamlash"], ["Bosh H harfi", "Bosh H harfi yozishni mustahkamlash"], ["Kichik sh harfi", "Kichik sh harfi yozishni mustahkamlash"], ["Bosh Sh harfi", "Bosh Sh harfi yozishni mustahkamlash"], ["Kichik f harfi", "Kichik f harfi yozishni mustahkamlash"], ["Bosh F harfi", "Bosh F harfi yozishni mustahkamlash"], ["Kichik ch harfi", "Kichik ch harfi yozishni mustahkamlash"], ["Bosh Ch harfi", "Bosh Ch harfi yozishni mustahkamlash"], ["Kichik j harfi", "Kichik j harfi yozishni mustahkamlash"], ["Bosh J harfi", "Bosh J harfi yozishni mustahkamlash"], ["Kichik x harfi", "Kichik x harfi yozishni mustahkamlash"], ["Bosh X harfi", "Bosh X harfi yozishni mustahkamlash"], ["ng harflari", "ng harflari yozishni mustahkamlash"], ["ng harflarini mustahkamlash.", "ng harflarini mustahkamlash."], ["Tutuq belgisi", "Tutuq belgisi"], ["Savollarga javob", "Savollarga javob"], ["Alifbo.", "Alifbo tartibini o’rganish"], ["Men yozishni o‘rgandim", "Takrorlash"]], "mat": [["11 dan 20 gacha bo’lgan sonlar", "Misol va masalalar ishlash"], ["11 dan 20 gacha bo’lgan sonlar", "Misol va masalalar ishlash"], ["11 dan 20 gacha bo’lgan sonlarning o’nlikda yozilishi", "Misol va masalalar ishlash"], ["11 va 12 sonlari", "Misol va masalalar ishlash"], ["13 va 14 sonlari", "Misol va masalalar ishlash"], ["15 va 16 sonlari", "Misol va masalalar ishlash"], ["15 va 16 sonlari", "Misol va masalalar ishlash"], ["17 va 18 sonlari", "Misol va masalalar ishlash"], ["17 va 18 sonlari", "Misol va masalalar ishlash"], ["19 va 20 sonlari", "Misol va masalalar ishlash"], ["Sonlarni taqqoslash", "Misol va masalalar ishlash"], ["Qavslar", "Misol va masalalar ishlash"], ["Qavslar", "Misol va masalalar ishlash"], ["Bir xonali sonlarni o’nlikdan o’tib qo’shish", "Misol va masalalar ishlash"], ["Bir xonali sonlarni o’nlikdan o’tib qo’shish", "Misol va masalalar ishlash"], ["Bir xonali sonlarni o’nlikdan o’tib qo’shish", "Misol va masalalar ishlash"], ["Sonlarni ayirish", "Misol va masalalar ishlash"], ["Sonlarni bo’laklab ayirish", "Misol va masalalar ishlash"], ["Oʻnlikdan ayirish usuli", "Misol va masalalar ishlash"], ["Yaxlit sonlar", "Misol va masalalar ishlash"], ["Sonlar 21 dan 100 gacha", "Misol va masalalar ishlash"], ["21 dan 100 gacha bo’lgan sonlarning o’qilishi va yozilishi", "Misol va masalalar ishlash"], ["21 dan 100 gacha bo’lgan sonlarning o’qilishi va yozilishi", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni taqqoslash", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni qoʻshish", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni qoʻshish", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni qoʻshish", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni ayirish", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni ayirish", "Misol va masalalar ishlash"], ["Ikki xonali sonlarni ayirish", "Misol va masalalar ishlash"], ["Qoʻshish bilan ayirish orasidagi bog’lanish", "Misol va masalalar ishlash"], ["Qoʻshish bilan ayirish orasidagi bog’lanish", "Misol va masalalar ishlash"], ["Ko’p komponentli qo’shish", "Misol va masalalar ishlash"], ["Qo’shishning guruhlash xossasi", "Misol va masalalar ishlash"], ["Tarkibli ifodalar", "Misol va masalalar ishlash"]], "tab": [["Vaqt. Hafta", "31-33-bet"], ["Yil fasllari", "34-37-bet"], ["Tabiat qishga qanday tayyorlanadi?", "38-40-bet"], ["Qish", "41-43-bet"], ["Suvning holatlari", "44-46-bet"], ["Tabiat hodisalari", "47-49-bet"], ["Nazorat ishi", "Takrorlash"]], "tex": [["Xonqizi", "Mavzuni o'rganish"], ["Kashtandan o‘yinchoqlar yasash", "Mavzuni o'rganish"], ["Qirqib yelimlaymiz", "Mavzuni o'rganish"], ["Yangi yil archasi (konus, plastilin)", "Mavzuni o'rganish"], ["Bulutcha (qog‘oz va paxta applikatsiyasi)", "Mavzuni o'rganish"], ["Baliqchalar (rangli qog‘oz)", "Mavzuni o'rganish"], ["Rang-barang uycha (rangli qog‘oz)", "Mavzuni o'rganish"]], "tas": [["Olma (olma rasmini chizamiz)", "Mavzuni o'rganish"], ["Qor parchasi", "Mavzuni o'rganish"], ["Qor parchalari paradi", "Mavzuni o'rganish"], ["Qishki archa", "Mavzuni o'rganish"], ["Takrorlash", "Mavzuni o'rganish"], ["Vatan himoyachilari", "Mavzuni o'rganish"], ["O‘rmon jonivorlari. Quyoncha", "Mavzuni o'rganish"]], "mus": [["Musiqiy asboblar", "22-25-bet"], ["O‘zbekiston bayrog‘i", "26-27-bet"], ["Cholg‘u asboblarining guruhlari", "28-29-bet"], ["ABC", "30-31-bet"], ["Yog‘ochli puflama cholg‘u asboblari", "32-33-bet"], ["Alifbo", "34-35-bet"], ["Takrorlash", "Takrorlash"]], "jis": [["Harakatli o'yinlar. “Poyezd”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o’yinlar. “Bo‘sh o‘rin”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o’yinlar. Anjomlar bilan estafetalar", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o’yinlar. “Kim uzoqqa uloqtiradi”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o’yinlar. “Quvlashmachoq”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o'yinlar. “O’z raqibingni top!”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o'yinlar. “Hamma tezda o‘z joyiga”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"]], "inf": [["Avval – keyin", "Mavzuni o'rganish"], ["Oldin – keyin", "Mavzuni o'rganish"], ["Bo‘lgandi – aylandi", "Mavzuni o'rganish"], ["Ko‘tarilish bo‘yicha, tushish bo‘yicha", "Mavzuni o'rganish"], ["Ketma-ketlik", "Mavzuni o'rganish"], ["Tabiatdagi qaytarilib turuvchi voqea-hodisalar", "Mavzuni o'rganish"], ["Kichik loyiha", "Mavzuni o'rganish"]], "tar": [["So‘zlashish odobi", "Mavzuni o'rganish"], ["So‘zlashish odobi", "Mavzuni o'rganish"], ["O‘zaro yordam", "Mavzuni o'rganish"], ["O‘zaro yordam", "Mavzuni o'rganish"], ["Minnatdorlik", "Mavzuni o'rganish"], ["Minnatdorlik", "Mavzuni o'rganish"], ["Mustahkamlash", "Takrorlash"]]} };
module.exports.LESSONS['3-B'] = {"ona": [["O‘tilganlarni mustahkamlash", "takrorlash"], ["Gapning bosh bo‘laklari", "7-mashq."], ["Gapning bosh bo‘laklari", "11-mashq."], ["Gapda eganing qo‘llanilishi", "16-mashq."], ["Gapda kesimning qo‘llanilishi", "20-mashq."], ["Ijodkorlik soati. Loyiha ishi", "22-mashq."], ["Gapning ikkinchi darajali bo‘laklari", "29-mashq."], ["Gapning ikkinchi darajali bo‘laklari", "33-mashq."], ["Gapning ikkinchi darajali bo‘laklarini so‘roqlar yordamida aniqlash", "37-mashq."], ["Ijodkorlik soati. Loyiha ishi", "39-mashq."], ["1-nazorat ishi", "takrorlash"], ["Gapda so‘zlarning bog‘lanishi", "45-mashq."], ["Gapda so‘zlarning bog‘lanishi", "49-mashq."], ["So‘z tarkibi. Asos va asosdosh so‘zlar", "54-mashq."], ["So‘z tarkibi. Asos va asosdosh so‘zlar", "59-mashq."], ["So‘z tarkibi. Asos va asosdosh so‘zlar", "64-mashq."], ["So‘z yasovchi qo‘shimchalar", "70-mashq."], ["So‘z yasovchi qo‘shimchalar", "74-mashq."], ["So‘z yasovchi qo‘shimchalar", "78-mashq."], ["Ijodkorlik soati. Loyiha ishi", "81-mashq."], ["2-nazorat ishi", "takrorlash"], ["So‘zlarni o‘zaro bog‘lovchi qo‘shimchalar", "86-mashq."], ["So‘zlarni o‘zaro bog‘lovchi qo‘shimchalar mavzusini mustahkamlash", "89-mashq."], ["So‘zlarni o‘zaro bog‘lovchi qo‘shimchalar mavzusini mustahkamlash.", "93-mashq."], ["So‘zlarni o‘zaro bog‘lovchi qo‘shimchalar mavzusini mustahkamlash.", "98-mashq."], ["Ijodkorlik soati. Loyiha ishi", "100-mashq."], ["3-nazorat ishi", "takrorlash"], ["Xatolar ustida ishlash", "takrorlash"]], "tab": [["Sutemizuvchilar", "34-37-betlar"], ["Bakteriyalar", "38-41-betlar"], ["O‘zbekistonning hayvonot dunyosi.", "42-47-betlar"], ["O‘tilganlarni takrorlash", "Takrorlash"], ["O‘simliklar olamining xilma-xilligi.", "48-51-betlar"], ["BSB-2 (50 ball)", "Takrorlash"], ["BSB tahlil", "Takrorlash"], ["Daraxtlar, butalar va o‘tlar", "52-55-betlar"], ["CHSB-2 (40 ball)", "Takrorlash"], ["CHSB tahlil", "Takrorlash"], ["CHSB tahlil", "Takrorlash"]], "tar": [["Tenglik nima?", "26-29-betlar"], ["Kamsitish nima?", "30-33-betlar"], ["Kamsitish nima?", "30-33-betlar"], ["Sinfdagi muhit", "34-39-betlar"], ["Sinfdagi muhit", "34-39-betlar"], ["2-nazorat ishi", "Takrorlash"], ["Volontyorlik", "40-43-betlar"]], "tas": [["Ornament", "26-27-betlar"], ["Tabiatda va san’atda simmetriya", "28-31-betlar"], ["Tabiatda va san’atda simmetriya", "28-31-betlar"], ["Ufq chizig‘i", "32-33-betlar"], ["Qishki uychalar", "34-35-betlar"], ["Interyer 2-nazorat ishi", "36-37-betlar"], ["Interyer", "36-37-betlar"]], "tex": [["Gullar", "24-25-betlar"], ["Ayyor tulki", "26-27-betlar"], ["Mandarin daraxti", "28-29-betlar"], ["Qorbolalar. Asalari", "30-31-betlar"], ["O‘yinchoq yasaymiz", "32-33-betlar"], ["Ramka 2-nazorat ishi", "34-betlar"], ["O‘zingiz yasang", "35-betlar"]], "inf": [["Kompyuter tarmoqlari", "savollarga javob berish"], ["Axborotni kodlash", "savollarga javob berish"], ["Axborotni shifrlash", "savollarga javob berish"], ["Tarmoqda axborot uzatish", "savollarga javob berish"], ["Tarmoqda xavfsizlik", "savollarga javob berish"], ["2-nazorat ishi", "takrorlash"], ["“Axborotni himoya qilish - xavfsizlikning kaliti” loyihasi", "savollarga javob berish"]], "jis": [["Harakatli o‘yinlar. “Uzatdingmi, o‘tir”.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Futbol. To‘psiz va to‘p bilan harakatlanish maxsus mashqlar.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Futbol. To‘pni oyoq ichki va tashqi qismida olib yurish.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Futbol. To‘siqlar orasidan to‘pni olib yurish mashqlari.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Futbol. Oyoq yuzasining ichki, pastki (tovon) qismlari bilan to‘pni to‘xtatish texnik usullarini bajarish.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Futbol. Soddalashtirilgan ikki taraflama o‘yin.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["3-nazorat ishi. Futbol", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o‘yinlar. “Kun va tun”", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o‘yinlar. “Bo‘ron”.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o‘yinlar. “To‘p bilan estafetalar”.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o‘yinlar. “To‘pni savatga tashla” harakatli o‘yinlar.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o‘yinlar. “Kamalak”.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["Harakatli o‘yinlar. “Otishma”.", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"], ["4-nazorat ishi. Harakatli o'yinlar (yengil atletika elementlari asosida)", "Amaliy mashqlar bajarish va darsda o’rganilgan sport mashqlari ustida ishlash"]], "mat": [["Yigʻindini songa boʻlish", "4-bet"], ["Yigʻindini songa boʻlish", "Misol va masalalar ishlash"], ["Ikki xonali sonni bir xonali songa boʻlish", "7-bet"], ["Qoldiq", "10-bet"], ["Qoldiq boʻlish", "13-bet"], ["Burchakli bo’lish", "16-bet"], ["Burchakli bo’lish", "19-bet"], ["Burchakli bo’lish", "22-bet"], ["Burchakli bo’lish", "25-bet"], ["Koʻp xonali sonlarni qoldiqli boʻlish", "28-bet"], ["O’rtasida nol raqami bor sonlarni bo’lish.", "31-bet"], ["Nol bilan tugagan sonlarni bo’lish", "34-bet"], ["Yaxlit sonlarni boʻlish", "37-bet"], ["Boʻlishning geometrik ma’nosi", "40-bet"], ["Boʻlishning geometrik ma’nosi", "43-bet"], ["3-nazorat ishi", "Takrorlash"], ["Xatolar ustida ishlash/Loyiha", "Takrorlash"], ["Ikki xonali sonni ikki xonali songa burchakli boʻlish", "48-bet"], ["Ikki xonali songa burchakli boʻlish", "51-bet"], ["Uch xonali songa burchakli boʻlish", "54-bet"], ["Uch xonali songa burchakli boʻlish", "57-bet"], ["Uch xonali songa burchakli boʻlish/Sonlarni bo’lish", "60-bet"], ["Boʻluvchilar va karrali", "63-bet"], ["Amaliy topshiriqlar", "66-bet"], ["Amaliy topshiriqlar", "69-bet"], ["Kesmani teng bo’laklarga bo’lish", "72-bet"], ["Toʻgʻri toʻrtburchak perimetri", "75-bet"], ["Muntazam shaklning perimetri", "78-bet"], ["Nostandart shaklning perimetri", "81-bet"], ["Yuzaning xossalari", "84-bet"], ["Yuzani topishning nostandart usullari", "87-bet"], ["Nostandart shakllarning yuzi", "90-bet"], ["4-nazorat ishi", "Takrorlash"]], "mus": [["Musiqiy meros", "22-25-betlar"], ["Musiqiy meros", "26-27-betlar"], ["Bremen mashoqlari", "26-27-betlar"], ["Ovoz", "28-31-betlar"], ["Ovoz", "28-31-betlar"], ["2-Nazorat ishi", "Takrorlash"], ["Jingle bells. Oppoq qish-ey, oppoq qish", "32-33-betlar"]]};

/* 3-B: Jismoniy tarbiya fayli 14 ta mavzu (haftada 2 soat): 1-yarmi Jismoniy tarbiya, 2-yarmi Atletik klub */
module.exports.LESSONS['3-B'].atl = module.exports.LESSONS['3-B'].jis.slice(7);
module.exports.LESSONS['3-B'].jis = module.exports.LESSONS['3-B'].jis.slice(0, 7);
