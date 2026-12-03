const express = require('express');
const app = express();

// tells express to read incoming JSON and put it in req.body
app.use(express.json());