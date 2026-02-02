# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/250288c6-b847-463d-a478-ee6f808afdbf

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/250288c6-b847-463d-a478-ee6f808afdbf) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/250288c6-b847-463d-a478-ee6f808afdbf) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.



Based on the current configuration, here's how you can change the Supabase project:

Current Setup
Your project is currently connected to an external Supabase project with:

Project ID: hjdgywkjndyprttihbdp
Project URL: https://hjdgywkjndyprttihbdp.supabase.co
How to Change to a Different Supabase Project
Option 1: Connect to a Different External Supabase Project
If you want to connect to a different Supabase project you've created:

Get your new Supabase project credentials:

Go to your Supabase dashboard at supabase.com/dashboard
Select your desired project
Go to Settings → API
Copy:
Project URL (e.g., https://xxxxx.supabase.co)
Project ID (the xxxxx part from the URL)
anon/public key (this is your publishable key)
Files that need to be updated:

.env - Update all three environment variables
src/integrations/supabase/client.ts - Update the hardcoded URL and key
supabase/config.toml - Update the project_id
Migrate your database schema:

You'll need to recreate all your tables, functions, triggers, and RLS policies in the new Supabase project
You can export your current schema from the old project and import it to the new one
Update Edge Function Secrets:

All secrets (OPENAI_API_KEY, FIRECRAWL_API_KEY, etc.) will need to be re-added to the new Supabase project
Go to your new project's dashboard → Edge Functions → Secrets
Option 2: Switch to Lovable Cloud
⚠️ Important: Since your project is already connected to an external Supabase project, you cannot switch to Lovable Cloud. Lovable Cloud is only available for projects that start fresh without an external Supabase connection.

What Needs Migration
If you switch to a different Supabase project, you'll need to migrate:

Database Schema (all your tables, columns, relationships)
RLS Policies (security rules)
Database Functions (like has_role, handle_new_user, etc.)
Database Triggers
Edge Function Secrets (API keys)
User Data (if you want to preserve existing users and their data)
Edge Functions (these will be automatically redeployed)
My Recommendation
Before changing projects, consider:

Why do you want to change? - Different reasons might have different solutions
Data preservation - Do you need to keep existing user data?
Downtime - Switching projects will require some downtime for migration
Would you like me to help you with a specific scenario? For example:

Creating a plan to migrate to a new Supabase project?
Exporting your current schema for backup?
Understanding what data you'll lose/keep?

Read more here: [Setting up a custom domain](https://docs.lovable.dev/tips-tricks/custom-domain#step-by-step-guide)
