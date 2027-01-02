#!/usr/bin/env node
/**
 * 星蹤 (SingZung) — 零伺服器四地三分類活動速報聚合腳本（含搶飛未來／已過期自動判別）
 * 三大核心分類：
 *   1. ticket : 🎫 搶飛（優先訂票、公售、搶票攻略、Cityline/URBTIX/拓元/KKTIX/선예매/チケット先行）
 *              自動判別 saleStatus: 'upcoming'（未來／開搶中）vs 'expired'（已過期）
 *   2. event  : ✨ 快閃／簽唱會（快閃店、簽唱會、簽名會、商場現身、見面會、首映謝票）
 *   3. news   : 📰 新聞／其他（演出花邊、嘉賓報道、巡演動向、新歌／其他娛樂情報）
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const SOURCES = [
  // ===== 🇭🇰 香港（鎖定香港01＋UHK 港生活 30 日內真・港／澳演唱會搶飛攻略）=====
  {
    region: 'hk', lang: 'zh', hintCat: 'ticket', hkStrict: true,
    url: 'https://news.google.com/rss/search?q=(site:hk01.com+OR+site:ulifestyle.com.hk)+(%E6%90%B6%E7%A5%A8%E6%94%BB%E7%95%A5+OR+%E9%96%80%E7%A5%A8%E6%94%BB%E7%95%A5+OR+%E9%96%80%E5%88%B8%E6%94%BB%E7%95%A5+OR+%E5%84%AA%E5%85%88%E8%A8%82%E7%A5%A8+OR+%E5%85%AC%E9%96%8B%E7%99%BC%E5%94%AE)+%E6%BC%94%E5%94%B1%E6%9C%83+when:30d&hl=zh-HK&gl=HK&ceid=HK:zh-Hant'
  },
  {
    region: 'hk', lang: 'zh', hintCat: 'event',
    url: 'https://news.google.com/rss/search?q=(%E7%B0%BD%E5%94%B1%E6%9C%83+OR+%E7%B0%BD%E5%90%8D%E6%9C%83+OR+%E8%A6%8B%E9%9D%A2%E6%9C%83+OR+%E9%A6%96%E6%98%A0%E7%A6%AE+OR+%E5%BF%AB%E9%96%83%E5%BA%97+OR+%E7%8F%BE%E8%BA%AB%E5%95%86%E5%A0%B4+OR+%E6%87%89%E6%8F%B4)+(%E6%AD%8C%E6%89%8B+OR+%E6%98%8E%E6%98%9F+OR+MIRROR+OR+COLLAR+OR+%E9%9F%93%E6%98%9F+OR+%E5%81%B6%E5%83%8F+OR+%E8%97%9D%E4%BA%BA)+%E9%A6%99%E6%B8%AF+when:21d&hl=zh-HK&gl=HK&ceid=HK:zh-Hant'
  },
  {
    region: 'hk', lang: 'zh', hintCat: 'news',
    url: 'https://news.google.com/rss/search?q=(%E6%BC%94%E5%94%B1%E6%9C%83+OR+%E9%9F%B3%E6%A8%82%E6%9C%83+OR+%E5%B7%A1%E6%BC%94)+(%E7%B4%85%E9%A4%A8+OR+%E5%95%9F%E5%BE%B7%E9%AB%94%E8%82%B2%E5%9C%92+OR+%E4%BA%9E%E5%8D%9A+OR+%E9%A6%99%E6%B8%AF)+when:14d&hl=zh-HK&gl=HK&ceid=HK:zh-Hant'
  },

  // ===== 🇹🇼 台灣（含最 Hit 韓籍／本土啦啦隊一日店長＆見面會專線）=====
  {
    region: 'tw', lang: 'zh', hintCat: 'ticket',
    url: 'https://news.google.com/rss/search?q=(%E6%8B%93%E5%85%83+OR+KKTIX+OR+%E5%AF%AC%E5%AE%8F+OR+ibon+OR+%E6%90%B6%E7%A5%A8+OR+%E9%96%8B%E8%B3%A3+OR+%E5%94%AE%E7%A5%A8)+(%E6%BC%94%E5%94%B1%E6%9C%83+OR+%E8%A6%8B%E9%9D%A2%E6%9C%83)+(%E5%8F%B0%E5%8C%97+OR+%E9%AB%98%E9%9B%84+OR+%E5%8F%B0%E7%81%A3)+when:30d&hl=zh-TW&gl=TW&ceid=TW:zh-Hant'
  },
  {
    region: 'tw', lang: 'zh', hintCat: 'event',
    url: 'https://news.google.com/rss/search?q=(%E5%95%A6%E5%95%A6%E9%9A%8A+OR+%E6%9D%8E%E5%A4%9A%E6%85%A7+OR+%E6%9D%8E%E7%8F%A0%E7%8F%AE+OR+%E5%AE%89%E8%8A%9D%E5%AC%96+OR+%E9%82%8A%E8%8D%B7%E5%BE%8B+OR+%E6%9D%8E%E9%9B%85%E8%8B%B1+OR+%E6%B2%B3%E6%99%BA%E5%AA%9B+OR+%E6%9E%97%E8%A5%84+OR+%E5%B3%AC%E5%B3%AC)+(%E4%B8%80%E6%97%A5%E5%BA%97%E9%95%B7+OR+%E8%A6%8B%E9%9D%A2%E6%9C%83+OR+%E7%B0%BD%E6%9B%B8%E6%9C%83+OR+%E5%BF%AB%E9%96%83+OR+%E7%8F%BE%E8%BA%AB)+when:21d&hl=zh-TW&gl=TW&ceid=TW:zh-Hant'
  },
  {
    region: 'tw', lang: 'zh', hintCat: 'event',
    url: 'https://news.google.com/rss/search?q=(%E7%B0%BD%E5%94%B1%E6%9C%83+OR+%E8%A6%8B%E9%9D%A2%E6%9C%83+OR+%E5%BF%AB%E9%96%83%E5%BA%97+OR+%E7%B0%BD%E5%94%AE%E6%9C%83+OR+%E6%93%8A%E6%8E%8C)+(%E6%AD%8C%E6%89%8B+OR+%E9%9F%93%E6%98%9F+OR+%E6%97%A5%E6%98%9F+OR+%E5%81%B6%E5%83%8F+OR+%E6%A8%82%E5%9C%98)+(%E5%8F%B0%E5%8C%97+OR+%E9%AB%98%E9%9B%84+OR+%E5%8F%B0%E7%81%A3)+when:21d&hl=zh-TW&gl=TW&ceid=TW:zh-Hant'
  },
  {
    region: 'tw', lang: 'zh', hintCat: 'news', directSource: 'Blow 吹音樂',
    url: 'https://blow.streetvoice.com/feed/'
  },

  // ===== 🇯🇵 日本遠征 =====
  {
    region: 'jp', lang: 'ja', hintCat: 'ticket',
    url: 'https://news.google.com/rss/search?q=(%22%E3%83%81%E3%82%B1%E3%83%83%E3%83%88%E5%85%88%E8%A1%8C%22+OR+%22%E4%B8%80%E8%88%AC%E7%99%BA%E5%A3%B2%22+OR+%22%E6%8A%BD%E9%81%B8%E5%8F%97%E4%BB%98%22+OR+%22%E3%83%81%E3%82%B1%E3%83%83%E3%83%88%22)+(%E3%83%89%E3%83%BC%E3%83%A0%E3%83%84%E3%82%A2%E3%83%BC+OR+%E3%82%A2%E3%83%AA%E3%83%BC%E3%83%8A%E3%83%84%E3%82%A2%E3%83%BC+OR+%E6%9D%A5%E6%97%A5%E5%85%AC%E6%BC%94+OR+%E3%83%A9%E3%82%A4%E3%83%96)+when:30d&hl=ja&gl=JP&ceid=JP:ja'
  },
  {
    region: 'jp', lang: 'ja', hintCat: 'event',
    url: 'https://news.google.com/rss/search?q=(%E3%83%95%E3%82%A1%E3%83%B3%E3%83%9F%E3%83%BC%E3%83%86%E3%82%A3%E3%83%B3%E3%82%B0+OR+%E3%83%9D%E3%83%83%E3%83%97%E3%82%A2%E3%83%83%E3%83%97%E3%82%B9%E3%83%88%E3%82%A2+OR+%E3%82%B5%E3%82%A4%E3%83%B3%E4%BC%9A)+(K-POP+OR+%E3%82%A2%E3%83%BC%E3%83%86%E3%82%A3%E3%82%B9%E3%83%88+OR+%E3%82%A2%E3%82%A4%E3%83%89%E3%83%AB+OR+%E4%BF%B3%E5%84%AA)+(%E6%9D%B1%E4%BA%AC+OR+%E5%A4%A7%E9%98%AA)+when:21d&hl=ja&gl=JP&ceid=JP:ja'
  },
  {
    region: 'jp', lang: 'zh', hintCat: 'news',
    url: 'https://news.google.com/rss/search?q=(%E6%BC%94%E5%94%B1%E6%9C%83+OR+%E5%B7%A1%E6%BC%94+OR+%E8%A6%8B%E9%9D%A2%E6%9C%83+OR+%E5%BF%AB%E9%96%83%E5%BA%97)+(%E6%9D%B1%E4%BA%AC%E5%B7%A8%E8%9B%8B+OR+%E6%97%A5%E6%9C%AC%E5%B7%A1%E6%BC%94+OR+%E5%A4%A7%E9%98%AA%E5%B7%A8%E8%9B%8B+OR+%E6%97%A5%E6%9C%AC%E6%BC%94%E5%94%B1%E6%9C%83)+when:21d&hl=zh-HK&gl=HK&ceid=HK:zh-Hant'
  },

  // ===== 🇰🇷 韓國遠征 =====
  {
    region: 'kr', lang: 'ko', hintCat: 'ticket',
    url: 'https://news.google.com/rss/search?q=(%22%ED%8B%B0%EC%BC%93+%EC%98%A4%ED%94%88%22+OR+%22%EC%84%A0%EC%98%88%EB%A7%A4%22+OR+%22%EC%9D%BC%EB%B0%98+%EC%98%88%EB%A7%A4%22+OR+%EC%9D%B8%ED%84%B0%ED%8C%8C%ED%81%AC+OR+%EB%A9%9C%EB%A1%A0%ED%8B%B0%EC%BC%93)+(%EC%BD%98%EC%84%9C%ED%8A%B8+OR+%ED%8C%AC%EB%AF%B8%ED%8C%85)+when:30d&hl=ko&gl=KR&ceid=KR:ko'
  },
  {
    region: 'kr', lang: 'ko', hintCat: 'event',
    url: 'https://news.google.com/rss/search?q=(%ED%8C%AC%EB%AF%B8%ED%8C%85+OR+%ED%8C%9D%EC%97%85%EC%8A%A4%ED%86%A0%EC%96%B4+OR+%ED%8C%AC%EC%82%AC%EC%9D%B8%ED%9A%8C)+(%EA%B0%80%EC%88%98+OR+%EC%95%84%EC%9D%B4%EB%8F%8C+OR+%EB%B0%B0%EC%9A%B0+OR+%EA%B7%B8%EB%A3%B9)+(%EC%84%9C%EC%9A%B8+OR+%EC%84%B1%EC%88%98+OR+%EB%8D%94%ED%98%84%EB%8C%80)+when:21d&hl=ko&gl=KR&ceid=KR:ko'
  },
  {
    region: 'kr', lang: 'zh', hintCat: 'news',
    url: 'https://news.google.com/rss/search?q=(site:koreastardaily.com+OR+%E9%A6%96%E7%88%BE%E6%BC%94%E5%94%B1%E6%9C%83+OR+%E9%9F%93%E5%9C%8B%E6%BC%94%E5%94%B1%E6%9C%83+OR+KSPO)+(%E6%BC%94%E5%94%B1%E6%9C%83+OR+%E8%A6%8B%E9%9D%A2%E6%9C%83+OR+%E5%BF%AB%E9%96%83+OR+%E9%96%8B%E8%B3%A3+OR+%E5%B7%A1%E6%BC%94)+when:21d&hl=zh-HK&gl=HK&ceid=HK:zh-Hant'
  }
];

const NOISE_PATTERNS = [
  /賽馬會|浪漫勇士|馬迷|馬術|騎術|足球|英超|NBA|籃球|棒球交流賽|中職選秀|羽球|網球|高爾夫|馬拉松|飲食業界|市道|樓市|股市|港股|立法會|財政預算|英雄聯盟|電競選手|Faker|聖誕好去處|冬日奇幻|深圳南山|動漫活動|僑界|文化訪問團|多啦A夢|小丸子|San‑X|寶可夢|麵包超人|死亡筆記|OpenAI|ChatGPT|補習天王|經濟通|專題透視|DJI|Osmo|雲台|身體保養|香草爽膚水|護膚品|彩妝|氣墊|迪士尼樂園|黨員見面會|入黨|買動漫|棕色塵埃|愛用香水|網購騙案|假客服|復仇者聯盟|迷你裙|遮擋位|滯銷|應援經濟學|逆向影響|買必買清單/i,
  /セレッソ|Jリーグ|J1|サッカー|プロ野球|万博公式|Motor Fan|自動車|unnamed\s*\(|アビスパ|スニーカー|バーガー|アパレル限定|冬ボーナス|オタ友|突撃インタビュー/i,
  /축구|야구|증시|부동산|정치|국회|와인 팝업|소리꾼|웹툰.*팝업|치킨|햄버거/i
];

const MUST_MATCH_EVENT = /演唱會|音樂會|開唱|開騷|個唱|巡演|巡迴|攻蛋|見面會|簽唱會|簽名會|簽售會|簽書會|一日店長|啦啦隊|李多慧|李珠珢|安芝儇|邊荷律|李雅英|河智媛|林襄|峮峮|快閃店|快閃|商場|嘉賓|首映|謝票|搶飛|搶票|公售|優先訂票|售票|開賣|啟售|門票|拓元|KKTIX|Cityline|紅館|啟德|亞博|巨蛋|追星|MIRROR|COLLAR|韓星|日星|歌手|偶像|男團|女團|樂團|樂隊|專輯|新歌|ライブ|ツアー|コンサート|ファンミ|来日公演|アリーナ|ドーム|チケット|ポップアップ|サイン会|콘서트|팬미팅|선예매|예매|티켓|투어|공연|팝업|사인회|매진/i;

const VENUE_RULES = [
  { key: '啟德體育園', re: /啟德體育園|啟德主場館|啟德體藝館|Kai Tak/i },
  { key: '紅館', re: /紅館|香港體育館|Coliseum/i },
  { key: '亞博', re: /亞博|亞洲國際博覽館|AsiaWorld/i },
  { key: '西九', re: /西九|竹翠公園/i },
  { key: '澳門綜藝館', re: /澳門|銀河綜藝館|威尼斯人|倫敦人/i },
  { key: '朗豪坊', re: /朗豪坊/i },
  { key: '海港城', re: /海港城/i },
  { key: '時代廣場', re: /時代廣場/i },
  { key: 'K11 / 商場', re: /K11|又一城|新城市廣場|太古城|APM|MCP|商場/i },
  { key: '台北大巨蛋', re: /台北大巨蛋|臺北大巨蛋|大巨蛋/i },
  { key: '台北小巨蛋', re: /台北小巨蛋|小巨蛋/i },
  { key: '北流 / Zepp', re: /北流|台北流行音樂中心|Zepp/i },
  { key: '華山 / 信義區', re: /華山|信義區|西門町|松菸/i },
  { key: '高雄世運/巨蛋', re: /高雄世運|高雄巨蛋|駁二/i },
  { key: '台南 / 台中', re: /台南|臺南|台中|臺中/i },
  { key: '東京巨蛋', re: /東京巨蛋|東京ドーム/i },
  { key: '大阪巨蛋', re: /大阪巨蛋|京セラドーム|大阪/i },
  { key: '橫濱/埼玉', re: /橫濱|横浜|Kアリーナ|さいたま|埼玉/i },
  { key: '東京/澀谷', re: /武道館|東京|渋谷|原宿|新宿/i },
  { key: 'KSPO DOME', re: /KSPO|올림픽체조경기장|奧林匹克體操/i },
  { key: '高尺巨蛋', re: /高尺|고척/i },
  { key: '首爾/聖水', re: /聖水|성수|더현대|現代百貨/i },
  { key: '首爾', re: /首爾|서울|弘大|홍대/i }
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function classifyEvent(title, hintCat = 'news') {
  const isTicket = /搶飛|搶票|開賣|啟售|公售|公開發售|預售|優先訂票|優先購票|售票資訊|售票時間|售票懶人包|購票連結|門券攻略|門票攻略|搶票攻略|門票.*起|拓元|KKTIX|Cityline|城市售票|快達票|寬宏|ibon|티켓\s*오픈|선예매|일반\s*예매|예매\s*오픈|티켓팅|인터파크|멜론티켓|チケット先行|一般発売|抽選受付|先行受付|ファンクラブ先行|チケット販売/i.test(title);
  const isPopOrSign = /一日店長|啦啦隊|簽書會|快閃店|快閃|POP[\s-]?UP|期間限定店|期間限定|팝업스토어|팝업|ポップアップ|簽唱會|簽名會|簽售會|사인회|サイン会|見面會|Fan\s*Meeting|ファンミーティング|ファンミ|팬미팅|首映禮|謝票|擊掌|ハイタッチ|現身商場|商場活動|剪綵|亮燈儀式|應援展|生日應援/i.test(title);
  const isSoldOutRecap = /全數售罄|全數完售|秒殺完售|매진|完売/i.test(title) && !/加場|加開|開賣|公售|追加|取消票|취소표/i.test(title);

  if (isTicket && !isSoldOutRecap) return 'ticket';
  if (isPopOrSign) return 'event';
  if (hintCat === 'ticket' && /門票|售票|票價|チケット|티켓|예매/i.test(title) && !isSoldOutRecap) return 'ticket';
  if (hintCat === 'event' && /商場|現身|見面|快閃|簽|活動|ファン|팝업/i.test(title)) return 'event';
  return 'news';
}

function extractVenue(title) {
  for (const rule of VENUE_RULES) {
    if (rule.re.test(title)) return rule.key;
  }
  return '';
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toIsoDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Smart date extraction supporting:
 *   - 12/25, 1/9, 12.22 (HK01 dot format), 12月22日, 12월 23일
 *   - Relative cues anchored to article pubDate: "今日", "今晚", "오늘(18일)", "明開賣", "明搶票"
 * Fixes cross-year bug: if today is Dec 2026 and date is 12/23, it stays 2026-12-23 even if title says "2027演唱會"!
 */
