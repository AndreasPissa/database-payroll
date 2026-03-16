// ============================================
// Contract Routes
// ============================================

const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../config/database');

// GET /api/contracts - Get all contracts
router.get('/', async (req, res) => {
    try {
        const { is_active, expires_soon } = req.query;
        
        let sql = `
            SELECT 
                c.contract_id,
                c.employee_id,
                c.start_date,
                c.end_date,
                c.base_salary,
                CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
                DATEDIFF(c.end_date, CURDATE()) AS days_until_expiry
            FROM Contract c
            JOIN Employee e ON c.employee_id = e.employee_id
            WHERE 1=1
        `;
        const params = [];
        
        if (is_active !== undefined && (is_active === 'true' || is_active === '1')) {
            sql += ' AND CURDATE() BETWEEN c.start_date AND c.end_date';
        }
        
        if (expires_soon) {
            sql += ' AND DATEDIFF(c.end_date, CURDATE()) <= ?';
            params.push(parseInt(expires_soon));
        }
        
        sql += ' ORDER BY c.end_date ASC';
        
        const contracts = await query(sql, params);
        
        res.json({
            success: true,
            count: contracts.length,
            data: contracts
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/contracts/:id - Get contract by ID
router.get('/:id', async (req, res) => {
    try {
        const contract = await queryOne(
            `SELECT c.contract_id,
                    c.employee_id,
                    c.start_date,
                    c.end_date,
                    c.base_salary,
                    CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
                    d.department_name
             FROM Contract c
             JOIN Employee e ON c.employee_id = e.employee_id
             LEFT JOIN Department d ON e.department_id = d.department_id
             WHERE c.contract_id = ?`,
            [req.params.id]
        );
        
        if (!contract) {
            return res.status(404).json({
                success: false,
                message: 'Contract not found'
            });
        }
        
        res.json({
            success: true,
            data: contract
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/contracts/employee/:employeeId - Get contracts for employee
router.get('/employee/:employeeId', async (req, res) => {
    try {
        const contracts = await query(
            `SELECT c.*, 
                    DATEDIFF(c.end_date, CURDATE()) AS days_until_expiry
             FROM Contract c
             WHERE c.employee_id = ?
             ORDER BY c.start_date DESC`,
            [req.params.employeeId]
        );
        
        res.json({
            success: true,
            count: contracts.length,
            data: contracts
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// PUT /api/contracts/:id - Update contract
router.put('/:id', async (req, res) => {
    try {
        const { start_date, end_date, base_salary, is_active } = req.body;
        
        let sql = 'UPDATE Contract SET ';
        const updates = [];
        const params = [];
        
        if (start_date !== undefined) {
            updates.push('start_date = ?');
            params.push(start_date);
        }
        
        if (end_date !== undefined) {
            updates.push('end_date = ?');
            params.push(end_date);
        }
        
        if (base_salary !== undefined) {
            if (base_salary < 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Base salary cannot be negative'
                });
            }
            updates.push('base_salary = ?');
            params.push(base_salary);
        }
        
        if (is_active !== undefined) {
            updates.push('is_active = ?');
            params.push(is_active);
        }
        
        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No fields to update'
            });
        }
        
        sql += updates.join(', ') + ' WHERE contract_id = ?';
        params.push(req.params.id);
        
        const result = await query(sql, params);
        
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Contract not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Contract updated successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/contracts/:id/renew - Renew contract
router.post('/:id/renew', async (req, res) => {
    try {
        const { new_end_date, new_base_salary } = req.body;
        
        if (!new_end_date) {
            return res.status(400).json({
                success: false,
                message: 'New end date is required'
            });
        }
        
        // Get current contract
        const currentContract = await queryOne(
            'SELECT * FROM Contract WHERE contract_id = ?',
            [req.params.id]
        );
        
        if (!currentContract) {
            return res.status(404).json({
                success: false,
                message: 'Contract not found'
            });
        }
        
        // Create new contract (old one stays in database for history)
        const result = await query(
            `INSERT INTO Contract (employee_id, start_date, end_date, base_salary)
             VALUES (?, CURDATE(), ?, ?)`,
            [
                currentContract.employee_id,
                new_end_date,
                new_base_salary || currentContract.base_salary
            ]
        );
        
        res.json({
            success: true,
            message: 'Contract renewed successfully',
            data: { contract_id: result.insertId }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// DELETE /api/contracts/:id - Delete contract
router.delete('/:id', async (req, res) => {
    try {
        const result = await query(
            'DELETE FROM Contract WHERE contract_id = ?',
            [req.params.id]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Contract not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Contract deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
