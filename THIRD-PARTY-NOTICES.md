# Third-party notices

Stemma includes work adapted from the projects below. The packages Stemma depends on are not listed here; each comes with its own license in `node_modules`.

## Obsidian LaTeX Suite

The default math snippets in `src/renderer/src/editor/snippets/defaults.ts`, the snippet format, and the behavior of automatic fractions, of Tab inside math, and of Tab and Enter in matrices follow [Obsidian LaTeX Suite](https://github.com/artisticat1/obsidian-latex-suite). The snippets are adapted from its default snippets. The code that runs them was written for Stemma.

```
MIT License

Copyright (c) 2022 artisticat1

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## mendeleev

The atomic weights, electronegativities and electron configurations in `src/shared/chemistry/elements.ts` are taken from [mendeleev](https://github.com/lmmentel/mendeleev) by `scripts/generate-elements.py`.

```
The MIT License (MIT)

Copyright (c) 2015 Lukasz Mentel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## pymatgen

The ground-state term symbols and common oxidation states in `src/shared/chemistry/elements.ts` are taken from [pymatgen](https://github.com/materialsproject/pymatgen) by `scripts/generate-elements.py`.

```
The MIT License (MIT)
Copyright (c) 2011-2012 MIT & The Regents of the University of California,
through Lawrence Berkeley National Laboratory

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## iPad pairing QR code

The desktop generates the invitation locally with [qrcode.react](https://github.com/zpao/qrcode.react), which includes Project Nayuki’s [QR Code generator](https://www.nayuki.io/page/qr-code-generator-library).

```
ISC License

Copyright (c) 2015, Paul O’Shannessy

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.

MIT License

Copyright (c) Project Nayuki.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Excalidraw's fonts

The drawing board is [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT License, Copyright (c) 2020 Excalidraw), built into the app with its fonts, which are copied beside the app's page so that drawings look the same offline: Excalifont, Virgil, Xiaolai (from Xiaolai SC), Nunito, Lilita One, Cascadia Code, Liberation Sans and Assistant under the [SIL Open Font License 1.1](https://openfontlicense.org), and Comic Shanns under the MIT License. They are the files Excalidraw's package publishes, unchanged.

## Harper

The English spelling and grammar check is [Harper](https://github.com/Automattic/harper) (Apache License 2.0, by Elijah Potter and Automattic), whose `harper.js` package is built into the app; its WebAssembly, `harper_wasm_bg.wasm`, is copied beside the app's page unchanged, so that the check runs offline. The full license text is at <https://www.apache.org/licenses/LICENSE-2.0>.

## WordNet

The dictionary card and the synonyms come from [WordNet 3.1](https://wordnet.princeton.edu), Princeton University's lexical database of English, as published in the [`wordnet-db`](https://github.com/moos/wordnet-db) package. When the app is built, the database files are rewritten into a compact offline dictionary, `wordnet.txt.gz`, with a page index, `wordnet.pages.json`, beside the app's main process. The dictionary ends with the license below.

> WordNet 3.1 Copyright 2011 by Princeton University. All rights reserved.
>
> This software and database is being provided to you, the LICENSEE, by Princeton University under the following license. By obtaining, using and/or copying this software and database, you agree that you have read, understood, and will comply with these terms and conditions.:
>
> Permission to use, copy, modify and distribute this software and database and its documentation for any purpose and without fee or royalty is hereby granted, provided that you agree to comply with the following copyright notice and statements, including the disclaimer, and that the same appear on ALL copies of the software, database and documentation, including modifications that you make for internal use or for distribution.
>
> THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF MERCHANTABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE OF THE LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR OTHER RIGHTS.
>
> The name of Princeton University or Princeton may not be used in advertising or publicity pertaining to distribution of the software and/or database. Title to copyright in this software, database and any associated documentation shall at all times remain with Princeton University and LICENSEE agrees to preserve same.

## Color themes

The color themes are Stemma's own CSS; three of them take their color values from these palettes:

- Paper and Ink uses colors from [Flexoki](https://github.com/kepano/flexoki) (MIT License, Copyright (c) 2023 Steph Ango).
- Catppuccin uses the Latte and Mocha flavors of [Catppuccin](https://github.com/catppuccin/catppuccin) (MIT License, Copyright (c) 2021 Catppuccin).
- Rosé Pine uses the Dawn and Moon variants of the [Rosé Pine palette](https://github.com/rose-pine/palette) (MIT License, Copyright (c) mvllow).

Graph and Chalk is Stemma's own. Glacier and Nebula was drawn for Stemma after the accent and emphasis colors that the user had chosen in Obsidian; it copies no CSS from any Obsidian theme.

## Fonts

Stemma Rill and Stemma Mono are optional Beta fonts for **noncommercial use only (NC)**. Their [separate terms and data credits](src/renderer/public/stemma-fonts/LICENSE.txt) accompany the font files. Rill uses adapted G-source stroke data from [GlyphWiki](https://glyphwiki.org/), Unicode 17.0 Unihan character mappings and Andrew West’s BabelStone IDS descriptions. The [GlyphWiki](src/renderer/public/stemma-fonts/GlyphWiki-LICENSE.txt) and [Unicode](src/renderer/public/stemma-fonts/UNICODE-LICENSE.txt) licenses continue to apply to their respective data.

The following fonts are bundled unchanged from [Fontsource](https://fontsource.org) under the [SIL Open Font License 1.1](https://openfontlicense.org).

- Inter, Copyright 2016 The Inter Project Authors
- Atkinson Hyperlegible Next, Copyright 2020–2024 The Atkinson Hyperlegible Next Project Authors
- IBM Plex Sans, Copyright © 2017 IBM Corp. with Reserved Font Name "Plex"
- Source Sans 3, Copyright 2010–2020 Adobe, with Reserved Font Name "Source". All Rights Reserved. Source is a trademark of Adobe in the United States and/or other countries.
- Source Serif 4 and Source Code Pro, Copyright Adobe
- Literata, Copyright 2017 The Literata Project Authors
- Noto Sans SC and Noto Serif SC, Copyright Google LLC and Adobe
- LXGW WenKai (霞鹜文楷), Copyright 2021–2023 LXGW and 2020 The Klee Project Authors
- Smiley Sans (得意黑), Copyright 2022–2024 atelierAnchor, with Reserved Font Names Smiley and 得意黑
- JetBrains Mono, Copyright 2020 The JetBrains Mono Project Authors
- Fira Code, Copyright 2014–2020 The Fira Code Project Authors
- Cascadia Code, Copyright Microsoft Corporation
- Maple Mono, Copyright 2022 subframe7536, with Reserved Font Name Maple Mono

## Text editing

CodeMirror language packages for JSON, HTML, XML and CSS, Lezer JSON and XML, and Microsoft jsonc-parser use the MIT License.

~~~text
Copyright (C) 2018-2021 by Marijn Haverbeke <marijn@haverbeke.berlin> and others
Copyright (C) 2020 by Marijn Haverbeke <marijn@haverbeke.berlin>, Arun Srinivasan <rulfzid@gmail.com>, and others
Copyright (C) 2018 by Marijn Haverbeke <marijn@haverbeke.berlin> and others
Copyright (c) Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
~~~
