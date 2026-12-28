const { HttpError } = require('./errors');
const notes = [{ id: 1, ownerId: 'ann', text: 'milk' }, { id: 2, ownerId: 'ben', text: 'bread' }];
const mine = (user, id) => {
  const note = notes.find((n) => n.id === id);
  if (!note) throw new HttpError(404, 'No such note');
  if (note.ownerId !== user.id) throw new HttpError(403, 'Not yours');
  return note;
};
module.exports = {
  list: (user) => notes.filter((n) => n.ownerId === user.id),
  get: mine,
  change(user, id, text) {
    const note = mine(user, id);
    if (!text) throw new HttpError(400, 'Empty');
    note.text = text;
    return note;
  },
};