function extractDateHint(title, pubTs) {
  const pub = new Date(pubTs || Date.now());
  const pubY = pub.getFullYear();
  const pubM = pub.getMonth() + 1;

  // 0. Explicit 4-digit year + month/day (e.g. "2027年4月21日" or "2027/04/21")
  const explicitYearMatch = title.match(/(202[5-9])\s*[年\/\.]\s*(1[0-2]|[1-9])\s*[月\/\.]\s*([12]\d|3[01]|[1-9])(?:\s*[至\-–~、]\s*(?:[12]\d|3[01]|[1-9]))?\s*日?/);
  if (explicitYearMatch) {
    const year = Number(explicitYearMatch[1]);
    const month = Number(explicitYearMatch[2]);
    const day = Number(explicitYearMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { eventDate: `${year}-${pad2(month)}-${pad2(day)}`, eventDateLabel: `${month}/${day}` };
    }
  }

  // 1. Prefer dates right next to sale keywords ("12/25開賣", "12.22終極公售", "1/9啟售", "12月11日公開發售")
  const saleFocused = title.match(/(?:至|於)?(1[0-2]|[1-9])(?:\s*[\/\.月]\s*)([12]\d|3[01]|[1-9])(?:日)?(?=\s*(?:拓元|ibon|KKTIX|Cityline|URBTIX|全面|正式|終極|會員|優先|公售|公開|開賣|開搶|啟售|預售|搶飛|搶票))/);
  const patterns = [
    saleFocused ? null : /(?:^|[^\d])(1[0-2]|[1-9])\s*[\/\.]\s*([12]\d|3[01]|[1-9])(?:[^\d]|$)/,
    /(1[0-2]|[1-9])\s*月\s*([12]\d|3[01]|[1-9])(?:\s*[至\-–~、]\s*(?:[12]\d|3[01]|[1-9]))?\s*日/,
    /(1[0-2]|[1-9])\s*월\s*([12]\d|3[01]|[1-9])\s*일/
  ].filter(Boolean);

  let match = saleFocused;
  if (!match) {
    for (const re of patterns) {
      const m = title.match(re);
      if (m) { match = m; break; }
    }
  }

  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      // Universal cross-year inference anchored to article publish date:
      // - Within past 45 days in pubY (e.g. Dec 27 article mentioning Dec 11 public sale) stays pubY (never rolls +348 days!)
      // - Earlier than -45 days in pubY (e.g. Dec 27 article mentioning Jan 9 / Apr 21) rolls to pubY + 1
      // - More than +300 days ahead in pubY (e.g. Jan 5 article mentioning Dec 28) rolls back to pubY - 1
      const dSame = new Date(pubY, month - 1, day);
      const diffSameDays = (dSame.getTime() - pub.getTime()) / 86400000;
      let year = pubY;
      if (diffSameDays < -45) {
        year = pubY + 1;
      } else if (diffSameDays > 300) {
        year = pubY - 1;
      }
      return {
        eventDate: `${year}-${pad2(month)}-${pad2(day)}`,
        eventDateLabel: `${month}/${day}`
      };
    }
  }

  // 2. Korean "오늘(18일)" / "오늘(21일)"
  const krDay = title.match(/오늘\s*\((\d{1,2})일\)/);
  if (krDay) {
    const d = Number(krDay[1]);
    if (d >= 1 && d <= 31) {
      return { eventDate: `${pubY}-${pad2(pubM)}-${pad2(d)}`, eventDateLabel: `${pubM}/${d}` };
    }
  }

  // 3. Relative cues anchored to pubDate ("今晚...開唱" / "今起公開發售" / "今日預售" / "오늘 선예매" / "明開賣")
  if (/今晚.{0,12}(?:開唱|開騷|再釋票)|今起公開發售|今日預售|今日開賣|今日公售|오늘.{0,10}(?:선예매|티켓팅|오픈)/i.test(title)) {
    return { eventDate: toIsoDate(pub), eventDateLabel: `${pubM}/${pub.getDate()}` };
  }
  if (/明開賣|明日開賣|明搶票|明日搶票|明公售|明日公售/i.test(title)) {
    const next = new Date(pub.getTime() + 86400000);
    return { eventDate: toIsoDate(next), eventDateLabel: `${next.getMonth() + 1}/${next.getDate()}` };
  }

  return { eventDate: '', eventDateLabel: '' };
}

