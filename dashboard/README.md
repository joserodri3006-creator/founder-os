This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser to see the result.

## GA4 Website-Analytics

The Founder OS dashboard reads Google Analytics 4 server-side through the
Analytics Data API. Configure these server-only environment variables in the
local `.env.local` and in Vercel:

```text
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_ANALYTICS_REFRESH_TOKEN=...
```

Optional property overrides are available per venture:

```text
GA4_PROPERTY_ONLINE_FIRST=428112397
GA4_PROPERTY_ITABA=552991039
GA4_PROPERTY_BLAZED_OUTFITTERS=467741453
GA4_PROPERTY_BRANDARY=...
GA4_PROPERTY_DROPLANE=...
GA4_PROPERTY_WORKNEST=...
```

The refresh token must belong to a Google account with `analytics.readonly`
access to the relevant GA4 properties. Never expose these values as
`NEXT_PUBLIC_*` variables.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
