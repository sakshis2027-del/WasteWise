# WasteWise

**A Digital Marketplace for Waste Exchange and Circular Economy**

WasteWise is a web-based marketplace that connects waste generators, recyclers, and buyers. It enables users to list waste materials, submit offers, discover recovered materials, manage transactions, and access analytics through a single platform.

Developed as an MBA Digital Transformation and Emerging Technologies project at IIM Bodh Gaya.

## 1. Key Features

- **Multi-role marketplace:** Generator, Recycler, and Buyer roles.
- **Material listings:** List waste and recovered materials.
- **Offer management:** Submit, accept, and reject offers.
- **Transaction management:** Track transactions and payment status.
- **Business profiles:** Manage business information and capabilities.
- **Business switching:** Access multiple business profiles.
- **Notifications:** In-app transaction and offer notifications.
- **Payments:** Cashfree sandbox payment integration.
- **Analytics:** Dashboard analytics and downloadable reports.
- **AI insights:** Gemini-powered insights.
- **AI pricing:** Comparable-listing benchmarks with AI-generated explanations.
- **Logistics:** Map-based route planning.
- **Weather alerts:** Weather information and manually triggered alerts.
- **Predictive analytics:** Basic linear-trend projections.
- **Subscription plans:** Free, Professional, and Enterprise feature tiers.
- **Workflow preferences:** Configure selected workflow event preferences.

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Web application framework |
| React | User interface |
| TypeScript | Application development |
| Tailwind CSS | Interface styling |
| Supabase Auth | User authentication |
| Supabase PostgreSQL | Database |
| Supabase RPC | Database operations |
| Cashfree | Sandbox payment processing |
| Gemini API | AI insights and pricing explanations |
| Leaflet | Interactive maps |
| OpenStreetMap | Map data and tiles |
| Nominatim | Geocoding |
| OSRM | Route calculation |
| Citykit | City autocomplete |
| Open-Meteo | Weather forecasts |
| Resend | Email service integration (not a complete verified notification workflow) |

## 3. Project Setup

### Prerequisites

- Node.js
- npm
- Git
- A Supabase project
- API credentials for the integrations you intend to use

### Clone the Repository

```bash
git clone https://github.com/sakshis2027-del/WasteWise.git
cd WasteWise
npm install

### Configure Environment Variables

Create a `.env.local` file in the project root.

Use `.env.example` as the reference for the required environment variable names.

Add your own credentials for:

- Supabase URL and anonymous key
- Supabase service role key
- Resend API key and sender email
- Cashfree client ID and secret
- Gemini API key

Never upload `.env.local` or actual API credentials to GitHub.

### Run the Application

```bash
npm run dev
```

Open:

http://localhost:3000

For Windows PowerShell users who encounter script execution restrictions, use:

```powershell
npm.cmd install
npm.cmd run dev
```

## 4. Database

WasteWise uses Supabase PostgreSQL.

The `supabase/schema.sql` file contains a schema-only export of the project's public database schema, including tables, functions, triggers, and policies.

Important:
- Configure your own Supabase project.
- Review the SQL export before restoring it.
- Do not blindly execute the schema against an existing database.
- Test restoration on a separate, clean Supabase project first.
- Configure authentication and required environment variables separately.

The marketplace includes a database function named `accept_wastewise_offer` for processing offer acceptance and creating transactions.

## 5. API Integrations and Implementation Status

| Integration | Purpose | Status |
|---|---|---|
| Supabase | Authentication and database | Implemented |
| Cashfree | Payment checkout | Sandbox tested |
| Gemini | AI insights and pricing explanations | Integrated |
| OSRM | Route calculation | Integrated |
| Leaflet / OpenStreetMap | Interactive maps | Integrated |
| Nominatim | Geocoding | Integrated |
| Citykit | City autocomplete | Integrated |
| Open-Meteo | Weather forecasts | Integrated |
| Resend | Email delivery | Partial |
| WhatsApp API | WhatsApp notifications | Not implemented |

Some advanced features are prototype-level implementations. Predictive analytics uses basic trend projections rather than a machine-learning model. Workflow automation currently stores event preferences but does not execute a complete automated notification workflow.

## 6. Subscription Model

WasteWise demonstrates three subscription tiers:

- **Free:** Core marketplace functionality.
- **Professional:** Additional analytics and business features.
- **Enterprise:** Advanced features and organisation-level capabilities.

Subscription activation is currently a demonstration implementation; recurring subscription billing is not integrated.

## 7. Payment and Security Notes

- Cashfree integration uses sandbox mode for testing.
- No real-money settlement is represented by the sandbox implementation.
- Environment credentials must remain private.
- Supabase Row Level Security policies are included in the database schema export.
- Production deployment requires independent security testing and configuration.

## 8. Project Objective

WasteWise aims to support a circular economy by improving the discovery, exchange, and recovery of recyclable materials through a digitally connected marketplace.

The platform demonstrates how API integration, cloud databases, AI-assisted insights, digital payments, analytics, and location-based services can support digital transformation in waste management.

## 9. Repository

GitHub: https://github.com/sakshis2027-del/WasteWise
