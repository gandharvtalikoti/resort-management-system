export const TC_VERSION = 'v1.0';

// Exact existing Room Categories and Room Names preserved from Buddha Village Guest Portal
export const ROOM_CATEGORIES = [
  {
    id: 'Lake View',
    label: '🌊 Lake View',
    rooms: ['Dhyana'],
  },
  {
    id: 'Garden View Rooms',
    label: '🌿 Garden View Rooms',
    rooms: ['Varada', 'Abhaya', 'Dharmachakra', 'Varda', 'Vitarka'],
  },
  {
    id: 'Tent Stay',
    label: '🏕 Tent Stay',
    rooms: ['Ananda', 'Anjali', 'Karana', 'Shanti'],
  },
  {
    id: 'Entire Property',
    label: '🏡 Entire Property',
    rooms: ['Whole Property'],
  },
] as const;

// Exact existing Celebration Venues & Time Slots preserved from BookAmenities.tsx
export const CELEBRATION_VENUES = [
  'Lake Side',
  'Lounge Area',
  'Amphitheater',
] as const;

export const CELEBRATION_TIME_SLOTS = [
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
] as const;

export const GOV_ID_TYPES = [
  'Aadhaar Card',
  'Passport',
  'Driving Licence',
  'Voter ID',
  'PAN Card',
] as const;

export const CAKE_FLAVOURS = [
  'Chocolate Truffle',
  'Black Forest',
  'Pineapple',
  'Butterscotch',
  'Red Velvet',
  'Vanilla',
  'Fresh Fruit',
  'White Forest',
  'Other',
] as const;

// Exact existing 28-clause Buddha Village Terms & Conditions preserved verbatim from GuestDeclaration.tsx
export const TC_TEXT = `GUEST DECLARATION & UNDERTAKING

At Buddha Village, we believe in harmony with nature, respect for people, and mindful living. To help us maintain a safe, peaceful, and lawful environment for everyone, we request all guests to read and sign the following declaration.

TERMS & CONDITIONS

1. I shall maintain respectful behavior towards the property, natural surroundings, staff members, and fellow guests at all times.
2. Consumption, possession, or use of drugs, narcotics, alcohol, or any illegal substances is strictly prohibited within the premises.
3. Buddha Village shall not be held responsible for any illegal or unlawful activities carried out by any guest or member of their group.
4. Entering, swimming in, or going close to the lake is strictly prohibited. Any violation is entirely at the guest's own risk, and the management will not be liable for accidents, injuries, or loss.
5. Guests are fully responsible for any damage caused to the property, infrastructure, furnishings, or natural environment and shall bear the cost of repair or replacement.
6. The management reserves the right to deny services or ask any guest to vacate the premises without refund in case of any violation.
7. Pets are allowed only for the Day Pass package and are not permitted for overnight stays.
8. All guests must present a valid government-issued ID proof at check-in.
9. Full payment must be made in advance to confirm the booking.
10. Guests must check out on or before the designated check-out time.
11. Eating, drinking, and smoking are strictly prohibited inside the rooms.
12. Outside food and beverages are not allowed.
13. Visitors not included in the booking are not allowed without prior management approval.
14. Quiet hours are from 10:00 PM to 7:00 AM.
15. Bonfires and outdoor activities are subject to weather conditions and management approval.
16. Children using the swimming pool must be supervised by an adult. Glass items are prohibited around the pool.
17. Guests are responsible for their personal belongings and valuables.
18. Parents/guardians are responsible for their children, pets, and baggage.
19. Please conserve electricity and water and do not litter or damage plants or wildlife.
20. Fireworks, open flames, sky lanterns, and hazardous materials are prohibited unless approved by management.
21. Parking is at the owner's risk.
22. The management may enter rooms for housekeeping, maintenance, emergencies, or safety inspections.
23. Lost and found items will be retained for a limited period; shipping costs are borne by the guest.
24. Commercial photography, filming, or drone operations require prior permission.
25. Any emergency, accident, or injury must be reported immediately.
26. Guests participating in activities and games must follow all safety instructions provided by the management. Failure to follow these instructions will be at the participant's own risk. Wearing a life jacket while kayaking is mandatory. Any participant who fails to wear a life jacket will do so at their own risk, and the participant and/or group will bear full responsibility for any consequences arising from such non-compliance.
27. For individual or group bookings, the person making the booking assumes responsibility for ensuring appropriate conduct by all members included in the booking.
28. By signing this declaration, guests agree to abide by all the Terms & Conditions. Buddha Village, its owners, management, and staff shall not be held liable for any consequences arising from a guest's violation of these Terms & Conditions.`;

export const TC_CLAUSES: string[] = TC_TEXT.split('\n')
  .filter((line) => /^\d+\./.test(line.trim()))
  .map((line) => line.replace(/^\d+\.\s*/, '').trim());
