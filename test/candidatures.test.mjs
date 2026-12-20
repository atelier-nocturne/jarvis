import test from 'node:test'; import assert from 'node:assert/strict'; import { utile } from '../candidatures.mjs';
test('tri local des mails de candidature, sans token', () => {
  const m = (objet, de = 'x@y.com', env) => utile({ objet, de, env }, ['initech']);
  for (const o of ['Votre candidature chez Acme', 'Your application to Globex', 'Thank you for applying', 'Invitation à un entretien', 'Re: stage avril 2027']) assert.ok(m(o), o);
  assert.ok(m('Mise à jour', 'no-reply@myworkday.com')); assert.ok(m('Bonjour Alex', 'Anna <anna@initech.com>')); assert.ok(m('Candidature stage IA', 'moi', true));
  assert.ok(!m('Entretien : 7 réponses qui coûtent le poste', 'Actus <newsletter@emails.hellowork.com>'));
  for (const o of ['12 nouvelles offres de stage pour toi', 'Votre facture', 'Verification code', 'Salon de l’alternance']) assert.ok(!m(o), o);
});
