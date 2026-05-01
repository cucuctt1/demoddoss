const express = require('express');
const mysql = require('mysql2');
const cookieParser = require('cookie-parser');
const path = require('path');
const { exec } = require('child_process');

const app = express();

// Connect to MySQL server at port 3308
const db = mysql.createConnection({
    host: '127.0.0.1',
    port: 3308,
    user: 'root',
    password: 'root',
    multipleStatements: true
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize Database and Seed Data
db.connect((err) => {
    if (err) {
        console.error('Database connection failed. Ensure MySQL is running locally on port 3308:', err.message);
        return;
    }
    console.log('Connected to MySQL server on port 3308.');
    const initQuery = `
        CREATE DATABASE IF NOT EXISTS demoddoss;
        USE demoddoss;
        CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(255), password VARCHAR(255));
        CREATE TABLE IF NOT EXISTS comments (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(255), text TEXT);
        TRUNCATE TABLE users; /* Reset data for demo */
        INSERT INTO users (username, password) VALUES ('admin', 'admin123');
        INSERT INTO users (username, password) VALUES ('user', 'password');
    `;
    db.query(initQuery, (err) => {
        if (err) console.error('Error initializing DB:', err);
        else console.log('Database initialized and seeded.');
    });
});

// ==========================================
// VULNERABILITY 1: SQL Injection (SQLi)
// ==========================================
// Insecure: The user input is concatenated directly into the SQL query string.
// Attack: An attacker can input "admin' OR '1'='1" as the username and "--" as password.
// Fix: Use parameterized queries (e.g., db.query("SELECT * FROM users WHERE username = ? AND password = ?", [username, password], ...))
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    
    const query = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;
    console.log(`[INSECURE] Executing query: ${query}`);

    db.query(query, (err, results) => {
        if (err) {
            return res.status(500).send("Database error");
        }
        if (results.length > 0) {
            // ==========================================
            // VULNERABILITY 2: Poor Session Handling
            // ==========================================
            // Insecure: Setting a plaintext cookie to indicate login status.
            // Attack: An attacker can just manually add the cookie "loggedInUser=admin" in their browser to hijack the session.
            // Fix: Use a proper session management library (like express-session).
            res.cookie('loggedInUser', results[0].username);
            res.json({ success: true, redirect: '/dashboard.html' });
        } else {
            res.status(401).json({ success: false, message: "Invalid credentials" });
        }
    });
});

// ========================================================
// VULNERABILITY 3: Missing Authentication / Access Control
// ========================================================
// Insecure: This endpoint returns sensitive data (or allows actions) without checking if the user is actually authenticated.
// Attack: Anyone can access /api/comments by querying the endpoint directly.
app.get('/api/comments', (req, res) => {
    db.query("SELECT * FROM comments", (err, results) => {
        if (err) return res.status(500).send("Database error");
        res.json(results);
    });
});

// ==========================================
// VULNERABILITY 4: Cross-Site Scripting (XSS)
// ==========================================
// Insecure: Comments are saved directly as-is, and rendered without escaping on frontend.
// Attack: An attacker can submit an HTML payload.
app.post('/api/comments', (req, res) => {
    const username = req.cookies.loggedInUser || 'Anonymous';
    const text = req.body.text;

    // We use a parameterized query here to prevent SQLi on this endpoint, isolating the focus to XSS.
    db.query("INSERT INTO comments (username, text) VALUES (?, ?)", [username, text], (err) => {
        if (err) return res.status(500).send("Database error");
        res.json({ success: true });
    });
});

// this api envolve in heavy CPU computation, we will use it to observe CPU
//  bottleneck under stress test or heavy SQL queries, and also to 
// demonstrate how a CPU bottleneck can cause cascading failures in other endpoints 
// (like login or comments) due to event loop blocking.
app.get('/api/heavy', (req, res) => {
    let sum = 0;
    for (let i = 0; i < 1e8; i++) {
        sum += i;
    }
    res.json({ sum });
});

// ==========================================
// VULNERABILITY 5: Command Injection (CMDi)
// ==========================================
// Insecure: User input is passed directly to the system shell.
// Attack: Enter "1.1.1.1 & dir" (Windows) or "1.1.1.1 ; ls" (Linux) to execute arbitrary commands!
app.post('/api/ping', (req, res) => {
    const { target } = req.body;
    
    // Concatenating string directly into an OS-level command execution.
    const cmd = `ping -n 1 ${target}`;
    console.log(`[INSECURE] Executing shell command: ${cmd}`);

    exec(cmd, (error, stdout, stderr) => {
        res.json({ output: stdout || stderr || (error ? error.message : "Unknown error") });
    });
});

app.post('/api/logout', (req, res) => {
    res.clearCookie('loggedInUser');
    res.json({ success: true });
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`[INSECURE] Server running at http://localhost:${PORT}`);
    console.log(`Do not expose this server to the internet!`);
});
