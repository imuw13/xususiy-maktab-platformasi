/* Psixologik so'rov: skrining anketasi (tashxis emas). Har bir savol 1–5 shkalada.
   Shkalalar: [kod, nom]. Savol: [matn, shkala, teskari]  (teskari = yuqori javob yomon holatni bildiradi). */
const SCALES = {
  stu: [['anx', 'Tashvish va xavotir'], ['mot', 'O‘qishga qiziqish'], ['soc', 'Sinfdoshlar bilan munosabat'], ['slf', 'O‘zini baholash'], ['hom', 'Oila va xavfsizlik'], ['mood', 'Kayfiyat va uyqu']],
  par: [['rel', 'Farzand bilan munosabat'], ['beh', 'Xulq va kayfiyat'], ['stu', 'O‘qishga munosabat'], ['env', 'Uy muhiti'], ['dev', 'Gadjetlar']]
};
const OPT_STU = ['Hech qachon', 'Kamdan-kam', 'Ba’zan', 'Ko‘pincha', 'Doim'];
const OPT_PAR = ['Mutlaqo yo‘q', 'Deyarli yo‘q', 'Qisman', 'Ko‘p hollarda', 'To‘liq shunday'];
const STU = [
  ['Imtihon yoki test oldidan qattiq xavotirlanaman.', 'anx', 1],
  ['Doskaga chiqib javob berishdan qo‘rqaman.', 'anx', 1],
  ['Kechasi maktab haqida o‘ylab uxlay olmayman.', 'anx', 1],
  ['Xato qilib qo‘yishdan qattiq cho‘chiyman.', 'anx', 1],
  ['Ko‘pincha sababsiz bezovta bo‘laman.', 'anx', 1],
  ['Yangi narsalarni o‘rganish menga yoqadi.', 'mot', 0],
  ['Uy vazifasini o‘z vaqtida bajarishga harakat qilaman.', 'mot', 0],
  ['Darsda qiziqish bilan qatnashaman.', 'mot', 0],
  ['Kelajakda kim bo‘lishni xohlayotganimni bilaman.', 'mot', 0],
  ['Maktabga borishni xohlayman.', 'mot', 0],
  ['Sinfda do‘stlarim bor.', 'soc', 0],
  ['Sinfdoshlarim bilan yaxshi muloqot qilaman.', 'soc', 0],
  ['Qiyin vaqtda sinfdoshlarim yordam beradi.', 'soc', 0],
  ['O‘zimni sinfda o‘z o‘rnimda his qilaman.', 'soc', 0],
  ['Sinfda kimdir menga tegadi, mazax qiladi yoki xafa qiladi.', 'soc', 1],
  ['O‘zimdan mamnunman.', 'slf', 0],
  ['Ko‘p narsani eplay olaman deb o‘ylayman.', 'slf', 0],
  ['O‘z fikrimni ayta olaman.', 'slf', 0],
  ['Boshqalar bilan o‘zimni solishtirib, o‘zimni yomon his qilaman.', 'slf', 1],
  ['Xato qilsam ham o‘zimni qadrlayman.', 'slf', 0],
  ['Uyda o‘zimni xavfsiz his qilaman.', 'hom', 0],
  ['Ota-onam bilan muammolarimni gaplasha olaman.', 'hom', 0],
  ['Oilamda meni tinglashadi.', 'hom', 0],
  ['Uyda tez-tez janjal bo‘ladi.', 'hom', 1],
  ['Og‘ir gapimni aytishga ishonadigan kattam bor.', 'hom', 0],
  ['Kayfiyatim ko‘pincha yomon bo‘ladi.', 'mood', 1],
  ['O‘zimni charchagan, holsiz his qilaman.', 'mood', 1],
  ['Yaxshi uxlayman.', 'mood', 0],
  ['Ba’zida o‘zimga zarar yetkazgim yoki yo‘q bo‘lib ketgim keladi.', 'mood', 1, 'alert']
];
const PAR = [
  ['Farzandim bilan ochiq gaplasha olaman.', 'rel', 0],
  ['Farzandim muammolarini menga aytadi.', 'rel', 0],
  ['Farzandim bilan har kuni birga vaqt o‘tkazaman.', 'rel', 0],
  ['Farzandimning tez jahli chiqadi yoki yig‘laydi.', 'beh', 1],
  ['Farzandimning uyqusi yoki ishtahasi o‘zgarganini sezdim.', 'beh', 1],
  ['Farzandim do‘stlaridan uzoqlashib, yolg‘iz qolishni xohlaydi.', 'beh', 1],
  ['Farzandim maktabga borishni xohlamaydi.', 'beh', 1],
  ['Farzandim uy vazifasini mustaqil bajaradi.', 'stu', 0],
  ['Farzandimning o‘qishi bilan muntazam qiziqaman.', 'stu', 0],
  ['Maktab (sinf rahbari) bilan aloqada bo‘laman.', 'stu', 0],
  ['Uyimizda tinch muhit bor.', 'env', 0],
  ['Farzandimning dars qilishi uchun joy va sharoit bor.', 'env', 0],
  ['Oilamizda qattiq stress yoki muammolar bor.', 'env', 1],
  ['Farzandim kuniga 3 soatdan ko‘p telefon yoki kompyuter ishlatadi.', 'dev', 1],
  ['Farzandim qaysi o‘yin va saytlarda bo‘lishini bilaman.', 'dev', 0]
];
const SELF = [   // o'quvchi o'zi haqida
  ['fav', 'Eng yoqtirgan fan'], ['hard', 'Eng qiyin fan'], ['hobby', 'Qiziqishlari va hobbilari'], ['dream', 'Orzu qilgan kasbi'],
  ['strong', 'Kuchli tomonlari'], ['three', 'O‘zini 3 ta so‘z bilan ta’riflang'], ['help', 'Maktabdan qanday yordam kutadi']
];
const SELF_CH = [['phone', 'Kuniga telefon / kompyuter (soat)', ['1 soatgacha', '1–3 soat', '3–5 soat', '5 soatdan ko‘p']], ['sleep', 'Kuniga uyqu (soat)', ['6 soatdan kam', '6–7 soat', '8–9 soat', '9 soatdan ko‘p']]];
const PAR_TXT = [['note', 'Farzandingiz haqida maktabga aytmoqchi bo‘lgan muhim gaplar'], ['help', 'Maktabdan qanday yordam kutasiz']];
/* Shkala ko'rsatkichi: 0..100, 100 = yaxshi holat */
function scoreScales(kind, ans) {
  const Q = kind === 'stu' ? STU : PAR, out = {}, alert = [];
  Q.forEach((q, i) => { const v = Math.max(1, Math.min(5, Math.round(+ans[i]))), g = q[2] ? 6 - v : v; (out[q[1]] = out[q[1]] || { s: 0, n: 0 }); out[q[1]].s += (g - 1) / 4 * 100; out[q[1]].n++; if (q[3] === 'alert' && v >= 3) alert.push('self'); if (q[1] === 'soc' && q[2] && v >= 4) alert.push('bully'); });
  const r = {}; for (const k in out) r[k] = Math.round(out[k].s / out[k].n);
  return { r, alert: [...new Set(alert)] };
}
module.exports = { SCALES, OPT_STU, OPT_PAR, STU, PAR, SELF, SELF_CH, PAR_TXT, scoreScales };
