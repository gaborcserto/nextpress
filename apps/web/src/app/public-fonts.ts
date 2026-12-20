import {
  Archivo,
  Bricolage_Grotesque,
  Inter,
  Newsreader,
  Source_Serif_4,
} from "next/font/google";

/*
 * The families named in the approved V40 and V35 references. next/font self-hosts them from
 * /_next/static, so the public site makes no runtime request to Google. Variable fonts keep one
 * file per style and subset, and a face is downloaded only when text uses it, so the layout
 * applies only the active template's variables.
 *
 * Latin Extended covers Hungarian, including ő and ű. The optical-size and width axes are kept
 * because the references request them; italic is kept for blockquotes and tags.
 */

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  preload: false,
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  variable: "--font-source-serif",
  style: ["normal", "italic"],
  axes: ["opsz"],
  preload: false,
});

const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  variable: "--font-archivo",
  axes: ["wdth"],
  preload: false,
});

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  variable: "--font-bricolage",
  axes: ["opsz", "wdth"],
  preload: false,
});

const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  variable: "--font-newsreader",
  style: ["normal", "italic"],
  axes: ["opsz"],
  preload: false,
});

const minimalFontClassNames = [inter.variable, sourceSerif.variable].join(" ");

const magazineFontClassNames = [
  archivo.variable,
  bricolageGrotesque.variable,
  newsreader.variable,
].join(" ");

/** Class names that expose only the families the active template uses. */
export function publicFontClassNames(template: string) {
  return template === "magazine"
    ? magazineFontClassNames
    : minimalFontClassNames;
}
