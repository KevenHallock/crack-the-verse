// Turns "1 John 5:18" into "1JN.5.18" for YouVersion
const BOOKS={GEN:'genesis gen ge gn',EXO:'exodus exod exo ex',LEV:'leviticus lev le lv',NUM:'numbers num nu nm',DEU:'deuteronomy deut deu dt',JOS:'joshua josh jos',JDG:'judges judg jdg jg',RUT:'ruth rut ru',
'1SA':'1samuel 1sam 1sa','2SA':'2samuel 2sam 2sa','1KI':'1kings 1kgs 1ki','2KI':'2kings 2kgs 2ki','1CH':'1chronicles 1chron 1chr 1ch','2CH':'2chronicles 2chron 2chr 2ch',EZR:'ezra ezr',NEH:'nehemiah neh ne',EST:'esther esth est',JOB:'job jb',
PSA:'psalms psalm psa ps pss',PRO:'proverbs prov pro pr prv',ECC:'ecclesiastes eccl ecc ec',SNG:'songofsolomon songofsongs song sos sng',ISA:'isaiah isa is',JER:'jeremiah jer je',LAM:'lamentations lam la',EZK:'ezekiel ezek eze ezk',DAN:'daniel dan da dn',
HOS:'hosea hos ho',JOL:'joel joe jl',AMO:'amos amo am',OBA:'obadiah obad oba ob',JON:'jonah jon jnh',MIC:'micah mic',NAM:'nahum nah nam',HAB:'habakkuk hab',ZEP:'zephaniah zeph zep',HAG:'haggai hag',ZEC:'zechariah zech zec',MAL:'malachi mal',
MAT:'matthew matt mat mt',MRK:'mark mrk mk mar',LUK:'luke luk lk',JHN:'john jhn jn joh',ACT:'acts act ac',ROM:'romans rom ro rm',
'1CO':'1corinthians 1cor 1co','2CO':'2corinthians 2cor 2co',GAL:'galatians gal ga',EPH:'ephesians eph',PHP:'philippians phil php',COL:'colossians col',
'1TH':'1thessalonians 1thess 1th','2TH':'2thessalonians 2thess 2th','1TI':'1timothy 1tim 1ti','2TI':'2timothy 2tim 2ti',TIT:'titus tit',PHM:'philemon phlm phm',HEB:'hebrews heb',JAS:'james jas jam',
'1PE':'1peter 1pet 1pe','2PE':'2peter 2pet 2pe','1JN':'1john 1jn 1jo','2JN':'2john 2jn 2jo','3JN':'3john 3jn 3jo',JUD:'jude jud',REV:'revelation revelations rev re'};
const BOOKIDX={};for(const k in BOOKS)for(const n of BOOKS[k].split(' '))BOOKIDX[n]=k;
function toUsfm(ref){
 const m=String(ref).trim().toLowerCase().replace(/^(i{1,3})\s+/,(x,r)=>r.length+' ').replace(/^(first|second|third)\s+/,(x,w)=>({first:1,second:2,third:3})[w]+' ').match(/^([1-3]?\s*[a-z. ]+?)\s*(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
 if(!m)return null;const b=BOOKIDX[m[1].replace(/[ .]/g,'')];if(!b)return null;
 return b+'.'+m[2]+'.'+m[3]+(m[4]&&+m[4]>+m[3]?'-'+m[4]:'');
}
if(typeof module!=='undefined')module.exports={toUsfm};
