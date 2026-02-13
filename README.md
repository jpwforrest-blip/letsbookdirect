# DirectStay - Find Direct Booking Links for Vacation Rentals

Find direct booking links for properties listed on Airbnb, Booking.com, and VRBO. Save 10-15% by booking direct and avoiding platform fees.

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Set up API keys

Copy the example environment file:

```bash
cp .env.example .env
```

Then edit `.env` with your credentials:

#### Google Custom Search API

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project (or select existing)
3. Enable the **Custom Search API**
4. Go to **Credentials** → **Create Credentials** → **API Key**
5. Copy the API key into `GOOGLE_API_KEY` in `.env`

#### Custom Search Engine

1. Go to [Programmable Search Engine](https://programmablesearchengine.google.com/)
2. Click **Add** to create a new search engine
3. Under "Sites to search", select **Search the entire web**
4. Name it anything (e.g., "DirectStay Search")
5. Create and copy the **Search engine ID** into `GOOGLE_CX` in `.env`
6. In the search engine settings, enable **Image Search**

### 3. Run the server

```bash
npm start
```

Or with auto-reload during development:

```bash
npm run dev
```

Visit `http://localhost:3000`

## Deploy to Vercel

1. Push the code to a GitHub repository
2. Go to [vercel.com](https://vercel.com) and import the repository
3. Add environment variables in the Vercel dashboard:
   - `GOOGLE_API_KEY`
   - `GOOGLE_CX`
   - `GA_MEASUREMENT_ID` (optional)
4. Deploy

The `vercel.json` configuration is already included.

## Project Structure

```
direct/
├── server.js              # Express server entry point
├── api/
│   ├── search.js          # Main search orchestrator + scoring
│   ├── scraper.js         # Platform URL scraping (Airbnb, Booking, VRBO)
│   ├── google-search.js   # Google Custom Search API integration
│   ├── analytics.js       # Email capture endpoint
│   └── db.js              # SQLite database setup
├── public/
│   ├── index.html         # Single-page app (all pages)
│   ├── css/style.css      # Mobile-first responsive styles
│   └── js/app.js          # Client-side logic
├── vercel.json            # Vercel deployment config
├── .env.example           # Environment variable template
└── package.json
```

## How It Works

1. **Input**: User pastes an Airbnb/Booking/VRBO URL, or enters property name + location
2. **Scrape**: If URL provided, extracts property name, location, host name, images from the listing page
3. **Search**: Runs multiple Google searches:
   - `"[property name]" [location] vacation rental`
   - `"[property name]" [location] property management`
   - `"[property name]" book direct`
   - `"[host name]" vacation rental management` (if host found)
   - Reverse image search (if images available)
4. **Score**: Results are deduplicated, scored by relevance, and ranked:
   - Multiple search appearances = higher confidence
   - Property name match in title/snippet
   - Location keyword matches
   - Direct booking domain indicators
   - Property management keywords
5. **Display**: Top 5 results with confidence indicators (High/Medium/Low)

## Analytics (SQLite)

Searches and click-through data are logged locally to `data/analytics.db`:
- Search queries (property name + location only)
- Which direct links get clicked
- Timestamps

No personal data is stored.

## Google API Costs

The Google Custom Search API provides **100 free queries per day**. Beyond that:
- $5 per 1,000 queries (up to 10,000/day)

Each search uses 3-5 API calls, so the free tier supports roughly 20-30 searches per day.