/**
 * Determine whether a ticket item is 'upcoming' (未來／開搶中) or 'expired' (已過期)
 */
function computeSaleStatus(item, now = new Date()) {
  const todayIso = toIsoDate(now);
  if (item.eventDate) {
    return item.eventDate < todayIso ? 'expired' : 'upcoming';
  }
  if (/全數售罄|全數完售|圓滿落幕|完滿結束|完美落幕|已結束|매진|完売|抽籤結果/i.test(item.title)) {
    return 'expired';
  }
  const ageDays = (now.getTime() - item.ts) / 86400000;
  if (ageDays > 14) {
    return 'expired';
  }
  return 'upcoming';
}

function bigrams(str) {
  const stripped = str
    .replace(/門票攻略|搶票攻略|門券攻略|購票連結|座位表|優先及公售|優先訂票|優先購票|公開發售|搶票懶人包|售票資訊|售票時間|一次看|不斷更新|附連結|連結|香港站|澳門站|台北站|高雄站|紅館|亞博|啟德|香港|澳門|演唱會|202[5-8]/g, '');
  const clean = stripped.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i++) set.add(clean.slice(i, i + 2));
  return set;
}

function isTooSimilar(aTitle, bTitle) {
  if (aTitle.trim().toLowerCase() === bTitle.trim().toLowerCase()) return true;
  const a = bigrams(aTitle);
  const b = bigrams(bTitle);
  if (a.size < 2 || b.size < 2) return a.size > 0 && b.size > 0 && [...a].every((g) => b.has(g));
  let inter = 0;
  for (const g of a) if (b.has(g)) inter++;
  return inter / Math.min(a.size, b.size) >= 0.42;
}

