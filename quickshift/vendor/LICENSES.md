# vendor/ のライブラリ

`tools/build-vendor.mjs` が npm のパッケージから作ったもの。手で書き換えない。

## mediabunny 1.66.8

- 許諾：MPL-2.0
- 入手先：https://www.npmjs.com/package/mediabunny
- ソース：https://github.com/Vanilagy/mediabunny.git

## @mediabunny/mp3-encoder 1.66.8

- 許諾：MPL-2.0
- 入手先：https://www.npmjs.com/package/@mediabunny/mp3-encoder
- ソース：https://github.com/Vanilagy/mediabunny.git

## @mediabunny/flac-encoder 1.66.8

- 許諾：MPL-2.0
- 入手先：https://www.npmjs.com/package/@mediabunny/flac-encoder
- ソース：https://github.com/Vanilagy/mediabunny.git

## @mediabunny/aac-encoder 1.66.8

- 許諾：MPL-2.0
- 入手先：https://www.npmjs.com/package/@mediabunny/aac-encoder
- ソース：https://github.com/Vanilagy/mediabunny.git

## @jsquash/jpeg 1.6.0

- 許諾：Apache-2.0
- 入手先：https://www.npmjs.com/package/@jsquash/jpeg
- ソース：jamsinclair/jSquash

## @jsquash/webp 1.5.0

- 許諾：Apache-2.0
- 入手先：https://www.npmjs.com/package/@jsquash/webp
- ソース：jamsinclair/jSquash

## @jsquash/avif 2.1.1

- 許諾：Apache-2.0
- 入手先：https://www.npmjs.com/package/@jsquash/avif
- ソース：jamsinclair/jSquash

## @jsquash/oxipng 2.3.0

- 許諾：Apache-2.0
- 入手先：https://www.npmjs.com/package/@jsquash/oxipng
- ソース：jamsinclair/jSquash/packages/oxipng

## gifenc 1.0.3

- 許諾：MIT
- 入手先：https://www.npmjs.com/package/gifenc
- ソース：git://github.com/mattdesl/gifenc.git

```
The MIT License (MIT)
Copyright (c) 2017 Matt DesLauriers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.
```

## omggif 1.0.10

- 許諾：MIT
- 入手先：https://www.npmjs.com/package/omggif
- ソース：https://github.com/deanm/omggif

## utif2 4.1.0

- 許諾：MIT
- 入手先：https://www.npmjs.com/package/utif2
- ソース：github:photopea/UTIF.js

```
MIT License

Copyright (c) 2017 Photopea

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

## client-zip 2.6.0

- 許諾：MIT
- 入手先：https://www.npmjs.com/package/client-zip
- ソース：ssh://git@github.com/Touffy/client-zip.git

```
Copyright 2020 David Junger

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

MP3 のエンコーダーは LAME（LGPL-2.0 以降）、AAC のエンコーダーは FFmpeg、FLAC のエンコーダーは libFLAC をもとにしたもの。詳しくは各パッケージの README にある。

## FFmpeg.wasm core 0.13.0（ここには含めない）

- 許諾：GPL-2.0-or-later
- 必要なときだけ https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.13.0/dist/esm/ から読む
