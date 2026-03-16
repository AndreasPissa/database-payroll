// ============================================
// Salary Category Routes
// ============================================

const express = require('express');
const router = express.Router();
const { query, queryOne, callProcedure } = require('../config/database');

// GET /api/salary-categories - Get all salary categories
router.get('/', async (req, res) => {
    try {
        const sql = `
            SELECT 
                sc.category_id,
                sc.category_name,
                sc.base_salary,
                sc.yearly_increment_percentage,
                sc.research_bonus,
                sc.library_bonus,
                COUNT(e.employee_id) AS employee_count
            FROM SalaryCategory sc
            LEFT JOIN Employee e ON sc.category_id = e.category_id
            GROUP BY sc.category_id, sc.category_name, sc.base_salary, 
                     sc.yearly_increment_percentage, sc.research_bonus, sc.library_bonus
            ORDER BY sc.base_salary DESC
        `;
        
        const categories = await query(sql);
        
        res.json({
            success: true,
            count: categories.length,
            data: categories
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/salary-categories/:id - Get salary category by ID
router.get('/:id', async (req, res) => {
    try {
        const category = await queryOne(
            'SELECT * FROM SalaryCategory WHERE category_id = ?',
            [req.params.id]
        );
        
        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Salary category not found'
            });
        }
        
        // Get employees in this category
        const employees = await query(
            `SELECT e.employee_id,
                    CONCAT(e.first_name, ' ', e.last_name) as full_name,
                    e.staff_category,
                    e.type_of_contract,
                    d.department_name
             FROM Employee e
             JOIN Department d ON e.department_id = d.department_id
             WHERE e.category_id = ?
             ORDER BY e.last_name, e.first_name`,
            [req.params.id]
        );
        
        res.json({
            success: true,
            data: {
                ...category,
                employees,
                employee_count: employees.length
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/salary-categories - Create new salary category
router.post('/', async (req, res) => {
    try {
        const { category_name, base_salary, yearly_increment_percentage, research_bonus, library_bonus } = req.body;
        
        if (!category_name || base_salary === undefined) {
            return res.status(400).json({
                success: false,
                message: 'Category name and base salary are required'
            });
        }
        
        if (base_salary < 0) {
            return res.status(400).json({
                success: false,
                message: 'Base salary cannot be negative'
            });
        }
        
        const result = await query(
            `INSERT INTO SalaryCategory 
             (category_name, base_salary, yearly_increment_percentage, research_bonus, library_bonus) 
             VALUES (?, ?, ?, ?, ?)`,
            [category_name, base_salary, yearly_increment_percentage || 0, research_bonus || 0, library_bonus || 0]
        );
        
        res.status(201).json({
            success: true,
            message: 'Salary category created successfully',
            data: { category_id: result.insertId }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Salary category name already exists'
            });
        }
        
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// PUT /api/salary-categories/:id - Update salary category
router.put('/:id', async (req, res) => {
    try {
        const { category_name, base_salary, yearly_increment_percentage, research_bonus, library_bonus } = req.body;
        
        if (base_salary !== undefined && base_salary < 0) {
            return res.status(400).json({
                success: false,
                message: 'Base salary cannot be negative'
            });
        }
        
        const result = await query(
            `UPDATE SalaryCategory 
             SET category_name = ?, base_salary = ?, 
                 yearly_increment_percentage = ?, research_bonus = ?, library_bonus = ? 
             WHERE category_id = ?`,
            [category_name, base_salary, yearly_increment_percentage || 0, 
             research_bonus || 0, library_bonus || 0, req.params.id]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Salary category not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Salary category updated successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// DELETE /api/salary-categories/:id - Delete salary category
router.delete('/:id', async (req, res) => {
    try {
        // Check if category has employees
        const employeeCount = await queryOne(
            'SELECT COUNT(*) as count FROM Employee WHERE category_id = ?',
            [req.params.id]
        );
        
        if (employeeCount.count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete salary category with active employees'
            });
        }
        
        const result = await query(
            'DELETE FROM SalaryCategory WHERE category_id = ?',
            [req.params.id]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Salary category not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Salary category deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/salary-categories/update-salaries - Batch update salaries and bonuses
// IMPORTANT: Prevents salary decreases as per assignment requirements
router.post('/update-salaries', async (req, res) => {
    try {
        const { category_id, base_salary, research_bonus, library_bonus } = req.body;
        
        if (!category_id) {
            return res.status(400).json({
                success: false,
                message: 'Category ID is required'
            });
        }
        
        // Get current values
        const current = await queryOne(
            'SELECT base_salary, research_bonus, library_bonus FROM SalaryCategory WHERE category_id = ?',
            [category_id]
        );
        
        if (!current) {
            return res.status(404).json({
                success: false,
                message: 'Salary category not found'
            });
        }
        
        // Validate no decreases (assignment requirement)
        const newBaseSalary = base_salary !== undefined ? parseFloat(base_salary) : parseFloat(current.base_salary);
        const newResearchBonus = research_bonus !== undefined ? parseFloat(research_bonus) : parseFloat(current.research_bonus);
        const newLibraryBonus = library_bonus !== undefined ? parseFloat(library_bonus) : parseFloat(current.library_bonus);
        
        if (newBaseSalary < parseFloat(current.base_salary)) {
            return res.status(400).json({
                success: false,
                message: 'Base salary decrease not allowed'
            });
        }
        
        if (newResearchBonus < parseFloat(current.research_bonus)) {
            return res.status(400).json({
                success: false,
                message: 'Research bonus decrease not allowed'
            });
        }
        
        if (newLibraryBonus < parseFloat(current.library_bonus)) {
            return res.status(400).json({
                success: false,
                message: 'Library bonus decrease not allowed'
            });
        }
        
        // Update salaries
        await query(
            `UPDATE SalaryCategory 
             SET base_salary = ?, research_bonus = ?, library_bonus = ?
             WHERE category_id = ?`,
            [newBaseSalary, newResearchBonus, newLibraryBonus, category_id]
        );
        
        res.json({
            success: true,
            message: 'Salaries updated successfully',
            data: {
                old_base_salary: current.base_salary,
                new_base_salary: newBaseSalary,
                increase: (newBaseSalary - parseFloat(current.base_salary)).toFixed(2)
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
