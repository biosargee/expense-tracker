require('dotenv').config()
const { Pool, types } = require('pg')

// return DATE as a string, for example '2026-10-05'
types.setTypeParser(1082, (value) => value)

//
types.setTypeParser(1700, (value) => parseFloat(value))

const pool = new Pool({ 
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
})

module.exports = pool


// http://localhost:3000/expenses