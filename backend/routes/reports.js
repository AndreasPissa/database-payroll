// ============================================
// Report Routes - 7 Required Queries
// ============================================

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');

// Query 1: Average payroll by staff category
router.get('/payroll-by-category', async (req, res) => {
    try {
        const { year, month } = req.query;
        const params = [];
        let where = 'WHERE 1=1';
        if (year) { where += ' AND pr.payment_year = ?'; params.push(parseInt(year)); }
        if (month) { where += ' AND pr.payment_month = ?'; params.push(parseInt(month)); }

        // Summary grouped by staff category
        const summarySql = `
            SELECT 
                e.staff_category,
                AVG(pr.total_amount) AS average_salary,
                COUNT(DISTINCT pr.employee_id) AS employee_count,
                SUM(pr.total_amount) AS total_payroll
            FROM PayrollRecord pr
            JOIN Employee e ON pr.employee_id = e.employee_id
            ${where}
            GROUP BY e.staff_category
            ORDER BY total_payroll DESC
        `;

        const summary = await query(summarySql, params);

        // Detailed rows per employee for the period
        const detailSql = `
            SELECT pr.payroll_id, pr.employee_id, CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                   e.staff_category, e.department_id, pr.base_amount, pr.years_increment, pr.family_allowance,
                   pr.research_bonus, pr.library_bonus, pr.total_amount, pr.paid, pr.paid_at, pr.payment_reference
            FROM PayrollRecord pr
            JOIN Employee e ON pr.employee_id = e.employee_id
            ${where}
            ORDER BY e.staff_category, e.last_name, e.first_name
        `;

        const details = await query(detailSql, params);

        res.json({ success: true, data: { summary, details } });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query 2: Salary statistics (min, max, avg) by salary category
router.get('/salary-statistics', async (req, res) => {
    try {
        const sql = `
            SELECT sc.category_name,
                   MAX(pr.total_amount) AS max_salary,
                   MIN(pr.total_amount) AS min_salary,
                   AVG(pr.total_amount) AS avg_salary,
                   COUNT(DISTINCT pr.employee_id) AS employee_count
            FROM PayrollRecord pr
            JOIN Employee e ON pr.employee_id = e.employee_id
            JOIN SalaryCategory sc ON e.category_id = sc.category_id
            GROUP BY sc.category_name
            ORDER BY sc.category_name
        `;
        const results = await query(sql);
        
        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query 3: Average salary/bonus increases over time period (REQUIRED BY ASSIGNMENT)
// Μέση αύξηση μισθών και επιδομάτων ανά χρονική περίοδο
router.get('/salary-trends', async (req, res) => {
    try {
        const { start_year, end_year } = req.query;
        
        // Get average salary by year from PayrollRecord
        let sql = `
            SELECT 
                YEAR(pr.date_paid) as year,
                MONTH(pr.date_paid) as month,
                AVG(pr.total_amount) as avg_salary,
                MIN(pr.total_amount) as min_salary,
                MAX(pr.total_amount) as max_salary,
                COUNT(*) as employee_count
            FROM PayrollRecord pr
            WHERE 1=1
        `;
        
        const params = [];
        
        if (start_year) {
            sql += ' AND YEAR(pr.date_paid) >= ?';
            params.push(parseInt(start_year));
        }
        
        if (end_year) {
            sql += ' AND YEAR(pr.date_paid) <= ?';
            params.push(parseInt(end_year));
        }
        
        sql += ' GROUP BY YEAR(pr.date_paid), MONTH(pr.date_paid)';
        sql += ' ORDER BY year DESC, month DESC';
        
        const results = await query(sql, params);
        
        // Calculate average increase between periods
        const increases = [];
        for (let i = 0; i < results.length - 1; i++) {
            const current = parseFloat(results[i].avg_salary);
            const previous = parseFloat(results[i + 1].avg_salary);
            const increase = current - previous;
            const increasePercent = ((increase / previous) * 100).toFixed(2);
            
            increases.push({
                period: `${results[i + 1].year}-${results[i + 1].month} → ${results[i].year}-${results[i].month}`,
                increase: increase.toFixed(2),
                increase_percent: increasePercent,
                from_avg: previous.toFixed(2),
                to_avg: current.toFixed(2)
            });
        }
        
        res.json({
            success: true,
            message: 'Average salary increases over time',
            data: {
                periods: results,
                increases: increases,
                overall_avg_increase: increases.length > 0 ? 
                    (increases.reduce((sum, inc) => sum + parseFloat(inc.increase_percent), 0) / increases.length).toFixed(2) : '0.00'
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query 4: Employees per department with salary info
router.get('/employees-by-department', async (req, res) => {
    try {
        const sql = `
            SELECT 
                d.department_name,
                COUNT(e.employee_id) AS total_employees,
                COUNT(CASE WHEN e.type_of_contract = 'permanent' THEN 1 END) AS permanent_count,
                COUNT(CASE WHEN e.type_of_contract = 'contract' THEN 1 END) AS contract_count,
                AVG(CASE 
                    WHEN e.type_of_contract = 'permanent' THEN sc.base_salary
                    WHEN e.type_of_contract = 'contract' THEN c.base_salary
                END) AS average_salary
            FROM Department d
            LEFT JOIN Employee e ON d.department_id = e.department_id
            LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
            LEFT JOIN Contract c ON e.employee_id = c.employee_id
            GROUP BY d.department_id, d.department_name
            ORDER BY total_employees DESC, d.department_name
        `;
        
        const results = await query(sql);
        
        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query 5: Total payroll cost per category
router.get('/total-payroll-by-category', async (req, res) => {
    try {
        const { year, month } = req.query;
        
        let sql = `
            SELECT 
                e.staff_category,
                SUM(pr.total_amount) AS total_cost,
                COUNT(pr.employee_id) AS employee_count,
                AVG(pr.total_amount) AS average_salary
            FROM PayrollRecord pr
            JOIN Employee e ON pr.employee_id = e.employee_id
            WHERE 1=1
        `;
        const params = [];
        
        if (year) {
            sql += ' AND YEAR(pr.date_paid) = ?';
            params.push(year);
        }
        
        if (month) {
            sql += ' AND MONTH(pr.date_paid) = ?';
            params.push(month);
        }
        
        sql += ' GROUP BY e.staff_category ORDER BY total_cost DESC';
        
        const results = await query(sql, params);
        
        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query 6: Department costs using view
router.get('/department-costs', async (req, res) => {
    try {
        const sql = `
            SELECT 
                d.department_name,
                COUNT(DISTINCT e.employee_id) AS employee_count,
                SUM(pr.total_amount) AS total_cost,
                AVG(pr.total_amount) AS average_salary
            FROM Department d
            LEFT JOIN Employee e ON d.department_id = e.department_id
            LEFT JOIN PayrollRecord pr ON e.employee_id = pr.employee_id
            GROUP BY d.department_id, d.department_name
            ORDER BY total_cost DESC
        `;
        const results = await query(sql);
        
        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query 7: Active contracts with expiration warnings
router.get('/active-contracts', async (req, res) => {
    try {
        const { days_until_expiry } = req.query;
        
        let sql = `
            SELECT 
                c.contract_id,
                e.employee_id,
                CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
                c.start_date,
                c.end_date,
                c.base_salary,
                DATEDIFF(c.end_date, CURDATE()) AS days_until_expiry
            FROM Contract c
            JOIN Employee e ON c.employee_id = e.employee_id
            WHERE e.type_of_contract = 'contract'
              AND CURDATE() BETWEEN c.start_date AND c.end_date
        `;
        const params = [];
        
        if (days_until_expiry) {
            sql += ' AND DATEDIFF(c.end_date, CURDATE()) <= ?';
            params.push(days_until_expiry);
        }
        
        sql += ' ORDER BY days_until_expiry ASC';
        
        const results = await query(sql, params);
        
        res.json({
            success: true,
            count: results.length,
            data: results
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Query aliases for frontend compatibility
router.get('/query1', async (req, res) => {
    // Query 1: Employees with full details including salary and department
    try {
        const employees = await query(
            `SELECT 
                e.employee_id,
                CONCAT(e.first_name, ' ', e.last_name) as full_name,
                e.staff_category,
                e.type_of_contract,
                d.department_name,
                sc.category_name,
                sc.base_salary,
                sc.research_bonus,
                sc.library_bonus,
                (sc.base_salary + COALESCE(sc.research_bonus, 0) + COALESCE(sc.library_bonus, 0)) as total_salary
             FROM Employee e
             LEFT JOIN Department d ON e.department_id = d.department_id
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             ORDER BY e.employee_id`
        );
        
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

router.get('/query2', async (req, res) => {
    // Query 2: Department costs with employee count and total payroll
    try {
        const departmentCosts = await query(
            `SELECT 
                d.department_id,
                d.department_name,
                COUNT(DISTINCT e.employee_id) as employee_count,
                COALESCE(SUM(sc.base_salary + COALESCE(sc.research_bonus, 0) + COALESCE(sc.library_bonus, 0)), 0) as total_monthly_cost,
                COALESCE(AVG(sc.base_salary), 0) as average_salary
             FROM Department d
             LEFT JOIN Employee e ON d.department_id = e.department_id
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             GROUP BY d.department_id, d.department_name
             ORDER BY total_monthly_cost DESC`
        );
        
        res.json({
            success: true,
            count: departmentCosts.length,
            data: departmentCosts
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

router.get('/query3', async (req, res) => {
    // Query 3: Payroll history by year and month
    try {
        const payrollHistory = await query(
            `SELECT 
                YEAR(date_paid) as year,
                MONTH(date_paid) as month,
                DATE_FORMAT(date_paid, '%Y-%m') as period,
                COUNT(DISTINCT employee_id) as employees_paid,
                COUNT(*) as total_records,
                SUM(total_amount) as total_paid,
                AVG(total_amount) as average_payment,
                MIN(total_amount) as min_payment,
                MAX(total_amount) as max_payment
             FROM PayrollRecord
             GROUP BY YEAR(date_paid), MONTH(date_paid)
             ORDER BY year DESC, month DESC
             LIMIT 12`
        );
        
        res.json({
            success: true,
            count: payrollHistory.length,
            data: payrollHistory
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// --- View endpoints for frontend demo (optional bonus) ---
router.get('/view_employee_current_salary', async (req, res) => {
    try {
        const sql = `SELECT * FROM vw_employee_current_salary LIMIT 200`;
        const results = await query(sql);
        res.json({ success: true, count: results.length, data: results });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.get('/view_payroll_summary', async (req, res) => {
    try {
        const { year, month } = req.query;
        const params = [];
        let where = '';
        if (year) { where += ' WHERE payment_year = ?'; params.push(parseInt(year)); }
        if (month) { where += (where ? ' AND' : ' WHERE') + ' payment_month = ?'; params.push(parseInt(month)); }

        const sql = `SELECT * FROM vw_payroll_summary ${where} ORDER BY payment_year DESC, payment_month DESC LIMIT 200`;
        const results = await query(sql, params);
        res.json({ success: true, count: results.length, data: results });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.get('/view_active_contracts', async (req, res) => {
    try {
        const { days_until_expiry } = req.query;
        const params = [];
        let where = '';
        if (days_until_expiry) { where = ' WHERE days_until_expiration <= ?'; params.push(parseInt(days_until_expiry)); }

        const sql = `SELECT * FROM vw_active_contracts ${where} ORDER BY days_until_expiration ASC LIMIT 500`;
        const results = await query(sql, params);
        res.json({ success: true, count: results.length, data: results });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.get('/query4', async (req, res) => {
    // Query 4: Active contracts with employee details
    try {
        const activeContracts = await query(
            `SELECT 
                c.contract_id,
                CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                e.staff_category,
                d.department_name,
                c.base_salary as contract_salary,
                c.start_date,
                c.end_date,
                DATEDIFF(c.end_date, CURDATE()) as days_remaining,
                CASE 
                    WHEN CURDATE() BETWEEN c.start_date AND c.end_date THEN 'Active'
                    WHEN CURDATE() < c.start_date THEN 'Future'
                    ELSE 'Expired'
                END as status
             FROM Contract c
             JOIN Employee e ON c.employee_id = e.employee_id
             LEFT JOIN Department d ON e.department_id = d.department_id
             WHERE CURDATE() BETWEEN c.start_date AND c.end_date
             ORDER BY c.end_date ASC`
        );
        
        res.json({
            success: true,
            count: activeContracts.length,
            data: activeContracts
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

router.get('/query5', async (req, res) => {
    // Query 5: Salary breakdown by category
    try {
        const salaryByCategory = await query(
            `SELECT 
                sc.category_id,
                sc.category_name,
                sc.base_salary,
                sc.yearly_increment_percentage,
                sc.research_bonus,
                sc.library_bonus,
                (sc.base_salary + COALESCE(sc.research_bonus, 0) + COALESCE(sc.library_bonus, 0)) as total_compensation,
                COUNT(e.employee_id) as employee_count,
                COUNT(e.employee_id) * sc.base_salary as total_base_cost,
                COUNT(e.employee_id) * (sc.base_salary + COALESCE(sc.research_bonus, 0) + COALESCE(sc.library_bonus, 0)) as total_cost
             FROM SalaryCategory sc
             LEFT JOIN Employee e ON sc.category_id = e.category_id
             GROUP BY sc.category_id, sc.category_name, sc.base_salary, sc.yearly_increment_percentage, sc.research_bonus, sc.library_bonus
             ORDER BY total_cost DESC`
        );
        
        res.json({
            success: true,
            count: salaryByCategory.length,
            data: salaryByCategory
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

router.get('/query6', async (req, res) => {
    // Query 6: Recent hires (last 6 months)
    try {
        const recentHires = await query(
            `SELECT 
                e.employee_id,
                CONCAT(e.first_name, ' ', e.last_name) as full_name,
                e.hire_date,
                DATEDIFF(CURDATE(), e.hire_date) as days_employed,
                e.staff_category,
                e.type_of_contract,
                d.department_name,
                sc.category_name,
                sc.base_salary
             FROM Employee e
             LEFT JOIN Department d ON e.department_id = d.department_id
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             WHERE e.hire_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
             ORDER BY e.hire_date DESC`
        );
        
        res.json({
            success: true,
            count: recentHires.length,
            data: recentHires
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

router.get('/query7', async (req, res) => {
    // Query 7: Contracts expiring soon (next 90 days)
    try {
        const expiringContracts = await query(
            `SELECT 
                c.contract_id,
                CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                e.staff_category,
                d.department_name,
                c.start_date,
                c.end_date,
                DATEDIFF(c.end_date, CURDATE()) as days_remaining,
                c.base_salary as contract_salary,
                CASE 
                    WHEN DATEDIFF(c.end_date, CURDATE()) <= 30 THEN 'Urgent'
                    WHEN DATEDIFF(c.end_date, CURDATE()) <= 60 THEN 'Soon'
                    ELSE 'Upcoming'
                END as priority
             FROM Contract c
             JOIN Employee e ON c.employee_id = e.employee_id
             LEFT JOIN Department d ON e.department_id = d.department_id
             WHERE c.end_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 90 DAY)
             ORDER BY c.end_date ASC`
        );
        
        res.json({
            success: true,
            count: expiringContracts.length,
            data: expiringContracts
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
