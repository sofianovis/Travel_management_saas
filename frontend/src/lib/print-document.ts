import { toast } from "sonner";
import { tr } from "./i18n/browser";

/**
 * Takes a rendered document out of the app: to the print window (paper or
 * PDF), or into a picture. Only its HTML goes out, without the app's
 * stylesheet, so documents carry inline styles.
 */

/** Pages to print; the same squeezed on one A4 page when it fits; A4 pages laid out to the millimetre (badges); or a picture to send. */
export type PrintOutput = "pages" | "onePage" | "sheets" | "picture";

const FONT = "font-family: system-ui, -apple-system, sans-serif;";
/** A4 at 96 dots per inch. */
const PAGE = { width: 794, height: 1122 };
/** Narrower than a page, so the text stays readable on a phone. */
const PICTURE_WIDTH = 620;
/** Below this the text is too small to read on paper: the document takes several pages instead. */
const SMALLEST_ZOOM = 0.7;

export async function produceDocument(element: HTMLElement, title: string, output: PrintOutput) {
  try {
    if (output === "picture") await sendPicture(await toPicture(element), title);
    else if (output === "sheets") openSheets(element, title);
    else openPrintWindow(element, title, output === "onePage");
  } catch (error) {
    console.error("The document could not be produced:", error);
    toast.error(tr("common.print.failed"));
  }
}

/** Pages that hold their own margins: nothing around them, and nothing moved or squeezed. */
function openSheets(element: HTMLElement, title: string) {
  printIn(
    title,
    `<!doctype html>
    <html lang="${element.lang}" dir="${element.dir}">
      <head>
        <style>
          @page { margin: 0; size: A4 portrait; }
          body { margin: 0; ${FONT} -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        </style>
      </head>
      <body>${element.innerHTML}</body>
    </html>`,
  );
}

/**
 * The margins are not the page's (`@page`), because browsers print the date
 * and the address in those. They are the head and foot of a table, which are
 * repeated on every page. Parts marked `data-page` each start on a new page
 * (a list for each hotel): each is a table of its own, because browsers do not
 * all start a page inside one.
 */
function openPrintWindow(element: HTMLElement, title: string, onePage: boolean) {
  const margin = onePage ? "1cm" : "1.6cm";
  const parts = Array.from(element.querySelectorAll(":scope > [data-page]"), (part) => part.outerHTML);
  printIn(
    title,
    `<!doctype html>
    <html lang="${element.lang}" dir="${element.dir}">
      <head>
        <style>
          @page { margin: 0; size: ${onePage ? "A4" : "auto"}; }
          body { margin: 0; ${FONT} -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .sheet { width: ${onePage ? `${PAGE.width}px` : "100%"}; table-layout: fixed; border-collapse: collapse; }
          .sheet > * > tr > td { height: ${margin}; padding: 0 ${margin}; }
          .sheet + .sheet { break-before: page; }
        </style>
      </head>
      <body>
        ${(parts.length > 0 ? parts : [element.innerHTML])
          .map(
            (part) => `<table class="sheet">
          <thead><tr><td></td></tr></thead>
          <tbody><tr><td><div class="content">${part}</div></td></tr></tbody>
          <tfoot><tr><td></td></tr></tfoot>
        </table>`,
          )
          .join("")}
      </body>
    </html>`,
    onePage ? fitOnePage : undefined,
  );
}

/** Opens a window with this page and prints it. `prepare` runs just before. */
function printIn(title: string, html: string, prepare?: (page: Document) => void) {
  const printWindow = window.open("", "_blank", "width=800,height=900");
  if (!printWindow) return void toast.warning(tr("common.print.popup"));

  printWindow.document.write(html);
  printWindow.document.close();
  // Set as text: a name typed by staff must not be read as HTML.
  printWindow.document.title = title;
  printWindow.focus();

  // A short delay, to load the fonts and the logo; the photos of a group may take longer.
  setTimeout(async () => {
    await Promise.all(Array.from(printWindow.document.images, (image) => image.decode().catch(() => undefined)));
    prepare?.(printWindow.document);
    printWindow.print();
  }, 500);
}

/** The largest size at which the document fits on one page; its normal size when none does. */
function fitOnePage(page: Document) {
  const sheet = page.querySelector<HTMLElement>(".sheet");
  const content = page.querySelector<HTMLElement>(".content");
  if (!sheet || !content) return;
  // Counted in hundredths, so the steps stay exact.
  for (let zoom = 100; zoom >= SMALLEST_ZOOM * 100; zoom -= 2) {
    content.style.zoom = String(zoom / 100);
    if (sheet.offsetHeight <= PAGE.height) return;
  }
  content.style.zoom = "1";
}

/** A PNG twice as fine as the screen, and as high as needed. */
async function toPicture(element: HTMLElement): Promise<Blob> {
  // Laid out in a frame of its own, away from the app's stylesheet, to know its height.
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = `position: fixed; top: 0; left: -10000px; border: 0; width: ${PICTURE_WIDTH}px; height: ${PAGE.height}px;`;
  document.body.append(frame);
  try {
    const page = frame.contentDocument;
    if (!page) throw new Error("No frame to lay the picture out");
    page.write('<!doctype html><html><body style="margin: 0"></body></html>');
    page.close();
    const sheet = page.createElement("div");
    sheet.lang = element.lang;
    sheet.dir = element.dir;
    sheet.style.cssText = `${FONT} box-sizing: border-box; width: ${PICTURE_WIDTH}px; padding: 28px; background: white;`;
    sheet.innerHTML = element.innerHTML;
    page.body.append(sheet);
    // A logo that cannot be read is left out.
    await Promise.all(Array.from(page.images, (image) => image.decode().catch(() => image.remove())));

    const width = PICTURE_WIDTH;
    const height = Math.ceil(sheet.getBoundingClientRect().height);
    // Phones refuse a canvas over 16 million dots.
    const scale = Math.min(2, Math.sqrt(16_000_000 / (width * height)));
    const size = { width: Math.floor(width * scale), height: Math.floor(height * scale) };
    // Control characters, as in texts pasted from Word, are not allowed in a drawing.
    const drawn = new XMLSerializer().serializeToString(sheet).replace(/[^\P{Cc}\t\n\r]/gu, " ");
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${width} ${height}">` +
      `<foreignObject width="${width}" height="${height}">${drawn}</foreignObject></svg>`;
    const drawing = new Image();
    drawing.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await drawing.decode();

    const canvas = Object.assign(document.createElement("canvas"), size);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to draw the picture on");
    context.fillStyle = "white";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(drawing, 0, 0);
    const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!picture) throw new Error("The picture is empty");
    return picture;
  } finally {
    frame.remove();
  }
}

/** On a phone, opens the share menu (WhatsApp and others); elsewhere, or if it is refused, downloads the picture. */
async function sendPicture(picture: Blob, title: string) {
  // Characters that file names may not hold.
  const name = `${title.replace(/[\\/:*?"<>|]+/g, " ").trim()}.png`;
  const file = new File([picture], name, { type: picture.type });
  const onPhone = window.matchMedia("(pointer: coarse)").matches;
  if (onPhone && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      // Closed by the person: nothing more to do.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast.success(tr("common.print.pictureSaved"));
}
