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