function parseRss(xml, meta) {
  const items = [];
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const block of blocks) {
    const rawTitle = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
    const pubDateStr = decodeXml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
    const source = decodeXml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '') || meta.directSource || '';
    if (!rawTitle || !link || rawTitle.length < 8) continue;

    let title = rawTitle;
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`).length).trim();
    } else if (!meta.directSource) {
      title = title.replace(/\s+-\s+[^-]{2,28}$/, '').trim();
    }

    if (NOISE_PATTERNS.some((re) => re.test(title))) continue;
    if (!MUST_MATCH_EVENT.test(title)) continue;
    if (meta.hkStrict && /高雄|台北|臺北|小巨蛋|大巨蛋|拓元|廣州|深圳|上海|北京|江門|佛山|肇慶|珠海|東莞|中山|惠州|成都|重慶|杭州|武漢|南京|廈門|長沙|西安|蘇州/i.test(title) && !/香港|紅館|啟德|亞博|澳門/i.test(title)) {
      continue;
    }

    const ts = Date.parse(pubDateStr) || Date.now();
    const hash = crypto.createHash('sha256').update(link).digest('hex').slice(0, 12);
    const { eventDate, eventDateLabel } = extractDateHint(title, ts);
    const category = classifyEvent(title, meta.hintCat);

    const item = {
      id: `${meta.region}-${hash}`,
      region: meta.region,
      lang: meta.lang,
      category,
      venue: extractVenue(title),
      eventDate,
      eventDateLabel,
      title,
      source: source || '公開新聞來源',
      url: link,
      publishedAt: new Date(ts).toISOString(),
      ts
    };
    item.saleStatus = computeSaleStatus(item);
    items.push(item);
  }
  return items;
}

async function fetchWithRetry(url, tries = 3) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
          'Accept': 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
          'Accept-Language': 'zh-HK,zh-TW;q=0.9,en-US;q=0.8,en;q=0.7'
        },
        signal: AbortSignal.timeout(12000)
      });
      if (res.ok) return await res.text();
      lastErr = new Error(`HTTP ${res.status}`);
      if ([429, 500, 502, 503, 504].includes(res.status) && i + 1 < tries) {
        const waitMs = (i + 1) * 3200;
        await sleep(waitMs);
        continue;
      }
      throw lastErr;
    } catch (err) {
      lastErr = err;
      if (i + 1 < tries) {
        const waitMs = (i + 1) * 3200;
        await sleep(waitMs);
        continue;
      }
      throw lastErr;
    }
  }
  return '';
}

function loadPreviousFeedItems() {
  const candidates = [
    path.join(root, 'data', 'events.json'),
    path.join(root, 'support-site', 'data', 'events.json')
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const prev = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (Array.isArray(prev.items) && prev.items.length > 0) {
        return prev.items.map((it) => {
          const ts = Date.parse(it.publishedAt) || Date.now();
          const hydrated = { ...it, ts };
          if (hydrated.category === 'ticket') {
            hydrated.saleStatus = computeSaleStatus(hydrated);
          }
          return hydrated;
        });
      }
    } catch (_) {}
  }
  return [];
}

function loadExistingTranslationCache() {
  const cache = new Map();
  const candidates = [
    path.join(root, 'data', 'events.json'),
    path.join(root, 'support-site', 'data', 'events.json')
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const prev = JSON.parse(fs.readFileSync(p, 'utf8'));
      for (const it of (prev.items || [])) {
        if (it && it.title && it.titleZh && it.titleZh !== it.title) {
          cache.set(it.title, it.titleZh);
        }
      }
    } catch (_) {}
  }
  return cache;
}

async function translateBatchClients5(texts, sl) {
  const params = new URLSearchParams();
  for (const t of texts) params.append('q', t);
  const res = await fetch(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${sl}&tl=zh-TW`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    },
    body: params,
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`clients5 HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length !== texts.length) {
    throw new Error(`clients5 length mismatch (${Array.isArray(data) ? data.length : 'non-array'} vs ${texts.length})`);
  }
  return data.map((entry) => (Array.isArray(entry) ? String(entry[0] || '') : String(entry || '')).trim());
}

async function translateBatchGtx(texts, sl) {
  const sanitized = texts.map((t) => t.replace(/[\r\n]+/g, ' ').trim());
  const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=zh-TW&dt=t`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    },
    body: new URLSearchParams({ q: sanitized.join('\n') }),
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`gtx HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error('gtx bad payload');
  const joined = data[0].map((part) => part[0] || '').join('');
  const lines = joined.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines.length !== texts.length) throw new Error(`gtx line mismatch (${lines.length} vs ${texts.length})`);
  return lines;
}

async function translateSingleFallback(text, sl) {
  // Try clients5 single -> gtx single -> lingva proxies
  const attempts = [
    async () => {
      const r = await translateBatchClients5([text], sl);
      return r[0] || '';
    },
    async () => {
      const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=zh-TW&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return '';
      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return '';
      return data[0].map((part) => part[0] || '').join('').trim();
    },
    async () => {
      for (const host of ['https://lingva.ml', 'https://lingva.lunar.icu']) {
        try {
          const res = await fetch(`${host}/api/v1/${sl}/zh_HANT/${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(7000) });
          if (res.ok) {
            const j = await res.json();
            if (j && j.translation) return String(j.translation).trim();
          }
        } catch (_) {}
      }
      return '';
    }
  ];
  for (const fn of attempts) {
    try {
      const out = await fn();
      if (out) return out;
    } catch (_) {}
  }
  return '';
}

