import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "dithering",
  index: "035",
  title: "Dithering",
  summary:
    "Turn a generated picture, or one of your own that never leaves your device, into black and white pixels with threshold, ordered Bayer, Floyd and Steinberg, or Atkinson dithering, and compare how much light each keeps.",
  blurb: "Turn a picture into black and white pixels four ways and compare the light kept.",
  tech: "TypeScript · Canvas 2D · ImageData",
  category: "Graphics",
  notes: [
    "With only black and white to work with, a grey can only be shown as a mix: so many white pixels in a patch, so much light. A plain threshold cannot mix at all, so every area of flat grey turns into one colour. Ordered dithering tiles a Bayer matrix over the picture and gives each pixel a different threshold, so a patch of grey switches on a fixed fraction of its pixels in a regular pattern. It is fast, every pixel is independent, and its cross hatch texture is easy to recognise.",
    "Error diffusion works one pixel at a time, in reading order. Each pixel is rounded to black or white, and the difference between what it was and what it became is pushed onto the neighbours it has not visited yet, in the proportions the grid shows. Floyd and Steinberg pass on all of the error, so the average tone of every region is kept. Atkinson, from the early Macintosh, passes on only six eighths: shadows and highlights fill in or blow out, but the midtones come out crisp. Serpentine rows, which run alternately left and right, stop the error from always drifting the same way.",
    "Where the arithmetic happens changes the result. Pictures are stored as sRGB values that are not proportional to light: a pixel stored at 50% grey emits about 21% of white’s light. Dither the stored values and half the pixels of that grey turn white, which looks far too bright from a distance. Dithering in linear light converts first, so the share of white pixels matches the light in the source. Switch it off and watch the difference readout grow.",
    "The readouts are computed from the pixels on screen. White pixels is the share of the result that is white; the light in the source is its average in linear terms; the local tone error averages both images over 5 by 5 squares and reports their mean difference. A chosen file is decoded by the browser from an object URL and is never sent anywhere.",
  ],
  controls: [
    "Method: threshold, Bayer, Floyd and Steinberg or Atkinson",
    "Pixel size: how large each dithered pixel is drawn",
    "Choose a picture: a file from your device, kept in this tab",
  ],
  added: "2026-12-03",
};
