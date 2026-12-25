// No-login, read-only info for the public profile page (https://sendmeu.app/@username). Only what the shared card shows.
import { Router } from 'express';
import { prisma } from '../lib/db';
import { notFound } from '../lib/errors';
import { wrap } from '../lib/http';
import { toAvatarUrl } from '../lib/storage';
import { USERNAME_RE, normUsername } from './common';

export const publicRouter = Router();

publicRouter.get('/profiles/:username', wrap(async (req, res) => {
  const username = normUsername(req.params.username);
  if (!USERNAME_RE.test(username)) throw notFound('This profile could not be found');
  const u = await prisma.user.findFirst({ where: { username: { equals: username, mode: 'insensitive' }, status: 'ACTIVE' }, include: { profile: true } });
  if (!u) throw notFound('This profile could not be found');
  res.json({
    name: u.fullName, username: u.username, verified: !!u.verified, isPrivate: !!u.isPrivate,
    avatar: toAvatarUrl(u.profile?.avatarThumbUrl || u.profile?.avatarUrl),
    bio: u.isPrivate ? '' : u.profile?.bio ?? '', // a private account shows only name, username and photo
  });
}));
