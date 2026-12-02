export interface StaticPageContent {
  title: string;
  description: string;
  sections: Array<{ heading: string; body: string }>;
}

export const STATIC_PAGES: Record<string, StaticPageContent | undefined> = {
  about: {
    title: 'About Romeo Farmstay',
    description: 'Curated private farmhouses across India with live availability and verified hosts.',
    sections: [
      {
        heading: 'Our Mission',
        body: 'Romeo Farmstay connects families and groups with private countryside retreats backed by real-time availability, transparent INR pricing, and dependable local hospitality.',
      },
      {
        heading: 'Built for Certainty',
        body: 'Unlike manual inquiry listings, every farmhouse calendar on Romeo Farmstay is server-verified so your selected dates are held exclusively while you complete checkout.',
      },
    ],
  },
  contact: {
    title: 'Contact & Support',
    description: 'Reach Romeo Farmstay guest support.',
    sections: [
      {
        heading: 'Guest Support',
        body: 'For booking assistance, cancellations, or payment queries, please have your booking reference (e.g. RF-...) ready and visit My Bookings or email support@romeofarmstay.local.',
      },
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    description: 'Answers about booking modes, OTP checkout, payments, and cancellations.',
    sections: [
      {
        heading: 'Do I need an account before booking?',
        body: 'No. You can search, inspect quotes, and complete checkout as a guest using a quick 6-digit SMS OTP verification.',
      },
      {
        heading: 'What is the difference between Instant Booking and Request to Book?',
        body: 'Instant Booking confirms immediately upon verified payment. Request to Book sends your request to the farmhouse host first; you only pay after approval.',
      },
      {
        heading: 'How does check-in and check-out counting work?',
        body: 'Check-in is inclusive and check-out is exclusive—for example, 10 Dec to 11 Dec reserves the single night of 10 Dec.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    description: 'Romeo Farmstay platform terms of service.',
    sections: [
      {
        heading: 'Bookings & House Rules',
        body: 'Each reservation is governed by the price snapshot and house rules displayed at checkout. Guest counts must not exceed the confirmed capacity.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    description: 'How Romeo Farmstay handles guest information.',
    sections: [
      {
        heading: 'Data Protection',
        body: 'Mobile numbers and email addresses are used strictly for booking verification, receipts, and stay updates. Payment card/UPI credentials are handled directly by Razorpay.',
      },
    ],
  },
  'cancellation-policy': {
    title: 'Cancellation & Refund Policy',
    description: 'How cancellation fees and refunds are calculated.',
    sections: [
      {
        heading: 'Policy Snapshot',
        body: 'Every booking locks its applicable cancellation cutoff and fee schedule at confirmation. Eligible refunds are processed through Razorpay and tracked until gateway confirmation.',
      },
    ],
  },
};
