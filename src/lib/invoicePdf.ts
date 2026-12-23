import { jsPDF } from 'jspdf';
import type { Invoice, OrderItem } from '@/src/types/khata';

export function downloadInvoicePdf(invoice: Invoice, items: OrderItem[]): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  // Deep Navy Header Bar
  doc.setFillColor(11, 18, 32);
  doc.rect(0, 0, pageWidth, 92, 'F');

  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('SMART KHATA', 40, 44);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text("Your Family's Digital Finance & Grocery Companion", 40, 64);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('TAX / DIGITAL INVOICE', pageWidth - 40, 44, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, pageWidth - 40, 64, { align: 'right' });

  y = 124;
  doc.setTextColor(15, 23, 42);

  // Two-column metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('SOLD BY (SHOPKEEPER)', 40, y);
  doc.text('BILLED TO (HOUSEHOLD)', pageWidth / 2 + 10, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(invoice.shopName, 40, y);
  doc.text(invoice.familyName, pageWidth / 2 + 10, y);
  y += 14;
  doc.setTextColor(71, 85, 105);
  doc.text(invoice.shopAddress || 'Local Store', 40, y);
  doc.text(`Order Ref: ${invoice.orderId}`, pageWidth / 2 + 10, y);
  y += 14;
  doc.text(`Phone: ${invoice.shopPhone || '-'}`, 40, y);
  const dateStr = invoice.createdAt
    ? invoice.createdAt.toDate().toLocaleString('en-IN')
    : new Date().toLocaleString('en-IN');
  doc.text(`Date: ${dateStr}`, pageWidth / 2 + 10, y);

  y += 30;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, pageWidth - 40, y);
  y += 18;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(40, y - 12, pageWidth - 80, 24, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('ITEM', 50, y + 3);
  doc.text('STATUS', 250, y + 3);
  doc.text('QTY', 330, y + 3);
  doc.text('RATE (INR)', 400, y + 3, { align: 'right' });
  doc.text('AMOUNT (INR)', pageWidth - 50, y + 3, { align: 'right' });
  y += 26;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const item of items) {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    const label = item.alternativeAccepted && item.alternativeName
      ? `${item.alternativeName} (alt)`
      : item.name;
    const price = item.alternativeAccepted && item.alternativePrice > 0
      ? item.alternativePrice
      : item.unitPrice;
    const qty = item.availability === 'unavailable' && !item.alternativeAccepted ? 0 : item.availableQty || item.requestedQty;
    const total = item.availability === 'unavailable' && !item.alternativeAccepted ? 0 : item.totalPrice;

    doc.setTextColor(15, 23, 42);
    doc.text(label.slice(0, 34), 50, y);
    doc.setTextColor(71, 85, 105);
    doc.text(item.availability.toUpperCase(), 250, y);
    doc.text(`${qty} ${item.unit}`, 330, y);
    doc.text(`Rs. ${price.toFixed(2)}`, 400, y, { align: 'right' });
    doc.setTextColor(15, 23, 42);
    doc.text(`Rs. ${total.toFixed(2)}`, pageWidth - 50, y, { align: 'right' });
    y += 18;
    doc.setDrawColor(241, 245, 249);
    doc.line(40, y - 6, pageWidth - 40, y - 6);
  }

  y += 16;
  const sumX = pageWidth - 220;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal:', sumX, y);
  doc.text(`Rs. ${invoice.subtotal.toFixed(2)}`, pageWidth - 50, y, { align: 'right' });
  y += 18;
  doc.text('Delivery / Extra Charges:', sumX, y);
  doc.text(`Rs. ${invoice.extraCharges.toFixed(2)}`, pageWidth - 50, y, { align: 'right' });
  y += 12;
  doc.setDrawColor(203, 213, 225);
  doc.line(sumX, y, pageWidth - 40, y);
  y += 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(11, 18, 32);
  doc.text('Grand Total:', sumX, y);
  doc.setTextColor(5, 150, 105);
  doc.text(`Rs. ${invoice.grandTotal.toFixed(2)}`, pageWidth - 50, y, { align: 'right' });

  y += 38;
  doc.setFillColor(248, 250, 252);
  doc.rect(40, y - 14, pageWidth - 80, 44, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`PAYMENT METHOD: ${invoice.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : 'Online (Razorpay)'}`, 52, y + 3);
  doc.text(`PAYMENT STATUS: ${invoice.paymentStatus.toUpperCase()}`, 52, y + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text('This is a computer-generated digital invoice from Smart Khata.', pageWidth / 2, 800, { align: 'center' });

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
