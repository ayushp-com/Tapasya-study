# Tapasya

A study tracker for students: time each subject, plan your week, and study alongside others.

**Live:** [tapasya.study](https://tapasya.study)

## Who it is for

Students preparing for JEE, NEET, UPSC, GATE, CAT, CUET, SSC and banking exams, and college students. Picking an exam sets up starter subjects and targets.

## Features

- **Subject timer** with per-subject targets and a daily goal
- **Planner and calendar** for tasks, deadlines and study hours
- **Analysis** of where your time went: today, last 7 days, last 30 days
- **Study groups** with invite codes and group chat
- **World view** showing who is studying now, plus a leaderboard
- **Community board** for suggestions, votes and replies
- **Share card** of your day, sized for stories
- **Focus insights** through the optional Tapasya Focus browser extension

## Tech stack

Next.js, React, TypeScript, Tailwind CSS, Supabase (auth, database, realtime), Vercel.

## Run locally

You need Node.js 20.9 or newer and a Supabase project.

```bash
git clone https://github.com/ayushp-com/Tapasya-study.git
cd Tapasya-study
npm install
```

Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Then start the app:

```bash
npm run dev
```

Open http://localhost:3000.

> **Note:** the database schema (tables, policies and functions) is not yet included in this repository, so a new Supabase project will not work fully without it.

## Contributing

Bug reports, ideas and pull requests are welcome. Open an issue first for larger changes.

## License

[MIT](LICENSE)
