// ============================================
// Payroll Routes
// ============================================

const express = require('express');
const router = express.Router();
const { query, queryOne, callProcedure } = require('../config/database');

// POST /api/payroll/generate - Generate monthly payroll
router.post('/generate', async (req, res) => {
    try {
        const { paymentMonth, paymentYear } = req.body;
        
        if (!paymentMonth || !paymentYear) {
            return res.status(400).json({
                success: false,
                message: 'Payment month and year are required'
            });
        }
        
        // Get all employees
        const employees = await query('SELECT employee_id FROM Employee');
        
        if (employees.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No employees found'
            });
        }
        
        // Create date for last day of the month
        const lastDay = new Date(paymentYear, paymentMonth, 0).getDate();
        const datePaid = `${paymentYear}-${String(paymentMonth).padStart(2, '0')}-${lastDay}`;
        
        // Check if payroll already exists for this period
        const existing = await query(
            'SELECT COUNT(*) as count FROM PayrollRecord WHERE YEAR(date_paid) = ? AND MONTH(date_paid) = ?',
            [paymentYear, paymentMonth]
        );
        
        if (existing[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Payroll already generated for this period'
            });
        }
        
        // Generate payroll for each employee
        let recordsCreated = 0;
        
        for (const emp of employees) {
            // Get employee detailed info including family status
            const empDetails = await query(
                `SELECT e.employee_id, e.type_of_contract, e.marital_status, e.children_count,
                        e.hire_date, e.staff_category,
                        sc.base_salary, sc.yearly_increment_percentage,
                        COALESCE(sc.research_bonus, 0) as research_bonus,
                        COALESCE(sc.library_bonus, 0) as library_bonus
                 FROM Employee e
                 LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
                 WHERE e.employee_id = ?`,
                [emp.employee_id]
            );
            
            if (empDetails.length === 0) continue;
            
            const employee = empDetails[0];
            let totalAmount = 0;
            
            if (employee.type_of_contract === 'permanent') {
                // Calculate base salary with yearly increment (15% per year after first year)
                let baseSalary = parseFloat(employee.base_salary) || 0;
                
                // Calculate years of service
                const hireDate = new Date(employee.hire_date);
                const currentDate = new Date(paymentYear, paymentMonth - 1, 1);
                const yearsOfService = Math.floor((currentDate - hireDate) / (365.25 * 24 * 60 * 60 * 1000));
                
                // Apply yearly increment percentage (default 15%)
                const incrementPercentage = parseFloat(employee.yearly_increment_percentage) || 15;
                if (yearsOfService > 0) {
                    baseSalary = baseSalary * (1 + (yearsOfService * incrementPercentage / 100));
                }
                
                // Calculate family allowance (5% for spouse + 5% per minor child)
                let familyAllowance = 0;
                if (employee.marital_status === 'married') {
                    // Count only minor children (<18) at payroll date
                    const minors = await query(
                        'SELECT COUNT(*) AS cnt FROM Child WHERE employee_id = ? AND TIMESTAMPDIFF(YEAR, birth_date, ?) < 18',
                        [emp.employee_id, datePaid]
                    );
                    const childrenCount = (minors && minors[0] && minors[0].cnt) ? parseInt(minors[0].cnt) : 0;
                    familyAllowance = baseSalary * 0.05 * (1 + childrenCount); // 5% for spouse + 5% per minor child
                }
                
                // Add bonuses based on staff category
                const researchBonus = (employee.staff_category === 'teaching') ? (parseFloat(employee.research_bonus) || 0) : 0;
                const libraryBonus = 0; // Library bonus only for contract teaching staff
                
                totalAmount = baseSalary + familyAllowance + researchBonus + libraryBonus;
                
            } else {
                // For contract employees, get contract salary
                const contract = await query(
                    `SELECT base_salary FROM Contract 
                     WHERE employee_id = ? 
                     AND ? BETWEEN start_date AND end_date`,
                    [emp.employee_id, datePaid]
                );
                
                if (contract.length > 0) {
                    let contractSalary = parseFloat(contract[0].base_salary) || 0;
                    
                    // Calculate family allowance for contract employees (only minor children)
                    let familyAllowance = 0;
                    if (employee.marital_status === 'married') {
                        const minors = await query(
                            'SELECT COUNT(*) AS cnt FROM Child WHERE employee_id = ? AND TIMESTAMPDIFF(YEAR, birth_date, ?) < 18',
                            [emp.employee_id, datePaid]
                        );
                        const childrenCount = (minors && minors[0] && minors[0].cnt) ? parseInt(minors[0].cnt) : 0;
                        familyAllowance = contractSalary * 0.05 * (1 + childrenCount);
                    }
                    
                    // Add library bonus for contract teaching staff
                    const libraryBonus = (employee.staff_category === 'teaching') ? (parseFloat(employee.library_bonus) || 0) : 0;
                    
                    totalAmount = contractSalary + familyAllowance + libraryBonus;
                }
            }
            
            if (totalAmount > 0) {
                await query(
                    'INSERT INTO PayrollRecord (employee_id, date_paid, total_amount) VALUES (?, ?, ?)',
                    [emp.employee_id, datePaid, totalAmount]
                );
                recordsCreated++;
            }
        }
        
        res.json({
            success: true,
            message: `Payroll generated successfully. ${recordsCreated} records created.`,
            count: recordsCreated
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/payroll/summary - Get payroll summary
router.get('/summary', async (req, res) => {
    try {
        const { month, year } = req.query;
        
        let sql = `
            SELECT YEAR(pr.date_paid) as payment_year,
                   MONTH(pr.date_paid) as payment_month,
                   COUNT(*) as record_count,
                   SUM(pr.total_amount) as total_amount,
                   AVG(pr.total_amount) as average_amount
            FROM PayrollRecord pr
            WHERE 1=1
        `;
        const params = [];
        
        if (month) {
            sql += ' AND MONTH(pr.date_paid) = ?';
            params.push(month);
        }
        
        if (year) {
            sql += ' AND YEAR(pr.date_paid) = ?';
            params.push(year);
        }
        
        sql += ' GROUP BY YEAR(pr.date_paid), MONTH(pr.date_paid)';
        sql += ' ORDER BY payment_year DESC, payment_month DESC';
        
        const summary = await query(sql, params);
        
        res.json({
            success: true,
            data: summary
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/payroll/records - Get payroll records
router.get('/records', async (req, res) => {
    try {
        const { month, year, employee_id } = req.query;
        
        let sql = `
            SELECT pr.payroll_id,
                   pr.employee_id,
                   pr.date_paid,
                   pr.total_amount,
                   CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                   e.staff_category,
                   d.department_name
            FROM PayrollRecord pr
            JOIN Employee e ON pr.employee_id = e.employee_id
            LEFT JOIN Department d ON e.department_id = d.department_id
            WHERE 1=1
        `;
        const params = [];
        
        if (month) {
            sql += ' AND MONTH(pr.date_paid) = ?';
            params.push(month);
        }
        
        if (year) {
            sql += ' AND YEAR(pr.date_paid) = ?';
            params.push(year);
        }
        
        if (employee_id) {
            sql += ' AND pr.employee_id = ?';
            params.push(employee_id);
        }
        
        sql += ' ORDER BY pr.date_paid DESC, e.last_name';
        
        const records = await query(sql, params);
        
        res.json({
            success: true,
            count: records.length,
            data: records
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/payroll/records/:id - Get payroll record by ID
router.get('/records/:id', async (req, res) => {
    try {
        const record = await queryOne(
            `SELECT pr.payroll_id,
                    pr.employee_id,
                    pr.date_paid,
                    pr.total_amount,
                    CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                    e.staff_category,
                    d.department_name,
                    e.marital_status,
                    e.children_count
             FROM PayrollRecord pr
             JOIN Employee e ON pr.employee_id = e.employee_id
             LEFT JOIN Department d ON e.department_id = d.department_id
             WHERE pr.payroll_id = ?`,
            [req.params.id]
        );
        
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Payroll record not found'
            });
        }
        
        res.json({
            success: true,
            data: record
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST /api/payroll/calculate-salary - Calculate detailed employee salary breakdown
// Shows: base salary, yearly increment, family allowance, bonuses, total
router.post('/calculate-salary', async (req, res) => {
    try {
        const { employee_id, payroll_id, month, year } = req.body;
        
        let actualEmployeeId = employee_id;
        
        // If payroll_id is provided, get employee_id from PayrollRecord
        if (payroll_id) {
            const payrollRecords = await query(
                'SELECT employee_id FROM PayrollRecord WHERE payroll_id = ?',
                [payroll_id]
            );
            
            if (!payrollRecords || payrollRecords.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'Payroll record not found'
                });
            }
            
            actualEmployeeId = payrollRecords[0].employee_id;
        }
        
        if (!actualEmployeeId) {
            return res.status(400).json({
                success: false,
                message: 'Employee ID or Payroll ID is required'
            });
        }
        
        // Determine reference date for calculations (from month/year or today)
        const refDate = month && year ? new Date(year, month - 1, 1) : new Date();

        // Get employee detailed info
        const empDetails = await query(
            `SELECT e.employee_id, e.first_name, e.last_name, e.type_of_contract, 
                    e.marital_status, e.children_count, e.hire_date, e.staff_category,
                    sc.base_salary, sc.yearly_increment_percentage,
                    COALESCE(sc.research_bonus, 0) as research_bonus,
                    COALESCE(sc.library_bonus, 0) as library_bonus,
                    sc.category_name
             FROM Employee e
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             WHERE e.employee_id = ?`,
            [actualEmployeeId]
        );
        
        if (empDetails.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found'
            });
        }
        
        const employee = empDetails[0];
        const breakdown = {
            employee_name: `${employee.first_name} ${employee.last_name}`,
            category: employee.category_name || 'No Category',
            type_of_contract: employee.type_of_contract,
            base_salary: 0,
            yearly_increment: 0,
            family_allowance: 0,
            research_bonus: 0,
            library_bonus: 0,
            total_amount: 0
        };
        
        if (employee.type_of_contract === 'permanent') {
            // Base salary
            breakdown.base_salary = parseFloat(employee.base_salary) || 0;
            
            // Yearly increment
            const hireDate = new Date(employee.hire_date);
            const yearsOfService = Math.floor((refDate - hireDate) / (365.25 * 24 * 60 * 60 * 1000));
            const incrementPercentage = parseFloat(employee.yearly_increment_percentage) || 15;
            
            if (yearsOfService > 0) {
                const incrementAmount = breakdown.base_salary * (yearsOfService * incrementPercentage / 100);
                breakdown.yearly_increment = incrementAmount;
                breakdown.base_salary_with_increment = breakdown.base_salary + incrementAmount;
            } else {
                breakdown.base_salary_with_increment = breakdown.base_salary;
            }
            
            // Family allowance (count only minor children)
            if (employee.marital_status === 'married') {
                const refDateStr = `${refDate.getFullYear()}-${String(refDate.getMonth()+1).padStart(2,'0')}-${String(refDate.getDate()).padStart(2,'0')}`;
                const minors = await query(
                    'SELECT COUNT(*) AS cnt FROM Child WHERE employee_id = ? AND TIMESTAMPDIFF(YEAR, birth_date, ?) < 18',
                    [actualEmployeeId, refDateStr]
                );
                const childrenCount = (minors && minors[0] && minors[0].cnt) ? parseInt(minors[0].cnt) : 0;
                breakdown.family_allowance = breakdown.base_salary_with_increment * 0.05 * (1 + childrenCount);
            }
            
            // Bonuses
            if (employee.staff_category === 'teaching') {
                breakdown.research_bonus = parseFloat(employee.research_bonus) || 0;
            }
            
            breakdown.total_amount = breakdown.base_salary_with_increment + 
                                    breakdown.family_allowance + 
                                    breakdown.research_bonus;
        } else {
            // Contract employee
            const contract = await query(
                `SELECT base_salary, start_date, end_date FROM Contract 
                 WHERE employee_id = ? 
                 ORDER BY start_date DESC LIMIT 1`,
                [actualEmployeeId]
            );
            
            if (contract.length > 0) {
                breakdown.base_salary = parseFloat(contract[0].base_salary) || 0;
                breakdown.base_salary_with_increment = breakdown.base_salary;
                breakdown.contract_start = contract[0].start_date;
                breakdown.contract_end = contract[0].end_date;
                
                // Family allowance (count only minor children)
                if (employee.marital_status === 'married') {
                    const refDateStr = `${refDate.getFullYear()}-${String(refDate.getMonth()+1).padStart(2,'0')}-${String(refDate.getDate()).padStart(2,'0')}`;
                    const minors = await query(
                        'SELECT COUNT(*) AS cnt FROM Child WHERE employee_id = ? AND TIMESTAMPDIFF(YEAR, birth_date, ?) < 18',
                        [actualEmployeeId, refDateStr]
                    );
                    const childrenCount = (minors && minors[0] && minors[0].cnt) ? parseInt(minors[0].cnt) : 0;
                    breakdown.family_allowance = breakdown.base_salary * 0.05 * (1 + childrenCount);
                }
                
                // Library bonus for contract teaching staff
                if (employee.staff_category === 'teaching') {
                    breakdown.library_bonus = parseFloat(employee.library_bonus) || 0;
                }
                
                breakdown.total_amount = breakdown.base_salary + 
                                        breakdown.family_allowance + 
                                        breakdown.library_bonus;
            }
        }
        
        res.json({
            success: true,
            data: breakdown
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/payroll/periods - Get available payroll periods
router.get('/periods', async (req, res) => {
    try {
        const periods = await query(
            `SELECT DISTINCT 
                    YEAR(date_paid) as payment_year, 
                    MONTH(date_paid) as payment_month
             FROM PayrollRecord
             ORDER BY payment_year DESC, payment_month DESC`
        );
        
        res.json({
            success: true,
            data: periods
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
