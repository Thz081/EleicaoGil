import type { Response } from "express";
import PDFDocument from "pdfkit";

export type PdfDoc = PDFKit.PDFDocument;

export function setPdfHeaders(res: Response, filename: string, inline = false) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `${inline ? "inline" : "attachment"}; filename="${filename}"`
  );
  res.setHeader("Cache-Control", "no-store");
}

export function createPdf(): PdfDoc {
  return new PDFDocument({ size: "A4", margin: 50 });
}

export function header(doc: PdfDoc, title: string) {
  doc.fillColor("#0b5ed7").fontSize(18).text(title);
  doc.moveDown(0.4);
  doc.fillColor("#334155").fontSize(10).text("Sistema de Eleição — Apuração (Admin)");
  doc.moveDown(0.6);
  doc.fillColor("#000");
  line(doc);
}

export function section(doc: PdfDoc, title: string) {
  doc.moveDown(0.6);
  doc.fillColor("#0b5ed7").fontSize(13).text(title);
  doc.moveDown(0.2);
  doc.fillColor("#000");
}

export function line(doc: PdfDoc) {
  const y = doc.y;
  doc
    .moveTo(50, y)
    .lineTo(545, y)
    .strokeColor("#e6e9ef")
    .lineWidth(1)
    .stroke();
  doc.strokeColor("#000");
  doc.moveDown(0.6);
}