async function translateForeignItems(items) {
  const cache = loadExistingTranslationCache();
  const foreign = items.filter((it) => it.lang === 'ja' || it.lang === 'ko');
  const stats = { cache: 0, clients5: 0, gtx: 0, single: 0 };

  // Layer 0: reuse cached translations
  const todo = [];
  for (const it of foreign) {
    if (it.titleZh && it.titleZh !== it.title) continue;
    const cached = cache.get(it.title);
    if (cached) {
      it.titleZh = cached;
      stats.cache += 1;
    } else {
      todo.push(it);
    }
  }

  // Group remaining by language and translate in polite batches of 10
  for (const sl of ['ja', 'ko']) {
    const group = todo.filter((it) => it.lang === sl);
    for (let i = 0; i < group.length; i += 10) {
      const chunk = group.slice(i, i + 10);
      const texts = chunk.map((it) => it.title);
      if (i > 0) await sleep(1400);

      let ok = false;
      // Layer 1: clients5 native multi-q batch
      try {
        const res = await translateBatchClients5(texts, sl);
        res.forEach((zh, idx) => {
          if (zh) {
            chunk[idx].titleZh = zh;
            stats.clients5 += 1;
          }
        });
        ok = true;
      } catch (err1) {
        console.warn(`[fetch-events] clients5 batch (${sl}) fallback:`, err1.message);
      }

      // Layer 2: gtx newline batch
      if (!ok) {
        await sleep(1200);
        try {
          const res = await translateBatchGtx(texts, sl);
          res.forEach((zh, idx) => {
            if (zh) {
              chunk[idx].titleZh = zh;
              stats.gtx += 1;
            }
          });
          ok = true;
        } catch (err2) {
          console.warn(`[fetch-events] gtx batch (${sl}) fallback:`, err2.message);
        }
      }

      // Layer 3: polite single-item fallback for any still-untranslated items
      for (const it of chunk) {
        if (it.titleZh) continue;
        await sleep(500);
        const zh = await translateSingleFallback(it.title, sl);
        if (zh) {
          it.titleZh = zh;
          stats.single += 1;
        }
      }
    }
  }

  const totalTranslated = foreign.filter((it) => Boolean(it.titleZh)).length;
  console.log(`[fetch-events] Auto-translated ${totalTranslated}/${foreign.length} JP/KR headlines -> 繁體中文`, JSON.stringify(stats));
}

