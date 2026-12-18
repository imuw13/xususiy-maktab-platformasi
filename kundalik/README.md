# 📘 Kundalik — maktab elektron kundaligi

Baholar, davomat, dars jadvali, BSB/CHSB, chorak baholari, hujjatlar va hisobotlar. Qo'shimcha kutubxona (`npm install`) **kerak emas**: faqat Node.js 18+ (SQLite uchun Node 22.5+).

## 1. O'rnatish va ishga tushirish

**Telefonda (Termux):**
```
pkg install nodejs unzip
unzip kundalik-v38.zip -d ~
cd ~/kundalik
cp .env.example .env        # keyin .env ni tahrirlang (nano .env)
nohup node server.js >> server.log 2>&1 &
sleep 2 && tail -5 server.log
```
**Kompyuterda:** `cd kundalik && cp .env.example .env && node server.js`

Brauzerda: `http://localhost:3000`. Birinchi ishga tushishda logda direktor (`director`) va katta admin parollari chiqadi. Kirgach o'zgartiring.

## 2. Internetga ochish
```
pkg install openssh
sh ~/kundalik/havola.sh      # https://....lhr.life havolasini beradi (har safar yangi)
```
Doimiy manzil uchun Node.js ishlaydigan hosting yoki VPS kerak. Faqat `https://` havoladan foydalaning.

## 3. Sozlamalar (`.env`)
| O'zgaruvchi | Ma'nosi |
|---|---|
| `PORT` | Server porti (3000) |
| `DATA_DIR` | Ma'lumotlar papkasi (`./data`) |
| `SECRET` / `JWT_SECRET` | Sessiya tokeni va parol shifrlash kaliti. Bo'sh bo'lsa `data/secret.txt` ga yaratiladi |
| `SUPER_LOGIN`, `SUPER_PASSWORD` | Katta admin. Parol bo'sh bo'lsa tasodifiy yaratilib logda chiqadi |
| `ADMIN_PASSWORD` | Birinchi maktab direktorining boshlang'ich paroli |
| `DB_ENGINE` | `json` (standart) yoki `sqlite` |
| `SQLITE_FILE` | SQLite fayli (`data/kundalik.sqlite`) |

