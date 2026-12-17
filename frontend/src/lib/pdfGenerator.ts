import { toast } from "sonner";
import { tr } from "./i18n/browser";
export const generatePDF = async (elementId: string, filename: string) => {
  try {
    const element = document.getElementById(elementId);
    if (!element) {
      console.error('Element not found');
      return;
    }

    // Capture the HTML content of the receipt
    const htmlContent = element.innerHTML;

    // Create a new window for printing
    const printWindow = window.open('', '_blank', 'width=800,height=900');
    if (!printWindow) {
      toast.warning(tr("common.print.popup"));
      return;
    }

    printWindow.document.write(`
      <html lang="${element.lang}" dir="${element.dir}">
        <head>
          <style>
            @media print {
              @page { margin: 0; size: auto; }
              body { margin: 1.6cm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
            body {
              font-family: system-ui, -apple-system, sans-serif;
            }
          </style>
        </head>
        <body>
          ${htmlContent}
        </body>
      </html>
    `);

    printWindow.document.close();
    // Set as text: a name typed by staff must not be read as HTML.
    printWindow.document.title = filename;
    printWindow.focus();
    
    // Give it a tiny delay to load fonts and images before printing
    setTimeout(() => {
      printWindow.print();
    }, 500);

  } catch (err) {
    console.error('Error generating PDF:', err);
    toast.error(tr("common.print.failed"));
  }
};