async function run() {
  const prevItems = loadPreviousFeedItems();
  const all = [];
  let sourceSuccessCount = 0;
  for (let idx = 0; idx < SOURCES.length; idx++) {
    const s = SOURCES[idx];
    if (idx > 0) await sleep(2200);
    try {
      const xml = await fetchWithRetry(s.url);
      const parsed = parseRss(xml, s);
      console.log(`[fetch-events] ${s.region}/${s.hintCat}/${s.lang}: ${parsed.length} items`);
      if (parsed.length > 0) sourceSuccessCount += 1;
      all.push(...parsed);
    } catch (err) {
      console.warn(`[fetch-events] Error for ${s.region}/${s.hintCat}/${s.lang}:`, err.message);
    }
  }

  // Prioritize upcoming items before expired items when filling quotas
  all.sort((a, b) => {
    if (a.category === 'ticket' && b.category === 'ticket' && a.saleStatus !== b.saleStatus) {
      return a.saleStatus === 'upcoming' ? -1 : 1;
    }
    return b.ts - a.ts;
  });

  // Per-region & per-category quotas (for tickets: up to 12 upcoming + 4 expired)
  const acceptedByRegion = { hk: [], tw: [], jp: [], kr: [] };
  const counts = {
    hk: { ticketUpcoming: 0, ticketExpired: 0, event: 0, news: 0 },
    tw: { ticketUpcoming: 0, ticketExpired: 0, event: 0, news: 0 },
    jp: { ticketUpcoming: 0, ticketExpired: 0, event: 0, news: 0 },
    kr: { ticketUpcoming: 0, ticketExpired: 0, event: 0, news: 0 }
  };

  function tryAccept(item) {
    const r = item.region;
    const c = item.category;
    const bucket = counts[r];
    if (!bucket) return false;

    if (c === 'ticket') {
      const key = item.saleStatus === 'expired' ? 'ticketExpired' : 'ticketUpcoming';
      const cap = key === 'ticketUpcoming' ? 12 : 4;
      if (bucket[key] >= cap) return false;
      if (acceptedByRegion[r].some((ex) => isTooSimilar(ex.title, item.title))) return false;
      acceptedByRegion[r].push(item);
      bucket[key] += 1;
      return true;
    }
    if (bucket[c] >= 10) return false;
    if (acceptedByRegion[r].some((ex) => isTooSimilar(ex.title, item.title))) return false;
    acceptedByRegion[r].push(item);
    bucket[c] += 1;
    return true;
  }

  for (const item of all) {
    tryAccept(item);
  }

  // Anti-wipe per-bucket retention: if any (region, category) got 0 fresh items (e.g. Google News HTTP 503),
  // preserve healthy items from the previous events.json so live users NEVER see an empty feed.
  if (prevItems.length > 0) {
    const prevSorted = [...prevItems].sort((a, b) => {
      if (a.category === 'ticket' && b.category === 'ticket' && a.saleStatus !== b.saleStatus) {
        return a.saleStatus === 'upcoming' ? -1 : 1;
      }
      return b.ts - a.ts;
    });

    const emptyBuckets = new Set();
    for (const r of ['hk', 'tw', 'jp', 'kr']) {
      if (counts[r].ticketUpcoming + counts[r].ticketExpired === 0) emptyBuckets.add(`${r}/ticket`);
      if (counts[r].event === 0) emptyBuckets.add(`${r}/event`);
      if (counts[r].news === 0) emptyBuckets.add(`${r}/news`);
    }

    if (emptyBuckets.size > 0) {
      let retained = 0;
      for (const oldItem of prevSorted) {
        if (!emptyBuckets.has(`${oldItem.region}/${oldItem.category}`)) continue;
        if (tryAccept(oldItem)) retained += 1;
      }
      console.warn(`[fetch-events] Retained ${retained} cached items for empty buckets: ${[...emptyBuckets].join(', ')}`);
    }
  }

  const deduped = [...acceptedByRegion.hk, ...acceptedByRegion.tw, ...acceptedByRegion.jp, ...acceptedByRegion.kr]
    .sort((a, b) => b.ts - a.ts)
    .map(({ ts, ...clean }) => clean);

  // Final safety guard: never overwrite a healthy feed with a near-empty feed during widespread upstream outage
  if (prevItems.length >= 25 && deduped.length < Math.floor(prevItems.length * 0.4) && sourceSuccessCount <= 2) {
    console.warn(`[fetch-events] Upstream outage guard triggered (${deduped.length} vs previous ${prevItems.length}); aborting write to preserve existing events.json.`);
    return;
  }

  // Translate all JP & KR headlines into Traditional Chinese statically (0ms on user device)
  await translateForeignItems(deduped);

  const payload = {
    schemaVersion: 4,
    generatedAt: new Date().toISOString(),
    counts,
    items: deduped
  };

  const targets = [path.join(root, 'data', 'events.json')];
  if (fs.existsSync(path.join(root, 'support-site'))) {
    targets.push(path.join(root, 'support-site', 'data', 'events.json'));
  }
  for (const target of targets) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }
  console.log(`[fetch-events] Saved ${deduped.length} items:`, JSON.stringify(counts));
}

run();
