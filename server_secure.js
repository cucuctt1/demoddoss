const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const path = require('path');
const { execFile } = require('child_process');

const app = express();

const db = mysql.createConnection({
    host: '127.0.0.1',
    port: 3308,
    user: 'root',
    password: '',
    multipleStatements: true
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// [FIX 2] Proper Session Handling
app.use(session({
    secret: 'super_secret_key_change_in_production', 
    resave: false,
    saveUninitialized: false,
    cookie: { 
        httpOnly: true,
        secure: false,  // Set to true if using HTTPS
        sameSite: 'strict' 
    }
}));

db.connect((err) => {
    if (err) {
        console.error('SECURE: Database connection failed (port 3308):', err.message);
        return;
    }
    const initQuery = `
        CREATE DATABASE IF NOT EXISTS demoddoss;
        USE demoddoss;
        CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(255), password VARCHAR(255));
        CREATE TABLE IF NOT EXISTS comments (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(255), text TEXT);
        TRUNCATE TABLE users;
        INSERT INTO users (username, password) VALUES ('admin', 'admin123');
        INSERT INTO users (username, password) VALUES ('user', 'password');
    `;
    db.query(initQuery, (err) => {
        if (!err) console.log('SECURE: Database initialized.');
    });
});

// Middleware to enforce authentication
// [FIX 3] Proper Access Control
function requireAuth(req, res, next) {
    if (req.session && req.session.userId) {
        return next();
    }
    return res.status(401).json({ success: false, message: "Unauthorized: Please log in." });
}

// [FIX 1] Prevent SQL Injection using Parameterized Queries
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    
    // '?' characters securely bind the variables.
    const query = `SELECT * FROM users WHERE username = ? AND password = ?`;
    
    db.query(query, [username, password], (err, results) => {
        if (err) return res.status(500).send("Database error");
        if (results.length > 0) {
            req.session.userId = results[0].id;
            req.session.username = results[0].username;
            res.json({ success: true, redirect: '/dashboard.html' });
        } else {
            res.status(401).json({ success: false, message: "Invalid credentials" });
        }
    });
});

// [FIX 3] Access control
app.get('/api/comments', requireAuth, (req, res) => {
    db.query("SELECT * FROM comments", (err, results) => {
        if (err) return res.status(500).send("Database error");
        res.json(results);
    });
});

// [FIX 4] Cross-Site Scripting (XSS) Prevention
function escapeHtml(unsafe) {
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

app.post('/api/comments', requireAuth, (req, res) => {
    const username = req.session.username;
    const text = req.body.text || "";
    const sanitizedText = escapeHtml(text);
    
    db.query("INSERT INTO comments (username, text) VALUES (?, ?)", [username, sanitizedText], (err) => {
        if (err) return res.status(500).send("Database error");
        res.json({ success: true });
    });
});

// [FIX 5] Command Injection Prevention
// 1. Validate the input (e.g., regex to ensure it's an IP or Hostname)
// 2. Use execFile instead of exec, which passes arguments directly to the executable without invoking a shell layer.
app.post('/api/ping', requireAuth, (req, res) => {
    const { target } = req.body;
    
    // Strict IP validation as an example
    if (!/^((25[0-5]|(2[0-4]|1\d|[1-9]|)\d)\.?\b){4}$/.test(target) && !/^[a-zA-Z0-9.-]+$/.test(target)) {
         return res.status(400).json({ output: "Invalid target format. Only IP addresses and simple hostnames allowed." });
    }

    // Using execFile ensures that shell meta-characters like &, ;, | are treated as literal arguments to the ping command, not executed.
    execFile('ping', ['-n', '1', target], (error, stdout, stderr) => {
        res.json({ output: stdout || stderr || (error ? error.message : "Unknown error") });
    });
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

const PORT = 3001;
app.listen(PORT, 'localhost', () => {
    console.log(`[SECURE] Server running at http://localhost:${PORT}`);
});
