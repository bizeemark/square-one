# Square One

A local new tab page: shortcuts, search engines, weather and news.

A new install starts with the search pill, large tiles eight across, the dark theme, a 24-hour clock, and news grouped by source. All of it can be changed in Settings; updating never changes a page you've already set up.

## Install in Brave or Chrome (makes it your new tab)

1. Open `brave://extensions` (or `chrome://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this `square-one` folder.
4. Open a new tab. If the browser asks whether you meant to change your new tab page, click **Keep it**.

After editing the files, click the reload ↻ icon on the extension card. Shortcuts and settings are not affected.

## Use

- **Add:** click the dashed **+** tile, or drag a link or address-bar URL onto the grid.
- **Edit or delete:** hover a tile and click **⋯**.
- **Reorder:** drag tiles.
- **Categories (optional):** in **Settings → Categories**, turn on **Group shortcuts into categories**. The first time, known sites are filed automatically (Social, Video, Shopping, Money, News, Google, and so on; addresses on your network go under Homelab). Rename, reorder, add or delete categories there. Drag a tile into another section (onto a tile, empty space or the heading; an Other section appears while dragging) to move it, or pick a category in the shortcut editor. A category you choose this way is kept; automatic sorting never moves it back. Sections can be **Always expanded** or **Collapsed until clicked** (each computer remembers which ones you opened).
- **Groups:** drag a tile and hold it over the middle of another tile's icon until that tile grows and rings, then drop it: the two become a group, which opens so you can name it. Hold more tiles over a group to add them. A group's tile shows up to four of its icons; click it to open its tiles in a panel over the page. In the panel, click the name to rename the group, drag tiles to reorder them, use ⋯ to edit one, or drag a tile out of the panel onto the page to take it out of the group (it lands next to the group). A group left with one tile turns back into that tile. Dropping a tile near another tile's edge (or without holding) still just moves it there. Groups sit in categories like any tile, and sync and back up with your shortcuts.
- **Search engine:** hover a tab above the search box for a moment to select it, then type. (Settings → Search can switch to a compact menu inside the box, or to a search pill alone whose engine list opens to its left when you hover the engine button. The tabs box has a tight top and round bottom by default; Settings → Search → Tabs box corners can make all four corners the same.) Type `!y cats` to search a different engine once, or press Enter with nothing typed to open the selected engine's site (Settings → Search can turn that off). With the search pill alone, typing `!` opens the engine list: keep typing a keyword or name to narrow it, move with ↑/↓, and press Tab, Enter or Space to use that engine for one search (Backspace in the empty box goes back). Alt+↓ opens the same list at any time, keeps what you've already typed, and changes the selected engine. Choose which engines appear as tabs, their keywords, and their order (drag them) in Settings. **Add a search engine** in Settings → Search offers ready-made ones: Brave Search, Bing, Startpage, Ecosia, Kagi, Qwant and Yahoo; Perplexity, ChatGPT and Claude; and Google Images, Google Maps, Amazon, Reddit, X, GitHub and Wolfram|Alpha.
- **Gmail and Drive search:** Gmail (`!gm`) and Google Drive (`!dr`) are included as engines.
- **Suggestions:** appear as you type, from whichever engine is selected. Use ↑/↓ to pick one and Enter to search. They only work when the page is installed as an extension, because the extension has permission to call each engine's suggestion service. Each keystroke goes to the selected engine, without cookies. Turn them off in Settings → Search.
- **Keep the top row in view:** Settings → Layout → *Keep the top row in view*. Once the search box reaches the top it locks there, and a band matching the background fades in behind the row so the tiles and news fade out as they scroll under it.
- **Focus the search box:** press `/`. On a new tab the cursor starts in the address bar; that's how the browser handles new-tab extensions.
- **Settings** (gear, bottom right): the sections are tabs down the left (Layout, Appearance, Clock and weather, Categories, Background, Search, News and Docs, Sync and backup), each setting with a short note beside its control. The search box at the top finds any setting, search engine or news source; pick a result (or press Enter) to jump to it. Press `/` to get to the search box. **Appearance** has the theme, accent color (ready-made colors or any color), page color and tab icon.
- **Backgrounds:** in Settings → Background, click **Add images…** (you can pick several at once). Choose whether each new tab shows a random image, the next one in order, or always the same one. To show a solid color instead, set **Show** to *A solid color* and pick the color; your images stay saved, and choosing *My images* or clicking a thumbnail brings them back. **Find images online…** searches Wallhaven (no key needed) or Pixabay (paste your free API key from pixabay.com/api/docs; free keys give pictures up to 1280px wide) for wallpapers, with quick topics like Forest, Sunset or Aurora, a sort order per source, and switches for art only and anime-style art; click a result to add it to your images and again to remove it. Click a thumbnail to show it now; hover one and click × to remove it.

## Hiding Brave's "Start Page | Customize Brave" footer

Brave (like Chrome) adds this bar to any new tab page an extension provides, so the page can't remove it. Try these in order:

1. Click **Customize Brave** in the footer and look for a footer setting in the panel that opens.
2. Open `brave://flags`, search for **footer**, set **NTP Footer** to *Disabled*, and relaunch.
3. Last resort: a browser policy. Note this makes Brave show "Managed by your organization":

   ```bash
   sudo mkdir -p /etc/brave/policies/managed && echo '{"NTPFooterExtensionAttributionEnabled": false}' | sudo tee /etc/brave/policies/managed/startpage.json
   ```

- **Search tabs:** drag them to reorder. Clicking one opens that site's home page, or, with **Settings → Search → Clicking a tab** set to *Just selects it*, picks it for searching (Ctrl-click or middle-click still opens the site).
- **While typing a search:** tiles slide down to halfway, or with **Settings → Search → While typing a search** set to *Hide the tiles*, fade away completely.
- **Timer, stopwatch and alarm clock:** click the clock to switch between the clock, a countdown timer, a stopwatch and an alarm clock. For the timer, **Set** picks its length (presets, or type `25`, `2:30` or `1:30:00`). For the alarm, **Set** picks the time and whether it repeats every day; **Turn on/off** arms it. While the plain clock is showing, a line under it lists the alarm (when set), the timer and the stopwatch (when running) with their current values; click a line to open that one. Start/pause, reset and set are round icon buttons. With nothing set or running, the date shows under the clock instead (e.g. Dec 08, 2026). Everything keeps running across new tabs and browser restarts. When the timer or alarm goes off you get a notification and the alarm sound, even with no Square One tab open. Pick the sound (Chime, Digital alarm, Bell, Gentle rise, Buzzer, Siren or none), how long it rings (once up to 10 minutes) and its volume in **Settings → Clock and weather**, and use **Test** to hear it. Stop it with **Stop alarm** under the clock, Esc, or the notification; the alarm clock can also **Snooze** for 10 minutes.
- **Weather:** the card in the top right shows the current temperature, conditions and today's high/low from [Open-Meteo](https://open-meteo.com) (free, no account). Set your city or ZIP code in **Settings → Clock and weather**; click it to switch to a 3-day forecast (conditions, high/low and chance of rain or snow; the icon goes by 7 am to 7 pm) and back, or Ctrl-click for the full forecast. It refreshes every 30 minutes, and only the place's coordinates are sent.
- **Google Docs:** a row under the shortcuts with your pinned docs first, then up to 8 recent ones. Hover a doc and click the pin to keep it there (click again to unpin); drag pinned docs to reorder them. Recent docs come from this browser's history (the `history` permission), so they only cover docs opened in this profile over the last 60 days. Nothing is sent anywhere. Turn the row off in **Settings → Google Docs**.
- **News:** scroll down below the shortcuts for articles from RSS feeds (Google News top stories, Ars Technica, The Verge, BBC World and Hacker News to start). Click **Sources** to turn sources on or off, or add a website (its feed is found for you), a feed address, or a topic, which lists matching feeds from Google News, Hacker News and Reddit (you pick which to add; Reddit asks for permission first). New sites ask the browser for permission to read them. Articles refresh every 30 minutes; read ones are dimmed. Turn off pictures or the whole feed in **Settings → News**. **Articles per row** there sets 2 to 6 cards per row, or *Fit the window* (a narrow window still shows fewer). The **Popular sources** card in Settings → News and Docs, below your own sources, lists 280 well-known feeds in 14 categories (World, US, Politics, Business & finance, Tech, Science, Health, Sports, Entertainment, Fashion & beauty, Home & DIY, Food, Travel, Blogs) to add with one click; type in its search box (say *golf* or *home repair*) to search them all. Dropping a website address into the news source box lists its feeds, and a keyword search finds articles on that site.
- **High-res icons:** in a shortcut's editor, click **Find a high-res icon online…**. It searches Dashboard Icons and selfh.st icons (good for homelab gear such as Proxmox, OPNsense and TrueNAS), Simple Icons (brand logos), and the website's own icons. Click a result to use it. A copy is saved in the page, so it works offline.

## Sync

**Settings → Sync and backup** (on by default) syncs shortcuts, search engines and settings through your browser account: Chrome to Chrome through Google, Brave to Brave through Brave Sync. Brave only syncs extension data if its sync settings include extensions. Chrome and Brave don't sync with each other; use Export/Import for that.

- **Not synced:** uploaded images (backgrounds and custom icon files), because sync allows only about 100 KB. Other computers show the site's own icon instead. Icons picked with **Find a high-res icon online** do sync.
- **First sync:** the first computer to sync sets the shared copy. Other computers adopt it when they load the page.

## Backup and moving between browsers

Use **Settings → Sync and backup → Export** to save a JSON file (it includes your images), and **Import** to load it into another browser or profile.

## Without the extension

Opening `startpage.html` directly also works (for example as your Home page), but it stores data separately from the extension copy.
