// ============================================
// Department Routes
// ============================================

const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../config/database');

// GET /api/departments - Get all departments
router.get('/', async (req, res) => {
    try {
        const sql = `
            SELECT 
                d.department_id,
                d.department_name,
                COUNT(e.employee_id) AS employee_count
            FROM Department d
            LEFT JOIN Employee e ON d.department_id = e.department_id
            GROUP BY d.department_id, d.department_name
            ORDER BY d.department_name
        `;
        
        const departments = await query(sql);
        
        res.json({
            success: true,
            count: departments.length,
            data: departments
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/departments/:id - Get department by ID
router.get('/:id', async (req, res) => {
    try {
        const department = await queryOne(
            `SELECT 
                d.department_id,
                d.department_name,
                COUNT(e.employee_id) AS employee_count
             FROM Department d
             LEFT JOIN Employee e ON d.department_id = e.department_id
             WHERE d.department_id = ?
             GROUP BY d.department_id, d.department_name`,
            [req.params.id]
        );
        
        if (!department) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }
        
        // Get department employees
        const employees = await query(
            `SELECT e.employee_id,
                    CONCAT(e.first_name, ' ', e.last_name) as full_name,
                    e.staff_category,
                    e.type_of_contract,
                    sc.base_salary
             FROM Employee e
             JOIN SalaryCategory sc ON e.category_id = sc.category_id
             WHERE e.department_id = ?
             ORDER BY e.last_name, e.first_name`,
            [req.params.id]
        );
        
        res.json({
            success: true,
            data: {
                ...department,
                employees
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/departments - Create new department
router.post('/', async (req, res) => {
    try {
        const { department_name } = req.body;
        
        if (!department_name) {
            return res.status(400).json({
                success: false,
                message: 'Department name is required'
            });
        }
        
        const result = await query(
            'INSERT INTO Department (department_name) VALUES (?)',
            [department_name]
        );
        
        res.status(201).json({
            success: true,
            message: 'Department created successfully',
            data: { department_id: result.insertId }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Department name already exists'
            });
        }
        
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// PUT /api/departments/:id - Update department
router.put('/:id', async (req, res) => {
    try {
        const { department_name } = req.body;
        
        const result = await query(
            'UPDATE Department SET department_name = ? WHERE department_id = ?',
            [department_name, req.params.id]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Department updated successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// DELETE /api/departments/:id - Delete department
router.delete('/:id', async (req, res) => {
    try {
        // Check if department has employees
        const employeeCount = await queryOne(
            'SELECT COUNT(*) as count FROM Employee WHERE department_id = ?',
            [req.params.id]
        );
        
        if (employeeCount.count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete department with active employees'
            });
        }
        
        const result = await query(
            'DELETE FROM Department WHERE department_id = ?',
            [req.params.id]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Department deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
