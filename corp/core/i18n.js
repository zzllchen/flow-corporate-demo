/* Flow Corporate: the three languages. The English words are the keys: T('Approve') looks the word up in the chosen language and falls back to English.
   Names, notes and anything people typed stay as typed. The word lists are corp/words/ms.js and corp/words/zh.js. */
(function (root) {
  'use strict';
  const FC = root.FC;
  FC.words = FC.words || { ms: {}, zh: {} };
  FC.missing = new Set();                              // words without a translation, for whoever keeps the lists (corp/tests/words.test.js)
  const lang = () => FC.sayIn || FC.pref && FC.pref('lang', 'en') || 'en';      // sayIn: Ask Flow answers in the language of the question
  FC.lang = lang;
  FC.translate = (s) => { const l = lang(); if (l === 'en' || !s) return s; let t = FC.words[l][s]; const after = t === undefined && /^After (\d+) days$/.exec(s) /* the name of a billing stage */; if (after) t = (FC.words[l]['After {n} days'] || s).replace('{n}', after[1]); if (t === undefined) { if (/[A-Za-z]{2}/.test(s)) FC.missing.add(s); return s; } return t; };
  FC.setLang = (l) => { FC.setPref('lang', l); if (root.document) root.document.documentElement.lang = { en: 'en', ms: 'ms', zh: 'zh-Hans' }[l]; if (FC.refresh) FC.refresh(); };
  FC.dateWords = {
    ms: { mon: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'], months: ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'], day: ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'] },
    zh: { mon: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'], months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'], day: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = FC.words;
})(typeof window !== 'undefined' ? window : globalThis);
