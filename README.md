# Educational Web Security Application

This project is a minimal, intentionally vulnerable web application designed for learning fundamental web security concepts.

> **⚠️ WARNING ⚠️** 
> This application contains deliberate, severe security vulnerabilities. 
> It is designed to run **only** on your local machine (`localhost`). 
> **Do not deploy this code to the internet or any untrusted network.** It should not be used as a template for real production applications.

## Prerequisites
- Node.js installed on your machine.

## Setup Instructions

1. Install dependencies:
   ```bash
   npm install
   ```

2. To run the **Insecure Version** (Vulnerable app):
   ```bash
   node server.js
   ```
   Open `http://localhost:3000` in your web browser.

3. To run the **Secure Version** (Patched app):
   ```bash
   node server_secure.js
   ```
   Open `http://localhost:3001` in your web browser.

## Vulnerabilities Demonstrated

In `server.js`, you will find detailed comments pointing out the following vulnerabilities:

1. **SQL Injection (SQLi)**
   - *Where:* `POST /api/login` route.
   - *How it works:* User input is directly appended to the database query string.
   - *How to exploit:* Log in using `admin' #` as the username and any password. In MySQL, `#` (or `-- ` with a space) comments out the rest of the query, ignoring the password check.
   - *How to patch:* Use parameterized queries (prepared statements). Explained in `server_secure.js`.

2. **Poor Session Handling**
   - *Where:* Login success block.
   - *How it works:* The server sets a plaintext cookie (`loggedInUser=admin`) on the client.
   - *How to exploit:* You can manually open browser developer tools and add a cookie `loggedInUser=admin` to perfectly bypass the login screen without a password.
   - *How to patch:* Use cryptographically secure session IDs (like `express-session`).

3. **Missing Authentication / Broken Access Control**
   - *Where:* `GET /api/comments` route.
   - *How it works:* The backend returns sensitive data (comments) without verifying if the user has an active session.
   - *How to exploit:* Even if not logged in, you can directly visit `http://localhost:3000/api/comments` to read all private data.
   - *How to patch:* Implement middleware to check authentication before processing protected routes.

4. **Cross-Site Scripting (XSS)**
   - *Where:* `POST /api/comments` route & `dashboard.html` rendering.
   - *How it works:* User input is blindly collected and placed directly into the DOM using `innerHTML`.
   - *How to exploit:* Submit a comment like `<img src="x" onerror="alert('XSS')">`. Unsanitized JS will execute in the browser of anyone looking at the dashboard.
   - *How to patch:* Escape user input on the server, and safely encode output on the frontend using `textContent` instead of `innerHTML`.

5. **Command Injection (CMDi)**
   - *Where:* `POST /api/ping` route (in the dashboard's Network Diagnostic tool).
   - *How it works:* User input is passed directly to the operating system's underlying shell via Node's `exec`.
   - *How to exploit:* Append shell commands using `&` (Windows) or `;` / `|` (Linux). Try pinging `127.0.0.1 & dir` (Windows) or `127.0.0.1; ls` (Linux) to execute arbitrary commands.
   - *How to patch:* Thoroughly validate/sanitize the input. Avoid `exec` and use `execFile` where arguments are passed directly to the executable as an array instead of through a parsed shell.

Review both `server.js` and `server_secure.js` side-by-side to understand how improper logic leads to vulnerabilities and how to correctly defend an application.

## Denial of Service (DDoS) Protection Concepts

While this demo focuses heavily on code-level vulnerabilities, it's also important to understand how to design against Denial of Service attacks:

### Application-Layer (L7) DDoS
**Vulnerability:** Attackers send high volumes of seemingly legitimate HTTP requests (e.g., hitting the `/api/login` or heavy `/api/ping` endpoints) or send massive JSON payloads to exhaust server Memory and CPU.
**How to Patch (Code/Framework level):**
*   **Rate Limiting:** Use libraries like `express-rate-limit` to restrict the number of requests a single IP can make within a certain timeframe.
*   **Payload Limits:** Restrict the maximum size of incoming requests (e.g., `app.use(express.json({ limit: '10kb' }))`) to prevent memory exhaustion from massive payload parsing.

### Network-Layer (L3/L4) DDoS
**Vulnerability:** Attackers flood the server with raw network traffic (like TCP SYN Floods, UDP Reflection) to exhaust the OS network stack. Node.js is single-threaded and not built to absorb raw network floods.
**How to Patch (Infrastructure level):**
*   **Never expose Node.js directly:** Always place a robust Reverse Proxy (like Nginx or HAProxy) in front of your Node app to buffer requests and drop invalid connections.
*   **Cloud Firewalls & Services:** Use Cloud security groups (AWS/Azure) to strict-filter ports. For serious defense, route traffic through edge mitigation networks like Cloudflare or AWS Shield, which can absorb Terabits of junk traffic before it ever touches your server.