# Browser

Stemma has a browser of its own: web pages open in tabs, beside your notes if you like.

## Using it

- Cmd/Ctrl+T (File > New Browser Tab) opens a new web tab; type an address or what to search for in the address bar.
- Web links in notes and PDFs open here.
- In a page, Cmd/Ctrl+F finds, Cmd/Ctrl+L goes to the address bar, Cmd/Ctrl+R reloads, and Cmd/Ctrl+[ and ] go back and forward.
- Drag a web tab beside a note to read and write at once.
- Next to the address bar, choose More (⋯) > Keep This Page Here. Web tabs and the Web Page panel share one list. Choose More > Kept here in either place to open a saved page. To remove the current page, choose More > Stop Keeping This Page Here.

Settings > Browser sets the search engine and the home page, whether web links open in Stemma, and clears browsing data (which signs you out of every site).

## Page Dark Mode

If a site has no dark mode, click the half-dark circle beside the address bar or choose More (⋯) > Page Dark Mode. The web panel in the side bar has the same menu option.

As in the PDF viewer, white backgrounds turn dark and black text turns light while colors keep roughly the same hue. This also affects pictures and videos. Clippings keep their original content. The switch applies only to the current tab and stays on when you reload or follow a link in that tab. Click again to restore the original colors.

## The web panel of the side bars

The side bars also have a Web Page tab (the globe; on the right bar unless you move it; View > Web Page), for music, a live lecture, or a timer page:

- The first time it shows a start page: type an address or words to search for, or click a page kept there or a suggestion (YouTube Music, SoundCloud, NetEase Cloud Music, QQ Music, Bilibili, YouTube).
- Bringing another tab to the front, putting the bar away, or dragging the tab to the other bar does not reload the page: the music plays on. While the page plays sound, its tab has a small speaker.
- In the side bar, choose More (⋯) > Start Page to return to your saved pages and suggestions. To silence the page for a while, choose More > Mute Page.
- The next time Stemma starts, the tab comes back at the page it showed (without playing by itself). Hide This Tab, from the tab's menu, closes the page.
- It shares sign-ins, the ad blocker and extensions with the web tabs.
- Sites that play only protected (DRM) music, such as Spotify and Apple Music, do not play here, as the built-in browser has no Widevine; YouTube Music, SoundCloud and NetEase Cloud Music do.

## Clipping pages

The page you are reading can become a Markdown note: click the scissors in the toolbar, choose File > Clip Web Page to a Note, or right-click the page. Select part of it first (right-click, Clip Selection to a Note) to clip only that.

- Only the article is kept (by Readability, as Firefox's reader view does), without menus, ads or comments.
- Math on the page (KaTeX, MathJax 2 and 3, Wikipedia's MathML) is turned back into `$…$` and `$$…$$`; what cannot be read stays as text.
- Pictures are downloaded into the attachments folder, with the browser's own sign-ins, and linked as `![[picture]]`; tables, code blocks (with their language), task lists, strikethrough and highlights come across too.
- The note's properties hold the title, the address it came from, the author, the date it was published, the date it was clipped and a summary, tagged `clippings`.

Notes go into the folder "Clippings" of the open folder, named for the page's title, with a number added when the name is taken. Settings > Browser > Clipping changes the folder (empty puts notes at the top) or keeps pictures as links to the web. Right-clicking a picture on a page also offers Recognize Text and Math in Image; see [Recognizing text and math in pictures](03-math.md#recognizing-text-and-math-in-pictures).

## Blocking ads

Ads and trackers are blocked with EasyList and EasyPrivacy, updated once a week; this can be turned off under Settings > Browser.

## Extensions

Chrome extensions can be installed from the Chrome Web Store, or loaded from a folder, a `.zip` or a `.crx` on your computer; their buttons are in the toolbar. Extensions that block with Chrome's newer `declarativeNetRequest` rules (such as uBlock Origin Lite) block nothing here; the Chromium version of uBlock Origin works.

## Signing in to Google

You can sign in to a Google account in the built-in browser. Should Google refuse, a bar above the page offers Sign in with the system browser.