## 4. Ma'lumotlar bazasi
- **json** (standart): har maktab alohida fayl (`data/db.json`, `data/s_<id>.json`).
- **sqlite**: `DB_ENGINE=sqlite`. Har bir yozuv (o'quvchi, baho, davomat…) alohida qatorda saqlanadi, faqat o'zgarganlari yoziladi, saqlash bitta tranzaksiyada bajariladi (o'chib qolsa ma'lumot buzilmaydi).
- JSON dan SQLite ga **o'tish**: serverni to'xtating, `.env` da `DB_ENGINE=sqlite` qiling, qayta ishga tushiring. Mavjud JSON fayllar avtomatik ko'chiriladi (fayllar o'chirilmaydi, zaxira bo'lib qoladi).
- **Zaxira:** `cp -r data zaxira-$(date +%F)` (serverni to'xtatmasdan ham bo'ladi, SQLite uchun `.sqlite`, `-wal`, `-shm` fayllarni birga nusxalang).

## 5. Rollar
| Rol | Nima qila oladi |
|---|---|
| Katta admin | Maktablar, to'lov, BSB/CHSB ni barcha maktablarga berish, bosh adminga kelgan xatlar |
| Direktor / zavuch / zamdir | Xodim, sinf, fan, jadval, baholar, Bosh oyna, Hujjatlar, chorak bahosi |
| O'qituvchi | Faqat jadvaldagi o'z sinf va fanlariga baho, mavzu, uy vazifasi, davomat, BSB/CHSB, chorak bahosi |
| O'quvchi / ota-ona | Faqat o'ziga (farzandiga) tegishli baho, jadval, davomat, vazifa, chorak baholari |
| Kutubxonachi, farrosh, qorovul | O'z bo'limlari |

## 6. Asosiy modullar
- **Dars jadvali** — kun, soat, o'qituvchi, tahrir tarixi (jadvaldan chiqqan o'qituvchi sinfni ko'rmaydi).
- **Baholar** — kundalik, BSB (maks. 50), CHSB (maks. 40), chorak bahosi (barcha baholar o'rtachasi: 86%+ → 5, 71%+ → 4, 55%+ → 3, past → 2).
- **Davomat**, **uy vazifalari/mavzular**, **reyting**, **Hisobotnoma**.
- **Hisobotlar:** jurnal, baholar, reyting, chorak baholari kartalarida «⬇ Excel (CSV)» va «🖨 PDF» tugmalari.
- **Hujjatlar:** ma'lumotnoma, sertifikat, diplom, faxriy yorliq, minnatdorchilik xati (chop etish / PDF).
- **Bildirishnomalar:** 🔔 tugmasi (yangi baho, chorak bahosi, imtihon, uy vazifasi, yangilik, vazifa). Ilova ochiq turganda har daqiqa tekshiriladi; brauzer bildirishnomasi ruxsat berilsa chiqadi. *Ilova yopiq paytda keladigan haqiqiy push (VAPID) hozircha yo'q.*
- **Bosh adminga xat** — kirish oynasidan, login qilmasdan.

## 7. Xavfsizlik
- Parollar `scrypt` bilan xeshlanadi; sessiya tokeni HMAC bilan imzolangan, 7 kun amal qiladi.
- Kirishda: bir IP dan 10 daqiqada 10 ta, bir loginga 15 daqiqada 8 ta xato urinishdan keyin blok (IP soxtalashtirilsa ham ishlaydi).
- Barcha javoblarga `X-Frame-Options`, `nosniff`, `Referrer-Policy`; bosh sahifaga `Content-Security-Policy`.
- `data/`, `.env`, `secret.txt` ni hech kimga bermang va hech qayerga yuklamang (`.gitignore` da turibdi).

## 8. Fayl tuzilmasi
```
server.js        API, saqlash (json/sqlite), rollar, hisob-kitob
plan-data.js     mavzu rejalari va savollar banki
public/index.html, style.css, app.js   interfeys
public/sw.js, manifest.webmanifest     ilova sifatida o'rnatish (PWA)
havola.sh        vaqtinchalik internet havola
.env.example     sozlamalar namunasi
```
Tekshirish: `npm run check`.

## 9. Yangilash
1. Serverni to'xtating: `pkill -f "node server.js"`
2. `cp -r ~/kundalik/data ~/zaxira` (ehtiyot uchun)
3. Yangi zipni ustiga oching: `unzip -o kundalik-vXX.zip -d ~` (`data/` va `.env` o'chmaydi)
4. Qayta ishga tushiring.

## 10. Limit, narx va to'lov (katta admin boshqaradi)
- Har bir foydalanuvchi (o'quvchi, o'qituvchi, ota-ona, barcha xodimlar; **katta admindan tashqari**) uchun muddat (limit) bor.
- **Bepul rejim:** birinchi 30 kun (katta admin «Boshqaruv → Narxlar» da kunni o'zgartiradi). Yangilashdan keyin serverni birinchi ishga tushirganingizda mavjud foydalanuvchilarga ham 30 kun beriladi.
- **Narxlar (standart):** 3 oy — 2 000, 6 oy — 3 000, 1 yil — 5 000 so'm. Narxni, telefon raqamini (+998 94 315 21 91) va plastik karta raqamini katta admin o'zgartiradi; ular kirish oynasida hamma ko'radigan qilib chiqadi.
- Muddati tugagan foydalanuvchi kira olmaydi: unga to'lov uchun telefon/karta va narxlar ko'rsatiladi. Muddatga 7 kun qolganda banner chiqadi.
- Muddatni uzaytirish: «Boshqaruv» → foydalanuvchi qatorida «+3 oy / +6 oy / +1 yil» yoki «Ommaviy limit» (butun maktab yoki rol uchun). «Limit tizimi yoqilgan» katakchasini o'chirsangiz muddat tekshirilmaydi.
- To'lov avtomatik emas: pul kartaga/telefonga o'tkaziladi, katta admin muddatni qo'shadi.

## 11. Boshqaruv paneli (katta admin)
Server holati (ishlash vaqti, RAM, javob tezligi, xatolar, baza), barcha foydalanuvchilar (qidiruv, filtr), ularning limiti, login/paroli, telefoni, oxirgi kirgan qurilma modeli, IP va davlat (Cloudflare orqali), kirishlar tarixi, parolni o'zgartirish, bloklash, narxlar va to'lovlar jurnali.
Qurilma modeli brauzer yuborgan ma'lumotdan olinadi: Android Chrome/Samsung Internet uchun to'liq chiqadi, iPhone uchun faqat «iPhone». IP/davlat `cf-connecting-ip` / `cf-ipcountry` sarlavhalaridan (Cloudflare tunnel) olinadi.
**Eslatma:** qurilma va IP yozib borilishi — shaxsiy ma'lumot. Foydalanuvchilarni bu haqda ogohlantiring.

## 12. Vaqtinchalik profil (katta adminga xat yozganlar)
Kirish oynasidan xat yuborgan kishiga avtomatik login/parol beriladi. U shu bilan kirib xatlarini va admin javoblarini ko'radi, yangi xat yoza oladi. Katta admin «Xatlar» bo'limida javob yozadi va «Direktor qilish va maktab ochish» tugmasi bilan unga **direktor** lavozimi beradi (yagona lavozim) va maktabini ochadi; o'sha login/parol bilan u direktor bo'lib kiradi.

## 13. Tezlik
Saqlash 0,6 soniya ichida yig'ilib bir marta yoziladi (to'xtatilganda darhol yoziladi), javoblar va `app.js` siqiladi (gzip), brauzer keshi (ETag) ishlaydi, eski urinishlar ro'yxati tozalanadi, kutilmagan xato serverni to'xtatmaydi.
- **Mening maktabim** (maktab sahifasi): *E'lonlar* (rasm va fayl bilan), *Sinflar* (sinf rahbari, psixolog, o'quvchilar soni), *Odamlar* (qidiruv va filtr), *Profil* (maktab ma'lumotlari, rahbariyat). Direktor/zavuch/zamdir «＋ Oyna» tugmasi bilan yangi oyna qo'shadi va ichiga rasm/fayl/matnli bloklar biriktiradi. Boshqalar faqat ko'radi.
- **Ko'p darajali oynalar (v27):** direktor/zavuch/zamdir «＋ Menyu bo'limi» bilan yuqori menyuga yangi bo'lim (masalan «Ta'lim») qo'shadi, uning ichiga «＋ Ichki oyna» bilan oyna, uning ichiga yana oyna (5 darajagacha) va rasm/fayl/matnli bloklar biriktiradi. Har oyna uchun «Kim ko'radi» (hammaga / xodimlarga / o'quvchi va ota-onaga) tanlanadi. Mening maktabim ichida yangi «Fayllar» oynasi ham bor.
- **Mavjud oynalarni biriktirish (v28):** yaratilgan menyu bo'limi yoki oyna ichiga ilovadagi tayyor oynalarni (Jadval, Baholar, Davomat va h.k.) «Mavjud oynani biriktirish» ro'yxatidan qo'shish mumkin. Yaratilgan menyu bo'limlari yuqori menyuning eng boshida turadi. Foydalanuvchi faqat o'z roliga ruxsat etilgan oynalarni ko'radi.
- **Yengil ma'lumot (v29):** e'lon va oynalardagi rasm/fayllar endi har so'rovda yuborilmaydi, faqat ko'rilganda yoki yuklab olinganda alohida so'raladi (`/api/mm/img`). Shu sababli server sekinlashmaydi.
- **Guruhlash (v30):** yaratilgan menyu bo'limlari yuqori menyuning boshida alifbo tartibida turadi, keyin qolgan oynalar. Bo'limga biriktirilgan tayyor oynalar (Jadval, Baholar...) asosiy menyudan olib tashlanadi va faqat o'sha bo'lim ichida alifbo bilan turadi. Bir necha oynani birdan belgilab biriktirish mumkin.
- **v31:** bir bo'limga biriktirilgan tayyor oyna boshqa bo'limlarning ro'yxatida qayta chiqmaydi va asosiy menyuda ham ko'rinmaydi.
- **Cheklangan hisoblar (v32):** muddati tugagan yoki bloklangan foydalanuvchi endi kira oladi va faqat o'z profili hamda to'lov ma'lumotini (telefon, karta, narxlar) ko'radi. Boshqa hamma so'rovlar yopiq.
- **O'qituvchilarni ko'chirish (v32):** direktor o'qituvchini «Ishdan bo'shatish» qilsa, u ochiq bazaga chiqadi. Boshqa maktab admini «Ko'chirish» bo'limidan unga taklif yuboradi, o'qituvchi rozi bo'lsa yangi maktabda hisob ochiladi (login, parol va muddat saqlanadi). Eski maktabda baholar va jadval tarixi qoladi. Direktor uni ochiq bazadan qaytara oladi.
- **Tuzatish (v33):** avtomatik yaratiladigan mavzular har safar qayta hosil bo'lganda eskisini o'chirmasdan takrorlanib, ma'lumot hajmini (21 MB gacha) oshirib yuborar edi. Endi eski nusxalar o'chiriladi (birinchi ishga tushishda bir martalik tozalash), o'qituvchi tahrirlagan mavzu va uy vazifalari saqlanadi.
- **Tekin muddat 0 kun (v34):** «Tekin muddat» 0 kun qilib belgilansa, yangi ochilgan profil 30 kun emas, darhol to'lov kutadi (profil va to'lov ma'lumoti ko'rinadi). Ilgari 0 qiymat 30 ga almashib ketar edi. Allaqachon ochilgan profillar muddati o'zgarmaydi.
- **eMaktab uslubidagi oynalar (v35):** yangi tayyor oynalar — **Mening sinfim** (E'lonlar, Odamlar: o'quvchilar «Hozir sinfda / Sinfda bo'lganlar» va o'qituvchilar, Fayllar, Yutuqlar), **Kundalik** (*Joriy* — hafta kunlari ustunlarda, darslar, baho, uy vazifasi belgisi; *Choraklar bo'yicha* — 1–4-chorak va xulosa) va **Dars jadvali** (haftalik jadval, «Butun davr uchun jadval», Qo'ng'iroqlar). Har bir maktabga yuqori menyuda **«Ta'lim»** bo'limi avtomatik qo'shiladi (bir marta): *Mening maktabim → Mening sinfim → Kundalik → Dars jadvali*. Direktor uni o'zgartirishi yoki o'chirishi mumkin. «Mening maktabim» ham endi yuqori menyu bo'limi ichiga biriktirilishi mumkin; bo'lim ichida oynalar biriktirilgan tartibda turadi (alifbo bo'yicha emas). Yuqori menyu ko'k tasma, ichki menyu oq tasma (eMaktab ko'rinishi). Namuna skrinshotlar: `dizayn/`.

## 14. Ta'lim boshqaruvchisi (vazir)
- **Faqat katta admin** qo'shadi (Boshqaruv → «Ta'lim boshqaruvchilari»), ko'pi bilan **2 ta**. Login/parol avtomatik (9 raqam + 1 kichik harf).
- U har qanday maktabga **o'quvchi va o'qituvchi qo'shadi** va ularning **hujjatlarini** kiritadi: familiya, ism, otasining ismi, tug'ilgan sana, pasport/ID karta (masalan AE1234567), milliy sertifikat, oliy diplom, yashash manzili, telefon. Har biriga **maktab ID kartasi** avtomatik beriladi (chop etiladi). Sertifikat, diplom, ma'lumotnoma, faxriy yorliq va ID karta chiqaradi, faolsizlantiradi yoki o'chiradi.
- **Direktor va maktab admini** o'quvchi/o'qituvchi **qo'sha olmaydi va o'chira olmaydi**, faqat faolsizlantiradi. Kerak bo'lsa «Qo'shish» o'rniga **so'rov** yuboriladi (statusi «So'rovlarim» da: kutilmoqda / bajarildi / rad etildi). Hujjat maydonlarini (pasport, sertifikat, diplom, manzil) direktor o'zgartira olmaydi, faqat ko'radi; kabinet va telefonni yozadi.
- Bu qoidalar **faol ta'lim boshqaruvchisi bo'lgandagina** ishlaydi. Hech kim qo'shilmagan yoki hammasi faolsizlantirilgan bo'lsa, direktor avvalgidek qo'sha oladi.

## 15. Xodim ma'lumotlari, parol, SMS
- Yangi xodim paroli: **9 raqam + 1 kichik harf** (avtomatik).
- Telefon yozilsa, login va parol **SMS** bilan yuboriladi. `.env` da sozlang:
  - `SMS_PROVIDER=termux` — telefonning o'z SIM kartasi: `pkg install termux-api`, Play Market/F-Droid'dan **Termux:API** ilovasini o'rnating va SMS ruxsatini bering (SIM tarifi bo'yicha pul yechiladi).
  - `SMS_PROVIDER=eskiz` + `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `SMS_FROM` — Eskiz.uz orqali (sinab ko'rilmagan, hisobingiz bilan tekshiring).
  - `SMS_PROVIDER=log` — sinov (`data/sms.log`), `none` — o'chirilgan.
  - `PUBLIC_URL=https://...` — SMS matniga sayt manzili qo'shiladi.
- Xodimlar jadvalida SMS holati (✅/❌) ko'rinadi, «Ma'lumot» oynasida «SMS yuborish» tugmasi bor.

## 16. Kabinet va maktab xaritasi
Direktor «Xarita» bo'limida qavat va xonalarni yozadi, o'qituvchiga kabinet beradi. Xarita barchaga ko'rinadi, dars jadvalida o'qituvchi yonida xona raqami chiqadi. Uzun ism jadvalda «Ism ....» ko'rinishida qisqartiriladi.

## 17. Dars jadvali va chorak
- Jadval qaysi chorakda yaratilsa, faqat shu chorakda amal qiladi (boshqa chorakda ko'rinmaydi). Yangi chorakda jadval bo'lmasa banner chiqadi: «Oldingi chorakdan ko'chirish» tugmasi bilan nusxa olinadi.
- Jadval o'zgarganda: o'quvchi/ota-onaga «Sinf jadvalingiz o'zgardi», o'qituvchiga faqat **o'z darslari** o'zgargan bo'lsagina xabar chiqadi (🔔 va banner).
- Guruhlarga bo'linadigan fanlarda direktor/zamdirektor/zavuch (agar dars bersa) jurnalda faqat o'z guruhidagi o'quvchilarga baho qo'yadi, boshqa guruh o'quvchilari ustiga chiziq tortilib ko'rinadi.

## 18. v36 — birlashtirilgan versiya
v26 (ta'lim boshqaruvchisi, SMS, kabinet/xarita, chorak jadvali) va v35 (ko'p darajali oynalar, eMaktab dizayni, o'qituvchilarni ko'chirish, cheklangan hisoblar) bitta versiyaga birlashtirildi. Ikkala versiyaning ma'lumotlar bazasi (`data/`) mos: eski `data/` papkani ustiga qo'yib ishlatish mumkin.

## 19. v37 — jadvalni chorak bo'yicha tuzish va yuklash
- «Jadval» bo'limida avval **«Jadval qaysi chorak uchun?»** tanlanadi (1–4-chorak; ✅ yuklangan, 📝 qoralama, — yo'q). Joriy chorakda jadval bo'lmasa, tanlamaguncha jadval ochilmaydi.
- Chorak jadvali hali yuklanmagan bo'lsa, yozilgan darslar **qoralama** bo'ladi: o'quvchi, ota-ona va o'qituvchilarga ko'rinmaydi (faqat xodimlarga).
- Barcha sinflar jadvali yozilgach **«✅ Jadvalni yuklash»** bosiladi. Birorta sinf jadvali bo'sh qolsa, tugma o'chiq turadi va yozilmagan sinflar ro'yxati chiqadi (serverda ham tekshiriladi).
- Yuklangan chorakda qilingan o'zgarishlar avvalgidek darhol kuchga kiradi (chorak oxirigacha).
- «Oldingi chorakdan ko'chirish» endi jadvalni qoralama sifatida ko'chiradi; «Qoralamani o'chirish» tugmasi ham bor.

## 20. v38 — Limit oynasi, o'quv yili, sinflarni avtomatik o'tkazish
- **Katta admin → «Limit oynasi»:** faqat muddati tugagan foydalanuvchilar maktab bo'yicha chiqadi (xodimlar va o'quvchilar alohida). Har maktab uchun «Xodimlarni / O'quvchilarni / Hammasini uzaytirish» va xodim yonida alohida «Uzaytirish» tugmasi bor. Uzaytirilganlar ro'yxatdan yo'qoladi.
- **Direktor → «Sinflar» → «🎓 O'quv yili»:** maktab o'quv yili davomiyligini o'zi yozadi (soniya, daqiqa, soat, kun, oy, yil; kamida 5 soniya). 1 kundan qisqa muddat faqat sinov uchun (ogohlantirish chiqadi).
- Yil tugagach (agar «Avtomatik o'tkazish» yoqilgan bo'lsa) yoki «⏭ Hozir keyingi sinfga o'tkazish» bosilganda barcha sinflar bir pog'ona yuqoriga o'tadi: 1-A → 2-A, 2-A → 3-A ... Sinf rahbari o'zgarmaydi (direktor keyin o'zgartiradi). Oxirgi sinf (standart 11) o'quvchilari «maktabni bitirgan» bo'ladi, sinf yangi bo'sh 1-sinfga aylanadi (rahbarsiz, eski dars jadvali yopiladi).
- **Maktabdan maktabga ko'chish:** o'quvchi yangi maktabga o'tganda login va parolni endi **yangi maktab** beradi (o'quvchiga ko'rsatiladi, direktor ham ko'radi). Eski maktabdagi yozuv o'zgarmaydi.
- Tuzatish: bloklangan/ishdan bo'shatilgan hisob endi kira oladi va faqat profil bilan to'lov ma'lumotini ko'radi (v35 dagidek).

## 21. Universitet (v39)
- **Katta admin → «Qabul»:** qabulni ochish/yopish, imtihon vaqti (daqiqa), qabul yili, grant va kontrakt ballari (har yo'nalish turi uchun: o'qituvchilik / tibbiyot / yuridik), qaysi universitetga o'tkazish, natijalarni e'lon qilish, universitet ochish va barcha arizalar jadvali.
- **Universitet** — oddiy maktab kabi alohida baza (login/parol, xodimlar, talabalar, jadval, baholar), lekin sinflar o'rniga «1-kurs Matematika o'qituvchisi» kabi kurs-guruhlar avtomatik yaratiladi. Yo'nalishlar va o'qish muddati: `exam-data.js` (o'qituvchilik 4 yil; hamshira 3, vrach/pediatr 6, stomatolog/dorishunos 5; yurist 4 yil). Yo'nalish yoki fan qo'shish uchun shu faylni tahrirlang.
- **Imtihon:** tanlangan yo'nalishning 2 ta fanidan 10 tadan savol (jami 20), har savol 10 ball, natija = ikki fan o'rtachasi (0–100). Bir marta topshiriladi, vaqt cheklangan; to'g'ri javoblar brauzerga yuborilmaydi, tekshirish serverda. Savollar banki: 9 fan × 10 savol (`exam-data.js`).
- **Faqat maktab bitiruvchilari topshiradi (v40):** qabul ochilganda maktabni bitirgan (11-sinfdan o'tgan) o'quvchilar avtomatik ro'yxatga olinadi; ular o'z kundalik login-paroli bilan kirib **universitetni va yo'nalishni o'zi tanlaydi** va imtihon topshiradi. Boshqalar login oynasidagi «🎓 Universitetga topshirish» orqali tug'ilgan kunini kiritadi va «Maktabni bitirganman» belgisini qo'yadi (bitirmaganlar qabul qilinmaydi, yoshi 16–70), universitet/yo'nalish tanlaydi va vaqtinchalik profil (login/parol) oladi.
- **Imtihon kuni:** katta admin «Qabul» bo'limida sanani belgilaydi — u barcha profillarda (login qilgan har bir foydalanuvchida, bitiruvchi va mehmonlarda ham) yuqorida ko'rinadi.
- **E'lon:** ball ≥ grant → grant, ≥ kontrakt → kontrakt, undan past → o'tmadi (imtihonga kelmaganlar qabul yopilgach o'tmadi). Grant/kontrakt olganlarga universitetda yangi hisob (login/parol) ochiladi va ularning profilida ko'rsatiladi. Mos universitet ochilmagan bo'lsa, o'sha yo'nalish natijasi kutadi.
- **Kurslar:** universitet direktori «O'quv yili» bo'limida yil davomiyligini yozadi; yil tugagach (yoki «Hozir keyingi sinfga o'tkazish») talabalar keyingi kursga o'tadi, oxirgi kursdan so'ng diplom raqami beriladi. O'qituvchilik bitiruvchilari **o'qituvchi sifatida ochiq bazaga** chiqadi (maktablar ularni «Ko'chib o'tuvchilar» orqali ishga taklif qiladi); tibbiyot va yuridik bitiruvchilar arxivga olinib diplomi ko'rinadi.

## 22. Bog'cha (maktabgacha ta'lim) (v40)
- **Katta admin → «Qabul» → «Bog'chalar»:** bog'cha ochiladi (mudira logini/paroli). Guruhlar avtomatik: 2, 3, 4, 5 yosh va 6 yosh (tayyorlov).
- **Ariza:** ota-ona login oynasidagi «🧒 Bog'chaga topshirish» orqali bog'chani tanlaydi, bolaning tug'ilgan kuni (kamida 2 yosh), ota-ona ma'lumoti, tug'ilganlik guvohnomasi raqami va hujjatlar (tibbiy ma'lumotnoma, emlash kartasi, ota-ona pasporti) tayyorligini belgilaydi. Vaqtinchalik profil (login/parol) oladi.
- **Mudira** «Bog'cha arizalari» bo'limida hujjatlarni ko'radi: qabul qilsa bola yoshiga mos guruhga yoziladi va ota-onaga bolaning yangi login-paroli ko'rsatiladi; rad etsa sabab yoziladi.
- **O'quv yili:** guruhlar yoshga qarab o'tadi; tayyorlov guruhidan keyin bola bitiradi va uning hisobida **maktabni tanlash** va «Topshirish» tugmasi ochiladi. Maktab direktori «1-sinf arizalari» bo'limida qabul qiladi (bola 1-sinfga yoziladi, yangi login-parol oladi) yoki rad etadi.

## 23. Ta'lim boshqaruvchisi: ta'til va BSB/CHSB kuni; narxlar; avtomatik kirish (v41)
- **Ta'til** faqat ta'lim boshqaruvchisi (vazir) tomonidan belgilanadi: «Ta'tillar» bo'limida nom va sanalar, barcha yoki bitta maktab uchun. Asosiy (yillik) ta'tillarni ham o'chirish mumkin. Ta'lim boshqaruvchisi bor bo'lsa, maktab direktori ta'tilni o'zgartira olmaydi. Hamma foydalanuvchida «Ta'til belgilandi» xabari chiqadi.
- **BSB/CHSB kuni:** «BSB/CHSB kuni» bo'limida tur, ball, sana, vaqt, maktab, sinf va **fan** tanlanadi. Tanlangan fan o'qituvchisining profiliga «Ta'lim boshqaruvchisi CHSB/BSB yubordi» xabari boradi. Ta'lim boshqaruvchisi bor bo'lsa o'qituvchi yangi BSB/CHSB belgilay olmaydi va sanani o'zgartira olmaydi, faqat uni o'quvchilarga ochadi.
- **Eslatma:** BSB/CHSB kuniga 3, 2, 1 kun va bugun qolganda o'qituvchi, o'quvchi va ota-onaga «⏰ … 2 kun qoldi» xabari chiqadi (qo'ng'iroqcha).
- **Narxlar:** katta admin «Qabul» bo'limida har yo'nalish turi uchun kontrakt narxi (yillik), grant stipendiyasi va kontrakt talabalar stipendiyasi (oylik) belgilaydi. Qabul paytidagi summalar talabaga yoziladi, natija kartasida va «Talaba kartasi»da ko'rinadi.
- **«Men akkauntimga kirdim»:** universitetga (yoki bog'chaga/maktabga) qabul qilingan abituriyent, ota-ona yoki bitiruvchi vaqtinchalik profilida shu tugmani bosadi va yangi hisob login-parolsiz o'zi ochiladi. Yangi login-parol bilan ham kirish mumkin.

## 24. Sertifikatlar (v42)
- **Sertifikat beruvchi** (yangi rol): katta admin «Boshqaruv» oynasida qo‘shadi (login/parol avtomatik). U o‘z oynasida: **Turlar** (nomi, fanlar — har fandan 10 savol, o‘tish bali, amal qilish muddati oy hisobida, imtihon vaqti, qayta topshirish kunlari, qo‘shimcha ma’lumot), **Sertifikatlar** (berilganlarni qidirish, muddatni o‘zgartirish, ma’lumotni tahrirlash, bekor qilish/qaytarish), **Natijalar**.
- **Imtihon**: o‘qituvchilar o‘z profilidagi «Sertifikat» oynasida, boshqalar login oynasidagi «📜 Sertifikat imtihoni» orqali (vaqtincha profil olib) topshiradi. Baholash serverda; o‘tish balidan oshsa sertifikat **avtomatik beriladi** (ID: `S-2026-XXXXXX`). O‘tmasa — qayta topshirish kunlari o‘tgach.
- **Xat**: sertifikat egasi ta’lim boshqaruvchisiga xat yuboradi (maktab, bog‘cha yoki universitet + sertifikat ID).
- **Ta’lim boshqaruvchisi → «Sertifikat bilan qabul»**: ID yoziladi → sertifikat chiqadi (amal qiladi / muddati tugagan / bekor). Amal qilsa tanlangan maktab/bog‘cha/universitetga **o‘qituvchi qilib qabul qilinadi** (yangi login/parol). Egasi o‘z profilida login/parolni ko‘radi va «Men akkauntimga kirdim» tugmasi bilan avtomatik kiradi.

## 25. v43: ariza tugmasi, shaxsiy ID, sertifikat ballari, metodik kun, qo‘shimcha rollar
- **Login oynasi**: to‘lov tariflari, bog‘cha, universitet, sertifikat va xat tugmalari bitta «📝 Ariza va boshqa» tugmasi ichiga yig‘ildi. U yerda «🆔 Profil olish» — vaqtinchalik profil va **shaxsiy ID** (`K-12345678`) beradi. Barcha mehmon profillar ID oladi; ID bilan sertifikat imtihoni topshiriladi, ta’lim boshqaruvchisi esa ID bo‘yicha sertifikat egasini topib ishga qabul qila oladi.
- **Sertifikat → universitet balli**: katta admin «Qabul» oynasida har bir sertifikat turi uchun qo‘shimcha ball (0–30) belgilaydi. Abituriyent «Imtihon» oynasida sertifikat ID sini kiritadi; imtihon natijasiga shu ball qo‘shiladi (jami 100 dan oshmaydi).
- **Savollar soni**: sertifikat beruvchi har bir tur uchun har fandan nechta savol (1–10) bo‘lishini tanlaydi. Sertifikat imtihonini serverdagi **hamma** (o‘quvchi, o‘qituvchi, xodim, mehmon) topshira oladi.
- **Sertifikat hujjatlarga**: sertifikat olgan maktab foydalanuvchisiga u avtomatik «Hujjatlar» ro‘yxatiga (direktor oynasi) va o‘zining «Hujjatlarim» bo‘limiga qo‘shiladi; ishga qabul qilinganda ham.
- **Sertifikatli o‘quvchiga fan**: direktor/zavuch/zamdir «Rollar» oynasida sertifikati bor o‘quvchiga fan biriktiradi — unga «O‘qituvchi» rejimi ochiladi, jadvalda o‘qituvchi sifatida tanlanadi.
- **Metodik kun**: o‘qituvchi (yoki boshqaruv uning nomidan) faqat qo‘lda tanlangan sanaga qo‘shadi; shu kuni o‘qituvchining darslari jadvalda bo‘lmaydi (davomat, baho, hisob-kitoblarda ham). Avtomatik qo‘shilmaydi.
- **Qo‘shimcha rollar**: foydalanuvchi bir nechta rolda ishlay oladi, yuqoridagi tanlagich bilan almashtiradi: dars beradigan direktor/zavuch/zamdir → O‘qituvchi; farzandi bor xodim → Ota-ona (direktor «Rollar» oynasida biriktiradi, 4 tagacha); katta admin «Boshqaruv» oynasida xodim loginiga **Maktab admini** yoki **Sertifikat beruvchi** rolini beradi.

## 26. v43.1: haftalik metodik kun, Ta’lim boshqaruvchisi roli
- **Metodik kun**: «Har hafta: Dushanba» kabi tanlansa, har dushanba o‘qituvchiga dars qo‘yilmaydi (bir martalik sana ham qoladi). Faqat qo‘lda tanlangan kunlar qo‘shiladi.
- **Ta’lim boshqaruvchisi roli**: katta admin «Boshqaruv → Xodimga qo‘shimcha rol berish» oynasida xodim loginiga «Ta’lim boshqaruvchisi» rolini beradi; xodim yuqoridagi tanlagich bilan shu rejimga o‘tadi va «↩ Maktab hisobi» bilan qaytadi.

## 27. Bank kartalari (v44)
- **Server ichidagi ichki hisob** (haqiqiy bank/to‘lov tizimi emas): har bir foydalanuvchi (mehmon profil ham) **2 tagacha karta** ochadi. Karta ism-familiya va **ID** bilan ochiladi; akkauntda telefon, tug‘ilgan sana va ID (maktab foydalanuvchisi uchun direktor kiritadi) bo‘lmasa «Akkauntda ma’lumotlarni to‘ldiring» chiqadi.
- **To‘ldirish**: foydalanuvchi katta admin bilan bog‘lanadi (aloqa ma’lumotini katta admin «Bank» oynasida yozadi); admin karta raqami bo‘yicha summani qo‘shadi (naqd olinsa — «Yechish»).
- **O‘tkazma**: karta raqami yoki mehmon ID si (`K-…`) bo‘yicha; qabul qiluvchi ismi avval tekshiriladi. Komissiya (katta admin belgilaydi, 0–10%, odatda 1%) yuboruvchidan olinadi va **katta admin asosiy kartasiga** tushadi.
- **Kontrakt to‘lovi**: kontraktli talaba «Karta» oynasidan kontrakt summasini (qismlab ham) to‘laydi — pul asosiy kartaga tushadi, komissiyasiz.
- **Katta admin «Bank» oynasi**: asosiy karta, jami qoldiq, komissiya/eng kam summa/aloqa sozlamalari, kartani to‘ldirish/yechish, asosiy kartadan to‘lash (stipendiya, qaytarish), kartani bloklash, barcha operatsiyalar jurnali.
- Summalar butun so‘mda, har bir operatsiya jurnalga yoziladi. Kartalar yopiladi (qoldiq 0 bo‘lsa), o‘chirilmaydi.

## 28. v44.1
- Katta adminning asosiy kartasida boshlang‘ich zahira: **10 000 000 000 so‘m** (bir marta qo‘shiladi, mavjud o‘rnatishda ham).

## 29. v45: karta turlari, keshbek, to‘lovlar
- **Karta turlari**: `kundalikn1` (raqami 201303 bilan boshlanadi) va `kundaliks` (201500). Har foydalanuvchi 2 ta asosiy karta ochadi, har biriga **keshbek kartasi** (`kundalikcb`, 201900) avtomatik beriladi — jami 4 ta. Karta ochish uchun ID kerak (maktab foydalanuvchisiga direktor, mehmonga profil ochilganda beriladi).
- **Komissiya kartasi**: o‘tkazma komissiyasi katta adminning alohida «Komissiya kartasi»ga tushadi. Asosiy kartaga kontrakt, sertifikat imtihoni va obuna (limit) to‘lovlari tushadi.
- **Keshbek**: o‘tkazma summasidan foiz (katta admin belgilaydi, 0–5%, odatda 0.2%) yuboruvchining keshbek kartasiga qaytadi (komissiya kartasidan, yetmasa asosiy kartadan). Keshbek kartasidan ham to‘lash/o‘tkazish mumkin.
- **Sertifikat imtihoni narxi**: sertifikat beruvchi tur uchun narx belgilaydi; to‘langach imtihon avtomatik boshlanadi.
- **Obuna (limit)**: muddati tugagan hisob ham «Karta» orqali 3 oy / 6 oy / 1 yil to‘lay oladi — to‘langach hisob avtomatik ochiladi.
- **Kontrakt**: to‘liq to‘langach talabaga «to‘langan» belgisi qo‘yiladi.

## 30. v46 — maktab kartalari, avtomatik maosh, direktorni almashtirish, sertifikat bo‘yicha fanlar
- **Maktab / bog‘cha / universitet kartasi** (`kundaliksch`, 201100…): kontrakt to‘lovlari shu kartaga tushadi. To‘lovdan komissiya % ushlab qolinadi (qabul qiluvchi qolganini oladi, komissiya katta adminning komissiya kartasiga o‘tadi), to‘lovchiga keshbek qaytadi. Kartani katta admin raqam bo‘yicha to‘ldiradi. Direktor «Karta» bo‘limida ko‘radi.
- **Avtomatik maosh**: haftalik soat × soat narxi. Har soatda tekshiriladi, o‘tgan oy maoshi oyning 1-sanasidan maktab kartasidan xodimning asosiy kartasiga o‘tadi (karta yo‘q yoki mablag‘ yetmasa o‘tkazilmaydi, keyingi urinishda qayta uriniladi; ikki marta to‘lanmaydi). Direktor yoki katta admin «Maoshni hozir to‘lash» tugmasi bilan shu oyni to‘laydi.
- **Direktorni bo‘shatish**: katta admin «Maktablar» → maktab → «Direktorlarni bo‘shatib, o‘zim direktor bo‘laman». Eski direktorlar bloklanadi, katta admin direktor sifatida kiradi.
- **Sertifikat bo‘yicha fanlar**: sertifikat berilganda yoki egasi qabul qilinganda uning fanlariga mos maktab fanlari o‘qituvchi / o‘quvchiga avtomatik biriktiriladi. «Rollar» bo‘limida qo‘lda ham ishga tushiriladi.
- Obuna (limit) va sertifikat imtihoni to‘lovlari katta adminning asosiy kartasiga tushadi (komissiyasiz), to‘lovchiga keshbek qaytadi.

## 31. v47 — baholar kafelkalari, komissiya, o‘qituvchi kartalari, bitiruv testi
- **Baholar** (o‘quvchi): «O‘zlashtirish» kafelkalari (katta ball, fan nomi, turi va sanasi). Bahoni bossangiz fan bo‘yicha tarix va «Sinf reytingi» tugmasi chiqadi.
- **Komissiya** to‘lovchi kartasidan ustiga yechiladi (o‘tkazma ham, kontrakt ham) va katta adminning komissiya kartasiga tushadi. To‘lovchiga keshbek qaytadi.
- **Kontrakt** asosiy kartadan avtomatik to‘lanadi (karta tanlash shart emas).
- **O‘qituvchilarga karta** avtomatik ochiladi (asosiy + keshbek), maosh shunga tushadi.
- **Telefon raqami**: har kim (o‘quvchi, ota-ona, xodim, mehmon) profilida o‘z raqamini qo‘shadi.
- **Direktor** (boshqaruv) sertifikat va diplom bera olmaydi: sertifikat imtihon orqali, diplom bitiruv testi orqali beriladi.
- **Bitiruv testi**: universitetning oxirgi kurs talabasi yo‘nalishi fanlaridan test topshiradi (o‘tish bali 60, `adm/set {gradPass}` bilan o‘zgaradi; yiqilsa 3 kundan keyin qayta). O‘tsa diplom avtomatik beriladi va pedagogik bitiruvchi ochiq bazaga chiqadi.

## 32. v48 — MyID, ID beruvchi, bank kartasi muddati, o‘quv yili 2-sentabr
- **MyID** (`MY-AB1234567`): maktabdan tashqari ma’lumotlar (telefon, manzil, olingan sertifikatlar, rasm). Karta pasportga o‘xshash ko‘rinishda, lekin «Kundalik platformasi ichki kartasi — davlat hujjati emas» deb yozilgan. Muddati 10 yil. Ma’lumotni **faqat ID beruvchi** beradi va o‘zgartiradi.
- **Ariza**: login oynasida «📝 Ariza va boshqa» → «🪪 MyID olish» (vaqtinchalik profil ham ochiladi) yoki hisobdagi «MyID» oynasidan. Maktab foydalanuvchisi mavjud MyID ni raqam + tug‘ilgan sana bilan ulaydi; shundan keyin telefon MyID dan olinadi (bank kartasi uchun ham).
- **Maktabda** faqat maktab ID si (`idno`) beriladi. Direktor/zavuch/zamdir «MyID» oynasida maktabdagi MyID egalarini ko‘radi.
- **ID beruvchi** (katta admin «Boshqaruv → Sertifikat va ID beruvchilar» da qo‘shadi): «ID arizalar», «ID kartalar» (tahrirlash, muddat uzaytirish, bekor qilish), «Bank tekshiruvi».
- **Bank kartasi muddati**: yangi kartaga 4 yil (MM/YY). Muddati tugagan kartadan o‘tkazma, kontrakt va to‘lov bo‘lmaydi. Bank tekshiruvi muddati tugagan/yaqin, raqami xato, takrorlangan, egasi yoki ID si yo‘q, manfiy qoldiqni topadi; ID beruvchi muddatini uzaytiradi yoki bloklaydi.
- **O‘quv yili** hamma maktab, bog‘cha va universitetda 2026-yil 2-sentabrdan boshlanadi (mavjudlari bir martalik ko‘chiriladi; avto-o‘tkazish yoqilgan va muddati o‘tib ketadigan maktabda start o‘zgarmaydi).

## 33. v49 — MyID majburiy, karta muzlatish, MyID muddati va arxiv, 3 oyna, rollar, stipendiya
- **Qizil baho**: barcha darsga baho qo‘yilsa «Muhim» oynasida yashil ✓ chiqadi.
- **Bank kartasi** faqat amal qiladigan **MyID** bilan ochiladi (karta ustida MyID raqami). Telefon, tug‘ilgan sana va manzilni foydalanuvchi o‘zi kiritadi («Mening ma’lumotlarim»).
- **Karta**: egasi muzlatadi (pul ham, o‘tkazma ham to‘xtaydi, keshbek kartasi ham) va o‘chiradi (qoldiq boshqa kartasiga ko‘chadi; boshqa karta yo‘q bo‘lsa rad).
- **MyID muddati**: MyID yo‘q foydalanuvchiga ogohlantirish (standart 30 kun) → hisob faolsizlantiriladi (faqat MyID oynasi) → yana 30 kundan keyin o‘chadi. Direktorlarga tegilmaydi. Ma’lumotlar katta adminda arxivda (baho, davomat, hujjat, kartalar). Yangi MyID bilan «Ma’lumotlarni qaytarish» (eski login/parol) yoki katta admin «Hisobni tiklash». Muddatlar katta admin «Boshqaruv → MyID muddatlari va arxiv» da.
- **3 oyna**: 📚 Ta’lim, 🏫 Maktab, 🗂 Boshqa (Karta, MyID, Profil).
- **Rollar**: katta admin istalgan rolni (direktor, zavuch, o‘qituvchi, kutubxonachi, ID beruvchi, maktab admini, sertifikat beruvchi, ta’lim boshqaruvchisi ...) istalgan xodimga beradi; rol almashtirgich orqali o‘tiladi.
- **Kontrakt kartasi**: maktab/universitet kartasi endi «Kontrakt kartasi» deb ataladi. Kontrakt shunga tushadi. Limit va sertifikat to‘lovlari katta adminning asosiy kartasiga.
- **Stipendiya**: direktor «🎓 Stipendiyalarni to‘lash» (katta admin barcha maktabga) bitta tugma bilan stipendiyali talabalarga kontrakt kartasidan to‘laydi. Oyiga bir marta, kartasi yo‘q yoki mablag‘ yetmasa o‘tkazilmaydi.
- **Bepul sertifikat**: narxi 0 bo‘lsa yoki «Birinchi urinish bepul» belgilangan bo‘lsa, «🆓 Bepul sertifikat olish» tugmasi chiqadi.

## 34. v50 — qiyin imtihon, psixologik so‘rov, fan imtihoni, bank muzlatishi, metodik kun
- **Qiyin imtihonlar**: sertifikat, abituriyent, bitiruv va fan imtihonlari avval qiyin savollardan beradi (har fandan 10 ta qiyin savol qo‘shildi, `exam-data.js`).
- **Fan imtihoni** (Ta’lim oynasi): direktor/zavuch/zamdirektor o‘qituvchi va/yoki o‘quvchilarga (sinflar bo‘yicha) tanlangan fanlardan imtihon beradi. Har fan alohida test va alohida natija; natijalar jadvali.
- **Psixologik so‘rov** (Maktab oynasi): tanlangan sinflarning har bir o‘quvchisiga shaxsiy parol, parollar sinf rahbarida. O‘quvchi va ota-ona login oynasidagi «📝 Ariza va boshqa → 🧠 Psixologik so‘rov» orqali shu parol bilan javob beradi (o‘quvchi uchun 29 savol + «o‘zi haqida», ota-ona uchun 15 savol). Natijalar sinf rahbari va ma’muriyatga ko‘rinadi (skrining, tashxis emas).
- **Bank kartasi**: egasi kartani muzlata olmaydi, muzlatishni faqat bank (katta admin yoki ID beruvchi) qiladi. Egasi muzlatilmagan kartani o‘chira oladi.
- **Metodik kun**: avto-jadval va qo‘lda jadval o‘qituvchiga haftalik metodik kunda dars qo‘ymaydi.

## 35. v50.1 — ota-onalar ham topshiradi, qishki mavzu
- **Fan imtihoni** endi o‘quvchilarga ham, ota-onalarga ham beriladi (alohida «Ota-onalar» yoki «O‘quvchi + ota-ona» tanlovi). Sinf tanlansa, ota-onaga farzandining sinfi bo‘yicha beriladi.
- **Qishki mavzu**: dekabr–fevralda avtomatik yoqiladi (muzdek ko‘k ranglar, yengil qor yog‘ishi). Chap pastdagi ❄️ tugmasi bilan o‘chiriladi, tanlov brauzerda saqlanadi. Animatsiyani kamaytirish yoqilgan qurilmalarda qor yog‘maydi.

## 36. Mavzulardan BSB va CHSB (v50.2)
- «BSB/CHSB» oynasida «📚 Mavzulardan BSB va CHSB yaratish» kartasi: tanlangan chorakdagi mavzulardan (sinf + fan + o‘qituvchi bo‘yicha, kamida 2 mavzu) 2 ta BSB (25+25 ball) va 1 ta CHSB (40 ball) yaratadi.
- BSB sanalari mavzularning birinchi va ikkinchi yarmi oxiriga, CHSB chorak oxiridan 3 kun oldinga qo‘yiladi (yakshanba o‘tkaziladi). Mavzular imtihonga `tops` sifatida yoziladi.
- Takror bosilsa mavjud imtihonlar qayta yaratilmaydi, ballar chegarasi (BSB 50, CHSB 40) saqlanadi. Tayyor savol bankida bo‘lmagan fanlarda savollar «Savollar» tugmasi bilan yoziladi.

## 37. GitHub va internetga joylash (v50.2.1)
- GitHub Pages bu loyiha uchun yaramaydi: server (Node) kerak. Reponi Render kabi Node qo‘llab-quvvatlaydigan xizmatga ulang.
- `render.yaml` tayyor: `npm start`, ma’lumotlar uchun doimiy disk (`/var/data`, pullik reja). Parollarni (`ADMIN_PASSWORD`, `SUPER_PASSWORD`, `SUPER_LOGIN`) Render panelida o‘zingiz kiriting, reponing ichiga yozmang.
- `data/` papkasi `.gitignore` da: maktab ma’lumotlari GitHubga chiqmaydi.

## 38. Hammasi bir papkada (v50.2.2)
- Server `index.html`, `app.js`, `style.css` kabi fayllarni `public/` papkasidan, topilmasa loyiha ildizidan oladi. GitHubga `public/` siz, hammasi bir qatorda yuklasa ham ishlaydi.

## 39. Platforma bilan ishlash (v51)
- `CONTROL_URL` va `PLATFORM_KEY` berilsa, kirish, noto'g'ri kirish, harakatlar (`/api/save [ustunlar]` ham) va xatolar boshqaruv markaziga yuboriladi. Berilmasa hech narsa o'zgarmaydi.
- `/health` qo'shildi. `HOST` o'zgaruvchisi bilan tinglash manzilini cheklash mumkin.
- Shlyuz orqali ochilganda «Profil» va «Boshqaruv» oynalarida xmp.id, xmp.bank va boshqa saytlarga havolalar chiqadi.
