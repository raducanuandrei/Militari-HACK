# SYNQ Connect: public preview and private pilot

Discover and the partner report should both open Connect with the same partner and editable invitation. An invitation draft is not a sent message. The public catalog can open official professional links and let users copy drafts; it does not open private accounts, write to inboxes, or send e-mail.

In the authenticated pilot, use the internal channel only for a provider-verified account linked to the exact catalog record for that artist. A published rate, date or term comes from that artist's opted-in booking profile and is not an accepted quote or a confirmed reservation. Leave missing or ambiguous values unconfirmed. Keep artist-entered terms in their original language.

For external contact, use an official contact destination or an address the sender enters and reviews. The app must never guess a mailbox or report that an e-mail was delivered merely because it was submitted. For real Gmail, follow [GMAIL.md](GMAIL.md): Auth0, HTTPS, Google consent, one worker, and a private persistent volume. The public Vercel catalog wrapper is not a production host for this pilot. Do not mount pilot messaging routes behind its public demo session.

## Acceptance checks

- Preview: Discover → artist → report → Connect, preserve the selected partner and language; no request to a mailbox or private messaging endpoint.
- Private pilot, synthetic accounts: an unrelated account cannot view or send to an existing thread. A participant can reply inside the same thread.
- An opted-in artist can update their rates, available dates and terms. Check an explicitly advertised date and an unknown date. An unlinked catalog record must not show a platform-owned rate.
- Gmail: test using a mock transport first. Verify exact recipient, subject and message in the preview; sending must require a distinct action. A failure or ambiguous response is not a reason to send again automatically.
- Keyboard, small phone and laptop: compare the same artist in RO and EN, open the report and return to the result, then enter Connect. User-provided text and source names do not change with the language switch.
