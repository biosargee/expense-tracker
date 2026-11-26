const express = require('express')
const cors = require('cors')
const pool = require('./db')

const app = express()
app.use(express.json());
app.use(cors());

function validateExpense(body) {
    const { amount, category, date } = body
    if (!amount || Number(amount) <= 0 || !category || !date) {
        return 'Please provide a valid amount, category, and date.'
    }
    return null;
}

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
app.post('/expenses/', async (req, res) => {
    const error = validateExpense(req.body)
    if (error) return res.status(400).json({ message: error })
    
    const { amount, category, date, note } = req.body 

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
        res.status(500).json({ message: 'Server error'})
    }
})


//UPDATE: Modify an existing expense
app.put('/expenses/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
        return res.status(400).json({ message: 'Invalid id'})
    }
    const error = validateExpense(req.body)
    if (error) return res.status(400).json({ message: error })
    const { amount, category, date, note} = req.body;

    try {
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
            return res.status(404).json({ message: 'Expense not found'})
        }

        res.status(204).send()
    } catch (err) {
        console.log(err)
        res.status(500).json({ message: 'Server error'})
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

