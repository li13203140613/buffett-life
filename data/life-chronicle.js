window.BuffettApp = window.BuffettApp || {};

(function () {
  const START_YEAR = 1930;
  const START_MONTH = 8;
  const END_YEAR = 2025;
  const END_MONTH = 12;

  function computeAge(year, month) {
    const m = typeof month === 'number' ? month : 8;
    return m >= 8 ? Math.max(0, year - START_YEAR) : Math.max(0, year - START_YEAR - 1);
  }

  // Explicit mapping from the 20 historical chapters to their integer decision year
  const CHAPTER_YEARS = {
    1: 1936,
    2: 1942,
    3: 1950,
    4: 1956,
    5: 1958,
    6: 1963,
    7: 1965,
    8: 1969,
    9: 1972,
    10: 1973,
    11: 1988,
    12: 1993,
    13: 1999,
    14: 2004,
    15: 2008,
    16: 2008,
    17: 2011,
    18: 2016,
    19: 2020,
    20: 2024,
  };

  // Exact historical (year, month) trigger dates for the 20 chapters
  const CHAPTER_DATES = {
    1: { year: 1936, month: 7 },
    2: { year: 1942, month: 3 },
    3: { year: 1950, month: 9 },
    4: { year: 1956, month: 5 },
    5: { year: 1958, month: 4 },
    6: { year: 1963, month: 11 },
    7: { year: 1965, month: 5 },
    8: { year: 1969, month: 5 },
    9: { year: 1972, month: 1 },
    10: { year: 1973, month: 5 },
    11: { year: 1988, month: 9 },
    12: { year: 1993, month: 11 },
    13: { year: 1999, month: 7 },
    14: { year: 2004, month: 8 },
    15: { year: 2008, month: 9 },
    16: { year: 2008, month: 10 },
    17: { year: 2011, month: 11 },
    18: { year: 2016, month: 5 },
    19: { year: 2020, month: 4 },
    20: { year: 2024, month: 8 },
  };

  // Authentic year-by-year bilingual chronicle (1930–2025, 96 years)
  // Optional tag: 'story' | 'lunch' | 'speech' | 'quote' | 'milestone'
  const YEAR_EVENTS = {
    1930: {
      tag: 'milestone',
      zh: '8月30日生于内布拉斯加州奥马哈，大萧条阴云正笼罩全美。',
      en: 'Born Aug 30 in Omaha, Nebraska, as the Great Depression deepens.',
    },
    1931: {
      zh: '父亲霍华德失去银行工作，变卖积蓄创办小型证券经纪行。',
      en: 'Father Howard loses his bank job and starts a tiny brokerage.',
    },
    1932: {
      zh: '道琼斯指数跌至大萧条谷底，家里餐桌常讨论节俭与信用。',
      en: 'The Dow hits its Depression trough; thrift dominates family talk.',
    },
    1933: {
      zh: '妹妹伯蒂出生，你在祖父的巴菲特杂货店后屋听大人算账。',
      en: 'Sister Bertie is born; you listen to ledgers at Grandpa’s grocery.',
    },
    1934: {
      zh: '四岁便迷上数字，常拿着粉笔在地板上反复写下车牌号。',
      en: 'Fascinated by numbers at four, chalking license plates on the floor.',
    },
    1935: {
      zh: '在社区里摆摊卖口香糖，发现单卖利润低却学会了找零与周转。',
      en: 'Sells packs of chewing gum door-to-door, learning margins early.',
    },
    1936: {
      tag: 'story',
      zh: '用25美分从祖父店里批来六瓶可口可乐，逐瓶零售赚到第一笔5美分利差。',
      en: 'Buys a 6-pack of Coke for 25¢ and sells each bottle for 5¢.',
    },
    1937: {
      zh: '在奥马哈图书馆反复翻阅《赚1000美元的一千种方法》，第一次领悟复利魔力。',
      en: 'Devours "One Thousand Ways to Make $1000" at the Omaha library, discovering compounding.',
    },
    1938: {
      tag: 'story',
      zh: '在赛马场捡拾被丢弃的彩票，还和朋友印了一张名为《马厩少年精选》的预测小报。',
      en: 'Collects discarded racetrack stubs and prints a neighborhood tip sheet, "Stable Boy Selections."',
    },
    1939: {
      zh: '二战在欧洲爆发，你在街头卖花生与爆米花，把每一枚硬币存进储蓄罐。',
      en: 'WWII erupts in Europe; you sell peanuts and popcorn, saving every coin.',
    },
    1940: {
      zh: '十岁开始在加油站收集废弃瓶盖并分类统计，用数据研究全美最畅销的汽水品牌。',
      en: 'At ten, collects discarded bottle caps at gas stations to tally America’s best-selling soda.',
    },
    1941: {
      tag: 'story',
      zh: '11岁随父亲参观纽约证券交易所，偶遇高盛掌门西德尼·温伯格，对方竟与你畅聊半小时并问你看好哪只股。',
      en: 'At 11, visits the NYSE with Dad and meets Goldman Sachs chief Sidney Weinberg, who chats with you for 30 minutes.',
    },
    1942: {
      tag: 'milestone',
      zh: '与姐姐凑钱以每股38.25美元买下人生第一只股票——城市服务优先股，首次领教过早卖出的教训。',
      en: 'Buys first stock with sister Doris: three shares of Cities Service Preferred at $38.25.',
    },
    1943: {
      zh: '父亲当选国会议员，全家搬去华盛顿特区，你开始规划清晨的送报路线。',
      en: 'Father elected to Congress; family moves to D.C., where you map out dawn paper routes.',
    },
    1944: {
      tag: 'story',
      zh: '14岁凌晨骑车送《华盛顿邮报》，留下人生第一份联邦税表：申报收入 $592.50、缴税 $7，还精明地把 $35 自行车杂费和 $10 修表费列为工作抵扣。',
      en: 'At 14, delivers The Washington Post at dawn and files his first tax return ($592.50 income, $7 tax), deducting $35 for bike expenses and $10 for watch repair.',
    },
    1945: {
      zh: '用送报攒下的 $1,200 买下内布拉斯加40英亩农田，租给佃农分成，成为15岁小地主。',
      en: 'Buys 40 acres of Nebraska farmland for $1,200 from paper-route savings, leasing it out for crop share.',
    },
    1946: {
      tag: 'story',
      zh: '16岁和朋友花 $25 买下二手弹珠机放进理发店与老板五五分成，几个月内便拓展到 3 家理发店。',
      en: 'At 16, buys a $25 used pinball machine with a friend, splits profits 50/50 with a barber, and expands to 3 shops in months.',
    },
    1947: {
      zh: '高中毕业时已攒下 $5,000，勉强听从父亲建议入读宾夕法尼亚大学沃顿商学院。',
      en: 'Graduates high school with $5,000 saved and enrolls reluctantly at Wharton.',
    },
    1948: {
      zh: '在沃顿觉得教授讲得不如自己读过的财报实用，决定转回内布拉斯加大学。',
      en: 'Finds Wharton lectures less useful than real financial filings and transfers back to Nebraska.',
    },
    1949: {
      tag: 'milestone',
      zh: '在书店买到本杰明·格雷厄姆的《聪明的投资者》，仿佛黑暗中骤然亮起一生灯塔。',
      en: 'Buys Benjamin Graham’s "The Intelligent Investor"—a lifelong lightning bolt of clarity.',
    },
    1950: {
      zh: '被哈佛商学院拒录，转而考入哥伦比亚商学院，成为格雷厄姆唯一拿 A+ 的得意门生。',
      en: 'Rejected by Harvard, enrolls at Columbia Business School and earns Graham’s rare A+.',
    },
    1951: {
      tag: 'story',
      zh: '21岁因极度害怕公开演讲，花 $100 报名戴尔·卡内基演讲班——至今办公室挂的不是哥大文凭而是这张结业证。',
      en: 'Terrified of public speaking at 21, pays $100 for a Dale Carnegie course—the diploma still hangs in his office instead of Columbia’s.',
    },
    1952: {
      zh: '与苏珊·汤普森在奥马哈完婚，一边在父亲经纪行工作，一边在夜校教授投资课练胆。',
      en: 'Marries Susan Thompson in Omaha and teaches evening investing classes to sharpen his speaking.',
    },
    1953: {
      zh: '长女苏西出生，你常把婴儿床改造成临时书桌，深夜研究冷门小盘股财报。',
      en: 'Daughter Susie is born; you study obscure small-cap filings late into the night.',
    },
    1954: {
      zh: '格雷厄姆来电邀你去纽约工作，你以 $12,000 年薪加入格雷厄姆-纽曼公司。',
      en: 'Graham calls with a job offer; joins Graham-Newman in New York at $12,000/yr.',
    },
    1955: {
      zh: '在华尔街逐页翻烂厚重的穆迪手册，专门寻找股价低于净流动资产的“烟蒂股”。',
      en: 'Combs through Moody’s Manuals page by page hunting "cigar-butt" net-net bargains.',
    },
    1956: {
      tag: 'milestone',
      zh: '格雷厄姆宣布退休，你带着 $17.4 万回到奥马哈，在卧室创办巴菲特合伙企业。',
      en: 'Graham retires; returns to Omaha with $174k to launch Buffett Partnership from his bedroom.',
    },
    1957: {
      zh: '管理三个合伙基金，这一年美股下跌8.4%，你的组合却逆势上涨10.4%。',
      en: 'Manages three partnerships; beats a down market by nearly 19 percentage points.',
    },
    1958: {
      tag: 'story',
      zh: '花 $31,500 买下奥马哈法纳姆街的灰泥老宅，此后住了一辈子，戏称这是“巴菲特的蠢事”。',
      en: 'Buys the stucco home on Farnam Street for $31,500—and lives there for the rest of his life.',
    },
    1959: {
      tag: 'milestone',
      zh: '在奥马哈一场晚宴结识35岁的律师查理·芒格，两人一见如故畅谈至深夜，开启半世纪传奇。',
      en: 'Meets 35-year-old lawyer Charlie Munger at an Omaha dinner; an instant, half-century partnership begins.',
    },
    1960: {
      zh: '合伙企业重仓桑伯恩地图公司，推动管理层释放隐藏证券资产价值。',
      en: 'Takes an activist stake in Sanborn Map, unlocking hidden portfolio value.',
    },
    1961: {
      zh: '将合伙基金35%的资金押注登普斯特农具厂，初次体会控股实业的艰难。',
      en: 'Puts 35% of partnership assets into Dempster Mill, learning hands-on control.',
    },
    1962: {
      zh: '合并全部合伙基金，资产突破 $720 万，开始以每股 $7.50 悄悄买入伯克希尔纺织股票。',
      en: 'Consolidates partnerships past $7.2M and quietly buys Berkshire shares at $7.50.',
    },
    1963: {
      zh: '沙拉油丑闻令美国运通股价腰斩，你实地调研餐馆刷卡习惯后大举重仓。',
      en: 'Salad Oil Scandal halves AmEx; you check local diners’ receipts and bet big.',
    },
    1964: {
      zh: '父亲霍华德因病去世，你悲痛不已；这一年个人身家已悄然跨过数百万美元。',
      en: 'Father Howard passes away; your personal fortune quietly crosses millions.',
    },
    1965: {
      tag: 'milestone',
      zh: '因不满原管理层压价违约，你怒而买下伯克希尔·哈撒韦控股权，出任董事长。',
      en: 'Angry over a shaved tender offer, buys control of Berkshire Hathaway and takes the helm.',
    },
    1966: {
      zh: '合伙企业停止接收新资金，你开始警惕华尔街日渐狂热的“漂亮50”炒作。',
      en: 'Closes partnership to new money as Wall Street’s "Nifty Fifty" euphoria heats up.',
    },
    1967: {
      zh: '以 $860 万收购国民赔偿保险，为伯克希尔打开源源不断的保险浮存金引擎。',
      en: 'Acquires National Indemnity for $8.6M, unlocking Berkshire’s insurance float engine.',
    },
    1968: {
      zh: '合伙企业年度收益率高达58.8%，却越来越难找到符合安全边际的便宜货。',
      en: 'Partnership surges 58.8% in a frothy year, yet true margin-of-safety bargains vanish.',
    },
    1969: {
      zh: '致信合伙人宣布在巅峰期解散基金，拒绝在泡沫市场里勉强挥杆。',
      en: 'Winds down Buffett Partnership at its peak rather than swing in a bubbly market.',
    },
    1970: {
      zh: '正式全心掌舵伯克希尔，年薪仅 $5 万，将保险浮存金转向长期股权投资。',
      en: 'Takes full helm of Berkshire at a $50k salary, channeling float into long-term equities.',
    },
    1971: {
      zh: '与芒格商讨是否该为卓越品牌支付溢价，传统“捡烟蒂”观念开始松动。',
      en: 'Debates with Munger whether great brands deserve a fair price over mere cheapness.',
    },
    1972: {
      tag: 'milestone',
      zh: '听从芒格力劝以 $2,500 万收购喜诗糖果，彻底完成向“以合理价格买卓越企业”的进化。',
      en: 'Buys See’s Candies for $25M at Munger’s urging—a permanent shift to wonderful businesses.',
    },
    1973: {
      zh: '石油危机与熊市席卷华尔街，你以不到四分之一内在价值重仓《华盛顿邮报》。',
      en: 'Oil shock crushes stocks; buys The Washington Post at a quarter of intrinsic value.',
    },
    1974: {
      tag: 'quote',
      zh: '大熊市里被《福布斯》问及感受时大笑：“我觉得自己像个在后宫里精力充沛的人，到处都是便宜货！”',
      en: 'In the brutal 1974 bear market, tells Forbes he feels "like an oversexed guy in a harem" surrounded by bargains.',
    },
    1975: {
      zh: '美股触底反弹，伯克希尔前期在恐慌中低吸的筹码开始展现惊人弹性。',
      en: 'Markets rebound sharply; Berkshire’s panic-era purchases start compounding.',
    },
    1976: {
      zh: '恩师本杰明·格雷厄姆辞世；同年你果断抄底濒临破产的 GEICO 保险。',
      en: 'Mentor Benjamin Graham passes away; invests heavily in distressed GEICO.',
    },
    1977: {
      tag: 'story',
      zh: '坚持每天清晨顺路去麦当劳买早餐：股市跌就吃 $2.61 套餐，股市涨就犒劳自己 $3.17 培根蛋堡，每天还爱喝 5 罐樱桃可乐。',
      en: 'Daily McDonald’s breakfast ritual: $2.61 meal when markets dip, $3.17 bacon-egg-cheese biscuit on up days, plus 5 cans of Cherry Coke.',
    },
    1978: {
      zh: '查理·芒格正式出任伯克希尔副董事长，黄金搭档开启半世纪复利神话。',
      en: 'Charlie Munger officially becomes Vice Chairman of Berkshire Hathaway.',
    },
    1979: {
      zh: '伯克希尔股价从接手时的十几美元涨至 $320，你的年度股东信开始风靡华尔街。',
      en: 'Berkshire shares pass $320; annual shareholder letters gain a devoted following.',
    },
    1980: {
      zh: '在超高通胀年代坚持高 ROE 筛选标准，拒绝被宏观噪音牵着鼻子走。',
      en: 'Sticks to high-ROE businesses amid 14% inflation, ignoring macro noise.',
    },
    1981: {
      zh: '在股东信中提出“经济商誉”概念，强调真正值钱的是消费者心智而非冰冷厂房。',
      en: 'Introduces "economic goodwill" in his letter to explain durable brand moats.',
    },
    1982: {
      zh: '伯克希尔市值突破 $10 亿，你仍在奥马哈每天自己开车去基维特广场上班。',
      en: 'Berkshire tops $1B market cap while you still drive yourself to Kiewit Plaza.',
    },
    1983: {
      tag: 'story',
      zh: '与89岁的 B 夫人握手买下内布拉斯加家具城，全凭信任未做一页审计尽调。',
      en: 'Buys Nebraska Furniture Mart from 89-year-old Mrs. B on a handshake without a single audit.',
    },
    1984: {
      tag: 'speech',
      zh: '【演讲】哥伦比亚大学《格雷厄姆-多德村的超级投资者》——用 9 位价值投资者的长期实绩驳斥有效市场假说，证明安全边际不是掷硬币运气。',
      en: '[Speech] Columbia’s "Superinvestors of Graham-and-Doddsville"—refutes efficient-market dogma using 9 value investors’ records, proving margin of safety isn’t coin-flip luck.',
    },
    1985: {
      zh: '忍痛关闭亏损二十年的伯克希尔纺织厂，并豪掷 $5 亿助力大都会收购 ABC。',
      en: 'Shuts the original textile mill and backs Capital Cities’ $3.5B ABC buyout.',
    },
    1986: {
      tag: 'quote',
      zh: '在年度股东信写下流传最广的金句：“在别人贪婪时恐惧，在别人恐惧时贪婪。”同年购入专机自嘲“无可辩解号”。',
      en: 'Writes his most famous maxim in the shareholder letter: "Be fearful when others are greedy, and greedy when others are fearful."',
    },
    1987: {
      zh: '黑色星期一美股单日暴跌22%，你在办公室平静读报，顺手买下所罗门优先股。',
      en: 'Black Monday crashes stocks 22%; you read calmly and buy Salomon preferred.',
    },
    1988: {
      tag: 'milestone',
      zh: '趁股灾后估值低迷，掷逾 $10 亿重仓可口可乐，成为载入史册的护城河一役。',
      en: 'Invests over $1B in Coca-Cola after the crash—an iconic moat bet.',
    },
    1989: {
      zh: '以 $6 亿买入吉列可转换优先股，笑言睡前想到全球男性明早都会长胡子就安心。',
      en: 'Invests $600M in Gillette, smiling that men’s whiskers grow every night worldwide.',
    },
    1990: {
      zh: '加州楼市暴跌之际逆势抄底富国银行，与华尔街做空潮针锋相对。',
      en: 'Buys Wells Fargo during California’s real estate slump against short sellers.',
    },
    1991: {
      tag: 'speech',
      zh: '【演讲】美国国会所罗门兄弟听证会证词——临时出山救火留下名言：“给公司亏钱我可以理解，但损害哪怕一丝声誉，我将毫不留情（ruthless）。”',
      en: '[Speech] U.S. Congress Salomon Brothers testimony: "Lose money for the firm and I will be understanding; lose a shred of reputation, and I will be ruthless."',
    },
    1992: {
      tag: 'quote',
      zh: '在股东信中留下犀利名言：“只有当潮水退去时，你才知道谁一直在裸泳。”同年与比尔·盖茨成为忘年挚友。',
      en: 'Pens the timeless line: "Only when the tide goes out do you discover who’s been swimming naked." Also bonds with Bill Gates.',
    },
    1993: {
      zh: '用伯克希尔股票换股收购德克斯特鞋业，日后坦诚这是“此生最惨重的错误”。',
      en: 'Buys Dexter Shoe with Berkshire stock—later calling it his worst financial blunder.',
    },
    1994: {
      zh: '静静持有核心重仓股，伯克希尔 A 类股价格突破 $20,000 大关。',
      en: 'Sits quietly on core compounders as Berkshire Class A passes $20,000.',
    },
    1995: {
      tag: 'story',
      zh: '65岁迷上网上打桥牌（昵称 T-Bone），常和比尔·盖茨在网上一玩就是几小时，还爱在股东年会上自弹尤克里里；同年全资买下 GEICO。',
      en: 'Hooked on online bridge at 65 (handle "T-Bone"), playing hours with Bill Gates and strumming ukulele at annual meetings; acquires remaining half of GEICO.',
    },
    1996: {
      zh: '发行伯克希尔 B 类股以防拆分信托套利；同年92岁的母亲莱拉安详辞世。',
      en: 'Launches Berkshire Class B shares; mother Leila passes away peacefully at 92.',
    },
    1997: {
      zh: '在亚洲金融风暴中稳如泰山，顺手买下全球白银储备的五分之一。',
      en: 'Stays steady through the Asian Crisis and quietly buys 130M oz of silver.',
    },
    1998: {
      tag: 'speech',
      zh: '【演讲】佛罗里达大学商学院演讲——提出经典“20 次打孔卡”投资自律与“买下同学余生 10% 收益”的人品筛选法则。',
      en: '[Speech] University of Florida lecture—introduces the "20-slot punch card" discipline and the "buy 10% of a classmate’s lifetime earnings" character test.',
    },
    1999: {
      tag: 'speech',
      zh: '【演讲】太阳谷科技峰会演讲——在科技大佬们面前冷静拆解泡沫，指出股市长期回报不可能脱离国民经济增速。',
      en: '[Speech] Sun Valley tech summit—calmly dissects dot-com mania before tech moguls, warning stock returns cannot outrun GDP forever.',
    },
    2000: {
      tag: 'lunch',
      zh: '启动首届格莱德基金会（GLIDE）慈善午餐拍卖，首拍成交价 $2.5 万；同年互联网泡沫破裂，伯克希尔逆势大涨26%。',
      en: 'Launches the inaugural GLIDE charity lunch auction (winning bid $25,000) as the dot-com bubble bursts and Berkshire rises 26%.',
    },
    2001: {
      tag: 'speech',
      zh: '【演讲】佐治亚大学演讲——畅谈“内心记分牌”：宁愿别人觉得你是最差的情人而实际上最好，也不要反过来。',
      en: '[Speech] University of Georgia talk on the "Inner Scorecard"—better to be the world’s best lover seen as the worst than the reverse.',
    },
    2002: {
      tag: 'quote',
      zh: '在股东信中将复杂金融衍生品斥为“大规模杀伤性金融武器（financial weapons of mass destruction）”，提前六年发出先见预警。',
      en: 'Warns in his shareholder letter that complex derivatives are "financial weapons of mass destruction"—six years before 2008.',
    },
    2003: {
      zh: '收购克莱顿房屋与麦克莱恩物流，在泡沫退潮后低价收集优质实体现金牛。',
      en: 'Buys Clayton Homes and McLane, adding steady real-economy cash cows.',
    },
    2004: {
      zh: '谷歌以 $85 上市，你明知 GEICO 每年给它交巨额广告费却因看不懂科技而错过；同年发妻苏珊辞世。',
      en: 'Passes on Google’s IPO despite GEICO’s ad spend; beloved wife Susan passes away.',
    },
    2005: {
      zh: '收购太平洋电力公司，开启伯克希尔在能源与公用事业领域的百年布局。',
      en: 'Acquires PacifiCorp, launching Berkshire’s multi-decade energy expansion.',
    },
    2006: {
      tag: 'lunch',
      zh: '中国企业家段永平以 $620,100 拍下巴菲特午餐，并带了年轻的黄峥一同赴约，席间聊透“商业模式与不做清单”；同年你承诺捐出85%财富。',
      en: 'Chinese entrepreneur Duan Yongping wins the charity lunch for $620,100, bringing young Colin Huang to discuss business moats and "stop-doing lists."',
    },
    2007: {
      zh: '在次贷危机前夜手握逾 $440 亿现金，耐心等待十年一遇的击球好球。',
      en: 'Holds $44B+ in cash on the eve of the subprime crisis, waiting for fat pitches.',
    },
    2008: {
      tag: 'lunch',
      zh: '私募经理赵丹阳以 $211 万拍下午餐并席间荐股，你随后立下“午餐不谈个股”铁规；同年自传金句流传：“人生就像滚雪球，重要的是找到很湿的雪和很长的坡。”',
      en: 'Fund manager Zhao Danyang pays $2.11M for lunch and pitches a stock, prompting your "no stock tips" rule; same year’s biography spreads: "Life is like a snowball—find wet snow and a really long hill."',
    },
    2009: {
      tag: 'milestone',
      zh: '豪掷 $260 亿全资收购 BNSF 铁路，称这是“押注美国经济未来百年的全垒打”。',
      en: 'Buys BNSF Railway for $26B—an "all-in wager on the economic future of the U.S."',
    },
    2010: {
      zh: '与比尔·盖茨共同发起“捐赠誓言”，号召全球亿万富豪捐出半数以上财富。',
      en: 'Co-founds The Giving Pledge with Bill Gates to inspire billionaire philanthropy.',
    },
    2011: {
      zh: '打破不碰科技股戒律，斥资 $107 亿重仓 IBM，后来却在云计算浪潮中折戟。',
      en: 'Breaks tech taboo with a $10.7B IBM stake that later stalls in the cloud era.',
    },
    2012: {
      zh: '确诊早期前列腺癌并顺利完成放疗，乐观表示丝毫不影响每天跳着踢踏舞上班。',
      en: 'Completes radiation for early prostate cancer; keeps tap-dancing to work.',
    },
    2013: {
      zh: '联手 3G 资本以 $280 亿私有化亨氏食品，继续深耕消费品牌护城河。',
      en: 'Partners with 3G Capital to take H.J. Heinz private for $28B.',
    },
    2014: {
      zh: '迎来掌舵伯克希尔 50 周年纪念，股票复利累计涨幅超过 18,000 倍。',
      en: 'Marks 50 years at Berkshire’s helm with an 18,000-fold share price rise.',
    },
    2015: {
      tag: 'story',
      zh: '85岁接受《财富》采访笑称每天喝 5 份可乐（白天办公室喝原味、晚上在家喝樱桃味）；同年斥资 $372 亿收购精密铸件，创伯克希尔最大实业并购。',
      en: 'Tells Fortune at 85 he drinks 5 servings of Coke daily (regular at the office, Cherry at home); acquires Precision Castparts for $37.2B.',
    },
    2016: {
      tag: 'milestone',
      zh: '86岁高龄自我进化，把苹果看作消费生态系统而非纯科技股，开始百亿美元建仓。',
      en: 'Reinvents himself at 86, buying Apple as a beloved consumer ecosystem.',
    },
    2017: {
      tag: 'speech',
      zh: '【演讲】哥大与比尔·盖茨对谈勉励学生“去找即便不缺钱你也会选的那份工作”；同年 HBO 纪录片披露麦当劳早餐按股市涨跌选 $2.61/$2.95/$3.17，且十年标普500赌约大胜。',
      en: '[Speech] Columbia talk with Bill Gates: "Look for the job you’d take if you didn’t need a job"; HBO film reveals his $2.61/$2.95/$3.17 McDonald’s breakfast as his 10-year S&P 500 bet wins.',
    },
    2018: {
      tag: 'quote',
      zh: '谈及加密热潮甩出全网金句：“比特币可能是老鼠药的平方。”同年重申苹果与现金流哲学，将苹果增持至第一大重仓。',
      en: 'Drops a viral quote on crypto: "Bitcoin is probably rat poison squared," while building Apple into Berkshire’s #1 cash-flow powerhouse.',
    },
    2019: {
      tag: 'lunch',
      zh: '加密创业者孙宇晨以创纪录的 $456.7888 万拍下巴菲特午餐，却在开饭前三天突发“肾结石”临时取消放鸽子，引发全网热议。',
      en: 'Crypto founder Justin Sun wins the charity lunch for a record $4,567,888—then abruptly postpones three days before dinner citing kidney stones, sparking global buzz.',
    },
    2020: {
      tag: 'lunch',
      zh: '1月23日在奥马哈 Happy Hollow Club 补吃与孙宇晨的延期晚餐，席间获赠装有 1 枚比特币的手机，你转手把加密钱包捐给 GLIDE 慈善基金会，重申“加密货币没有生产价值”。',
      en: 'Hosts Justin Sun’s rescheduled dinner at Omaha’s Happy Hollow Club on Jan 23; donates the gifted Bitcoin wallet to GLIDE charity and reiterates "crypto has zero productive value."',
    },
    2021: {
      zh: '在年会上正式明确格雷格·阿贝尔为伯克希尔未来首席执行官接班人。',
      en: 'Confirms Greg Abel as Berkshire Hathaway’s designated future CEO.',
    },
    2022: {
      tag: 'lunch',
      zh: '原系列最后一届巴菲特慈善午餐以 $19,000,100 天价收官，21 届累计为 GLIDE 筹款逾 $5,300 万；同年逆势加仓西方石油跑赢大盘。',
      en: 'The grand finale of the original GLIDE lunch auction sells for $19,000,100—bringing 21 auctions to $53M+—while Berkshire beats the market with energy bets.',
    },
    2023: {
      tag: 'quote',
      zh: '“我们从不靠预测宏观经济做决定，真正护城河来自优质企业与长期耐心。”同年11月28日，99岁的灵魂挚友查理·芒格辞世。',
      en: '"We never make decisions by predicting macroeconomics; real moats come from great businesses and patience." Lifelong partner Charlie Munger passes at 99.',
    },
    2024: {
      zh: '94岁高龄高位减持半数苹果并囤积超 $3,000 亿美债现金，把最稳固的堡垒留给继任者。',
      en: 'At 94, trims Apple and builds a $300B+ Treasury fortress for his successor.',
    },
    2025: {
      tag: 'milestone',
      zh: '95岁在奥马哈股东大会上全场起立鼓掌中宣布年底卸任 CEO，完成横跨一世纪的复利传奇。',
      en: 'At 95, announces retirement as CEO to a standing ovation—closing a century-long legend.',
    },
  };

  // Authentic 1930–2025 U.S. Stock Market Annual History (96 years)
  // sp500: approximate year-end S&P 500 level, dow: approximate year-end Dow Jones level, yoy: S&P 500 annual % change
  const US_MARKET_HISTORY = [
    { year: 1930, sp500: 15.3, dow: 165, yoy: -28.5, note: { zh: '大萧条扩散，美股连续第二年深跌', en: 'Great Depression deepens; second straight crash year' } },
    { year: 1931, sp500: 8.1, dow: 78, yoy: -47.1, note: { zh: '大萧条谷底前夜，标普惨烈腰斩', en: 'Depression trough looms as S&P plunges 47%' } },
    { year: 1932, sp500: 6.9, dow: 60, yoy: -14.8, note: { zh: '道指触及 41 点世纪冰点后艰难止跌', en: 'Dow hits its 41-point Depression low before stabilizing' } },
    { year: 1933, sp500: 10.1, dow: 100, yoy: 46.6, note: { zh: '罗斯福新政提振信心，美股报复性反弹', en: 'New Deal sparks a fierce 46.6% market rebound' } },
    { year: 1934, sp500: 9.5, dow: 104, yoy: -5.9, note: { zh: '《证券法》落地，市场进入震荡整固', en: 'SEC founded; equities consolidate amid recovery' } },
    { year: 1935, sp500: 13.4, dow: 144, yoy: 41.4, note: { zh: '工业产出回暖，股市强劲修复', en: 'Industrial output rebounds; stocks surge 41%' } },
    { year: 1936, sp500: 17.2, dow: 180, yoy: 27.9, note: { zh: '巴菲特卖可乐套利之年，大盘延续反弹', en: 'Steady expansion continues as Buffett sells 5¢ Cokes' } },
    { year: 1937, sp500: 10.6, dow: 121, yoy: -38.6, note: { zh: '二次衰退突袭，道指再度大挫', en: '1937 recession triggers another steep selloff' } },
    { year: 1938, sp500: 13.2, dow: 155, yoy: 25.2, note: { zh: '财政刺激重启，市场迅速收复失地', en: 'Fiscal stimulus lifts stocks back 25%' } },
    { year: 1939, sp500: 12.5, dow: 150, yoy: -5.5, note: { zh: '欧洲二战爆发，华尔街观望情绪浓厚', en: 'WWII erupts in Europe; Wall Street turns cautious' } },
    { year: 1940, sp500: 10.6, dow: 131, yoy: -15.3, note: { zh: '战火蔓延欧洲，风险资产承压', en: 'European war widens, weighing on U.S. equities' } },
    { year: 1941, sp500: 8.7, dow: 111, yoy: -17.9, note: { zh: '珍珠港事件震惊华尔街，估值跌入低谷', en: 'Pearl Harbor shocks markets; valuations hit rock bottom' } },
    { year: 1942, sp500: 9.8, dow: 119, yoy: 12.4, note: { zh: '中途岛转折点燃战时牛市，巴菲特买入首股', en: 'Midway turns the war; Buffett buys his first stock' } },
    { year: 1943, sp500: 11.7, dow: 136, yoy: 19.4, note: { zh: '盟军反攻提振工业股，大盘稳步走高', en: 'Allied momentum lifts industrial stocks 19%' } },
    { year: 1944, sp500: 13.3, dow: 152, yoy: 13.8, note: { zh: '诺曼底登陆后市场押注战后和平繁荣', en: 'D-Day fuels optimism for postwar prosperity' } },
    { year: 1945, sp500: 17.4, dow: 193, yoy: 30.7, note: { zh: '二战胜利，美股迎来战后首轮大涨', en: 'WWII ends; equities rally 30.7% into peacetime' } },
    { year: 1946, sp500: 15.3, dow: 177, yoy: -11.9, note: { zh: '战后通胀与转型引发温和回调', en: 'Postwar inflation triggers a modest pullback' } },
    { year: 1947, sp500: 15.3, dow: 181, yoy: 0.0, note: { zh: '横盘整理之年，企业盈利却悄然蓄势', en: 'Flat index year as corporate earnings quietly build' } },
    { year: 1948, sp500: 15.2, dow: 177, yoy: -0.7, note: { zh: '冷战初期情绪谨慎，市盈率处于历史低位', en: 'Early Cold War caution keeps P/E ratios deeply depressed' } },
    { year: 1949, sp500: 16.8, dow: 200, yoy: 10.3, note: { zh: '《聪明的投资者》出版，战后大牛市蓄势待发', en: 'Graham publishes his classic on the eve of a great bull run' } },
    { year: 1950, sp500: 20.4, dow: 235, yoy: 21.8, note: { zh: '消费与制造业腾飞，50年代黄金牛市启幕', en: 'Postwar consumer boom kicks off the 1950s bull market' } },
    { year: 1951, sp500: 23.8, dow: 269, yoy: 16.5, note: { zh: '美国经济高增长，标普连年两位数上涨', en: 'Strong U.S. expansion powers another double-digit gain' } },
    { year: 1952, sp500: 26.6, dow: 292, yoy: 11.8, note: { zh: '艾森豪威尔时代开启，蓝筹股受追捧', en: 'Eisenhower era begins; blue chips climb steadily' } },
    { year: 1953, sp500: 24.8, dow: 281, yoy: -6.6, note: { zh: '朝鲜战争结束后经济短暂降温', en: 'Brief post-Korea slowdown causes a mild dip' } },
    { year: 1954, sp500: 36.0, dow: 404, yoy: 45.0, note: { zh: '道指时隔25年重返1929年高点，标普暴涨45%', en: 'Dow finally reclaims 1929 peak as S&P rockets 45%' } },
    { year: 1955, sp500: 45.5, dow: 488, yoy: 26.4, note: { zh: '汽车与郊区住房繁荣推高工业巨头估值', en: 'Auto and suburban housing boom lifts markets 26%' } },
    { year: 1956, sp500: 46.7, dow: 499, yoy: 2.6, note: { zh: '巴菲特创立合伙基金之年，大盘高位盘整', en: 'Buffett launches his partnership during a quiet market year' } },
    { year: 1957, sp500: 40.0, dow: 436, yoy: -14.3, note: { zh: '标普500指数正式定型，遇衰退回调14%', en: 'S&P 500 debuts in modern form amid a 14% pullback' } },
    { year: 1958, sp500: 55.2, dow: 584, yoy: 38.1, note: { zh: '经济迅速复苏，美股单年飙升38%', en: 'Swift recovery propels stocks up 38%' } },
    { year: 1959, sp500: 59.9, dow: 679, yoy: 8.5, note: { zh: '50年代圆满收官，美国中产消费全面崛起', en: 'The booming 1950s close on record consumer strength' } },
    { year: 1960, sp500: 58.1, dow: 616, yoy: -3.0, note: { zh: '新十年开局微调，成长股思潮开始萌芽', en: 'Mild dip opens the 1960s as growth stocks stir' } },
    { year: 1961, sp500: 71.6, dow: 731, yoy: 23.1, note: { zh: '肯尼迪新边疆愿景点燃科技与航天热', en: 'Space-age optimism fuels a 23% rally' } },
    { year: 1962, sp500: 63.1, dow: 652, yoy: -11.8, note: { zh: '古巴导弹危机与闪崩考验华尔街神经', en: 'Cuban Missile Crisis & flash slump shake Wall Street' } },
    { year: 1963, sp500: 75.0, dow: 763, yoy: 18.9, note: { zh: '经济强劲反弹，巴菲特趁沙拉油丑闻重仓运通', en: 'Strong rally; Buffett buys AmEx during Salad Oil scare' } },
    { year: 1964, sp500: 84.8, dow: 874, yoy: 13.0, note: { zh: '减税法案落地，企业盈利稳健抬升', en: 'Tax cuts lift corporate earnings and broad indices' } },
    { year: 1965, sp500: 92.4, dow: 969, yoy: 9.1, note: { zh: '道指逼近千点大关，巴菲特接掌伯克希尔', en: 'Dow nears 1,000 as Buffett takes control of Berkshire' } },
    { year: 1966, sp500: 80.3, dow: 786, yoy: -13.1, note: { zh: '利率走高与越战开支打断长达四年涨势', en: 'Rising rates & Vietnam spending halt a 4-year rally' } },
    { year: 1967, sp500: 96.5, dow: 905, yoy: 20.1, note: { zh: '“Go-Go”成长基金盛行，投机氛围升温', en: 'Go-Go growth funds fuel a speculative 20% surge' } },
    { year: 1968, sp500: 103.9, dow: 944, yoy: 7.7, note: { zh: '标普首破百点，泡沫隐现令巴菲特萌生退意', en: 'S&P tops 100 as froth prompts Buffett to stay cautious' } },
    { year: 1969, sp500: 92.1, dow: 800, yoy: -11.4, note: { zh: '紧缩货币刺破小盘投机，巴菲特巅峰解散基金', en: 'Tight money pricks speculation; Buffett winds down fund' } },
    { year: 1970, sp500: 92.2, dow: 839, yoy: 0.1, note: { zh: '滞胀阴云初现，股市全年几乎原地踏步', en: 'Early stagflation leaves the S&P flat for the year' } },
    { year: 1971, sp500: 102.1, dow: 890, yoy: 10.8, note: { zh: '布雷顿森林体系解体，美元与黄金脱钩', en: 'Nixon ends gold convertibility; equities climb 10.8%' } },
    { year: 1972, sp500: 118.1, dow: 1020, yoy: 15.6, note: { zh: '道指历史性站上千点，“漂亮50”狂热登顶', en: 'Dow crosses 1,000 as Nifty Fifty euphoria peaks' } },
    { year: 1973, sp500: 97.6, dow: 851, yoy: -17.4, note: { zh: '第一次石油危机爆发，漂亮50泡沫开始崩塌', en: 'Arab oil embargo triggers the collapse of Nifty Fifty' } },
    { year: 1974, sp500: 68.6, dow: 616, yoy: -29.7, note: { zh: '水门事件叠加滞胀，战后最惨烈熊市之一', en: 'Watergate & stagflation drive a brutal 30% bear market' } },
    { year: 1975, sp500: 90.2, dow: 852, yoy: 31.5, note: { zh: '恐慌见底后强劲反弹，价值抄底者收获丰厚', en: 'Sharp 31.5% rebound rewards bear-market value buyers' } },
    { year: 1976, sp500: 107.5, dow: 1005, yoy: 19.1, note: { zh: '经济温和复苏，道指重回千点上方', en: 'Gradual recovery lifts the Dow back above 1,000' } },
    { year: 1977, sp500: 95.1, dow: 831, yoy: -11.5, note: { zh: '通胀卷土重来，大盘陷入十年拉锯', en: 'Resurgent inflation drags stocks down 11.5%' } },
    { year: 1978, sp500: 96.1, dow: 805, yoy: 1.1, note: { zh: '高利率压制估值，股票被媒体宣称“已死”', en: 'High rates cap multiples; equities stagnate' } },
    { year: 1979, sp500: 107.9, dow: 839, yoy: 12.3, note: { zh: '沃尔克铁腕抗通胀启幕，《商业周刊》唱衰股市', en: 'Volcker takes charge at the Fed; "Death of Equities" cover' } },
    { year: 1980, sp500: 135.8, dow: 964, yoy: 25.8, note: { zh: '能源与科技初露锋芒，标普突破135点', en: 'Energy & early tech lift the S&P 25.8%' } },
    { year: 1981, sp500: 122.6, dow: 875, yoy: -9.7, note: { zh: '联邦利率飙升至20%，经济阵痛出清通胀', en: '20% interest rates force a painful inflation reset' } },
    { year: 1982, sp500: 140.6, dow: 1047, yoy: 14.8, note: { zh: '利率见顶回落，美股开启长达18年的超级大牛市', en: 'Falling rates ignite an 18-year secular bull market' } },
    { year: 1983, sp500: 164.9, dow: 1259, yoy: 17.3, note: { zh: '通胀受控叠加减税，企业盈利全面爆发', en: 'Tamed inflation and tax cuts fuel broad expansion' } },
    { year: 1984, sp500: 167.2, dow: 1212, yoy: 1.4, note: { zh: '大盘歇脚盘整，巴菲特在哥大发表超级投资者演讲', en: 'Flat breather year as Buffett delivers his Columbia speech' } },
    { year: 1985, sp500: 211.3, dow: 1547, yoy: 26.3, note: { zh: '广场协议叠加并购潮，标普首破200点', en: 'Plaza Accord & M&A wave push S&P past 200' } },
    { year: 1986, sp500: 242.2, dow: 1896, yoy: 14.6, note: { zh: '油价大跌利好消费，牛市进入加速通道', en: 'Falling oil prices boost consumer stocks and Dow nears 1,900' } },
    { year: 1987, sp500: 247.1, dow: 1939, yoy: 2.0, note: { zh: '黑色星期一单日暴跌22.6%，全年却奇迹收红', en: 'Black Monday crashes 22.6% in a day, yet ends +2% for the year' } },
    { year: 1988, sp500: 277.7, dow: 2169, yoy: 12.4, note: { zh: '股灾阴霾迅速消散，巴菲特重仓可口可乐', en: 'Post-crash calm returns; Buffett builds his Coca-Cola stake' } },
    { year: 1989, sp500: 353.4, dow: 2753, yoy: 27.3, note: { zh: '冷战落幕预期提振全球市场，标普大涨27%', en: 'Fall of the Berlin Wall sparks a 27% rally' } },
    { year: 1990, sp500: 330.2, dow: 2634, yoy: -6.6, note: { zh: '海湾危机与储贷风波导致短暂回调', en: 'Gulf crisis & S&L turmoil cause a brief 6.6% dip' } },
    { year: 1991, sp500: 417.1, dow: 3169, yoy: 26.3, note: { zh: '海湾战争速胜叠加降息，道指站上3,000点', en: 'Rate cuts & Gulf War resolution push Dow past 3,000' } },
    { year: 1992, sp500: 435.7, dow: 3301, yoy: 4.5, note: { zh: '经济温和复苏，个人电脑浪潮加速普及', en: 'Gentle expansion as the PC revolution accelerates' } },
    { year: 1993, sp500: 466.5, dow: 3754, yoy: 7.1, note: { zh: '低利率与全球化推动慢牛稳步前行', en: 'Low inflation and globalization sustain a steady bull' } },
    { year: 1994, sp500: 459.3, dow: 3834, yoy: -1.5, note: { zh: '美联储突发加息，债市剧震而股市韧性十足', en: 'Surprise Fed hikes rattle bonds; stocks hold nearly flat' } },
    { year: 1995, sp500: 615.9, dow: 5117, yoy: 34.1, note: { zh: '网景上市引爆互联网纪元，标普飙升34%', en: 'Netscape IPO ignites the internet era; S&P surges 34%' } },
    { year: 1996, sp500: 740.7, dow: 6448, yoy: 20.3, note: { zh: '格林斯潘警告“非理性繁荣”，牛市仍一路高歌', en: 'Greenspan warns of "irrational exuberance" as stocks climb 20%' } },
    { year: 1997, sp500: 970.4, dow: 7908, yoy: 31.0, note: { zh: '亚洲金融风暴未挡美股步伐，标普逼近千点', en: 'U.S. equities shrug off Asian Crisis, jumping 31%' } },
    { year: 1998, sp500: 1229.2, dow: 9181, yoy: 26.7, note: { zh: 'LTCM 危机被迅速化解，标普首破1,200点', en: 'LTCM bailout clears the runway; S&P surges past 1,200' } },
    { year: 1999, sp500: 1469.0, dow: 11497, yoy: 19.5, note: { zh: '互联网狂潮沸腾，道指突破万点大关', en: 'Dot-com mania peaks as the Dow tops 11,000' } },
    { year: 2000, sp500: 1320.3, dow: 10787, yoy: -10.1, note: { zh: '纳斯达克见顶崩盘，科技泡沫开始刺破', en: 'Nasdaq peaks and cracks; dot-com unwind begins' } },
    { year: 2001, sp500: 1148.1, dow: 10022, yoy: -13.0, note: { zh: '科技衰退叠加 9·11 冲击，大盘连跌两年', en: 'Tech slump & 9/11 shock drive a second down year' } },
    { year: 2002, sp500: 880.0, dow: 8342, yoy: -23.4, note: { zh: '泡沫破裂叠加安然/世通丑闻，标普再挫23%', en: 'Dot-com bust & Enron/WorldCom scandals sink S&P 23%' } },
    { year: 2003, sp500: 1111.9, dow: 10454, yoy: 26.4, note: { zh: '低利率与盈利修复带动美股强势反转', en: 'Low rates & earnings rebound spark a 26% recovery' } },
    { year: 2004, sp500: 1211.9, dow: 10783, yoy: 9.0, note: { zh: '谷歌上市开启新科技周期，大盘稳健收涨', en: 'Google IPO marks a new tech wave; stocks gain 9%' } },
    { year: 2005, sp500: 1248.3, dow: 10718, yoy: 3.0, note: { zh: '油价攀升与温和加息下市场窄幅震荡', en: 'Rising oil and steady Fed hikes keep gains modest' } },
    { year: 2006, sp500: 1418.3, dow: 12463, yoy: 13.6, note: { zh: '楼市泡沫悄然筑顶，道指创下12,463新高', en: 'Housing peaks quietly while the Dow hits 12,463' } },
    { year: 2007, sp500: 1468.4, dow: 13265, yoy: 3.5, note: { zh: '次贷裂缝初现，美股冲高回落微涨收官', en: 'Subprime cracks emerge; S&P finishes up just 3.5%' } },
    { year: 2008, sp500: 903.0, dow: 8776, yoy: -38.5, note: { zh: '雷曼倒闭引爆全球金融海啸，标普暴跌38.5%', en: 'Lehman collapses; Global Financial Crisis sinks S&P 38.5%' } },
    { year: 2009, sp500: 1115.1, dow: 10428, yoy: 23.5, note: { zh: '3月触及666点世纪大底后开启史上最长牛市', en: 'Bottoms at 666 in March, launching a historic bull run' } },
    { year: 2010, sp500: 1257.6, dow: 11578, yoy: 12.8, note: { zh: '量化宽松护航复苏，企业利润强劲反弹', en: 'QE supports recovery as corporate profits rebound' } },
    { year: 2011, sp500: 1257.6, dow: 12218, yoy: 0.0, note: { zh: '欧债危机与美债降级令标普全年惊险走平', en: 'Euro debt & U.S. downgrade leave S&P flat to the decimal' } },
    { year: 2012, sp500: 1426.2, dow: 13104, yoy: 13.4, note: { zh: '央行合力托底，科技与消费蓝筹领涨', en: 'Central bank backstops power a 13.4% advance' } },
    { year: 2013, sp500: 1848.4, dow: 16577, yoy: 29.6, note: { zh: '标普创1997年来最佳涨幅，全面突破历史前高', en: 'S&P surges 29.6% to smash all-time highs' } },
    { year: 2014, sp500: 2058.9, dow: 17823, yoy: 11.4, note: { zh: '标普站稳2,000点大关，移动互联网全面普及', en: 'S&P clears 2,000 as mobile tech reshapes commerce' } },
    { year: 2015, sp500: 2043.9, dow: 17425, yoy: -0.7, note: { zh: '美联储结束零利率时代，大盘高位微调', en: 'Fed lifts off zero rates; market pauses near highs' } },
    { year: 2016, sp500: 2238.8, dow: 19763, yoy: 9.5, note: { zh: '大选后财政预期升温，巴菲特大举建仓苹果', en: 'Post-election rally lifts Dow near 20k; Buffett buys Apple' } },
    { year: 2017, sp500: 2673.6, dow: 24719, yoy: 19.4, note: { zh: '减税法案落地，全年几乎无回撤的顺滑牛市', en: 'Tax cuts fuel an unusually smooth 19.4% climb' } },
    { year: 2018, sp500: 2506.9, dow: 23327, yoy: -6.2, note: { zh: '贸易摩擦与加息缩表引发四季度急挫', en: 'Trade tensions & Fed tightening spark a Q4 selloff' } },
    { year: 2019, sp500: 3230.8, dow: 28538, yoy: 28.9, note: { zh: '美联储转鸽，苹果与科技巨头引领近29%大涨', en: 'Fed pivots dovish; Apple & mega-cap tech lead a 29% surge' } },
    { year: 2020, sp500: 3756.0, dow: 30606, yoy: 16.3, note: { zh: '疫情引发四次熔断，无限 QE 催生史诗级深V反弹', en: 'Four COVID circuit breakers followed by an epic V-shaped rally' } },
    { year: 2021, sp500: 4766.2, dow: 36338, yoy: 26.9, note: { zh: '经济重启与流动性充裕，标普一年70次创新高', en: 'Reopening boom yields 70 record S&P closes' } },
    { year: 2022, sp500: 3839.5, dow: 33147, yoy: -19.4, note: { zh: '四十年罕见高通胀与暴力加息重创成长股', en: '40-year high inflation & rapid rate hikes hit stocks -19%' } },
    { year: 2023, sp500: 4769.8, dow: 37690, yoy: 24.2, note: { zh: '生成式 AI 浪潮引爆科技七巨头，美股强势修复', en: 'Generative AI boom powers a 24% market rebound' } },
    { year: 2024, sp500: 5881.6, dow: 42544, yoy: 23.3, note: { zh: 'AI 算力资本开支持续狂飙，标普连续两年涨超20%', en: 'AI capex fuels back-to-back 20%+ S&P gains' } },
    { year: 2025, sp500: 6050.0, dow: 44500, yoy: 12.0, note: { zh: '标普突破6,000点，百年美股较1930年抬升近400倍', en: 'S&P tops 6,000—nearly 400× higher than Buffett’s birth year' } },
  ];

  function getMarketForYear(year) {
    const idx = Math.max(0, Math.min(US_MARKET_HISTORY.length - 1, year - START_YEAR));
    return US_MARKET_HISTORY[idx];
  }

  function getMarketHistoryUpTo(year) {
    const endIdx = Math.max(0, Math.min(US_MARKET_HISTORY.length - 1, year - START_YEAR));
    return US_MARKET_HISTORY.slice(0, endIdx + 1);
  }

  function getPortraitForAge(age) {
    if (age <= 11) return 'assets/portrait-child.webp';
    if (age <= 28) return 'assets/portrait-young.webp';
    if (age <= 43) return 'assets/portrait-prime.webp';
    if (age <= 69) return 'assets/portrait-midlife.webp';
    if (age <= 81) return 'assets/portrait-senior.webp';
    return 'assets/portrait-legend.webp';
  }

  function getSceneForYear(year, activeChapter) {
    if (activeChapter && activeChapter.scene) {
      return {
        image: activeChapter.scene,
        mood: activeChapter.mood || 'calm',
        caption: {
          zh: `${activeChapter.year} · ${activeChapter.title.zh} — ${activeChapter.subtitle.zh}`,
          en: `${activeChapter.year} · ${activeChapter.title.en} — ${activeChapter.subtitle.en}`,
        },
      };
    }

    if (year <= 1945) {
      return {
        image: 'assets/scene-depression.webp',
        mood: 'depression',
        caption: {
          zh: '美国内布拉斯加州奥马哈 · 大萧条与二战年代的街区与祖父杂货店',
          en: 'Omaha, Nebraska · Depression-era streets & Grandpa’s neighborhood grocery',
        },
      };
    }
    if (year === 1963 || year === 1969 || (year >= 1973 && year <= 1974) || year === 1987 || year === 1993 || (year >= 1999 && year <= 2001) || year === 2011) {
      return {
        image: 'assets/scene-crash-market.webp',
        mood: 'crash',
        caption: {
          zh: '华尔街风云 · 市场剧烈震荡与泡沫检验的时刻',
          en: 'Wall Street turbulence · A moment of market shock and valuation discipline',
        },
      };
    }
    if (year >= 2008 && year <= 2009) {
      return {
        image: 'assets/scene-crisis-2008.webp',
        mood: 'crisis2008',
        caption: {
          zh: '2008 全球金融海啸 · 雷曼倒闭后的深夜华尔街与奥马哈热线',
          en: '2008 Global Financial Crisis · Midnight distress calls to Omaha',
        },
      };
    }
    if (year >= 2020 && year <= 2021) {
      return {
        image: 'assets/scene-covid-2020.webp',
        mood: 'covid2020',
        caption: {
          zh: '2020 全球疫情熔断 · 空旷的航站楼与线上伯克希尔股东大会',
          en: '2020 Pandemic Circuit Breakers · Grounded jets & virtual annual meeting',
        },
      };
    }
    if (year >= 2023) {
      return {
        image: 'assets/scene-legacy-2025.webp',
        mood: 'legacy',
        caption: {
          zh: '内布拉斯加州奥马哈 · 世纪复利传奇与基维特广场的夕阳',
          en: 'Omaha, Nebraska · The twilight of a century-long compounding legacy',
        },
      };
    }
    return {
      image: 'assets/scene-omaha-home.webp',
      mood: 'calm',
      caption: {
        zh: '美国内布拉斯加州奥马哈 · 法纳姆街灰泥老宅与静谧的阅读时光',
        en: 'Omaha, Nebraska · Quiet reading hours at the Farnam Street home',
      },
    };
  }

  function getIdentityForYear(year) {
    const age = Math.max(0, year - START_YEAR);

    let location = { zh: '美国 · 内布拉斯加州奥马哈', en: 'Omaha, Nebraska, USA' };
    if (year >= 1943 && year <= 1948) {
      location = { zh: '美国 · 华盛顿特区', en: 'Washington, D.C., USA' };
    } else if (year === 1949) {
      location = { zh: '美国 · 内布拉斯加州林肯', en: 'Lincoln, Nebraska, USA' };
    } else if (year === 1950 || year === 1951) {
      location = { zh: '美国 · 纽约哥伦比亚大学', en: 'New York City (Columbia)' };
    } else if (year >= 1954 && year <= 1955) {
      location = { zh: '美国 · 纽约华尔街', en: 'Wall Street, New York' };
    }

    let stage = { zh: '幼年学步', en: 'Early Childhood' };
    let dream = { zh: '把数字记在脑子里', en: 'Memorize every number' };
    if (age >= 6 && age <= 12) {
      stage = { zh: '奥马哈小报童 / 小学', en: 'Omaha Boy / Grade School' };
      dream = { zh: '35岁前成为百万富翁', en: 'Be a millionaire by 35' };
    } else if (age >= 13 && age <= 17) {
      stage = { zh: '华盛顿高中生 / 送报员', en: 'High School / Paper Route' };
      dream = { zh: '靠自己攒下第一桶金', en: 'Build my own capital base' };
    } else if (age >= 18 && age <= 21) {
      stage = { zh: '哥伦比亚商学院硕士', en: 'Columbia Business School' };
      dream = { zh: '追随格雷厄姆学价值投资', en: 'Master value under Graham' };
    } else if (age >= 22 && age <= 25) {
      stage = { zh: '华尔街证券分析师', en: 'Wall Street Analyst' };
      dream = { zh: '翻遍穆迪手册寻找烟蒂股', en: 'Find every net-net bargain' };
    } else if (age >= 26 && age <= 34) {
      stage = { zh: '巴菲特合伙企业创始人', en: 'Partnership Founder' };
      dream = { zh: '用复利跑赢道琼斯指数', en: 'Compound ahead of the Dow' };
    } else if (age >= 35 && age <= 54) {
      stage = { zh: '伯克希尔·哈撒韦董事长', en: 'Berkshire Chairman' };
      dream = { zh: '买下拥有宽阔护城河的好生意', en: 'Own wonderful moat businesses' };
    } else if (age >= 55 && age <= 75) {
      stage = { zh: '奥马哈先知 · 投资大师', en: 'Oracle of Omaha' };
      dream = { zh: '守住能力圈与内心记分牌', en: 'Guard the inner scorecard' };
    } else if (age >= 76) {
      stage = { zh: '伯克希尔掌门 · 世纪传奇', en: 'Century Legend · CEO' };
      dream = { zh: '留给世界一座永续堡垒与善意', en: 'Leave a fortress & philanthropy' };
    }

    return {
      name: { zh: '沃伦·E·巴菲特', en: 'Warren E. Buffett' },
      gender: { zh: '男', en: 'Male' },
      birth: { zh: '1930年8月', en: 'Aug 1930' },
      location,
      familyScore: 4, // ●●●●○
      stage,
      temperament: { zh: '理性 · 克制而好奇', en: 'Calm · Rational' },
      talent: { zh: '数字记忆 · 商业洞察', en: 'Numbers · Business Sense' },
      dream,
      mrz1: 'P<USABUFFETT<<WARREN<EDWARD<<<<<<<<<<<<<<<<<',
      mrz2: `193008304M${year}1231OMAHA<<BRK<A<<<<<<<<<<<${String(age).padStart(3, '0')}`,
    };
  }

  function getFamilyForYear(year, knowledgeScore) {
    const age = Math.max(0, year - START_YEAR);
    const members = [];

    const addMember = (relationZh, relationEn, name, born, died, startYear, noteZh, noteEn) => {
      if (year < startYear) return;
      const isDeceased = died !== null && year >= died;
      const mAge = isDeceased ? died - born : Math.max(0, year - born);
      members.push({
        relation: { zh: relationZh, en: relationEn },
        name,
        age: mAge,
        deceased: isDeceased,
        status: isDeceased
          ? { zh: `已故（享年 ${mAge} 岁）`, en: `Passed (age ${mAge})` }
          : { zh: `${mAge} 岁 · ${noteZh}`, en: `Age ${mAge} · ${noteEn}` },
      });
    };

    addMember('母亲', 'Mother', 'Leila Buffett', 1904, 1996, 1930, '治家严谨', 'Strict homemaker');
    addMember('父亲', 'Father', 'Howard Buffett', 1903, 1964, 1930, year >= 1943 && year <= 1952 ? '美国国会议员' : '证券经纪人', year >= 1943 && year <= 1952 ? 'U.S. Congressman' : 'Stockbroker');
    addMember('姐姐', 'Sister', 'Doris Buffett', 1928, 2020, 1930, '合买第一只股', 'First-stock partner');
    addMember('妹妹', 'Sister', 'Bertie Buffett', 1933, null, 1933, '一生挚亲', 'Lifelong confidante');
    addMember('妻子', 'Spouse', 'Susan Buffett', 1932, 2004, 1952, '灵魂港湾', 'Heart of the family');
    addMember('搭档', 'Partner', 'Charlie Munger', 1924, 2023, 1959, '半世纪挚友', 'Architectural partner');
    addMember('伴侣', 'Spouse', 'Astrid Menks', 1946, null, 2006, '晚年相伴', 'Late-life companion');

    const annualReportLv = Math.max(1, Math.min(10, Math.floor((knowledgeScore || 20) / 10)));
    const interests = [
      { zh: `读年报 Lv.${annualReportLv}`, en: `Annual Reports Lv.${annualReportLv}` },
    ];
    if (age >= 18) {
      const bridgeLv = Math.max(1, Math.min(10, Math.floor((age - 15) / 8)));
      interests.push({ zh: `桥牌 Lv.${bridgeLv}`, en: `Bridge Lv.${bridgeLv}` });
    }
    if (age >= 58) {
      interests.push({ zh: '樱桃可乐 · 每日5罐', en: 'Cherry Coke · 5/day' });
    } else if (age >= 6) {
      interests.push({ zh: '攒硬币与复利计算', en: 'Coins & Compounding' });
    }

    return { members, interests };
  }

  function getContemporariesForYear(year) {
    const list = [];

    // 1. Charlie Munger (1924–2023)
    const mungerAge = Math.min(99, year - 1924);
    let mungerStatus = { zh: '在奥马哈祖父杂货店搬货打工', en: 'Working at Ernest Buffett’s grocery' };
    if (year >= 1943 && year <= 1945) mungerStatus = { zh: '在美军气象部队服役', en: 'Serving as Army meteorologist' };
    else if (year >= 1946 && year <= 1948) mungerStatus = { zh: '攻读哈佛法学院', en: 'Studying at Harvard Law School' };
    else if (year >= 1949 && year <= 1961) mungerStatus = { zh: '在加州做律师与房地产开发', en: 'Practicing law & real estate in CA' };
    else if (year >= 1962 && year <= 1975) mungerStatus = { zh: '运营芒格合伙基金', en: 'Running Wheeler, Munger & Co.' };
    else if (year >= 1976 && year <= 2022) mungerStatus = { zh: '任伯克希尔副董事长，倡导普世智慧', en: 'Berkshire Vice Chair & mental models' };
    else if (year >= 2023) mungerStatus = { zh: '已故（1924–2023），智慧永存', en: 'Passed (1924–2023), timeless legacy' };
    list.push({ name: 'Charlie Munger', age: mungerAge, deceased: year >= 2023, status: mungerStatus });

    // 2. Benjamin Graham (1894–1976) or Tom Murphy (1925–2022) after 1976
    if (year <= 1976) {
      const gAge = year - 1894;
      let gStatus = { zh: '在哥伦比亚大学讲授证券分析', en: 'Teaching Security Analysis at Columbia' };
      if (year === 1934) gStatus = { zh: '出版传世巨著《证券分析》', en: 'Publishes classic "Security Analysis"' };
      else if (year === 1949) gStatus = { zh: '出版《聪明的投资者》', en: 'Publishes "The Intelligent Investor"' };
      else if (year >= 1956 && year <= 1975) gStatus = { zh: '退休移居加州，修订价值投资著作', en: 'Retired in California, revising classics' };
      else if (year === 1976) gStatus = { zh: '9月辞世，奠定价值投资百年基石', en: 'Passes away, father of value investing' };
      list.push({ name: 'Benjamin Graham', age: gAge, deceased: year >= 1976, status: gStatus });
    } else {
      const tmAge = Math.min(96, year - 1925);
      let tmStatus = { zh: '掌舵大都会传播，堪称全美最佳CEO', en: 'Leading Capital Cities, model CEO' };
      if (year >= 1985 && year <= 1995) tmStatus = { zh: '执掌大都会/ABC，伯克希尔重仓挚友', en: 'Heading Cap Cities/ABC, close ally' };
      else if (year >= 1996 && year <= 2021) tmStatus = { zh: '退居伯克希尔董事，长期建言献策', en: 'Serving on Berkshire’s board' };
      else if (year >= 2022) tmStatus = { zh: '已故（1925–2022），管理学典范', en: 'Passed (1925–2022), management icon' };
      list.push({ name: 'Tom Murphy', age: tmAge, deceased: year >= 2022, status: tmStatus });
    }

    // 3. Philip Fisher (1907–2004) or Greg Abel (1962–) after 2004
    if (year <= 2004) {
      const fAge = year - 1907;
      let fStatus = { zh: '在旧金山调研成长型工业企业', en: 'Scuttlebutt research in San Francisco' };
      if (year >= 1958 && year <= 1998) fStatus = { zh: '《怎样选择成长股》作者，重仓摩托罗拉', en: 'Author of "Common Stocks", holds Motorola' };
      else if (year >= 1999 && year < 2004) fStatus = { zh: '退休安度晚年，成长股哲学影响深远', en: 'Retired; growth philosophy endures' };
      else if (year === 2004) fStatus = { zh: '辞世（享年96岁），启迪巴菲特蜕变', en: 'Passes at 96; shaped Buffett’s evolution' };
      list.push({ name: 'Philip Fisher', age: fAge, deceased: year >= 2004, status: fStatus });
    } else {
      const gaAge = year - 1962;
      let gaStatus = { zh: '掌管中美能源（后伯克希尔能源）', en: 'Leading MidAmerican / BHE Energy' };
      if (year >= 2018 && year <= 2020) gaStatus = { zh: '升任伯克希尔非保险业务副董事长', en: 'Berkshire Vice Chair, non-insurance' };
      else if (year >= 2021 && year <= 2024) gaStatus = { zh: '已定为伯克希尔下任CEO接班人', en: 'Designated successor as Berkshire CEO' };
      else if (year >= 2025) gaStatus = { zh: '准备接棒伯克希尔·哈撒韦CEO', en: 'Set to take over as Berkshire CEO' };
      list.push({ name: 'Greg Abel', age: gaAge, deceased: false, status: gaStatus });
    }

    // 4. John Templeton (1912–2008) before 1955; Bill Gates (1955–) from 1955 onward
    if (year < 1955) {
      const jtAge = year - 1912;
      const jtStatus =
        year < 1939
          ? { zh: '在耶鲁与牛津求学，钻研全球市场', en: 'Studying at Yale & Oxford' }
          : { zh: '在华尔街逢低扫货一美元以下股票', en: 'Buying $1 distressed stocks on Wall St.' };
      list.push({ name: 'John Templeton', age: jtAge, deceased: false, status: jtStatus });
    } else {
      const bgAge = year - 1955;
      let bgStatus = { zh: '生于西雅图，未来将与你成为忘年之交', en: 'Growing up in Seattle' };
      if (year >= 1968 && year <= 1974) bgStatus = { zh: '在湖滨中学迷上计算机编程', en: 'Coding nonstop at Lakeside School' };
      else if (year >= 1975 && year <= 1990) bgStatus = { zh: '创办微软，掀起个人电脑软件革命', en: 'Co-founds Microsoft, leading PC era' };
      else if (year >= 1991 && year <= 2005) bgStatus = { zh: '与你打桥牌、聊商业，登顶世界首富', en: 'Plays bridge with you; leads Microsoft' };
      else if (year >= 2006) bgStatus = { zh: '与你携手推动“捐赠誓言”与全球慈善', en: 'Co-leads global philanthropy & Giving Pledge' };
      list.push({ name: 'Bill Gates', age: bgAge, deceased: false, status: bgStatus });
    }

    return list;
  }

  function getFocusOptionsForAge(age) {
    if (age <= 17) {
      return [
        {
          id: 'reading',
          label: { zh: '泡图书馆读书', en: 'Library Reading' },
          hint: { zh: '知识↑ 幸福稍↓', en: 'Know↑ Happy↓' },
          delta: { knowledge: 3, happiness: -1, health: 0, relationships: 0 },
          wealthBoost: 0,
        },
        {
          id: 'hustle',
          label: { zh: '卖可乐 / 送报纸', en: 'Paper Route / Coke' },
          hint: { zh: '资产↑ 知识↑', en: 'Wealth↑ Know↑' },
          delta: { knowledge: 2, happiness: 0, health: 1, relationships: 0 },
          wealthBoost: 1,
        },
        {
          id: 'family',
          label: { zh: '帮忙家里', en: 'Help Family' },
          hint: { zh: '关系↑ 知识稍↓', en: 'Rel↑ Know↓' },
          delta: { knowledge: -1, happiness: 1, health: 0, relationships: 3 },
          wealthBoost: 0,
        },
        {
          id: 'sports',
          label: { zh: '骑车运动', en: 'Cycling & Play' },
          hint: { zh: '健康↑ 幸福↑', en: 'Health↑ Happy↑' },
          delta: { knowledge: 0, happiness: 1, health: 3, relationships: 0 },
          wealthBoost: 0,
        },
        {
          id: 'bottlecaps',
          label: { zh: '收集瓶盖统计', en: 'Count Bottle Caps' },
          hint: { zh: '幸福↑ 知识↑', en: 'Happy↑ Know↑' },
          delta: { knowledge: 1, happiness: 3, health: 0, relationships: 0 },
          wealthBoost: 0,
        },
      ];
    }

    if (age <= 34) {
      return [
        {
          id: 'reports',
          label: { zh: '精读穆迪手册', en: 'Read Moody’s' },
          hint: { zh: '知识↑ 关系稍↓', en: 'Know↑ Rel↓' },
          delta: { knowledge: 3, happiness: 0, health: 0, relationships: -1 },
          wealthBoost: 0.5,
        },
        {
          id: 'deals',
          label: { zh: '调研烟蒂股', en: 'Hunt Bargains' },
          hint: { zh: '资产↑ 知识↑', en: 'Wealth↑ Know↑' },
          delta: { knowledge: 2, happiness: 0, health: -1, relationships: 0 },
          wealthBoost: 1,
        },
        {
          id: 'mentors',
          label: { zh: '请教格雷厄姆/芒格', en: 'Talk to Mentors' },
          hint: { zh: '关系↑ 知识↑', en: 'Rel↑ Know↑' },
          delta: { knowledge: 2, happiness: 1, health: 0, relationships: 3 },
          wealthBoost: 0,
        },
        {
          id: 'family',
          label: { zh: '陪伴家人', en: 'Family Time' },
          hint: { zh: '幸福↑ 关系↑', en: 'Happy↑ Rel↑' },
          delta: { knowledge: 0, happiness: 3, health: 1, relationships: 2 },
          wealthBoost: 0,
        },
        {
          id: 'health',
          label: { zh: '规律作息', en: 'Steady Routine' },
          hint: { zh: '健康↑ 幸福↑', en: 'Health↑ Happy↑' },
          delta: { knowledge: 0, happiness: 1, health: 3, relationships: 0 },
          wealthBoost: 0,
        },
      ];
    }

    return [
      {
        id: 'reports',
        label: { zh: '精读年报', en: 'Read 10-Ks' },
        hint: { zh: '知识↑', en: 'Know↑' },
        delta: { knowledge: 3, happiness: 0, health: 0, relationships: 0 },
        wealthBoost: 0.5,
      },
      {
        id: 'business',
        label: { zh: '调研好生意', en: 'Study Moats' },
        hint: { zh: '资产↑ 知识↑', en: 'Wealth↑ Know↑' },
        delta: { knowledge: 2, happiness: 0, health: 0, relationships: 0 },
        wealthBoost: 1,
      },
      {
        id: 'munger',
        label: { zh: '与芒格长谈', en: 'Call Munger' },
        hint: { zh: '关系↑ 知识↑', en: 'Rel↑ Know↑' },
        delta: { knowledge: 2, happiness: 1, health: 0, relationships: 3 },
        wealthBoost: 0,
      },
      {
        id: 'bridge',
        label: { zh: '打桥牌 / 陪家人', en: 'Bridge & Family' },
        hint: { zh: '幸福↑ 关系↑', en: 'Happy↑ Rel↑' },
        delta: { knowledge: 0, happiness: 3, health: 1, relationships: 2 },
        wealthBoost: 0,
      },
      {
        id: 'health',
        label: { zh: '保持作息', en: 'Stay Rested' },
        hint: { zh: '健康↑', en: 'Health↑' },
        delta: { knowledge: 0, happiness: 1, health: 3, relationships: 0 },
        wealthBoost: 0,
      },
    ];
  }

  const LIFE_MAP_MILESTONES = [
    { year: 1930, age: 0, label: { zh: '奥马哈出生', en: 'Born in Omaha' } },
    { year: 1936, age: 6, label: { zh: '可乐套利', en: 'Coke 6-Pack' }, chapterId: 1 },
    { year: 1942, age: 12, label: { zh: '首只股票', en: 'First Stock' }, chapterId: 2 },
    { year: 1950, age: 20, label: { zh: '拜师格雷厄姆', en: 'Columbia' }, chapterId: 3 },
    { year: 1956, age: 26, label: { zh: '合伙企业', en: 'Partnership' }, chapterId: 4 },
    { year: 1965, age: 35, label: { zh: '接手伯克希尔', en: 'Berkshire' }, chapterId: 7 },
    { year: 1972, age: 42, label: { zh: '喜诗糖果', en: 'See’s Candies' }, chapterId: 9 },
    { year: 1988, age: 58, label: { zh: '重仓可口可乐', en: 'Coca-Cola' }, chapterId: 11 },
    { year: 1999, age: 69, label: { zh: '坚守泡沫外', en: 'Dot-Com' }, chapterId: 13 },
    { year: 2008, age: 78, label: { zh: '救市与比亚迪', en: '2008 & BYD' }, chapterId: 15 },
    { year: 2016, age: 86, label: { zh: '重仓苹果', en: 'Apple Bet' }, chapterId: 18 },
    { year: 2025, age: 95, label: { zh: '世纪谢幕', en: 'Final Chapter' }, chapterId: 20 },
  ];

  // Historical month assignments for YEAR_EVENTS (defaults to historically accurate month)
  const YEAR_EVENT_MONTHS = {
    1930: 8,
    1931: 11,
    1932: 7,
    1933: 7,
    1934: 5,
    1935: 6,
    1936: 7,
    1937: 9,
    1938: 5,
    1939: 9,
    1940: 6,
    1941: 8,
    1942: 3,
    1943: 1,
    1944: 4,
    1945: 6,
    1946: 5,
    1947: 9,
    1948: 9,
    1949: 11,
    1950: 9,
    1951: 10,
    1952: 4,
    1953: 7,
    1954: 8,
    1955: 4,
    1956: 5,
    1957: 11,
    1958: 4,
    1959: 6,
    1960: 7,
    1961: 8,
    1962: 10,
    1963: 11,
    1964: 4,
    1965: 5,
    1966: 10,
    1967: 3,
    1968: 12,
    1969: 5,
    1970: 9,
    1971: 8,
    1972: 1,
    1973: 5,
    1974: 11,
    1975: 6,
    1976: 9,
    1977: 4,
    1978: 5,
    1979: 10,
    1980: 5,
    1981: 3,
    1982: 8,
    1983: 8,
    1984: 5,
    1985: 7,
    1986: 2,
    1987: 10,
    1988: 9,
    1989: 7,
    1990: 10,
    1991: 9,
    1992: 2,
    1993: 11,
    1994: 10,
    1995: 8,
    1996: 5,
    1997: 7,
    1998: 10,
    1999: 7,
    2000: 6,
    2001: 4,
    2002: 2,
    2003: 7,
    2004: 8,
    2005: 5,
    2006: 6,
    2007: 10,
    2008: 6,
    2009: 11,
    2010: 6,
    2011: 11,
    2012: 4,
    2013: 2,
    2014: 5,
    2015: 8,
    2016: 5,
    2017: 1,
    2018: 5,
    2019: 7,
    2020: 1,
    2021: 5,
    2022: 6,
    2023: 11,
    2024: 8,
    2025: 5,
  };

  // Additional authentic monthly records for major historical years (e.g., 2008, 2020, 2004, 2025)
  const EXTRA_MONTHLY_EVENTS = {
    '1941-12': {
      tag: 'milestone',
      zh: '12月7日珍珠港事件震惊世界，美国正式卷入二战，华尔街陷入战时恐慌。',
      en: 'Pearl Harbor shocks the world on Dec 7; the U.S. enters WWII as Wall Street reels.',
      headline: {
        paper: { zh: '纽约时报号外 · THE NEW YORK TIMES', en: 'THE NEW YORK TIMES · EXTRA' },
        title: { zh: '珍珠港遇袭，美国正式参战！华尔街跌入战时冰点', en: 'PEARL HARBOR ATTACKED; U.S. ENTERS WAR AS STOCKS PLUNGE' },
        deck: { zh: '太平洋炮火震动全球市场，11 岁的奥马哈少年正攥着积蓄等待人生第一只股票。', en: 'Global markets reel from wartime panic as an 11-year-old in Omaha watches the tape.' },
      },
    },
    '1969-10': {
      tag: 'milestone',
      zh: '向合伙人寄出最后一封合伙企业告别信，把资金与伯克希尔股权分配给每一位信赖你的老朋友。',
      en: 'Sends the final partnership letter, returning capital and Berkshire shares to longtime partners.',
    },
    '1974-09': {
      tag: 'milestone',
      zh: '道琼斯指数跌破 600 点，你在华尔街一片悲观中持续低吸优质企业股权。',
      en: 'The Dow breaks below 600; amid Wall Street gloom, you keep accumulating undervalued moats.',
    },
    '1999-12': {
      tag: 'quote',
      zh: '《巴伦周刊》刊出轰动封面《沃伦，你怎么了？》，公开质疑你在互联网狂潮中已经过时。',
      en: 'Barron’s runs its infamous cover "What’s Wrong, Warren?", questioning if you have lost your touch.',
      headline: {
        paper: { zh: '巴伦周刊 · BARRON’S WEEKLY', en: 'BARRON’S WEEKLY · COVER STORY' },
        title: { zh: '沃伦，你怎么了？互联网狂潮下奥马哈先知遭全网质疑', en: 'WHAT’S WRONG, WARREN? WALL STREET MOCKS BUFFETT IN DOT-COM MANIA' },
        deck: { zh: '纳斯达克年内飙涨逾 85%，坚守能力圈不买科技股的伯克希尔创下数十年最差相对表现。', en: 'As Nasdaq rockets 85%+, Berkshire lags badly while Buffett refuses to chase unprofitable dot-coms.' },
      },
    },
    '2004-07': {
      tag: 'milestone',
      zh: '发妻苏珊·巴菲特因病辞世，相伴半生的灵魂港湾离去令你深感悲痛。',
      en: 'Beloved wife Susan Buffett passes away, leaving an irreplaceable void after half a century together.',
    },
    '2008-09': {
      tag: 'milestone',
      zh: '雷曼兄弟倒闭引爆全球金融海啸，华尔街高管深夜轮番致电奥马哈求援；自传《滚雪球》正式出版。',
      en: 'Lehman Brothers collapses, sparking the Global Financial Crisis; Wall Street chiefs dial Omaha overnight as "The Snowball" publishes.',
      headline: {
        paper: { zh: '华尔街日报号外 · THE WALL STREET JOURNAL', en: 'THE WALL STREET JOURNAL · EXTRA' },
        title: { zh: '雷曼兄弟宣告破产！百年金融海啸席卷全球市场', en: 'LEHMAN BROTHERS COLLAPSES; SYSTEMIC PANIC GRIPS GLOBAL MARKETS' },
        deck: { zh: '信用市场一夜冰封，高盛等华尔街巨头深夜向奥马哈打来求救热线。', en: 'Credit freezes overnight as Wall Street titans place urgent midnight calls to Omaha.' },
      },
    },
    '2008-10': {
      tag: 'quote',
      zh: '在《纽约时报》发表名篇《买入美国，我正在买》，呼吁投资者不要在恐慌中抛弃美国企业。',
      en: 'Publishes "Buy American. I Am." in The New York Times, urging calm amid systemic panic.',
      headline: {
        paper: { zh: '纽约时报专栏 · THE NEW YORK TIMES', en: 'THE NEW YORK TIMES · OP-ED' },
        title: { zh: '巴菲特公开表态：《买入美国，我正在买》', en: 'BUFFETT DECLARES: “BUY AMERICAN. I AM.”' },
        deck: { zh: '全球股市深陷恐慌之际，奥马哈先知在头版撰文力挺美国长期国运，重申“别人恐惧时贪婪”。', en: 'Amid global panic, the Oracle of Omaha backs American enterprise and puts personal cash to work.' },
      },
    },
    '2020-03': {
      tag: 'milestone',
      zh: '新冠疫情全球蔓延，美股十天内罕见触发四次熔断，全球航班大面积停飞。',
      en: 'COVID-19 triggers four U.S. market circuit breakers in ten days as global aviation grinds to a halt.',
      headline: {
        paper: { zh: '金融时报特报 · FINANCIAL TIMES', en: 'FINANCIAL TIMES · SPECIAL EDITION' },
        title: { zh: '史无前例！美股十天内四次熔断，全球航线陷入停摆', en: 'HISTORIC SHOCK: FOUR CIRCUIT BREAKERS IN TEN DAYS AS JETS GROUND' },
        deck: { zh: '89 岁的巴菲特感慨“活了这么久头一回见到这种场面”，资本市场迎来疫情大考。', en: '“If you stick around long enough, you’ll see everything,” Buffett remarks as markets halt four times.' },
      },
    },
    '2020-05': {
      tag: 'speech',
      zh: '【演讲】首次举办无现场观众的线上伯克希尔股东大会，坦诚清仓四大航空股并重申“永远不要做空美国”。',
      en: '[Speech] Hosts Berkshire’s first-ever virtual annual meeting, candidly explaining the airline exit and reiterating "Never bet against America."',
    },
    '2025-12': {
      tag: 'milestone',
      zh: '95岁正式卸任伯克希尔·哈撒韦 CEO，平稳交棒格雷格·阿贝尔，圆满合上百年复利传奇。',
      en: 'At 95, formally hands over Berkshire Hathaway’s CEO reins to Greg Abel, closing a century-long compounding legend.',
    },
  };

  // Front-page newspaper headlines attached to major YEAR_EVENTS months
  const YEAR_EVENT_HEADLINES = {
    1931: {
      paper: { zh: '奥马哈世界先驱报 · OMAHA WORLD-HERALD', en: 'OMAHA WORLD-HERALD · SPECIAL' },
      title: { zh: '大萧条席卷全美！标普腰斩 47%，银行接连倒闭', en: 'GREAT DEPRESSION DEEPENS: S&P PLUNGES 47% AS BANKS FAIL' },
      deck: { zh: '霍华德·巴菲特失去银行工作并创办小证券行，节俭与风险意识从此刻进家族基因。', en: 'Howard Buffett loses his bank job and opens a tiny brokerage, instilling lifelong thrift.' },
    },
    1987: {
      paper: { zh: '华尔街日报 · THE WALL STREET JOURNAL', en: 'THE WALL STREET JOURNAL · EXTRA' },
      title: { zh: '黑色星期一！道指单日暴跌 22.6%，创百年最大跌幅', en: 'BLACK MONDAY: DOW CRASHES 22.6% IN WORST SINGLE-DAY DROP' },
      deck: { zh: '华尔街交易大厅一片惊呼，奥马哈办公室里的巴菲特却平静读完早报。', en: 'Panic engulfs Wall Street trading floors while Buffett quietly reads the morning paper in Omaha.' },
    },
    2019: {
      paper: { zh: '彭博全球快讯 · BLOOMBERG EXTRA', en: 'BLOOMBERG NEWS · GLOBAL EXTRA' },
      title: { zh: '天价饭局突发变故！孙宇晨 456.7888 万美元拍下巴菲特午餐后“肾结石”取消', en: 'CRYPTO FOUNDER JUSTIN SUN POSTPONES $4.57M BUFFETT LUNCH CITING KIDNEY STONES' },
      deck: { zh: '距离开饭仅剩三天突发临时取消，一场传统价值派与加密圈的跨界碰撞引发全球热议。', en: 'Abrupt cancellation three days before dinner sparks worldwide headlines across finance and crypto.' },
    },
    2022: {
      paper: { zh: '路透社头条 · REUTERS SPECIAL', en: 'REUTERS · FRONT PAGE' },
      title: { zh: '1,900.01 万美元天价收官！21 届巴菲特慈善午餐圆满落幕', en: '$19,000,100 FINALE! BUFFETT’S LAST CHARITY LUNCH SMASHES ALL RECORDS' },
      deck: { zh: '原系列最后一届午餐拍卖刷新历史天价，二十余载累计为 GLIDE 慈善基金会募款逾 5,300 万美元。', en: 'The final GLIDE charity lunch caps 21 auctions that raised more than $53M for the homeless.' },
    },
    2025: {
      paper: { zh: '奥马哈编年史号外 · THE OMAHA CHRONICLE', en: 'THE OMAHA CHRONICLE · FINAL EXTRA' },
      title: { zh: '一个时代的终章！95 岁巴菲特在全场起立鼓掌中宣布年底卸任 CEO', en: 'END OF AN ERA: WARREN BUFFETT, 95, ANNOUNCES RETIREMENT AS BERKSHIRE CEO' },
      deck: { zh: '执掌伯克希尔六十载缔造超五万倍复利神话，格雷格·阿贝尔将接过奥马哈火炬。', en: 'After six decades at Berkshire’s helm, the Oracle of Omaha passes the torch to Greg Abel.' },
    },
  };

  function getEventMonthForYear(year) {
    return YEAR_EVENT_MONTHS[year] || 6;
  }

  function getEventsForMonth(year, month) {
    const list = [];
    const mainEv = YEAR_EVENTS[year];
    if (mainEv && getEventMonthForYear(year) === month) {
      list.push({
        year,
        month,
        tag: mainEv.tag || null,
        zh: mainEv.zh,
        en: mainEv.en,
        headline: YEAR_EVENT_HEADLINES[year] || null,
      });
    }
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const extra = EXTRA_MONTHLY_EVENTS[key];
    if (extra) {
      list.push({
        year,
        month,
        tag: extra.tag || null,
        zh: extra.zh,
        en: extra.en,
        headline: extra.headline || null,
      });
    }
    return list;
  }

  // Special crisis / milestone years where the era scene illustration takes priority by default
  const SPECIAL_SCENE_YEARS = new Set([1936, 1973, 1974, 1999, 2008, 2020, 2025]);

  function isSpecialSceneYear(year) {
    return SPECIAL_SCENE_YEARS.has(year);
  }

  // Core investable heavy-position stocks with historical price anchor trajectories
  // anchors: [decimalYear, price]
  const STOCK_CATALOG = {
    cities: {
      id: 'cities',
      ticker: 'CS-PF',
      currency: '$',
      name: { zh: '城市服务优先股', en: 'Cities Service Pref.' },
      volatility: 0.045,
      anchors: [
        [1942.2, 38.25],
        [1942.5, 27.0],
        [1942.8, 40.0],
        [1943.5, 68.0],
        [1944.5, 118.0],
        [1945.8, 188.0],
        [1946.6, 202.0],
        [1948.0, 175.0],
        [1950.5, 215.0],
      ],
    },
    axp: {
      id: 'axp',
      ticker: 'AXP',
      currency: '$',
      name: { zh: '美国运通', en: 'American Express' },
      volatility: 0.04,
      anchors: [
        [1963.9, 35.0],
        [1964.3, 39.5],
        [1964.9, 49.0],
        [1965.8, 68.0],
        [1966.8, 86.0],
        [1967.8, 132.0],
        [1968.9, 185.0],
        [1970.5, 152.0],
        [1973.0, 210.0],
      ],
    },
    brk: {
      id: 'brk',
      ticker: 'BRK-A',
      currency: '$',
      name: { zh: '伯克希尔·哈撒韦', en: 'Berkshire Hathaway' },
      volatility: 0.032,
      anchors: [
        [1965.4, 18.0],
        [1966.8, 19.5],
        [1968.5, 31.0],
        [1970.5, 42.0],
        [1972.5, 80.0],
        [1974.8, 41.0],
        [1977.5, 118.0],
        [1980.0, 380.0],
        [1985.0, 2450.0],
        [1990.0, 6675.0],
        [1998.0, 70000.0],
        [2008.9, 96600.0],
        [2016.0, 215000.0],
        [2025.9, 710000.0],
      ],
    },
    wpo: {
      id: 'wpo',
      ticker: 'WPO',
      currency: '$',
      name: { zh: '华盛顿邮报', en: 'Washington Post' },
      volatility: 0.042,
      anchors: [
        [1973.4, 6.3],
        [1974.9, 4.6],
        [1975.8, 6.2],
        [1976.9, 10.5],
        [1978.5, 19.5],
        [1980.5, 22.8],
        [1983.5, 68.0],
        [1986.5, 156.0],
        [1988.5, 212.0],
        [1995.0, 285.0],
        [2005.0, 780.0],
      ],
    },
    ko: {
      id: 'ko',
      ticker: 'KO',
      currency: '$',
      name: { zh: '可口可乐', en: 'Coca-Cola' },
      volatility: 0.03,
      anchors: [
        [1988.7, 2.5],
        [1989.9, 4.1],
        [1991.8, 8.2],
        [1994.5, 10.8],
        [1996.8, 17.5],
        [1998.5, 22.8],
        [2000.3, 14.9],
        [2003.2, 12.1],
        [2007.9, 16.5],
        [2009.2, 11.4],
        [2013.5, 21.0],
        [2019.8, 31.5],
        [2025.9, 39.5],
      ],
    },
    goog: {
      id: 'goog',
      ticker: 'GOOG',
      currency: '$',
      name: { zh: '谷歌', en: 'Google' },
      volatility: 0.048,
      anchors: [
        [2004.6, 85.0],
        [2005.9, 415.0],
        [2007.9, 690.0],
        [2008.9, 305.0],
        [2010.9, 595.0],
        [2013.9, 1120.0],
        [2017.9, 2100.0],
        [2021.9, 5800.0],
        [2025.9, 7600.0],
      ],
    },
    gs: {
      id: 'gs',
      ticker: 'GS',
      currency: '$',
      name: { zh: '高盛优先股', en: 'Goldman Sachs Pref.' },
      volatility: 0.052,
      anchors: [
        [2008.7, 115.0],
        [2008.9, 66.0],
        [2009.2, 79.0],
        [2009.8, 172.0],
        [2010.9, 168.0],
        [2011.3, 164.0],
        [2012.5, 105.0],
        [2014.5, 178.0],
        [2017.5, 228.0],
        [2021.5, 375.0],
        [2025.9, 560.0],
      ],
    },
    byd: {
      id: 'byd',
      ticker: '1211.HK',
      currency: 'HK$',
      name: { zh: '比亚迪', en: 'BYD Company' },
      volatility: 0.06,
      anchors: [
        [2008.8, 8.0],
        [2009.8, 76.0],
        [2010.8, 46.0],
        [2011.9, 16.5],
        [2013.5, 31.0],
        [2015.5, 48.0],
        [2018.8, 49.0],
        [2020.2, 39.0],
        [2021.8, 295.0],
        [2022.6, 318.0],
        [2023.8, 235.0],
        [2025.5, 340.0],
      ],
    },
    ibm: {
      id: 'ibm',
      ticker: 'IBM',
      currency: '$',
      name: { zh: 'IBM', en: 'IBM' },
      volatility: 0.035,
      anchors: [
        [2011.9, 170.0],
        [2012.8, 198.0],
        [2013.3, 212.0],
        [2014.9, 160.0],
        [2015.9, 137.0],
        [2016.9, 165.0],
        [2018.2, 152.0],
        [2018.9, 114.0],
        [2020.9, 125.0],
        [2023.5, 142.0],
        [2025.5, 225.0],
      ],
    },
    aapl: {
      id: 'aapl',
      ticker: 'AAPL',
      currency: '$',
      name: { zh: '苹果', en: 'Apple Inc.' },
      volatility: 0.042,
      anchors: [
        [2016.4, 24.5],
        [2017.5, 37.0],
        [2018.7, 56.0],
        [2018.9, 39.0],
        [2019.9, 73.0],
        [2020.2, 61.0],
        [2020.9, 132.0],
        [2021.9, 177.0],
        [2022.9, 130.0],
        [2023.9, 192.0],
        [2024.8, 226.0],
        [2025.9, 248.0],
      ],
    },
    jets: {
      id: 'jets',
      ticker: 'JETS',
      currency: '$',
      name: { zh: '美国四大航空股', en: 'U.S. Major Airlines' },
      volatility: 0.062,
      anchors: [
        [2020.3, 14.5],
        [2020.5, 13.0],
        [2021.3, 27.5],
        [2022.7, 16.5],
        [2023.8, 17.2],
        [2024.9, 23.5],
        [2025.9, 22.0],
      ],
    },
  };

  // Map chapterId + chosen optionId -> stockId in STOCK_CATALOG
  const CHAPTER_STOCK_TRIGGERS = {
    2: { b: 'cities', c: 'cities' },
    6: { b: 'axp' },
    7: { b: 'brk', c: 'brk' },
    10: { a: 'wpo' },
    11: { b: 'ko', c: 'ko' },
    14: { b: 'goog' },
    15: { b: 'gs', c: 'gs' },
    16: { a: 'byd', c: 'byd' },
    17: { a: 'ibm', c: 'ibm' },
    18: { a: 'aapl', b: 'aapl' },
    19: { a: 'jets', b: 'jets' },
  };

  function getStockConfigForDecision(chapterId, optionId) {
    const chMap = CHAPTER_STOCK_TRIGGERS[chapterId];
    if (!chMap) return null;
    const stockId = chMap[optionId];
    return stockId ? STOCK_CATALOG[stockId] || null : null;
  }

  function getStockPriceAt(stockId, year, month) {
    const cfg = STOCK_CATALOG[stockId];
    if (!cfg || !cfg.anchors || cfg.anchors.length === 0) return 100;
    const t = year + (month - 1) / 12;
    const anchors = cfg.anchors;
    let base = anchors[anchors.length - 1][1];
    if (t <= anchors[0][0]) {
      base = anchors[0][1];
    } else {
      for (let i = 1; i < anchors.length; i++) {
        const [t1, p1] = anchors[i - 1];
        const [t2, p2] = anchors[i];
        if (t <= t2) {
          const frac = (t - t1) / Math.max(0.01, t2 - t1);
          base = p1 * Math.pow(p2 / Math.max(0.01, p1), frac);
          break;
        }
      }
    }
    // Deterministic realistic monthly market noise so price ticks organically
    const seed = year * 13 + month * 7 + stockId.charCodeAt(0) * 19;
    const wave = Math.sin(seed * 1.7) * 0.6 + Math.cos(seed * 0.83) * 0.4;
    const jitter = 1 + wave * (cfg.volatility || 0.04);
    const price = Math.max(0.5, base * jitter);
    return price >= 1000 ? Math.round(price) : Number(price.toFixed(2));
  }

  window.BuffettApp.Chronicle = {
    START_YEAR,
    START_MONTH,
    END_YEAR,
    END_MONTH,
    computeAge,
    CHAPTER_YEARS,
    CHAPTER_DATES,
    YEAR_EVENTS,
    YEARLY_EVENTS: YEAR_EVENTS,
    YEAR_EVENT_HEADLINES,
    EXTRA_MONTHLY_EVENTS,
    getEventMonthForYear,
    getEventsForMonth,
    SPECIAL_SCENE_YEARS,
    isSpecialSceneYear,
    STOCK_CATALOG,
    CHAPTER_STOCK_TRIGGERS,
    getStockConfigForDecision,
    getStockPriceAt,
    US_MARKET_HISTORY,
    LIFE_MAP_MILESTONES,
    getMarketForYear,
    getMarketHistoryUpTo,
    getPortraitForAge,
    getSceneForYear,
    getIdentityForYear,
    getFamilyForYear,
    getContemporariesForYear,
    getFocusOptionsForAge,
  };
})();
