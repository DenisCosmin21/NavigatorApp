// Pure helpers: what to say for each event (unit-tested in test/notify.test.js).

const who = person => (person && person.displayName) || 'Un prieten';

exports.friendRequest = from => ({
  kind: 'request',
  title: 'Cerere de prietenie',
  body: `${who(from)}${from && from.username ? ` (@${from.username})` : ''} vrea să fie prietenul tău.`,
});

/** live/<uid> changed: a new share or a new SOS deserves a message; updates don't. */
exports.liveChange = (before, after, person) => {
  if (!after) return null;
  if (after.sos && !(before && before.sos)) {
    return {kind: 'sos', title: `SOS · ${who(person)} cere ajutor`, body: 'Deschide harta ca să vezi unde este. În caz de pericol, sună la 112.'};
  }
  if (before) return null;
  return {
    kind: 'live',
    title: `${who(person)} îți arată locația`,
    body: after.dest ? `Pe drum spre ${after.dest}.` : 'Vezi pe hartă unde este.',
  };
};

/** "Am ajuns": the sender chose to tell their friends they reached a destination. */
exports.arrived = (person, dest) => ({
  kind: 'live',
  title: `${who(person)} a ajuns`,
  body: dest ? `A ajuns la ${dest}.` : 'A ajuns la destinație.',
});

/** Zone alert: the sender, while sharing their location, entered or left one of their places. */
exports.zone = (person, name, enter) => ({
  kind: 'live',
  title: enter ? `${who(person)} a ajuns la ${name}` : `${who(person)} a plecat de la ${name}`,
  body: 'Deschide harta ca să vezi unde este.',
});

exports.groupShare = (person, groupName) => ({
  kind: 'group',
  title: `${who(person)} partajează în „${groupName}”`,
  body: 'Vezi pe hartă unde sunt membrii grupului.',
});

exports.addedToGroup = (owner, groupName) => ({
  kind: 'group',
  title: `Grup nou: „${groupName}”`,
  body: `${who(owner)} te-a adăugat într-un grup. Partajează cu el din Locație live.`,
});

/** FCM data message (the app builds the notification itself, also when closed). */
exports.toMessage = (token, note) => ({
  token,
  data: {kind: note.kind, title: note.title, body: note.body},
  android: {priority: 'high', ttl: note.kind === 'sos' ? 3600 * 1000 : 900 * 1000},
});
