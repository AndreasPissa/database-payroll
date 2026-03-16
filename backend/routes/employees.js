// ============================================
// Employee Routes
// ============================================

const express = require('express');
const router = express.Router();
const { query, queryOne, callProcedure, transaction } = require('../config/database');

// GET /api/employees - Get all employees
router.get('/', async (req, res) => {
    try {
        const { staff_category, type_of_contract, is_active } = req.query;
        
        let sql = `
            SELECT 
                e.employee_id,
                e.first_name,
                e.last_name,
                e.marital_status,
                e.children_count,
                e.hire_date,
                e.type_of_contract,
                e.staff_category,
                e.address,
                e.phone,
                e.bank_account,
                e.bank_name,
                d.department_name,
                sc.category_name,
                sc.base_salary
            FROM Employee e
            LEFT JOIN Department d ON e.department_id = d.department_id
            LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
            WHERE 1=1
        `;
        const params = [];
        
        if (staff_category) {
            sql += ' AND staff_category = ?';
            params.push(staff_category);
        }
        
        if (type_of_contract) {
            sql += ' AND type_of_contract = ?';
            params.push(type_of_contract);
        }
        
        // Default: show only active employees unless explicitly requested otherwise
        if (is_active === undefined || is_active === 'true' || is_active === '1') {
            sql += ' AND e.is_active = 1';
        } else if (is_active === 'false' || is_active === '0') {
            sql += ' AND e.is_active = 0';
        }
        
        sql += ' ORDER BY e.last_name, e.first_name';
        
        const employees = await query(sql, params);
        
        res.json({
            success: true,
            count: employees.length,
            data: employees
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/employees/:id - Get employee by ID
router.get('/:id', async (req, res) => {
    try {
        const employee = await queryOne(
            `SELECT 
                e.employee_id,
                e.first_name,
                e.last_name,
                e.marital_status,
                e.children_count,
                e.hire_date,
                e.type_of_contract,
                e.staff_category,
                e.address,
                e.phone,
                e.bank_account,
                e.bank_name,
                e.department_id,
                e.category_id,
                d.department_name,
                sc.category_name,
                sc.base_salary
             FROM Employee e
             LEFT JOIN Department d ON e.department_id = d.department_id
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             WHERE e.employee_id = ?`,
            [req.params.id]
        );
        
        if (!employee) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found'
            });
        }
        
        res.json({
            success: true,
            data: employee
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/employees/hire - Universal hire endpoint (simplified)
router.post('/hire', async (req, res) => {
    try {
        const {
            first_name, last_name, hire_date, staff_category,
            department_id, category_id, type_of_contract
        } = req.body;
        
        if (!first_name || !last_name || !hire_date || !staff_category || !type_of_contract) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields'
            });
        }
        
        const result = await query(
            `INSERT INTO Employee 
             (first_name, last_name, hire_date, staff_category, department_id, category_id, type_of_contract) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [first_name, last_name, hire_date, staff_category, department_id, category_id, type_of_contract]
        );
        
        res.status(201).json({
            success: true,
            message: 'Employee hired successfully',
            data: { employee_id: result.insertId }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/employees/hire-permanent - Hire permanent employee
router.post('/hire-permanent', async (req, res) => {
    try {
        const {
            first_name, last_name, marital_status, children_count,
            hire_date, staff_category, address, phone,
            bank_account, bank_name, department_id, category_id
        } = req.body;
        
        // Validate required fields
        if (!first_name || !last_name || !hire_date || !bank_account || !bank_name) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields'
            });
        }
        
        // Call stored procedure
        const childrenCountToUse = Array.isArray(req.body.children) ? req.body.children.length : (children_count || 0);

        // Call stored procedure with OUT parameters captured into session variables
        await query(
            `CALL HirePermanentEmployee(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, @p_employee_id, @p_message)`,
            [first_name, last_name, marital_status || 'single', childrenCountToUse, hire_date, staff_category, address, phone, bank_account, bank_name, department_id, category_id]
        );

        // Retrieve OUT parameters
        const out = await query('SELECT @p_employee_id AS employee_id, @p_message AS message');
        const employeeId = out[0]?.employee_id;
        const message = out[0]?.message;
        
        if (message && message.includes('Error')) {
            return res.status(400).json({
                success: false,
                message: message
            });
        }
        
        // If children details provided in request body, insert into Child table
        const children = req.body.children;
        if (employeeId && Array.isArray(children) && children.length > 0) {
            await transaction(async (conn) => {
                for (const c of children) {
                    await conn.execute(
                        'INSERT INTO Child (employee_id, first_name, last_name, birth_date) VALUES (?, ?, ?, ?)',
                        [employeeId, c.first_name || null, c.last_name || null, c.birth_date]
                    );
                }
            });
        }

        res.status(201).json({
            success: true,
            message: 'Employee hired successfully',
            data: { employee_id: employeeId }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/employees/register-contract - Register contract employee
router.post('/register-contract', async (req, res) => {
    try {
        const {
            first_name, last_name, marital_status, children_count,
            hire_date, staff_category, address, phone,
            bank_account, bank_name, department_id, category_id,
            start_date, end_date, base_salary
        } = req.body;
        
        // Validate required fields
        if (!first_name || !last_name || !hire_date || !start_date || !end_date || !base_salary) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields'
            });
        }
        
        // Call stored procedure
        const childrenCountToUse = Array.isArray(req.body.children) ? req.body.children.length : (children_count || 0);

        await query(
            `CALL RegisterContractEmployee(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, @p_employee_id, @p_contract_id, @p_message)`,
            [first_name, last_name, marital_status || 'single', childrenCountToUse, hire_date, staff_category, address, phone, bank_account, bank_name, department_id, category_id, start_date, end_date, base_salary]
        );

        const out2 = await query('SELECT @p_employee_id AS employee_id, @p_contract_id AS contract_id, @p_message AS message');
        const employeeId = out2[0]?.employee_id;
        const contractId = out2[0]?.contract_id;
        const message = out2[0]?.message;
        
        if (message && message.includes('Error')) {
            return res.status(400).json({
                success: false,
                message: message
            });
        }
        
        // Insert children if provided
        const children = req.body.children;
        if (employeeId && Array.isArray(children) && children.length > 0) {
            await transaction(async (conn) => {
                for (const c of children) {
                    await conn.execute(
                        'INSERT INTO Child (employee_id, first_name, last_name, birth_date) VALUES (?, ?, ?, ?)',
                        [employeeId, c.first_name || null, c.last_name || null, c.birth_date]
                    );
                }
            });
        }

        res.status(201).json({
            success: true,
            message: 'Contract employee registered successfully',
            data: { employee_id: employeeId, contract_id: contractId }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// PUT /api/employees/:id - Update employee
router.put('/:id', async (req, res) => {
    try {
        const empId = parseInt(req.params.id, 10);
        if (!empId) return res.status(400).json({ success: false, message: 'Invalid employee id' });

        // Accept any employee fields; build dynamic update
        const allowed = [
            'first_name','last_name','marital_status','children_count','address','phone',
            'bank_account','bank_name','department_id','category_id','staff_category',
            'type_of_contract','hire_date','is_active','termination_date'
        ];

        const updates = [];
        const params = [];
        for (const k of allowed) {
            if (req.body[k] !== undefined) {
                updates.push(`${k} = ?`);
                params.push(req.body[k]);
            }
        }

        // If children array provided, we'll sync Child rows and set children_count accordingly
        const children = Array.isArray(req.body.children) ? req.body.children : null;
        if (children) {
            // ensure children_count reflects number of child rows
            updates.push('children_count = ?');
            params.push(children.length);
        }

        if (updates.length === 0) {
            return res.status(400).json({ success: false, message: 'No fields provided to update' });
        }

        // Run as transaction: update Employee, then sync Child rows if provided
        await transaction(async (conn) => {
            const sql = `UPDATE Employee SET ${updates.join(', ')} WHERE employee_id = ?`;
            params.push(empId);
            await conn.execute(sql, params);

            if (children) {
                // delete existing children and re-insert
                await conn.execute('DELETE FROM Child WHERE employee_id = ?', [empId]);
                for (const c of children) {
                    await conn.execute(
                        'INSERT INTO Child (employee_id, first_name, last_name, birth_date) VALUES (?, ?, ?, ?)',
                        [empId, c.first_name || null, c.last_name || null, c.birth_date || null]
                    );
                }
            }
        });

        res.json({ success: true, message: 'Employee updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// GET /api/employees/:id/children - get child rows for an employee
router.get('/:id/children', async (req, res) => {
    try {
        const rows = await query('SELECT child_id, first_name, last_name, birth_date FROM Child WHERE employee_id = ?', [req.params.id]);
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// POST /api/employees/:id/terminate - Terminate employee
router.post('/:id/terminate', async (req, res) => {
    try {
        const { termination_date } = req.body;
        
        if (!termination_date) {
            return res.status(400).json({
                success: false,
                message: 'Termination date is required'
            });
        }
        
        // Call procedure with OUT parameter
        await query(
            'CALL TerminateEmployee(?, ?, @p_message)',
            [req.params.id, termination_date]
        );
        
        // Get the OUT parameter value
        const outParam = await query('SELECT @p_message as message');
        const message = outParam[0]?.message;
        
        if (message && message.includes('Error')) {
            return res.status(400).json({
                success: false,
                message: message
            });
        }
        
        res.json({
            success: true,
            message: 'Employee terminated successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/employees/:id/payroll-history - Get employee payroll history
router.get('/:id/payroll-history', async (req, res) => {
    try {
        const history = await query(
            `SELECT 
                pr.payroll_id,
                pr.date_paid,
                pr.total_amount,
                YEAR(pr.date_paid) as payment_year,
                MONTH(pr.date_paid) as payment_month
             FROM PayrollRecord pr
             WHERE pr.employee_id = ? 
             ORDER BY pr.date_paid DESC`,
            [req.params.id]
        );
        
        res.json({
            success: true,
            count: history.length,
            data: history
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/employees/add-contract - Add a contract for an existing employee
router.post('/add-contract', async (req, res) => {
    try {
        const { employee_id, start_date, end_date, base_salary } = req.body;

        if (!employee_id || !start_date || !end_date || !base_salary) {
            return res.status(400).json({ success: false, message: 'Missing required fields' });
        }

        // Call stored procedure AddContractForEmployee with OUT params captured into session variables
        await query(
            'CALL AddContractForEmployee(?, ?, ?, ?, @p_contract_id, @p_message)',
            [employee_id, start_date, end_date, base_salary]
        );

        const out = await query('SELECT @p_contract_id AS contract_id, @p_message AS message');
        const contractId = out[0]?.contract_id;
        const message = out[0]?.message;

        if (message && message.includes('Error')) {
            return res.status(400).json({ success: false, message });
        }

        res.status(201).json({ success: true, message: message || 'Contract created', data: { contract_id: contractId } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;
