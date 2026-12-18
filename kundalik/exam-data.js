/* Universitetga kirish imtihoni: savollar banki (har fanda 10 ta savol) va yo'nalishlar.
   Savol: [matn, [variantlar], to'g'ri variant indeksi]. Imtihonda 2 ta fan beriladi: 2 x 10 savol, har savol 10 ball, natija = ikki fan o'rtachasi (0..100) */
const BANK = {
  'Matematika': [
    ['12 · 12 nechaga teng?', ['124', '144', '122', '132'], 1],
    ['x + 7 = 19 tenglamada x nechaga teng?', ['10', '11', '12', '26'], 2],
    ['Kvadratning tomoni 6 sm. Yuzi nechaga teng?', ['24 sm²', '12 sm²', '36 sm²', '30 sm²'], 2],
    ['√169 nechaga teng?', ['11', '12', '14', '13'], 3],
    ['2³ + 3² nechaga teng?', ['15', '17', '13', '12'], 1],
    ['Uchburchak ichki burchaklari yig‘indisi necha gradus?', ['90°', '270°', '180°', '360°'], 2],
    ['Sonning 25 foizi 40 ga teng. Shu son nechaga teng?', ['10', '100', '160', '80'], 2],
    ['Tenglama: 3x − 5 = 16. x nechaga teng?', ['5', '6', '7', '8'], 2],
    ['Radiusi 5 sm bo‘lgan doira diametri nechaga teng?', ['5 sm', '10 sm', '15 sm', '25 sm'], 1],
    ['(−4) · (−3) nechaga teng?', ['−12', '−7', '7', '12'], 3]
  ],
  'Ona tili': [
    ['Qaysi so‘z ot turkumiga kiradi?', ['yugurmoq', 'kitob', 'chiroyli', 'tez'], 1],
    ['«Yaxshi» so‘zining zid ma’noli so‘zi qaysi?', ['go‘zal', 'yomon', 'katta', 'ulug‘'], 1],
    ['O‘zbek alifbosida nechta harf bor (lotin yozuvi)?', ['26', '29', '30', '32'], 2],
    ['Qaysi gapda kesim bor?', ['Qizil olma', 'Bahor keldi', 'Katta uy', 'Yashil barg'], 1],
    ['«Kitoblar» so‘zi qaysi son shaklida?', ['birlik', 'ko‘plik', 'juft', 'jamlik'], 1],
    ['Qaysi so‘z sifat turkumiga kiradi?', ['yozmoq', 'daftar', 'baland', 'biz'], 2],
    ['«Alisher Navoiy» qaysi asrda yashagan?', ['XII asr', 'XV asr', 'XIX asr', 'X asr'], 1],
    ['Qaysi so‘z uch bo‘g‘inli?', ['maktab', 'kitoblar', 'qalam', 'ona'], 1],
    ['Tinish belgisi qaysi gap oxiriga qo‘yiladi: «Bugun havo qanday»', ['.', '!', '?', ','], 2],
    ['«Ko‘z» so‘zi nechta bo‘g‘indan iborat?', ['1', '2', '3', '4'], 0]
  ],
  'Fizika': [
    ['Kuch birligi qaysi?', ['Joul', 'Nyuton', 'Vatt', 'Paskal'], 1],
    ['Yorug‘likning vakuumdagi tezligi taxminan qancha?', ['300 000 km/s', '3 000 km/s', '30 000 km/s', '300 km/s'], 0],
    ['Tezlik = ?', ['yo‘l · vaqt', 'yo‘l / vaqt', 'vaqt / yo‘l', 'yo‘l + vaqt'], 1],
    ['Suvning qaynash harorati normal bosimda necha °C?', ['50', '90', '100', '120'], 2],
    ['Elektr toki kuchi qaysi birlikda o‘lchanadi?', ['Volt', 'Amper', 'Om', 'Vatt'], 1],
    ['Og‘irlik kuchi formulasi qaysi?', ['F = m·g', 'F = m/g', 'F = g/m', 'F = m + g'], 0],
    ['Ovoz qaysi muhitda tarqalmaydi?', ['havo', 'suv', 'vakuum', 'po‘lat'], 2],
    ['Quvvat birligi qaysi?', ['Nyuton', 'Vatt', 'Kelvin', 'Metr'], 1],
    ['Om qonuni: I = ?', ['U · R', 'U / R', 'R / U', 'U + R'], 1],
    ['Energiyaning saqlanish qonuniga ko‘ra energiya...', ['yo‘qoladi', 'yo‘qdan paydo bo‘ladi', 'bir turdan boshqasiga o‘tadi', 'doim kamayadi'], 2]
  ],
  'Kimyo': [
    ['Suvning kimyoviy formulasi qaysi?', ['CO₂', 'H₂O', 'O₂', 'NaCl'], 1],
    ['Osh tuzining formulasi qaysi?', ['NaCl', 'KCl', 'CaCO₃', 'HCl'], 0],
    ['Kislorodning kimyoviy belgisi qaysi?', ['K', 'O', 'Ox', 'Os'], 1],
    ['pH = 7 bo‘lgan eritma qanday muhitga ega?', ['kislotali', 'ishqoriy', 'neytral', 'tuzli'], 2],
    ['Davriy jadvalni kim yaratgan?', ['Nyuton', 'Mendeleyev', 'Eynshteyn', 'Lomonosov'], 1],
    ['Eng yengil gaz qaysi?', ['kislorod', 'azot', 'vodorod', 'geliy'], 2],
    ['CO₂ gazi qanday nomlanadi?', ['uglerod oksidi (II)', 'karbonat angidrid', 'metan', 'ammiak'], 1],
    ['Temirning kimyoviy belgisi qaysi?', ['Fe', 'Ti', 'Tm', 'F'], 0],
    ['Kislotali eritmada lakmus qanday rangga kiradi?', ['ko‘k', 'qizil', 'yashil', 'rangsiz'], 1],
    ['Atom yadrosi qaysi zarralardan tuzilgan?', ['elektron va proton', 'proton va neytron', 'faqat elektron', 'neytron va elektron'], 1]
  ],
  'Biologiya': [
    ['Hujayraning «energiya stansiyasi» qaysi organoid?', ['yadro', 'mitoxondriya', 'ribosoma', 'vakuola'], 1],
    ['O‘simliklar fotosintezda qaysi gazni yutadi?', ['kislorod', 'azot', 'karbonat angidrid', 'vodorod'], 2],
    ['Inson yuragi necha kamerali?', ['2', '3', '4', '5'], 2],
    ['Qon guruhlari qaysi tizim bo‘yicha ajratiladi?', ['ABO', 'XYZ', 'DNK', 'RNK'], 0],
    ['Irsiyat axborotini saqlovchi molekula qaysi?', ['DNK', 'glyukoza', 'oqsil', 'yog‘'], 0],
    ['Qaysi organ qonni filtrlaydi va siydik hosil qiladi?', ['jigar', 'buyrak', 'o‘pka', 'oshqozon'], 1],
    ['Sutemizuvchilarga qaysi hayvon kiradi?', ['akula', 'delfin', 'qurbaqa', 'timsoh'], 1],
    ['Gemoglobin qonda qanday vazifani bajaradi?', ['kislorod tashiydi', 'qonni ivitadi', 'ovqatni hazm qiladi', 'infeksiyani yo‘qotadi'], 0],
    ['Inson tanasida nechta xromosoma bor (jinsiy hujayradan tashqari)?', ['23', '44', '46', '48'], 2],
    ['Vitamin C yetishmasa qaysi kasallik kelib chiqadi?', ['raxit', 'singa (tsinga)', 'ko‘rolmaslik', 'kamqonlik'], 1]
  ],
  'Tarix': [
    ['Amir Temur qachon tug‘ilgan?', ['1336-yil', '1405-yil', '1500-yil', '1220-yil'], 0],
    ['O‘zbekiston mustaqilligi qachon e’lon qilingan?', ['1990-yil', '1991-yil 31-avgust', '1992-yil', '1989-yil'], 1],
    ['Mirzo Ulug‘bek nima bilan mashhur?', ['astronom va hukmdor', 'sarkarda', 'shoir', 'shifokor'], 0],
    ['Buyuk ipak yo‘li qaysi mintaqalarni bog‘lagan?', ['Sharq va G‘arbni', 'faqat Afrikani', 'faqat Amerikani', 'Shimoliy qutbni'], 0],
    ['Zahiriddin Muhammad Bobur asos solgan davlat qaysi?', ['Boburiylar saltanati', 'Usmonlilar', 'Safaviylar', 'Xorazmshohlar'], 0],
    ['«Avesto» qaysi din kitobi?', ['islom', 'zardushtiylik', 'buddizm', 'nasroniylik'], 1],
    ['Ikkinchi jahon urushi qachon boshlangan?', ['1914-yil', '1939-yil', '1945-yil', '1941-yil'], 1],
    ['Samarqand qaysi davlatning poytaxti bo‘lgan (Amir Temur davrida)?', ['Temuriylar davlati', 'Rim', 'Xitoy', 'Misr'], 0],
    ['Al-Xorazmiy qaysi fanga katta hissa qo‘shgan?', ['algebra', 'rassomlik', 'harbiy san’at', 'musiqa'], 0],
    ['O‘zbekiston Konstitutsiyasi qachon qabul qilingan?', ['1991-yil', '1992-yil 8-dekabr', '1995-yil', '2000-yil'], 1]
  ],
  'Ingliz tili': [
    ['«Book» so‘zining tarjimasi?', ['qalam', 'kitob', 'stol', 'eshik'], 1],
    ['Choose the correct form: She ___ a student.', ['am', 'is', 'are', 'be'], 1],
    ['«Thank you» nima degani?', ['xayr', 'iltimos', 'rahmat', 'kechirasiz'], 2],
    ['Past Simple: «go» → ?', ['goed', 'went', 'gone', 'going'], 1],
    ['The opposite of «hot» is...', ['warm', 'cold', 'big', 'fast'], 1],
    ['How many days are there in a week?', ['five', 'six', 'seven', 'eight'], 2],
    ['Choose the plural of «child».', ['childs', 'childes', 'children', 'childrens'], 2],
    ['I ___ breakfast every morning.', ['has', 'have', 'having', 'am have'], 1],
    ['«Beautiful» so‘zi qaysi so‘z turkumi?', ['fe’l', 'sifat', 'ot', 'ravish'], 1],
    ['Choose: There ___ two books on the table.', ['is', 'am', 'are', 'be'], 2]
  ],
  'Informatika': [
    ['Kompyuterning «miyasi» qaysi qurilma?', ['monitor', 'protsessor', 'sichqoncha', 'klaviatura'], 1],
    ['1 bayt necha bitga teng?', ['2', '4', '8', '16'], 2],
    ['Qaysi dastur matn tahrirlash uchun?', ['Word', 'Chrome', 'Winrar', 'Skype'], 0],
    ['Internet brauzeriga misol qaysi?', ['Excel', 'Firefox', 'Paint', 'Notepad'], 1],
    ['Ikkilik sanoq tizimida 101 soni o‘nlik tizimda nechaga teng?', ['3', '4', '5', '6'], 2],
    ['Qaysi qurilma chiqarish qurilmasi?', ['printer', 'klaviatura', 'skaner', 'mikrofon'], 0],
    ['Kompyuter virusiga qarshi dastur nima deyiladi?', ['arxivator', 'antivirus', 'brauzer', 'drayver'], 1],
    ['Fayl kengaytmasi .txt qanday fayl?', ['rasm', 'matn', 'video', 'audio'], 1],
    ['Algoritm nima?', ['qurilma', 'amallar ketma-ketligi', 'dastur nomi', 'virus'], 1],
    ['RAM nima?', ['doimiy xotira', 'operativ xotira', 'monitor', 'tarmoq kartasi'], 1]
  ],
  'Huquq asoslari': [
    ['Davlatning asosiy qonuni qaysi?', ['Fuqarolik kodeksi', 'Konstitutsiya', 'Mehnat kodeksi', 'Jinoyat kodeksi'], 1],
    ['O‘zbekistonda fuqarolik necha yoshdan to‘liq muomala layoqati bilan boshlanadi?', ['16', '18', '21', '14'], 1],
    ['Sud qaysi hokimiyat tarmog‘iga kiradi?', ['qonun chiqaruvchi', 'ijro etuvchi', 'sud', 'matbuot'], 2],
    ['Qonunni buzgan shaxs javobgarlikka tortilishi qanday nomlanadi?', ['huquqiy javobgarlik', 'imtiyoz', 'saylov', 'shartnoma'], 0],
    ['Shartnoma nima?', ['tomonlar kelishuvi', 'sud qarori', 'qonun loyihasi', 'jarima'], 0],
    ['Konstitutsiya bo‘yicha O‘zbekiston qanday davlat?', ['suveren, demokratik huquqiy davlat', 'monarxiya', 'federatsiya', 'protektorat'], 0],
    ['Qaysi huquq fuqaroning siyosiy huquqi?', ['saylash va saylanish', 'mulkka egalik', 'ta’lim olish', 'dam olish'], 0],
    ['Advokat kim?', ['sud raisi', 'huquqiy himoyachi', 'prokuror', 'notarius'], 1],
    ['Jinoyat qaysi kodeksda ko‘rsatiladi?', ['Oila kodeksi', 'Jinoyat kodeksi', 'Yer kodeksi', 'Soliq kodeksi'], 1],
    ['Notarius nima bilan shug‘ullanadi?', ['hujjatlarni tasdiqlaydi', 'jinoyatchini ushlaydi', 'qonun chiqaradi', 'sud hukmini chiqaradi'], 0]
  ]
};
/* Yo'nalishlar: track = ped (o'qituvchilik) | med (tibbiyot) | law (yuridik); yil = o'qish muddati; sub = imtihon fanlari */
const TRACKS = { ped: 'O‘qituvchilik (pedagogika)', med: 'Tibbiyot', law: 'Yuridik' };
const DIRS = [
  { id: 'ped-mat', track: 'ped', name: 'Matematika o‘qituvchisi', years: 4, sub: ['Matematika', 'Ona tili'] },
  { id: 'ped-fiz', track: 'ped', name: 'Fizika o‘qituvchisi', years: 4, sub: ['Fizika', 'Matematika'] },
  { id: 'ped-kim', track: 'ped', name: 'Kimyo o‘qituvchisi', years: 4, sub: ['Kimyo', 'Biologiya'] },
  { id: 'ped-bio', track: 'ped', name: 'Biologiya o‘qituvchisi', years: 4, sub: ['Biologiya', 'Kimyo'] },
  { id: 'ped-ona', track: 'ped', name: 'Ona tili va adabiyot o‘qituvchisi', years: 4, sub: ['Ona tili', 'Tarix'] },
  { id: 'ped-ing', track: 'ped', name: 'Ingliz tili o‘qituvchisi', years: 4, sub: ['Ingliz tili', 'Ona tili'] },
  { id: 'ped-tar', track: 'ped', name: 'Tarix o‘qituvchisi', years: 4, sub: ['Tarix', 'Ona tili'] },
  { id: 'ped-inf', track: 'ped', name: 'Informatika o‘qituvchisi', years: 4, sub: ['Informatika', 'Matematika'] },
  { id: 'med-ham', track: 'med', name: 'Hamshiralik ishi (hamshira)', years: 3, sub: ['Biologiya', 'Kimyo'] },
  { id: 'med-dav', track: 'med', name: 'Davolash ishi (vrach)', years: 6, sub: ['Biologiya', 'Kimyo'] },
  { id: 'med-ped', track: 'med', name: 'Pediatriya (bolalar vrachi)', years: 6, sub: ['Biologiya', 'Kimyo'] },
  { id: 'med-sto', track: 'med', name: 'Stomatologiya (tish vrachi)', years: 5, sub: ['Biologiya', 'Kimyo'] },
  { id: 'med-far', track: 'med', name: 'Farmatsiya (dorishunos)', years: 5, sub: ['Kimyo', 'Biologiya'] },
  { id: 'law-huq', track: 'law', name: 'Huquqshunoslik (yurist)', years: 4, sub: ['Huquq asoslari', 'Tarix'] },
  { id: 'law-xal', track: 'law', name: 'Xalqaro huquq', years: 4, sub: ['Huquq asoslari', 'Ingliz tili'] }
];

