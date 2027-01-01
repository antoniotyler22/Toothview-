# ToothView
Guided dental photos from a patient's phone, reviewed and marked up by their dentist.

**Status: prototype.** Data stays in one browser. There are no accounts, and the Patient/Dentist switch is not security. Do not use with real patients.

Run: `python3 -m http.server 8000`, then open http://localhost:8000. Camera access needs HTTPS or localhost.

## Features
Invite links, live guide with last-photo overlay and auto-capture, video and voice notes, markers and freehand circles, saved replies, treatment plan and time booking, calendar reminders, aligner check-ins, healing checks, copyable visit note with teledentistry codes, photo kit list, Spanish patient side, kid mode, office numbers, saved unfinished checks, hands-free voice coach, sent/seen/answered tracker, cost estimate with insurance, plain-language explanations, family page with one reminder, English and Spanish on both sides, every dental visit and surgery type, patient and doctor profiles, visit requests, and in-app messaging. Profiles and messages are stored unencrypted on one device: not for real patient information until the secure server exists.

Texts are opened in the sender's own messaging app; nothing is sent automatically. Spanish wording and the ready-made explanation texts need review by a fluent speaker and the dentist. "Seen" and reply times work only on one device until there is a server.

## Before real patients
- HIPAA-eligible backend with a signed business associate agreement, logins, encryption, audit log.
- Consent form and privacy policy reviewed by a lawyer.
- No automated findings without FDA review: the FDA treats software that analyzes patients' intraoral photos to aid diagnosis as a regulated device (dental image analyzer, 21 CFR 872.1770).

## Server (Supabase)

Signed out, everything stays on the phone (demo mode). Signed in, checks, photos, messages, visits and profiles go to the Supabase project `toothview`.

- `supabase/schema.sql` and `supabase/calendar.sql`: tables, row level security, private photo bucket.
- `supabase/functions/schedule`: open appointment times, minus the dentist's linked calendar.
- `supabase/functions/calendar-feed`: private subscribe link showing ToothView visits (initials only). Deploy with JWT verification off.

### Before anyone uses it
1. In Supabase, Authentication: set the Site URL to where the app is hosted. Add custom SMTP (the built-in sender is very limited) or, for testing only, turn off "Confirm email".
2. Owner: add the person under Authentication > Users with their own password, then run the insert at the bottom of `supabase/owner.sql`. Deploy `functions/owner` with JWT verification off (it checks the owner itself).
3. Approve each dentist on the owner page (`#/owner`), or set `doctors.verified` to true in the table editor, after checking they are who they say.

### Before any real patient information
Not HIPAA ready yet. Needs Supabase Team plan, the HIPAA add-on, a signed BAA, MFA, point-in-time recovery, SSL enforcement, network restrictions, a privacy policy, account deletion, and a review by someone qualified.

## Care features

Healing check-ins, earlier openings, treatment plan approval and visit day (`js/care.js`, tables in `supabase/care.sql`). Offers and reminders show inside the app; there are no phone push alerts. The typed-name consent is a record of agreement, not a certified e-signature: have the office confirm it meets local rules. Each dentist writes their own care instructions and consent text on their profile.

## Accounts, notifications and records
- `supabase/extras.sql`: notification subscriptions, the server-only signing key table and the access log (`audit_log`, read it in the Supabase table editor).
- `supabase/functions/notify`: generic push alerts. The signing key is created on first use. On iPhone the app has to be added to the Home Screen.
- `supabase/functions/delete-account`: a person deletes their own account. Dentists with patient checks are refused.
- `js/privacy.js`: draft privacy notice. A lawyer has to review it.
- Password reset needs the app's address set as the Site URL in Supabase, Authentication.
- Not built: AI image analysis (needs a paid AI service, sends photos to it, and can need FDA clearance) and HIPAA setup (paid plan and a signed agreement).
