'use strict';
const express = require('express');
const service = require('./service');
const { HttpError } = require('./errors');

const people = { ann: '1111', ben: '2222' }, open = new Set();
const app = express();
app.use(express.json());

const signedIn = (req, res, next) => {
  const who = /who=(\w+)/.exec(req.headers.cookie || '')?.[1];
  if (!open.has(who)) return next(new HttpError(401, 'Sign in first'));
  req.user = { id: who };
  next();
};
const wrap = (f) => (req, res, next) => { try { f(req, res); } catch (e) { next(e); } };

app.post('/api/session', wrap((req, res) => {
  if (people[req.body.user] !== req.body.pin) throw new HttpError(401, 'No');
  open.add(req.body.user);
  res.setHeader('set-cookie', `who=${req.body.user}; Path=/; HttpOnly`).status(204).end();
}));

const notes = express.Router();
notes.get('/', wrap((req, res) => res.json(service.list(req.user))));
notes.route('/:noteId')
  .get(wrap((req, res) => res.json(service.get(req.user, Number(req.params.noteId)))))
  .put(wrap((req, res) => res.json(service.change(req.user, Number(req.params.noteId), req.body.text))));
app.use('/api/notes', signedIn, notes);

app.use((e, req, res, next) => res.status(e.status || 500).json({ error: e.message }));
module.exports = app;
