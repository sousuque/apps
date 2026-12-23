/* 単機能 URL の表。tools/build-pages.mjs がここから各ページを作る */
const I=(from,to,format)=>({kind:"image",set:{format},title:`${from} を ${to} に変換`,lead:`${from} を ${to} に変換します。品質と大きさを選べて、変換の前に見比べられます。`});
const V=(from,to,format,more="")=>({kind:"video",set:{format},title:`${from} を ${to} に変換`,lead:`${from} を ${to} に変換します。${more||"解像度・FPS・画質を選べます。"}`});
const A=(from,to,format)=>({kind:"audio",set:{format},title:`${from} を ${to} に変換`,lead:`${from} を ${to} に変換します。ビットレートとチャンネルを選べます。`});
export const ROUTES={
  "png-to-webp":I("PNG","WebP","webp"),"png-to-jpg":I("PNG","JPEG","jpeg"),"png-to-avif":I("PNG","AVIF","avif"),"jpg-to-webp":I("JPEG","WebP","webp"),"jpg-to-png":I("JPEG","PNG","png"),"jpg-to-avif":I("JPEG","AVIF","avif"),
  "webp-to-png":I("WebP","PNG","png"),"webp-to-jpg":I("WebP","JPEG","jpeg"),"avif-to-jpg":I("AVIF","JPEG","jpeg"),"svg-to-png":I("SVG","PNG","png"),"tiff-to-jpg":I("TIFF","JPEG","jpeg"),
  "image-compress":{kind:"image",set:{format:"webp",q:{webp:70}},title:"画像を軽くする",lead:"画像を圧縮してファイルサイズを小さくします。変換の前に、画質を見比べられます。"},
  "image-resize":{kind:"image",set:{format:"jpeg",q:{jpeg:88},size:"long",long:1920},title:"画像の大きさを変える",lead:"画像を、割合・長辺・幅と高さのどれかで縮めます。何枚でもまとめて変えられます。"},
  "mov-to-mp4":V("MOV","MP4","mp4"),"mkv-to-mp4":V("MKV","MP4","mp4"),"webm-to-mp4":V("WebM","MP4","mp4"),"mp4-to-webm":V("MP4","WebM","webm"),"mp4-to-gif":V("MP4","GIF","gif","幅・FPS・色数を選べます。"),"gif-to-mp4":V("GIF","MP4","mp4"),
  "video-compress":{kind:"video",set:{format:"mp4",res:720,quality:"low"},title:"動画を軽くする",lead:"動画を圧縮してファイルサイズを小さくします。解像度・FPS・ビットレートを選べます。"},
  "video-mute":{kind:"video",set:{format:"mp4",quality:"keep",mute:true},title:"動画から音声を消す",lead:"動画から音声だけを外します。映像は、できるかぎり再圧縮しません。"},
  "mp4-to-mp3":V("MP4","MP3","mp3","動画から音声だけを取り出します。"),
  "wav-to-mp3":A("WAV","MP3","mp3"),"flac-to-mp3":A("FLAC","MP3","mp3"),"m4a-to-mp3":A("M4A","MP3","mp3"),"mp3-to-wav":{...A("MP3","WAV","wav"),lead:"MP3 を WAV に変換します。サンプリング周波数とチャンネルを選べます。"}
};
