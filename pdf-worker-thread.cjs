
// Setup global DOMMatrix mock required by pdfjs-dist in Node.js
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};

module.exports = async function({ pageNumber, buffer }) {
  try {
    const pdfjs = await import('pdfjs-dist');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableWorker: true,
    });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items.map((item) => item.str).join(" ");
    return { pageNumber, text, error: null };
  } catch (err) {
    return { pageNumber, text: "", error: err.message || String(err) };
  }
};
