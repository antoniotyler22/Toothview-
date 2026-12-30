// Every kind of dental visit and surgery the app offers, grouped. English is the stored value; i18n.js translates it.
export const VISITS = {
  'Checkups and cleaning': ['Exam and X-rays', 'Cleaning', 'Deep cleaning (scaling and root planing)', 'Fluoride treatment', 'Sealants', 'Oral cancer screening'],
  'Fillings and repairs': ['Filling', 'Crown', 'Inlay or onlay', 'Bonding', 'Chipped tooth repair', 'Root canal', 'Root canal retreatment'],
  'Gums': ['Gum treatment', 'Gum graft', 'Gum surgery (flap)', 'Crown lengthening'],
  'Oral surgery': ['Extraction', 'Surgical extraction', 'Wisdom teeth removal', 'Apicoectomy', 'Bone graft', 'Sinus lift', 'Frenectomy', 'Biopsy', 'Jaw surgery'],
  'Replacing teeth': ['Implant', 'Implant crown', 'Bridge', 'Full dentures', 'Partial dentures', 'Denture repair or reline'],
  'Braces and aligners': ['Orthodontic consultation', 'Braces', 'Clear aligners', 'Braces adjustment', 'Retainer'],
  'Cosmetic': ['Whitening', 'Veneers', 'Smile consultation'],
  'Children': ["Child's first visit", 'Space maintainer', 'Baby tooth treatment'],
  'Jaw, sleep and sports': ['Jaw pain (TMJ)', 'Night guard', 'Sports mouthguard', 'Sleep apnea appliance'],
  'Urgent': ['Emergency visit', 'Toothache', 'Knocked-out tooth', 'Broken tooth', 'Swelling or infection', 'Lost filling or crown'],
  'Other': ['Consultation or second opinion', 'Sedation consultation', 'Follow-up after surgery'],
};
export const SURGERIES = [...VISITS['Oral surgery'], 'Implant', 'Gum graft', 'Gum surgery (flap)', 'Crown lengthening', 'Root canal'];
export const EMERGENCY = VISITS.Urgent;
