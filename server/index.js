const express = require('express')
const cors = require('cors') // Same origin policy: Protocol, Domain, Port
const pool = require('./db')
const helmet = require('helmet')
const CATEGORIES = require('./categories')
const { rateLimit } = require('express-rate-limit')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const app = express()
app.use((req, res, next) => {
    console.log('REQUEST:', req.method, req.url)
    next()
})

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // time window: 15 minutes
    limit: 100, // max requests per IP in that window
    standardHeaders: 'draft-7', // sends ratelimit headers to the client
    legacyHeaders: false, // turns off old X-ratelimit headers
    message: { message: 'Too many requests. Please try again later.'},
})

const allowedOrigins = [
    'http://localhost:5173',
    process.env.FRONTEND_URL,
].filter(Boolean)

app.use(helmet())
app.use(cors({ origin: allowedOrigins }))
app.use(limiter);
app.use(express.json())

function handleValidationErrors(req, res, next) {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
        return res.status(400).json({
            message: 'Please check your input',
            details: errors.array()
        })
    }
    next()
}

const { body, validationResult } = require('express-validator'); // picking tools from an object
const validateExpense = [

    // 1. Validate Amount
    body('amount')
    .notEmpty().withMessage('Amount is required.')
    .bail()
    .isFloat({ gt: 0 }).withMessage('Amount must be greater than 0.'),

    // 2. Validate 'category' cant be null
    body('category')
    .notEmpty().withMessage('Category is required')
    .bail()
    .isIn(CATEGORIES).withMessage('Category must be one of: ' + CATEGORIES.join(', ')),

    // 3. Validate Date
    body('date')
    .notEmpty().withMessage('Date is required')
    .bail()
    .isISO8601().withMessage('Please provided a valid date.'),

    // 4. Middleware function to check for errors and respond
    (req, res, next) => {
        const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    message: 'Please provide a valid amount, category, and date.',
                    details: errors.array()
                });
            }
            next();
        }
    ]

    const validateRegister = [
        body('email')
        .trim().toLowerCase()
        .notEmpty().withMessage('Email is required').bail()
        .isEmail().withMessage('Please provide a valid email'),

        body('password')
        .notEmpty().withMessage('Password is required').bail()
        .isLength({ min: 8, max: 72}).withMessage('Password must be 8 to 72 characters.'),

        handleValidationErrors
    ]

    const validateLogin = [
        body('email')
        .trim().toLowerCase()
        .notEmpty().withMessage('Email is required').bail()
        .isEmail().withMessage('Please provide a valid email'),

        body('password')
        .notEmpty().withMessage('Password is required'),

        handleValidationErrors
    ]

// ----------- ROUTES -------------
// READ: get all expense
app.get('/expenses', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM expenses ORDER BY date DESC, id DESC'
        )
        res.json(result.rows)
    } catch (err) {
        console.error(err)
        res.status(500).json({ message: 'Server error' })
    }
})

// CREATE: add an expense
app.post('/expenses/', validateExpense, async (req, res) => {
    // req - holds all incoming info sent by the client to your server. Ex. req.body, req.params, req.headers.
    // res - sends an answer back to the client. Ex. res.status, res.json
    const { amount, category, date, note } = req.body // Destructuring helps in unpacking multiple properties at once
    try {
        const result = await pool.query(
            `INSERT INTO expenses (amount, category, date, note)
            VALUES ($1, $2, $3, $4)
            RETURNING *`,
            [Number(amount), category, date, note || '']
        )
        res.status(201).json({
            message: 'Expense create successfully',
            expense: result.rows[0],
        })
    } catch (err) {
        console.error(err)
        res.status(500).json({ message: 'Server error' })
    }
})

app.post('/auth/register', validateRegister, async (req, res) => {
    const { email, password } = req.body
    try {
        const passwordHash = await bcrypt.hash(password, 10)
        const result = await pool.query(
            `INSERT INTO users(email, password_hash)
            VALUES($1, $2)
            RETURNING id, email`,
            [email, passwordHash]
        )
        res.status(201).json({
            message: 'Account created',
            user: result.rows[0],
        })
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ message: 'Email is already registered' })
        }
        console.error(err)
        res.status(500).json({ message: 'Server error'}) 
    }
})

app.post('/auth/login', validateLogin, async (req, res) => {
    const {email, password} = req.body
    try {
        const result = await pool.query(
            'SELECT id, email, password_hash FROM users WHERE email = $1',
            [email]
        )
        const user = result.rows[0]

        const passwordMatches = user ? await bcrypt.compare(password, user.password_hash)
        : false

        if (!passwordMatches) {
            res.status(401).json({ message: "Invalid email or password" })
        }
        
        const token = jwt.sign(
            { userId: user.id},
            process.env.JWT_SECRET,
            { expiresIn: '1h'}
        )
        
        res.json({
            message: 'Login sucessful',
            token,
            user: { id: user.id, email: user.email},
        })
    } catch (err) {
        console.log(err)
        res.status(500).json({ message: 'Server error' })
    }
})


//UPDATE: Modify an existing expense
app.put('/expenses/:id', validateExpense, async (req, res) => {
    const id = Number(req.params.id);
    if(Number.isNaN(id)) {
        return res.status(400).json({ message: 'Invalid id'})
    }
    try {
        const { amount, category, date, note } = req.body;
        const result = await pool.query(
            `UPDATE expenses
            SET amount = $1, category = $2, date = $3, note = $4
            WHERE id = $5
            RETURNING *
            `,
            [Number(amount), category, date, note || '', id]
        )

        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Expense not found' })
        }

        res.json({
            message: 'Expense updated successfully',
            expense: result.rows[0],
        })
    } catch (err) {
        console.log(err)
        res.status(500).json({ message: 'Server error' })
    }
})

app.delete('/expenses/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
        return res.status(400).json({ message: 'Invalid ID' })
    }
    try {
        const result = await pool.query('DELETE FROM expenses WHERE id = $1', [id])

        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Expense not found' })
        }

        res.status(204).send()
    } catch (err) {
        console.log(err)
        res.status(500).json({ message: 'Server error' })
    }
})

// 7. Listen
app.listen(3000, (err) => {
    if (err) {
        console.error('Listen failed:', err.message)
        process.exit(1)
    }
    console.log('Server running on port 3000')
})

