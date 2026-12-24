import { Router } from 'express';
import mongoose from 'mongoose';
import Project from '../models/Project.js';
import { auth, requireDb } from '../middleware/auth.js';
import { validPath } from '../../shared/ops.js';

const router = Router();
const MAX_FILES = 50;
const MAX_FILE_SIZE = 100_000;
const VALID_ACCESS = ['private', 'view', 'edit'];

router.use(requireDb, auth);

function validateFiles(files) {
  if (!Array.isArray(files) || files.length > MAX_FILES) {
    return `Projects can have at most ${MAX_FILES} files`;
  }
  for (const f of files) {
    if (!validPath(f?.path) || typeof f?.content !== 'string' || f.content.length > MAX_FILE_SIZE) {
      return 'Invalid file path or file exceeds 100 KB limit';
    }
  }
  return null;
}

async function loadOwnedProject(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: 'Invalid project ID' });
    return null;
  }
  const project = await Project.findById(req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return null;
  }
  if (!project.owner.equals(req.user.id)) {
    res.status(403).json({ error: 'Access denied' });
    return null;
  }
  return project;
}

router.get('/', async (req, res) => {
  const projects = await Project.find({ owner: req.user.id })
    .select('title linkAccess shareId updatedAt')
    .sort({ updatedAt: -1 });
  res.json(projects);
});

router.post('/', async (req, res) => {
  const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const title = (rawTitle || 'Untitled').slice(0, 100);
  const files = req.body?.files ?? [];

  const fileError = validateFiles(files);
  if (fileError) return res.status(400).json({ error: fileError });

  const project = await Project.create({
    owner: req.user.id,
    title,
    files: files.map((f) => ({ path: f.path, content: f.content })),
  });
  res.status(201).json(project);
});

router.get('/:id', async (req, res) => {
  const project = await loadOwnedProject(req, res);
  if (project) res.json(project);
});

router.put('/:id', async (req, res) => {
  const project = await loadOwnedProject(req, res);
  if (!project) return;

  if (req.body?.title !== undefined) {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 100) {
      return res.status(400).json({ error: 'Title must be 1-100 characters' });
    }
    project.title = title;
  }

  if (req.body?.files !== undefined) {
    const fileError = validateFiles(req.body.files);
    if (fileError) return res.status(400).json({ error: fileError });
    project.files = req.body.files.map((f) => ({ path: f.path, content: f.content }));
  }

  await project.save();
  res.json({
    _id: project._id,
    title: project.title,
    updatedAt: project.updatedAt,
  });
});

router.patch('/:id', async (req, res) => {
  const project = await loadOwnedProject(req, res);
  if (!project) return;

  if (req.body?.title !== undefined) {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 100) {
      return res.status(400).json({ error: 'Title must be 1-100 characters' });
    }
    project.title = title;
  }

  if (req.body?.linkAccess !== undefined) {
    if (!VALID_ACCESS.includes(req.body.linkAccess)) {
      return res.status(400).json({ error: 'linkAccess must be private, view, or edit' });
    }
    project.linkAccess = req.body.linkAccess;
  }

  await project.save();
  res.json(project);
});

router.delete('/:id', async (req, res) => {
  const project = await loadOwnedProject(req, res);
  if (!project) return;
  await project.deleteOne();
  res.json({ ok: true });
});

export default router;
