/**
 * Compute itemized Indian GST Tax Invoice breakdown (SAC 999654) for a confirmed booking.
 * - Convenience Fee carries 18% GST inclusive (9% CGST + 9% SGST).
 * - F&B Snacks carry 5% GST inclusive (2.5% CGST + 2.5% SGST).
 */
export function buildGstInvoiceBreakdown(booking) {
  if (!booking) return null;

  const subtotal = Math.max(0, Number(booking.subtotal) || 0);
  const discountAmount = Math.max(0, Number(booking.discountAmount) || 0);
  const ticketNetSubtotal = Math.max(0, subtotal - discountAmount);

  const convenienceFeeGross = Math.max(0, Number(booking.convenienceFee) || 0);
  const feeBase = Number((convenienceFeeGross / 1.18).toFixed(2));
  const feeTax = Number((convenienceFeeGross - feeBase).toFixed(2));
  const feeCgst = Number((feeTax / 2).toFixed(2));
  const feeSgst = Number((feeTax - feeCgst).toFixed(2));

  const snacksGross = Math.max(0, Number(booking.snacksTotal) || 0);
  const snacksBase = Number((snacksGross / 1.05).toFixed(2));
  const snacksTax = Number((snacksGross - snacksBase).toFixed(2));
  const snacksCgst = Number((snacksTax / 2).toFixed(2));
  const snacksSgst = Number((snacksTax - snacksCgst).toFixed(2));

  const totalCgst = Number((feeCgst + snacksCgst).toFixed(2));
  const totalSgst = Number((feeSgst + snacksSgst).toFixed(2));
  const totalTax = Number((totalCgst + totalSgst).toFixed(2));
  const grandTotal = Number(booking.totalAmount) || 0;

  return {
    invoiceNumber: `INV-${booking.bookingCode || 'BMS'}`,
    sacCode: '999654',
    issuedAt: booking.createdAt || new Date().toISOString(),
    ticketNetSubtotal,
    discountAmount,
    convenienceFeeGross,
    feeBase,
    feeCgst,
    feeSgst,
    snacksGross,
    snacksBase,
    snacksCgst,
    snacksSgst,
    totalCgst,
    totalSgst,
    totalTax,
    grandTotal,
    walletAmountUsed: Number(booking.walletAmountUsed) || 0,
    giftCardAmountUsed: Number(booking.giftCardAmountUsed) || 0,
    giftCardCode: booking.giftCardCode || '',
    passFeeSaved: Number(booking.passFeeSaved) || 0,
    customerGstin: booking.customerGstin || '',
    companyName: booking.companyName || '',
  };
}
