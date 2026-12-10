import { createSupportTicket, listMySupportTickets } from './support.service.js';

export async function getMySupportTickets(req, res, next) {
  try {
    const tickets = await listMySupportTickets(req.user.id);
    res.status(200).json({ success: true, tickets });
  } catch (err) {
    next(err);
  }
}

export async function postCreateSupportTicket(req, res, next) {
  try {
    const ticket = await createSupportTicket({
      userId: req.user.id,
      bookingCode: req.body?.bookingCode,
      category: req.body?.category,
      subject: req.body?.subject,
      description: req.body?.description,
    });
    res.status(201).json({ success: true, ticket });
  } catch (err) {
    next(err);
  }
}
