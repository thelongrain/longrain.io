# longrain.io

The home page of [Long Rain](https://longrain.io/), an independent software
lab. One static page: no framework, no build step, nothing fetched from
elsewhere. Open `index.html` and it works.

```
index.html               the page: every word of it is here
assets/js/scene.js       the landscape, as shapes
assets/js/world.js       paints it in WebGL: rain, mist, water
assets/js/site.js        joins the page to the picture: scrolling, menu, films
assets/js/bird.js        Arin's hummingbird
assets/js/village.js     the village, packed from assets/img/village.svg
assets/js/page.js        the phone menu of legal.html
assets/css/site.css      the layout
assets/css/type.css      Figtree, packed from assets/fonts
assets/css/still.css     what changes without JavaScript
favicon.svg, favicon.ico  the icon, and the same for what does not read SVG
404.html                 what any other address shows
legal.html               who we are in law, and privacy
robots.txt, sitemap.xml  for search engines
llms.txt                 who we are and what we make, for AI assistants
.well-known/security.txt  how to report a security problem
CNAME, .nojekyll         for GitHub Pages
```

The village in `legal.html` (`village-tall` and `harbour`, in `assets/img`) is
the one of the front page as `world.js` paints it, without the rain: two
pictures of the canvas, in AVIF and in WebP. If the village changes, they have
to be taken again.

After changing `village.svg` or the typeface, pack them again:

```sh
bun tools/pack.mjs
```

To look at one thing at a time, add to the address: `?nointro` skips the
entrance, `?flat` paints without WebGL, `?hud` shows the position and the
frames per second, `?y=1200` starts there.

The facts about each product are in three places: on the page, in the JSON-LD
in its head, and in `llms.txt`. Change them together.

`legal.html` says that the site stores nothing in the browser and loads nothing
from elsewhere. If that changes, change the page first.

`security.txt` has an expiry date, as its standard asks (RFC 9116). Renew it
before December 2027.

The typeface is [Figtree](https://github.com/erikdkennedy/figtree), under the
SIL Open Font License (`assets/fonts/OFL-Figtree.txt`).
