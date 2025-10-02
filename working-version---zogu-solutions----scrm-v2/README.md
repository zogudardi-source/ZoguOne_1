# ZOGU Solutions - SCRM V2

Welcome to ZOGU Solutions! This is a comprehensive, offline-first inventory and invoicing management system. This guide will help you get the development environment up and running.

This project is built with **React** and **Vite**, making it fast and easy to develop with.

---

## 🚀 Getting Started

This project is configured to run easily on your local machine or in a cloud-based development environment like **StackBlitz** or **CodeSandbox**.

### Step 1: Clone or Fork the Repository

First, get the code. You can either clone this repository to your local machine or fork it directly on GitHub.

If you are using StackBlitz, you can open the repository directly by going to `stackblitz.com/github/{your-github-username}/{your-repo-name}`.

### Step 2: Install Dependencies

Once you have the code, open a terminal in the project directory and install all the necessary packages using npm (Node.js is required).

```bash
npm install
```

### Step 3: Set Up Your Backend (Supabase)

The application uses **Supabase** for its database and authentication. You'll need a free Supabase account.

1.  **Create a Supabase Project:**
    *   Go to [supabase.com](https://supabase.com) and create a new project.
    *   Save your **Database Password** somewhere secure.

2.  **Get Your API Keys:**
    *   In your new Supabase project, navigate to **Settings** > **API**.
    *   You will need the **Project URL** and the **anon public Key**.

3.  **Run the Database Schema:**
    *   The project includes a file at `supabase_schema.sql`.
    *   Go to the **SQL Editor** in your Supabase project.
    *   Create a **New query** and paste the entire content of `supabase_schema.sql` into it.
    *   Click **RUN**. This will set up all the necessary database tables and functions.

### Step 4: Configure Environment Variables

This is the most important step to connect your app to your backend.

1.  In the root of the project, create a new file named `.env`.
2.  Copy the contents of the `.env.example` file and paste them into your new `.env` file.
3.  Replace the placeholder values with your actual Supabase **Project URL** and **anon public Key** from Step 3.2.

Your `.env` file should look like this:

```
# .env
VITE_SUPABASE_URL="https://your-project-url.supabase.co"
VITE_SUPABASE_ANON_KEY="your-public-anon-key"

# Optional: Add your Google Gemini API Key to enable the AI chatbot
VITE_GEMINI_API_KEY="your-gemini-api-key"
```

### Step 5: Run the Development Server

You're all set! Run the following command to start the application.

```bash
npm run dev
```

Vite will start the development server, and you can open the provided URL (usually `http://localhost:5173`) in your browser to see the app running.

Congratulations! You now have a local development environment for ZOGU Solutions.
