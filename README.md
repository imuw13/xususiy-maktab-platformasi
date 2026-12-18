# Kundalik platformasi

Bir nechta alohida xizmat (har biri o'z jarayoni, o'z ma'lumot papkasi va o'z API si bilan), bitta ochiq manzil ostida.

| Manzil | Xizmat | Port (ichki) | Papka |
|---|---|---|---|
| `/` | Asosiy Kundalik (maktab, baholar, jadval...) | 3001 | `kundalik/` |
| `/id` | **xmp.id**: yagona ID (MyID kabi, davlat hujjati emas) | 3101 | `services/id` |
| `/bank` | **xmp.bank**: ichki bank, kartalar (haqiqiy bank emas) | 3102 | `services/bank` |
| `/boshqaruv` | **Boshqaruv markazi**: kim kirdi, nima qildi, xato, faolsizlar | 3100 | `services/control` |
| `/psixologik` | xmp.psixalogik (2-bosqich) | 3103 | `services/psy` |
| `/bsbchsb` | xmp.bsbchsb (3-bosqich) | 3104 | `services/bsb` |

Shlyuz (`gateway.js`, port 3000) yo'l bo'yicha yo'naltiradi. `/internal/...` yo'llari tashqaridan yopiq.

## Ishga tushirish
```
bash start.sh        # yoki: node start-all.js
```
Birinchi ishga tushishda parollar logda chiqadi (yoki o'zingiz bering):
`OWNER_PASSWORD` (boshqaruv markazi, login `owner`), `ID_ADMIN_PASSWORD`, `BANK_ADMIN_PASSWORD`, `ADMIN_PASSWORD`, `SUPER_PASSWORD`, `SUPER_LOGIN`.
Xizmatlar bir-biriga `PLATFORM_KEY` bilan ishonadi: `data/platform.key` ga o'zi yaratiladi, yoki o'zingiz bering.

## Xavfsizlik qoidalari
- Xizmatlar faqat `127.0.0.1` da tinglaydi, tashqariga faqat shlyuz chiqadi.
- Parollar `scrypt` bilan saqlanadi, jurnalga parol yozilmaydi.
- Kirishga urinish cheklangan (IP va ID bo'yicha). 5 va undan ko'p noto'g'ri kirish boshqaruv markazida ogohlantirish beradi.
- Kartani **faqat bank** muzlatadi, egasi muzlata olmaydi.
- Pul faqat butun so'mda; `ref` bilan takroriy to'lov ikki marta yechilmaydi.

## Boshqaruv markazi
Hamma xizmat (Kundalik ham) kirish, noto'g'ri kirish, harakat va xatolarni `/boshqaruv` ga yuboradi. Bo'limlar: Umumiy (ogohlantirishlar, xizmatlar holati), Jurnal (filtr va qidiruv), Foydalanuvchilar (faol / faolsiz).

## Sinovlar
```
node tests/platform.test.js      # id, bank, boshqaruv, shlyuz (API)
node tests/integration.test.js   # start-all + asosiy Kundalik jurnali
node tests/ui.test.js            # brauzer (Playwright kerak)
```

## Bosqichlar
1. **Tayyor:** poydevor, boshqaruv markazi, xmp.id, xmp.bank, Kundalik jurnali.
2. Keyingi: xmp.psixalogik (majburiy test: eslatma va banner) va imtihon markazi (sertifikat, oliygoh).
3. Keyingi: xmp.bsbchsb, kontrakt/maosh/stipendiya to'lovlarini xmp.bank ga ko'chirish, asosiy serverdan eski Karta/MyID oynalarini olib tashlash.

Asosiy Kundalikning o'z yo'riqnomasi: `kundalik/README.md`.


## v52: to'liq platforma

| Sayt | Yo'l | Vazifa |
|---|---|---|
| xmp.id | `/id` | Yagona ID (hamma saytda bir xil profil). Kundalik uchun yaratilgan ID, haqiqiy MyID emas |
| xmp.bank | `/bank` | Kundalik uchun bank (haqiqiy emas). Karta faqat ID bilan; Kundalik va boshqa xizmatlardagi to'lovlar |
| xmp.psixalogik | `/psixologik` | Majburiy psixologik test (eslatma + banner), imtihon markazi, sertifikat va oliygoh imtihonlari |
| xmp.bsbchsb | `/bsbchsb` | Onlayn BSB/CHSB: ID ni o'quvchi hisobiga bir marta bog'laydi; savollar Kundalikdagi mavzulardan tayyorlangan imtihondan; ball avtomatik bahoga tushadi |
| Boshqaruv | `/boshqaruv` | Egasi uchun: kim, nima qildi, qachon, xatolar, faol bo'lmaganlar |

- Platforma ishlayotganda Kundalikdagi `MyID`, `Psixologik so'rov`, `Fan imtihoni` oynalari yashiriladi.
- Ichki API `/api/platform/*` faqat `x-platform-key` bilan ishlaydi (shlyuz `/internal/` ni ham yopadi).
- Hali ko'chirilmagan: Kundalik ichidagi shartnoma/maosh/stipendiya to'lovlari eski maktab kartalarida qoladi.
