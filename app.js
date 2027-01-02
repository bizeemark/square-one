'use strict';
(() => {
  const KEY = 'squareone';
  // When loaded as an extension, chrome.storage is available and sturdier than localStorage.
  const ext = (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) ? chrome : null;
  const $ = (s) => document.querySelector(s);

  // Several keys in one storage round trip. Opened as a plain file, each key is JSON in localStorage.
  async function stGet(keys) {
    if (ext) return ext.storage.local.get(keys);
    const out = {};
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v != null) try { out[k] = JSON.parse(v); } catch (e) { /* skip a damaged value */ }
    }
    return out;
  }
  // Returns a promise either way; localStorage's quota error rejects it instead of throwing.
  function stSet(obj) {
    return Promise.resolve().then(() => {
      if (ext) return ext.storage.local.set(obj);
      for (const [k, v] of Object.entries(obj)) localStorage.setItem(k, JSON.stringify(v));
    });
  }
  function stRemove(keys) {
    return Promise.resolve().then(() => {
      if (ext) return ext.storage.local.remove(keys);
      keys.forEach((k) => localStorage.removeItem(k));
    });
  }

  // `suggest` endpoints return OpenSearch-style ["query", ["s1", "s2", ...]] (Amazon returns {suggestions:[{value}]}).
  // Their hosts are listed in manifest.json host_permissions so the extension can call them.
  const GOOGLE_SUGGEST = 'https://suggestqueries.google.com/complete/search?client=firefox&ie=utf-8&oe=utf-8';
  const DEFAULT_ENGINES = [
    { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', keyword: 'g', tab: true,
      suggest: GOOGLE_SUGGEST + '&q=%s' },
    { id: 'ddg', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s', keyword: 'd', tab: true,
      suggest: 'https://duckduckgo.com/ac/?q=%s&type=list' },
    { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/results?search_query=%s', keyword: 'y', tab: true,
      suggest: GOOGLE_SUGGEST + '&ds=yt&q=%s' },
    { id: 'wikipedia', name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s', keyword: 'w', tab: false,
      suggest: 'https://en.wikipedia.org/w/api.php?action=opensearch&format=json&origin=*&search=%s' },
    { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com/mail/u/0/#search/%s', keyword: 'gm', tab: true, icon: { type: 'image', src: 'icons/gmail.ico' } },
    { id: 'drive', name: 'Google Drive', url: 'https://drive.google.com/drive/search?q=%s', keyword: 'dr', tab: true },
  ];
  // Ready-made engines that aren't in a new list, offered under "Add a search engine" in Settings.
  // Each `group` is a heading in that menu.
  const EXTRA_ENGINES = [
    { id: 'brave', name: 'Brave', url: 'https://search.brave.com/search?q=%s', keyword: 'b', tab: true, group: 'Search engines',
      suggest: 'https://search.brave.com/api/suggest?q=%s' },
    { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s', keyword: 'bi', tab: true, group: 'Search engines', suggest: '' },
    { id: 'startpage', name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s', keyword: 'sp', tab: true, group: 'Search engines',
      suggest: 'https://www.startpage.com/osuggestions?q=%s' },
    { id: 'ecosia', name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s', keyword: 'e', tab: true, group: 'Search engines',
      suggest: 'https://ac.ecosia.org/autocomplete?q=%s&type=list' },
    { id: 'kagi', name: 'Kagi', url: 'https://kagi.com/search?q=%s', keyword: 'k', tab: true, group: 'Search engines',
      suggest: 'https://kagi.com/api/autosuggest?q=%s' },
    { id: 'qwant', name: 'Qwant', url: 'https://www.qwant.com/?q=%s', keyword: 'qw', tab: true, group: 'Search engines',
      suggest: 'https://api.qwant.com/v3/suggest?q=%s&locale=en_US' },
    { id: 'yahoo', name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s', keyword: 'ya', tab: true, group: 'Search engines',
      suggest: 'https://search.yahoo.com/sugg/gossip/gossip-us-ura/?command=%s&output=sd1' },
    { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai/search?q=%s', keyword: 'p', tab: true, group: 'AI answers', suggest: '' },
    { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/?q=%s', keyword: 'gpt', tab: true, group: 'AI answers', suggest: '' },
    { id: 'claude', name: 'Claude', url: 'https://claude.ai/new?q=%s', keyword: 'c', tab: true, group: 'AI answers', suggest: '' },
    // These Google engines share one site, so their site icon is Google's G. Images has no logo of its own.
    { id: 'gimages', name: 'Google Images', url: 'https://www.google.com/search?tbm=isch&q=%s', home: 'https://images.google.com/', keyword: 'i', tab: true, group: 'Sites',
      suggest: GOOGLE_SUGGEST + '&q=%s',
      icon: { type: 'image', src: 'icons/google-images.svg' } },
    { id: 'gmaps', name: 'Google Maps', url: 'https://www.google.com/maps/search/%s', home: 'https://www.google.com/maps', keyword: 'm', tab: true, group: 'Sites', suggest: '',
      icon: { type: 'image', src: 'icons/google-maps.png' } },
    // Reddit's site icon is the old Snoo; this is its current orange-bubble logo.
    { id: 'reddit', name: 'Reddit', url: 'https://www.reddit.com/search/?q=%s', keyword: 'r', tab: true, group: 'Sites', suggest: '',
      icon: { type: 'image', src: 'icons/reddit.png' } },
    { id: 'x', name: 'X', url: 'https://x.com/search?q=%s&src=typed_query', keyword: 'x', tab: true, group: 'Sites', suggest: '' },
    { id: 'github', name: 'GitHub', url: 'https://github.com/search?q=%s&type=repositories', keyword: 'gh', tab: true, group: 'Sites', suggest: '' },
    { id: 'wolfram', name: 'Wolfram|Alpha', url: 'https://www.wolframalpha.com/input?i=%s', keyword: 'wa', tab: true, group: 'Sites', suggest: '' },
    { id: 'amazon', name: 'Amazon', url: 'https://www.amazon.com/s?k=%s', keyword: 'a', tab: true, group: 'Shopping',
      suggest: 'https://completion.amazon.com/api/2017/suggestions?mid=ATVPDKIKX0DER&alias=aps&prefix=%s' },
    { id: 'gshopping', name: 'Google Shopping', url: 'https://www.google.com/search?udm=28&q=%s', home: 'https://shopping.google.com/', keyword: 'gs', tab: true, group: 'Shopping',
      suggest: GOOGLE_SUGGEST + '&q=%s',
      icon: { type: 'image', src: 'icons/google-shopping.png' } },
    { id: 'walmart', name: 'Walmart', url: 'https://www.walmart.com/search?q=%s', keyword: 'wm', tab: true, group: 'Shopping', suggest: '' },
    { id: 'target', name: 'Target', url: 'https://www.target.com/s?searchTerm=%s', keyword: 'tg', tab: true, group: 'Shopping', suggest: '' },
    { id: 'costco', name: 'Costco', url: 'https://www.costco.com/s?keyword=%s', keyword: 'co', tab: true, group: 'Shopping', suggest: '' },
    { id: 'ebay', name: 'eBay', url: 'https://www.ebay.com/sch/i.html?_nkw=%s', keyword: 'eb', tab: true, group: 'Shopping', suggest: '' },
    { id: 'etsy', name: 'Etsy', url: 'https://www.etsy.com/search?q=%s', keyword: 'et', tab: true, group: 'Shopping', suggest: '' },
    { id: 'fbmarket', name: 'Facebook Marketplace', url: 'https://www.facebook.com/marketplace/search/?query=%s', home: 'https://www.facebook.com/marketplace/', keyword: 'fb', tab: true, group: 'Shopping', suggest: '' },
    { id: 'temu', name: 'Temu', url: 'https://www.temu.com/search_result.html?search_key=%s', keyword: 'tm', tab: true, group: 'Shopping', suggest: '' },
    { id: 'aliexpress', name: 'AliExpress', url: 'https://www.aliexpress.com/wholesale?SearchText=%s', keyword: 'ali', tab: true, group: 'Shopping', suggest: '',
      icon: { type: 'image', src: 'icons/aliexpress.png' } },
    { id: 'reverb', name: 'Reverb', url: 'https://reverb.com/marketplace?query=%s', keyword: 'rv', tab: true, group: 'Shopping', suggest: '' },
    { id: 'discogs', name: 'Discogs', url: 'https://www.discogs.com/search/?q=%s', keyword: 'dc', tab: true, group: 'Shopping', suggest: '' },
    { id: 'bestbuy', name: 'Best Buy', url: 'https://www.bestbuy.com/site/searchpage.jsp?st=%s', keyword: 'bb', tab: true, group: 'Shopping', suggest: '' },
    { id: 'bhphoto', name: 'B&H Photo', url: 'https://www.bhphotovideo.com/c/search?q=%s', keyword: 'bh', tab: true, group: 'Shopping', suggest: '' },
    { id: 'newegg', name: 'Newegg', url: 'https://www.newegg.com/p/pl?d=%s', keyword: 'ne', tab: true, group: 'Shopping', suggest: '' },
    { id: 'homedepot', name: 'Home Depot', url: 'https://www.homedepot.com/s/%s', keyword: 'hd', tab: true, group: 'Shopping', suggest: '' },
    { id: 'lowes', name: 'Lowe\'s', url: 'https://www.lowes.com/search?searchTerm=%s', keyword: 'lo', tab: true, group: 'Shopping', suggest: '' },
    { id: 'ikea', name: 'IKEA', url: 'https://www.ikea.com/us/en/search/?q=%s', keyword: 'ik', tab: true, group: 'Shopping', suggest: '' },
    { id: 'wayfair', name: 'Wayfair', url: 'https://www.wayfair.com/keyword.php?keyword=%s', keyword: 'wf', tab: true, group: 'Shopping', suggest: '' },
    { id: 'rei', name: 'REI', url: 'https://www.rei.com/search?q=%s', keyword: 'rei', tab: true, group: 'Shopping', suggest: '' },
    { id: 'zappos', name: 'Zappos', url: 'https://www.zappos.com/search?term=%s', keyword: 'zp', tab: true, group: 'Shopping', suggest: '' },
    { id: 'chewy', name: 'Chewy', url: 'https://www.chewy.com/s?query=%s', keyword: 'ch', tab: true, group: 'Shopping', suggest: '' },
    { id: 'camel', name: 'CamelCamelCamel', url: 'https://camelcamelcamel.com/search?sq=%s', keyword: 'ccc', tab: true, group: 'Shopping', suggest: '' },
  ];
  // Engine names drop a closing "Search" ("Brave Search" is "Brave"), so the box doesn't say "Search Brave Search".
  const engineName = (name) => String(name || '').trim().replace(/\s+search$/i, '');
  // Every ready-made engine, for filling in details (suggestions, icons) on saved copies.
  const BUILTIN_ENGINES = [...DEFAULT_ENGINES, ...EXTRA_ENGINES].map((e) => ({ ...e, name: engineName(e.name) }));
  const builtinEngine = (id) => BUILTIN_ENGINES.find((x) => x.id === id);

  // Built-in engines added in later versions are appended to a saved list, unless the user already had them or removed them.
  const LEGACY_ENGINE_IDS = ['google', 'brave', 'ddg', 'startpage', 'kagi', 'youtube', 'amazon', 'wikipedia'];
  function addNewBuiltinEngines(engines, seen) {
    const out = [...engines];
    for (const def of DEFAULT_ENGINES) {
      if (!seen.includes(def.id) && !out.some((e) => e.id === def.id)) out.push({ ...builtinEngine(def.id) });
    }
    return out;
  }

  // Brings a saved engine up to date. Ones from before a built-in icon existed get that icon (unless the
  // user picked their own), and names follow engineName.
  function updateSavedEngine(e) {
    const def = builtinEngine(e.id);
    const icon = def && def.icon && (!e.icon || e.icon.type === 'auto') ? { icon: { ...def.icon } } : {};
    return { ...e, name: engineName(e.name), ...icon };
  }

  // News sources: RSS or Atom feeds. These hosts are in manifest.json host_permissions;
  // sources added later ask the browser for access to their site.
  const GNEWS_LOCALE = (() => {
    const [lang, region] = (navigator.language || 'en-US').split('-');
    const gl = (region || 'US').toUpperCase();
    return `hl=${lang}-${gl}&gl=${gl}&ceid=${gl}:${lang}`;
  })();
  const DEFAULT_FEEDS = [
    { id: 'gnews', title: 'Google News: Top stories', url: `https://news.google.com/rss?${GNEWS_LOCALE}`, on: true },
    { id: 'ars', title: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', on: true },
    { id: 'verge', title: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', on: true },
    { id: 'bbc', title: 'BBC News: World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', on: true },
    { id: 'hn', title: 'Hacker News', url: 'https://hnrss.org/frontpage', on: true },
  ];
  // Ready-made feeds by category, added with one click (Settings → News and Docs → Popular sources).
  // Each is [name, feed address, extra search words]. All were checked to return recent articles in
  // December 2026, except ESPN (it answers automated checks with an empty page). Sites that block
  // automated checks (Reuters, AP, Serious Eats, People…) are left out until they can be confirmed.
  // Where a feed redirects to another host, the final address is used: the browser's permission
  // covers only the host it was granted for.
  const FEED_CATALOG = {
    'World': [
      ['BBC News: World', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'uk international'],
      ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', 'middle east international'],
      ['The Guardian: World', 'https://www.theguardian.com/world/rss', 'uk international'],
      ['NPR: World', 'https://feeds.npr.org/1004/rss.xml', 'international'],
      ['New York Times: World', 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', 'international'],
      ['Washington Post: World', 'https://feeds.washingtonpost.com/rss/world', 'international'],
      ['CBS News: World', 'https://www.cbsnews.com/latest/rss/world', 'international'],
      ['ABC News: International', 'https://abcnews.com/abcnews/internationalheadlines', 'international'],
      ['Deutsche Welle', 'https://rss.dw.com/rdf/rss-en-all', 'germany europe dw'],
      ['France 24', 'https://www.france24.com/en/rss', 'france europe'],
      ['Euronews', 'https://www.euronews.com/rss', 'europe'],
      ['Sky News: World', 'https://feeds.skynews.com/feeds/rss/world.xml', 'uk international'],
      ['The Independent: World', 'https://www.independent.co.uk/news/world/rss', 'uk international'],
      ['UN News', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', 'united nations'],
      ['South China Morning Post', 'https://www.scmp.com/rss/91/feed', 'asia china hong kong'],
      ['The Japan Times', 'https://www.japantimes.co.jp/feed/', 'asia japan'],
      ['CBC News: World', 'https://www.cbc.ca/webfeed/rss/rss-world', 'canada'],
      ['The Economist: International', 'https://www.economist.com/international/rss.xml'],
      ['Foreign Policy', 'https://foreignpolicy.com/feed/'],
      ['Google News: World', `https://news.google.com/rss/headlines/section/topic/WORLD?${GNEWS_LOCALE}`],
    ],
    'US': [
      ['NPR News', 'https://feeds.npr.org/1001/rss.xml', 'public radio'],
      ['New York Times: Home', 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml'],
      ['New York Times: US', 'https://rss.nytimes.com/services/xml/rss/nyt/US.xml'],
      ['Washington Post: National', 'https://feeds.washingtonpost.com/rss/national'],
      ['CBS News', 'https://www.cbsnews.com/latest/rss/main'],
      ['CBS News: US', 'https://www.cbsnews.com/latest/rss/us'],
      ['ABC News', 'https://abcnews.com/abcnews/topstories'],
      ['NBC News', 'https://feeds.nbcnews.com/nbcnews/public/news'],
      ['Fox News: Latest', 'https://moxie.foxnews.com/google-publisher/latest.xml'],
      ['The Guardian: US', 'https://www.theguardian.com/us-news/rss'],
      ['Los Angeles Times', 'https://www.latimes.com/local/rss2.0.xml', 'california'],
      ['The Atlantic', 'https://www.theatlantic.com/feed/all/', 'magazine'],
      ['Vox', 'https://www.vox.com/rss/index.xml', 'explainers'],
      ['Axios', 'https://api.axios.com/feed/'],
      ['ProPublica', 'https://www.propublica.org/feeds/propublica/main', 'investigative'],
      ['The Hill', 'https://thehill.com/feed/'],
      ['Time', 'https://time.com/feed/', 'magazine'],
      ['Newsweek', 'https://www.newsweek.com/rss', 'magazine'],
      ['NPR: National', 'https://feeds.npr.org/1003/rss.xml', 'public radio'],
      ['Google News: US', `https://news.google.com/rss/headlines/section/topic/NATION?${GNEWS_LOCALE}`],
    ],
    'Politics': [
      ['Politico: Politics', 'https://rss.politico.com/politics-news.xml'],
      ['The Hill: Campaign', 'https://thehill.com/homenews/campaign/feed/', 'elections'],
      ['NPR: Politics', 'https://feeds.npr.org/1014/rss.xml'],
      ['New York Times: Politics', 'https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml'],
      ['Washington Post: Politics', 'https://feeds.washingtonpost.com/rss/politics'],
      ['Fox News: Politics', 'https://moxie.foxnews.com/google-publisher/politics.xml'],
      ['CBS News: Politics', 'https://www.cbsnews.com/latest/rss/politics'],
      ['ABC News: Politics', 'https://abcnews.com/abcnews/politicsheadlines'],
      ['The Guardian: US politics', 'https://www.theguardian.com/us-news/us-politics/rss'],
      ['Roll Call', 'https://rollcall.com/feed/', 'congress'],
      ['RealClearPolitics', 'https://www.realclearpolitics.com/index.xml', 'polls'],
      ['National Review', 'https://www.nationalreview.com/feed/', 'conservative'],
      ['The Nation', 'https://www.thenation.com/feed/?post_type=article', 'progressive'],
      ['Reason', 'https://reason.com/feed/', 'libertarian'],
      ['Mother Jones', 'https://www.motherjones.com/feed/', 'progressive'],
      ['The Federalist', 'https://thefederalist.com/feed/', 'conservative'],
      ['Washington Examiner: Politics', 'https://www.washingtonexaminer.com/section/politics/feed/', 'conservative'],
      ['The Bulwark', 'https://www.thebulwark.com/feed'],
      ['Lawfare', 'https://www.lawfaremedia.org/feeds/articles', 'law national security'],
      ['SCOTUSblog', 'https://www.scotusblog.com/feed/', 'supreme court law'],
    ],
    'Business & finance': [
      ['CNBC: Top News', 'https://www.cnbc.com/id/100003114/device/rss/rss.html', 'markets'],
      ['MarketWatch: Top stories', 'https://feeds.content.dowjones.io/public/rss/mw_topstories', 'markets stocks'],
      ['Wall Street Journal: Markets', 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', 'markets stocks'],
      ['Bloomberg: Markets', 'https://www.bloomberg.com/feeds/markets/news.rss', 'markets stocks'],
      ['Financial Times', 'https://www.ft.com/rss/home'],
      ['The Economist: Business', 'https://www.economist.com/business/rss.xml'],
      ['New York Times: Business', 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml'],
      ['NPR: Business', 'https://feeds.npr.org/1006/rss.xml'],
      ['BBC News: Business', 'https://feeds.bbci.co.uk/news/business/rss.xml'],
      ['The Guardian: Business', 'https://www.theguardian.com/business/rss'],
      ['Fortune', 'https://fortune.com/feed/'],
      ['Forbes: Business', 'https://www.forbes.com/business/feed/'],
      ['Business Insider', 'https://feeds.businessinsider.com/custom/all'],
      ['Fast Company', 'https://www.fastcompany.com/latest/rss'],
      ['Entrepreneur', 'https://www.entrepreneur.com/latest.rss', 'small business startups'],
      ['Inc.', 'https://www.inc.com/rss/', 'small business startups'],
      ['Kiplinger', 'https://www.kiplinger.com/feeds/all', 'personal finance'],
      ['NerdWallet', 'https://www.nerdwallet.com/blog/feed/', 'personal finance'],
      ['Seeking Alpha: Market news', 'https://seekingalpha.com/market_currents.xml', 'stocks investing'],
      ['Google News: Business', `https://news.google.com/rss/headlines/section/topic/BUSINESS?${GNEWS_LOCALE}`],
    ],
    'Tech': [
      ['Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index'],
      ['The Verge', 'https://www.theverge.com/rss/index.xml', 'gadgets'],
      ['Wired', 'https://www.wired.com/feed/rss'],
      ['Engadget', 'https://www.engadget.com/rss.xml', 'gadgets'],
      ['TechCrunch', 'https://techcrunch.com/feed/', 'startups'],
      ['MIT Technology Review', 'https://www.technologyreview.com/feed/', 'ai'],
      ['Gizmodo', 'https://gizmodo.com/rss', 'gadgets'],
      ['The Register', 'https://api.theregister.com/api/v1/article?orderBy=published&site_id=2&remapper=rss&content=node', 'it'],
      ['Slashdot', 'https://rss.slashdot.org/Slashdot/slashdotMain'],
      ['Hacker News', 'https://hnrss.org/frontpage', 'programming startups'],
      ['9to5Mac', 'https://9to5mac.com/feed/', 'apple iphone mac'],
      ['9to5Google', 'https://9to5google.com/feed/', 'google android pixel'],
      ['MacRumors', 'https://feeds.macrumors.com/MacRumors-All', 'apple iphone mac'],
      ['Android Authority', 'https://www.androidauthority.com/feed/', 'android phones'],
      ['Tom\'s Hardware', 'https://www.tomshardware.com/feeds/all', 'pc hardware'],
      ['How-To Geek', 'https://www.howtogeek.com/feed/', 'how to'],
      ['CNET', 'https://www.cnet.com/rss/news/', 'gadgets reviews'],
      ['Krebs on Security', 'https://krebsonsecurity.com/feed/', 'security'],
      ['Phoronix', 'https://www.phoronix.com/rss.php', 'linux'],
      ['Google News: Technology', `https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?${GNEWS_LOCALE}`],
    ],
    'Science': [
      ['Nature News', 'https://www.nature.com/nature.rss', 'research'],
      ['ScienceDaily', 'https://www.sciencedaily.com/rss/all.xml', 'research'],
      ['Science (AAAS) News', 'https://www.science.org/rss/news_current.xml', 'research'],
      ['New Scientist', 'https://www.newscientist.com/feed/home/'],
      ['Scientific American', 'https://www.scientificamerican.com/platform/syndication/rss/'],
      ['Smithsonian Magazine', 'https://www.smithsonianmag.com/rss/latest_articles/', 'history'],
      ['NASA', 'https://www.nasa.gov/feed/', 'space'],
      ['Space.com', 'https://www.space.com/feeds/all', 'space astronomy'],
      ['Phys.org', 'https://phys.org/rss-feed/', 'physics'],
      ['Live Science', 'https://www.livescience.com/feeds/all'],
      ['Quanta Magazine', 'https://www.quantamagazine.org/feed/', 'math physics biology'],
      ['NPR: Science', 'https://feeds.npr.org/1007/rss.xml'],
      ['New York Times: Science', 'https://rss.nytimes.com/services/xml/rss/nyt/Science.xml'],
      ['The Guardian: Science', 'https://www.theguardian.com/science/rss'],
      ['BBC News: Science', 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', 'environment'],
      ['Popular Science', 'https://www.popsci.com/feed/'],
      ['Universe Today', 'https://www.universetoday.com/feed/', 'space astronomy'],
      ['Inside Climate News', 'https://insideclimatenews.org/feed/', 'climate environment'],
      ['Grist', 'https://grist.org/feed/', 'climate environment'],
      ['Google News: Science', `https://news.google.com/rss/headlines/section/topic/SCIENCE?${GNEWS_LOCALE}`],
    ],
    'Health': [
      ['NPR: Health', 'https://feeds.npr.org/1128/rss.xml', 'shots'],
      ['New York Times: Health', 'https://rss.nytimes.com/services/xml/rss/nyt/Health.xml', 'well'],
      ['New York Times: Well', 'https://rss.nytimes.com/services/xml/rss/nyt/Well.xml', 'wellness'],
      ['BBC News: Health', 'https://feeds.bbci.co.uk/news/health/rss.xml'],
      ['The Guardian: Health', 'https://www.theguardian.com/society/health/rss'],
      ['Fox News: Health', 'https://moxie.foxnews.com/google-publisher/health.xml'],
      ['CBS News: Health', 'https://www.cbsnews.com/latest/rss/health'],
      ['ABC News: Health', 'https://abcnews.com/abcnews/healthheadlines'],
      ['STAT News', 'https://www.statnews.com/feed/', 'medicine biotech'],
      ['KFF Health News', 'https://kffhealthnews.org/feed/', 'policy insurance'],
      ['MedicalXpress', 'https://medicalxpress.com/rss-feed/', 'medicine research'],
      ['ScienceDaily: Health', 'https://www.sciencedaily.com/rss/health_medicine.xml', 'medicine research'],
      ['Healthline', 'https://www.healthline.com/rss/health-news', 'wellness'],
      ['Psychology Today', 'https://www.psychologytoday.com/us/front/feed', 'mental health'],
      ['Men\'s Health', 'https://www.menshealth.com/rss/all.xml/', 'fitness'],
      ['Women\'s Health', 'https://www.womenshealthmag.com/rss/all.xml/', 'fitness'],
      ['Prevention', 'https://www.prevention.com/rss/all.xml/', 'wellness'],
      ['WHO News', 'https://www.who.int/rss-feeds/news-english.xml', 'world health organization'],
      ['CDC Newsroom', 'https://tools.cdc.gov/api/v2/resources/media/132608.rss', 'public health'],
      ['Google News: Health', `https://news.google.com/rss/headlines/section/topic/HEALTH?${GNEWS_LOCALE}`],
    ],
    'Sports': [
      ['ESPN', 'https://www.espn.com/espn/rss/news'],
      ['CBS Sports', 'https://www.cbssports.com/rss/headlines/'],
      ['Yahoo Sports', 'https://sports.yahoo.com/rss/'],
      ['Fox Sports', 'https://api.foxsports.com/v2/content/optimized-rss?partnerKey=MB0Wehpmuj2lUhuRhQaafhBjAJqaPU244mlTDK1i&size=30'],
      ['The Athletic', 'https://www.nytimes.com/athletic/rss/news/'],
      ['BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml', 'uk soccer football'],
      ['BBC Sport: Football', 'https://feeds.bbci.co.uk/sport/football/rss.xml', 'soccer premier league'],
      ['The Guardian: US sports', 'https://www.theguardian.com/us/sport/rss'],
      ['NBC Sports: ProFootballTalk', 'https://www.nbcsports.com/profootballtalk.rss', 'nfl football'],
      ['SB Nation', 'https://www.sbnation.com/rss/index.xml'],
      ['Sporting News', 'https://www.sportingnews.com/us/rss'],
      ['Defector', 'https://defector.com/feed'],
      ['Front Office Sports', 'https://frontofficesports.com/feed/', 'business of sports'],
      ['Autosport: Formula 1', 'https://www.autosport.com/rss/f1/news/', 'f1 racing motorsport'],
      ['Motorsport.com', 'https://www.motorsport.com/rss/all/news/', 'racing f1 nascar'],
      ['MMA Fighting', 'https://www.mmafighting.com/rss/index.xml', 'ufc mma'],
      ['Golf.com', 'https://golf.com/feed/', 'golf'],
      ['Cyclingnews', 'https://www.cyclingnews.com/feeds.xml', 'cycling bike'],
      ['Runner\'s World', 'https://www.runnersworld.com/rss/all.xml/', 'running'],
      ['Google News: Sports', `https://news.google.com/rss/headlines/section/topic/SPORTS?${GNEWS_LOCALE}`],
    ],
    'Entertainment': [
      ['Variety', 'https://variety.com/feed/', 'movies tv hollywood'],
      ['The Hollywood Reporter', 'https://www.hollywoodreporter.com/feed/', 'movies tv hollywood'],
      ['Deadline', 'https://deadline.com/feed/', 'movies tv hollywood'],
      ['Rolling Stone', 'https://www.rollingstone.com/feed/', 'music'],
      ['Billboard', 'https://www.billboard.com/feed/', 'music charts'],
      ['Pitchfork', 'https://pitchfork.com/feed/feed-news/rss', 'music reviews'],
      ['IndieWire', 'https://www.indiewire.com/feed/', 'movies film'],
      ['/Film', 'https://www.slashfilm.com/feed/', 'movies film'],
      ['Vulture', 'https://www.vulture.com/feeds/flipboard.rss', 'tv movies culture'],
      ['The A.V. Club', 'https://www.avclub.com/rss', 'tv movies'],
      ['E! News', 'https://eol-feeds.eonline.com/rssfeed/us/top_stories', 'celebrity'],
      ['New York Times: Arts', 'https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml', 'culture'],
      ['NPR: Arts & Life', 'https://feeds.npr.org/1008/rss.xml', 'culture books'],
      ['The Guardian: Culture', 'https://www.theguardian.com/uk/culture/rss'],
      ['IGN', 'https://feeds.feedburner.com/ign/all', 'games video games'],
      ['Polygon', 'https://www.polygon.com/rss/index.xml', 'games video games'],
      ['Kotaku', 'https://kotaku.com/rss', 'games video games'],
      ['PC Gamer', 'https://www.pcgamer.com/rss/', 'games video games'],
      ['Book Riot', 'https://bookriot.com/feed/', 'books reading'],
      ['Google News: Entertainment', `https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?${GNEWS_LOCALE}`],
    ],
    'Fashion & beauty': [
      ['Vogue', 'https://www.vogue.com/feed/rss'],
      ['Harper\'s Bazaar', 'https://www.harpersbazaar.com/rss/all.xml/'],
      ['Elle', 'https://www.elle.com/rss/all.xml/'],
      ['GQ', 'https://www.gq.com/feed/rss', 'menswear'],
      ['Esquire', 'https://www.esquire.com/rss/all.xml/', 'menswear'],
      ['Marie Claire', 'https://www.marieclaire.com/feeds/all'],
      ['Glamour', 'https://www.glamour.com/feed/rss', 'beauty'],
      ['Allure', 'https://www.allure.com/feed/rss', 'beauty makeup skincare'],
      ['Cosmopolitan', 'https://www.cosmopolitan.com/rss/all.xml/', 'beauty'],
      ['Who What Wear', 'https://www.whowhatwear.com/rss'],
      ['Refinery29', 'https://www.refinery29.com/rss.xml', 'beauty'],
      ['The Cut', 'https://www.thecut.com/feeds/flipboard.rss'],
      ['Fashionista', 'https://fashionista.com/.rss/full/', 'fashion industry'],
      ['WWD', 'https://wwd.com/feed/', 'fashion industry'],
      ['Business of Fashion', 'https://www.businessoffashion.com/arc/outboundfeeds/rss/', 'fashion industry'],
      ['Hypebeast', 'https://hypebeast.com/feed', 'streetwear sneakers'],
      ['Highsnobiety', 'https://www.highsnobiety.com/feed/', 'streetwear sneakers'],
      ['Permanent Style', 'https://www.permanentstyle.com/feed', 'menswear tailoring'],
      ['The Guardian: Fashion', 'https://www.theguardian.com/fashion/rss'],
      ['New York Times: Style', 'https://rss.nytimes.com/services/xml/rss/nyt/FashionandStyle.xml'],
    ],
    'Home & DIY': [
      ['Family Handyman', 'https://www.familyhandyman.com/feed/', 'home repair diy'],
      ['Bob Vila', 'https://www.bobvila.com/feed', 'home repair diy'],
      ['Popular Mechanics: Home', 'https://www.popularmechanics.com/rss/home.xml/', 'home repair diy'],
      ['Fine Homebuilding', 'https://www.finehomebuilding.com/feed', 'home repair building construction'],
      ['Ask the Builder', 'https://www.askthebuilder.com/feed/', 'home repair building'],
      ['JLC (Journal of Light Construction)', 'https://www.jlconline.com/feed/', 'tools construction'],
      ['Pro Tool Reviews', 'https://www.protoolreviews.com/feed/', 'tools'],
      ['Remove and Replace', 'https://removeandreplace.com/feed/', 'home repair how to'],
      ['Fine Woodworking', 'https://www.finewoodworking.com/feed', 'woodworking'],
      ['Make:', 'https://makezine.com/feed/', 'diy maker projects'],
      ['Apartment Therapy', 'https://www.apartmenttherapy.com/main.rss', 'decorating interior design'],
      ['House Beautiful', 'https://www.housebeautiful.com/rss/all.xml/', 'interior design decorating'],
      ['Architectural Digest', 'https://www.architecturaldigest.com/feed/rss', 'interior design architecture'],
      ['Elle Decor', 'https://www.elledecor.com/rss/all.xml/', 'interior design decorating'],
      ['Hunker', 'https://www.hunker.com/feed', 'home decorating'],
      ['Young House Love', 'https://www.younghouselove.com/feed/', 'diy renovation decorating'],
      ['Remodelista', 'https://www.remodelista.com/feed/', 'renovation remodel'],
      ['Gardenista', 'https://www.gardenista.com/feed/', 'gardening outdoor'],
      ['Gardening Know How', 'https://www.gardeningknowhow.com/feed', 'gardening'],
      ['Mother Earth News', 'https://www.motherearthnews.com/feed/', 'homesteading gardening'],
    ],
    'Food': [
      ['Bon Appétit', 'https://www.bonappetit.com/feed/rss', 'recipes cooking'],
      ['Epicurious', 'https://www.epicurious.com/feed/rss', 'recipes'],
      ['The Kitchn', 'https://www.thekitchn.com/main.rss', 'recipes cooking'],
      ['Smitten Kitchen', 'https://feeds.feedburner.com/smittenkitchen', 'recipes baking'],
      ['Budget Bytes', 'https://www.budgetbytes.com/feed/', 'recipes cheap'],
      ['Minimalist Baker', 'https://minimalistbaker.com/feed/', 'recipes vegan'],
      ['Love and Lemons', 'https://www.loveandlemons.com/feed/', 'recipes vegetarian'],
      ['Cookie and Kate', 'https://cookieandkate.com/feed/', 'recipes vegetarian'],
      ['Eater', 'https://www.eater.com/rss/index.xml', 'restaurants'],
      ['New York Times: Food', 'https://rss.nytimes.com/services/xml/rss/nyt/DiningandWine.xml', 'recipes restaurants'],
      ['The Guardian: Food', 'https://www.theguardian.com/food/rss', 'recipes'],
      ['King Arthur Baking', 'https://www.kingarthurbaking.com/blog/feed', 'baking bread'],
      ['Sally\'s Baking Addiction', 'https://sallysbakingaddiction.com/feed/', 'baking desserts'],
      ['David Lebovitz', 'https://www.davidlebovitz.com/feed/', 'baking paris'],
      ['Pinch of Yum', 'https://pinchofyum.com/feed', 'recipes'],
      ['Recipe Tin Eats', 'https://www.recipetineats.com/feed/', 'recipes'],
      ['Just One Cookbook', 'https://www.justonecookbook.com/feed/', 'japanese recipes'],
      ['Woks of Life', 'https://thewoksoflife.com/feed/', 'chinese recipes'],
      ['Wine Enthusiast', 'https://www.wineenthusiast.com/feed/', 'wine'],
      ['Punch', 'https://punchdrink.com/feed/', 'cocktails drinks'],
    ],
    'Travel': [
      ['Condé Nast Traveler', 'https://www.cntraveler.com/feed/rss'],
      ['New York Times: Travel', 'https://rss.nytimes.com/services/xml/rss/nyt/Travel.xml'],
      ['The Guardian: Travel', 'https://www.theguardian.com/uk/travel/rss'],
      ['BBC Travel', 'https://www.bbc.com/travel/feed.rss'],
      ['Afar', 'https://www.afar.com/rss'],
      ['Atlas Obscura', 'https://www.atlasobscura.com/feeds/latest', 'unusual places'],
      ['Matador Network', 'https://matadornetwork.com/feed/'],
      ['Outside', 'https://www.outsideonline.com/feed/', 'outdoors hiking adventure'],
      ['Nomadic Matt', 'https://www.nomadicmatt.com/feed/', 'budget backpacking'],
      ['Roads & Kingdoms', 'https://roadsandkingdoms.com/feed/', 'food culture'],
      ['TheTravel', 'https://www.thetravel.com/feed/'],
      ['Travel Off Path', 'https://www.traveloffpath.com/feed/', 'tips'],
      ['The Points Guy', 'https://thepointsguy.com/feed/', 'points miles credit cards'],
      ['One Mile at a Time', 'https://onemileatatime.com/feed/', 'airlines points miles'],
      ['View from the Wing', 'https://viewfromthewing.com/feed/', 'airlines points miles'],
      ['Frequent Miler', 'https://frequentmiler.com/feed/', 'points miles credit cards'],
      ['Doctor of Credit', 'https://www.doctorofcredit.com/feed/', 'credit cards deals'],
      ['Thrifty Traveler', 'https://thriftytraveler.com/feed/', 'cheap flights deals'],
      ['Simple Flying', 'https://simpleflying.com/feed/', 'airlines aviation'],
      ['Skift', 'https://skift.com/feed/', 'travel industry'],
    ],
    'Blogs': [
      ['Daring Fireball', 'https://daringfireball.net/feeds/main', 'apple'],
      ['Simon Willison', 'https://simonwillison.net/atom/everything/', 'ai programming'],
      ['Boing Boing', 'https://boingboing.net/feed'],
      ['xkcd', 'https://xkcd.com/rss.xml', 'comics'],
      ['Kottke', 'https://feeds.kottke.org/main'],
      ['Marginal Revolution', 'https://marginalrevolution.com/feed', 'economics'],
      ['Seth Godin', 'https://seths.blog/feed/', 'marketing'],
      ['Schneier on Security', 'https://www.schneier.com/feed/atom/', 'security'],
      ['Astral Codex Ten', 'https://www.astralcodexten.com/feed'],
      ['Stratechery', 'https://stratechery.com/feed/', 'tech business'],
      ['Pluralistic (Cory Doctorow)', 'https://pluralistic.net/feed/'],
      ['Six Colors', 'https://sixcolors.com/feed/', 'apple'],
      ['Austin Kleon', 'https://austinkleon.com/feed/', 'creativity'],
      ['Open Culture', 'https://www.openculture.com/feed', 'culture education'],
      ['Mental Floss', 'https://www.mentalfloss.com/rss.xml', 'trivia'],
      ['Colossal', 'https://www.thisiscolossal.com/feed/', 'art design'],
      ['Mr. Money Mustache', 'https://www.mrmoneymustache.com/feed/', 'personal finance frugal'],
      ['Saturday Morning Breakfast Cereal', 'https://www.smbc-comics.com/comic/rss', 'comics'],
      ['Cool Tools', 'https://kk.org/cooltools/feed', 'tools gadgets'],
      ['Lifehacker', 'https://lifehacker.com/feed/rss', 'tips how to'],
    ],
  };
  const POPULAR_FEEDS = Object.entries(FEED_CATALOG).flatMap(([group, list]) =>
    list.map(([title, url, kw = '']) => ({ group, title, url, kw })));
  const SEED = [
    ['Gmail', 'https://mail.google.com/'], ['Calendar', 'https://calendar.google.com/'],
    ['Drive', 'https://drive.google.com/'], ['News', 'https://news.google.com/'],
    ['Wikipedia', 'https://en.wikipedia.org/'],
  ];
  const TILE_SIZES = { small: [56, 32], medium: [72, 42], large: [92, 56] };
  const LETTER_COLORS = ['#7542e5', '#c84d8b', '#c99700', '#b33a3a', '#0d9488', '#1d4ed8', '#c2410c', '#4d7c0f', '#6d28d9', '#0369a1'];

  const uid = () => Math.random().toString(36).slice(2, 10);

  // What fills the gaps in saved data (normalize). A new install starts from newInstall() instead, so
  // changing how new installs look never changes a page that's already set up.
  function defaults() {
    return {
      version: 1,
      shortcuts: SEED.map(([title, url, src]) => ({ id: uid(), title, url, icon: src ? { type: 'image', src } : { type: 'auto' } })),
      engines: DEFAULT_ENGINES.map((e) => ({ ...builtinEngine(e.id) })),
      categories: [], // [{ id, name }]; a shortcut's `cat` is one of these ids (none = "Other")
      customEngines: [], // engines you created by hand; they stay in the Add menu
      defaultEngine: 'google',
      settings: { weatherOn: true, weatherPlace: null, weatherUnits: /-US$/i.test(navigator.language) ? 'f' : 'c', searchStyle: 'tabs', tabsCorners: 'bottom', tabClick: 'open', hoverSelect: true, hoverDelay: 400, searchTiles: 'slide', suggestions: true, enterOpensSite: true, columns: 10, tileSize: 'medium', theme: 'auto', newTab: false, showClock: true, clock24: false, sync: true, bgKind: 'images', dockTop: false, bgMode: 'random', background: null, groupTiles: false, groupMode: 'open', catOpen: [], accent: null, pageColor: null, newsOn: false, newsNewTab: false, newsImages: true, newsDim: true, newsSort: 'newest', newsCols: 'auto', newsPerFeed: 20, newsFillRows: true, newsRefresh: 30, newsFeeds: DEFAULT_FEEDS.map((f) => ({ ...f })), docsOn: true, docsPinned: [], iconStyle: 'd1', newsBlur: true, newsReplaceRead: true, timerSound: true, timerTone: 'chime', timerRing: 30, timerVolume: 80 },
    };
  }

  // The engines a new install starts with, in order; the rest are under "Add a search engine".
  const START_ENGINE_IDS = ['brave', 'google', 'youtube', 'ddg', 'amazon', 'gmaps'];
  function newInstall() {
    const d = defaults();
    d.engines = START_ENGINE_IDS.map((id) => ({ ...builtinEngine(id) }));
    d.defaultEngine = 'brave';
    d.builtinSeen = DEFAULT_ENGINES.map((e) => e.id); // so the ones left out aren't added back as new
    Object.assign(d.settings, {
      searchStyle: 'pill', tabsCorners: 'even', tabClick: 'twice', searchTiles: 'hide',
      columns: 8, tileSize: 'large', theme: 'dark', pageColor: '#6161ff', iconStyle: 'd4', clock24: true,
      newsOn: true, newsSort: 'source', newsCols: '3', docsOn: false,
    });
    return d;
  }

  // One-time icon updates for shortcuts saved before a built-in icon existed. Each runs once (recorded in
  // `iconMigrations`) and only replaces an icon that is still the automatic website icon.
  const ICON_MIGRATIONS = [];
  function applyIconMigrations(list, done) {
    const todo = ICON_MIGRATIONS.filter((m) => !done.includes(m.id));
    if (!todo.length) return list;
    return list.map((s) => {
      const m = todo.find((x) => x.match(s) && (!s.icon || s.icon.type === 'auto'));
      return m ? { ...s, icon: { ...m.icon } } : s;
    });
  }

  // A shortcut is { id, title, url, icon, ... }. A group is { id, title, folder: true, items: [shortcuts] }:
  // it sits in the list like a shortcut (with its own place and category) and holds its tiles in order.
  function normalizeShortcut(s, iconsDone) {
    return applyIconMigrations([{ id: s.id || uid(), icon: { type: 'auto' }, ...s }], iconsDone)[0];
  }
  function normalizeShortcuts(list, iconsDone = []) {
    return list.map((s) => {
      if (s && s.folder) {
        const items = (Array.isArray(s.items) ? s.items : []).filter((x) => x && x.url && !x.folder)
          .map(({ cat, ...x }) => normalizeShortcut(x, iconsDone));
        return items.length ? { ...s, id: s.id || uid(), title: s.title || 'Folder', items } : null;
      }
      return s && s.url ? normalizeShortcut(s, iconsDone) : null;
    }).filter(Boolean);
  }

  function normalize(d) {
    const base = defaults();
    if (!d || typeof d !== 'object') return base;
    const iconsDone = Array.isArray(d.iconMigrations) ? d.iconMigrations : [];
    const out = {
      ...base,
      ...d,
      settings: { ...base.settings, ...(d.settings || {}) },
      categories: Array.isArray(d.categories) ? d.categories.filter((c) => c && c.id && c.name) : [],
      shortcuts: Array.isArray(d.shortcuts) ? normalizeShortcuts(d.shortcuts, iconsDone) : base.shortcuts,
      iconMigrations: ICON_MIGRATIONS.map((m) => m.id),
      // Older saves lack newer engine fields (tab, suggest); fill them from the built-in defaults.
      engines: Array.isArray(d.engines) && d.engines.length
        ? addNewBuiltinEngines(d.engines.map((e) => {
          const def = builtinEngine(e.id);
          return updateSavedEngine({ tab: true, suggest: '', ...(def ? { tab: def.tab, suggest: def.suggest } : {}), ...e });
        }), Array.isArray(d.builtinSeen) ? d.builtinSeen : LEGACY_ENGINE_IDS)
        : base.engines,
      customEngines: Array.isArray(d.customEngines) ? d.customEngines.map((e) => ({ ...e, name: engineName(e.name) })) : [],
      builtinSeen: DEFAULT_ENGINES.map((e) => e.id),
    };
    // Which image the last tab showed now has its own key (BG_LAST_KEY), so picking one doesn't rewrite all this.
    delete out.settings.bgLast;
    return out;
  }

  // ---------- storage ----------
  let state = defaults();
  let lastSaved = '';
  let saveTimer = null;

  // `data` is the saved page as read by init (undefined on first run).
  function load(data) {
    if (data && data.settings && data.settings.bgLast) legacyBgLast = data.settings.bgLast;
    state = data ? normalize(data) : newInstall();
    // First run: leave lastSaved empty so the defaults get written once.
    lastSaved = data ? JSON.stringify(state) : '';
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const json = JSON.stringify(state);
    if (json === lastSaved) return;
    lastSaved = json;
    try {
      if (ext) ext.storage.local.set({ [KEY]: state });
      else localStorage.setItem(KEY, json);
    } catch (e) {
      alert('Could not save your new tab page: ' + e.message + '\nTry a smaller background image, or export a backup.');
    }
    pushSyncSoon();
  }

  // ---------- browser sync ----------
  // chrome.storage.sync follows your browser account (about 100 KB, 8 KB per key), so it carries
  // shortcuts, engines and settings but not images. Each shortcut gets its own key, so edits made
  // on two computers to different shortcuts merge instead of overwriting each other.
  const SP = 'sp_';
  const syncApi = ext && ext.storage && ext.storage.sync ? ext.storage.sync : null;
  const LOCAL_ONLY_SETTINGS = ['sync', 'bgLast', 'background', 'catOpen'];
  let lastSyncView = null; // key -> JSON, as last read from / written to sync
  let syncTimer = null;
  let syncStatus = '';

  const syncOn = () => !!syncApi && state.settings.sync !== false;

  function buildSyncView() {
    const v = {};
    const settings = { ...state.settings };
    LOCAL_ONLY_SETTINGS.forEach((k) => delete settings[k]);
    // News sources get their own key, since sync limits each key to 8 KB.
    v[SP + 'feeds'] = settings.newsFeeds || [];
    delete settings.newsFeeds;
    v[SP + 'settings'] = settings;
    v[SP + 'engines'] = state.engines.map(({ iconCache, ...e }) => e);
    v[SP + 'default'] = state.defaultEngine;
    v[SP + 'cats'] = state.categories;
    v[SP + 'order'] = state.shortcuts.map((x) => x.id);
    // Uploaded images stay on this computer; other computers show the site icon (or `remote`).
    const forSync = (sc) => {
      const { iconCache, ...rest } = sc;
      const icon = { ...(rest.icon || { type: 'auto' }) };
      if (icon.src && icon.src.startsWith('data:')) { delete icon.src; icon.localOnly = true; }
      rest.icon = icon;
      return rest;
    };
    for (const sc of state.shortcuts) {
      v[SP + 's_' + sc.id] = sc.folder ? { ...sc, items: sc.items.map(forSync) } : forSync(sc);
    }
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = JSON.stringify(val);
    return out;
  }

  // Changes reach sync 1.5 s after the last edit. If the page closes or reloads before that, a
  // "not sent yet" flag in local storage makes the next page load send them, instead of pulling
  // the older synced copy over them.
  const DIRTY_KEY = 'squareone_sync_pending';
  let dirtyMarked = false;
  function markDirty(on) {
    if (!ext || on === dirtyMarked) return;
    dirtyMarked = on;
    try { if (on) ext.storage.local.set({ [DIRTY_KEY]: true }); else ext.storage.local.remove(DIRTY_KEY); } catch (e) { /* best effort */ }
  }

  function pushSyncSoon() {
    if (!syncOn() || lastSyncView === null) return; // not until the first pull has finished
    markDirty(true);
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushSync, 1500);
  }

  async function pushSync() {
    clearTimeout(syncTimer);
    syncTimer = null;
    if (!syncOn() || lastSyncView === null) return;
    const view = buildSyncView();
    const set = {};
    for (const [k, json] of Object.entries(view)) if (lastSyncView[k] !== json) set[k] = JSON.parse(json);
    const remove = Object.keys(lastSyncView).filter((k) => !(k in view));
    if (!Object.keys(set).length && !remove.length) { markDirty(false); return; }
    const prev = lastSyncView;
    lastSyncView = view;
    try {
      // Write new keys before removing old ones, so a half-finished update is never inconsistent.
      if (Object.keys(set).length) await syncApi.set(set);
      if (remove.length) await syncApi.remove(remove);
      if (!syncTimer) markDirty(false);
      setSyncStatus('Synced.');
    } catch (e) {
      lastSyncView = prev; // retry with the next change
      setSyncStatus("Couldn't sync: " + e.message);
    }
  }

  // Applies what's in sync storage to this page, keeping this computer's images.
  function applySyncData(all) {
    const get = (k) => all[SP + k];
    if (!Array.isArray(get('order'))) return false;
    const st = state;
    if (get('settings')) {
      const keep = {};
      LOCAL_ONLY_SETTINGS.forEach((k) => { keep[k] = st.settings[k]; });
      st.settings = { ...st.settings, ...get('settings'), ...keep };
    }
    if (Array.isArray(get('feeds'))) st.settings.newsFeeds = get('feeds');
    if (Array.isArray(get('engines')) && get('engines').length) {
      st.engines = get('engines').map((e) => {
        const old = st.engines.find((x) => x.id === e.id);
        return updateSavedEngine(old && old.url === e.url && old.iconCache ? { ...e, iconCache: old.iconCache } : e);
      });
    }
    if (get('default')) st.defaultEngine = get('default');
    if (Array.isArray(get('cats'))) st.categories = get('cats');
    // This computer's shortcuts by id, including the ones inside groups (a tile may have moved in or out).
    const local = new Map(st.shortcuts.flatMap((x) => (x.folder ? x.items : [x])).map((x) => [x.id, x]));
    const fromSync = (remote) => {
      const mine = local.get(remote.id);
      const icon = { ...(remote.icon || { type: 'auto' }) };
      if (icon.localOnly && mine && mine.icon && mine.icon.src && mine.icon.src.startsWith('data:')) {
        icon.src = mine.icon.src;
        delete icon.localOnly;
      }
      const merged = { ...remote, icon };
      if (mine && mine.url === remote.url && mine.iconCache) merged.iconCache = mine.iconCache;
      return merged;
    };
    st.shortcuts = normalizeShortcuts(get('order').map((id) => get('s_' + id)).filter(Boolean))
      .map((x) => (x.folder ? { ...x, items: x.items.map(fromSync) } : fromSync(x)));
    return true;
  }

  // JSON with object keys sorted, so data read back from storage compares equal to what we wrote.
  function stableStringify(v) {
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort()
        .map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
    }
    return JSON.stringify(v === undefined ? null : v);
  }

  // Compares two sync views (key -> JSON) regardless of key order at any level.
  function sameView(a, b) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length
      && ka.every((k) => k in b && stableStringify(JSON.parse(a[k])) === stableStringify(JSON.parse(b[k])));
  }

  async function pullSync() {
    if (!syncOn()) return;
    let all;
    try { all = await syncApi.get(null); } catch (e) { setSyncStatus("Couldn't read sync: " + e.message); return; }
    const view = {};
    for (const [k, val] of Object.entries(all)) if (k.startsWith(SP)) view[k] = JSON.stringify(val);
    if (lastSyncView && sameView(view, lastSyncView)) return; // just our own write coming back
    if (lastSyncView === null) {
      // First pull of this page: if the last page closed before sending its changes, send them now.
      let pending = false;
      try { pending = !!(await ext.storage.local.get(DIRTY_KEY))[DIRTY_KEY]; } catch (e) { /* assume not */ }
      if (pending && Object.keys(view).some((k) => k === SP + 'order')) {
        dirtyMarked = true;
        lastSyncView = view;
        pushSync();
        return;
      }
    }
    const before = stableStringify(state);
    if (applySyncData(all)) {
      // Treat what we now show as already synced, so receiving changes never writes back.
      // (Sync can deliver another computer's keys in pieces; echoing a partial copy would undo them.)
      lastSyncView = buildSyncView();
      if (stableStringify(state) !== before) { // only redraw (and reload icons) for real changes
        saveNow();
        renderAll();
      }
      setSyncStatus('Synced.');
    } else {
      lastSyncView = view;
      pushSync(); // first computer to sync: upload what's here
    }
  }

  function setupSync() {
    if (!syncApi) return;
    ext.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync' || !Object.keys(changes).some((k) => k.startsWith(SP))) return;
      clearTimeout(setupSync.t);
      setupSync.t = setTimeout(pullSync, 300); // batch the several keys of one change
    });
  }

  function setSyncStatus(msg) {
    syncStatus = msg;
    const n = document.getElementById('syncStatus');
    if (n) n.textContent = msg;
  }
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); };

  // ---------- background images ----------
  // Each image (a large JPEG data URL) has its own storage key, with a small list of ids beside them, so a
  // new tab reads only the image it shows and adding or removing one never rewrites the others.
  const BG_LIST_KEY = 'squareone_bg_list'; // [{ id, from?, link? }]: no images
  const BG_IMG = 'squareone_bg_'; // + id: that image's src
  const BG_THUMB = 'squareone_bgt_'; // + id: a 96px preview, shown while the full image decodes (listed as t: 1)
  const BG_LAST_KEY = 'squareone_bg_last'; // the image the last new tab showed
  const BG_KEY = 'squareone_backgrounds'; // before: every image in one list; moved once by loadBgs
  let bgs = []; // [{ id, src?, thumb?, t?, from?, link? }]: src and thumb are filled in when first needed
  let storedBgIds = new Set(); // images that already have their own key
  let lastBgSaved = ''; // the id list as last saved or read
  const ownBgWrites = []; // lists this tab saved, so their echo from storage is ignored
  let bgLast = null;
  let legacyBgLast = null; // from settings.bgLast in pages saved before BG_LAST_KEY
  let pageBg = null; // the image this tab is showing

  const bgMeta = () => bgs.map(({ src, thumb, ...m }) => m);

  // `all` is what init read from storage; only the id list is in it.
  async function loadBgs(all) {
    bgLast = all[BG_LAST_KEY] || legacyBgLast;
    if (!all[BG_LAST_KEY] && legacyBgLast) stSet({ [BG_LAST_KEY]: legacyBgLast }).catch(() => {});
    const list = all[BG_LIST_KEY];
    if (Array.isArray(list)) {
      bgs = list.filter((b) => b && b.id).map((b) => ({ ...b }));
      storedBgIds = new Set(bgs.map((b) => b.id));
      lastBgSaved = JSON.stringify(bgMeta());
    } else {
      // First run of this version: move the old all-in-one list to one key per image, then drop it.
      let old = null;
      try { old = (await stGet([BG_KEY]))[BG_KEY]; } catch (e) { /* none */ }
      bgs = Array.isArray(old) ? old.filter((b) => b && b.src).map((b) => ({ ...b, id: b.id || uid() })) : [];
      storedBgIds = new Set();
      lastBgSaved = null; // forces the list to be written, even when it's empty
      if (await saveBgs() && old) stRemove([BG_KEY]).catch(() => {});
    }
    migrateSingleBg();
  }

  // Earlier versions stored one image in settings.background.
  function migrateSingleBg() {
    if (!state.settings.background) return;
    if (!bgs.some((b) => b.src === state.settings.background)) bgs.unshift({ id: uid(), src: state.settings.background });
    state.settings.background = null;
    saveBgs();
    saveNow();
  }

  // Saves new images and the id list in one write, then removes the keys of images no longer listed.
  // Resolves to whether it worked.
  function saveBgs() {
    const meta = bgMeta();
    const json = JSON.stringify(meta);
    const put = {};
    for (const b of bgs) if (b.src && !storedBgIds.has(b.id)) put[BG_IMG + b.id] = b.src;
    const gone = [...storedBgIds].filter((id) => !bgs.some((b) => b.id === id));
    if (json === lastBgSaved && !Object.keys(put).length && !gone.length) return Promise.resolve(true);
    lastBgSaved = json;
    ownBgWrites.push(stableStringify(meta));
    if (ownBgWrites.length > 20) ownBgWrites.shift();
    Object.keys(put).forEach((k) => storedBgIds.add(k.slice(BG_IMG.length)));
    gone.forEach((id) => storedBgIds.delete(id));
    put[BG_LIST_KEY] = meta;
    return stSet(put)
      .then(() => (gone.length ? stRemove(gone.flatMap((id) => [BG_IMG + id, BG_THUMB + id])) : null))
      .then(() => true)
      .catch((e) => {
        alert('Could not save the background images: ' + e.message
          + (ext ? '' : '\nOpened as a plain file, the browser allows only about 5 MB. Install it as an extension for more room.'));
        return false;
      });
  }

  // Reads an image from storage the first time it's needed. Resolves to its src (null if it's missing).
  const bgLoads = new Map();
  function withBgSrc(b) {
    if (!b) return Promise.resolve(null);
    if (b.src) return Promise.resolve(b.src);
    if (!bgLoads.has(b.id)) {
      bgLoads.set(b.id, stGet([BG_IMG + b.id]).then((o) => o[BG_IMG + b.id] || null).catch(() => null));
    }
    return bgLoads.get(b.id).then((src) => {
      if (src) b.src = src;
      return src;
    });
  }

  function setBgLast(id) {
    if (bgLast === id) return;
    bgLast = id;
    stSet({ [BG_LAST_KEY]: id }).catch(() => { /* only affects the next tab's pick */ });
  }

  // Chooses this tab's image, based on the "On each new tab" setting.
  function pickBackground() {
    const st = state.settings;
    const n = bgs.length;
    if (!n) { pageBg = null; return; }
    const last = bgs.findIndex((b) => b.id === bgLast);
    let idx;
    if (st.bgMode === 'order') idx = (last + 1) % n;
    else if (st.bgMode === 'off') idx = last >= 0 ? last : 0;
    else idx = n > 1 && last >= 0 ? (last + 1 + Math.floor(Math.random() * (n - 1))) % n : Math.floor(Math.random() * n);
    pageBg = bgs[idx].id;
    setBgLast(pageBg);
  }

  function showBg(id) {
    pageBg = id;
    setBgLast(id);
    state.settings.bgKind = 'images'; // picking an image means you want images back
    saveNow();
    applySettings();
    renderBgGallery();
  }

  function renderBgGallery() {
    $('#bgGallery').replaceChildren(...bgs.map((b, i) => {
      const item = el('div', 'bg-thumb' + (b.id === pageBg ? ' current' : ''));
      const show = el('button', 'bg-show');
      show.type = 'button';
      show.title = 'Show this image now';
      const img = el('img');
      if (b.src) img.src = b.src;
      else withBgSrc(b).then((src) => { if (src) img.src = src; });
      img.alt = `Background ${i + 1}`;
      img.decoding = 'async';
      show.append(img);
      show.addEventListener('click', () => showBg(b.id));
      const del = el('button', 'bg-del', '×');
      del.type = 'button';
      del.title = 'Remove this image';
      del.addEventListener('click', () => {
        bgs.splice(i, 1);
        saveBgs();
        applySettings();
        renderBgGallery();
      });
      item.append(show, del);
      return item;
    }));
    $('#bgRemove').disabled = !bgs.length;
    $('#bgCount').textContent = bgs.length
      ? `${bgs.length} image${bgs.length > 1 ? 's' : ''}. Click one to show it now.`
      : 'No images yet. You can add several at once.';
    markFound(); // removing one here un-ticks it in the online results
  }

  // Keep other open new-tab pages in sync.
  function watchExternalChanges() {
    const apply = (json) => {
      if (!json || json === lastSaved) return;
      const incoming = JSON.parse(json);
      // chrome.storage returns objects with sorted keys, so compare order-independently.
      if (stableStringify(incoming) === stableStringify(state)) { lastSaved = JSON.stringify(state); return; }
      state = normalize(incoming);
      lastSaved = JSON.stringify(state);
      renderAll();
    };
    // Another tab changed the image list. Images this tab already read stay in memory.
    const applyBgs = (list) => {
      list = Array.isArray(list) ? list.filter((b) => b && b.id) : [];
      const stable = stableStringify(list);
      if (ownBgWrites.includes(stable) || stable === stableStringify(bgMeta())) return;
      const had = new Map(bgs.map((b) => [b.id, b]));
      bgs = list.map((m) => {
        const old = had.get(m.id);
        return { ...m, ...(old && old.src ? { src: old.src } : {}), ...(old && old.thumb ? { thumb: old.thumb } : {}) };
      });
      storedBgIds = new Set(bgs.map((b) => b.id));
      lastBgSaved = JSON.stringify(bgMeta());
      applySettings();
      if ($('#settings').open) renderBgGallery();
    };
    if (ext) {
      ext.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes[KEY]) apply(JSON.stringify(changes[KEY].newValue));
        if (changes[BG_LIST_KEY]) applyBgs(changes[BG_LIST_KEY].newValue);
      });
    } else {
      window.addEventListener('storage', (e) => {
        if (e.key === KEY) apply(e.newValue);
        if (e.key === BG_LIST_KEY) { try { applyBgs(JSON.parse(e.newValue)); } catch (err) { /* ignore */ } }
      });
    }
  }

  // ---------- helpers ----------
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }
  function originOf(u) { try { const o = new URL(u).origin; return /^https?:/.test(o) ? o : null; } catch { return null; } }
  function colorFor(str) {
    let h = 0;
    for (const ch of String(str)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return LETTER_COLORS[h % LETTER_COLORS.length];
  }
  const LOCAL_HOST = /^(localhost|\d{1,3}(\.\d{1,3}){3}|[\w-]+\.(lan|local|home|internal|arpa))(:\d+)?([/?#]|$)/i;
  function normalizeUrl(raw) {
    const u = raw.trim();
    if (!u) return '';
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(u) || /^(mailto|about|data):/i.test(u)) return u;
    return (LOCAL_HOST.test(u) ? 'http://' : 'https://') + u;
  }
  function looksLikeUrl(q) {
    if (/\s/.test(q)) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(q)) return true;
    return LOCAL_HOST.test(q) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(q);
  }
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // ---------- icons ----------
  function letterEl(s) {
    const n = el('span', 'letter', (s.title || hostOf(s.url) || '?').trim().charAt(0).toUpperCase());
    n.style.background = (s.icon && s.icon.color) || colorFor(s.title || s.url);
    return n;
  }

  function iconCandidates(s, parentDomain) {
    const c = [];
    const o = originOf(s.url);
    if (o) {
      c.push(o + '/apple-touch-icon.png', o + '/favicon.ico');
      // Search subdomains like search.brave.com often have no icon of their own; try brave.com.
      // (Only for engines: for shortcuts it would turn news.google.com into plain Google.)
      const u = new URL(o);
      const parts = u.hostname.split('.');
      if (parentDomain && parts.length > 2 && !/^\d+$/.test(parts[parts.length - 1])) {
        c.push(`${u.protocol}//${parts.slice(1).join('.')}/favicon.ico`);
      }
    }
    // The browser's own favicon cache (extension mode only): covers sites you've visited,
    // including LAN devices with self-signed certificates.
    if (ext && ext.runtime && ext.runtime.getURL) {
      c.push(ext.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(s.url) + '&size=64');
    }
    return c;
  }

  // Tries each candidate image in turn, remembering the one that worked.
  function chainImg(s, cands, persist) {
    const wrap = el('span', 'icon-wrap');
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    let i = 0;
    const next = () => {
      if (i >= cands.length) {
        wrap.replaceChildren(letterEl(s));
        if (persist && s.iconCache) { delete s.iconCache; saveSoon(); }
        return;
      }
      img.src = cands[i++];
    };
    img.onload = () => {
      if (img.naturalWidth < 8) return next();
      const won = cands[i - 1];
      if (persist && s.iconCache !== won) { s.iconCache = won; saveSoon(); }
    };
    img.onerror = next;
    wrap.append(img);
    next();
    return wrap;
  }

  function iconEl(s, persist = true, parentDomain = false) {
    const ic = s.icon || { type: 'auto' };
    if (ic.type === 'letter') return letterEl(s);
    if (ic.type === 'image' && (ic.src || ic.remote)) {
      // Fall back to the site's own icon if the custom image can't be loaded.
      return chainImg(s, [ic.src || ic.remote, ...iconCandidates(s, parentDomain)], false);
    }
    let cands = iconCandidates(s, parentDomain);
    if (s.iconCache) cands = [s.iconCache, ...cands.filter((c) => c !== s.iconCache)];
    return cands.length ? chainImg(s, cands, persist) : letterEl(s);
  }

  // ---------- app icon ----------
  // Color versions of the Square One icon (nested squares). The chosen one is the browser tab's icon;
  // the extension's own icon files (icons/*.png) are the Original.
  const ICON_STYLES = [
    { id: 'd1', name: 'Original', bg: '#f2c46d', ring: '#2b1d12', core: '#c2410c' },
    { id: 'd2', name: 'Grape', bg: '#7542e5', ring: '#ffffff', core: '#f2c46d' },
    { id: 'd3', name: 'Midnight', bg: '#1d1b22', ring: '#b6b4c0', core: '#7542e5' },
    { id: 'd4', name: 'Mint', bg: '#0d9488', ring: '#ffffff', core: '#f97362' },
    { id: 'd5', name: 'Ocean', bg: '#0c2d57', ring: '#7cc4f5', core: '#facc15' },
    { id: 'd6', name: 'Paper', bg: '#f4f1ea', ring: '#1d1b22', core: '#d6342c' },
  ];
  function iconSvg(style, ringWidth = 10) {
    const c = ICON_STYLES.find((x) => x.id === style) || ICON_STYLES[0];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="${c.bg}"/>`
      + `<rect x="22" y="22" width="84" height="84" rx="14" fill="none" stroke="${c.ring}" stroke-width="${ringWidth}"/>`
      + `<rect x="46" y="46" width="36" height="36" rx="8" fill="${c.core}"/></svg>`;
  }
  function applyFavicon(style) {
    let link = document.querySelector('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    link.type = 'image/svg+xml';
    link.href = 'data:image/svg+xml,' + encodeURIComponent(iconSvg(style));
  }
  function renderIconChoices() {
    const box = $('#setIcon');
    const cur = state.settings.iconStyle || 'd1';
    box.replaceChildren(...ICON_STYLES.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'app-icon';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(c.id === cur));
      b.title = c.name;
      b.dataset.style = c.id;
      b.innerHTML = iconSvg(c.id, 8) + `<span>${c.name}</span>`;
      return b;
    }));
  }

  // ---------- settings / theme ----------
  // Dark or light text for a colored background, picked by its brightness.
  function readableOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.6 ? '#1c1b22' : '#ffffff';
  }
  function loadColorInputs() {
    const s = state.settings;
    $('#setAccent').value = s.accent || '#7542e5';
    renderAccentSwatches();
    $('#setPageColor').value = s.pageColor || '#f4f4f6';
    $('#setSolidColor').value = s.pageColor || '#f4f4f6';
    $('#setBgText').value = s.bgText || 'light';
    $('#setBgTextColor').value = s.bgTextColor || '#ffffff';
    $('#setBgShade').value = s.bgShade || 'soft';
    $('#setBgDarken').value = s.bgDarken || 0;
    $('#setBgBlur').value = s.bgBlurPx || 0;
    showBgAmounts();
  }
  // Accent color: ready-made colors as circles (the first is the standard one), and the last circle
  // opens the color picker for any other color.
  const ACCENTS = [
    { name: 'Purple (standard)', hex: null }, { name: 'Orange', hex: '#e8590c' }, { name: 'Red', hex: '#e03131' },
    { name: 'Pink', hex: '#d6336c' }, { name: 'Blue', hex: '#1c7ed6' }, { name: 'Teal', hex: '#0c8599' },
    { name: 'Green', hex: '#2f9e44' }, { name: 'Yellow', hex: '#f59f00' }, { name: 'Gray', hex: '#5c636a' },
  ];
  function renderAccentSwatches() {
    const box = $('#accentSwatches');
    const custom = box.querySelector('.swatch.custom');
    const cur = (state.settings.accent || '').toLowerCase();
    box.querySelectorAll('button.swatch').forEach((b) => b.remove());
    let matched = false;
    for (const a of ACCENTS) {
      const b = el('button', 'swatch');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.title = a.name;
      b.setAttribute('aria-label', a.name);
      if (a.hex) b.style.setProperty('--sw', a.hex);
      else b.classList.add('standard'); // its color follows the light or dark theme (style.css)
      const on = a.hex ? a.hex === cur : !cur;
      if (on) matched = true;
      b.setAttribute('aria-checked', String(on));
      b.addEventListener('click', () => {
        state.settings.accent = a.hex; saveNow(); applySettings(); loadColorInputs();
      });
      box.insertBefore(b, custom);
    }
    custom.setAttribute('aria-checked', String(!matched));
    custom.style.setProperty('--sw', matched ? 'transparent' : cur);
  }
  function showBgAmounts() {
    $('#setBgDarkenOut').textContent = `${$('#setBgDarken').value}%`;
    $('#setBgBlurOut').textContent = `${$('#setBgBlur').value}px`;
  }

  // Light or dark, from a #rrggbb color (brightness as the eye sees it).
  function isLightHex(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150;
  }

  function applySettings() {
    const st = state.settings;
    const root = document.documentElement;
    applyFavicon(st.iconStyle);
    if (st.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', st.theme);
    // Custom colors from Settings: the accent (buttons, outlines) and the page color behind the tiles.
    if (st.accent) { root.style.setProperty('--accent', st.accent); root.style.setProperty('--accent-fg', readableOn(st.accent)); }
    else { root.style.removeProperty('--accent'); root.style.removeProperty('--accent-fg'); }
    if (st.pageColor) root.style.setProperty('--bg', st.pageColor);
    else root.style.removeProperty('--bg');
    // Text on background images. The shadow goes the opposite way to the text, so dark text gets a light halo.
    const ink = st.bgText === 'dark' ? '#1d1b22' : (st.bgText === 'custom' && st.bgTextColor) ? st.bgTextColor : '#ffffff';
    const halo = isLightHex(ink) ? '0, 0, 0' : '255, 255, 255';
    const shade = st.bgShade || 'soft';
    const shadow = shade === 'none' ? 'none'
      : shade === 'strong' ? `0 1px 3px rgba(${halo}, .9), 0 0 14px rgba(${halo}, .6)`
      : `0 1px 3px rgba(${halo}, .7)`;
    root.style.setProperty('--ink', ink);
    root.style.setProperty('--ink-shadow', shadow);
    const [tile, icon] = TILE_SIZES[st.tileSize] || TILE_SIZES.medium;
    root.style.setProperty('--tile-size', tile + 'px');
    root.style.setProperty('--icon-size', icon + 'px');
    root.style.setProperty('--cols', Math.max(3, Math.min(16, Number(st.columns) || 10)));
    // A solid background hides the image without touching the stored images, so switching back is instant.
    const solid = st.bgKind === 'solid';
    let bg = solid ? null : bgs.find((b) => b.id === pageBg);
    if (!solid && !bg && bgs.length) { bg = bgs[0]; pageBg = bg.id; }
    document.body.classList.toggle('has-bg', !!bg);
    // Your own text color applies even without a background image; the default white only with one.
    document.body.classList.toggle('has-ink', !!bg || st.bgText === 'dark' || st.bgText === 'custom');
    document.body.classList.toggle('hide-tiles', st.searchTiles === 'hide');
    document.body.classList.toggle('dock-top', !!st.dockTop);
    // News cards per row: a set number, or as many as fit. Five or six get a wider column so the cards
    // stay a readable size (about 270px each, like the automatic layout).
    const newsCols = Number(st.newsCols) || 0;
    $('#newsList').classList.toggle('fixed-cols', newsCols > 0);
    $('#newsList').style.setProperty('--news-cols', newsCols || 1);
    $('#news').style.setProperty('--news-max', Math.max(1180, newsCols * 270 + (newsCols - 1) * 16) + 'px');
    // Darken: a translucent black layer over the image. Blur: softens the image itself. Both are 0 unless set,
    // and neither applies to a solid color. The saved values stay, so switching back to images restores them.
    const dim = solid ? 0 : Math.max(0, Math.min(80, Number(st.bgDarken) || 0)) / 100;
    const blurPx = solid ? 0 : Math.max(0, Math.min(30, Number(st.bgBlurPx) || 0));
    $('#setBgDarken').disabled = solid;
    $('#setBgBlur').disabled = solid;
    paintBgImage(bg, dim);
    // A blur leaves soft edges, so the layer is scaled up a little to keep them off screen.
    for (const id of ['#bgLayer', '#bgDockImg']) {
      $(id).style.filter = blurPx ? `blur(${blurPx}px)` : '';
      $(id).style.transform = blurPx ? 'translateZ(0) scale(1.06)' : '';
    }
    $('#clock').hidden = !st.showClock;
    tickClock();
    layoutNews();
    updateBgBlur();
    updateDock();
  }

  // Puts the background picture (or nothing) on its layers. While a new tab's picture is still decoding,
  // its small preview stands in (see predecodeBg).
  function paintBgImage(bg, dim) {
    if (bg && !bg.src) {
      // Not read from storage yet (picked in another tab, say): keep what's showing and fill it in once it's here.
      withBgSrc(bg).then((src) => { if (src && pageBg === bg.id) paintBgImage(bg, dim); });
      return;
    }
    const src = bg && (previewFor === bg.id && bg.thumb ? bg.thumb : bg.src);
    const img = bg ? (dim ? `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), url("${src}")` : `url("${src}")`) : '';
    $('#bgLayer').style.backgroundImage = img;
    $('#bgBlur').style.backgroundImage = bg && state.settings.newsBlur ? img : '';
    // The docked strip (style.css) shows the same two layers, so it looks like the background running on under the row.
    $('#bgDockImg').style.backgroundImage = img;
    $('#bgDockBlur').style.backgroundImage = $('#bgBlur').style.backgroundImage;
  }

  // Keep the clock, weather and search at the top while scrolling (Settings → Layout). The search box
  // sticks at the clock's level, and a frosted band behind the row shows only while it is stuck there.
  let dockSizer = null;
  function updateDock() {
    const sb = $('#searchBox');
    if (!dockSizer && 'ResizeObserver' in window) {
      dockSizer = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', (sb.offsetHeight + 64) + 'px'));
      dockSizer.observe(sb);
    }
    const stuck = !!state.settings.dockTop && sb.getBoundingClientRect().top <= 17;
    document.body.classList.toggle('docked', stuck);
  }

  // ---------- clock, countdown timer, stopwatch and alarm clock ----------
  // Clicking the time cycles clock → timer → stopwatch → alarm. Everything is kept as moments (when the
  // timer runs out, when the stopwatch started, when the alarm goes off), not as running counters, so it
  // all carries on across new tabs and browser restarts, and every open tab shows the same state.
  // The shared rules live in clockcore.js. In the extension, bg.js rings the timer and the alarm (with a
  // notification), whether or not a tab is open; opened as a plain file, the page rings them itself.
  const C = SquareOneClock;
  const CLOCK_KEY = 'squareone_clock';
  const CLOCK_MODES = ['clock', 'timer', 'stopwatch', 'alarm'];
  const TIMER_PRESETS = [1, 5, 10, 15, 25, 30, 45, 60];
  let clk = C.defaults();
  const ownRevs = new Set(); // saves made by this tab, so their echo from storage is ignored

  function loadClock(d) {
    clk = C.normalize(d);
  }
  function saveClock() {
    clk.rev = Math.random().toString(36).slice(2);
    ownRevs.add(clk.rev);
    if (ownRevs.size > 50) ownRevs.delete(ownRevs.values().next().value);
    try {
      if (ext) ext.storage.local.set({ [CLOCK_KEY]: clk });
      else localStorage.setItem(CLOCK_KEY, JSON.stringify(clk));
    } catch (e) { /* not fatal */ }
  }
  function watchClock() {
    const take = (v) => {
      if (!v || typeof v !== 'object' || ownRevs.has(v.rev)) return;
      clk = C.normalize(v);
      if (!clk.ring.until) stopRing();
      tickClock();
      maybeRingHere();
    };
    if (ext) ext.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[CLOCK_KEY]) take(ch[CLOCK_KEY].newValue); });
    else window.addEventListener('storage', (e) => { if (e.key === CLOCK_KEY) { try { take(JSON.parse(e.newValue)); } catch (err) { /* ignore */ } } });
  }

  // "25" = 25 minutes, "2:30" = 2 min 30 s, "1:30:00" = 1 h 30 min. Returns ms, or null if it can't read it.
  function parseSpan(str) {
    const parts = String(str).trim().split(':');
    if (!parts[0] || parts.length > 3 || parts.some((x) => !/^\d+$/.test(x))) return null;
    const n = parts.map(Number);
    const secs = n.length === 1 ? n[0] * 60 : n.length === 2 ? n[0] * 60 + n[1] : n[0] * 3600 + n[1] * 60 + n[2];
    return secs > 0 && secs <= 24 * 3600 ? secs * 1000 : null;
  }
  const timerLeft = () => (clk.timer.end ? Math.max(0, clk.timer.end - Date.now()) : clk.timer.left);
  const swElapsed = () => clk.sw.acc + (clk.sw.start ? Date.now() - clk.sw.start : 0);
  // "in 8h 12m", "in 5m"
  function fmtIn(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    return m < 60 ? `in ${m}m` : `in ${Math.floor(m / 60)}h ${m % 60}m`;
  }

  // Something came due. In the extension the background script sets it off (and rings, even in a tab
  // that can't play sound yet); as a plain file, this page does it.
  let dueSentAt = 0;
  function onDue() {
    if (ext && chrome.runtime && chrome.runtime.sendMessage) {
      if (Date.now() - dueSentAt < 3000) return;
      dueSentAt = Date.now();
      chrome.runtime.sendMessage({ type: 'clock-due' }).catch(() => {});
      return;
    }
    const r = C.fire(clk, state.settings);
    if (!r) return;
    clk = r.clk;
    saveClock();
    if (clk.ring.until) ringHere();
  }

  // Icon buttons under the clock (Material-style glyphs, drawn in the button's text colour).
  const CLOCK_ICONS = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>',
    reset: '<path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>',
    set: '<path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>',
  };
  // Sets a button to an icon (with its label as the accessible name and tooltip), or to plain text.
  function setClockBtn(btn, icon, label) {
    const key = icon || `text:${label}`;
    if (btn.dataset.icon !== key) {
      btn.dataset.icon = key;
      btn.classList.toggle('icon-btn', !!icon);
      if (icon) {
        btn.innerHTML = `<svg class="clock-icon" viewBox="0 0 24 24" aria-hidden="true">${CLOCK_ICONS[icon]}</svg>`;
      } else btn.textContent = label;
    }
    if (icon) btn.setAttribute('aria-label', label); else btn.removeAttribute('aria-label');
    btn.title = label;
  }

  function tickClock() {
    if (!state.settings.showClock) return;
    const now = Date.now();
    // Only a tab you're looking at reports it; hidden tabs leave it to the background script.
    if (C.due(clk, now) && (!ext || document.visibilityState === 'visible')) onDue();
    const mode = clk.mode;
    const ringing = clk.ring.until > now;
    let face, label = '', running = false, fresh = true;
    const show = { go: true, reset: true, set: false };
    if (mode === 'timer') {
      face = C.fmtSpan(timerLeft());
      running = !!clk.timer.end;
      fresh = !clk.timer.end && clk.timer.left === clk.timer.dur && !clk.timer.done;
      label = clk.timer.done ? "Time's up" : `Timer · ${C.fmtSpan(clk.timer.dur)}`;
      show.set = true;
    } else if (mode === 'stopwatch') {
      face = C.fmtSpan(swElapsed());
      running = !!clk.sw.start;
      fresh = !clk.sw.start && !clk.sw.acc;
      label = 'Stopwatch';
    } else if (mode === 'alarm') {
      const a = clk.alarm;
      face = C.fmtTime(a.time, state.settings.clock24).replace(/\s?[AP]M$/i, '');
      const ampm = state.settings.clock24 ? '' : ' ' + C.fmtTime(a.time, false).slice(-2);
      label = ringing && clk.ring.what === 'alarm' ? 'Alarm'
        : a.on ? `Alarm${ampm} · ${a.snoozed ? 'snoozed, ' : ''}${a.daily ? 'every day, ' : ''}${fmtIn(a.at - now)}`
        : `Alarm${ampm} · off`;
      show.reset = false;
      show.set = true;
    } else {
      face = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !state.settings.clock24 }).replace(/\s?[AP]M$/i, '');
      show.go = show.reset = false;
    }
    // On the main clock, list whatever is active under it: the alarm (when set), the timer (when running)
    // and the stopwatch (when running), each with its current value.
    // Each entry is a button that switches to its mode. The buttons are only rebuilt when the set of
    // entries changes, so a click isn't lost to a re-render while the values tick.
    const under = [];
    if (mode === 'clock') {
      if (clk.alarm.on) under.push({ key: 'alarm', text: `Alarm ${C.fmtTime(clk.alarm.time, state.settings.clock24)}` });
      if (clk.timer.end) under.push({ key: 'timer', text: `Timer ${C.fmtSpan(timerLeft())}` });
      if (clk.sw.start) under.push({ key: 'stopwatch', text: `Stopwatch ${C.fmtSpan(swElapsed())}` });
    }
    // With nothing set or running, the plain clock shows the date there instead, e.g. "Dec 08, 2026".
    const showDate = mode === 'clock' && !under.length;
    const list = $('#clockList');
    const keys = showDate ? 'date' : under.map((u) => u.key).join();
    if (list.dataset.keys !== keys) {
      list.dataset.keys = keys;
      list.replaceChildren(...(showDate ? [el('span', 'clock-label clock-date')] : under.map((u) => {
        const b = el('button', 'clock-label clock-entry');
        b.type = 'button';
        b.dataset.mode = u.key;
        b.title = `Open the ${u.key}`;
        return b;
      })));
    }
    if (showDate) list.firstChild.textContent = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
    else under.forEach((u, i) => { list.children[i].textContent = u.text; });
    list.classList.toggle('has-date', showDate);
    list.hidden = !under.length && !showDate;
    $('#clockFace').textContent = face;
    $('#clock').classList.toggle('done', (mode === 'timer' && clk.timer.done) || (ringing && clk.ring.what === mode));
    $('#clockPanel').hidden = mode === 'clock' && !label && !ringing;
    if (mode === 'clock' || mode === 'stopwatch') { $('#clockSet').hidden = true; $('#alarmSet').hidden = true; }
    $('#clockLabel').textContent = label;
    $('#clockGo').hidden = !show.go;
    if (mode === 'alarm') setClockBtn($('#clockGo'), null, clk.alarm.on ? 'Turn off' : 'Turn on');
    else if (running) setClockBtn($('#clockGo'), 'pause', 'Pause');
    else setClockBtn($('#clockGo'), 'play', fresh ? 'Start' : mode === 'timer' && clk.timer.done ? 'Restart' : 'Resume');
    setClockBtn($('#clockReset'), 'reset', 'Reset');
    setClockBtn($('#clockSetBtn'), 'set', "Set the timer's length or the alarm time");
    $('#clockReset').hidden = !show.reset || fresh;
    $('#clockSetBtn').hidden = !show.set;
    $('#clockStop').hidden = !ringing;
    $('#clockSnooze').hidden = !(ringing && clk.ring.what === 'alarm');
    if (!ringing && ringStop && !clk.ring.until) stopRing();
    // Running timers and stopwatches update a few times a second so the seconds turn over on time.
    const fast = mode === 'clock' ? !!(clk.timer.end || clk.sw.start) : (mode === 'timer' || mode === 'stopwatch') && running;
    if (fast !== clockFast) { clockFast = fast; clearInterval(clockTimer); clockTimer = setInterval(tickClock, fast ? 250 : 1000); }
  }
  let clockTimer = null;
  let clockFast = null;

  // Ringing in this page: as a plain file always; in the extension when bg.js asks a tab to ring
  // (a tab you've clicked in may play sound, while the hidden background player can be blocked).
  let ringStop = null;
  function ringHere() {
    const stop = startRing();
    stop.onend = () => {
      if (ringStop === stop) ringStop = null;
      if (clk.ring.until) { clk.ring = { until: 0, what: null, by: null }; saveClock(); tickClock(); }
    };
    return stop;
  }
  // In the extension: when the timer or alarm has just gone off (bg.js saved ring.until) and nobody has
  // taken the ringing yet, a tab you can see and have clicked in rings it and marks ring.by = 'tab', so
  // the hidden background player stays quiet. Browsers let such a tab play sound; the hidden one may not.
  function maybeRingHere() {
    if (!ext || ringStop || clk.ring.by || !(clk.ring.until > Date.now())) return;
    const active = navigator.userActivation ? navigator.userActivation.hasBeenActive : true;
    if (document.visibilityState !== 'visible' || !active) return;
    const stop = ringHere();
    clk.ring.by = 'tab';
    saveClock();
    SquareOneSounds.canPlay(stop).then((ok) => {
      if (ok || ringStop !== stop) return;
      // Not allowed to play here after all: hand it back to the background player.
      stopRing();
      clk.ring.by = null;
      saveClock();
      chrome.runtime.sendMessage({ type: 'clock-ring-free' }).catch(() => {});
    });
  }
  function startRing() {
    stopRing();
    const st = state.settings;
    ringStop = SquareOneSounds.play(st.timerTone, { seconds: C.ringSeconds(st), volume: (Number(st.timerVolume) || 80) / 100 });
    return ringStop;
  }
  function stopRing() {
    const stop = ringStop;
    ringStop = null;
    if (stop) { stop.onend = null; stop(); }
  }
  // Stops the ringing here and, through the saved state, in other tabs and the background player.
  function silenceAlarm() {
    stopRing();
    if (clk.ring.until) { clk.ring = { until: 0, what: null, by: null }; saveClock(); }
  }

  function setupClock() {
    $('#clockStop').addEventListener('click', () => { silenceAlarm(); tickClock(); });
    $('#clockSnooze').addEventListener('click', () => { stopRing(); clk = C.snooze(clk); saveClock(); tickClock(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      $('#clockSet').hidden = true;
      $('#alarmSet').hidden = true;
      if (clk.ring.until) { silenceAlarm(); tickClock(); }
    });
    // Clicking a line under the clock (alarm, timer or stopwatch) goes straight to that mode.
    $('#clockList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b) return;
      silenceAlarm();
      clk.mode = b.dataset.mode;
      $('#clockSet').hidden = true;
      $('#alarmSet').hidden = true;
      saveClock(); tickClock();
    });
    $('#clockFace').addEventListener('click', () => {
      silenceAlarm();
      clk.mode = CLOCK_MODES[(CLOCK_MODES.indexOf(clk.mode) + 1) % CLOCK_MODES.length];
      $('#clockSet').hidden = true;
      $('#alarmSet').hidden = true;
      saveClock(); tickClock();
    });
    $('#clockGo').addEventListener('click', () => {
      silenceAlarm();
      const now = Date.now();
      if (clk.mode === 'timer') {
        const t = clk.timer;
        if (t.end) clk.timer = { ...t, end: null, left: Math.max(0, t.end - now) };
        else {
          const left = t.done || t.left <= 0 ? t.dur : t.left;
          clk.timer = { ...t, end: now + left, left, done: false };
        }
      } else if (clk.mode === 'stopwatch') {
        const w = clk.sw;
        clk.sw = w.start ? { start: null, acc: w.acc + now - w.start } : { ...w, start: now };
      } else if (clk.mode === 'alarm') {
        const a = clk.alarm;
        clk.alarm = a.on ? { ...a, on: false, at: null, snoozed: false } : { ...a, on: true, at: C.nextAt(a.time), snoozed: false };
      }
      saveClock(); tickClock();
    });
    $('#clockReset').addEventListener('click', () => {
      silenceAlarm();
      if (clk.mode === 'timer') clk.timer = { ...clk.timer, end: null, left: clk.timer.dur, done: false };
      else clk.sw = { start: null, acc: 0 };
      saveClock(); tickClock();
    });

    // Timer length
    const setLength = (ms) => {
      silenceAlarm();
      clk.timer = { dur: ms, end: null, left: ms, done: false };
      $('#clockSet').hidden = true;
      saveClock(); tickClock();
    };
    $('#clockPresets').replaceChildren(...TIMER_PRESETS.map((m) => {
      const b = el('button', 'news-btn clock-btn', m < 60 ? `${m} min` : `${m / 60} hr`);
      b.type = 'button';
      b.addEventListener('click', () => setLength(m * 60000));
      return b;
    }));
    $('#clockSetBtn').addEventListener('click', () => {
      const f = clk.mode === 'alarm' ? $('#alarmSet') : $('#clockSet');
      f.hidden = !f.hidden;
      $('#clockSetErr').hidden = true;
      if (f.hidden) return;
      if (clk.mode === 'alarm') {
        $('#alarmTime').value = clk.alarm.time;
        $('#alarmDaily').checked = clk.alarm.daily;
        $('#alarmTime').focus();
      } else { $('#clockSetInput').value = ''; $('#clockSetInput').focus(); }
    });
    $('#clockSetInput').addEventListener('input', () => { $('#clockSetErr').hidden = true; });
    $('#clockSet').addEventListener('submit', (e) => {
      e.preventDefault();
      const ms = parseSpan($('#clockSetInput').value);
      if (ms == null) { $('#clockSetErr').hidden = false; return; }
      setLength(ms);
    });

    // Alarm time: setting it also turns the alarm on.
    $('#alarmSet').addEventListener('submit', (e) => {
      e.preventDefault();
      const time = $('#alarmTime').value;
      if (!/^\d{2}:\d{2}$/.test(time)) { $('#alarmTime').focus(); return; }
      silenceAlarm();
      clk.alarm = { time, on: true, daily: $('#alarmDaily').checked, at: C.nextAt(time), snoozed: false };
      $('#alarmSet').hidden = true;
      saveClock(); tickClock();
    });
    document.addEventListener('click', (e) => {
      if ($('#clock').contains(e.target)) return;
      $('#clockSet').hidden = true;
      $('#alarmSet').hidden = true;
    });
    watchClock();
  }

  // ---------- weather ----------
  // Open-Meteo: free, no account or key. Only the chosen place's coordinates are sent.
  const WEATHER_TTL = 30 * 60 * 1000;
  const W_PATHS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    cloud: '<path d="M7 19h10.5a4 4 0 0 0 .4-7.98A6 6 0 0 0 6.3 10.6 4.2 4.2 0 0 0 7 19z"/>',
    partSun: '<path d="M8.5 3v1.3M3 8.5h1.3M4.6 4.6l.9.9M12.4 4.6l-.9.9"/><path d="M5.6 10.6a3.2 3.2 0 0 1 5.6-3"/><path d="M9 20h8.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 9 20z"/>',
    partMoon: '<path d="M11 6.2A3.8 3.8 0 0 1 6.2 11 3.8 3.8 0 1 0 11 6.2z"/><path d="M9 20h8.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 9 20z"/>',
    fog: '<path d="M4 9h16M6 13h12M4 17h16"/>',
    rain: '<path d="M7 15h10.5a3.6 3.6 0 0 0 .4-7.2A5.5 5.5 0 0 0 7.3 7.2 3.9 3.9 0 0 0 7 15z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>',
    snow: '<path d="M7 15h10.5a3.6 3.6 0 0 0 .4-7.2A5.5 5.5 0 0 0 7.3 7.2 3.9 3.9 0 0 0 7 15z"/><path d="M8.5 18.5h.01M12 20h.01M15.5 18.5h.01M10 21.5h.01M14 21.5h.01" stroke-width="2.4"/>',
    storm: '<path d="M7 15h10.5a3.6 3.6 0 0 0 .4-7.2A5.5 5.5 0 0 0 7.3 7.2 3.9 3.9 0 0 0 7 15z"/><path d="M12.5 15l-2 3.5h3l-2 3.5"/>',
  };

  // WMO weather codes -> [icon, description]
  function weatherKind(code, isDay) {
    if (code === 0) return [isDay ? 'sun' : 'moon', 'Clear'];
    if (code === 1 || code === 2) return [isDay ? 'partSun' : 'partMoon', code === 1 ? 'Mostly clear' : 'Partly cloudy'];
    if (code === 3) return ['cloud', 'Cloudy'];
    if (code === 45 || code === 48) return ['fog', 'Fog'];
    if (code >= 51 && code <= 57) return ['rain', 'Drizzle'];
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return ['rain', 'Rain'];
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', 'Snow'];
    if (code >= 95) return ['storm', 'Thunderstorms'];
    return ['cloud', 'Weather'];
  }

  // A day's forecast from its 24 hourly codes: { code, note }. Open-Meteo's own daily code is the worst
  // hour of all 24, so a cloudy midnight made a sunny day "Cloudy". This goes by 7 am to 7 pm instead:
  // rain, snow or storms if they last two hours or more, otherwise the average cloud cover. Wet hours
  // that the icon leaves out are put in the note.
  function dayForecast(codes, fallback) {
    const hours = codes.map((code, h) => ({ code, h })).filter((x) => x.code != null);
    const day = hours.filter((x) => x.h >= 7 && x.h < 19);
    if (!day.length) return { code: fallback, note: '' };
    const wet = (x) => x.code >= 51;
    // Worst first: storms, snow, rain, drizzle.
    const worst = (list) => ['Thunderstorms', 'Snow', 'Rain', 'Drizzle']
      .map((name) => list.filter((x) => weatherKind(x.code, true)[1] === name)).filter((l) => l.length);
    const wetDay = day.filter(wet);
    if (wetDay.length >= 2) {
      const kinds = worst(wetDay);
      return { code: (kinds.find((l) => l.length >= 2) || kinds[0])[0].code, note: '' };
    }
    const dry = day.filter((x) => !wet(x));
    const foggy = dry.filter((x) => x.code >= 45);
    const code = foggy.length > dry.length / 2 ? 45
      : Math.round(dry.reduce((sum, x) => sum + Math.min(x.code, 3), 0) / dry.length);
    const missed = hours.filter(wet);
    if (!missed.length) return { code, note: '' };
    const when = missed.every((x) => x.h < 7) ? 'early in the morning' : missed.every((x) => x.h >= 17) ? 'in the evening' : 'at times';
    return { code, note: `${weatherKind(worst(missed)[0][0].code, true)[1].toLowerCase()} ${when}` };
  }

  const weatherKey = () => {
    const p = state.settings.weatherPlace;
    return p ? `${p.lat},${p.lon},${state.settings.weatherUnits}` : '';
  };

  function weatherLink(place) {
    const eng = state.engines.find((e) => ['google', 'ddg'].includes(e.id)) || currentEngine();
    return eng.url.replace('%s', encodeURIComponent('weather ' + place.label));
  }

  const weatherSvg = (kind) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${W_PATHS[kind]}</svg>`;

  // Clicking the weather swaps the current reading for the next three days, and back.
  let showForecast = false;

  // The three days as columns, or null if there's no forecast yet.
  function forecastDays() {
    const c = state.weatherCache;
    if (!c || c.key !== weatherKey() || !c.data.days) return null;
    // The date where the weather is, so an old reading never calls yesterday "Today".
    const today = new Date().toLocaleDateString('en-CA', { timeZone: c.data.zone });
    const days = c.data.days.filter((d) => d.date >= today).slice(0, 3);
    if (!days.length) return null;
    const row = el('div', 'w-days');
    row.append(...days.map((d) => {
      const [kind, desc] = weatherKind(d.code, true);
      const box = el('div', 'w-day');
      const icon = el('span', 'w-icon');
      icon.innerHTML = weatherSvg(kind);
      icon.setAttribute('role', 'img');
      icon.setAttribute('aria-label', desc);
      const temps = el('div', 'w-day-temps');
      temps.append(el('span', '', `${Math.round(d.hi)}°`), el('span', 'w-day-lo', `${Math.round(d.lo)}°`));
      const name = d.date === today ? 'Today' : new Date(d.date + 'T12:00').toLocaleDateString([], { weekday: 'short' });
      box.append(el('div', 'w-day-name', name), icon, temps);
      box.title = desc + (d.note ? `, ${d.note}` : '');
      if (d.rain != null) {
        const rain = el('div', 'w-day-rain', `${Math.round(d.rain)}%`);
        rain.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z"/></svg>');
        box.append(rain);
        box.title += `, ${Math.round(d.rain)}% chance of rain or snow`;
      }
      return box;
    }));
    return row;
  }

  function setupWeather() {
    const w = $('#weather');
    const toggle = (on) => { showForecast = on; refreshWeather(); };
    w.addEventListener('click', (e) => {
      // Without a place, the click goes to Settings. Ctrl-click and the like open the full forecast.
      if (!state.settings.weatherPlace || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      toggle(!showForecast);
      if (e.detail) w.blur(); // a mouse click leaves no focus ring behind
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && showForecast) toggle(false); });
  }

  function renderWeather(error) {
    const w = $('#weather');
    const st = state.settings;
    w.hidden = !st.weatherOn;
    if (!st.weatherOn) return;
    w.removeAttribute('target');
    if (!st.weatherPlace) {
      w.href = '#';
      w.title = 'Choose a location for the weather';
      w.replaceChildren(el('div', 'w-setup', 'Set weather location'));
      w.onclick = (e) => { e.preventDefault(); openSettings('#wLoc'); };
      return;
    }
    w.onclick = null;
    w.href = weatherLink(st.weatherPlace);
    if (st.newTab) { w.target = '_blank'; w.rel = 'noopener'; }
    const days = showForecast && forecastDays();
    if (days) {
      w.title = `Forecast for ${st.weatherPlace.label}. Click for the current weather, or Ctrl-click for the full forecast.`;
      w.replaceChildren(days);
      return;
    }
    // Laid out like the clock: big light temperature with a line icon, then place and high/low below.
    const c = state.weatherCache;
    const icon = el('span', 'w-icon');
    const temp = el('div', 'w-temp');
    const sub = el('div', 'w-sub');
    sub.append(el('span', 'w-place', st.weatherPlace.name));
    if (c && c.key === weatherKey()) {
      const d = c.data;
      const [kind, desc] = weatherKind(d.code, d.isDay);
      icon.innerHTML = weatherSvg(kind);
      temp.append(`${Math.round(d.temp)}°`, el('span', 'w-unit', st.weatherUnits === 'c' ? 'C' : 'F'));
      sub.append(el('span', '', `↑${Math.round(d.hi)}°`), el('span', '', `↓${Math.round(d.lo)}°`));
      const mins = Math.round((Date.now() - c.at) / 60000);
      w.title = `${desc} in ${st.weatherPlace.label}. Updated ${mins < 1 ? 'just now' : mins + ' min ago'}${error ? ' (offline, showing the last reading)' : ''}. Click for the 3-day forecast.`;
    } else {
      temp.textContent = error ? '—' : '…';
      sub.append(el('span', '', error ? "couldn't load" : 'loading'));
      w.title = st.weatherPlace.label;
    }
    const row = el('div', 'w-row');
    row.append(icon, temp);
    w.replaceChildren(row, sub);
  }

  let weatherBusy = false;
  async function refreshWeather(force) {
    const st = state.settings;
    if (!st.weatherOn || !st.weatherPlace) { renderWeather(); return; }
    const key = weatherKey();
    const c = state.weatherCache;
    if (!force && c && c.key === key && c.data.v === 2 && Date.now() - c.at < WEATHER_TTL) { renderWeather(); return; }
    const busy = weatherBusy;
    weatherBusy = true;
    renderWeather();
    if (busy) return;
    try {
      const p = st.weatherPlace;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}`
        + '&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=weather_code'
        + `&temperature_unit=${st.weatherUnits === 'c' ? 'celsius' : 'fahrenheit'}&timezone=auto&forecast_days=4`;
      const r = await fetch(url, { credentials: 'omit' });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      state.weatherCache = {
        key, at: Date.now(),
        data: {
          temp: j.current.temperature_2m, code: j.current.weather_code, isDay: !!j.current.is_day,
          hi: j.daily.temperature_2m_max[0], lo: j.daily.temperature_2m_min[0],
          v: 2, // what's saved here; older readings are fetched again
          zone: j.timezone,
          // One day more than is shown, so there are still three just after midnight.
          days: j.daily.time.map((date, i) => ({
            date, ...dayForecast(j.hourly.weather_code.filter((_, k) => j.hourly.time[k].startsWith(date)), j.daily.weather_code[i]), hi: j.daily.temperature_2m_max[i], lo: j.daily.temperature_2m_min[i],
            rain: j.daily.precipitation_probability_max[i],
          })),
        },
      };
      saveSoon();
      renderWeather();
    } catch (e) {
      renderWeather(true);
    } finally {
      weatherBusy = false;
    }
  }

  async function findPlaces() {
    const q = $('#wLoc').value.trim();
    const box = $('#wResults');
    if (q.length < 2) { box.replaceChildren(); return; }
    box.replaceChildren(el('p', 'hint', 'Searching…'));
    let results = [];
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`, { credentials: 'omit' });
      results = (await r.json()).results || [];
    } catch { box.replaceChildren(el('p', 'hint', "Couldn't search for places. Are you offline?")); return; }
    if (!results.length) { box.replaceChildren(el('p', 'hint', 'No places found. Try a nearby city, or add the state or country.')); return; }
    box.replaceChildren(...results.map((p) => {
      const label = [p.name, p.admin1, p.country_code === 'US' ? '' : p.country].filter(Boolean).join(', ');
      const b = el('button', '', label + (p.postcodes && /^\d/.test(q) ? '' : ''));
      b.type = 'button';
      b.addEventListener('click', () => {
        state.settings.weatherPlace = { name: p.name, label, lat: p.latitude, lon: p.longitude };
        $('#wLoc').value = label;
        box.replaceChildren();
        saveNow();
        updateWeatherHint();
        refreshWeather(true);
      });
      return b;
    }));
  }

  function updateWeatherHint() {
    const p = state.settings.weatherPlace;
    $('#wCurrent').textContent = (p ? `Showing weather for ${p.label}. ` : 'Search for your city or ZIP code, then pick it from the list. ')
      + 'Forecasts come from Open-Meteo (free, no account) and refresh every 30 minutes; only the place\'s coordinates are sent.';
  }

  // ---------- recent Google Docs ----------
  // Uses the browser's own history (the "history" permission), so nothing is sent anywhere and
  // no sign-in is needed. It lists Docs you opened in this browser profile, newest first.
  // Only the document id and the title from history are used; the page itself is never fetched.
  const DOC_URL = /^https:\/\/docs\.google\.com\/document\/d\/([^/?#]+)/;
  const DOCS_MAX = 8;
  const DOCS_DAYS = 60;
  const PIN_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M16 3l5 5-2 1-2.5 2.5.5 4.5-2 .5-3.5-3.5-5.5 5.5-1-1 5.5-5.5-3.5-3.5.5-2 4.5.5L15 5z"/></svg>';
  const DOC_ICON ='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#4285f4" d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><path fill="#a1c2fa" d="M14 2l6 6h-5a1 1 0 0 1-1-1z"/><path fill="#fff" d="M8 12h8v1.5H8zm0 3h8v1.5H8zm0 3h5v1.5H8z"/></svg>';

  async function loadDocs() {
    if (typeof chrome === 'undefined' || !chrome.history || !chrome.history.search) return null;
    const visits = await chrome.history.search({
      text: 'docs.google.com/document',
      startTime: Date.now() - DOCS_DAYS * 24 * 3600 * 1000,
      maxResults: 1000,
    });
    const seen = new Map();
    for (const v of visits) {
      const m = DOC_URL.exec(v.url || '');
      if (!m || seen.has(m[1])) continue; // history lists each visit; keep the newest per document
      const title = (v.title || '').replace(/\s*-\s*Google Docs\s*$/, '').trim();
      seen.set(m[1], {
        id: m[1],
        url: 'https://docs.google.com/document/d/' + m[1] + '/edit',
        title: title || 'Untitled document',
        at: v.lastVisitTime || 0,
      });
    }
    return [...seen.values()].sort((a, b) => b.at - a.at);
  }

  async function refreshDocs() {
    const box = $('#docs');
    const on = state.settings.docsOn !== false && typeof chrome !== 'undefined' && !!chrome.history;
    box.hidden = !on;
    layoutNews(); // the tiles' height changes where the news starts
    if (!on) return;
    let recent = null;
    try { recent = await loadDocs(); } catch (e) { recent = null; }
    const pinned = state.settings.docsPinned || [];
    const list = $('#docsList');
    list.textContent = '';
    if (recent === null && !pinned.length) {
      $('#docsStatus').textContent = "Couldn't read browser history.";
      return;
    }
    // Pinned docs come first, in the order you pinned them; recent ones fill the rest.
    const pinnedIds = new Set(pinned.map((p) => p.id));
    const rest = (recent || []).filter((d) => !pinnedIds.has(d.id)).slice(0, DOCS_MAX);
    // Keep a pinned doc's title current when history has a newer one for it.
    const byId = new Map((recent || []).map((d) => [d.id, d]));
    const shownPins = pinned.map((p) => ({ ...p, title: byId.get(p.id)?.title || p.title }));
    $('#docsStatus').textContent = shownPins.length + rest.length ? '' : 'No Docs opened in the last ' + DOCS_DAYS + ' days.';
    for (const d of shownPins) list.append(docCard(d, true));
    for (const d of rest) list.append(docCard(d, false));
  }

  let docDragId = null; // the pinned doc being dragged, if any

  // Pinned docs can be dragged into a new order; recent docs can only be pinned.
  function setupPinnedDrag(li, d) {
    li.draggable = true;
    li.addEventListener('dragstart', (e) => {
      docDragId = d.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', d.title); // Firefox needs some data to start a drag
      li.classList.add('dragging');
    });
    li.addEventListener('dragend', () => {
      docDragId = null;
      li.classList.remove('dragging');
      document.querySelectorAll('.docs-item.drop-before').forEach((n) => n.classList.remove('drop-before'));
    });
    li.addEventListener('dragover', (e) => {
      if (docDragId === null || docDragId === d.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      li.classList.add('drop-before');
    });
    li.addEventListener('dragleave', () => li.classList.remove('drop-before'));
    li.addEventListener('drop', (e) => {
      if (docDragId === null) return;
      e.preventDefault();
      const pins = (state.settings.docsPinned || []).slice();
      const from = pins.findIndex((p) => p.id === docDragId);
      if (from < 0) return;
      const [moved] = pins.splice(from, 1);
      const to = pins.findIndex((p) => p.id === d.id);
      pins.splice(to < 0 ? pins.length : to, 0, moved); // drop lands before the card it was dropped on
      state.settings.docsPinned = pins;
      docDragId = null;
      saveNow();
      refreshDocs();
    });
  }

  function docCard(d, isPinned) {
    const li = el('li', 'docs-item' + (isPinned ? ' pinned' : ''));
    const a = el('a', 'docs-card');
    a.href = d.url;
    if (isPinned) { a.draggable = false; setupPinnedDrag(li, d); }
    if (state.settings.newsNewTab) { a.target = '_blank'; a.rel = 'noopener'; }
    const icon = el('span', 'docs-icon');
    icon.innerHTML = DOC_ICON; // a fixed SVG string from this file, not page content
    a.append(icon, el('span', 'docs-title', d.title));
    a.title = d.title;
    const pin = el('button', 'docs-pin' + (isPinned ? ' on' : ''));
    pin.type = 'button';
    pin.innerHTML = PIN_ICON;
    pin.title = isPinned ? 'Unpin from Google Docs' : 'Pin to Google Docs';
    pin.setAttribute('aria-label', pin.title);
    pin.setAttribute('aria-pressed', String(isPinned));
    pin.addEventListener('click', (e) => {
      e.preventDefault();
      const pins = (state.settings.docsPinned || []).slice();
      if (isPinned) {
        state.settings.docsPinned = pins.filter((p) => p.id !== d.id);
      } else {
        state.settings.docsPinned = [...pins, { id: d.id, url: d.url, title: d.title }];
      }
      saveNow();
      refreshDocs();
    });
    li.append(a, pin);
    return li;
  }

  // ---------- news ----------
  // Articles come straight from each source's RSS/Atom feed. They're cached under their own
  // storage key (this computer only), so a new tab shows the last batch at once and refreshes
  // in the background every 30 minutes. Feed text is only ever inserted as text, never as HTML.
  const NEWS_KEY = 'squareone_news';
  const NEWS_PAGE = 24; // cards added each time you reach the bottom
  const NEWS_MAX_AGE = 4 * 24 * 3600 * 1000;
  const NEWS_PER_FEED = 40;
  let news = { at: 0, sig: '', items: [], status: {}, read: [], dismissed: [] };
  let newsBusy = false;
  let newsShown = 0;
  let newsRenderedFor = null; // the cache snapshot the list was drawn from
  let newsObserver = null;

  const activeFeeds = () => (state.settings.newsFeeds || []).filter((f) => f.on !== false && f.url);
  const newsSig = () => activeFeeds().map((f) => f.url).join('\n');

  function loadNews(d) {
    if (d && Array.isArray(d.items)) news = { status: {}, read: [], dismissed: [], ...d };
  }

  function saveNews() {
    try {
      if (ext) ext.storage.local.set({ [NEWS_KEY]: news });
      else localStorage.setItem(NEWS_KEY, JSON.stringify(news));
    } catch (e) { /* the cache is disposable */ }
  }

  const safeUrl = (u, base) => {
    try {
      const x = new URL(String(u || '').trim(), base);
      if (x.protocol === 'http:') x.protocol = 'https:'; // the page is a secure context
      return x.protocol === 'https:' ? x.href : null;
    } catch { return null; }
  };
  const kids = (node, name) => Array.from(node.children).filter((c) => c.localName === name);
  const kidText = (node, ...names) => {
    for (const n of names) {
      const c = kids(node, n)[0];
      if (c && c.textContent.trim()) return c.textContent.trim();
    }
    return '';
  };
  // Feed descriptions are HTML; parse them inertly (no scripts run, nothing loads) for text and a picture.
  function htmlBits(html) {
    if (!html || !/[<&]/.test(html)) return { text: html || '', img: null };
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const img = doc.querySelector('img[src]');
    return { text: (doc.body.textContent || '').replace(/\s+/g, ' ').trim(), img: img && img.getAttribute('src') };
  }

  function itemImage(it, base) {
    // media:thumbnail / media:content (possibly inside media:group): pick the widest image.
    const media = Array.from(it.getElementsByTagNameNS('*', 'thumbnail'))
      .concat(Array.from(it.getElementsByTagNameNS('*', 'content')).filter((c) => c.getAttribute('url')
        && (!c.getAttribute('medium') || c.getAttribute('medium') === 'image')
        && !/^(video|audio)\//.test(c.getAttribute('type') || '')));
    if (media.length) {
      media.sort((a, b) => (Number(b.getAttribute('width')) || 0) - (Number(a.getAttribute('width')) || 0));
      const u = safeUrl(media[0].getAttribute('url'), base);
      if (u) return u;
    }
    const enc = kids(it, 'enclosure').concat(kids(it, 'link').filter((l) => l.getAttribute('rel') === 'enclosure'))
      .find((e) => /^image\//.test(e.getAttribute('type') || ''));
    if (enc) return safeUrl(enc.getAttribute('url') || enc.getAttribute('href'), base);
    return null;
  }

  // Turns RSS 2.0, RSS 1.0 (RDF) or Atom text into { title, site, items }.
  function parseFeed(xml, feedUrl) {
    const doc = new DOMParser().parseFromString(xml.replace(/^﻿/, '').trim(), 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error("isn't a feed");
    const root = doc.documentElement;
    const atom = root.localName === 'feed';
    const channel = atom ? root : (root.getElementsByTagName('channel')[0] || root);
    if (!atom && !['rss', 'RDF'].includes(root.localName)) throw new Error("isn't a feed");
    let site = null;
    if (atom) {
      const alt = kids(root, 'link').find((l) => !l.getAttribute('rel') || l.getAttribute('rel') === 'alternate');
      site = alt && safeUrl(alt.getAttribute('href'), feedUrl);
    } else site = safeUrl(kidText(channel, 'link'), feedUrl);
    const title = kidText(channel, 'title');
    const entries = atom ? kids(root, 'entry') : Array.from(root.getElementsByTagName('item'));
    const items = [];
    for (const it of entries.slice(0, NEWS_PER_FEED)) {
      let link;
      if (atom) {
        const ls = kids(it, 'link');
        const l = ls.find((x) => !x.getAttribute('rel') || x.getAttribute('rel') === 'alternate') || ls[0];
        link = l && safeUrl(l.getAttribute('href'), feedUrl);
      } else {
        link = safeUrl(kidText(it, 'link'), feedUrl);
        // Some feeds put the article address only in <guid isPermaLink="true">.
        const guid = kids(it, 'guid')[0];
        if (!link && guid && guid.getAttribute('isPermaLink') !== 'false') link = safeUrl(guid.textContent, feedUrl);
      }
      let t = htmlBits(kidText(it, 'title')).text;
      if (!link || !t) continue;
      const body = htmlBits(kidText(it, 'encoded', 'description', 'summary', 'content'));
      const when = Date.parse(kidText(it, 'pubDate', 'published', 'updated', 'date')) || 0;
      // Google News: the real publisher is in <source>, and the title ends with " - Publisher".
      const srcEl = kids(it, 'source')[0];
      let src = null;
      let srcUrl = null;
      if (srcEl && srcEl.textContent.trim()) {
        src = srcEl.textContent.trim();
        srcUrl = safeUrl(srcEl.getAttribute('url'));
        if (t.endsWith(' - ' + src)) t = t.slice(0, -(src.length + 3));
      }
      const aggregator = /(^|\.)news\.google\.com$/.test(new URL(link).hostname);
      const full = htmlBits(kidText(it, 'encoded', 'content'));
      const pic = full.img || body.img;
      items.push({
        t, l: link, d: when,
        img: itemImage(it, feedUrl) || (pic && safeUrl(pic, link)) || null,
        // Skip aggregator blurbs (Google News lists links; Hacker News lists "Article URL: …").
        x: aggregator || /^Article URL:/.test(body.text) ? '' : body.text.slice(0, 220),
        src, srcUrl,
      });
    }
    return { title, site, items };
  }

  async function fetchText(url, ms = 12000) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { credentials: 'omit', cache: 'no-cache', signal: ctl.signal, referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error(`the site answered ${r.status}`);
      return { text: await r.text(), type: r.headers.get('content-type') || '', url: r.url || url };
    } finally { clearTimeout(timer); }
  }

  const originPattern = (url) => { try { return new URL(url).origin + '/*'; } catch { return null; } };
  async function hasAccess(url) {
    if (!ext || !ext.permissions) return true;
    const o = originPattern(url);
    try { return !!o && await ext.permissions.contains({ origins: [o] }); } catch { return false; }
  }
  // Must be called straight from a click: the browser only shows its prompt during a user gesture.
  async function askAccess(urls) {
    if (!ext || !ext.permissions) return true;
    const origins = [...new Set(urls.map(originPattern).filter(Boolean))];
    try { return await ext.permissions.request({ origins }); } catch { return false; }
  }

  // Fetches one feed: { items } or throws with a short reason ("access" = needs the browser's OK).
  // A feed already known to need permission isn't downloaded again until it's given: each refused
  // download logs a CORS error on the browser's extensions page. (Removing and re-adding the feed
  // tries it afresh, in case the site has started allowing it.)
  async function loadFeed(f) {
    if (news.status && news.status[f.id] === 'access' && !(await hasAccess(f.url))) throw new Error('access');
    try {
      const { text } = await fetchText(f.url);
      return parseFeed(text, f.url);
    } catch (e) {
      if (e.name === 'TypeError' && !(await hasAccess(f.url))) throw new Error('access');
      throw new Error(e.name === 'AbortError' ? 'timed out' : e.name === 'TypeError' ? "couldn't connect" : e.message);
    }
  }

  async function refreshNews(force) {
    const st = state.settings;
    $('#news').hidden = !st.newsOn;
    layoutNews();
    updateNewsHint();
    if (!st.newsOn) return;
    const sig = newsSig();
    // "Refresh automatically" in minutes; 0 means only when you click Refresh (or change sources).
    const every = Number(st.newsRefresh) || 0;
    const fresh = news.sig === sig && news.at > 0 && (!every || Date.now() - news.at < every * 60000);
    if (newsRenderKey() !== newsRenderedKey) renderNews();
    updateNewsStatus();
    if ((fresh && !force) || newsBusy) return;
    newsBusy = true;
    setNewsStatus('Checking for new articles…');
    try {
      const feeds = activeFeeds();
      const status = {};
      const results = await Promise.all(feeds.map((f) => loadFeed(f).then(
        (r) => { status[f.id] = 'ok'; return r.items.map((it) => ({ ...it, feed: f.id })); },
        (e) => { status[f.id] = e.message; return []; },
      )));
      const cutoff = Date.now() - NEWS_MAX_AGE;
      const seen = new Set();
      // Drop stale articles, but keep each source's newest few so quiet topics still show up.
      const items = results.flatMap((list) => list.slice().sort((a, b) => b.d - a.d)
        .filter((it, i) => i < 5 || !it.d || it.d > cutoff))
        .filter((it) => {
          const k = it.t.toLowerCase().replace(/\W+/g, '');
          if (seen.has(it.l) || seen.has(k)) return false;
          seen.add(it.l); seen.add(k);
          return true;
        });
      // Newest first, but don't let one busy source fill the top: nudge each source's later items down.
      const rank = new Map();
      const perFeed = {};
      items.slice().sort((a, b) => b.d - a.d).forEach((it) => {
        const n = (perFeed[it.feed] = (perFeed[it.feed] || 0) + 1);
        rank.set(it, (it.d || cutoff) - Math.max(0, n - 3) * 20 * 60 * 1000);
      });
      items.sort((a, b) => rank.get(b) - rank.get(a));
      const links = new Set(items.map((it) => it.l));
      // Keep the old articles if every source failed (offline), so the page isn't emptied.
      const anyOk = Object.values(status).includes('ok');
      news = {
        at: Date.now(), sig, status,
        items: anyOk || !feeds.length ? items : news.items,
        read: news.read.filter((l) => links.has(l)).slice(-500),
        dismissed: (news.dismissed || []).filter((l) => links.has(l)).slice(-500),
      };
      saveNews();
      renderNews();
      if ($('#settings').open) renderFeedRows();
    } finally {
      newsBusy = false;
      updateNewsStatus();
      updateAttention();
    }
  }

  function setNewsStatus(msg) { $('#newsStatus').textContent = msg; }

  function timeAgo(ms) {
    if (!ms) return '';
    const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (m < 1) return 'just now';
    if (m < 60) return m + 'm ago';
    if (m < 48 * 60) return Math.round(m / 60) + 'h ago';
    return Math.round(m / 1440) + 'd ago';
  }

  function sourceOf(it) {
    const f = (state.settings.newsFeeds || []).find((x) => x.id === it.feed);
    return {
      name: it.src || (f && f.title) || hostOf(it.l),
      // The icon: the publisher Google News names, else the feed's own site (not the linked
      // article's, which for Hacker News is some other site).
      url: it.srcUrl || (f && f.url) || it.l,
    };
  }

  function newsCard(it) {
    const s = sourceOf(it);
    const a = el('a', 'news-card' + (news.read.includes(it.l) ? ' read' : ''));
    a.href = it.l;
    a.dataset.link = it.l;
    a.referrerPolicy = 'no-referrer';
    if (state.settings.newsNewTab) { a.target = '_blank'; a.rel = 'noopener'; }
    const markRead = () => {
      if (news.read.includes(it.l)) return;
      news.read.push(it.l);
      a.classList.add('read');
      saveNews();
      // Swap the card for the source's next story once the browser has started opening this one.
      if (state.settings.newsReplaceRead) setTimeout(reflowNews, 250);
    };
    a.addEventListener('click', markRead);
    a.addEventListener('auxclick', (e) => { if (e.button === 1) markRead(); });

    if (state.settings.newsImages) {
      const pic = el('div', 'news-pic');
      const ph = () => {
        pic.classList.add('none');
        pic.style.setProperty('--ph', colorFor(s.name));
        pic.replaceChildren(iconEl({ title: s.name, url: s.url, icon: { type: 'auto' } }, false, true));
      };
      if (it.img) {
        const img = new Image();
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.onerror = ph;
        img.onload = () => { if (img.naturalWidth < 40) ph(); };
        img.src = it.img;
        pic.append(img);
      } else ph();
      a.append(pic);
    }
    const body = el('div', 'news-body');
    const meta = el('div', 'news-meta');
    const fav = el('span', 'news-fav');
    fav.append(iconEl({ title: s.name, url: s.url, icon: { type: 'auto' } }, false, true));
    meta.append(fav, el('span', 'news-src', s.name));
    if (it.d) meta.append(el('span', 'news-time', '· ' + timeAgo(it.d)));
    body.append(meta, el('h3', 'news-title', it.t));
    if (it.x && (!state.settings.newsImages || !it.img)) body.append(el('p', 'news-text', it.x));
    a.title = `${it.t}\n${s.name}`;
    a.append(body);
    // × in the top-right corner: removes this story for good, so the next one from its source moves up.
    const x = el('button', 'news-dismiss', '×');
    x.type = 'button';
    x.title = 'Remove this story';
    x.setAttribute('aria-label', 'Remove this story');
    x.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      news.dismissed = [...(news.dismissed || []), it.l];
      saveNews();
      reflowNews();
    });
    a.append(x);
    return a;
  }

  // What to show: at most "Articles per source" from each source, either all mixed together
  // newest first, or grouped by source in the order of the Sources list.
  let newsView = [];
  function buildNewsView() {
    const st = state.settings;
    const per = Math.max(1, Number(st.newsPerFeed) || 20);
    const count = {};
    // "Replace stories I've read": read stories leave the grid, so each source's next unread one moves up.
    const read = st.newsReplaceRead ? new Set(news.read) : null;
    // Stories removed with a card's × button never come back (until the cache drops them).
    const gone = new Set(news.dismissed || []);
    const pool = news.items.filter((it) => !gone.has(it.l) && !(read && read.has(it.l)));
    const capped = (list) => list.filter((it) => (count[it.feed] = (count[it.feed] || 0) + 1) <= per);
    if (st.newsSort !== 'source') return capped(pool);
    const cols = newsColumns();
    return activeFeeds().flatMap((f) => {
      const list = capped(pool.filter((it) => it.feed === f.id).sort((a, b) => b.d - a.d));
      // "Fill rows evenly": trim each source to whole rows (the per-source number is then a maximum).
      // A source with less than one row keeps what it has.
      if (st.newsFillRows && list.length > cols) list.length -= list.length % cols;
      return list;
    });
  }

  // How many cards fit across right now (the grid sizes itself to the window).
  function newsColumns() {
    const cols = getComputedStyle($('#newsList')).gridTemplateColumns.split(' ').filter(Boolean).length;
    return cols || 1;
  }

  function newsGroupHead(feedId) {
    const f = (state.settings.newsFeeds || []).find((x) => x.id === feedId);
    const h = el('h3', 'news-group');
    const fav = el('span', 'news-fav');
    fav.append(iconEl({ title: f ? f.title : '?', url: f ? f.url : '', icon: { type: 'auto' } }, false, true));
    h.append(fav, el('span', '', f ? f.title : 'Other'));
    return h;
  }

  function showMoreNews(count = NEWS_PAGE) {
    const next = newsView.slice(newsShown, newsShown + count);
    const grouped = state.settings.newsSort === 'source';
    const nodes = [];
    next.forEach((it, i) => {
      const prev = newsView[newsShown + i - 1];
      if (grouped && (!prev || prev.feed !== it.feed)) nodes.push(newsGroupHead(it.feed));
      nodes.push(newsCard(it));
    });
    $('#newsList').append(...nodes);
    newsShown += next.length;
    // The observer only fires on changes, so keep filling while the bottom is still near.
    requestAnimationFrame(() => {
      if (newsShown < newsView.length && !$('#news').hidden
        && $('#newsMore').getBoundingClientRect().top < window.innerHeight + 800) showMoreNews();
    });
  }

  // Redraws the cards, keeping as many as were showing so the scroll position holds.
  // Everything the cards depend on; the list is only redrawn when this changes.
  let newsRenderedKey = '';
  const newsRenderKey = () => {
    const st = state.settings;
    return JSON.stringify([news.at, news.items.length, st.newsImages, st.newsNewTab, st.newsSort, st.newsPerFeed, st.newsReplaceRead,
      st.newsSort === 'source' && st.newsFillRows ? newsColumns() : 0,
      (st.newsFeeds || []).map((f) => [f.id, f.title, f.on])]);
  };

  function renderNews() {
    const keep = newsRenderedFor === news ? Math.max(newsShown, NEWS_PAGE) : NEWS_PAGE;
    newsRenderedFor = news;
    newsRenderedKey = newsRenderKey();
    newsView = buildNewsView();
    newsShown = 0;
    $('#newsList').replaceChildren();
    const feeds = activeFeeds();
    if (!feeds.length) {
      $('#newsList').append(el('p', 'news-empty', 'No news sources are turned on. Click Sources to add some.'));
    } else if (!news.items.length) {
      $('#newsList').append(el('p', 'news-empty', news.at ? "Couldn't load any articles. Check your connection, or click Sources." : 'Loading articles…'));
    } else showMoreNews(keep);
    renderReadNews();
    updateNewsStatus();
  }

  // Redraws the grid after a story is read (or put back), sliding the cards that stay into their new
  // places and fading in the ones that arrive, so you can follow what moved.
  function reflowNews() {
    const cards = () => [...document.querySelectorAll('#newsList > .news-card')];
    const before = new Map(cards().map((c) => [c.dataset.link, c.getBoundingClientRect()]));
    renderNews();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const c of cards()) {
      const r = c.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) continue;
      const old = before.get(c.dataset.link);
      if (old) {
        const dx = old.left - r.left, dy = old.top - r.top;
        if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 350, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      } else {
        c.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'ease-out' });
      }
    }
  }

  // "Read stories" at the very bottom: what you've opened, most recent first, with a way to put one back.
  function renderReadNews() {
    const box = $('#newsRead');
    const byLink = new Map(news.items.map((it) => [it.l, it]));
    const list = state.settings.newsReplaceRead ? news.read.slice().reverse().map((l) => byLink.get(l)).filter(Boolean) : [];
    box.hidden = !list.length;
    $('#newsReadCount').textContent = list.length ? `(${list.length})` : '';
    $('#newsReadList').replaceChildren(...list.map((it) => {
      const s = sourceOf(it);
      const li = el('li', 'news-read-item');
      const a = el('a', 'news-read-link');
      a.href = it.l;
      a.referrerPolicy = 'no-referrer';
      if (state.settings.newsNewTab) { a.target = '_blank'; a.rel = 'noopener'; }
      const fav = el('span', 'news-fav');
      fav.append(iconEl({ title: s.name, url: s.url, icon: { type: 'auto' } }, false, true));
      a.append(fav, el('span', 'news-read-title', it.t), el('span', 'news-read-meta', s.name + (it.d ? ' · ' + timeAgo(it.d) : '')));
      const back = el('button', 'news-btn news-read-undo', 'Mark unread');
      back.type = 'button';
      back.title = 'Put this story back in the news';
      back.addEventListener('click', () => {
        news.read = news.read.filter((l) => l !== it.l);
        saveNews();
        reflowNews();
      });
      li.append(a, back);
      return li;
    }));
  }

  function updateNewsStatus() {
    if (newsBusy) return;
    const feeds = activeFeeds();
    const bad = feeds.filter((f) => news.status[f.id] && news.status[f.id] !== 'ok').length;
    const mins = news.at ? Math.round((Date.now() - news.at) / 60000) : null;
    setNewsStatus(mins === null ? '' : `Updated ${mins < 1 ? 'just now' : mins + ' min ago'}`
      + (bad ? ` · ${bad} source${bad > 1 ? 's' : ''} couldn't load` : ''));
  }

  // Pushes the news down so that, on the first screen, only its heading and the top of the first
  // row of cards show at the bottom of the window. If the tiles already reach that far, it simply
  // follows them with a small gap.
  // The news starts so that its first row of cards sits "rise" rows above the bottom of the window.
  // A row is one card plus the gap under it, measured on the page: either half a row or 1.5 rows.
  function layoutNews() {
    const n = $('#news');
    if (!n || n.hidden) return;
    const mainBottom = $('main').getBoundingClientRect().bottom + window.scrollY;
    const card = n.querySelector('.news-card');
    const rowH = card ? card.getBoundingClientRect().height + 16 : 330;
    const rise = state.settings.newsRise === 'row15' ? 1.5 : 0.5;
    const gap = Math.max(110, Math.round(window.innerHeight - rise * rowH - mainBottom));
    n.style.setProperty('--news-gap', gap + 'px');
  }

  // Fades in the blurred background as you scroll from the shortcuts down to the news (like Brave's new tab):
  // clear at the top, fully blurred once the news heading nears the top of the window.
  function updateBgBlur() {
    const blur = $('#bgBlur');
    const n = $('#news');
    let o = 0;
    if (blur.style.backgroundImage && !n.hidden) {
      const head = n.querySelector('.news-head') || n;
      const end = Math.max(150, head.getBoundingClientRect().top + window.scrollY - 80);
      o = Math.min(1, Math.max(0, window.scrollY / end));
    }
    blur.style.opacity = String(o);
    $('#bgDockBlur').style.opacity = String(o); // the docked strip blurs along with the page
  }

  // The "News" pill at the bottom of the first screen, until you scroll.
  function updateNewsHint() {
    const n = $('#news');
    const show = state.settings.newsOn && window.scrollY < 40 && !n.hidden && $('#footerTip').hidden
      && n.getBoundingClientRect().top > window.innerHeight - 20;
    $('#newsHint').hidden = !show;
  }

  // A one-time tip for new installs pointing down at the browser's own footer under the page (the
  // extension's name and "Customize"), which the page can't see or hide. bg.js turns it on for a fresh
  // install; it goes away for good when dismissed, or on its own after a few new tabs.
  const FOOTER_TIP_KEY = 'squareone_footer_tip';
  const FOOTER_TIP_VIEWS = 5;
  function showFooterTip(on) {
    $('#footerTip').hidden = !on;
    updateNewsHint(); // the "News" pill sits in the same spot
  }
  async function setupFooterTip() {
    if (!ext) return; // opened as a plain file, there is no footer
    $('#footerTipRow').hidden = false;
    $('#footerTipOk').addEventListener('click', () => {
      showFooterTip(false);
      ext.storage.local.set({ [FOOTER_TIP_KEY]: { show: false, views: FOOTER_TIP_VIEWS } });
    });
    $('#footerTipAgain').addEventListener('click', () => {
      ext.storage.local.set({ [FOOTER_TIP_KEY]: { show: true, views: 1 } });
      $('#settings').close();
      showFooterTip(true);
    });
    let t;
    try { t = (await ext.storage.local.get(FOOTER_TIP_KEY))[FOOTER_TIP_KEY]; } catch (e) { return; }
    if (!t || !t.show) return;
    const views = (t.views || 0) + 1;
    ext.storage.local.set({ [FOOTER_TIP_KEY]: { show: views < FOOTER_TIP_VIEWS, views } });
    showFooterTip(true);
  }

  function setupNews() {
    newsObserver = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && newsShown < newsView.length) showMoreNews();
    }, { rootMargin: '800px 0px' });
    newsObserver.observe($('#newsMore'));
    let scrollQueued = false;
    window.addEventListener('scroll', () => {
      if (scrollQueued) return;
      scrollQueued = true;
      requestAnimationFrame(() => { scrollQueued = false; updateNewsHint(); updateBgBlur(); updateDock(); });
    }, { passive: true });
    window.addEventListener('resize', () => {
      layoutNews();
      updateNewsHint();
      updateBgBlur();
      // A different number of cards per row changes how rows are filled.
      if (newsRenderKey() !== newsRenderedKey) renderNews();
    });
    $('#newsReadClear').addEventListener('click', () => { news.read = []; saveNews(); renderNews(); });
    $('#newsHint').addEventListener('click', () => $('#news').scrollIntoView({ behavior: 'smooth', block: 'start' }));
    $('#newsRefresh').addEventListener('click', () => refreshNews(true));
    $('#newsEdit').addEventListener('click', () => openSettings('#feedNew'));
    // Reopening a tab that's been sitting a while: show fresh articles.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshNews(); });
  }

  // ----- news sources (settings) -----
  function feedStatusText(f) {
    const s = news.status[f.id];
    if (f.on === false) return 'Off';
    if (!s) return news.sig.includes(f.url) ? '' : 'Not loaded yet';
    if (s === 'ok') return `${news.items.filter((it) => it.feed === f.id).length} recent articles`;
    if (s === 'access') return 'Needs your permission to read this site';
    return "Couldn't load: " + s;
  }

  // The popular list: sources already in your list show as Added. Each group folds open or closed.
  // Typing in the filter box shows matches from every group instead (name, group, site or extra words;
  // every word typed has to match).
  const feedSearchText = (p) => `${p.title} ${p.group} ${hostOf(p.url)} ${p.kw}`.toLowerCase();
  function popularRow(p, have, showGroup) {
    const row = el('div', 'popular-row');
    const name = el('span', 'popular-name', p.title);
    if (showGroup) name.append(el('span', 'popular-group-tag', p.group));
    row.append(name);
    const added = have.has(p.url);
    const btn = el('button', 'btn', added ? 'Added' : 'Add');
    btn.type = 'button';
    btn.disabled = added;
    btn.addEventListener('click', () => {
      const feeds = state.settings.newsFeeds || (state.settings.newsFeeds = []);
      if (feeds.some((f) => f.url === p.url)) return;
      // Ask for the site straight from the click, while the browser still allows its prompt.
      const asked = askAccess([p.url]);
      feeds.push({ id: uid(), title: p.title, url: p.url, on: true });
      saveNow();
      renderFeedRows();
      asked.then(() => refreshNews(true));
    });
    row.append(btn);
    return row;
  }
  function renderPopularFeeds() {
    const box = $('#popularFeeds');
    if (!box) return;
    const have = new Set((state.settings.newsFeeds || []).map((f) => f.url));
    const words = ($('#popularFilter')?.value || '').toLowerCase().split(/\s+/).filter(Boolean);
    box.replaceChildren();
    if (words.length) {
      const hits = POPULAR_FEEDS.filter((p) => { const t = feedSearchText(p); return words.every((w) => t.includes(w)); });
      for (const p of hits) box.append(popularRow(p, have, true));
      if (!hits.length) {
        const none = el('p', 'hint', 'None of the popular sources match. ');
        const find = el('button', 'link-btn', 'Search Google News, Hacker News and Reddit instead');
        find.type = 'button';
        find.addEventListener('click', () => {
          $('#feedNew').value = $('#popularFilter').value.trim();
          addFeed();
        });
        none.append(find);
        box.append(none);
      }
      return;
    }
    const groups = [...new Set(POPULAR_FEEDS.map((p) => p.group))];
    for (const g of groups) {
      const det = el('details', 'popular-group');
      const list = POPULAR_FEEDS.filter((x) => x.group === g);
      const n = list.filter((p) => have.has(p.url)).length;
      const sum = el('summary', '', g);
      sum.append(el('span', 'popular-count', n ? `${n} of ${list.length} added` : `${list.length}`));
      det.append(sum);
      for (const p of list) det.append(popularRow(p, have, false));
      box.append(det);
    }
  }

  // Drag a source by its grip to move it. The order here is the order news is grouped in.
  let feedDragIdx = null;
  function setupFeedDrag(row, grip, i) {
    // Only the grip starts a drag, so the name box and buttons still work as usual.
    grip.addEventListener('pointerdown', () => { row.draggable = true; });
    row.addEventListener('dragstart', (e) => {
      feedDragIdx = i;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'news source');
      row.classList.add('dragging');
    });
    row.addEventListener('dragend', () => {
      row.draggable = false;
      feedDragIdx = null;
      row.classList.remove('dragging');
      document.querySelectorAll('.feed-row.drop-before').forEach((n) => n.classList.remove('drop-before'));
    });
    row.addEventListener('dragover', (e) => {
      if (feedDragIdx === null || feedDragIdx === i) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      row.classList.add('drop-before');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drop-before'));
    row.addEventListener('drop', (e) => {
      if (feedDragIdx === null || feedDragIdx === i) return;
      e.preventDefault();
      const feeds = state.settings.newsFeeds || [];
      const [moved] = feeds.splice(feedDragIdx, 1);
      // Once the dragged source is out, the target sits one place earlier if it was below it.
      const to = feedDragIdx < i ? i - 1 : i;
      feeds.splice(to, 0, moved);
      feedDragIdx = null;
      saveNow();
      renderFeedRows();
      renderNews();
    });
  }

  function renderFeedRows() {
    renderPopularFeeds();
    const feeds = state.settings.newsFeeds || [];
    $('#feedRows').replaceChildren(...feeds.map((f, i) => {
      const row = el('div', 'feed-row');
      const on = el('input');
      on.type = 'checkbox';
      on.checked = f.on !== false;
      on.title = 'Show this source';
      on.addEventListener('change', () => { f.on = on.checked; saveNow(); renderFeedRows(); refreshNews(); });
      const fav = el('span', 'news-fav');
      fav.append(iconEl({ title: f.title, url: f.url, icon: { type: 'auto' } }, false, true));
      const name = el('input');
      name.type = 'text';
      name.value = f.title;
      name.setAttribute('aria-label', 'Source name');
      name.addEventListener('change', () => { f.title = name.value.trim() || hostOf(f.url); saveNow(); renderNews(); });
      const info = el('div', 'feed-info');
      const st = news.status[f.id];
      info.append(el('span', 'feed-url', f.url), el('span', 'feed-state' + (st && st !== 'ok' ? ' bad' : ''), feedStatusText(f)));
      if (st === 'access') {
        const allow = el('button', 'link-btn', 'Allow');
        allow.type = 'button';
        allow.addEventListener('click', async () => { if (await askAccess([f.url])) refreshNews(true); });
        info.append(allow);
      }
      const del = el('button', 'icon-btn', '×');
      del.type = 'button';
      del.title = 'Remove this source';
      del.addEventListener('click', () => { feeds.splice(i, 1); saveNow(); renderFeedRows(); refreshNews(); });
      const grip = el('span', 'feed-grip', '⠿');
      grip.title = 'Drag to reorder';
      grip.setAttribute('aria-hidden', 'true');
      row.append(grip, on, fav, name, del, info);
      setupFeedDrag(row, grip, i);
      return row;
    }));
  }

  const googleNewsFeed = (topic) => `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&${GNEWS_LOCALE}`;

  // Shows feeds to pick from, in a container. Each entry: { name, url, ok, count, why }.
  function renderChoices(box, entries, emptyText) {
    box.replaceChildren();
    if (!entries.length) {
      if (emptyText) box.append(el('p', 'hint', emptyText));
      return;
    }
    const ul = el('ul', 'feed-choices');
    for (const c of entries) {
      const li = el('li', 'feed-choice');
      const info = c.ok ? (c.count ? `${c.count} articles` : 'no articles right now') : c.why;
      const btn = el('button', 'btn', 'Add');
      btn.type = 'button';
      btn.disabled = !c.ok || !c.count;
      btn.addEventListener('click', () => {
        const feeds = state.settings.newsFeeds || (state.settings.newsFeeds = []);
        if (feeds.some((f) => f.url === c.url)) { $('#feedAddStatus').textContent = 'That source is already in the list.'; return; }
        feeds.push({ id: uid(), title: c.name.slice(0, 80), url: c.url, on: true });
        $('#feedNew').value = '';
        box.replaceChildren();
        $('#feedAddStatus').textContent = `Added ${c.name}, with ${c.count} articles.`;
        saveNow();
        renderFeedRows();
        refreshNews(true);
      });
      li.append(el('span', 'feed-choice-name', c.name), el('span', c.ok ? 'feed-choice-info' : 'feed-choice-info bad', info), btn);
      ul.append(li);
    }
    box.append(ul);
  }

  // Reads each feed in parallel; the result says whether it worked and how many articles it has now.
  async function checkFeeds(items) {
    return Promise.all(items.map(async (c) => {
      try {
        const { text } = await fetchText(c.url, 10000);
        const feed = parseFeed(text, c.url);
        return { ...c, ok: true, count: feed.items.length };
      } catch (e) {
        return { ...c, ok: false, why: e.name === 'AbortError' ? 'took too long' : e.name === 'TypeError' ? 'needs permission' : "couldn't read it" };
      }
    }));
  }

  // A keyword search inside one site. Google News can search a single site with site:, so the results come back as a feed.
  function siteKeywordRow(host) {
    const wrap = el('div', 'site-search');
    const input = el('input');
    input.type = 'text';
    input.placeholder = `Search ${host} for…`;
    input.setAttribute('aria-label', `Search ${host} for a keyword`);
    const go = el('button', 'btn', 'Search');
    go.type = 'button';
    const results = el('div', 'site-results');
    const run = async () => {
      const kw = input.value.trim();
      if (!kw) return;
      $('#feedAddStatus').textContent = `Searching ${host} for “${kw}”…`;
      const [entry] = await checkFeeds([{ name: `${host}: ${kw}`, url: googleNewsFeed(`site:${host} ${kw}`) }]);
      $('#feedAddStatus').textContent = entry.ok ? `Results for “${kw}” on ${host}.` : `Couldn't search ${host}.`;
      renderChoices(results, [entry], `No results for “${kw}” on ${host}.`);
    };
    go.addEventListener('click', run);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    wrap.append(input, go, results);
    return wrap;
  }

  // Shows what a website has: its feeds (with article counts), then a keyword search within it.
  function showSiteOptions(host, entries) {
    const root = $('#feedChoices');
    root.replaceChildren();
    const feedsBox = el('div');
    root.append(feedsBox);
    renderChoices(feedsBox, entries, `No feeds found on ${host}. You can still search it for a keyword below.`);
    root.append(siteKeywordRow(host));
    root.hidden = false;
  }

  // Looks inside a website for its feeds: the page's own feed links, plus the usual feed addresses.
  async function offerSiteFeeds(siteUrl) {
    const say = (m) => { $('#feedAddStatus').textContent = m; };
    const page = new URL(siteUrl);
    const host = page.hostname.replace(/^www\./, '');
    // Ask first, while the click is still fresh: the page and its root.
    if (!(await askAccess([page.href, page.origin + '/']))) { say('The browser needs your permission to read that site.'); return; }
    say(`Looking for feeds on ${host}…`);
    $('#feedChoices').hidden = true;
    let html = null;
    const found = [];
    try {
      const got = await fetchText(page.href, 10000);
      try {
        const f = parseFeed(got.text, got.url); // the address was a feed itself
        found.push({ name: f.title || host, url: got.url, ok: true, count: f.items.length });
      } catch {
        html = got.text;
      }
    } catch (e) {
      say(e.name === 'AbortError' ? `${host} took too long to answer.` : `Couldn't reach ${host}.`);
      return;
    }
    const cands = new Map();
    const addCand = (u, name) => { if (u && !cands.has(u)) cands.set(u, name); };
    if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('link[rel~="alternate"][href]').forEach((l) => {
        if (!/(rss|atom)\+xml|\/xml/i.test(l.getAttribute('type') || '')) return;
        addCand(safeUrl(l.getAttribute('href'), page.href), (l.getAttribute('title') || '').trim() || host);
      });
    }
    for (const p of ['/feed', '/rss', '/feed.xml', '/rss.xml', '/index.xml', '/atom.xml']) addCand(new URL(p, page.origin).href, host);
    const known = new Set(found.map((f) => f.url));
    const toCheck = [...cands].filter(([u]) => !known.has(u)).map(([url, name]) => ({ name, url }));
    say(`Checking ${toCheck.length + found.length} possible feeds on ${host}…`);
    const checked = (await checkFeeds(toCheck)).filter((c) => c.ok);
    // Different addresses can serve the same feed; keep the first of each (same title and article count).
    const seenSig = new Set();
    const entries = [...found, ...checked].filter((c) => {
      const sig = `${c.name}|${c.count}`;
      if (seenSig.has(sig)) return false;
      seenSig.add(sig);
      return true;
    });
    say(entries.length
      ? `Found ${entries.length} feed${entries.length === 1 ? '' : 's'} on ${host}. Choose one to add, or search it for a keyword.`
      : `No feeds found on ${host}. Try a keyword search.`);
    showSiteOptions(host, entries);
  }

  // A topic lists matching feeds from a few sources, each with how many articles it has now.
  // Reddit needs the browser's permission; asked first, while the click is fresh.
  async function offerTopicFeeds(topic) {
    const say = (m) => { $('#feedAddStatus').textContent = m; };
    const root = $('#feedChoices');
    const q = encodeURIComponent(topic);
    const candidates = [
      { name: `Google News: ${topic}`, url: googleNewsFeed(topic) },
      { name: `Hacker News: ${topic}`, url: `https://hnrss.org/newest?q=${q}` },
      { name: `Reddit: ${topic}`, url: `https://www.reddit.com/search.rss?q=${q}&sort=new`, reddit: true },
    ];
    if (!(await askAccess([candidates[2].url]))) candidates.pop();
    say(`Looking for feeds about “${topic}”…`);
    root.hidden = true;
    const found = await checkFeeds(candidates.map(({ reddit, ...c }) => c));
    say(`Feeds about “${topic}”. Choose one to add.`);
    root.replaceChildren();
    renderChoices(root, found, '');
    root.hidden = !found.length;
  }

  // Works out a feed from what was typed: a feed URL, a website (finds its feed), a subreddit, or a topic.
  async function addFeed() {
    const input = $('#feedNew');
    const raw = input.value.trim();
    const say = (m) => { $('#feedAddStatus').textContent = m; };
    if (!raw) return;
    const feeds = state.settings.newsFeeds || (state.settings.newsFeeds = []);
    if (!looksLikeUrl(raw)) return offerTopicFeeds(raw);
    let url = normalizeUrl(raw);
    let title = null;
    const r = url.match(/^https:\/\/(?:www\.|old\.)?reddit\.com\/(r\/[^/?#]+)/i);
    if (r) { url = `https://www.reddit.com/${r[1]}/.rss`; title = r[1]; }
    if (!title) return offerSiteFeeds(url);
    // Ask now, while we still have the click: the site, plus its likely feed subdomains.
    // For a plain website, also its www. and feeds. hosts, where feeds often live.
    const base = new URL(url).hostname.replace(/^www\./, '');
    const guesses = title ? [url] : [url, `https://${base}/`, `https://www.${base}/`, `https://feeds.${base}/`];
    say('Looking for a feed…');
    if (!(await askAccess(guesses))) { say('The browser needs your permission to read that site.'); return; }
    try {
      let feed;
      try {
        const got = await fetchText(url);
        try {
          feed = parseFeed(got.text, got.url);
          url = got.url;
        } catch {
          // A web page: look for <link rel="alternate" type="application/rss+xml">.
          const doc = new DOMParser().parseFromString(got.text, 'text/html');
          const links = Array.from(doc.querySelectorAll('link[rel~="alternate"][href]'))
            .filter((l) => /(rss|atom)\+xml|\/xml/i.test(l.getAttribute('type') || ''))
            .map((l) => safeUrl(l.getAttribute('href'), got.url)).filter(Boolean);
          const tries = links.concat(['/feed', '/rss', '/feed.xml', '/rss.xml', '/index.xml', '/atom.xml'].map((p) => new URL(p, got.url).href));
          for (const u of tries) {
            try {
              feed = parseFeed((await fetchText(u, 8000)).text, u);
              url = u;
              break;
            } catch { /* try the next */ }
          }
          if (!feed) throw new Error("couldn't find a news feed on that site");
          if (!title) title = (doc.title || '').trim();
        }
      } catch (e) {
        throw new Error(e.name === 'TypeError' ? "couldn't reach that site" : e.name === 'AbortError' ? 'the site took too long' : e.message);
      }
      if (feeds.some((f) => f.url === url)) { say('That source is already in the list.'); return; }
      feeds.push({ id: uid(), title: (title || feed.title || hostOf(url)).slice(0, 80), url, on: true });
      input.value = '';
      say(`Added, with ${feed.items.length} articles.`);
      saveNow();
      renderFeedRows();
      refreshNews(true);
    } catch (e) {
      say("Couldn't add it: " + e.message + '.');
    }
  }

  function setupNewsSettings() {
    $('#setDocs').addEventListener('change', (e) => { state.settings.docsOn = e.target.checked; saveNow(); refreshDocs(); });
    $('#setNews').addEventListener('change', (e) => { state.settings.newsOn = e.target.checked; saveNow(); refreshNews(); });
    $('#setNewsNewTab').addEventListener('change', (e) => { state.settings.newsNewTab = e.target.checked; saveNow(); renderNews(); });
    $('#setNewsImages').addEventListener('change', (e) => { state.settings.newsImages = e.target.checked; saveNow(); renderNews(); });
    $('#setNewsBlur').addEventListener('change', (e) => { state.settings.newsBlur = e.target.checked; saveNow(); applySettings(); });
    $('#setNewsReplace').addEventListener('change', (e) => { state.settings.newsReplaceRead = e.target.checked; saveNow(); renderNews(); });
    $('#setNewsRise').addEventListener('change', (e) => { state.settings.newsRise = e.target.value; saveNow(); layoutNews(); });
    $('#setNewsSort').addEventListener('change', (e) => { state.settings.newsSort = e.target.value; $('#setNewsFill').disabled = e.target.value !== 'source'; saveNow(); renderNews(); });
    $('#setNewsFill').addEventListener('change', (e) => { state.settings.newsFillRows = e.target.checked; saveNow(); renderNews(); });
    $('#setNewsPer').addEventListener('change', (e) => { state.settings.newsPerFeed = Number(e.target.value); saveNow(); renderNews(); });
    $('#setNewsCols').addEventListener('change', (e) => { state.settings.newsCols = e.target.value; saveNow(); applySettings(); renderNews(); });
    $('#setNewsRefresh').addEventListener('change', (e) => { state.settings.newsRefresh = Number(e.target.value); saveNow(); refreshNews(); });
    $('#feedAdd').addEventListener('click', addFeed);
    $('#popularFilter').addEventListener('input', renderPopularFeeds);
    $('#feedNew').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addFeed(); } });
  }

  // ---------- categories ----------
  // Optional grouping of the tiles under headings. Categories can be named by hand, and
  // "Sort automatically" files known sites by type (and addresses on your network under Homelab).
  const OTHER = '_other'; // the group for shortcuts without a category
  const AUTO_CATS = [
    ['News', ['news.google.com', 'feedly.com', 'news.ycombinator.com', 'cnn.com', 'bbc.com', 'bbc.co.uk', 'nytimes.com', 'foxnews.com',
      'reuters.com', 'apnews.com', 'theverge.com', 'arstechnica.com', 'wsj.com', 'washingtonpost.com', 'npr.org', 'news.yahoo.com', 'inoreader.com']],
    ['Money', ['finance.yahoo.com', 'coinbase.com', 'paypal.com', 'venmo.com', 'chase.com', 'bankofamerica.com', 'wellsfargo.com',
      'capitalone.com', 'americanexpress.com', 'discover.com', 'citi.com', 'usbank.com', 'fidelity.com', 'schwab.com', 'vanguard.com',
      'robinhood.com', 'creditkarma.com', 'kraken.com', 'binance.com', 'tradingview.com', 'mint.intuit.com', 'ally.com', 'sofi.com']],
    ['Google', ['photos.google.com', 'drive.google.com', 'docs.google.com', 'sheets.google.com', 'mail.google.com', 'calendar.google.com',
      'keep.google.com', 'maps.google.com', 'google.com/maps', 'contacts.google.com', 'gemini.google.com', 'translate.google.com']],
    ['Social', ['reddit.com', 'facebook.com', 'x.com', 'twitter.com', 'instagram.com', 'tiktok.com', 'threads.net', 'bsky.app',
      'linkedin.com', 'pinterest.com', 'mastodon.social', 'discord.com', 'snapchat.com', 'tumblr.com', 'messenger.com', 'web.whatsapp.com']],
    ['Video', ['youtube.com', 'odysee.com', 'rumble.com', 'twitch.tv', 'netflix.com', 'hulu.com', 'disneyplus.com', 'plex.tv',
      'primevideo.com', 'vimeo.com', 'max.com', 'peacocktv.com', 'paramountplus.com', 'kick.com', 'spotify.com', 'music.youtube.com']],
    ['Shopping', ['amazon.com', 'walmart.com', 'costco.com', 'samsclub.com', 'ebay.com', 'woot.com', 'aliexpress.com', 'target.com',
      'bestbuy.com', 'etsy.com', 'temu.com', 'newegg.com', 'homedepot.com', 'lowes.com', 'microcenter.com', 'bhphotovideo.com', 'wayfair.com']],
    ['3D printing', ['makerworld.com', 'printables.com', 'thingiverse.com', 'thangs.com', 'cults3d.com', 'bambulab.com', 'prusa3d.com']],
    ['AI', ['chatgpt.com', 'claude.ai', 'perplexity.ai', 'copilot.microsoft.com', 'chat.mistral.ai', 'grok.com']],
    ['Homelab', ['unifi.ui.com', 'tailscale.com', 'cloudflare.com', 'glkvm.com', 'portainer.io']],
  ];
  // Most specific first, so news.google.com lands in News and photos.google.com in Google.
  const AUTO_RULES = AUTO_CATS.flatMap(([cat, pats]) => pats.map((p) => [cat, p])).sort((a, b) => b[1].length - a[1].length);

  function guessCategory(url) {
    let u;
    try { u = new URL(url); } catch { return null; }
    const host = u.hostname.replace(/^www\./, '');
    if (LOCAL_HOST.test(u.host) || /^\[/.test(u.hostname)) return 'Homelab';
    for (const [cat, pat] of AUTO_RULES) {
      const [h, ...rest] = pat.split('/');
      const path = rest.length ? '/' + rest.join('/') : '';
      if ((host === h || host.endsWith('.' + h)) && (!path || u.pathname.startsWith(path))) return cat;
    }
    return null;
  }

  function categoryByName(name, create) {
    let c = state.categories.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!c && create) { c = { id: uid(), name }; state.categories.push(c); }
    return c || null;
  }

  // Files every shortcut that has no category yet. Returns how many were sorted.
  function autoCategorize() {
    const valid = new Set(state.categories.map((c) => c.id));
    let n = 0;
    for (const sc of state.shortcuts) {
      // Skip anything already filed, including shortcuts you put in Other yourself.
      if (sc.cat === OTHER || (sc.cat && valid.has(sc.cat))) continue;
      const name = guessCategory(sc.url);
      if (!name) continue;
      sc.cat = categoryByName(name, true).id;
      n++;
    }
    return n;
  }

  // ---------- grid ----------
  let dragIdx = null;

  const grouped = () => !!state.settings.groupTiles;
  const catOf = (sc) => (sc.cat && state.categories.some((c) => c.id === sc.cat) ? sc.cat : OTHER);
  const isOpen = (id) => state.settings.groupMode !== 'click' || (state.settings.catOpen || []).includes(id);

  function renderGrid() {
    const grid = $('#grid');
    grid.classList.toggle('grouped', grouped());
    if (!grouped()) {
      grid.replaceChildren(...state.shortcuts.map(tileEl), addTileEl());
    } else {
      // Each section is its own grid with the same columns, so tiles line up from section to section.
      const groups = [...state.categories.map((c) => ({ id: c.id, name: c.name })), { id: OTHER, name: 'Other' }]
        .map((g) => ({ ...g, items: state.shortcuts.map((sc, i) => [sc, i]).filter(([sc]) => catOf(sc) === g.id) }))
      // An empty Other section only appears while dragging, so a tile can be dropped there.
      const ghost = (g) => g.id === OTHER && !g.items.length && state.categories.length;
      const lastReal = groups.filter((g) => !ghost(g)).pop();
      grid.replaceChildren(...groups.map((g) => {
        const sec = sectionEl(g, g === lastReal);
        if (ghost(g)) sec.classList.add('ghost');
        return sec;
      }));
    }
    layoutNews(); // more or fewer rows of tiles moves where the news starts
    if (openFolderId) renderFolder(); // a group's panel shows the same tiles
  }

  function sectionEl(g, last) {
    const open = isOpen(g.id);
    const sec = el('section', 'cat' + (open ? '' : ' closed'));
    sec.dataset.cat = g.id;
    const head = el('div', 'cat-head');
    const toggle = el('button', 'cat-toggle');
    toggle.type = 'button';
    if (state.settings.groupMode === 'click') {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.append(el('span', 'cat-chev', '›'));
      toggle.addEventListener('click', () => {
        const list = new Set(state.settings.catOpen || []);
        if (list.has(g.id)) list.delete(g.id); else list.add(g.id);
        state.settings.catOpen = [...list];
        saveNow();
        renderGrid();
      });
    } else toggle.disabled = true;
    toggle.append(el('span', 'cat-name', g.name), el('span', 'cat-count', String(g.items.length)));
    const plus = el('button', 'cat-add', '+');
    plus.type = 'button';
    plus.title = `Add a shortcut to ${g.name}`;
    plus.addEventListener('click', () => openEditor(null, { cat: g.id === OTHER ? undefined : g.id }));
    head.append(toggle, el('span', 'cat-line'), plus);
    // Dropping a tile on a heading (even a closed one) moves it into that category.
    dropTarget(head, () => moveShortcut(dragIdx, lastIndexIn(g.id) + 1, g.id));

    const body = el('div', 'cat-grid');
    body.append(head);
    // Dropped on empty space in a section (not on a tile): add it to the end of that section.
    body.addEventListener('dragover', (e) => {
      if (dragIdx === null) return;
      e.preventDefault();
      // Tiles and the heading show their own marker.
      sec.classList.toggle('drop-into', !e.target.closest('.tile, .cat-head, .cat-empty'));
    });
    body.addEventListener('dragleave', (e) => { if (!body.contains(e.relatedTarget)) sec.classList.remove('drop-into'); });
    body.addEventListener('drop', (e) => {
      if (dragIdx === null) return;
      e.preventDefault();
      sec.classList.remove('drop-into');
      moveShortcut(dragIdx, lastIndexIn(g.id) + 1, g.id);
    });
    if (open) {
      body.append(...g.items.map(([sc, i]) => tileEl(sc, i)));
      if (last) body.append(addTileEl(g.id));
      else if (!g.items.length) {
        const hint = el('div', 'cat-empty', 'Drag shortcuts here');
        dropTarget(hint, () => moveShortcut(dragIdx, state.shortcuts.length, g.id));
        body.append(hint);
      }
    }
    sec.append(body);
    return sec;
  }

  function lastIndexIn(catId) {
    let last = -1;
    state.shortcuts.forEach((sc, i) => { if (catOf(sc) === catId) last = i; });
    return last === -1 ? state.shortcuts.length - 1 : last;
  }

  function dropTarget(node, onDrop) {
    node.addEventListener('dragover', (e) => {
      if (dragIdx === null) return;
      e.preventDefault();
      clearDropMarks(node);
      node.classList.add('drop-before');
    });
    node.addEventListener('drop', (e) => {
      if (dragIdx === null) return;
      e.preventDefault();
      e.stopPropagation();
      onDrop();
    });
  }

  // A shortcut's tile: its link, icon, name and ⋯ edit button. Used on the page and in a group's panel.
  function tileBase(s, onEdit) {
    const a = el('a', 'tile');
    a.href = s.url;
    a.title = `${s.title || hostOf(s.url)}\n${s.url}`;
    if (state.settings.newTab) { a.target = '_blank'; a.rel = 'noopener'; }
    a.draggable = true;
    // "Reuse open tab": a plain click switches to a tab already on this site, or opens it here if none is.
    // Modified clicks (new tab, new window) and middle-clicks keep the normal link behaviour.
    if (s.reuse && ext) {
      a.addEventListener('click', (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        chrome.runtime.sendMessage({ type: 'focus-open-tab', url: s.url, closeSelf: !!s.closeSelf }).then((r) => {
          if (r && r.found) return;
          if (state.settings.newTab) window.open(s.url, '_blank', 'noopener');
          else location.href = s.url;
        }).catch(() => { location.href = s.url; });
      });
    }

    const box = el('div', 'box');
    box.append(iconEl(s));
    const more = el('button', 'more', '⋯');
    more.type = 'button';
    more.title = 'Edit';
    more.setAttribute('aria-label', `Edit ${s.title || hostOf(s.url)}`);
    more.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onEdit(); });
    a.append(box, el('span', 'label', s.title || hostOf(s.url)), more);
    return a;
  }

  // A group's tile: up to four of its icons in a 2×2 grid. A click opens its panel.
  function folderTileEl(f) {
    const a = el('a', 'tile folder');
    a.href = '#';
    a.draggable = true;
    a.title = `${f.title} (${f.items.length} shortcuts)`;
    a.setAttribute('aria-haspopup', 'dialog');
    a.dataset.folder = f.id;
    const box = el('div', 'box folder-box');
    for (const it of f.items.slice(0, 4)) {
      const mini = el('span', 'mini');
      mini.append(iconEl(it));
      box.append(mini);
    }
    a.append(box, el('span', 'label', f.title));
    a.addEventListener('click', (e) => { e.preventDefault(); openFolder(f.id, { from: box }); });
    return a;
  }

  function tileEl(s, idx) {
    const a = s.folder ? folderTileEl(s) : tileBase(s, () => openEditor(idx));
    a.addEventListener('dragstart', (e) => {
      dragIdx = idx;
      a.classList.add('dragging');
      document.body.classList.add('tile-dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    a.addEventListener('dragend', () => { dragIdx = null; clearMerge(); document.body.classList.remove('tile-dragging'); clearDropMarks(); });
    tileDropTarget(a, s, idx);
    return a;
  }

  // Dropped near a tile's edge, the dragged tile goes before it (and joins its section). Held over the
  // middle of its icon for a moment, the tile grows and a drop there puts the two in a group (or adds the
  // dragged tile to the group, if it is one). Groups don't go inside groups.
  const MERGE_HOLD_MS = 350;
  let mergeNode = null;
  let mergeTimer = null;
  function clearMerge() {
    clearTimeout(mergeTimer);
    mergeTimer = null;
    if (mergeNode) mergeNode.classList.remove('drop-merge');
    mergeNode = null;
  }
  function overIconMiddle(a, e) {
    const r = a.querySelector('.box').getBoundingClientRect();
    const mx = r.width * 0.2;
    const my = r.height * 0.2;
    return e.clientX > r.left + mx && e.clientX < r.right - mx && e.clientY > r.top + my && e.clientY < r.bottom - my;
  }
  function tileDropTarget(a, s, idx) {
    a.addEventListener('dragover', (e) => {
      if (dragIdx === null) return;
      e.preventDefault();
      const dragged = state.shortcuts[dragIdx];
      if (dragIdx !== idx && dragged && !dragged.folder && overIconMiddle(a, e)) {
        if (mergeNode !== a) {
          clearMerge();
          clearDropMarks(a);
          a.classList.remove('drop-before');
          mergeNode = a;
          mergeTimer = setTimeout(() => a.classList.add('drop-merge'), MERGE_HOLD_MS);
        }
        return;
      }
      if (mergeNode === a) clearMerge();
      clearDropMarks(a);
      a.classList.add('drop-before');
    });
    a.addEventListener('dragleave', (e) => {
      if (a.contains(e.relatedTarget)) return;
      if (mergeNode === a) clearMerge();
      a.classList.remove('drop-before');
    });
    a.addEventListener('drop', (e) => {
      if (dragIdx === null) return;
      e.preventDefault();
      e.stopPropagation();
      const merge = a.classList.contains('drop-merge');
      clearMerge();
      if (merge) mergeShortcuts(dragIdx, idx);
      else moveShortcut(dragIdx, idx, grouped() ? catOf(s) : undefined);
    });
  }

  // Puts the shortcut at `from` into the tile at `to`: a new group of the two, or the end of an existing group.
  // A new group opens straight away with its name selected, so you can name it.
  function mergeShortcuts(from, to) {
    const { cat, ...item } = state.shortcuts[from];
    const target = state.shortcuts[to];
    let created = null;
    if (target.folder) target.items.push(item);
    else {
      const { cat: targetCat, ...first } = target;
      created = { id: uid(), title: 'Folder', folder: true, items: [first, item], ...(targetCat ? { cat: targetCat } : {}) };
      state.shortcuts[to] = created;
    }
    state.shortcuts.splice(from, 1);
    saveNow();
    dragIdx = null; // the dragged tile is redrawn, so its dragend may never fire
    document.body.classList.remove('tile-dragging');
    renderGrid();
    if (created) openFolder(created.id, { rename: true, from: document.querySelector(`#grid [data-folder="${created.id}"] .box`) });
  }

  // ---------- groups: the panel ----------
  // A group opens as a panel over the page with its tiles at full size. Its name is editable at the top;
  // tiles can be dragged to reorder them, or out of the panel onto the page to take them out of the group.
  // A group left with one tile turns back into that tile.
  let openFolderId = null;
  let dragInner = null; // { f, i }: a tile being dragged inside the open panel

  const folderById = (id) => state.shortcuts.find((x) => x.folder && x.id === id) || null;

  function openFolder(id, { rename = false, from = null } = {}) {
    openFolderId = id;
    const panel = $('#folderPanel');
    renderFolder();
    if (!folderById(id)) return;
    panel.classList.remove('anchored', 'closing', 'caret-up', 'caret-down');
    panel.style.left = panel.style.top = panel.style.transformOrigin = panel.style.clipPath = '';
    panel.showModal();
    if (from) placeFolderPanel(panel, from.getBoundingClientRect());
    if (rename) $('#folderName').select();
    else ($('#folderGrid .tile') || $('#folderName')).focus();
  }

  // Put the panel next to the group's tile: centered on it across, just below it (above when there's
  // no room below), kept 32px inside the window (not counting the scrollbar). Its position is in page
  // coordinates, so it scrolls along with the tile. It grows out of the tile.
  const CARET_H = 10;
  let caretX = 0; // the tile's middle, across the panel

  function placeFolderPanel(panel, r) {
    const pad = 32, gap = 4;
    panel.classList.add('anchored', 'caret-up'); // measured with the caret's strip (same size either side)
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(pad, Math.min(left, vw - w - pad));
    let top = r.bottom + gap; // below the tile, pointing up at it
    if (top + h > vh - pad) {
      panel.classList.remove('caret-up');
      if (r.top - gap - h >= pad) { top = r.top - gap - h; panel.classList.add('caret-down'); }
      else top = Math.max(pad, vh - panel.offsetHeight - pad); // fits neither way: over the tile, no point
    }
    caretX = Math.max(40, Math.min(w - 40, r.left + r.width / 2 - left));
    shapeFolderPanel(panel);
    panel.style.left = `${Math.round(left + window.scrollX)}px`;
    panel.style.top = `${Math.round(top + window.scrollY)}px`;
    panel.style.transformOrigin = `${Math.round(r.left + r.width / 2 - left)}px ${Math.round(r.top + r.height / 2 - top)}px`;
  }

  // The panel's outline: a rounded box with a soft bump toward the tile (or a plain rounded box).
  function shapeFolderPanel(panel) {
    const up = panel.classList.contains('caret-up'), down = panel.classList.contains('caret-down');
    if (!up && !down) { panel.style.clipPath = ''; return; }
    const W = panel.offsetWidth, H = panel.offsetHeight, R = 24, c = CARET_H;
    const y0 = up ? c : 0, y1 = down ? H - c : H; // the box itself, without the strip
    const x = caretX, half = 17;
    // The bump: flat-footed where it meets the edge, rounded at the tip.
    const bump = (yEdge, yTip, dir) => dir > 0
      ? `L ${x - half} ${yEdge} C ${x - 7} ${yEdge} ${x - 5} ${yTip} ${x} ${yTip} C ${x + 5} ${yTip} ${x + 7} ${yEdge} ${x + half} ${yEdge} `
      : `L ${x + half} ${yEdge} C ${x + 7} ${yEdge} ${x + 5} ${yTip} ${x} ${yTip} C ${x - 5} ${yTip} ${x - 7} ${yEdge} ${x - half} ${yEdge} `;
    const d = `M ${R} ${y0} ` + (up ? bump(y0, 0, 1) : '') +
      `L ${W - R} ${y0} A ${R} ${R} 0 0 1 ${W} ${y0 + R} L ${W} ${y1 - R} A ${R} ${R} 0 0 1 ${W - R} ${y1} ` +
      (down ? bump(y1, H, -1) : '') +
      `L ${R} ${y1} A ${R} ${R} 0 0 1 0 ${y1 - R} L 0 ${y0 + R} A ${R} ${R} 0 0 1 ${R} ${y0} Z`;
    panel.style.clipPath = `path('${d}')`;
  }

  // Close with the panel shrinking back into its tile.
  function closeFolder() {
    const panel = $('#folderPanel');
    if (!panel.open || panel.classList.contains('closing')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { panel.close(); return; }
    panel.classList.add('closing');
    let done = false;
    const onEnd = (e) => { if (e.target === panel && e.animationName === 'folder-close') finish(); };
    const finish = () => {
      if (done) return;
      done = true;
      panel.removeEventListener('animationend', onEnd);
      panel.classList.remove('closing');
      if (panel.open) panel.close();
    };
    panel.addEventListener('animationend', onEnd);
    setTimeout(finish, 300);
  }

  function renderFolder() {
    const f = folderById(openFolderId);
    const panel = $('#folderPanel');
    if (!f) { if (panel.open) panel.close(); return; }
    if (document.activeElement !== $('#folderName')) $('#folderName').value = f.title;
    const grid = $('#folderGrid');
    grid.style.setProperty('--fcols', Math.max(2, Math.min(4, f.items.length)));
    grid.replaceChildren(...f.items.map((it, i) => folderItemEl(f, it, i)));
  }

  function folderItemEl(f, it, i) {
    const a = tileBase(it, () => openEditor(i, undefined, f.items));
    a.addEventListener('dragstart', (e) => {
      dragInner = { f, i };
      a.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    a.addEventListener('dragend', () => { dragInner = null; a.classList.remove('dragging'); clearFolderMarks(); });
    a.addEventListener('dragover', (e) => {
      if (!dragInner) return;
      e.preventDefault();
      e.stopPropagation();
      clearFolderMarks();
      a.classList.add('drop-before');
    });
    a.addEventListener('drop', (e) => {
      if (!dragInner) return;
      e.preventDefault();
      e.stopPropagation();
      moveInFolder(dragInner.f, dragInner.i, i);
    });
    return a;
  }

  function clearFolderMarks() {
    $('#folderPanel').classList.remove('drag-out');
    $('#folderGrid').querySelectorAll('.drop-before').forEach((n) => n.classList.remove('drop-before'));
  }

  function moveInFolder(f, from, to) {
    dragInner = null;
    clearFolderMarks();
    if (from === to || from + 1 === to) return;
    const [item] = f.items.splice(from, 1);
    f.items.splice(from < to ? to - 1 : to, 0, item);
    saveNow();
    renderGrid();
    renderFolder();
  }

  // Takes tile `i` out of group `f`, placing it right after the group (in the group's category).
  function takeOutOfFolder(f, i) {
    dragInner = null;
    clearFolderMarks();
    const [item] = f.items.splice(i, 1);
    if (f.cat) item.cat = f.cat;
    state.shortcuts.splice(state.shortcuts.indexOf(f) + 1, 0, item);
    tidyFolder(f);
    saveNow();
    renderGrid();
    renderFolder();
  }

  // A group with one tile left becomes that tile (in the group's place and category); an empty one goes.
  function tidyFolder(f) {
    const at = state.shortcuts.indexOf(f);
    if (at < 0 || f.items.length > 1) return;
    if (f.items.length === 1) state.shortcuts[at] = { ...f.items[0], ...(f.cat ? { cat: f.cat } : {}) };
    else state.shortcuts.splice(at, 1);
  }

  function setupFolders() {
    const panel = $('#folderPanel');
    const grid = $('#folderGrid');
    const outside = (e) => {
      const r = panel.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    $('#folderName').addEventListener('input', () => {
      const f = folderById(openFolderId);
      if (!f) return;
      f.title = $('#folderName').value.trim() || 'Folder';
      saveSoon();
      renderGrid();
    });
    $('#folderName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#folderName').blur(); } });
    $('#folderName').addEventListener('blur', () => { $('#folderName').value = (folderById(openFolderId) || {}).title || ''; });
    // Empty space in the panel: to the end of the group.
    grid.addEventListener('dragover', (e) => { if (dragInner) { e.preventDefault(); clearFolderMarks(); } });
    grid.addEventListener('drop', (e) => {
      if (!dragInner) return;
      e.preventDefault();
      moveInFolder(dragInner.f, dragInner.i, dragInner.f.items.length);
    });
    // Outside the panel (over the dimmed page): out of the group.
    panel.addEventListener('dragover', (e) => {
      if (!dragInner) return;
      e.preventDefault();
      panel.classList.toggle('drag-out', e.target === panel && outside(e));
    });
    panel.addEventListener('dragleave', (e) => { if (!e.relatedTarget) panel.classList.remove('drag-out'); });
    panel.addEventListener('drop', (e) => {
      if (!dragInner) return;
      e.preventDefault();
      if (e.target === panel && outside(e)) takeOutOfFolder(dragInner.f, dragInner.i);
      else moveInFolder(dragInner.f, dragInner.i, dragInner.f.items.length);
    });
    panel.addEventListener('close', () => { openFolderId = null; dragInner = null; clearFolderMarks(); panel.classList.remove('closing'); });
    panel.addEventListener('cancel', (e) => { e.preventDefault(); closeFolder(); }); // Escape
    // Scrolling the group's tile up under the docked clock/search (or off the top of the window when
    // nothing is docked) closes the panel, so it never hangs over the dock.
    window.addEventListener('scroll', () => {
      if (!panel.open || !openFolderId || panel.classList.contains('closing')) return;
      const tile = document.querySelector(`#grid [data-folder="${openFolderId}"] .box`);
      if (!tile) return;
      let limit = 0;
      if (state.settings.dockTop) limit = Math.max($('header.top').getBoundingClientRect().bottom, $('#searchBox').getBoundingClientRect().bottom);
      if (tile.getBoundingClientRect().top < limit) closeFolder();
    }, { passive: true });
    // Tiles added or taken out change the panel's size: redraw its outline to match.
    new ResizeObserver(() => { if (panel.open) shapeFolderPanel(panel); }).observe(panel);
  }

  function addTileEl(catId) {
    const a = el('a', 'tile add');
    a.href = '#';
    a.title = 'Add a shortcut';
    const box = el('div', 'box', '+');
    a.append(box, el('span', 'label', 'Add'));
    // The general Add tile picks the category from the address; a heading's + files it there.
    a.addEventListener('click', (e) => { e.preventDefault(); openEditor(null); });
    dropTarget(a, () => moveShortcut(dragIdx, state.shortcuts.length, grouped() ? (catId || OTHER) : undefined));
    return a;
  }

  function clearDropMarks(except) {
    document.querySelectorAll('.drop-before').forEach((n) => { if (n !== except) n.classList.remove('drop-before'); });
    document.querySelectorAll('.drop-into').forEach((n) => { if (!except || !n.contains(except)) n.classList.remove('drop-into'); });
    document.querySelectorAll('.dragging').forEach((n) => { if (dragIdx === null) n.classList.remove('dragging'); });
    $('#grid').classList.remove('drop-new');
  }

  // Insert the dragged item before position `to`, optionally filing it under category `cat`.
  function moveShortcut(from, to, cat) {
    const item = state.shortcuts[from];
    const recat = cat !== undefined && catOf(item) !== cat;
    // A drag is your decision: it's kept even for Other (stored as OTHER, so "Sort automatically" leaves it).
    if (recat) item.cat = cat;
    if (!recat && (from === to || from + 1 === to)) { clearDropMarks(); return; }
    state.shortcuts.splice(from, 1);
    state.shortcuts.splice(from < to ? to - 1 : to, 0, item);
    saveNow();
    // The dragged tile is redrawn, so its dragend may never fire: finish the drag here.
    dragIdx = null;
    document.body.classList.remove('tile-dragging');
    renderGrid();
  }

  // Dropping a link (e.g. from the address bar) onto the grid adds it.
  function setupExternalDrop() {
    const grid = $('#grid');
    grid.addEventListener('dragover', (e) => {
      if (dragIdx !== null) return;
      const types = Array.from(e.dataTransfer.types);
      if (types.includes('text/uri-list') || types.includes('text/plain')) {
        e.preventDefault();
        grid.classList.add('drop-new');
      }
    });
    grid.addEventListener('dragleave', (e) => { if (!grid.contains(e.relatedTarget)) grid.classList.remove('drop-new'); });
    grid.addEventListener('drop', (e) => {
      if (dragIdx !== null) return;
      e.preventDefault();
      grid.classList.remove('drop-new');
      const raw = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '')
        .split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
      if (raw && looksLikeUrl(raw)) openEditor(null, { url: normalizeUrl(raw) });
    });
  }

  // ---------- editor ----------
  let editIdx = null;
  let editList = null; // the page's shortcuts, or a group's tiles
  let draft = null;

  function openEditor(idx, prefill, list = state.shortcuts) {
    editIdx = idx;
    editList = list;
    const src = idx == null ? { title: '', url: '', icon: { type: 'auto' }, ...prefill } : list[idx];
    draft = JSON.parse(JSON.stringify(src));
    $('#editorTitle').textContent = idx == null ? 'Add shortcut' : prefill && prefill.copy ? 'Edit the copy' : 'Edit shortcut';
    $('#edTitle').value = draft.title || '';
    $('#edUrl').value = draft.url || '';
    const type = (draft.icon && draft.icon.type) || 'auto';
    document.querySelector(`input[name="edIcon"][value="${type}"]`).checked = true;
    $('#edColor').value = (draft.icon && draft.icon.color) || colorFor(draft.title || draft.url);
    $('#edImgUrl').value = draft.icon && draft.icon.src && !draft.icon.src.startsWith('data:') ? draft.icon.src : '';
    $('#edDelete').hidden = idx == null;
    $('#edDuplicate').hidden = idx == null;
    $('#edReuse').checked = !!draft.reuse;
    $('#edCloseSelf').checked = !!draft.closeSelf;
    $('#edCloseSelfWrap').hidden = !draft.reuse;
    fillCategorySelect(draft.cat);
    edCatTouched = idx != null || !!draft.cat;
    $('#edFind').hidden = true;
    $('#edFindQ').value = '';
    $('#edFindResults').replaceChildren();
    $('#edFindStatus').textContent = '';
    syncEditor();
    $('#editor').showModal();
    (draft.url ? $('#edTitle') : $('#edUrl')).focus();
  }

  // Category picker (shown when tiles are grouped). For a new shortcut it follows the address
  // (e.g. reddit.com -> Social) until you pick one yourself.
  let edCatTouched = false;
  function fillCategorySelect(cat) {
    $('#edCatWrap').hidden = !grouped() || editList !== state.shortcuts; // a group's tiles go where the group is
    const sel = $('#edCat');
    const opt = (v, t) => { const o = el('option', '', t); o.value = v; return o; };
    sel.replaceChildren(...state.categories.map((c) => opt(c.id, c.name)), opt('', 'Other (no category)'), opt('_new', 'New category…'));
    sel.value = cat && state.categories.some((c) => c.id === cat) ? cat : '';
  }

  function guessEditorCategory() {
    if (edCatTouched || !grouped() || !draft.url) return;
    const name = guessCategory(draft.url);
    const c = name && categoryByName(name, false);
    const sel = $('#edCat');
    sel.querySelectorAll('option[value^="new:"]').forEach((o) => o.remove());
    if (name && !c) {
      // A category it would suggest that doesn't exist yet: offer it, created on save.
      const o = el('option', '', `${name} (new)`);
      o.value = 'new:' + name;
      sel.insertBefore(o, sel.querySelector('option[value=""]'));
    }
    sel.value = c ? c.id : name ? 'new:' + name : '';
  }

  function syncEditor() {
    const type = document.querySelector('input[name="edIcon"]:checked').value;
    const urlChanged = normalizeUrl($('#edUrl').value) !== draft.url;
    draft.title = $('#edTitle').value.trim();
    draft.url = normalizeUrl($('#edUrl').value);
    if (urlChanged) { delete draft.iconCache; guessEditorCategory(); }
    draft.icon = { ...(draft.icon || {}), type };
    if (type === 'letter') draft.icon.color = $('#edColor').value;
    $('#edLetterOpts').hidden = type !== 'letter';
    $('#edImageOpts').hidden = type !== 'image';
    renderPreview();
  }

  let previewTimer = null;
  function renderPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      const wrap = el('div', 'tile');
      const box = el('div', 'box');
      box.append(draft.url ? iconEl(draft, false) : letterEl(draft));
      wrap.append(box, el('span', 'label', draft.title || (draft.url ? hostOf(draft.url) : 'Preview')));
      $('#edPreview').replaceChildren(wrap);
      updateEditorCopyRow();
    }, 250);
  }

  function setupEditor() {
    const form = $('#editorForm');
    // "Then close Square One" only means something once the tile reuses an open tab.
    $('#edReuse').addEventListener('change', () => { $('#edCloseSelfWrap').hidden = !$('#edReuse').checked; });
    ['#edTitle', '#edUrl', '#edColor'].forEach((s) => $(s).addEventListener('input', syncEditor));
    form.querySelectorAll('input[name="edIcon"]').forEach((r) => r.addEventListener('change', syncEditor));
    $('#edImgUrl').addEventListener('change', () => {
      const v = $('#edImgUrl').value.trim();
      if (v) { draft.icon = { type: 'image', src: normalizeUrl(v) }; renderPreview(); }
    });
    $('#edUpload').addEventListener('click', () => $('#edFile').click());
    $('#edCat').addEventListener('change', () => {
      edCatTouched = true;
      if ($('#edCat').value !== '_new') return;
      const name = (prompt('Name for the new category:') || '').trim();
      if (!name) { $('#edCat').value = ''; return; }
      const c = categoryByName(name, true);
      saveNow();
      fillCategorySelect(c.id);
    });
    $('#edFindOpen').addEventListener('click', () => {
      syncEditor();
      $('#edFind').hidden = false;
      if (!$('#edFindQ').value) $('#edFindQ').value = defaultIconQuery();
      $('#edFindQ').focus();
      runIconSearch();
    });
    $('#edFindGo').addEventListener('click', runIconSearch);
    setupEditorCopy();
    $('#edFindQ').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runIconSearch(); } // don't submit the editor
    });
    $('#edFile').addEventListener('change', async () => {
      const file = $('#edFile').files[0];
      $('#edFile').value = '';
      if (!file) return;
      try {
        draft.icon = { type: 'image', src: await readImage(file, 192, 'image/png') };
        $('#edImgUrl').value = '';
        renderPreview();
      } catch (e) { alert('Could not read that image.'); }
    });
    $('#edDelete').addEventListener('click', () => {
      if (editIdx == null) return;
      editList.splice(editIdx, 1);
      const f = state.shortcuts.find((x) => x.folder && x.items === editList);
      if (f) tidyFolder(f);
      saveNow();
      renderGrid();
      $('#editor').close();
    });
    // Duplicate: a copy of the saved tile goes right after it (in the page or in its group), and the
    // editor moves on to the copy so it can be changed. Unsaved edits to the original are dropped.
    $('#edDuplicate').addEventListener('click', () => {
      if (editIdx == null) return;
      const copy = { ...JSON.parse(JSON.stringify(editList[editIdx])), id: uid() };
      const list = editList, at = editIdx + 1;
      list.splice(at, 0, copy);
      saveNow();
      renderGrid();
      $('#editor').close();
      openEditor(at, { copy: true }, list);
    });
    // Enter in a text field saves. Without this, the browser submits with the first submit button in the
    // form, which is Cancel, so Enter used to throw the edit away.
    form.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key !== 'Enter' || e.isComposing || t.tagName !== 'INPUT' || t.id === 'edFindQ') return;
      if (['radio', 'checkbox', 'file', 'color', 'button'].includes(t.type)) return;
      e.preventDefault();
      form.requestSubmit($('#editorForm button[value="save"]'));
    });
    form.addEventListener('submit', (e) => {
      if (!e.submitter || e.submitter.value !== 'save') return;
      syncEditor();
      if (!draft.url) { e.preventDefault(); $('#edUrl').focus(); return; }
      if (draft.icon.type === 'image' && !draft.icon.src && !draft.icon.remote && !draft.icon.localOnly) draft.icon = { type: 'auto' };
      if (draft.icon.type !== 'image') delete draft.icon.src;
      if (!draft.title) draft.title = hostOf(draft.url);
      if (grouped() && editList === state.shortcuts) {
        let cat = $('#edCat').value;
        if (cat.startsWith('new:')) cat = categoryByName(cat.slice(4), true).id;
        draft.cat = cat && cat !== '_new' ? cat : OTHER; // choosing Other is a choice too
      }
      if ($('#edReuse').checked) draft.reuse = true; else delete draft.reuse;
      if ($('#edReuse').checked && $('#edCloseSelf').checked) draft.closeSelf = true; else delete draft.closeSelf;
      if (editIdx == null) state.shortcuts.push({ id: uid(), ...draft });
      else editList[editIdx] = draft;
      saveNow();
      renderGrid();
    });
  }

  // ---------- icon search (editor) ----------
  // Free icon collections served by jsDelivr (with CORS), searched by name in the browser.
  const DASH = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons';
  const SELFHST = 'https://cdn.jsdelivr.net/gh/selfhst/icons';
  const SIMPLE = 'https://cdn.jsdelivr.net/npm/simple-icons@latest';
  const SOURCE_NAMES = {
    site: ['Site', "The website's own icon"],
    commons: ['Commons', 'Wikimedia Commons'],
    dash: ['Dashboard', 'Dashboard Icons'],
    selfhst: ['selfh.st', 'selfh.st icons'],
    simple: ['Simple', 'Simple Icons (brand color)'],
  };
  let iconIndexPromise = null;
  let findToken = 0;

  async function getJson(url) {
    try {
      const r = await fetch(url, { credentials: 'omit' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }

  // Downloads the three name lists once per page and flattens them into one searchable list.
  function loadIconIndex() {
    if (iconIndexPromise) return iconIndexPromise;
    iconIndexPromise = (async () => {
      const [tree, meta, self, simple] = await Promise.all([
        getJson(DASH + '/tree.json'), getJson(DASH + '/metadata.json'),
        getJson(SELFHST + '/index.json'), getJson(SIMPLE + '/data/simple-icons.json'),
      ]);
      const list = [];
      if (tree && Array.isArray(tree.png)) {
        for (const f of tree.png) {
          const n = f.replace(/\.png$/, '');
          const m = meta && meta[n.replace(/-(dark|light)$/, '')];
          list.push({ src: 'dash', label: n, keys: [n, ...((m && m.aliases) || [])], url: `${DASH}/png/${n}.png` });
        }
      }
      if (Array.isArray(self)) {
        for (const e of self) {
          if (!e || e.PNG !== 'Yes' || !e.Reference) continue;
          list.push({ src: 'selfhst', label: e.Name, keys: [e.Name, e.Reference], url: `${SELFHST}/png/${e.Reference}.png` });
        }
      }
      if (Array.isArray(simple)) {
        for (const e of simple) {
          if (!e || !e.slug) continue;
          const aka = (e.aliases && e.aliases.aka) || [];
          list.push({ src: 'simple', label: e.title, keys: [e.title, e.slug, ...aka], url: `https://cdn.simpleicons.org/${e.slug}` });
        }
      }
      const failed = [tree, self, simple].filter((x) => !x).length;
      if (!list.length) iconIndexPromise = null; // offline: try again next time
      return { list, failed };
    })();
    return iconIndexPromise;
  }

  const normKey = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');

  function searchIcons(list, q) {
    const nq = normKey(q);
    if (!nq) return [];
    const scored = [];
    for (const it of list) {
      let best = 9;
      for (const k of it.keys) {
        const nk = normKey(k);
        if (!nk) continue;
        const sc = nk === nq ? 0 : nk.startsWith(nq) ? 1 : nk.includes(nq) ? 2 : (nk.length >= 4 && nq.includes(nk)) ? 3 : 9;
        if (sc < best) best = sc;
      }
      if (best < 9) scored.push([best, it]);
    }
    scored.sort((a, b) => a[0] - b[0] || a[1].label.length - b[1].label.length);
    return scored.slice(0, 40).map((x) => x[1]);
  }

  // Icons straight from the shortcut's website, via a few favicon services.
  function siteIconResults(url) {
    const o = originOf(url);
    if (!o) return [];
    const host = new URL(o).hostname;
    const out = [{ src: 'site', label: 'apple-touch-icon', url: o + '/apple-touch-icon.png' }];
    if (!LOCAL_HOST.test(host)) {
      out.push({ src: 'site', label: 'icon.horse', url: `https://icon.horse/icon/${host}` });
      out.push({ src: 'site', label: 'Google favicon service', url: `https://www.google.com/s2/favicons?domain=${host}&sz=256` });
    }
    if (ext && ext.runtime && ext.runtime.getURL) {
      out.push({ src: 'site', label: "browser's saved favicon", url: ext.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(url) + '&size=64' });
    }
    return out;
  }

  function defaultIconQuery() {
    if (draft.title) return draft.title;
    const h = draft.url ? hostOf(draft.url) : '';
    return h.split('.').length > 1 ? h.split('.').slice(-2, -1)[0] : h;
  }

  // Wikimedia Commons is a free image library with a search that allows browser requests. It has logos,
  // symbols and pictures, so a term like "red flag" finds far more than the icon collections do.
  async function searchCommons(q) {
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&generator=search'
      + `&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap|drawing')}&gsrnamespace=6&gsrlimit=30`
      + '&prop=imageinfo&iiprop=url&iiurlwidth=128&format=json&origin=*';
    const data = await getJson(url);
    const pages = data && data.query && data.query.pages ? Object.values(data.query.pages) : [];
    return pages
      .filter((p) => p.imageinfo && p.imageinfo[0] && p.imageinfo[0].thumburl)
      .sort((a, b) => a.index - b.index)
      .map((p) => ({ src: 'commons', label: p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''), url: p.imageinfo[0].thumburl }));
  }
  async function runIconSearch() {
    const token = ++findToken;
    const q = $('#edFindQ').value.trim();
    const results = $('#edFindResults');
    const status = $('#edFindStatus');
    results.replaceChildren();
    status.textContent = 'Searching…';
    const { list, failed } = await loadIconIndex();
    const commons = q ? await searchCommons(q) : [];
    if (token !== findToken) return;
    // The website's own icons are offered only for the untouched default search, so a term you type
    // searches everywhere instead of the site.
    const site = draft.url && q === defaultIconQuery() ? siteIconResults(draft.url) : [];
    const matches = q ? [...searchIcons(list, q), ...commons] : [];
    results.replaceChildren(...[...site, ...matches].map(findItemEl));
    const found = matches.length;
    status.textContent = !list.length && !commons.length
      ? "Couldn't reach the icon collections. Are you offline? Showing the website's own icons only."
      : `${found} match${found === 1 ? '' : 'es'} in the icon collections and Wikimedia Commons${failed ? ` (${failed} collection${failed > 1 ? 's' : ''} unavailable)` : ''}. Click one to use it.`;
  }
  function findItemEl(it) {
    const b = el('button', 'find-item');
    b.type = 'button';
    b.title = `${it.label} (${SOURCE_NAMES[it.src][1]})`;
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onerror = () => b.remove();
    // Website icons that come back tiny (or as a blank placeholder) aren't worth offering.
    img.onload = () => { if (it.src === 'site' && img.naturalWidth && img.naturalWidth < 32) b.remove(); };
    img.src = it.url;
    b.append(img, el('span', 'find-src', SOURCE_NAMES[it.src][0]));
    b.addEventListener('click', () => chooseFoundIcon(it, b));
    return b;
  }

  // Saves a copy of the chosen icon in the page, so it works offline and loads instantly.
  async function chooseFoundIcon(it, b) {
    document.querySelectorAll('.find-item.chosen').forEach((n) => n.classList.remove('chosen'));
    b.classList.add('chosen');
    // Google's favicon service is copied too: the extension has permission for it (it sends no CORS header).
    // A site's own icon that can't be copied gets a stand-in copy; anything else is linked instead.
    const src = (await (it.src === 'site' ? copyAnyway(it.url) : copyIcon(it.url))) || it.url;
    draft.icon = { type: 'image', src, remote: it.url }; // remote: what other synced computers load
    document.querySelector('input[name="edIcon"][value="image"]').checked = true;
    $('#edImgUrl').value = src.startsWith('data:') ? '' : src;
    $('#edLetterOpts').hidden = true;
    $('#edImageOpts').hidden = false;
    renderPreview();
  }

  // Downloads an icon and returns it as a 192px PNG data URL, or null if the site doesn't allow copying.
  async function copyIcon(url) {
    const got = await fetchIcon(url);
    return got && got.data;
  }
  // { data: 192px PNG data URL, w: the downloaded image's width }, or null if it can't be copied.
  async function fetchIcon(url) {
    try {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) });
      const flag = (h) => /^(true|1|yes)$/i.test(r.headers.get(h) || '');
      if (!r.ok || flag('X-Icon-Fallback') || flag('X-Icon-Stand-In')) return null; // icon.horse's made-up icon
      const blob = await r.blob();
      const bmp = await createImageBitmap(blob);
      const w = bmp.width;
      bmp.close();
      return { data: await readImage(blob, 192, 'image/png'), w };
    } catch { return null; }
  }
  // How wide an image is, loaded the way a tile shows it (no copying needed); 0 if it won't load.
  function imgWidth(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => resolve(img.naturalWidth || 0);
      img.onerror = () => resolve(0);
      setTimeout(() => resolve(0), 10000); // a device that never answers
      img.src = url;
    });
  }
  // A site's own icon (/apple-touch-icon.png, /favicon.ico) that can be stood in for (below).
  const isSiteIcon = (url) => { try { return /^\/(apple-touch-icon[\w-]*\.png|favicon\.ico)$/i.test(new URL(url).pathname); } catch { return false; } };
  // Saves a copy of an icon, or of its stand-in. Without permission for the site, a site's own icon goes
  // straight to the stand-in: a refused download would still log a CORS error in the extension's errors.
  async function copyAnyway(url) {
    if (isSiteIcon(url) && !(await hasAccess(url))) return copyStandIn(url);
    return (await copyIcon(url)) || copyStandIn(url);
  }
  // Some sites (Walmart, for one) neither allow copying their icon nor let the browser cache it, so it is
  // downloaded on every new tab. For a site's own icon (/apple-touch-icon.png, /favicon.ico), the same
  // icon from icon.horse or Google's favicon service, which can be copied, stands in, but only if it is
  // at least as sharp as the site's (up to 128px).
  async function copyStandIn(url) {
    let host;
    try {
      const u = new URL(url);
      if (!isSiteIcon(url)) return null;
      host = u.hostname;
    } catch { return null; }
    if (LOCAL_HOST.test(host)) return null;
    const want = Math.min(await imgWidth(url), 128) || 64;
    for (const u of [`https://icon.horse/icon/${host}`, `https://www.google.com/s2/favicons?domain=${host}&sz=256`]) {
      const got = await fetchIcon(u);
      if (got && got.w >= want) return got.data;
    }
    return null;
  }

  // Tile icons that are only a web address (chosen before Google's icons could be copied, typed in as a
  // link, synced from another computer, or found automatically) load from the network on every new tab,
  // and show late whenever the browser has no cached copy. Shortly after a tab opens, this saves a copy of
  // each one, as choosing it in the editor does; `remote` keeps a chosen icon's address for other
  // computers, and an automatic icon's copy goes in `iconCache` (never synced). An icon that can be
  // neither copied nor stood in for is left as a link and tried again after a week.
  const NO_COPY_KEY = 'squareone_icon_nocopy2';
  const WEEK = 7 * 24 * 3600 * 1000;
  const httpUrl = (u) => (u && /^https?:/i.test(u) ? u : null);
  // The web address a tile's icon still loads from (a chosen image, or the automatic icon), or null
  // once it's a saved copy. Checked again after each download, in case the tile changed meanwhile.
  function iconWebUrl(s) {
    const ic = s.icon;
    if (ic && ic.type === 'image') return httpUrl(ic.src ? (ic.src.startsWith('data:') ? null : ic.src) : ic.remote);
    if (!ic || ic.type === 'auto') return httpUrl(s.iconCache);
    return null;
  }
  function keepIconCopy(s, url, data) {
    if (s.icon && s.icon.type === 'image') {
      s.icon = { ...s.icon, src: data, remote: url };
      delete s.icon.localOnly;
    } else {
      s.iconCache = data;
    }
  }
  const allTiles = () => state.shortcuts.flatMap((x) => (x.folder ? x.items : [x]));
  async function readNoCopy() {
    try { return (await stGet([NO_COPY_KEY]))[NO_COPY_KEY] || {}; } catch (e) { return {}; }
  }

  async function copyRemoteIcons() {
    const todo = allTiles().map((s) => [s, iconWebUrl(s)]).filter((t) => t[1]);
    stRemove(['squareone_icon_nocopy']).catch(() => {}); // 1.1.1's list, from before stand-ins
    if (!todo.length) return;
    const noCopy = await readNoCopy();
    const now = Date.now();
    let changed = false;
    let refused = false;
    for (const [s, url] of todo) {
      if (noCopy[url] && now - noCopy[url] < WEEK) continue;
      const data = await copyAnyway(url);
      if (iconWebUrl(s) !== url) continue;
      if (!data) { noCopy[url] = now; refused = true; continue; }
      keepIconCopy(s, url, data);
      delete noCopy[url];
      changed = true;
      saveSoon(); // each copy is kept even if the tab closes before the rest are done
    }
    for (const [u, t] of Object.entries(noCopy)) if (now - t >= WEEK) delete noCopy[u];
    if (refused || changed) await stSet({ [NO_COPY_KEY]: noCopy }).catch(() => {});
    // No redraw: the icons on screen are already showing; the next tab uses the copies.
    updateAttention();
  }

  // With the browser's permission for a site, the extension can download from it even though the site
  // doesn't allow copying, so the exact icon is saved. Both buttons below ask for just the sites needed.
  // Returns how many of the [tile, url] pairs were saved. askAccess must run straight from the click.
  async function copyWithAccess(pairs) {
    if (!(await askAccess(pairs.map((p) => p[1])))) return null;
    const noCopy = await readNoCopy();
    let saved = 0;
    for (const [s, url] of pairs) {
      const data = await copyIcon(url);
      if (!data || iconWebUrl(s) !== url) continue;
      keepIconCopy(s, url, data);
      delete noCopy[url];
      saved++;
    }
    stSet({ [NO_COPY_KEY]: noCopy }).catch(() => {});
    return saved;
  }

  // Tile editor: under the icon choice, when the icon still loads from the web.
  function updateEditorCopyRow() {
    const url = ext && ext.permissions && draft && draft.url ? iconWebUrl(draft) : null;
    $('#edCopyRow').hidden = !url;
    if (url) $('#edCopyNote').textContent = `This icon downloads from ${new URL(url).hostname} on every new tab, so it can show late.`;
  }
  function setupEditorCopy() {
    $('#edCopy').addEventListener('click', async () => {
      const url = iconWebUrl(draft);
      if (!url) return;
      const saved = await copyWithAccess([[draft, url]]);
      if (saved === null) { $('#edCopyNote').textContent = 'The site was not allowed, so the icon still downloads each time.'; return; }
      if (!saved) { $('#edCopyNote').textContent = `Couldn't download the icon from ${new URL(url).hostname}.`; return; }
      $('#edImgUrl').value = '';
      $('#edCopyRow').hidden = true;
      renderPreview();
      updateAttention();
    });
  }

  // Settings → Layout: the icons the automatic copying couldn't save, all in one go.
  let uncopied = []; // [tile, url] pairs, worked out when the settings open (the click can't wait for storage)
  async function renderIconCopyRow() {
    const row = $('#iconCopyRow');
    if (!ext || !ext.permissions) { row.hidden = true; return; }
    uncopied = await iconsNeedingAccess();
    row.hidden = !uncopied.length;
    $('#iconCopyBtn').hidden = false;
    if (!uncopied.length) return;
    let quiet = [];
    try { quiet = (await stGet([ICON_QUIET_KEY]))[ICON_QUIET_KEY] || []; } catch (e) { /* none */ }
    $('#iconCopyQuiet').hidden = uncopied.every(([, u]) => quiet.includes(u));
    const hosts = [...new Set(uncopied.map(([, u]) => new URL(u).hostname))];
    const n = uncopied.length;
    $('#iconCopyNote').textContent = `${n} icon${n === 1 ? '' : 's'} can't be saved without the browser's permission, so ${n === 1 ? 'it downloads' : 'they download'} on every new tab and can show late. Allowing ${hosts.length === 1 ? 'this site' : 'these sites'} lets Square One save copies: ${hosts.join(', ')}.`;
  }
  // Icons the automatic copying couldn't save whose site hasn't been allowed (once it has, there's
  // nothing more to ask for: the site itself refused or didn't answer).
  async function iconsNeedingAccess() {
    if (!ext || !ext.permissions) return [];
    const noCopy = await readNoCopy();
    const pairs = allTiles().map((s) => [s, iconWebUrl(s)]).filter(([, u]) => u && noCopy[u]);
    const ok = await Promise.all(pairs.map(([, u]) => hasAccess(u)));
    return pairs.filter((p, i) => !ok[i]);
  }

  // ---------- needs attention (badge on the settings button) ----------
  // Things only you can fix in Settings: news sources that need the browser's permission, and icons that
  // can't be saved without it. The settings button and the tab holding them get a "!" mark. Icons you
  // chose not to allow can be quieted ("Don't remind me"); news sources can't, since they show nothing
  // until allowed or removed.
  const ICON_QUIET_KEY = 'squareone_icon_quiet';
  let attention = { news: 0, icons: 0 };
  async function feedsNeedingAccess() {
    const feeds = activeFeeds().filter((f) => news.status && news.status[f.id] === 'access');
    const ok = await Promise.all(feeds.map((f) => hasAccess(f.url)));
    return feeds.filter((f, i) => !ok[i]);
  }
  let attentionRun = 0;
  async function updateAttention() {
    const run = ++attentionRun;
    let quiet = [];
    try { quiet = (await stGet([ICON_QUIET_KEY]))[ICON_QUIET_KEY] || []; } catch (e) { /* none */ }
    const [feeds, icons] = await Promise.all([feedsNeedingAccess(), iconsNeedingAccess()]);
    if (run !== attentionRun) return;
    attention = { news: feeds.length, icons: icons.filter(([, u]) => !quiet.includes(u)).length };
    const parts = [];
    if (attention.news) parts.push(`${attention.news} news source${attention.news === 1 ? '' : 's'}`);
    if (attention.icons) parts.push(`${attention.icons} icon${attention.icons === 1 ? '' : 's'}`);
    const btn = $('#settingsBtn');
    btn.classList.toggle('attn', parts.length > 0);
    const label = parts.length ? `Settings: ${parts.join(' and ')} need${parts.length === 1 && (attention.news + attention.icons) === 1 ? 's' : ''} your permission` : 'Settings';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    $('#st-news').classList.toggle('attn', attention.news > 0);
    $('#st-layout').classList.toggle('attn', attention.icons > 0);
  }
  // Opening Settings from the badge goes straight to what needs attention.
  function attentionTarget() {
    if (attention.news) return '#feedRows';
    if (attention.icons) return '#iconCopyBtn';
    return undefined;
  }

  function setupIconCopyRow() {
    $('#iconCopyQuiet').addEventListener('click', async () => {
      let quiet = [];
      try { quiet = (await stGet([ICON_QUIET_KEY]))[ICON_QUIET_KEY] || []; } catch (e) { /* none */ }
      const now = uncopied.map(([, u]) => u);
      await stSet({ [ICON_QUIET_KEY]: [...new Set([...quiet, ...now])].slice(-200) }).catch(() => {});
      $('#iconCopyQuiet').hidden = true;
      updateAttention();
    });
    if (ext && ext.permissions && ext.permissions.onAdded) {
      ext.permissions.onAdded.addListener(() => updateAttention());
      ext.permissions.onRemoved.addListener(() => updateAttention());
    }
    $('#iconCopyBtn').addEventListener('click', async () => {
      if (!uncopied.length) return;
      const n = uncopied.length;
      const saved = await copyWithAccess(uncopied);
      if (saved) saveSoon();
      await renderIconCopyRow();
      updateAttention();
      if (saved === null) return;
      const status = saved === n ? `Saved ${n === 1 ? 'a copy' : `copies of all ${n} icons`}.` : `Saved ${saved} of ${n}. The rest couldn't be downloaded.`;
      $('#iconCopyRow').hidden = false;
      $('#iconCopyNote').textContent = status;
      $('#iconCopyBtn').hidden = !uncopied.length;
    });
  }

  function readImage(file, max, type, quality) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(fr.error);
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const w0 = img.naturalWidth || max, h0 = img.naturalHeight || max;
          const scale = Math.min(1, max / Math.max(w0, h0));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w0 * scale));
          c.height = Math.max(1, Math.round(h0 * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL(type, quality));
        };
        img.onerror = () => reject(new Error('Not an image'));
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  // ---------- find background images online (Settings → Background) ----------
  // Searches an image site and shows thumbnails; clicking one downloads it, scales it like an added
  // file (2560px JPEG) and saves it with your other images. Each saved one remembers where it came
  // from (`from`), so the results can show which are already added and a second click removes it.
  // Each source turns a search into { items: [{ id, thumb, full, link, size }], more }.
  const IMAGE_SOURCES = {
    wallhaven: {
      name: 'Wallhaven',
      site: 'https://wallhaven.cc',
      anime: true, // has an anime category to include or leave out
      sorts: [['toplist:1y', 'Top this year'], ['toplist:1M', 'Top this month'], ['favorites', 'Most favorited'],
        ['relevance', 'Best match'], ['date_added', 'Newest'], ['random', 'Random']],
      // No sign-in or key is needed for safe-for-work searches (45 searches a minute).
      async search({ q, sort, art, anime, page, seed }) {
        const [sorting, topRange] = sort.split(':');
        const p = new URLSearchParams({
          q: [q, art ? 'artwork' : ''].filter(Boolean).join(' '),
          categories: anime ? '110' : '100', // general, anime, people
          purity: '100', // safe for work only
          ratios: 'landscape',
          atleast: '1920x1080',
          sorting,
          page: String(page),
        });
        if (topRange) p.set('topRange', topRange);
        if (sorting === 'random' && seed) p.set('seed', seed);
        const r = await fetch('https://wallhaven.cc/api/v1/search?' + p);
        if (r.status === 429) throw new Error('Wallhaven is getting too many searches. Wait a minute and try again.');
        if (!r.ok) throw new Error(`Wallhaven answered with an error (${r.status}).`);
        const d = await r.json();
        return {
          items: (d.data || []).map((x) => ({ id: x.id, thumb: x.thumbs.small, full: x.path, link: x.url, size: x.resolution })),
          more: d.meta && d.meta.current_page < d.meta.last_page,
          seed: d.meta && d.meta.seed,
        };
      },
    },
    pixabay: {
      name: 'Pixabay',
      site: 'https://pixabay.com',
      // Needs your own free key. Free keys get images up to 1280px; fullHDURL (1920px) comes only with
      // full API access, and is used when present.
      needsKey: true,
      sorts: [['popular', 'Popular'], ['editors', "Editor's choice"], ['latest', 'Newest']],
      async search({ q, sort, art, page, key }) {
        if (!key) throw new Error('Paste your free Pixabay API key above to search Pixabay.');
        const p = new URLSearchParams({
          key, q: q.slice(0, 100),
          image_type: art ? 'illustration' : 'all',
          orientation: 'horizontal', min_width: '1920', safesearch: 'true',
          order: sort === 'latest' ? 'latest' : 'popular',
          per_page: '24', page: String(page),
        });
        if (sort === 'editors') p.set('editors_choice', 'true');
        const d = await cachedJson('https://pixabay.com/api/?' + p, async (r) => {
          if (r.status === 429) throw new Error('Pixabay is getting too many searches. Wait a minute and try again.');
          if (r.status === 400) throw new Error((await r.text()).includes('API key') ? "Pixabay didn't accept that API key." : 'Pixabay could not run that search.');
          if (!r.ok) throw new Error(`Pixabay answered with an error (${r.status}).`);
        });
        return {
          items: (d.hits || []).map((x) => {
            // The size that gets saved: the 1920px version with full API access, otherwise 1280px.
            const max = x.fullHDURL ? 1920 : 1280;
            const k = Math.min(1, max / Math.max(x.imageWidth, x.imageHeight));
            return { id: String(x.id), thumb: x.webformatURL, full: x.fullHDURL || x.largeImageURL, link: x.pageURL,
              size: `${Math.round(x.imageWidth * k)}x${Math.round(x.imageHeight * k)}`, by: x.user };
          }),
          more: page * 24 < Math.min(d.totalHits || 0, 500),
        };
      },
    },
  };

  // Pixabay asks that searches be cached for 24 hours, so repeating one (or paging back) doesn't ask again.
  // The cache lives in this browser only and keeps the 30 newest searches.
  const FIND_CACHE_KEY = 'squareone_find_cache';
  const DAY = 24 * 60 * 60 * 1000;
  async function cachedJson(url, check) {
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(FIND_CACHE_KEY)) || {}; } catch (e) { /* start fresh */ }
    const hit = cache[url];
    if (hit && Date.now() - hit.t < DAY) return hit.d;
    const r = await fetch(url);
    await check(r);
    const d = await r.json();
    cache[url] = { t: Date.now(), d };
    const keep = Object.entries(cache).filter(([, v]) => Date.now() - v.t < DAY).sort((a, b) => b[1].t - a[1].t).slice(0, 30);
    try { localStorage.setItem(FIND_CACHE_KEY, JSON.stringify(Object.fromEntries(keep))); } catch (e) { /* full: skip caching */ }
    return d;
  }
  const FIND_TOPICS = ['Landscape', 'Forest', 'Mountains', 'Sunset', 'Aurora', 'Lake', 'Night sky', 'Fantasy', 'Pixel art', 'Minimal'];
  const findState = { page: 1, seed: null, busy: false, items: [] };
  const findBusy = new Set(); // results being downloaded right now

  function findOpts() {
    const f = state.settings.bgFind || {};
    const source = IMAGE_SOURCES[f.source] ? f.source : 'wallhaven';
    const sorts = IMAGE_SOURCES[source].sorts;
    // Each source keeps its own sort choice, since their sort orders differ.
    const sort = (f.sorts || {})[source];
    return { source, q: f.q ?? 'landscape', sort: sorts.some(([v]) => v === sort) ? sort : sorts[0][0],
      art: f.art !== false, anime: f.anime !== false, key: (f.keys || {})[source] || '' };
  }
  function saveFindOpts() {
    const f = state.settings.bgFind || {};
    const source = $('#bgFindSource').value;
    state.settings.bgFind = {
      source, q: $('#bgFindQ').value.trim(),
      sorts: { ...(f.sorts || {}), [source]: $('#bgFindSort').value },
      keys: { ...(f.keys || {}), ...(IMAGE_SOURCES[source].needsKey ? { [source]: $('#bgFindKey').value.trim() } : {}) },
      art: $('#bgFindArt').checked, anime: $('#bgFindAnime').checked,
    };
    saveNow();
  }

  // Shows the controls that apply to the chosen source: its sort orders, the key field and the anime switch.
  function renderFindSource() {
    const o = findOpts();
    const src = IMAGE_SOURCES[o.source];
    $('#bgFindSort').replaceChildren(...src.sorts.map(([v, label]) => {
      const opt = el('option', '', label);
      opt.value = v;
      return opt;
    }));
    $('#bgFindSort').value = o.sort;
    $('#bgFindKeyRow').hidden = !src.needsKey;
    $('#bgFindKey').value = o.key;
    $('#bgFindAnimeRow').hidden = !src.anime;
    const credit = $('#bgFindCredit');
    credit.textContent = src.name;
    credit.href = src.site;
    $('#bgFindSizeNote').hidden = o.source !== 'pixabay';
  }

  function renderFindTopics() {
    const q = $('#bgFindQ').value.trim().toLowerCase();
    for (const b of $('#bgFindTopics').children) b.setAttribute('aria-pressed', String(b.dataset.q === q));
  }

  async function runFind(more) {
    if (findState.busy) return;
    saveFindOpts();
    renderFindTopics();
    const o = findOpts();
    if (!more) { findState.page = 1; findState.seed = null; findState.items = []; $('#bgFindResults').replaceChildren(); }
    findState.busy = true;
    $('#bgFindMore').hidden = true;
    $('#bgFindStatus').textContent = 'Searching…';
    try {
      const res = await IMAGE_SOURCES[o.source].search({ ...o, page: findState.page, seed: findState.seed });
      findState.seed = res.seed || findState.seed;
      findState.page++;
      const fresh = res.items.filter((it) => !findState.items.some((x) => x.id === it.id));
      findState.items.push(...fresh);
      $('#bgFindResults').append(...fresh.map((it) => findCard(o.source, it)));
      $('#bgFindMore').hidden = !res.more;
      $('#bgFindStatus').textContent = findState.items.length ? '' : 'Nothing found. Try another word, or turn off "Art only".';
    } catch (e) {
      $('#bgFindStatus').textContent = e instanceof TypeError
        ? `Couldn't reach ${IMAGE_SOURCES[o.source].name}. Check your connection.` + (ext ? '' : ' Opened as a plain file, the browser blocks it; install Square One as an extension.')
        : e.message;
    } finally {
      findState.busy = false;
    }
  }

  function findCard(source, it) {
    const key = `${source}:${it.id}`;
    const item = el('div', 'bg-thumb');
    item.dataset.key = key;
    const show = el('button', 'bg-show');
    show.type = 'button';
    const img = el('img');
    img.src = it.thumb;
    img.alt = `${IMAGE_SOURCES[source].name} image ${it.id}` + (it.by ? ` by ${it.by}` : '');
    img.loading = 'lazy';
    img.decoding = 'async';
    show.append(img, el('span', 'bg-res', it.size.replace('x', '×')));
    show.addEventListener('click', () => toggleFound(key, it, item));
    const link = el('a', 'bg-link', '↗');
    link.href = it.link;
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = (it.by ? `By ${it.by}. ` : '') + `Open on ${IMAGE_SOURCES[source].name}`;
    item.append(show, link);
    markFound(item);
    return item;
  }

  // Shows which results are already among your images.
  function markFound(only) {
    const items = only ? [only] : $('#bgFindResults').children;
    for (const item of items) {
      const added = bgs.some((b) => b.from === item.dataset.key);
      item.classList.toggle('added', added);
      item.classList.toggle('busy', findBusy.has(item.dataset.key));
      item.querySelector('.bg-show').title = added ? 'Added. Click to remove it from your images' : 'Add to your images';
    }
  }

  async function toggleFound(key, it, item) {
    if (findBusy.has(key)) return;
    const at = bgs.findIndex((b) => b.from === key);
    if (at >= 0) {
      bgs.splice(at, 1);
      saveBgs();
      applySettings();
      renderBgGallery();
      return;
    }
    findBusy.add(key);
    markFound(item);
    $('#bgFindStatus').textContent = 'Adding…';
    try {
      const r = await fetch(it.full);
      if (!r.ok) throw new Error(r.status);
      const b = { id: uid(), src: await readImage(await r.blob(), 2560, 'image/jpeg', 0.85), from: key, link: it.link };
      bgs.push(b);
      saveBgs();
      showBg(b.id);
      $('#bgFindStatus').textContent = '';
    } catch (e) {
      $('#bgFindStatus').textContent = "Couldn't download that image. Try another one.";
    } finally {
      findBusy.delete(key);
      markFound(item);
    }
  }

  function setupFindImages() {
    const o = findOpts();
    $('#bgFindSource').value = o.source;
    $('#bgFindQ').value = o.q;
    renderFindSource();
    $('#bgFindArt').checked = o.art;
    $('#bgFindAnime').checked = o.anime;
    $('#bgFindTopics').replaceChildren(...FIND_TOPICS.map((t) => {
      const b = el('button', 'btn', t);
      b.type = 'button';
      b.dataset.q = t.toLowerCase();
      b.addEventListener('click', () => { $('#bgFindQ').value = b.dataset.q; runFind(false); });
      return b;
    }));
    renderFindTopics();
    $('#bgFindBtn').addEventListener('click', () => {
      const open = $('#bgFind').hidden;
      $('#bgFind').hidden = !open;
      $('#bgFindBtn').setAttribute('aria-expanded', String(open));
      if (open && !findState.items.length) runFind(false);
    });
    $('#bgFindGo').addEventListener('click', () => runFind(false));
    // Enter searches; the settings dialog is a form, so it must not submit (and close) it.
    $('#bgFindQ').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runFind(false); }
    });
    $('#bgFindQ').addEventListener('input', renderFindTopics);
    let shownSource = o.source;
    $('#bgFindSource').addEventListener('change', () => {
      // Save the sort that was showing under the source it belongs to, then switch.
      const next = $('#bgFindSource').value;
      $('#bgFindSource').value = shownSource;
      saveFindOpts();
      $('#bgFindSource').value = shownSource = next;
      state.settings.bgFind.source = next;
      saveNow();
      renderFindSource();
      runFind(false);
    });
    for (const id of ['#bgFindSort', '#bgFindArt', '#bgFindAnime']) $(id).addEventListener('change', () => runFind(false));
    $('#bgFindKey').addEventListener('change', () => runFind(false));
    $('#bgFindKey').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runFind(false); }
    });
    $('#bgFindMore').addEventListener('click', () => runFind(true));
  }


  // ---------- search ----------
  // An engine picked with "!" for one search only (its id); the default engine stays as it was.
  let onceEngine = null;
  const onceHit = () => (onceEngine && state.engines.find((e) => e.id === onceEngine)) || null;
  const currentEngine = () => onceHit() || state.engines.find((e) => e.id === state.defaultEngine) || state.engines[0];

  function selectEngine(e, { focus = true } = {}) {
    if (state.defaultEngine !== e.id || onceEngine) {
      onceEngine = null;
      if (state.defaultEngine !== e.id) {
        state.defaultEngine = e.id;
        saveNow();
      }
      updateEngineSelection();
      flashTab(e.id);
      requestSuggestions();
    }
    if (focus) $('#q').focus({ preventScroll: true });
  }

  // Marks the current engine everywhere without rebuilding (so icons don't flicker on hover).
  function updateEngineSelection() {
    const eng = currentEngine();
    const tabs = state.settings.searchStyle !== 'dropdown';
    $('#q').placeholder = tabs ? `Search ${eng.name}` : `Search with ${eng.name} or enter address`;
    $('#engineIcon').replaceChildren(engineIconEl(eng));
    $('#engineBtn').title = `Search engine: ${eng.name}`;
    document.querySelectorAll('#engineTabs [data-id], #engineMenu [data-id]').forEach((n) => {
      n.setAttribute('aria-selected', String(n.dataset.id === eng.id));
    });
  }

  // True once a hover has selected a tab and the mouse hasn't left the tab strip since.
  // While it's true, moving to a neighbouring tab selects it straight away.
  let tabsHot = false;
  // Pill style: once an engine has been picked by hovering, the others in the list select at once.
  let pillHot = false;
  let pillOpenT = null;
  let pillCloseT = null;
  function renderSearch() {
    const style = state.settings.searchStyle;
    // 'pill': just the search pill, with the engine list flying out to its left on hover.
    const pill = style === 'pill';
    const tabs = style !== 'dropdown' && !pill;
    $('#searchBox').classList.toggle('tabs', tabs);
    $('#searchBox').classList.toggle('pill', pill);
    $('#searchBox').classList.toggle('even-corners', state.settings.tabsCorners === 'even');
    $('#engineWrap').hidden = tabs;
    $('#searchGlass').hidden = !tabs;
    $('#engineTabs').hidden = !tabs;

    // Dropdown style
    $('#engineMenu').replaceChildren(...state.engines.map((e) => {
      const li = el('li');
      li.tabIndex = 0;
      li.dataset.id = e.id;
      li.setAttribute('role', 'option');
      const ic = el('span', 'engine-icon');
      ic.append(engineIconEl(e));
      const name = el('span', 'name', e.name);
      name.dataset.text = e.name; // sizes the list for the bold name too (style.css)
      li.append(ic, name);
      if (e.keyword) {
        const kw = el('span', 'kw', '!' + e.keyword);
        kw.dataset.text = '!' + e.keyword;
        li.append(kw);
      }
      const pick = () => {
        if (picker) { pickEngine(e); return; }
        closeEngineMenu();
        // Pill style: picking an engine closes the list at once, so moving away can't pick another.
        if (pill) {
          clearTimeout(pillOpenT);
          clearTimeout(pillCloseT);
          $('#engineWrap').classList.remove('show');
          pillHot = false;
        }
        selectEngine(e);
      };
      li.addEventListener('click', pick);
      li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
      // Pill style: resting on an engine for a moment selects it, so no click is needed.
      if (pill) {
        let hoverTimer = null;
        // While picking by keyboard, a click must not take the cursor out of the box first.
        li.addEventListener('mousedown', (ev) => { if (picker) ev.preventDefault(); });
        li.addEventListener('mouseenter', () => {
          clearTimeout(hoverTimer);
          if (!state.settings.hoverSelect || picker) return;
          if (pillHot) { selectEngine(e, { focus: false }); return; }
          const delay = Math.max(0, Number(state.settings.hoverDelay) || 0);
          hoverTimer = setTimeout(() => {
            if (picker) return;
            pillHot = true;
            selectEngine(e, { focus: false });
          }, delay);
        });
        li.addEventListener('mouseleave', () => clearTimeout(hoverTimer));
      }
      return li;
    }));
    const none = el('li', 'none', 'No matching engine');
    none.hidden = true;
    none.setAttribute('role', 'presentation');
    $('#engineMenu').append(none);
    if (picker) { if (pill) filterPicker(); else closePicker(); }

    // Tab style: hovering a tab for a moment selects it, so you can point and then type.
    let tabEngines = state.engines.filter((e) => e.tab);
    if (!tabEngines.length) tabEngines = state.engines;
    // Clicking a tab goes to that engine's home page; dragging reorders.
    $('#engineTabs').replaceChildren(...tabEngines.map((e) => {
      const b = el('a', 'engine-tab');
      b.href = engineHome(e);
      if (state.settings.newTab) { b.target = '_blank'; b.rel = 'noopener'; }
      b.draggable = true;
      b.dataset.id = e.id;
      b.setAttribute('role', 'tab');
      b.title = `${e.name}${e.keyword ? ` (!${e.keyword})` : ''}\n`
        + (state.settings.tabClick === 'select'
          ? `Hover or click to search with it (Ctrl-click opens ${hostOf(b.href)}), drag to reorder`
          : state.settings.tabClick === 'twice'
            ? `Hover or click once to search with it; click again to open ${hostOf(b.href)}, drag to reorder`
            : `Hover to search with it, click to open ${hostOf(b.href)}, drag to reorder`);
      const ic = el('span', 'engine-icon');
      ic.append(engineIconEl(e));
      b.append(ic, el('span', 'name', e.name));
      let hoverTimer = null;
      // The short delay stops tabs flipping when the mouse just passes over them.
      b.addEventListener('mouseenter', () => {
        armedTab = null;
        // Hover selection can be turned off, or delayed (Settings → Search → Hover delay).
        if (engDragId === null && state.settings.hoverSelect) {
          const delay = tabsHot ? 0 : Math.max(0, Number(state.settings.hoverDelay) || 0);
          hoverTimer = setTimeout(() => { tabsHot = true; selectEngine(e); }, delay);
        }
      });
      b.addEventListener('mouseleave', () => clearTimeout(hoverTimer));
      b.addEventListener('click', (ev) => {
        clearTimeout(hoverTimer);
        // "Just select it" setting: a plain click picks the engine; middle/Ctrl-click still opens the site.
        if (state.settings.tabClick === 'select' && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
          ev.preventDefault();
          selectEngine(e);
        }
        // "Twice" setting: the first click selects the engine; a second click on the same tab opens its site.
        else if (state.settings.tabClick === 'twice' && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
          if (armedTab === e.id) { armedTab = null; return; }
          ev.preventDefault();
          armedTab = e.id;
          selectEngine(e);
        }
      });

      b.addEventListener('dragstart', (ev) => {
        clearTimeout(hoverTimer);
        engDragId = e.id;
        b.classList.add('dragging');
        ev.dataTransfer.effectAllowed = 'move';
      });
      b.addEventListener('dragend', () => { engDragId = null; clearTabDropMarks(); });
      b.addEventListener('dragover', (ev) => {
        if (engDragId === null) return;
        ev.preventDefault();
        const r = b.getBoundingClientRect();
        const after = ev.clientX > r.left + r.width / 2;
        clearTabDropMarks(b);
        b.classList.toggle('drop-after', after);
        b.classList.toggle('drop-before', !after);
      });
      b.addEventListener('drop', (ev) => {
        if (engDragId === null) return;
        ev.preventDefault();
        moveEngine(engDragId, e.id, b.classList.contains('drop-after'));
      });
      return b;
    }));
    updateEngineSelection();
  }

  let engDragId = null;
  let flashTimer = null;
  let armedTab = null; // engine whose tab was clicked once (for the "twice" setting)

  // A search engine's home page: its search URL's site, e.g. https://www.youtube.com/
  // Engines that share a site with others name their own page (`home`); saved copies may lack it.
  function engineHome(e) {
    if (e.home) return e.home;
    const def = builtinEngine(e.id);
    if (def && def.home && def.url === e.url) return def.home;
    try { return new URL(e.url.replace('%s', '')).origin + '/'; } catch { return '#'; }
  }

  function clearTabDropMarks(except) {
    document.querySelectorAll('.engine-tab').forEach((t) => {
      if (t !== except) t.classList.remove('drop-before', 'drop-after');
      if (engDragId === null) t.classList.remove('dragging');
    });
  }

  // Moves engine `fromId` next to `toId` (before it, or after it when `after` is true).
  function moveEngine(fromId, toId, after) {
    clearTabDropMarks();
    if (fromId === toId) return;
    const from = state.engines.findIndex((x) => x.id === fromId);
    if (from < 0) return;
    const [item] = state.engines.splice(from, 1);
    let to = state.engines.findIndex((x) => x.id === toId);
    if (to < 0) to = state.engines.length;
    else if (after) to++;
    state.engines.splice(to, 0, item);
    saveNow();
    renderSearch();
    if ($('#settings').open) renderEngineRows();
  }

  // The thick underline shows briefly when a tab becomes selected, then fades.
  function flashTab(id) {
    clearTimeout(flashTimer);
    document.querySelectorAll('.engine-tab.flash').forEach((t) => t.classList.remove('flash'));
    const tab = document.querySelector(`.engine-tab[data-id="${CSS.escape(id)}"]`);
    if (!tab) return;
    tab.classList.add('flash');
    flashTimer = setTimeout(() => tab.classList.remove('flash'), 1000);
  }

  // The engine object remembers which icon URL worked (iconCache), like shortcuts do.
  const engineIconEl = (e) => iconEl(e, true, true);

  function closeEngineMenu() {
    $('#engineMenu').hidden = true;
    $('#engineBtn').setAttribute('aria-expanded', 'false');
  }

  // ---------- picking an engine by keyboard (pill style) ----------
  // Typing "!" in the empty box opens the engine list, and more letters narrow it by keyword or name;
  // the pick is for one search. Alt+Down opens the same list with a search already typed: the text is
  // put aside while you type an engine's name, then comes back, and the pick becomes the default.
  let picker = null; // { keep, stash, active }: keep = the pick stays; stash = the text put aside

  // How well an engine fits what's typed: 0 is an exact keyword, -1 is no match.
  function engineRank(e, text) {
    const kw = (e.keyword || '').toLowerCase();
    const name = (e.name || '').toLowerCase();
    if (kw === text) return 0;
    if (kw.startsWith(text)) return 1;
    if (name.startsWith(text)) return 2;
    if (name.split(/[\s.]+/).some((w) => w.startsWith(text))) return 3;
    return text.length > 1 && name.includes(text) ? 4 : -1; // one letter inside a name matches too much
  }

  function openPicker(keep) {
    if (picker || state.settings.searchStyle !== 'pill') return;
    const q = $('#q');
    q.focus({ preventScroll: true });
    picker = { keep, stash: keep ? q.value : '', active: null };
    if (keep) {
      q.value = '';
      q.placeholder = 'Type an engine name or keyword';
    }
    setSearching(true);
    hideSuggest();
    $('#engineWrap').classList.add('picking');
    $('#engineBtn').setAttribute('aria-expanded', 'true');
    q.setAttribute('aria-controls', 'engineMenu');
    q.setAttribute('aria-expanded', 'true');
    filterPicker();
  }

  // Closes the list and puts back any text that was put aside.
  function closePicker() {
    if (!picker) return;
    const { keep, stash } = picker;
    picker = null;
    const q = $('#q');
    if (keep) q.value = stash;
    $('#engineWrap').classList.remove('picking', 'show');
    clearTimeout(pillOpenT);
    pillHot = false;
    $('#engineMenu').querySelectorAll('li').forEach((li) => {
      li.hidden = li.classList.contains('none');
      li.classList.remove('active');
    });
    $('#engineBtn').setAttribute('aria-expanded', 'false');
    q.setAttribute('aria-controls', 'suggest');
    q.setAttribute('aria-expanded', 'false');
    q.removeAttribute('aria-activedescendant');
    updateEngineSelection(); // the placeholder too
  }

  // Shows only the engines that fit what's typed, and highlights the best one.
  function filterPicker() {
    const text = $('#q').value.replace(picker.keep ? /^!?/ : /^!/, '').trim().toLowerCase();
    let best = null;
    let bestRank = Infinity;
    state.engines.forEach((e) => {
      const rank = text ? engineRank(e, text) : (e === currentEngine() ? 0 : 1);
      if (rank >= 0 && rank < bestRank) { best = e; bestRank = rank; }
      const li = pickerItems().find((n) => n.dataset.id === e.id);
      if (li) li.hidden = rank < 0;
    });
    // "!important" and the like are ordinary searches, so get out of the way.
    if (!best && !picker.keep) { closePicker(); return; }
    $('#engineMenu .none').hidden = !!best;
    highlightPicker(best && best.id);
  }

  const pickerItems = () => [...$('#engineMenu').querySelectorAll('[data-id]')];

  function highlightPicker(id) {
    picker.active = id;
    $('#q').removeAttribute('aria-activedescendant');
    pickerItems().forEach((li, i) => {
      li.id = 'eng-' + i;
      const on = li.dataset.id === id;
      li.classList.toggle('active', on);
      if (!on) return;
      $('#q').setAttribute('aria-activedescendant', li.id);
      // Keep it in view in a long list, without scrolling the page.
      const menu = $('#engineMenu');
      if (li.offsetTop < menu.scrollTop) menu.scrollTop = li.offsetTop - 6;
      else if (li.offsetTop + li.offsetHeight > menu.scrollTop + menu.clientHeight) {
        menu.scrollTop = li.offsetTop + li.offsetHeight - menu.clientHeight + 6;
      }
    });
  }

  function movePicker(delta) {
    const shown = pickerItems().filter((li) => !li.hidden);
    if (!shown.length) return;
    const at = shown.findIndex((li) => li.dataset.id === picker.active);
    highlightPicker(shown[(at + delta + shown.length) % shown.length].dataset.id);
  }

  function pickEngine(e) {
    const { keep } = picker;
    closePicker();
    if (keep) {
      selectEngine(e);
    } else {
      $('#q').value = '';
      onceEngine = e.id === state.defaultEngine ? null : e.id;
      updateEngineSelection();
    }
    requestSuggestions();
  }

  // Back to the default engine after a "!" pick.
  function dropOnceEngine() {
    if (!onceEngine) return;
    onceEngine = null;
    updateEngineSelection();
    requestSuggestions();
  }

  // Opens, narrows or closes the list to follow what's in the box.
  function syncPicker() {
    if (picker && picker.keep) filterPicker();
    else if (/^!\S*$/.test($('#q').value)) { if (picker) filterPicker(); else openPicker(false); }
    else closePicker();
  }

  // Keys while the list is open. Returns true if the key was used.
  function pickerKey(e) {
    if (e.isComposing) return false;
    if (e.key === 'ArrowDown') movePicker(1);
    else if (e.key === 'ArrowUp') movePicker(-1);
    else if (e.key === 'Escape') {
      const { keep } = picker;
      closePicker();
      if (!keep) $('#q').value = '';
      requestSuggestions();
    } else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)
        || (e.key === ' ' && $('#q').value.replace(/^!/, '').trim())) {
      const eng = state.engines.find((x) => x.id === picker.active);
      if (eng) pickEngine(eng);
    } else return false;
    e.preventDefault();
    e.stopPropagation(); // Escape also closes other things on the page
    return true;
  }

  // Works out which engine a query goes to: "!y cats" sends "cats" to the engine with keyword y.
  function resolveQuery(raw) {
    const bang = raw.match(/^!(\S+)\s+(.*)$/s);
    if (bang) {
      const hit = state.engines.find((x) => x.keyword && x.keyword.toLowerCase() === bang[1].toLowerCase());
      if (hit) return { eng: hit, q: bang[2], prefix: `!${bang[1]} `, bang: true };
    }
    return { eng: currentEngine(), q: raw, prefix: '', bang: !!onceHit() };
  }

  function runSearch(raw) {
    const text = raw.trim();
    // Enter in an empty box opens the selected engine's own site (Settings → Search can turn it off).
    if (!text) {
      if (!state.settings.enterOpensSite) return;
      const home = engineHome(currentEngine());
      if (home !== '#') location.href = home;
      return;
    }
    hideSuggest();
    const { eng, q, bang } = resolveQuery(text);
    if (!bang && looksLikeUrl(text)) location.href = normalizeUrl(text);
    else location.href = eng.url.replace('%s', encodeURIComponent(q.trim()));
  }

  // ---------- suggestions ----------
  let sugTimer = null;
  let sugAbort = null;
  let sugItems = [];
  let sugActive = -1;
  let sugTyped = '';

  function parseSuggestions(data) {
    if (Array.isArray(data) && Array.isArray(data[1])) {
      return data[1].map((x) => (Array.isArray(x) ? x[0] : x)).filter((x) => typeof x === 'string');
    }
    if (data && Array.isArray(data.suggestions)) return data.suggestions.map((s) => s && s.value).filter(Boolean); // Amazon
    if (data && data.data && Array.isArray(data.data.items)) return data.data.items.map((s) => s && s.value).filter(Boolean); // Qwant
    if (data && Array.isArray(data.r)) return data.r.map((s) => s && s.k).filter(Boolean); // Yahoo
    return [];
  }

  function requestSuggestions() {
    clearTimeout(sugTimer);
    if (picker) { hideSuggest(); return; } // the box holds an engine's name, not a search
    const raw = $('#q').value;
    sugTyped = raw;
    const { eng, q, prefix } = resolveQuery(raw);
    if (!state.settings.suggestions || !eng.suggest || !q.trim() || looksLikeUrl(raw.trim())
        || document.activeElement !== $('#q')) {
      hideSuggest();
      return;
    }
    sugTimer = setTimeout(async () => {
      if (sugAbort) sugAbort.abort();
      sugAbort = new AbortController();
      try {
        const res = await fetch(eng.suggest.replace('%s', encodeURIComponent(q)), {
          signal: sugAbort.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
        });
        if (!res.ok) throw new Error(res.status);
        const list = parseSuggestions(await res.json());
        if ($('#q').value !== raw) return; // the user kept typing
        showSuggest(list.filter((s) => s.toLowerCase() !== q.trim().toLowerCase()).slice(0, 8), prefix, q);
      } catch (e) {
        if (e && e.name !== 'AbortError') hideSuggest();
      }
    }, 120);
  }

  function showSuggest(list, prefix, typed) {
    sugItems = list.map((s) => prefix + s);
    sugActive = -1;
    const ul = $('#suggest');
    if (!list.length) { hideSuggest(); return; }
    const glass = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5.5 5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    ul.replaceChildren(...list.map((s, i) => {
      const li = el('li');
      li.id = 'sug-' + i;
      li.setAttribute('role', 'option');
      li.insertAdjacentHTML('afterbegin', glass);
      const text = el('span');
      // Like most search boxes: the part you typed is plain, the completion is bold.
      const t = typed.trim();
      if (t && s.toLowerCase().startsWith(t.toLowerCase())) {
        text.append(el('span', 'typed', s.slice(0, t.length)), el('span', 'rest', s.slice(t.length)));
      } else {
        text.append(el('span', 'rest', s));
      }
      li.append(text);
      li.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the box
      li.addEventListener('click', () => runSearch(sugItems[i]));
      return li;
    }));
    const opening = ul.hidden;
    ul.hidden = false;
    if (opening) { // replay the slide-open animation each time the list appears
      ul.classList.remove('opening');
      void ul.offsetWidth;
      ul.classList.add('opening');
    }
    $('#searchBox').style.setProperty('--sug-h', ul.offsetHeight + 'px');
    updateTilePush(); // the tiles move down to make room for the list
    $('#searchBox').classList.add('open');
    $('#q').setAttribute('aria-expanded', 'true');
  }

  function hideSuggest() {
    clearTimeout(sugTimer);
    if (sugAbort) { sugAbort.abort(); sugAbort = null; }
    sugItems = [];
    sugActive = -1;
    $('#suggest').hidden = true;
    $('#searchBox').style.setProperty('--sug-h', '0px'); // so the next open slides from the top
    $('#searchBox').classList.remove('open');
    updateTilePush(); // back to halfway down the window
    $('#q').setAttribute('aria-expanded', 'false');
    $('#q').removeAttribute('aria-activedescendant');
  }

  function moveSuggest(delta) {
    if (!sugItems.length) return;
    let n = sugActive + delta;
    if (n < -1) n = sugItems.length - 1;
    if (n >= sugItems.length) n = -1;
    sugActive = n;
    $('#suggest').querySelectorAll('li').forEach((li, i) => li.classList.toggle('active', i === n));
    // Arrowing through suggestions previews them in the box; back to the top restores what you typed.
    $('#q').value = n === -1 ? sugTyped : sugItems[n];
    if (n === -1) $('#q').removeAttribute('aria-activedescendant');
    else $('#q').setAttribute('aria-activedescendant', 'sug-' + n);
  }

  function setSearching(on) {
    document.body.classList.toggle('searching', on);
    updateTilePush();
  }

  // While searching, the tiles slide down so their top sits halfway down the window (never up).
  // offsetTop is the grid's resting position; the slide is a transform, so it doesn't affect it.
  // Largest width for the search box: the width of the tile rows (the visible tile columns) minus a
  // margin. The box itself is only as wide as its engine names need (CSS fit-content).
  function fitSearchBox() {
    const grid = $('#grid');
    const g = grid.classList.contains('grouped') ? (grid.querySelector('.cat-grid') || grid) : grid;
    const cs = getComputedStyle(g);
    const tracks = cs.gridTemplateColumns.split(' ').map(parseFloat).filter((n) => !isNaN(n));
    const rowWidth = tracks.length
      ? tracks.reduce((a, b) => a + b, 0) + (parseFloat(cs.columnGap) || 0) * (tracks.length - 1)
      : g.clientWidth;
    document.documentElement.style.setProperty('--search-max', Math.max(0, Math.round(rowWidth - 32)) + 'px');
  }

  // With suggestions open, the tiles start just below the list. Otherwise they stay halfway down the window.
  function updateTilePush() {
    const gridTop = $('#grid').offsetTop - window.scrollY; // resting position, in window coordinates
    const ul = $('#suggest');
    let push;
    if (!ul.hidden) {
      const listBottom = $('#searchBox').getBoundingClientRect().bottom + ul.offsetHeight;
      push = listBottom + 24 - gridTop;
    } else {
      push = window.innerHeight * 0.5 - gridTop;
    }
    document.body.style.setProperty('--push', Math.max(0, Math.round(push)) + 'px');
  }

  function setupSearch() {
    const q = $('#q');
    window.addEventListener('resize', () => { if (document.body.classList.contains('searching')) updateTilePush(); });
    // Leaving the tab strip entirely starts the hover delay again for the next tab.
    $('#engineTabs').addEventListener('mouseleave', () => { tabsHot = false; });
    $('#search').addEventListener('submit', (e) => { e.preventDefault(); if (!picker) runSearch(q.value); });
    q.addEventListener('input', () => { syncPicker(); requestSuggestions(); });
    q.addEventListener('focus', requestSuggestions);
    q.addEventListener('blur', () => { closePicker(); hideSuggest(); setSearching(false); });
    // Coming back to this page after a search: a "!" pick was for that search only.
    window.addEventListener('pageshow', (e) => { if (e.persisted) dropOnceEngine(); });
    // Clicking into the box or typing pushes the tiles back. (Hovering a tab also focuses
    // the box, but shouldn't blur anything until you actually use it.)
    q.addEventListener('pointerdown', () => setSearching(true));
    q.addEventListener('input', () => setSearching(true));
    q.addEventListener('keydown', (e) => {
      // Holding Enter a little long to pick an engine mustn't also open its site.
      if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; }
      if (picker && pickerKey(e)) return;
      if (e.key === 'ArrowDown' && e.altKey && state.settings.searchStyle === 'pill') {
        e.preventDefault();
        e.stopPropagation();
        openPicker(true);
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Escape') && !q.value) dropOnceEngine();
      if (e.key === 'ArrowDown' && sugItems.length) { e.preventDefault(); moveSuggest(1); }
      else if (e.key === 'ArrowUp' && sugItems.length) { e.preventDefault(); moveSuggest(-1); }
      else if (e.key === 'Escape' && !sugItems.length) setSearching(false);
      else if (e.key === 'Escape' && sugItems.length) {
        e.preventDefault();
        e.stopPropagation();
        q.value = sugTyped;
        hideSuggest();
      }
    });

    // Pill style: the list opens almost at once when the mouse reaches the engine button, and
    // stays open while the mouse is over the button or the list. A class drives it, not CSS
    // :hover, so it doesn't flicker or drop out. (Only the pill style's CSS shows it.)
    const pillWrap = $('#engineWrap');
    const pillEnter = () => {
      clearTimeout(pillCloseT);
      if (pillWrap.classList.contains('show')) return;
      clearTimeout(pillOpenT);
      pillOpenT = setTimeout(() => pillWrap.classList.add('show'), 120);
    };
    pillWrap.addEventListener('mouseenter', pillEnter);
    pillWrap.addEventListener('pointerenter', pillEnter);
    pillWrap.addEventListener('mouseleave', () => {
      clearTimeout(pillOpenT);
      pillCloseT = setTimeout(() => { pillWrap.classList.remove('show'); pillHot = false; }, 500);
    });
    $('#engineBtn').addEventListener('click', (e) => {
      // Pill style: the mouse opens the list by hovering; Enter or Space on the button (detail 0) opens it here.
      if (state.settings.searchStyle === 'pill' && e.detail === 0) { openPicker(true); return; }
      const menu = $('#engineMenu');
      const open = menu.hidden;
      menu.hidden = !open;
      $('#engineBtn').setAttribute('aria-expanded', String(open));
      if (open) (menu.querySelector('[aria-selected="true"]') || menu.firstChild).focus();
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.engine-wrap')) closeEngineMenu(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeEngineMenu();
      // "/" jumps to the search box (the address bar usually has focus on a new tab).
      if (e.key === '/' && !e.target.closest('input, textarea, select, dialog')) { e.preventDefault(); q.focus(); }
      if (e.key === 'ArrowDown' && e.altKey && state.settings.searchStyle === 'pill'
          && !e.target.closest('input, textarea, select, dialog')) { e.preventDefault(); openPicker(true); }
    });
  }

  // ---------- settings dialog ----------
  // Drag an engine's line to move it (or Alt+Up/Down while it's focused). The order here is the order
  // of the engine list and the tabs.
  let engRowDragId = null;
  function clearEngRowMarks() {
    document.querySelectorAll('#engineRows .eng').forEach((n) => n.classList.remove('dragging', 'drop-before', 'drop-after'));
  }
  function moveEngineRow(fromId, toId, after) {
    const rows = () => [...document.querySelectorAll('#engineRows .eng')];
    const open = rows().filter((n) => n.open).map((n) => n.dataset.id);
    moveEngine(fromId, toId, after); // redraws the rows, so open the same ones again
    rows().forEach((n) => { if (open.includes(n.dataset.id)) n.open = true; });
  }
  function setupEngineRowDrag(det, sum, id) {
    // Only the line itself drags, so the boxes of an open engine still work as usual.
    sum.draggable = true;
    sum.addEventListener('dragstart', (e) => {
      engRowDragId = id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'search engine');
      det.classList.add('dragging');
    });
    sum.addEventListener('dragend', () => { engRowDragId = null; clearEngRowMarks(); });
    const isAfter = (e) => { const r = det.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
    det.addEventListener('dragover', (e) => {
      if (engRowDragId === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const on = engRowDragId !== id;
      det.classList.toggle('drop-after', on && isAfter(e));
      det.classList.toggle('drop-before', on && !isAfter(e));
    });
    det.addEventListener('dragleave', (e) => {
      if (!det.contains(e.relatedTarget)) det.classList.remove('drop-before', 'drop-after');
    });
    det.addEventListener('drop', (e) => {
      if (engRowDragId === null) return;
      e.preventDefault();
      const from = engRowDragId;
      engRowDragId = null; // the dragged line is redrawn, so its dragend may never fire
      clearEngRowMarks();
      if (from !== id) moveEngineRow(from, id, isAfter(e));
    });
    sum.addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      e.stopPropagation();
      const down = e.key === 'ArrowDown';
      const to = state.engines[state.engines.findIndex((x) => x.id === id) + (down ? 1 : -1)];
      if (!to) return;
      moveEngineRow(id, to.id, down);
      const row = document.querySelector(`#engineRows .eng[data-id="${CSS.escape(id)}"] > summary`);
      if (row) row.focus();
    });
  }

  function renderEngineRows() {
    $('#engineRows').replaceChildren(...state.engines.map((e, i) => {
      // Each engine folds: the summary shows its name, keyword and Tab badge; open it to edit.
      const det = el('details', 'eng');
      det.dataset.id = e.id;
      const sum = el('summary', 'eng-sum');
      const sumName = el('span', 'eng-name', e.name || 'Untitled');
      const sumKw = el('span', 'eng-kw', e.keyword ? '!' + e.keyword : '');
      const sumTab = el('span', 'eng-badge', 'Tab');
      sumTab.hidden = !e.tab;
      const grip = el('span', 'eng-grip', '⠿');
      grip.setAttribute('aria-hidden', 'true');
      sum.title = 'Drag to reorder (or Alt+↑/↓)';
      sum.append(sumName, sumKw, sumTab, grip);
      setupEngineRowDrag(det, sum, e.id);
      const row = el('div', 'engine-row');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'defEngine';
      radio.title = 'Use as default';
      radio.checked = e.id === state.defaultEngine;
      radio.addEventListener('change', () => { state.defaultEngine = e.id; saveNow(); renderSearch(); });
      const field = (prop, ph, cls) => {
        const inp = el('input', cls);
        inp.type = 'text';
        inp.placeholder = ph;
        inp.value = e[prop] || '';
        inp.addEventListener('change', () => {
          e[prop] = prop === 'keyword' ? inp.value.trim().replace(/^!/, '') : inp.value.trim();
          if (prop === 'name') {
            e.name = inp.value = engineName(e.name);
            sumName.textContent = e.name || 'Untitled';
          }
          if (prop === 'keyword') sumKw.textContent = e.keyword ? '!' + e.keyword : '';
          if (prop === 'url') delete e.iconCache;
          if (prop === 'suggest' && e.suggest) requestHostAccess(e.suggest);
          syncCustom(e);
          saveNow();
          renderSearch();
        });
        return inp;
      };
      const del = el('button', 'icon-btn', '×');
      del.type = 'button';
      const isCustom = state.customEngines.some((x) => x.id === e.id);
      del.title = isCustom ? 'Delete this engine' : 'Remove from the list (add it back from the menu below)';
      del.addEventListener('click', () => {
        if (state.engines.length <= 1) return;
        if (isCustom && !confirm(`Delete ${e.name || 'this engine'}? It will be removed from the Add menu too.`)) return;
        state.engines.splice(i, 1);
        if (isCustom) state.customEngines = state.customEngines.filter((x) => x.id !== e.id);
        if (!state.engines.some((x) => x.id === state.defaultEngine)) state.defaultEngine = state.engines[0].id;
        saveNow();
        renderEngineRows();
        renderSearch();
      });
      const tabLabel = el('label', 'tab-check');
      const tabBox = el('input');
      tabBox.type = 'checkbox';
      tabBox.checked = !!e.tab;
      tabBox.addEventListener('change', () => { e.tab = tabBox.checked; sumTab.hidden = !e.tab; syncCustom(e); saveNow(); renderSearch(); });
      tabLabel.append(tabBox, 'Tab');
      const url = field('url', 'Search URL, e.g. https://example.com/search?q=%s', 'eng-url');
      url.title = 'Search URL';
      const sug = field('suggest', 'Suggestions URL (optional), e.g. https://example.com/suggest?q=%s', 'eng-sug');
      sug.title = 'Suggestions URL';
      row.append(radio, field('name', 'Name'), field('keyword', 'Keyword'), tabLabel, del, url, sug);
      det.append(sum, row);
      return det;
    }));
    renderEngineAddMenu();
  }

  function syncCustom(e) {
    const i = state.customEngines.findIndex((x) => x.id === e.id);
    if (i >= 0) state.customEngines[i] = { ...e };
  }

  // "Add a search engine" menu: built-in engines and your own, minus any already in the list.
  function renderEngineAddMenu() {
    const active = new Set(state.engines.map((e) => e.id));
    const opt = (value, text) => { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; };
    const mine = state.customEngines.filter((e) => !active.has(e.id));
    const menu = $('#engineAddPick');
    menu.replaceChildren(opt('', 'Add a search engine…'));
    // Ready-made engines under their headings; the starting set's engines go under the heading that fits.
    const groupOf = (e) => e.group || (['google', 'ddg'].includes(e.id) ? 'Search engines' : 'Sites');
    for (const label of ['Search engines', 'AI answers', 'Sites', 'Shopping']) {
      const list = BUILTIN_ENGINES.filter((e) => groupOf(e) === label && !active.has(e.id));
      if (!list.length) continue;
      const g = document.createElement('optgroup');
      g.label = label;
      g.append(...list.map((e) => opt('b:' + e.id, e.name)));
      menu.append(g);
    }
    if (mine.length) {
      const g = document.createElement('optgroup');
      g.label = 'My engines';
      g.append(...mine.map((e) => opt('c:' + e.id, e.name)));
      menu.append(g);
    }
    menu.append(opt('new', 'Create a new engine…'));
  }

  // A custom suggestions URL on a new site needs the browser's OK before the extension can call it.
  function requestHostAccess(url) {
    if (!ext || !ext.permissions) return;
    let origin;
    try { origin = new URL(url.replace('%s', 'x')).origin + '/*'; } catch { return; }
    ext.permissions.contains({ origins: [origin] }, (has) => {
      if (!has) ext.permissions.request({ origins: [origin] }, () => void ext.runtime.lastError);
    });
  }

  // ----- categories (settings) -----
  function renderCatRows() {
    $('#groupOpts').hidden = !grouped();
    const cats = state.categories;
    $('#catRows').replaceChildren(...cats.map((c, i) => {
      const row = el('div', 'cat-row');
      const name = el('input');
      name.type = 'text';
      name.value = c.name;
      name.setAttribute('aria-label', 'Category name');
      name.addEventListener('change', () => { c.name = name.value.trim() || c.name; name.value = c.name; saveNow(); renderGrid(); });
      const n = state.shortcuts.filter((sc) => sc.cat === c.id).length;
      const count = el('span', 'cat-row-count', `${n} shortcut${n === 1 ? '' : 's'}`);
      const btn = (txt, title, fn, dis) => {
        const b = el('button', 'icon-btn', txt);
        b.type = 'button';
        b.title = title;
        b.disabled = !!dis;
        b.addEventListener('click', fn);
        return b;
      };
      const move = (d) => () => { cats.splice(i + d, 0, cats.splice(i, 1)[0]); saveNow(); renderCatRows(); renderGrid(); };
      row.append(name, count,
        btn('↑', 'Move up', move(-1), i === 0),
        btn('↓', 'Move down', move(1), i === cats.length - 1),
        btn('×', 'Delete this category (its shortcuts move to Other)', () => {
          if (n && !confirm(`Delete "${c.name}"? Its ${n} shortcut${n === 1 ? '' : 's'} will move to Other.`)) return;
          cats.splice(i, 1);
          state.shortcuts.forEach((sc) => { if (sc.cat === c.id) delete sc.cat; });
          saveNow();
          renderCatRows();
          renderGrid();
        }));
      return row;
    }));
    if (!cats.length) $('#catRows').append(el('p', 'hint', 'No categories yet. Add one, or sort your shortcuts automatically.'));
  }

  function setupCategorySettings() {
    $('#setGroup').addEventListener('change', (e) => {
      state.settings.groupTiles = e.target.checked;
      // First time on: file shortcuts by site type so there's something to see.
      if (e.target.checked && !state.categories.length) {
        const n = autoCategorize();
        $('#catStatus').textContent = n ? `Sorted ${n} shortcuts automatically. Rename, reorder or delete categories below.` : '';
      }
      saveNow();
      renderCatRows();
      renderGrid();
    });
    $('#setGroupMode').addEventListener('change', (e) => { state.settings.groupMode = e.target.value; saveNow(); renderGrid(); });
    $('#catAdd').addEventListener('click', () => {
      const c = { id: uid(), name: 'New category' };
      state.categories.push(c);
      saveNow();
      renderCatRows();
      renderGrid();
      const inputs = $('#catRows').querySelectorAll('input');
      inputs[inputs.length - 1].select();
    });
    $('#catAuto').addEventListener('click', () => {
      const n = autoCategorize();
      $('#catStatus').textContent = n ? `Sorted ${n} shortcut${n === 1 ? '' : 's'}.` : 'Nothing to sort: every shortcut either has a category or isn\'t a site it recognizes.';
      saveNow();
      renderCatRows();
      renderGrid();
    });
  }

  function setupSettings() {
    setupCategorySettings();
    const st = () => state.settings;
    const bind = (sel, prop, read) => $(sel).addEventListener('change', (e) => {
      st()[prop] = read(e.target);
      saveNow();
      applySettings();
      renderSearch();
      renderGrid();
      renderNews();
    });
    bind('#setBgMode', 'bgMode', (t) => t.value);
    $('#setSync').addEventListener('change', (e) => {
      state.settings.sync = e.target.checked;
      saveNow();
      if (state.settings.sync) { lastSyncView = null; setSyncStatus('Syncing…'); pullSync(); }
      else setSyncStatus('Sync is off. Changes stay on this computer.');
    });
    $('#setWeather').addEventListener('change', (e) => { st().weatherOn = e.target.checked; saveNow(); refreshWeather(); });
    $('#setUnits').addEventListener('change', (e) => { st().weatherUnits = e.target.value; saveNow(); refreshWeather(true); });
    $('#wFind').addEventListener('click', findPlaces);
    $('#wLoc').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findPlaces(); } });
    bind('#setSearchStyle', 'searchStyle', (t) => t.value);
    bind('#setTabsCorners', 'tabsCorners', (t) => t.value);
    bind('#setDockTop', 'dockTop', (t) => t.checked);
    bind('#setBgKind', 'bgKind', (t) => t.value);
    // The solid color and the Layout page color are the same setting, so each picker follows the other.
    $('#setSolidColor').addEventListener('input', (e) => {
      st().pageColor = e.target.value; st().bgKind = 'solid'; $('#setBgKind').value = 'solid';
      $('#setPageColor').value = e.target.value; saveNow(); applySettings();
    });
    bind('#setSearchTiles', 'searchTiles', (t) => t.value);
    bind('#setTabClick', 'tabClick', (t) => t.value);
    bind('#setHover', 'hoverSelect', (t) => t.checked);
    bind('#setHoverDelay', 'hoverDelay', (t) => Number(t.value) || 0);
    $('#setHover').addEventListener('change', () => { $('#setHoverDelay').disabled = !$('#setHover').checked; });
    $('#setHoverDelay').addEventListener('input', () => { $('#setHoverDelayVal').textContent = $('#setHoverDelay').value; });
    bind('#setEnterSite', 'enterOpensSite', (t) => t.checked);
    bind('#setSuggest', 'suggestions', (t) => t.checked);
    bind('#setCols', 'columns', (t) => Math.max(3, Math.min(16, Number(t.value) || 10)));
    bind('#setSize', 'tileSize', (t) => t.value);
    bind('#setTheme', 'theme', (t) => t.value);
    $('#setIcon').addEventListener('click', (e) => {
      const btn = e.target.closest('.app-icon');
      if (!btn) return;
      st().iconStyle = btn.dataset.style; saveNow(); applySettings(); renderIconChoices();
    });
    // Color pickers update the page while you drag; the reset button clears both.
    for (const [sel, prop] of [['#setAccent', 'accent'], ['#setPageColor', 'pageColor']]) {
      $(sel).addEventListener('input', (e) => {
        st()[prop] = e.target.value;
        if (prop === 'pageColor') $('#setSolidColor').value = e.target.value;
        else renderAccentSwatches();
        saveNow(); applySettings();
      });
    }
    $('#colorReset').addEventListener('click', () => {
      st().accent = null; st().pageColor = null; st().bgText = 'light'; st().bgTextColor = '#ffffff'; st().bgShade = 'soft';
      saveNow(); applySettings(); loadColorInputs();
    });
    // Text on background images: a preset, or your own color; and how strong its shadow is.
    $('#setBgText').addEventListener('change', (e) => { st().bgText = e.target.value; saveNow(); applySettings(); });
    $('#setBgTextColor').addEventListener('input', (e) => {
      st().bgTextColor = e.target.value; st().bgText = 'custom'; $('#setBgText').value = 'custom'; saveNow(); applySettings();
    });
    $('#setBgShade').addEventListener('change', (e) => { st().bgShade = e.target.value; saveNow(); applySettings(); });
    // Darken and blur: preview while dragging, save when the slider is let go.
    for (const [id, key] of [['#setBgDarken', 'bgDarken'], ['#setBgBlur', 'bgBlurPx']]) {
      $(id).addEventListener('input', (e) => { st()[key] = Number(e.target.value); showBgAmounts(); applySettings(); });
      $(id).addEventListener('change', () => saveNow());
    }
    bind('#setNewTab', 'newTab', (t) => t.checked);
    bind('#setClock', 'showClock', (t) => t.checked);
    bind('#set24', 'clock24', (t) => t.checked);
    $('#setTimerTone').replaceChildren(
      new Option('No sound', 'off'),
      ...SquareOneSounds.list.map((x) => new Option(x.name, x.id)),
    );
    $('#setTimerTone').addEventListener('change', (e) => {
      const v = e.target.value;
      st().timerSound = v !== 'off';
      if (v !== 'off') st().timerTone = v;
      saveNow();
    });
    bind('#setTimerRing', 'timerRing', (t) => Number(t.value));
    $('#setTimerVol').addEventListener('change', (e) => { st().timerVolume = Number(e.target.value); saveNow(); });
    // Test: plays the chosen sound for up to 5 seconds at the chosen volume; click again to stop.
    // (Kept apart from the real alarm, so it never touches the timer's state.)
    let testStop = null;
    $('#timerTest').addEventListener('click', () => {
      const b = $('#timerTest');
      if (testStop) { testStop(); return; }
      const tone = $('#setTimerTone').value === 'off' ? state.settings.timerTone : $('#setTimerTone').value;
      testStop = SquareOneSounds.play(tone, { seconds: Math.min(5, C.ringSeconds(state.settings)), volume: Number($('#setTimerVol').value) / 100 });
      b.textContent = 'Stop';
      testStop.onend = () => { b.textContent = 'Test'; testStop = null; };
    });

    $('#settingsBtn').addEventListener('click', () => openSettings(attentionTarget()));


    $('#engineAddPick').addEventListener('change', (ev) => {
      const v = ev.target.value;
      ev.target.value = '';
      if (!v) return;
      let e;
      if (v === 'new') {
        e = { id: uid(), name: 'New engine', url: 'https://example.com/search?q=%s', keyword: '', tab: true, suggest: '' };
        state.customEngines.push({ ...e });
      } else if (v.startsWith('b:')) {
        const { group, ...def } = builtinEngine(v.slice(2));
        e = def;
      } else {
        e = { ...state.customEngines.find((x) => x.id === v.slice(2)) };
      }
      state.engines.push(e);
      saveNow();
      renderEngineRows();
      renderSearch();
      if (v === 'new') {
        const rows = $('#engineRows').children;
        rows[rows.length - 1].querySelector('input[type="text"]').select();
      }
    });

    $('#bgUpload').addEventListener('click', () => $('#bgFile').click());
    $('#bgFile').addEventListener('change', async () => {
      const files = Array.from($('#bgFile').files);
      $('#bgFile').value = '';
      if (!files.length) return;
      $('#bgCount').textContent = `Adding ${files.length} image${files.length > 1 ? 's' : ''}…`;
      let first = null;
      let failed = 0;
      for (const file of files) {
        try {
          // Large photos are scaled to 2560px and saved as JPEG to keep storage small.
          const b = { id: uid(), src: await readImage(file, 2560, 'image/jpeg', 0.85) };
          bgs.push(b);
          if (!first) first = b;
        } catch (e) { failed++; }
      }
      saveBgs();
      if (first) showBg(first.id);
      else renderBgGallery();
      if (failed) alert(`${failed} file${failed > 1 ? 's' : ''} could not be read as an image.`);
    });
    $('#bgRemove').addEventListener('click', () => {
      if (!confirm(`Remove all ${bgs.length} background images?`)) return;
      bgs = [];
      saveBgs();
      applySettings();
      renderBgGallery();
    });

    $('#exportBtn').addEventListener('click', async () => {
      const clean = JSON.parse(JSON.stringify(state));
      clean.shortcuts.forEach((s) => { delete s.iconCache; (s.items || []).forEach((x) => delete x.iconCache); });
      await Promise.all(bgs.map(withBgSrc)); // a tab reads only the images it has shown
      clean.backgrounds = bgs.filter((b) => b.src).map(({ thumb, t, ...b }) => b);
      const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
      const a = el('a');
      a.href = URL.createObjectURL(blob);
      a.download = `square-one-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('#importBtn').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', async () => {
      const file = $('#importFile').files[0];
      $('#importFile').value = '';
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!data || !Array.isArray(data.shortcuts)) throw new Error('No shortcuts found in that file.');
        if (!confirm(`Replace your current new tab page with ${data.shortcuts.length} shortcuts from this backup?`)) return;
        const { backgrounds, ...rest } = data;
        state = normalize(rest);
        if (Array.isArray(backgrounds)) bgs = backgrounds.filter((b) => b && b.src).map(({ thumb, t, ...b }) => ({ ...b, id: uid() }));
        migrateSingleBg();
        saveBgs();
        saveNow();
        pickBackground();
        renderAll();
        $('#settings').close();
      } catch (e) { alert('Could not import: ' + e.message); }
    });
    $('#resetBtn').addEventListener('click', () => {
      if (!confirm('Reset all shortcuts, search engines and settings to the defaults? Export a backup first if you want to keep them.')) return;
      state = newInstall();
      bgs = [];
      saveBgs();
      saveNow();
      pickBackground();
      renderAll();
      $('#settings').close();
    });
  }

  // Opens Settings, optionally scrolling to and focusing one field.
  function openSettings(focusSel) {
    const s = state.settings;
    $('#setWeather').checked = s.weatherOn;
    $('#setUnits').value = s.weatherUnits;
    $('#wLoc').value = s.weatherPlace ? s.weatherPlace.label : '';
    $('#wResults').replaceChildren();
    updateWeatherHint();
    $('#setSearchStyle').value = s.searchStyle;
    $('#setTabsCorners').value = s.tabsCorners;
    $('#setSearchTiles').value = s.searchTiles;
    $('#setTabClick').value = s.tabClick;
    $('#setHover').checked = s.hoverSelect;
    $('#setHoverDelay').value = s.hoverDelay;
    $('#setHoverDelay').disabled = !s.hoverSelect;
    $('#setHoverDelayVal').textContent = s.hoverDelay;
    $('#setSuggest').checked = s.suggestions;
    $('#setEnterSite').checked = s.enterOpensSite;
    $('#setCols').value = s.columns;
    $('#setSize').value = s.tileSize;
    $('#setTheme').value = s.theme;
    renderIconChoices();
    loadColorInputs();
    $('#setNewTab').checked = s.newTab;
    $('#setClock').checked = s.showClock;
    $('#setDockTop').checked = !!s.dockTop;
    $('#setBgKind').value = s.bgKind === 'solid' ? 'solid' : 'images';
    $('#set24').checked = s.clock24;
    $('#setTimerTone').value = s.timerSound ? s.timerTone : 'off';
    $('#setTimerRing').value = String(s.timerRing);
    $('#setTimerVol').value = s.timerVolume;
    $('#setBgMode').value = s.bgMode;
    $('#setSync').checked = s.sync !== false;
    $('#setSync').disabled = !syncApi;
    setSyncStatus(!syncApi ? 'Sync works only when the page is installed as an extension.'
      : s.sync === false ? 'Sync is off. Changes stay on this computer.' : (syncStatus || 'Sync is on.'));
    $('#setGroup').checked = !!s.groupTiles;
    $('#setGroupMode').value = s.groupMode;
    $('#catStatus').textContent = '';
    renderCatRows();
    $('#setDocs').checked = s.docsOn !== false;
    $('#setNews').checked = s.newsOn;
    $('#setNewsNewTab').checked = s.newsNewTab;
    $('#setNewsImages').checked = s.newsImages;
    $('#setNewsBlur').checked = s.newsBlur;
    $('#setNewsReplace').checked = s.newsReplaceRead;
    $('#setNewsRise').value = s.newsRise === 'row15' ? 'row15' : 'half';
    $('#setNewsSort').value = s.newsSort;
    $('#setNewsFill').checked = s.newsFillRows;
    $('#setNewsFill').disabled = s.newsSort !== 'source';
    $('#setNewsPer').value = String(s.newsPerFeed);
    $('#setNewsCols').value = String(s.newsCols || 'auto');
    $('#setNewsRefresh').value = String(s.newsRefresh);
    $('#feedAddStatus').textContent = '';
    renderBgGallery();
    renderEngineRows();
    renderFeedRows();
    renderIconCopyRow();
    $('#settings').showModal();
    if (focusSel) {
      // Bring up the settings tab that holds the field (and open any fold it's in), then show it.
      const f = $(focusSel);
      if (f) {
        if (globalThis.SquareOneSettingsTabs) SquareOneSettingsTabs.show(f);
        for (let d = f.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
        (f.closest('.set') || f).scrollIntoView({ block: 'center' });
        f.focus();
      }
    }
  }

  // Clicking the dimmed backdrop closes a dialog.
  function setupDialogs() {
    document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        if (d.id === 'folderPanel') closeFolder(); else d.close();
      }
    }));
  }

  function renderAll() {
    applySettings();
    renderSearch();
    renderGrid();
    fitSearchBox();
    refreshWeather(); // uses the saved reading unless it's over 30 minutes old
    refreshNews(); // likewise
    refreshDocs();
  }

  // A new tab's picture starts decoding as soon as it's read from storage, while the rest of the page is set
  // up. Until it's ready, its small preview is painted instead (stretched, so it looks softly blurred), and
  // the page can show at once; the full picture replaces it a moment later.
  let bgDecoded = null;
  let previewFor = null; // the image whose preview is standing in
  function predecodeBg(b) {
    if (!b || !b.src) return;
    if (b.thumb) previewFor = b.id;
    const img = new Image();
    img.decoding = 'async';
    img.src = b.src;
    bgDecoded = img.decode().then(() => true, () => false).then((ok) => {
      if (previewFor === b.id) {
        previewFor = null;
        if (pageBg === b.id) applySettings();
      }
      if (ok) setTimeout(() => makeThumb(b.id, img), 1500); // images saved before previews existed
    });
  }

  // Saves a 96px preview of an image (from its decoded picture) once, for later tabs.
  function makeThumb(id, img) {
    const b = bgs.find((x) => x.id === id);
    if (!b || b.t || !img.naturalWidth) return;
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = Math.max(1, Math.round(96 * img.naturalHeight / img.naturalWidth));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const thumb = c.toDataURL('image/jpeg', 0.7);
    stSet({ [BG_THUMB + id]: thumb }).then(() => {
      const cur = bgs.find((x) => x.id === id); // another tab may have changed the list meanwhile
      if (!cur) return stRemove([BG_THUMB + id]);
      cur.thumb = thumb;
      cur.t = 1;
      saveBgs();
    }).catch(() => { /* try again next time it's shown */ });
  }

  // The page stays hidden (plain gray, style.css) until it's set up, so a new tab never flashes the
  // unstyled page. It shows at once over the picture's preview; without one (an image that hasn't been
  // shown since previews were added), it waits for the picture itself, but no more than 150ms.
  function reveal() {
    const show = () => {
      document.documentElement.classList.add('ready');
      // autofocus can't reach the search box while it's hidden, so put the keyboard there now.
      if (document.activeElement === document.body) $('#q').focus();
    };
    if (!bgDecoded || previewFor || !document.body.classList.contains('has-bg')) return show();
    Promise.race([bgDecoded, new Promise((r) => setTimeout(r, 150))]).then(show);
  }

  // Leaving for a site with its own zoom level, the browser (Brave, at least) can switch this tab to that
  // zoom before the site's page arrives, so Square One flashes bigger or smaller. From the moment the page
  // starts to leave, CSS zoom undoes any change, so it looks the same until the site replaces it. If the
  // page stays after all (the load is cancelled, or Back brings it out of the cache), the browser puts
  // the zoom back and this lets go.
  function holdZoomWhileLeaving() {
    const root = document.documentElement;
    let dpr0 = null;
    let timer = null;
    const fix = () => {
      const r = dpr0 / devicePixelRatio;
      root.style.zoom = Math.abs(r - 1) < 0.001 ? '' : String(r);
    };
    const stop = () => {
      if (dpr0 === null) return;
      dpr0 = null;
      clearTimeout(timer);
      window.removeEventListener('resize', fix);
      root.style.zoom = '';
    };
    window.addEventListener('beforeunload', () => {
      if (dpr0 !== null) return;
      dpr0 = devicePixelRatio;
      window.addEventListener('resize', fix);
      timer = setTimeout(stop, 10000); // the load stalled or was dropped: zooming this page works normally again
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) stop(); });
  }

  async function init() {
    holdZoomWhileLeaving();
    // Everything the first draw needs, in one storage read. The background images come after, one image.
    let all = {};
    try { all = await stGet([KEY, BG_LIST_KEY, BG_LAST_KEY, NEWS_KEY, CLOCK_KEY]); } catch (e) { /* defaults */ }
    load(all[KEY]);
    await loadBgs(all);
    loadNews(all[NEWS_KEY]);
    loadClock(all[CLOCK_KEY]);
    pickBackground();
    const startBg = state.settings.bgKind !== 'solid' && bgs.find((b) => b.id === pageBg);
    if (startBg) {
      const keys = [BG_IMG + startBg.id, ...(startBg.t ? [BG_THUMB + startBg.id] : [])];
      const got = await stGet(keys).catch(() => ({}));
      startBg.src = got[keys[0]] || null;
      if (keys[1]) startBg.thumb = got[keys[1]] || null;
      predecodeBg(startBg);
    }
    saveNow();
    setupSync();
    pullSync(); // async; re-renders if another computer changed something
    setupWeather();
    setupSearch();
    // The grid's width changes with the window, so the search box follows it.
    new ResizeObserver(fitSearchBox).observe($('#grid'));
    // The news starts below the page's main area (tiles and Google Docs). The Docs row fills in after the
    // page has drawn, so whenever that area changes size, move the news to match.
    new ResizeObserver(() => layoutNews()).observe($('main'));
    new ResizeObserver(() => layoutNews()).observe($('#newsList')); // a row's height is known once cards arrive
    setupEditor();
    setupFolders();
    setupSettings();
    setupDialogs();
    setupClock();
    setupNews();
    setupFooterTip();
    setupNewsSettings();
    setupFindImages();
    setupIconCopyRow();
    setupExternalDrop();
    watchExternalChanges();
    renderAll();
    reveal();
    setTimeout(copyRemoteIcons, 3000); // after the page (and a first sync pull) has settled
    updateAttention();
    setInterval(() => refreshWeather(), 5 * 60 * 1000);
    setInterval(() => refreshDocs(), 5 * 60 * 1000);
    setInterval(() => refreshNews(), 60 * 1000);
    window.addEventListener('pagehide', () => {
      if (saveTimer) saveNow();
      if (syncTimer) pushSync(); // send now rather than lose it (the flag covers it if this doesn't finish)
    });
  }

  init();
})();
