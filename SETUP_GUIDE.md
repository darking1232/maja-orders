# Baguio Maja Sarap — Beginner Setup Guide (Firebase + GitHub Pages)

You do **not** need any programming background or special software installed to put this website online for free. Just follow these 3 parts in order.

---

## Part 1: Set Up Firebase (Your Free Database)

Firebase will store all your orders in the cloud so you and your fiancé can see the same orders in real time on iPhone, Android, and Windows PC.

1. Go to **[https://console.firebase.google.com/](https://console.firebase.google.com/)** and sign in with a Google account.
2. Click **Create a project** (or **Add project**).
   - Name it something like `maja-orders`.
   - You can turn **Google Analytics** off (not needed) and click **Create project**.
3. Once the project is ready, click **Continue**.
4. **Create the Database (Firestore):**
   - In the left menu, click **Build** → **Firestore Database**.
   - Click **Create database**.
   - Choose **Start in test mode** (this lets your website read/write orders right away), then click **Next**.
   - Pick a location close to you (for example, `asia-southeast1` for Singapore/Philippines) and click **Enable**.
   - *(Note: Test mode expires after 30 days. Later, in Firestore → **Rules**, you can change the rule date or keep it open for your store if needed, or ask for help adding a login screen.)*
5. **Get Your Website Config:**
   - Click the **Gear icon** (⚙) next to **Project Overview** at the top-left → **Project settings**.
   - Scroll down to **Your apps** and click the **`</>` (Web)** icon.
   - Give it a nickname like `maja-website` and click **Register app** (you do **not** need to check Firebase Hosting).
   - You will see a block of code called `const firebaseConfig = { ... };`.
   - Copy the 6 values inside `{ ... }`: `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, and `appId`.
6. **Paste Config into `firebase-config.js`:**
   - On your computer, open the file `firebase-config.js` in Notepad.
   - Replace `"YOUR_API_KEY"`, `"YOUR_PROJECT_ID"`, etc. with the values you copied from Firebase.
   - Save the file (`Ctrl + S`).

---

## Part 2: Upload to GitHub for Free (GitHub Pages)

GitHub Pages will host your website for free at a link you can open on any phone or computer.

1. Go to **[https://github.com/](https://github.com/)** and create a free account (or sign in).
2. Click the **`+`** icon at the top-right → **New repository**.
3. Name it `maja-orders` (or anything you like).
4. Make sure **Public** is selected (required for free GitHub Pages), then click **Create repository**.
5. On the new repository page, click **uploading an existing file**.
6. Open your `Maja Website` folder on Windows:
   - Drag and drop **all files and the `assets` folder** (`index.html`, `styles.css`, `app.js`, `firebase-config.js`, `SETUP_GUIDE.md`, and the `assets` folder) into the GitHub upload box.
   - *(Make sure the `assets` folder with `logo.jpg` inside it is included!)*
7. At the bottom, click **Commit changes**.
8. **Turn On GitHub Pages:**
   - Click **Settings** (top tab of your repository).
   - In the left sidebar, click **Pages**.
   - Under **Build and deployment** → **Branch**, change `None` to **`main`** (and keep `/ (root)`), then click **Save**.
9. Wait 1–2 minutes and refresh the **Pages** settings page. You will see a box at the top saying:
   > **Your site is live at `https://your-username.github.io/maja-orders/`**

---

## Part 3: Add to Your iPhone Home Screen (Safari)

To make it feel like a real app on your iPhone:

1. Open **Safari** on your iPhone and go to your `https://your-username.github.io/maja-orders/` link.
2. Tap the **Share** button (the square with an arrow pointing up at the bottom of Safari).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**.

You will now see the **Baguio Maja Sarap** logo on your iPhone Home Screen!
