import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db';
import { validate, wrap } from '../lib/http';
import { requireAuth } from '../middleware/auth';

export const supportRouter = Router();
supportRouter.use(requireAuth);

const ticketBody = z.object({
  category: z.enum(['PROBLEM', 'FEEDBACK', 'GRIEVANCE', 'QUESTION']),
  subject: z.string().trim().min(5).max(120),
  description: z.string().trim().min(15).max(3000),
}).strict();

// New tickets are private to the signed-in account; rate-limited at the API root.
supportRouter.post('/tickets', validate({ body: ticketBody }), wrap(async (req, res) => {
  const ticket = await prisma.supportTicket.create({
    data: { userId: req.user.id, ...req.body },
    select: { id: true, category: true, subject: true, description: true, status: true, createdAt: true },
  });
  res.status(201).json(ticket);
}));

supportRouter.get('/tickets', wrap(async (req, res) => {
  const items = await prisma.supportTicket.findMany({
    where: { userId: req.user.id },
    select: { id: true, category: true, subject: true, description: true, status: true, createdAt: true },
    orderBy: { createdAt: 'desc' }, take: 50,
  });
  res.json({ items });
}));
