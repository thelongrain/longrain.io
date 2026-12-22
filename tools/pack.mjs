/* Packs into a script the picture of the village, which is needed as pixels. A
   page opened from disk may show a picture but not read it, and one
   on a server may do both; packed like this they work the same in both places.
   And into a stylesheet the type, so that no word is ever seen in another one.
     bun tools/pack.mjs                                                        */
import { readFileSync, writeFileSync } from "node:fs";
const A = new URL("../assets/", import.meta.url).pathname;
const note = "/* made by tools/pack.mjs */\n(window.LR=window.LR||{})";
writeFileSync(A + "js/village.js", note + ".village=" + JSON.stringify(readFileSync(A + "img/village.svg", "utf8")) + ";\n");
writeFileSync(A + "css/type.css", "/* made by tools/pack.mjs from fonts/figtree-latin.woff2 (OFL-Figtree.txt) */\n@font-face{font-family:\"Figtree\";src:url(data:font/woff2;base64," +
  readFileSync(A + "fonts/figtree-latin.woff2").toString("base64") + ") format(\"woff2\");font-weight:300 900;font-style:normal;font-display:block}\n");
