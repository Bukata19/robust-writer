import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { STUDY_MAX_CHARS } from "./studyPlanner";
export async function importStudyFile(file: File) {
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Choose a file smaller than 10 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  let text = "";
  if (ext === "txt") text = await file.text();
  else if (ext === "docx") {
    const mammoth = await import("mammoth");
    text = (
      await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    ).value;
  } else if (ext === "pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const doc = await pdf.getDocument({ data: await file.arrayBuffer() })
      .promise;
    try {
      if (doc.numPages > 50)
        throw new Error("PDF exceeds 50 pages. Upload a shorter section.");
      for (let i = 1; i <= doc.numPages; i++) {
        const content = await (await doc.getPage(i)).getTextContent();
        const page = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ");
        if (page.trim().length < 15)
          throw new Error(
            `Page ${i} has no readable text. Scanned PDFs need text recognition first.`,
          );
        text += `\n[${file.name}, page ${i}]\n${page}`;
        if (text.length > STUDY_MAX_CHARS)
          throw new Error(
            "File exceeds 24,000 characters. Upload a shorter section.",
          );
      }
    } finally {
      await doc.destroy();
    }
  } else throw new Error("Choose PDF, DOCX or TXT.");
  if (!text.trim()) throw new Error("No readable text found in this file.");
  if (text.length > STUDY_MAX_CHARS)
    throw new Error(
      "File exceeds 24,000 characters. Upload a shorter section.",
    );
  return text.trim();
}