/* Imtihon (qiyin) darajasi: har fandan 10 ta. Har bir yozuv: [savol, TO'G'RI javob, xato1, xato2, xato3].
   Imtihonlarda (sertifikat, abituriyent, bitiruv, fan imtihoni) avval shu savollar beriladi. */
const HARD_SRC = {
  'Matematika': [
    ['2x² − 8 = 0 tenglamaning ildizlari yig‘indisi nechaga teng?', '0', '4', '−4', '8'],
    ['log₂ 32 + log₃ 9 nechaga teng?', '7', '5', '9', '11'],
    ['Tomonlari 6, 8 va 10 sm bo‘lgan uchburchakning yuzi necha sm²?', '24', '30', '48', '40'],
    ['f(x) = 3x² − 5x + 2 funksiyaning x = 2 dagi qiymati nechaga teng?', '4', '6', '8', '2'],
    ['Arifmetik progressiyada a₁ = 3, d = 4. a₁₀ nechaga teng?', '39', '43', '36', '40'],
    ['sin 30° + cos 60° nechaga teng?', '1', '1/2', '√3', '0'],
    ['Radiusi 5 sm bo‘lgan aylana uzunligi qancha (π = 3,14)?', '31,4 sm', '15,7 sm', '78,5 sm', '62,8 sm'],
    ['Geometrik progressiyada b₁ = 2, q = 3. Dastlabki 4 hadining yig‘indisi nechaga teng?', '80', '54', '62', '78'],
    ['(x + 3)(x − 3) ifoda nimaga teng?', 'x² − 9', 'x² + 9', 'x² − 6x + 9', 'x² + 6x + 9'],
    ['Tanga ikki marta tashlanganda kamida bir marta gerb tushish ehtimolligi qancha?', '3/4', '1/2', '1/4', '2/3']
  ],
  'Ona tili': [
    ['Ot yasovchi «-chi» qo‘shimchasi bilan yasalgan so‘zni toping.', 'ishchi', 'bilimdon', 'paxtakor', 'ishonch'],
    ['«Ular kitob o‘qishdi» gapida ega qaysi so‘z?', 'Ular', 'kitob', 'o‘qishdi', 'Gapda ega yo‘q'],
    ['Qaysi qatorda barcha so‘zlar ot turkumiga kiradi?', 'kitob, daraxt, tong', 'yaxshi, katta, baland', 'o‘qimoq, yozmoq, kelmoq', 'men, sen, u'],
    ['Shaxs-son qo‘shimchasi qaysi so‘zda bor?', 'keldim', 'kelish', 'kelgan', 'kelmoq'],
    ['Ega va kesim orasiga tire qachon qo‘yiladi?', 'Ikkalasi ot bilan ifodalanib, bog‘lama bo‘lmaganda', 'Ega fe’l bilan ifodalanganda', 'Kesim sifat bo‘lganda', 'Har doim'],
    ['«Bahor keldi, daraxtlar gulladi.» Bu qanday gap?', 'Bog‘lovchisiz qo‘shma gap', 'Sodda gap', 'Ergash gapli qo‘shma gap', 'Bog‘lovchili qo‘shma gap'],
    ['Qaysi birikmada so‘z ko‘chma ma’noda qo‘llangan?', 'qo‘li gul usta', 'qo‘l yuvdi', 'tosh og‘ir', 'suv sovuq'],
    ['Antonim (zid ma’noli) juftlikni toping.', 'keng — tor', 'katta — ulkan', 'yaxshi — durust', 'uy — xona'],
    ['Qaysi so‘zga qo‘shimcha qo‘shilganda undosh almashadi?', 'quloq → qulog‘i', 'ko‘z → ko‘zi', 'til → tili', 'gul → guli'],
    ['Qaysi biri frazeologik birikma?', 'og‘zi qulog‘ida', 'yo‘lga chiqdi', 'kitob o‘qidi', 'suv ichdi']
  ],
  'Fizika': [
    ['Tezlik 72 km/soat. Bu necha m/s?', '20 m/s', '72 m/s', '7,2 m/s', '36 m/s'],
    ['Jism tinch holatdan 10 m/s² tezlanish bilan 4 s harakatlandi. Tezligi qancha?', '40 m/s', '14 m/s', '25 m/s', '2,5 m/s'],
    ['Kuchlanish 12 V, qarshilik 4 Ω. Tok kuchi nechaga teng?', '3 A', '48 A', '8 A', '0,33 A'],
    ['Massasi 2 kg jism 5 m balandlikda (g = 10 m/s²). Potensial energiyasi?', '100 J', '10 J', '50 J', '20 J'],
    ['Yorug‘likning vakuumdagi tezligi taxminan qancha?', '3·10⁸ m/s', '3·10⁶ m/s', '3·10⁵ m/s', '340 m/s'],
    ['Nyutonning ikkinchi qonuni formulasi qaysi?', 'F = ma', 'F = mv', 'F = m/a', 'F = a/m'],
    ['Parallel ulangan ikkita 6 Ω rezistorning umumiy qarshiligi?', '3 Ω', '12 Ω', '6 Ω', '36 Ω'],
    ['Bosim formulasi qaysi?', 'p = F/S', 'p = F·S', 'p = S/F', 'p = m·S'],
    ['Qaysi hodisa yorug‘likning sinishiga misol?', 'Suvga tushirilgan qalamning sinib ko‘rinishi', 'Quyosh tutilishi', 'Tovushning aks sadosi', 'Magnitning tortishi'],
    ['Jism erkin tushganda (g = 10 m/s², havo qarshiligisiz) 2 s da bosib o‘tgan yo‘li?', '20 m', '10 m', '40 m', '5 m']
  ],
  'Kimyo': [
    ['NaCl qanday bog‘lanishli birikma?', 'Ion bog‘lanishli', 'Kovalent qutbsiz', 'Metall bog‘lanishli', 'Vodorod bog‘lanishli'],
    ['H₂SO₄ ning molyar massasi qancha (H = 1, S = 32, O = 16)?', '98 g/mol', '96 g/mol', '64 g/mol', '100 g/mol'],
    ['Qaysi modda kislota?', 'HCl', 'NaOH', 'NaCl', 'CaO'],
    ['pH = 2 bo‘lgan eritmaning muhiti qanday?', 'Kuchli kislotali', 'Neytral', 'Ishqoriy', 'Kuchsiz ishqoriy'],
    ['2H₂ + O₂ → 2H₂O reaksiyasi qaysi turga kiradi?', 'Birikish', 'Parchalanish', 'Almashinish', 'O‘rin olish'],
    ['Natriy (Na) qaysi guruh elementi?', 'I guruh (ishqoriy metall)', 'II guruh', 'VII guruh (galogen)', 'VIII guruh (inert gaz)'],
    ['1 mol har qanday gaz normal sharoitda necha litr hajm egallaydi?', '22,4 l', '11,2 l', '44,8 l', '1 l'],
    ['Uglerodning allotropik shakllari qaysilar?', 'Olmos va grafit', 'Kislorod va ozon', 'Suv va muz', 'Temir va po‘lat'],
    ['Quyidagilardan qaysi metall suv bilan eng shiddatli reaksiyaga kirishadi?', 'Kaliy', 'Mis', 'Oltin', 'Temir'],
    ['FeCl₃ da temirning valentligi nechaga teng?', 'III', 'II', 'I', 'IV']
  ],
  'Biologiya': [
    ['Fotosintez qaysi organoidda boradi?', 'Xloroplast', 'Mitoxondriya', 'Ribosoma', 'Yadro'],
    ['Odam qonida kislorodni tashuvchi modda qaysi?', 'Gemoglobin', 'Insulin', 'Fibrinogen', 'Lizotsim'],
    ['DNK da nechta tur azotli asos bor?', '4', '2', '3', '5'],
    ['Ota-onaning har biridan bolaga xromosomalarning qanday to‘plami o‘tadi?', 'Bittadan (gaploid) to‘plam', 'Ikkitadan to‘plam', 'Uchtadan to‘plam', 'Hech qanday'],
    ['Mitoz natijasida hosil bo‘lgan hujayralardagi xromosomalar soni qanday bo‘ladi?', 'Ona hujayradagi bilan bir xil', 'Ikki marta kam', 'Ikki marta ko‘p', 'Tasodifiy'],
    ['Oziq zanjirida produsentlar kimlar?', 'Yashil o‘simliklar', 'O‘txo‘r hayvonlar', 'Yirtqichlar', 'Bakteriyalar-parchalovchilar'],
    ['Insulin qaysi bez tomonidan ishlab chiqariladi?', 'Me’da osti bezi', 'Qalqonsimon bez', 'Jigar', 'Buyrak usti bezi'],
    ['Odam yuragida nechta kamera bor?', '4', '2', '3', '5'],
    ['Qaysi vitamin yetishmasligi raxitga olib keladi?', 'D', 'C', 'A', 'B₁₂'],
    ['Tabiiy tanlanish orqali evolyutsiya nazariyasini ilgari surgan olim kim?', 'Charlz Darvin', 'Gregor Mendel', 'Lui Paster', 'Karl Linney']
  ],
  'Tarix': [
    ['Amir Temur qachon tug‘ilgan?', '1336-yil', '1370-yil', '1405-yil', '1220-yil'],
    ['Mirzo Ulug‘bek rasadxonasi qaysi shaharda qurilgan?', 'Samarqand', 'Buxoro', 'Xiva', 'Toshkent'],
    ['O‘zbekiston Respublikasi Konstitutsiyasi qachon qabul qilingan?', '1992-yil 8-dekabr', '1991-yil 1-sentabr', '1995-yil 8-dekabr', '1993-yil 8-dekabr'],
    ['Buyuk Ipak yo‘li qaysi qit’alarni bog‘lagan?', 'Osiyo va Yevropani', 'Amerika va Afrikani', 'Avstraliya va Osiyoni', 'Afrika va Antarktidani'],
    ['«Al-jabr» asarining muallifi kim?', 'Muhammad al-Xorazmiy', 'Ibn Sino', 'Beruniy', 'Farg‘oniy'],
    ['Zahiriddin Muhammad Bobur asos solgan davlat qaysi?', 'Boburiylar (Buyuk Mug‘allar) davlati', 'Temuriylar davlati', 'Shayboniylar davlati', 'Safaviylar davlati'],
    ['Ikkinchi jahon urushi qaysi yilda boshlangan?', '1939', '1941', '1914', '1945'],
    ['Abu Rayhon Beruniy qaysi hududda tug‘ilgan?', 'Xorazm', 'Farg‘ona', 'Termiz', 'Nasaf'],
    ['Birinchi jahon urushi qaysi yillarda bo‘lgan?', '1914–1918', '1939–1945', '1904–1905', '1950–1953'],
    ['«Sohibqiron» unvoni kimga tegishli?', 'Amir Temur', 'Mirzo Ulug‘bek', 'Bobur', 'Shayboniyxon']
  ],
  'Ingliz tili': [
    ['Choose the correct form: She ___ to school every day.', 'goes', 'go', 'going', 'gone'],
    ['I have lived here ___ 2015.', 'since', 'for', 'from', 'during'],
    ['What is the past form of "buy"?', 'bought', 'buyed', 'boughten', 'buy'],
    ['If it rains, we ___ at home.', 'will stay', 'would stay', 'stayed', 'staying'],
    ['He is ___ than his brother.', 'taller', 'tallest', 'more tall', 'tall'],
    ['Which word is a synonym of "big"?', 'large', 'tiny', 'narrow', 'quick'],
    ['The book ___ by millions of people.', 'is read', 'reads', 'is reading', 'read'],
    ['Which sentence is correct?', 'There are two apples on the table.', 'There is two apples on the table.', 'There are an apple on the table.', 'There be two apples on the table.'],
    ['What is the opposite of "ancient"?', 'modern', 'old', 'historic', 'antique'],
    ['I wish I ___ more time.', 'had', 'have', 'will have', 'having']
  ],
  'Informatika': [
    ['1 bayt necha bitga teng?', '8', '4', '16', '10'],
    ['Ikkilik sanoq sistemasidagi 1010 soni o‘nlik sistemada nechaga teng?', '10', '12', '8', '5'],
    ['Quyidagilardan qaysi biri chiqarish qurilmasi?', 'Printer', 'Klaviatura', 'Sichqoncha', 'Skaner'],
    ['Kompyuterning «miyasi» deb qaysi qurilma ataladi?', 'Protsessor', 'Monitor', 'Klaviatura', 'Sovutgich'],
    ['HTML nima?', 'Veb-sahifalarni belgilash tili', 'Dastur kompilyatori', 'Ma’lumotlar bazasi', 'Operatsion tizim'],
    ['Quyidagilardan qaysi biri algoritm xossasi?', 'Aniqlik (tushunarlilik)', 'Tasodifiylik', 'Cheksizlik', 'Yashirinlik'],
    ['Excel da A1:A5 yig‘indisini hisoblash formulasi qaysi?', '=SUM(A1:A5)', '=ADD(A1:A5)', '=PLUS(A1:A5)', '=TOTAL(A1:A5)'],
    ['IP-manzil nima uchun xizmat qiladi?', 'Tarmoqdagi qurilmani aniqlash uchun', 'Ekran yorqinligini sozlash uchun', 'Faylni siqish uchun', 'Tovushni yozish uchun'],
    ['Qaysi fayl kengaytmasi rasmga tegishli?', '.jpg', '.exe', '.mp3', '.docx'],
    ['Eng xavfsiz parol qaysi?', 'Harf, raqam va belgilardan iborat uzun parol', 'Ismingiz', '12345', 'Tug‘ilgan sanangiz']
  ],
  'Huquq asoslari': [
    ['O‘zbekiston Respublikasining eng oliy yuridik kuchga ega qonuni qaysi?', 'Konstitutsiya', 'Fuqarolik kodeksi', 'Mehnat kodeksi', 'Jinoyat kodeksi'],
    ['O‘zbekistonda saylash huquqi necha yoshdan beriladi?', '18', '16', '21', '14'],
    ['Qonun chiqaruvchi hokimiyatni kim amalga oshiradi?', 'Oliy Majlis', 'Prezident', 'Sud', 'Vazirlar Mahkamasi'],
    ['Bola huquqlari to‘g‘risidagi Konvensiyani qaysi tashkilot qabul qilgan?', 'BMT', 'NATO', 'JST', 'OPEK'],
    ['Mehnat shartnomasi kimlar o‘rtasida tuziladi?', 'Xodim va ish beruvchi', 'Ikki xodim', 'Davlat va sud', 'Maktab va ota-ona'],
    ['Jinoiy javobgarlik umumiy qoidaga ko‘ra necha yoshdan boshlanadi?', '16', '14', '18', '12'],
    ['Fuqarolik nima?', 'Shaxsning davlat bilan barqaror huquqiy aloqasi', 'Yashash joyi', 'Millati', 'Kasbi'],
    ['Qonunni bilmaslik javobgarlikdan ...', 'ozod qilmaydi', 'ozod qiladi', 'doim yengillashtiradi', 'bekor qiladi'],
    ['Ta’lim olish huquqi qaysi huquqlar guruhiga kiradi?', 'Ijtimoiy-iqtisodiy', 'Siyosiy', 'Shaxsiy', 'Ekologik'],
    ['Konstitutsiya kuni qaysi sanada nishonlanadi?', '8-dekabr', '1-sentabr', '21-mart', '9-may']
  ]
};
const EASY_N = 10;   // BANK[fan] ning dastlabki 10 tasi oddiy, qolganlari qiyin savollar
for (const k in HARD_SRC) {
  HARD_SRC[k].forEach((r, qi) => {
    const [q, good, ...bad] = r, pos = (qi * 3 + k.length) % 4, o = bad.slice(); o.splice(pos, 0, good);
    if (o.length !== 4 || new Set(o).size !== 4) throw new Error('Qiyin savol xato: ' + k + ' #' + (qi + 1));
    BANK[k].push([q, o, pos]);
  });
}
module.exports = { BANK, TRACKS, DIRS, EASY_N };
